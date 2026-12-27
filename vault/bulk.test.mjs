import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runBulk } from "./bulk.mjs";
import { importTracker } from "./import.mjs";
import { matchRecording } from "./match.mjs";
import { buildCatalogue } from "./catalogue.mjs";
import { createStore, loadStore, runIncrementalMatch, upsertImport, recordReview, recordPlaybackCheck, saveStore } from "./store.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "vault-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "research/trackers"), { recursive: true });
  mkdirSync(join(dir, "research/snapshots"));
  const put = (file, data) => writeFileSync(join(dir, "research", file), typeof data === "string" ? data : JSON.stringify(data));
  const get = name => JSON.parse(readFileSync(join(dir, "bulk", name + ".json")));
  return { dir, put, get };
}

test("discovers exports, resumes shards, retires deleted rows and isolates broken inputs", t => {
  const { dir, put, get } = fixture(t);
  put("trackers/First.tsv", "Welcome\nTitle\tStatus\nOne\tFull\nTitle\tStatus\nTwo\tSnippet");
  put("trackers/Second.json", [{ Name: "Song", "OG File": "master.wav" }]);
  put("trackers/Broken.csv", 'Name,Status\n"bad,Full');
  const first = runBulk(dir);
  assert.equal(first.errors.length, 1);
  assert.equal(first.coverage.fullOrOriginal, 2);
  assert.equal(first.coverage.snippets, 1);
  assert.equal(runBulk(dir).reused, 2);
  put("trackers/Broken.csv", "Name,Status\nBack,Full");
  put("trackers/First.tsv", "Title\tStatus\nNew\tFull");
  const again = runBulk(dir);
  assert.equal(again.reused, 1);
  assert.equal(again.errors.length, 0);
  assert.equal(again.coverage.fullOrOriginal, 3);
  assert.deepEqual(get("queries").map(q => q.title).sort(), ["Back", "New", "Song"]);
  rmSync(join(dir, "research/trackers/Second.json"));
  assert.equal(runBulk(dir).coverage.fullOrOriginal, 2);
});

test("bulk candidates are uncapped and split ambiguous takes without transferring decisions", t => {
  const { dir, put, get } = fixture(t);
  const rows = Array.from({ length: 45 }, (_, i) => ({ Name: "Song " + i, Availability: "Full", Era: "Spring" }));
  put("trackers/Artist.json", [...rows, rows[0], { ...rows[0], Name: "Song 0 [V2]" }]);
  assert.equal(runBulk(dir).coverage.fullOrOriginal, 46);
  const batch = get("queries").map(q => ({ recording: q, listings: [{ title: "Artist - " + q.title + " " + q.version, uploader: "Artist", verifiedArtist: true, source: "yt:" + q.recording }] }));
  put("snapshots/test.json", batch);
  assert.equal(runBulk(dir).coverage.unverifiedMatches, 46);
  const state = get("catalogue");
  assert.equal(state.overflow.length, 0);
  const first = state.pending.find(r => r.title === "Song 0" && !r.version);
  const store = get("store");
  recordReview(store, { ...first, verdict: "accepted", reviewerKind: "team" });
  recordPlaybackCheck(store, { ...first, availability: "authorized_playable" });
  saveStore(join(dir, "bulk/store.json"), store);
  assert.equal(runBulk(dir).coverage.verifiedAndPlayable, 1);
  put("trackers/Artist.json", [...rows, { ...rows[0], Era: "Winter" }]);
  assert.equal(runBulk(dir).coverage.verifiedAndPlayable, 0);
  assert.equal(get("store").reviews.length, 1);
  assert.equal(get("summary").ambiguousCandidates, 2);
  put("trackers/Artist.json", [{ ...rows[0], Era: "Winter" }]);
  assert.equal(runBulk(dir).coverage.listenerVerifiedRecordings, 0);
});

test("failed provider calls retry on restart and successful checkpoints expire", async t => {
  const { dir } = fixture(t);
  const filePath = join(dir, "state.json");
  const store = createStore();
  upsertImport(store, importTracker("Name,Availability\nOne,Full\nTwo,OG File\nThree,Full", { artist: "Example" }));
  const calls = [];
  const fetchListings = async r => {
    calls.push(r.title);
    if (calls.length === 1) throw new Error("Temporary failure");
    return { listings: [{ source: "yt:" + r.title, title: "Example - " + r.title }] };
  };
  const options = { fetchListings, filePath, checkpointEvery: 1, now: 100, ttlMs: 10 };
  const first = await runIncrementalMatch(store, { ...options, maxFetch: 2 });
  assert.equal(first.remainingToFetch, 2);
  assert.equal(first.fetchFailures, 1);
  const resumed = loadStore(filePath);
  assert.equal((await runIncrementalMatch(resumed, options)).cacheHits, 1);
  assert.deepEqual(calls, ["One", "Two", "One", "Three"]);
  assert.equal((await runIncrementalMatch(resumed, { ...options, now: 111 })).fetched, 3);
});

test("holds wrong performers, conflicting versions, fake vocals, commentary and release conflicts", t => {
  const r = { artist: "Example", title: "A Very Long Title", version: "V1" };
  for (const title of ["Someone - A Very Long Title", "Example A Very Long Title V2", "Example A Very Long Title fake vocals", "Example A Very Long Title commentary"]) {
    assert.equal(matchRecording(r, [{ source: "yt:wrong", title }]).autoChoice, null);
  }
  const { dir, put, get } = fixture(t);
  put("trackers/Example.csv", "Name,Availability\nOne,Full\nOne,Full Released");
  assert.equal(runBulk(dir).coverage.releaseConflicts, 1);
  assert.equal(get("queries").length, 0);
  const state = buildCatalogue({ records: [{ ...r, recording: "a", completeness: "Full", source: "yt:new" }],
    reviews: [{ recording: "a", source: "yt:old", verdict: "accepted" }],
    playbackChecks: [{ recording: "a", source: "yt:old", availability: "authorized_playable" }] });
  assert.equal(state.pending[0].availability, "unknown");
});

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acquire, itemEvidence, roundRobin, inspectSelected } from "./archive.mjs";
import { runBulk } from "./bulk.mjs";

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "vault-search-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "research", "trackers");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "Example.csv"), "Name,Features,Availability\nBlue,Guest One,Full\nRed,,Full\nRed [V2],,Full");
  runBulk(root);
  return root;
}

const listing = { creator: "Example", identifier: "example-blue", title: "Blue (feat. Guest One)" };
const response = docs => Response.json({ response: { docs, numFound: docs.length } });
const noWait = async () => {};

test("covers artists in rounds and caches misses across versions and retries", async t => {
  const root = setup(t);
  assert.deepEqual(roundRobin([{ artist: "A" }, { artist: "A" }, { artist: "B" }]).map(r => r.artist), ["A", "B", "A"]);
  const waits = [];
  let calls = 0;
  const request = async url => {
    assert.equal(url.hostname, "archive.org");
    if (!calls++) return new Response("", { status: 429, headers: { "Retry-After": "9" } });
    return response([listing]);
  };
  const result = await acquire(root, { request, sleep: async ms => waits.push(ms) });
  assert.ok(waits[1] >= 8900);
  assert.equal(result.jobs, 2);
  assert.equal(result.completed, 2);
  assert.equal((await acquire(root, { request, sleep: noWait })).reused, 2);
  assert.equal(calls, 2);
  const { coverage } = runBulk(root);
  assert.equal(coverage.archiveSearches.noResults, 2);
  assert.equal(coverage.highConfidenceLinks, 1);
  assert.equal(coverage.listenerVerifiedRecordings, 0);
  assert.equal(coverage.authorizedPlaybackSources, 0);
  const state = JSON.parse(readFileSync(join(root, "bulk/catalogue.json")));
  assert.equal(state.pending[0].link, "https://archive.org/details/example-blue");
  const files = ["one.mp3", "two.flac"].map(name => ({ source: "original", name }));
  await inspectSelected(root, async () => Response.json({ files }), noWait);
  assert.equal(runBulk(root).coverage.highConfidenceLinks, 0);
});

test("a failed batch stays retryable, successful checkpoints survive interruption", async t => {
  const root = setup(t);
  let calls = 0;
  await assert.rejects(acquire(root, { batchSize: 1, sleep: noWait, request: async () =>
    calls++ ? new Response("", { status: 403 }) : response([]) }), /paused/);
  const summary = runBulk(root).coverage.archiveSearches;
  assert.ok(summary.failed > 0 && summary.completed > 0);
  assert.equal(summary.noResults, summary.completed);
  const resumed = await acquire(root, { request: async () => response([]), sleep: noWait });
  assert.equal(resumed.jobs, 1);
  assert.equal(runBulk(root).coverage.archiveSearches.completed, 3);
});

test("item metadata excludes derivatives and never confers authorization", () => {
  const data = { metadata: { "access-restricted-item": "true" }, files: [
    { name: "one.flac", source: "original", length: "125.3" },
    { name: "one.mp3", source: "derivative" },
  ] };
  assert.deepEqual(itemEvidence(data), { restricted: true, audioItems: 1, seconds: 125 });
});

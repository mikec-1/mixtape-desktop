import test from "node:test";
import assert from "node:assert/strict";
import { soundCloudId, soundCloudIndex, soundCloudPath } from "./soundcloud-ids.mjs";
import { matchRecording } from "./match.mjs";
import { createStore, materializeCatalogue, runIncrementalMatch } from "./store.mjs";

const rec = { recording: "a", artist: "Example", title: "Moon", guests: ["Vega"], completeness: "Full" };
const upload = { platform: "sc", title: "Example - Moon ft. Vega", source: "sc:123", permalink_url: "https://soundcloud.com/name/moon" };
const binding = { permalink: "name/moon", trackId: 123 };
const legacy = { recording: "a", source: "sc:name/moon", verdict: "accepted" };

test("numeric IDs, track URNs and public paths normalize without losing precision", () => {
  assert.equal(soundCloudId("soundcloud:tracks:123"), "sc:123");
  assert.equal(soundCloudId("9007199254740993"), "sc:9007199254740993");
  assert.equal(soundCloudId(Number.MAX_SAFE_INTEGER + 1), null);
  assert.equal(soundCloudPath("https://m.soundcloud.com/Name/Moon/?utm_source=x"), legacy.source);
  assert.equal(soundCloudPath("https://not-soundcloud.com/name/moon"), null);
  assert.equal(soundCloudPath("https://soundcloud.com/name/sets/moon"), null);
  const result = matchRecording(rec, [upload, { ...upload, source: "soundcloud:tracks:123" }]);
  assert.equal(result.duplicateListings, 1);
  assert.equal(result.autoChoice.source, "sc:123");
  assert.equal(result.autoChoice.link, upload.permalink_url);
});

test("a current path blocks old rejections in either direction without transferring approval", () => {
  const identities = soundCloudIndex([binding]);
  const pathOnly = { title: upload.title, source: legacy.source };
  for (const [listing, rejected] of [[upload, legacy.source], [pathOnly, "sc:123"]]) {
    const m = matchRecording(rec, [listing], { identities, rejectedSources: [rejected] });
    assert.equal(m.autoChoice, null);
  }
  const noPath = { source: upload.source, title: upload.title };
  const duplicate = matchRecording(rec, [noPath, upload], { rejectedSources: [legacy.source] });
  assert.equal(duplicate.autoChoice, null);
  assert.equal(identities.reviewed(legacy).source, legacy.source);
  assert.equal(identities.link(legacy.source), null);
  assert.equal(identities.link(upload.source), upload.permalink_url);
});

test("reused paths and inconsistent IDs are quarantined", () => {
  const identities = soundCloudIndex([binding, { ...binding, trackId: 456 }]);
  assert.equal(identities.link(upload.source), null);
  for (const item of [upload, { ...upload, id: 456 }]) {
    const m = matchRecording(rec, [item], { identities });
    assert.equal(m.autoChoice, null);
    assert.ok(m.excluded[0].reasons.includes("source_identity_conflict"));
  }
});

test("only review-time evidence bridges one recording and upload, never its replacement or playback", async () => {
  const s = createStore();
  s.records.a = rec;
  s.reviews = [legacy];
  s.playbackChecks = [{ recording: "a", source: legacy.source, availability: "authorized_playable" }];
  s.soundCloudBindings = [binding];
  await runIncrementalMatch(s, { rematchAccepted: true, fetchListings: async () => ({ listings: [upload] }) });
  assert.equal(materializeCatalogue(s).pending[0].source, "sc:123");
  s.soundCloudBindings.push({ ...binding, reviewedRecording: "a" });
  const approved = materializeCatalogue(s).accepted[0];
  assert.equal(approved.source, "sc:123");
  assert.equal(approved.availability, "unknown");
  assert.equal(soundCloudIndex(s.soundCloudBindings).reviewed({ ...legacy, recording: "b" }).source, legacy.source);
  s.matchResults.a = matchRecording(rec, [{ ...upload, source: "sc:456", permalink_url: "https://soundcloud.com/name/replacement" }]);
  assert.equal(materializeCatalogue(s).pending[0].replacedFrom, "sc:123");
  assert.deepEqual(s.reviews, [legacy]);
});

test("official track URNs work without legacy IDs and playlist URNs never count", () => {
  const { source, ...metadata } = upload;
  const listing = { ...metadata, urn: "soundcloud:tracks:123" };
  assert.equal(matchRecording(rec, [listing]).autoChoice.source, source);
  assert.equal(matchRecording(rec, [listing], { rejectedSources: [listing.urn] }).autoChoice, null);
  assert.equal(matchRecording(rec, [{ ...listing, id: 123, urn: "soundcloud:playlists:123" }]).autoChoice, null);
});

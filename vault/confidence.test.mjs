import test from "node:test";
import assert from "node:assert/strict";
import { matchRecording, screenListing } from "./match.mjs";
import { canonicalLink } from "./links.mjs";
import { category, resolveTrack } from "./fma.mjs";

const rec = { artist: "Drake", title: "Vital", completeness: "OG File", expectedSeconds: 180 };
const plain = { source: "yt:CYN6Q6JHKa4", title: "Drake - Vital" };

test("title and artist alone cannot pass even with a perfect runtime or disabled score floor", () => {
  for (const listing of [plain, { ...plain, seconds: 180 }, { ...plain, uploader: "Drake", description: "Drake - Vital official original full song" }]) {
    const m = matchRecording({ ...rec, guests: ["Drake"], producers: ["Vital"] }, [listing], { minAutoScore: 0 });
    assert.equal(m.autoChoice, null);
    assert.ok(m.shortlist[0].reasons.includes("no_independent_evidence"));
  }
  assert.equal(screenListing(rec, plain).confidence, "weak");
  assert.equal(screenListing(rec, { ...plain, seconds: 180 }).confidence, "medium");
});

test("credits and uploader evidence are specific, explainable and independent of verdicts", () => {
  const track = { ...rec, guests: ["Guest One"], producers: ["Producer Two"] };
  const upload = { ...plain, description: "Produced by Producer Two" };
  assert.deepEqual(matchRecording(track, [upload]).autoChoice.evidence, ["producer"]);
  assert.equal(matchRecording(track, [{ ...upload, description: "#Producer Two" }]).autoChoice, null);
  assert.equal(matchRecording(track, [{ ...upload, title: "Drake Vital ft. Guest Three" }]).autoChoice, null);
  assert.equal(matchRecording(track, [{ ...plain, uploader: "Fan", verifiedArtist: true }]).autoChoice, null);
  assert.deepEqual(matchRecording(track, [{ ...plain, uploader: "Drake", verifiedArtist: true }]).autoChoice.evidence, ["verified_artist_uploader"]);
  const results = matchRecording(track, [1, 2, 3].map(i => ({ ...plain, source: "yt:" + i })).concat(upload));
  assert.equal(results.autoChoice.source, plain.source);
});

test("the five rejected pilot uploads never re-enter selection with stronger metadata", () => {
  const rejected = ["yt:CYN6Q6JHKa4", "yt:aJ5bDj1OQL0", "yt:-DH5jXqVa_M", "sc:lemarmusic/drake-pistols-1", "yt:YPxHqevy0sw"];
  for (const source of rejected) {
    const listing = { ...plain, source, uploader: "Drake", verifiedArtist: true };
    const result = matchRecording(rec, [listing, listing], { rejectedSources: rejected });
    assert.equal(result.autoChoice, null);
    assert.equal(result.duplicateListings, 1);
    assert.equal(result.decisions[0].outcome, "rejected_history");
  }
});

test("version and alternate-title evidence cannot be inferred from an era or single alias", () => {
  const track = { ...rec, version: "V1", aliases: ["Other Name"] };
  assert.equal(matchRecording(track, [{ ...plain, description: "Made in WLR V1" }]).autoChoice, null);
  assert.equal(matchRecording(track, [{ ...plain, title: "Drake - Other Name" }]).autoChoice, null);
  assert.deepEqual(matchRecording(track, [{ ...plain, title: "Drake - Vital (V1)" }]).autoChoice.evidence, ["version"]);
  assert.equal(matchRecording(track, [{ ...plain, title: "Drake - Vital (V2)" }]).autoChoice, null);
  assert.equal(matchRecording({ ...rec, aliases: ["Other Name"] }, [{ ...plain, title: "Drake - Vital (Other Name)" }]).autoChoice.confidence, "high");
});

test("rejects substitutions and isolates partial uploads", () => {
  for (const label of ["type-beat", "audio disabled", "vocal cover", "AI version", "reacting to", "instrumental", "fan-made", "pitch edit"]) {
    assert.equal(screenListing(rec, { ...plain, title: plain.title + " " + label }).confidence, "rejected");
  }
  for (const label of ["clip", "snippet", "low quality", "incomplete"]) {
    assert.equal(screenListing(rec, { ...plain, title: plain.title + " " + label }).confidence, "supplemental");
  }
  assert.equal(canonicalLink("ia:../other"), null);
  assert.equal(canonicalLink("sc:artist/title"), "https://soundcloud.com/artist/title");
  assert.equal(canonicalLink(plain.source), "https://www.youtube.com/watch?v=CYN6Q6JHKa4");
  assert.equal(category("Just a song", "No Demo"), null);
  assert.equal(category("A song (Demo)", "First"), "Demo");
});

test("a version label alone cannot overcome contradictory runtime or an artist-name title collision", () => {
  const r = { ...rec, version: "V1" };
  const m = screenListing(r, { ...plain, title: "Drake Vital V1", seconds: 420 });
  assert.equal(m.confidence, "medium");
  assert.ok(m.reasons.includes("version_only_runtime_conflict"));
  const upload = { ...plain, title: "Control Alt Deus - Demo 2008" };
  assert.notEqual(screenListing({ artist: "Control Alt Deus", title: "Control", version: "Demo" }, upload).confidence, "high");
});

test("archive album references require exact metadata and remain unverified", () => {
  const license = "https://creativecommons.org/licenses/by/4.0/";
  const track = { title: "Morning", artist: "Singer", seconds: 153 };
  const seed = { origin: { ...track, albumId: "12", licenseClaim: license, source: "fma:3" } };
  const item = { source: "ia:Demo-12", tracks: [track], collection: "freemusicarchive", license };
  const result = resolveTrack(seed, item);
  assert.equal(result.confidence, "high");
  assert.equal(result.availability, "unknown");
  assert.equal(result.reviewStatus, "pending");
  for (const change of [{ tracks: [track, track] }, { restricted: true }, { license: null }, { collection: "other" },
    { source: "ia:Demo-2" }, { tracks: [{ ...track, artist: "Other" }] }]) {
    assert.equal(resolveTrack(seed, { ...item, ...change }), null);
  }
});

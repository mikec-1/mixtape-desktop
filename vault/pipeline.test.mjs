import test from "node:test";
import assert from "node:assert/strict";

import { artistTokens, buildPilotMap, compact, recordingId } from "./ids.mjs";
import { importTracker, parseDuration } from "./import.mjs";
import { matchRecording, planQueries, screenListing } from "./match.mjs";
import { buildCatalogue, catalogue } from "./catalogue.mjs";
import { createBlindBatch, evaluateMatcher, summarizeCatalogue } from "./eval.mjs";

// Self-contained pilot fixture so unit tests remain portable without external files.
const SAMPLE_PILOT = {
  rows: [
    { artist: "Drake", title: "Vital", recording: "pilot:1", source: "yt:CYN6Q6JHKa4", batch: 0 },
    { artist: "Drake", title: "Trance (Drake verse)", recording: "pilot:5", source: "yt:icPwAHmB0H8", batch: 0 },
    { artist: "Drake", title: "Friends With Money", recording: "pilot:11", source: "yt:MI7Xr1Qkqdo", batch: 1 },
    { artist: "Drake", title: "What's Next (Baby Keem)", recording: "pilot:30", source: "yt:HciSqCTzw8g", batch: 2 },
  ],
  reviews: [
    { recording: "pilot:1", source: "yt:CYN6Q6JHKa4", verdict: "rejected" },
    { recording: "pilot:5", source: "yt:icPwAHmB0H8", verdict: "accepted" },
    { recording: "pilot:11", source: "yt:MI7Xr1Qkqdo", verdict: "accepted" },
    { recording: "pilot:30", source: "yt:HciSqCTzw8g", verdict: "accepted" },
  ],
};

test("stable recording IDs separate versions, ignore row position and derive generic artist tokens", () => {
  const a1 = recordingId({ artist: "Drake", title: "Trance" });
  const a2 = recordingId({ artist: "Drake", title: "Trance", version: "Drake verse" });
  const a1Punct = recordingId({ artist: "  drake ", title: "Trance!" });
  assert.notEqual(a1, a2);
  assert.equal(a1, a1Punct);

  // Generic token derivation works across arbitrary artists without hardcoded artist lists.
  assert.ok(artistTokens("Lil Uzi Vert").includes("uzi"));
  assert.ok(artistTokens("Lil Uzi Vert").includes("vert"));
  assert.ok(!artistTokens("Lil Uzi Vert").includes("lil"));
  assert.ok(artistTokens("The Weeknd").includes("weeknd"));
  assert.ok(!artistTokens("The Weeknd").includes("the"));
  assert.ok(artistTokens("Playboi Carti").includes("carti"));
  assert.ok(artistTokens("Drake", ["Drizzy"]).includes("drizzy"));
  assert.equal(compact("3PM In New Orleans"), compact("3 PM in New Orleans!"));
});

test("buildPilotMap resolves exact versions only and never collapses versioned tracks onto unversioned pilot IDs", () => {
  const map = buildPilotMap(SAMPLE_PILOT.rows);
  assert.equal(map.byPilotId.size, 4);

  // Exact matches succeed.
  assert.equal(map.resolve({ artist: "Drake", title: "Vital" }).pilotId, "pilot:1");
  assert.equal(map.resolve({ artist: "Drake", title: "Vital", version: "" }).pilotId, "pilot:1");
  assert.equal(map.resolve("pilot:5").version, "Drake verse");
  assert.equal(map.resolve({ artist: "Drake", title: "Trance", version: "Drake verse" }).pilotId, "pilot:5");
  assert.equal(map.resolve({ artist: "Drake", title: "Trance (Drake verse)" }).pilotId, "pilot:5");
  assert.equal(map.resolve({ artist: "Drake", title: "What's Next", version: "Baby Keem" }).pilotId, "pilot:30");

  // Regression: explicit differing versions must never fall back to a title-only pilot entry.
  assert.equal(map.resolve({ artist: "Drake", title: "Vital", version: "V1" }), null);
  assert.equal(map.resolve({ artist: "Drake", title: "Vital", version: "V2" }), null);
  assert.equal(map.resolve({ artist: "Drake", title: "Trance" }), null);
  assert.equal(map.resolve({ artist: "Drake", title: "Trance", version: "Solo" }), null);
  assert.equal(map.resolve({ artist: "Drake", title: "What's Next" }), null);

  // End-to-end importer regression: Vital [V1] and Vital [V2] get distinct IDs, never pilot:1.
  const csv = [
    "Era,Name,Notes,Track Length,Available Length,Quality",
    "Scorpion,Vital,Original leak,4:20,Full,CDQ",
    "Scorpion,Vital [V1],Early version,4:15,Full,CDQ",
    "Scorpion,Vital [V2],Updated mix,4:22,Full,CDQ",
  ].join("\n");
  const imported = importTracker(csv, { artist: "Drake", tracker: "test", pilotMap: map });
  assert.equal(imported.records.length, 3);
  assert.equal(imported.records[0].recording, "pilot:1");
  assert.notEqual(imported.records[1].recording, "pilot:1");
  assert.notEqual(imported.records[2].recording, "pilot:1");
  assert.notEqual(imported.records[1].recording, imported.records[2].recording);
  assert.equal(imported.corrections.filter(c => c.kind === "duplicate_recording_id").length, 0);

  const result = catalogue(SAMPLE_PILOT.rows, SAMPLE_PILOT.reviews);
  assert.equal(result.accepted.length, 3);
  assert.equal(result.held.length, 1);
  assert.equal(result.pending.length, 0);
});

test("imports two distinct real-world tracker schemas and routes schema drift to corrections", () => {
  // Schema 1: Classic TrackerHub (Drake Unreleased sheet layout)
  const classicCsv = [
    "Era,Name,Notes,Track Length,Leak Date,Type,Available Length,Quality,OG File,Links,Unexpected Col",
    "Certified Lover Boy,,,,,,,,,,",
    ',Yves Slatt Laurent (feat. Young Thug),Produced by Wheezy. Leaked studio export.,3:24,2023-05-01,Throwaway,OG File,Lossless,YSL_OG_0501.wav,https://example.invalid/1,extra',
    ',Not Around (aka TSU),Later released as TSU on Certified Lover Boy.,3:52,2020-04-12,Demo,Full,CD Quality,,https://example.invalid/2,',
    ',Shopping Spree / Bal Harbour,Solo track.,2:51,2024-02-01,Throwaway,Full,Low Quality,,,',
    ',*Club Preview*,Recorded from IG Live.,bad-time,2024-03-01,Throwaway,Snippet,Recording,,,',
    ',,Missing title row should go to corrections,2:00,,Throwaway,Full,CDQ,,,',
  ].join("\n");

  const classic = importTracker(classicCsv, {
    artist: "Drake",
    artistAliases: ["Drizzy"],
    tracker: "drake-sheet",
    sheet: "Unreleased",
    schema: "tracker-classic",
  });

  assert.equal(classic.schemaReport.schema, "tracker-classic");
  assert.deepEqual(classic.schemaReport.unknownHeaders, ["Unexpected Col"]);
  assert.equal(classic.records.length, 4);

  const ysl = classic.records.find(r => r.title === "Yves Slatt Laurent");
  assert.equal(ysl.era, "Certified Lover Boy");
  assert.equal(ysl.completeness, "OG File");
  assert.equal(ysl.quality, "lossless");
  assert.deepEqual(ysl.guests, ["Young Thug"]);
  assert.deepEqual(ysl.producers, ["Wheezy"]);
  assert.equal(ysl.availability, "unknown");

  const notAround = classic.records.find(r => r.title === "Not Around");
  assert.equal(notAround.releaseStatus, "renamed_release");
  assert.equal(notAround.releasedAs, "TSU");
  assert.deepEqual(notAround.aliases, ["TSU"]);

  const shopping = classic.records.find(r => r.title === "Shopping Spree");
  assert.deepEqual(shopping.aliases, ["Bal Harbour"]);
  assert.equal(shopping.quality, "lq");

  const snippet = classic.records.find(r => r.title === "Club Preview");
  assert.equal(snippet.placeholderTitle, true);
  assert.equal(snippet.completeness, "Snippet");
  assert.equal(snippet.quality, "recording");

  // Corrections captured unknown column, malformed duration and missing title explicitly.
  const kinds = classic.corrections.map(c => c.kind);
  assert.ok(kinds.includes("schema_unknown_columns"));
  assert.ok(kinds.includes("malformed_duration"));
  assert.ok(kinds.includes("missing_required_fields"));

  // Schema 2: Extended TrackerHub v2 (Lil Uzi Vert tracker layout with dedicated credit/alias columns)
  const extendedTsv = [
    "Era\tName\tAlternate Names\tProducers\tFeatures\tNotes\tFile Date\tLeak Date\tLength\tQuality\tLeak Status\tOG Filename\tLinks",
    "Barter 16\tMargiela\tUmbrella\tBnyx\t\tFull studio bounce\t2023-07-04\t2023-08-20\t3:15\tCDQ\tFull\t\t",
    "Eternal Atake [V1]\t1600 (OG Intro)\t1600 Rager Anthem\tOogie Mane\t\tOriginal intro intact\t2018-06-01\t2018-10-12\t4:41\tLossless\tOG File\t1600_OG.wav\t",
    "Barter 16\tHalf Track\t\tWheezy\t\tOpen second verse\t2023-07-10\t2023-09-01\t1:48\tCDQ\tIncomplete\t\t",
  ].join("\n");

  const extended = importTracker(extendedTsv, {
    artist: "Lil Uzi Vert",
    tracker: "uzi-sheet",
    sheet: "Unreleased",
    format: "tsv",
    schema: "auto",
  });
  assert.equal(extended.schemaReport.schema, "tracker-extended");
  assert.equal(extended.records.length, 3);
  assert.deepEqual(extended.records[0].aliases, ["Umbrella"]);
  assert.deepEqual(extended.records[0].producers, ["Bnyx"]);
  assert.equal(extended.records[1].version, "OG Intro");
  assert.equal(extended.records[1].completeness, "OG File");
  assert.equal(extended.records[2].completeness, "Incomplete");

  // Duration parser edge cases.
  assert.deepEqual(parseDuration("4:13"), { seconds: 253, malformed: false });
  assert.deepEqual(parseDuration("3:45 (Incomplete snippet)"), { seconds: 225, malformed: false });
  assert.deepEqual(parseDuration("N/A"), { seconds: null, malformed: false });
  assert.deepEqual(parseDuration("approx 3m"), { seconds: null, malformed: true });
});

test("query planner avoids blanket unreleased suffix and adds targeted collision fallback", () => {
  const standard = planQueries({
    artist: "Drake",
    title: "Friends With Money",
    guests: ["Tommy Gunnz"],
    aliases: [],
    releaseStatus: "unknown",
  });
  assert.equal(standard.queries[0].query, "Drake Friends With Money Tommy Gunnz");
  assert.equal(standard.queries[1].query, "Drake Friends With Money");
  assert.ok(!standard.queries.some(q => /\bunreleased\b/i.test(q.query)));

  const collision = planQueries({
    artist: "Drake",
    title: "What's Next",
    guests: ["Baby Keem"],
    version: "Baby Keem",
    releaseStatus: "alternate_version",
  });
  assert.ok(collision.queries.some(q => q.kind === "release_collision_fallback" && /Baby Keem unreleased/i.test(q.query)));
});

test("reproduces Batch 0-3 lessons and blocks false positives without breaking genuine titles", () => {
  // 1. Vital: muted in description is excluded even with exact title & duration.
  const vital = screenListing(
    { artist: "Drake", title: "Vital", expectedSeconds: 260, completeness: "Full" },
    { source: "yt:CYN6Q6JHKa4", title: "Drake - Vital", description: "Notice: audio was muted due to claim.", seconds: 260 }
  );
  assert.equal(vital.outcome, "excluded");
  assert.ok(vital.reasons.includes("muted_or_removed"));

  // 2. Zodiac Sign: exact-duration instrumental is excluded; duration never proves vocals.
  const zodiac = screenListing(
    { artist: "Drake", title: "Zodiac Sign", expectedSeconds: 215, completeness: "Full" },
    { source: "yt:-DH5jXqVa_M", title: "Drake - Zodiac Sign (Official Instrumental)", seconds: 215 }
  );
  assert.equal(zodiac.outcome, "excluded");
  assert.ok(zodiac.reasons.includes("instrumental_or_beat"));

  // 3. Conflicting producer credit is rejected, while valid co-producer credit is accepted.
  const recProd = { artist: "Drake", title: "150 Freestyle", producers: ["Conductor Williams"], completeness: "Full" };
  const badProd = screenListing(recProd, { source: "yt:bad1", title: "Drake - 150 Freestyle (Prod. FakeBeats)", seconds: 170 });
  const goodCoProd = screenListing(recProd, { source: "yt:good1", title: "Drake - 150 Freestyle (Prod. Conductor Williams & Vinylz)", seconds: 170 });
  assert.equal(badProd.outcome, "excluded");
  assert.ok(badProd.reasons.includes("credit_conflict"));
  assert.equal(goodCoProd.outcome, "shortlisted");
  assert.equal(goodCoProd.signals.creditMatch, true);

  // 4. Studio footage & jump-to-10-min uploads excluded; clean SC upload without duration wins.
  const recKarma = { artist: "Drake", title: "Real Bad Karma", guests: ["Bryson Tiller"], completeness: "Full" };
  const matchKarma = matchRecording(recKarma, [
    { source: "yt:jump", platform: "yt", rank: 1, title: "Drake ft Bryson Tiller - Real Bad Karma", description: "Jump ten minutes for the actual song", seconds: 720 },
    { source: "sc:shadow/drake-real-bad-karma", platform: "sc", rank: 1, title: "Drake ft Bryson Tiller - Real Bad Karma", seconds: null },
  ]);
  assert.equal(matchKarma.autoChoice.source, "sc:shadow/drake-real-bad-karma");
  assert.equal(matchKarma.autoChoice.signals.durationStatus, "unknown");
  assert.equal(matchKarma.excluded[0].reasons[0], "compilation_or_mixtape");

  // 5. Full mixtape vs single song (Barter vs Barter 16 Full Mixtape).
  const recBarter = { artist: "Lil Uzi Vert", title: "Barter", completeness: "Full" };
  const matchBarter = matchRecording(recBarter, [
    { source: "yt:tape", platform: "yt", rank: 1, title: "Lil Uzi Vert - Barter 16 (Full Mixtape)", seconds: 2400 },
    { source: "yt:song", platform: "yt", rank: 2, title: "Lil Uzi Vert - Barter (Barter 16)", seconds: 161 },
  ]);
  assert.equal(matchBarter.autoChoice, null);
  assert.equal(matchBarter.shortlist[0].source, "yt:song");
  assert.ok(matchBarter.excluded[0].reasons.includes("compilation_or_mixtape"));

  // 6. Alias match beats pitch edit (Margiela / Umbrella).
  const recMargiela = { artist: "Lil Uzi Vert", title: "Margiela", aliases: ["Umbrella"], completeness: "Full" };
  const matchMargiela = matchRecording(recMargiela, [
    { source: "sc:pitch/lil-uzi-vert-margiela", platform: "sc", rank: 1, title: "Lil Uzi Vert - Margiela (Pitched)" },
    { source: "sc:raripsd/lil-uzi-vert-umbrella", platform: "sc", rank: 2, title: "Umbrella" },
  ]);
  assert.equal(matchMargiela.autoChoice, null);
  assert.equal(matchMargiela.shortlist[0].source, "sc:raripsd/lil-uzi-vert-umbrella");
  assert.equal(matchMargiela.shortlist[0].signals.aliasMatch, true);

  // 7. Minor spelling variant (Triumph / Trump Tower) + alternate guest version (Baby Keem).
  const tower = screenListing(
    { artist: "Drake", title: "Trump Tower", completeness: "Full" },
    { source: "yt:tower", title: "Drake - Triumph Tower", seconds: 308 }
  );
  assert.equal(tower.outcome, "shortlisted");
  assert.equal(tower.signals.titleFuzzy, true);

  const keemRec = { artist: "Drake", title: "What's Next", guests: ["Baby Keem"], version: "Baby Keem", releaseStatus: "alternate_version", completeness: "Full" };
  const plainRelease = screenListing(keemRec, { source: "yt:plain", title: "Drake - What's Next (Official Audio)", seconds: 178 });
  const keemVerse = screenListing(keemRec, { source: "yt:keem", title: "Drake - What's Next (feat. Baby Keem) Unreleased Verse", seconds: 252 });
  assert.equal(plainRelease.outcome, "excluded");
  assert.ok(plainRelease.reasons.includes("version_mismatch"));
  assert.equal(keemVerse.outcome, "shortlisted");

  // 8. Word-boundary & song-title protection: genuine songs named "Cover Me" / "Slowed Down" survive.
  const coverMe = screenListing(
    { artist: "Frank Ocean", title: "Cover Me", completeness: "Full" },
    { source: "yt:cm1", title: "Frank Ocean - Cover Me", seconds: 210 }
  );
  const coverMeAI = screenListing(
    { artist: "Frank Ocean", title: "Cover Me", completeness: "Full" },
    { source: "yt:cm2", title: "Frank Ocean - Cover Me (AI Cover)", seconds: 210 }
  );
  assert.equal(coverMe.outcome, "shortlisted");
  assert.equal(coverMeAI.outcome, "excluded");
  assert.ok(coverMeAI.reasons.includes("cover_or_ai"));

  // 9. Failed search stays unknown and abstains cleanly; short clip goes to supplemental, not excluded.
  const failed = matchRecording({ recording: "r:1", artist: "Frank Ocean", title: "Changes" }, [], { searchFailed: true });
  assert.equal(failed.autoChoice, null);
  assert.equal(failed.abstainReason, "search_failed");
  assert.equal(failed.availability, "unknown");

  const clip = matchRecording(
    { recording: "r:2", artist: "Frank Ocean", title: "Changes", completeness: "Full", expectedSeconds: 200 },
    [{ source: "yt:snip", title: "Frank Ocean - Changes (Snippet)", seconds: 28 }]
  );
  assert.equal(clip.autoChoice, null);
  assert.equal(clip.abstainReason, "only_supplemental");
  assert.equal(clip.supplemental.length, 1);
});

test("end-to-end unseen artist pipeline, decision preservation, supplemental bucket and blind batch", () => {
  // Unseen artist (not in pilot.json or SELECTION.md): Frank Ocean
  const trackerCsv = [
    "Era,Name,Alternate Names,Producers,Features,Notes,Length,Quality,Leak Status,OG Filename",
    "Blonde,Changes,,Vegyn,Rosalia,Full studio leak,3:42,CDQ,Full,",
    "Blonde,These Days,,Malay,,Original studio bounce,4:05,Lossless,OG File,TheseDays_OG.wav",
    "Blonde,Spaceman,,Buddy Ross,,Rough demo rip,2:58,Low Quality,Full,",
    "Channel Orange,Feelings Gone,,Pharrell,,CDQ snippet only,0:45,CDQ,Snippet,",
    "Endless,Little Demon (feat. Skepta),,Arca,Skepta,Alternate studio version,3:10,CDQ,Full,",
    "Blonde,Nikes (Alternate),,Malay,,Alternate vocal take,5:14,CDQ,Full,",
  ].join("\n");

  const imported = importTracker(trackerCsv, {
    artist: "Frank Ocean",
    tracker: "frank-tracker",
    sheet: "Unreleased",
    schema: "auto",
  });
  assert.equal(imported.records.length, 6);

  const byTitle = Object.fromEntries(imported.records.map(r => [r.title, r]));
  const listingsByRec = {
    [byTitle["Changes"].recording]: [
      { source: "yt:fo-bad", platform: "yt", rank: 1, title: "Frank Ocean - Changes (Slowed + Reverb)", seconds: 250 },
      { source: "yt:fo-good", platform: "yt", rank: 2, title: "Frank Ocean - Changes (feat. Rosalia) prod. Vegyn", seconds: 221 },
    ],
    [byTitle["These Days"].recording]: [
      { source: "yt:fo-old-rej", platform: "yt", rank: 1, title: "Frank Ocean - These Days", seconds: 245 },
      { source: "sc:archive/frank-ocean-these-days", platform: "sc", rank: 1, title: "Frank Ocean - These Days (prod. Malay)" },
    ],
    [byTitle["Spaceman"].recording]: [
      { source: "yt:fo-space", platform: "yt", rank: 1, title: "Frank Ocean - Spaceman (prod. Buddy Ross)", seconds: 178 },
    ],
    [byTitle["Feelings Gone"].recording]: [
      { source: "yt:fo-fg", platform: "yt", rank: 1, title: "Frank Ocean - Feelings Gone (CDQ Snippet)", seconds: 45 },
    ],
    [byTitle["Little Demon"].recording]: [
      { source: "yt:fo-ld-new", platform: "yt", rank: 1, title: "Frank Ocean - Little Demon (feat. Skepta) prod. Arca", seconds: 190 },
    ],
    [byTitle["Nikes"].recording]: [],
  };

  // Historical reviews: one previously rejected upload (must stay excluded), one accepted on an older source (replacement must become pending!).
  const reviews = [
    { recording: byTitle["These Days"].recording, source: "yt:fo-old-rej", verdict: "rejected", reviewerKind: "team" },
    { recording: byTitle["Little Demon"].recording, source: "yt:fo-ld-old", verdict: "accepted", reviewerKind: "team", tags: ["full"] },
  ];

  const rejectedByRec = new Map([[byTitle["These Days"].recording, new Set(["yt:fo-old-rej"])]]);
  const matchResults = imported.records.map(rec =>
    matchRecording(rec, listingsByRec[rec.recording] ?? [], {
      rejectedSources: rejectedByRec.get(rec.recording),
      searchFailed: rec.title === "Nikes",
    })
  );

  const state = buildCatalogue({
    records: imported.records,
    matchResults,
    reviews,
    corrections: imported.corrections,
  });

  // Never auto-accepted: Changes, These Days, Spaceman (rough LQ full), and Little Demon (replaced source) are all pending!
  assert.equal(state.accepted.length, 0);
  assert.equal(state.pending.length, 4);
  assert.equal(state.supplemental.length, 1); // Feelings Gone snippet kept separately, never permanently excluded.
  assert.equal(state.abstained.length, 1);    // Nikes searchFailed stays abstained & availability unknown.

  const littleDemon = state.pending.find(p => p.title === "Little Demon");
  assert.equal(littleDemon.reviewStatus, "pending");
  assert.equal(littleDemon.replacedFrom, "yt:fo-ld-old");
  assert.equal(littleDemon.reviewerKind, null);
  assert.ok(state.corrections.some(c => c.kind === "source_replaced_needs_review" && c.recording === littleDemon.recording));

  const spaceman = state.pending.find(p => p.title === "Spaceman");
  assert.equal(spaceman.quality, "lq");
  assert.equal(spaceman.availability, "unknown");

  const theseDays = state.pending.find(p => p.title === "These Days");
  assert.equal(theseDays.source, "sc:archive/frank-ocean-these-days");

  // Metrics report songs, versions, supplemental, abstentions, low-quality and coverage separately.
  const summary = summarizeCatalogue(state);
  assert.equal(summary.distinctSongs, 6);
  assert.equal(summary.distinctVersions, 6);
  assert.equal(summary.counts.lowQualityFull, 1);
  assert.equal(summary.supplementalByKind.snippet, 1);
  assert.equal(summary.abstainedByReason.search_failed, 1);
  assert.equal(summary.artists["Frank Ocean"].coverageTarget, 30);
  assert.equal(summary.limit, null);

  // Blind listening batch strips internal scores, match signals and verdicts.
  const batch = createBlindBatch(state.pending, { artist: "Frank Ocean", size: 10 });
  assert.equal(batch.blind, true);
  assert.equal(batch.actualSize, 4); // Never pads thin catalogues.
  for (const track of batch.tracks) {
    assert.equal("matchScore" in track, false);
    assert.equal("signals" in track, false);
    assert.equal("reviewStatus" in track, false);
  }

  // Offline evaluation separates auto top-1 vs shortlist hit rate.
  const postListenerTruth = [
    { recording: byTitle["Changes"].recording, source: "yt:fo-good", verdict: "accepted" },
    { recording: byTitle["These Days"].recording, source: "sc:archive/frank-ocean-these-days", verdict: "accepted" },
    { recording: byTitle["Spaceman"].recording, source: "yt:fo-space", verdict: "accepted" },
  ];
  const metrics = evaluateMatcher(matchResults, postListenerTruth);
  assert.equal(metrics.autoTop1.acceptedHits, 3);
  assert.equal(metrics.autoTop1.rejectedFalsePositives, 0);
  assert.equal(metrics.autoTop1.precisionOnJudged, 1);
  assert.equal(metrics.searchFailed, 1);
});

test("handles custom tracker aliases, duplicate collisions, query windows, uploader traps and multi-artist caps", () => {
  // Custom third-party schema mapped via headerAliases with zero code changes.
  const customCsv = [
    "Album Cycle,Track Title,Featured,Beatmaker,Runtime,Leak State",
    "WLR V2,Molly,,Pi'erre Bourne,3:02,Full",
    "WLR V2,Molly,,Pi'erre Bourne,3:02,Full",
    "WLR V2,2 Many Freaks (Solo),,,2:41,Full",
  ].join("\n");

  const imported = importTracker(customCsv, {
    artist: "Playboi Carti",
    tracker: "carti-custom",
    headerAliases: {
      "Album Cycle": "era",
      "Track Title": "title",
      "Featured": "guests",
      "Beatmaker": "producers",
      "Runtime": "trackLength",
      "Leak State": "status",
    },
  });
  assert.ok(imported.corrections.some(c => c.kind === "duplicate_recording_id"));

  // Solo version conflicted by feature, uploader red flag, short-title artist guard, and per-query window cap.
  const soloRec = imported.records.find(r => r.title === "2 Many Freaks");
  const soloConflict = screenListing(soloRec, {
    source: "yt:feat-clash",
    title: "Playboi Carti - 2 Many Freaks (feat. Random Guest)",
    seconds: 161,
  });
  assert.equal(soloConflict.outcome, "excluded");
  assert.ok(soloConflict.reasons.includes("credit_conflict"));

  const uploaderTrap = screenListing(
    { artist: "Playboi Carti", title: "Molly", completeness: "Full" },
    { source: "yt:beat-ch", title: "Playboi Carti - Molly", uploader: "Carti Type Beats", seconds: 182 }
  );
  assert.equal(uploaderTrap.outcome, "excluded");
  assert.ok(uploaderTrap.reasons.includes("uploader_red_flag"));

  const wrongArtistShortTitle = screenListing(
    { artist: "Lil Uzi Vert", title: "Quarter", completeness: "Full" },
    { source: "yt:other", title: "Quarter - Official Audio", uploader: "Unrelated Band", seconds: 130 }
  );
  assert.equal(wrongArtistShortTitle.outcome, "excluded");
  assert.ok(wrongArtistShortTitle.reasons.includes("artist_mismatch"));

  const scMissingArtist = screenListing(
    { artist: "Playboi Carti", title: "Molly", completeness: "Full" },
    { source: "sc:someone/molly-full", platform: "sc", title: "Molly" }
  );
  assert.equal(scMissingArtist.outcome, "excluded");
  assert.ok(scMissingArtist.reasons.includes("artist_mismatch"));

  // Window trimming respects top 3 YT / top 2 SC per query and logs trimmed hits.
  const mollyRec = imported.records[0];
  const windowed = matchRecording(mollyRec, [
    { source: "yt:1", platform: "yt", query: "q1", rank: 1, title: "Playboi Carti - Molly" },
    { source: "yt:2", platform: "yt", query: "q1", rank: 2, title: "Playboi Carti - Molly" },
    { source: "yt:3", platform: "yt", query: "q1", rank: 3, title: "Playboi Carti - Molly" },
    { source: "yt:4", platform: "yt", query: "q1", rank: 4, title: "Playboi Carti - Molly" },
  ]);
  assert.equal(windowed.shortlist.length, 3);
  assert.equal(windowed.decisions[3].outcome, "window_trimmed");

  // Multi-artist cap: caps each artist independently, preserves accepted items and never pads thin artists.
  const multiState = buildCatalogue({
    records: [
      { recording: "a:1", artist: "Artist A", title: "Accepted Song", completeness: "Full", source: "yt:a1" },
      { recording: "a:2", artist: "Artist A", title: "Pending 1", completeness: "Full", source: "yt:a2" },
      { recording: "a:3", artist: "Artist A", title: "Pending 2", completeness: "Full", source: "yt:a3" },
      { recording: "b:1", artist: "Artist B", title: "Only Song", completeness: "Full", source: "yt:b1" },
    ],
    reviews: [{ recording: "a:1", source: "yt:a1", verdict: "accepted", reviewerKind: "team" }],
    limit: 2,
  });
  assert.equal(multiState.accepted.length, 1);
  assert.equal(multiState.pending.length, 2); // 1 from Artist A (since accepted took slot 1) + 1 from Artist B
  assert.equal(multiState.overflow.length, 1); // Artist A's second pending overflows cap=2
  assert.equal(multiState.accepted[0].reviewerKind, "team");
  assert.equal(multiState.pending[0].reviewerKind, null);

  // Pilot ID bridge: replacing source on pilot:11 resets it to pending and queues a correction.
  const pilotMap = buildPilotMap(SAMPLE_PILOT.rows);
  const replacedPilot = buildCatalogue({
    records: [{
      recording: pilotMap.resolve("pilot:11").recordingId,
      artist: "Drake",
      title: "Friends With Money",
      completeness: "Full",
      source: "yt:new-replacement-upload",
    }],
    reviews: SAMPLE_PILOT.reviews,
    pilotMap,
  });
  assert.equal(replacedPilot.accepted.length, 0);
  assert.equal(replacedPilot.pending.length, 1);
  assert.equal(replacedPilot.pending[0].replacedFrom, "yt:MI7Xr1Qkqdo");
  assert.ok(replacedPilot.corrections.some(c => c.kind === "source_replaced_needs_review"));
});

test("real-world tracker and listing regressions (multiline headers, footers, word-boundary artist, edits, previews)", () => {
  // Real-world multiline header with Discord promo, era stats banner, divider, footer, emojis, trailing *, ?:??, OG Filename line.
  const realShapeCsv = [
    'Era,"Name\n(Check out the tracker website!)","Notes\n(Join Discord!)",Track Length,File Date,Leak Date,Available Length,Quality,Link(s)',
    '"1 OG File(s)\n2 Full\n0 Snippet","Before So Far Gone","(10/24/1986) Bio","","","Summary text","","",""',
    '"","Snippets","","","","","","",""',
    '"Before So Far Gone","⭐️ Doing His Thing\n(prod. T. Slack)\n(Alt Name)","OG Filename: Song feat. Wrong Noise 01.wav\nReal note.","?:??","","","OG File","High Quality","https://example.invalid/1"',
    '"Before So Far Gone","Dr. Dre - ???","Untitled feature","","","","Confirmed","Not Available",""',
    '"","What does each emoji ranking represent?","FAQ footer row","","","","FAQ text","",""',
  ].join("\n");

  const imported = importTracker(realShapeCsv, { artist: "Drake", tracker: "real-shape" });
  assert.equal(imported.records.length, 1);
  assert.equal(imported.records[0].title, "Doing His Thing");
  assert.deepEqual(imported.records[0].producers, ["T. Slack"]);
  assert.deepEqual(imported.records[0].aliases, ["Alt Name"]);
  assert.deepEqual(imported.records[0].guests, []); // OG Filename line must not pollute guest credits.
  assert.equal(imported.records[0].ogFilename, "Song feat. Wrong Noise 01.wav");
  assert.equal(imported.records[0].expectedSeconds, null);
  assert.equal(imported.corrections.filter(c => c.kind === "malformed_duration").length, 0);
  assert.equal(imported.schemaReport.skippedBanners, 1);
  assert.equal(imported.schemaReport.skippedDividers, 1);
  assert.equal(imported.schemaReport.skippedFooters, 1);
  assert.equal(imported.schemaReport.skippedUnidentifiable, 1);

  // Word-boundary artist check: "Drake" must never match "Drakeo The Ruler".
  const drakeo = screenListing(
    { artist: "Drake", title: "I Could Never", completeness: "Full" },
    { source: "sc:thizz/drakeo", platform: "sc", title: "SOB x RBE x DrakeO The Ruler - I Could Never", seconds: 226 }
  );
  assert.equal(drakeo.outcome, "excluded");
  assert.ok(drakeo.reasons.includes("artist_mismatch"));

  // Podcast, bass boosted, beat-swap fan edit, long loop, and generic "Freestyle" alias guards.
  const podcast = screenListing(
    { artist: "Drake", title: "Zodiac Sign", guests: ["Jessie Reyez"], completeness: "Full" },
    { source: "yt:pod", title: "Drake and Jessie Reyez on 'Zodiac Sign' | The Joe Budden Podcast", seconds: 847 }
  );
  assert.equal(podcast.outcome, "excluded");
  assert.ok(podcast.reasons.includes("reaction_or_footage"));

  const bassBoosted = screenListing(
    { artist: "Playboi Carti", title: "Mosh Pit", completeness: "Full" },
    { source: "yt:bb", title: "Playboi Carti - Moshpit [BASS BOOSTED]", seconds: 188 }
  );
  assert.equal(bassBoosted.outcome, "excluded");
  assert.ok(bassBoosted.reasons.includes("speed_or_pitch_edit"));

  const beatSwap = screenListing(
    { artist: "Playboi Carti", title: "Motivated", producers: ["MexikoDro"], completeness: "Full" },
    { source: "sc:swap", platform: "sc", title: "Playboi Carti - Motivated (prod. MexikoDro)", description: "replaced the beat so it is listenable now", seconds: 230 }
  );
  assert.equal(beatSwap.outcome, "excluded");
  assert.ok(beatSwap.reasons.includes("remix_or_edit"));

  const longLoop = screenListing(
    { artist: "Playboi Carti", title: "Ain't Rockin' Gold", expectedSeconds: 127, completeness: "Full" },
    { source: "sc:loop", platform: "sc", title: "Playboi Carti - Ain't Rockin' Gold", seconds: 603 }
  );
  assert.equal(longLoop.outcome, "excluded");
  assert.ok(longLoop.reasons.includes("compilation_or_mixtape"));

  const genericAlias = screenListing(
    { artist: "Playboi Carti", title: "Load It", aliases: ["Freestyle"], completeness: "Full" },
    { source: "sc:other", platform: "sc", title: "Playboi Carti - Chill Freestyle", seconds: 124 }
  );
  assert.equal(genericAlias.outcome, "excluded");
  assert.ok(genericAlias.reasons.includes("title_mismatch"));

  // SoundCloud Go+ previewOnly goes to supplemental, never shortlisted as full song.
  const preview = screenListing(
    { artist: "Playboi Carti", title: "Faith", completeness: "Full" },
    { source: "sc:go-plus", platform: "sc", title: "Playboi Carti - Faith", previewOnly: true, policy: "SNIP", seconds: 30 }
  );
  assert.equal(preview.outcome, "supplemental");
  assert.ok(preview.reasons.includes("preview_only"));
});

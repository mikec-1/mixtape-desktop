import { soundCloudIndex } from "./soundcloud-ids.mjs";
import { albumQueries, albumItems, resolveTrack } from "./fma.mjs";
import { canonicalLink } from "./links.mjs";
import { cachedSearch, itemCheck, roundRobin } from "./archive.mjs";
import { measure } from "./metrics.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve, extname, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPilotMap, key, songKey } from "./ids.mjs";
import { importTracker } from "./import.mjs";
import { indexReviews } from "./catalogue.mjs";
import { matchRecording, planQueries } from "./match.mjs";
import { evaluateMatcher, summarizeCatalogue } from "./eval.mjs";
import { getCachedListings, loadStore, saveStore, materializeCatalogue } from "./store.mjs";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const hash = data => createHash("sha256").update(data).digest("hex");
const unique = values => [...new Set(values)];
const eligible = r => ["Full", "OG File"].includes(r.completeness) && r.releaseStatus !== "released";
const low = r => ["lq", "recording"].includes(r.quality);

function write(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = path + "." + process.pid + ".tmp";
  writeFileSync(temp, JSON.stringify(data, null, 2) + "\n");
  renameSync(temp, path);
}

function discover(dir, formats) {
  if (!existsSync(dir)) return [];
  const files = [];
  function visit(prefix) {
    for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
      if (entry.name.startsWith(".") || /(?:credential|token|secret|password)/i.test(entry.name)) continue;
      const file = join(prefix, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && formats.includes(extname(file).toLowerCase())) files.push(file);
    }
  }
  visit("");
  return files.sort();
}

// A checkpoint belongs to one input. Never publish an old shard after its input fails or disappears.
function ingest(root, out, pilotMap, errors) {
  const dir = join(root, "research", "trackers");
  const config = join(root, "research", "sources.json");
  const sources = existsSync(config) ? read(config) : {};
  const revision = hash(readFileSync(new URL("import.mjs", import.meta.url)) + readFileSync(new URL("ids.mjs", import.meta.url)) + JSON.stringify([...pilotMap.byPilotId]));
  const reports = [], rows = [], corrections = [];
  let reused = 0;
  for (const file of discover(dir, [".csv", ".tsv", ".json"])) {
    if (sources[file] === false) continue;
    const format = extname(file).slice(1).toLowerCase();
    const artist = file.includes("/") ? file.split("/")[0] : basename(file, extname(file));
    const options = { artist, ...sources[file], tracker: file, format };
    try {
      const raw = readFileSync(join(dir, file), "utf8");
      const fingerprint = hash(revision + JSON.stringify(options) + raw);
      const path = join(out, "cache", hash(file) + ".json");
      let result;
      try {
        const cached = read(path);
        if (cached.fingerprint === fingerprint) result = cached.result;
      } catch { /* Missing or interrupted cache. */ }
      if (result) reused++;
      else {
        const input = format === "json" ? JSON.parse(raw) : raw;
        if (format === "json" && !Array.isArray(input)) throw new Error("Expected JSON row array");
        result = importTracker(input, { ...options, pilotMap });
        if (!result.records.length || result.schemaReport?.missingRequired.length) throw new Error("No usable rows or missing headers");
        for (const r of result.records) delete r.trackerLinks;
        write(path, { fingerprint, result });
      }
      reports.push({ file, artist: options.artist, ...result.schemaReport });
      rows.push(...result.records);
      corrections.push(...result.corrections.filter(c => c.kind !== "duplicate_recording_id"));
    } catch (e) {
      errors.push({ file, reason: e instanceof SyntaxError ? "Invalid tracker JSON" : e.message });
    }
  }
  return { reports, rows, corrections, reused };
}

export function consolidate(rows, corrections, ambiguous) {
  const records = {};
  for (const [id, group] of Object.entries(Object.groupBy(rows, r => r.recording))) {
    const credits = r => r.guests.map(key).sort().join(",");
    const differs = f => unique(group.map(f).filter(Boolean)).length > 1;
    // Preserve conflicting takes for comparison. No old verdict or search can resolve a split by title.
    const eras = unique(group.map(r => key(r.era)).filter(Boolean));
    const eraConflict = eras.filter(e => /^\d{4}$/.test(e)).length > 1 || eras.filter(e => !/^\d{4}$/.test(e)).length > 1;
    const durations = group.map(r => r.expectedSeconds).filter(Boolean);
    if (eraConflict || differs(credits) || differs(r => key(r.ogFilename))
        || differs(r => r.releaseStatus === "released" ? "released" : "other")
        || Math.max(...durations) - Math.min(...durations) > 15) {
      ambiguous.add(id);
    }
    const releaseConflict = group.some(r => r.releaseStatus === "released") && group.some(eligible);
    const groups = ambiguous.has(id) ? Object.groupBy(group, r => JSON.stringify([
      key(r.era), credits(r), key(r.ogFilename), r.expectedSeconds, r.releaseStatus === "released",
    ])) : { "": group };
    if (ambiguous.has(id)) corrections.push({ kind: "ambiguous_identity", recording: id, variants: Object.keys(groups).length });
    for (const [signature, copies] of Object.entries(groups)) {
      copies.sort((a, b) => Number(eligible(b)) - Number(eligible(a)) || Number(low(a)) - Number(low(b))
        || Number(Boolean(b.expectedSeconds)) - Number(Boolean(a.expectedSeconds)) || a.provenance.rowHash.localeCompare(b.provenance.rowHash));
      const r = { ...copies[0] };
      if (signature) {
        r.recording = r.canonicalId = id + ":" + hash(signature).slice(0, 16);
        r.pilotId = null;
        r.ambiguous = true;
        if (releaseConflict) r.releaseConflict = true;
      }
      for (const field of ["aliases", "artistAliases", "guests", "producers"]) r[field] = unique(copies.flatMap(c => c[field]));
      r.origins = copies.map(c => c.provenance);
      records[r.recording] = r;
    }
  }
  return records;
}

function snapshots(root, errors, reviews) {
  const dir = join(root, "research", "snapshots");
  const byId = new Map(), benchmarks = {};
  const identities = soundCloudIndex();
  for (const file of discover(dir, [".json"])) {
    try {
      const batch = read(join(dir, file));
      if (!Array.isArray(batch) || batch.some(x => !x?.recording?.recording || !Array.isArray(x.listings)
        || x.listings.some(l => !l || !String(identities.listing(l).source ?? "").trim()))) throw new Error();
      // Replay independently of the production matcher’s rejection history.
      const trials = batch.map(x => matchRecording(x.recording, x.listings, { searchFailed: x.searchFailed }));
      benchmarks[file] = { results: batch.reduce((sum, x) => sum + x.listings.length, 0), ...evaluateMatcher(trials, reviews) };
      for (const x of batch) {
        const id = x.recording.recording;
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(x);
      }
    } catch {
      errors.push({ file, reason: "Invalid listing snapshot" });
    }
  }
  return { byId, benchmarks };
}

export function runBulk(root) {
  const out = join(root, "bulk");
  const history = join(root, "pilot.json");
  const pilot = existsSync(history) ? read(history) : { rows: [], reviews: [] };
  const pilotMap = buildPilotMap(pilot.rows);
  const errors = [];
  const { rows, reports, corrections, reused } = ingest(root, out, pilotMap, errors);
  if (!rows.length) throw new Error("No usable trackers. Previous catalogue retained. " + JSON.stringify(errors));
  const path = join(out, "store.json");
  const store = loadStore(path);
  const ambiguous = new Set(store.identitySplits);
  store.records = consolidate(rows, corrections, ambiguous);
  store.identitySplits = [...ambiguous];
  store.corrections = corrections;
  store.matchResults = {};
  const { byId, benchmarks } = snapshots(root, errors, pilot.reviews);
  // Keep the original log intact, ahead of later organic decisions.
  store.reviews = [...pilot.reviews, ...store.reviews.filter(r => !pilot.reviews.some(p =>
    p.recording === r.recording && p.source === r.source && p.verdict === r.verdict && JSON.stringify(p) === JSON.stringify(r)))];
  const reviews = store.reviews;
  const identities = soundCloudIndex(store.soundCloudBindings).observing(
    [...byId.values()].flatMap(batch => batch.flatMap(x => x.listings)));
  const { acceptedByRecording, rejectedByRecording } = indexReviews(reviews.map(identities.reviewed), pilotMap);
  const records = Object.values(store.records);
  const candidates = records.filter(eligible);
  const work = [], searches = [];
  const fmaPath = join(root, "research", "fma.json");
  const fma = existsSync(fmaPath) ? read(fmaPath) : { discoveries: [], crossMatches: [] };
  const seeds = [...new Map(fma.discoveries.map(r => [r.recording, r])).values()];
  const discoveries = [];
  // A rejection stays blocked even if a refresh splits the original identity.
  const blocked = new Set([...rejectedByRecording.values()].flatMap(set => [...set]));
  const claimed = new Map([...acceptedByRecording].map(([id, review]) => [review.source, id]));
  const request = r => ({
    ...planQueries(r), version: r.version, era: r.era, expectedSeconds: r.expectedSeconds, provenance: r.provenance,
    aliases: r.aliases, artistAliases: r.artistAliases, guests: r.guests, producers: r.producers,
    completeness: r.completeness, releaseStatus: r.releaseStatus,
  });
  for (const r of records) {
    const id = r.recording;
    const accepted = acceptedByRecording.get(id);
    if (accepted) {
      claimed.set(accepted.source, id);
      continue;
    }
    if (!eligible(r)) continue;
    if (r.releaseConflict) {
      store.matchResults[id] = { recording: id, abstainReason: "conflicting_release_status" };
      continue;
    }
    const legacy = r.ambiguous ? byId.get(id.slice(0, id.lastIndexOf(":"))) ?? [] : [];
    const exact = legacy.filter(x => r.origins.some(p => p.rowHash === x.recording.provenance?.rowHash));
    const inputs = [...(byId.get(id) ?? []), ...exact].filter(({ recording: saved }) =>
      songKey(saved.artist, saved.title) === songKey(r.artist, r.title) && key(saved.version) === key(r.version));
    const cached = getCachedListings(store, r);
    if (!inputs.length && cached) inputs.push(cached);
    const q = request(r);
    const archive = cachedSearch(root, q, Date.now(), true);
    if (!inputs.length) searches.push(archive);
    if (archive) {
      archive.listings = archive.listings.map(l => ({ ...l, ...itemCheck(root, l.source) }));
      inputs.push(archive);
    }
    if (!inputs.length) {
      work.push(q);
      continue;
    }
    const result = matchRecording(r, inputs.flatMap(x => x.listings), {
      identities, rejectedSources: blocked, searchFailed: inputs.every(x => x.searchFailed),
    });
    store.matchResults[id] = result;
    if (inputs.some(x => x.searchFailed || x.ytFailed || x.scFailed)) work.push({ ...request(r), retry: true });
  }
  for (const seed of seeds) {
    const archive = cachedSearch(root, seed, Date.now(), true);
    searches.push(archive);
    if (!archive || archive.searchFailed) work.push(seed);
    const result = archive && matchRecording(seed, archive.listings, { searchFailed: archive.searchFailed, rejectedSources: blocked });
    discoveries.push({ seed, result });
  }
  for (const result of Object.values(store.matchResults)) {
    const source = result.autoChoice?.source;
    if (!source) continue;
    if (claimed.has(source)) {
      const other = store.matchResults[claimed.get(source)];
      for (const m of [other, result].filter(Boolean)) {
        m.autoChoice = null;
        m.abstainReason = "ambiguous_source";
      }
      corrections.push({ kind: "ambiguous_source", source, recordings: [claimed.get(source), result.recording] });
    } else claimed.set(source, result.recording);
  }
  const state = materializeCatalogue(store, { pilotMap, identities });
  for (const r of state.abstained) if (!store.matchResults[r.recording] && eligible(r)) r.abstainReason = "not_searched";
  const summary = summarizeCatalogue(state);
  const albums = existsSync(fmaPath) ? albumQueries(root) : [];
  const albumResults = albums.map(r => cachedSearch(root, r, Date.now(), true));
  const items = existsSync(fmaPath) ? albumItems(root, cachedSearch) : [];
  const checked = items.map(source => itemCheck(root, source)).filter(Boolean);
  const references = [];
  for (const seed of fma.discoveries) {
    if (blocked.has(seed.origin.source)) continue;
    const matches = checked.map(item => resolveTrack(seed, item)).filter(Boolean);
    if (matches.length === 1) {
      const match = matches[0];
      references.push({ ...match, albumLink: canonicalLink(match.archiveItem), historicalTrackLink: seed.origin.url });
    }
  }
  const strongReferences = references.filter(r => r.confidence === "high");
  const combined = [...state.accepted, ...state.pending, ...strongReferences];
  const artistCounts = Object.values(Object.groupBy(combined, r => key(r.artist))).map(group =>
    unique(group.map(r => songKey(r.artist, r.title))).length);
  const metrics = measure(state, Object.values(store.matchResults), searches);
  const coverage = {
    ...metrics,
    albumSearches: { total: albums.length, completed: albumResults.filter(r => r && !r.searchFailed).length,
      failed: albumResults.filter(r => r?.searchFailed).length, remaining: albumResults.filter(r => !r).length },
    albumItemsChecked: checked.length, albumItemsRemaining: items.length - checked.length,
    archiveTrackReferences: strongReferences.length,
    archiveReferenceSongs: unique(strongReferences.map(r => songKey(r.artist, r.title))).length,
    archiveMediumReferences: references.length - strongReferences.length,
    artistsIncludingAlbumReferences: Object.fromEntries([1, 10, 30, 50].map(n => [n, artistCounts.filter(c => c >= n).length])),
    archiveReferenceArtists: unique(strongReferences.map(r => key(r.artist))).length,
    archiveAlbumPages: unique(strongReferences.map(r => r.albumLink)).length,
    distinctTrackerSongs: summary.distinctSongs,
    discoveryArtists: unique(seeds.map(r => key(r.artist))).length,
    discoverySongs: unique(seeds.map(r => songKey(r.artist, r.title))).length,
    discoveryListings: discoveries.reduce((n, x) => n + (x.result?.decisions.length ?? 0), 0),
    distinctImportedSongsIncludingDiscovery: unique([...records, ...seeds].map(r => songKey(r.artist, r.title))).length,
    trackerFiles: reports.length, trackerArtists: unique(reports.map(r => key(r.artist)).filter(Boolean)).length,
    importedRows: rows.length, distinctRecords: records.length, duplicatesMerged: rows.length - records.length,
    fullOrOriginal: candidates.length, distinctCandidateTitles: unique(candidates.map(r => songKey(r.artist, r.title))).length,
    leadCredits: unique(candidates.map(r => key(r.artist))).length,
    unambiguousStandardQuality: candidates.filter(r => !r.ambiguous && !low(r) && r.quality !== "unknown").length,
    releaseConflicts: candidates.filter(r => r.releaseConflict).length,
    ambiguousCandidates: candidates.filter(r => r.ambiguous).length,
    lowQualityCandidates: candidates.filter(low).length,
    snippets: records.filter(r => r.completeness === "Snippet").length,
    incomplete: records.filter(r => r.completeness === "Incomplete").length,
    originalFiles: candidates.filter(r => r.completeness === "OG File").length,
    matchedListingMetadata: summary.funnel.matchedListingMetadata,
    authorizedPlaybackSources: summary.funnel.authorizedPlaybackSources,
    listenerVerifiedRecordings: summary.funnel.listenerVerifiedRecordings,
    verifiedAndPlayable: summary.funnel.verifiedAndPlayable,
    unverifiedMatches: state.pending.length, searchesQueued: work.length,
    historicalApprovals: pilot.reviews.filter(r => r.verdict === "accepted").length,
    historicalRejections: pilot.reviews.filter(r => r.verdict === "rejected").length,
  };
  const trackers = reports.map(report => {
    const items = candidates.filter(r => r.origins.some(p => p.tracker === report.file));
    return { file: report.file, owner: report.artist, candidates: items.length,
      lowQuality: items.filter(low).length, ambiguous: items.filter(r => r.ambiguous).length };
  });
  saveStore(path, store);
  write(join(out, "catalogue.json"), state);
  const selected = [...state.accepted, ...state.pending].map(({ recording, artist, title, version, source, link, confidence,
    evidence, reviewStatus, availability, quality, completeness }) => ({ recording, artist, title, version, source, link,
    confidence, evidence, reviewStatus, availability, quality, completeness }));
  write(join(out, "matches.json"), selected);
  // Start with strong, unambiguous metadata. Keep every eligible query.
  const priority = r => !r ? 0 : Number(r.ambiguous) * 4 + Number(low(r)) * 2 + Number(!r.guests.length && !r.producers.length);
  work.sort((a, b) => priority(store.records[a.recording]) - priority(store.records[b.recording]) || a.recording.localeCompare(b.recording));
  write(join(out, "queries.json"), roundRobin(work));
  write(join(out, "album-references.json"), { attribution: fma.attribution, references });
  write(join(out, "discoveries.json"), { attribution: fma.attribution, discoveries });
  write(join(out, "coverage.json"), { coverage, trackers, errors, reports, benchmarks, summary });
  write(join(out, "summary.json"), { ...coverage, trackers, errors });
  return { coverage, errors, reused };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runBulk(resolve(process.argv[2] ?? "../vault-review"));
  console.log(JSON.stringify(result, null, 2));
  if (result.errors.length) process.exitCode = 1;
}

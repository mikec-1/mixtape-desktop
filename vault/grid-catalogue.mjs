import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { importTracker } from "./import.mjs";
import { key, songKey } from "./ids.mjs";
import { consolidate } from "./bulk.mjs";
import { directory } from "./artistgrid.mjs";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const distinct = rows => new Set(rows.map(r => songKey(r.artist, r.title))).size;
const candidate = r => ["Full", "OG File"].includes(r.completeness) && !r.released && !r.releaseConflict;
const labels = /^(?:full(?: (?:hq|lq|mq|cdq|lossless))?|n\/a \(confirmed\)|og file|(?:hq |lq |mq |cdq )?snippet|partial|incomplete|tagged|stem bounce|self-bounce|beat only|confirmed|rumored|questionable|conflicting sources?|cut|unleaked|leaked|full leaked|full released|extended snippet)$/i;

// This is a discovery priority only. It does not evaluate any upload.
export function discoveryBucket(r) {
  if (r.released || r.releaseConflict || r.releaseStatus === "renamed_release") return "release_review";
  if (["Snippet", "Incomplete"].includes(r.completeness)) return "supplemental";
  if (!candidate(r)) return "unavailable_or_unknown";
  if (/\b(?:instrumentals?|beat only|stems?|stem bounce|type beat|karaoke|vocals only|snippet|ai cover|ai generated)\b/i.test(r.title + " " + r.version)
    || /^(?:production|stems?|cover|music video|compilation|platform exclusive|released|beat only|instrumental)$/i.test(r.type ?? "")) return "performance_review";
  if (r.ambiguous || /\bv\d*\?/i.test(r.title) || /\buncertain\b/i.test(r.version)) return "version_review";
  if (["lq", "recording"].includes(r.quality)) return "low_quality";
  if (!r.quality || r.quality === "unknown") return "unknown_quality";
  if (r.trackerArtist && key(r.artist) !== key(r.trackerArtist)
    && !r.guests.some(g => key(g) === key(r.trackerArtist))) return "unconfirmed_credit";
  return "candidate";
}

export function normalizeGrid(source, snapshot) {
  const rows = snapshot.data.filter(r => {
    const status = r.availableLength || r.status || "";
    return key(r.title) && !/^(?:name|title|track name)$/i.test(r.title.trim()) && !/^\s*(?:\?+|untitled|unknown|unnamed|unidentified|tba|tbd)(?:\s|$)/i.test(r.title)
      && (labels.test(status) || (status.length < 50 && (r.trackLength || r.quality)));
  }).map(r => {
    const row = { ...r, title: r.title.replace(/[ \t]+/g, " ") };
    const uncertain = row.title.match(/\[V(\d*)\?\]/i);
    if (uncertain) {
      row.title = row.title.replace(uncertain[0], "").trim();
      row.version = [r.version, "Uncertain V" + uncertain[1]].filter(Boolean).join(" · ");
    }
    return row;
  });
  const headerAliases = Object.fromEntries([...snapshot.columns, "version"].map(name => [name, name]));
  const result = importTracker(rows, { artist: source.artist, headerAliases, tracker: source.id, sheet: snapshot.tab.name,
    importedAt: new Date(snapshot.at).toISOString(), creditPrefix: true });
  return result.records.filter(r => !/^\?{2,}/.test(r.title) && !/^(?:unknown|untitled|unidentified|unnamed|tba|tbd)\b/i.test(key(r.title)));
}

function writeRows(file, rows) {
  const fd = openSync(file + ".tmp", "w");
  try {
    for (const r of rows) writeSync(fd, JSON.stringify(r) + "\n");
  } finally { closeSync(fd); }
  renameSync(file + ".tmp", file);
}

// A separate metadata catalogue keeps discovery independent of any provider queue.
export function buildGrid(root) {
  const dir = join(root, "artistgrid");
  const index = directory(readFileSync(join(dir, "directory.csv"), "utf8"));
  const out = join(dir, "catalogue");
  mkdirSync(out, { recursive: true });
  const rows = [], artists = [], errors = [];
  for (const source of index) {
    if (source.unsupported) continue;
    const file = join(dir, "exports", source.id + ".json");
    if (!existsSync(file)) continue;
    const snapshot = read(file);
    if (snapshot.error || source.artist !== snapshot.artist) {
      errors.push({ artist: source.artist, error: snapshot.error ?? "artist_changed" });
      continue;
    }
    const records = normalizeGrid(source, snapshot);
    if (!records.length) {
      errors.push({ artist: source.artist, error: "no_identifiable_recordings" });
      continue;
    }
    const main = records.filter(candidate);
    artists.push({ artist: source.artist, tracker: source.id, credit: source.credit, sheet: snapshot.tab,
      imported: records.length, distinctTitles: distinct(records), fullOrOriginalTitles: distinct(main),
      hasStatus: snapshot.columns.includes("availableLength") || snapshot.columns.includes("status") });
    for (const r of records) rows.push(r);
  }
  if (!rows.length) throw Error("No usable tracker metadata");
  const splits = join(out, "identity-splits.json");
  const ambiguous = new Set(existsSync(splits) ? read(splits) : []);
  const corrections = [];
  const records = Object.values(consolidate(rows, corrections, ambiguous));
  const main = records.filter(candidate);
  const prioritized = records.filter(r => discoveryBucket(r) === "candidate");
  const byTracker = new Map();
  for (const r of prioritized) {
    if (!byTracker.has(r.provenance.tracker)) byTracker.set(r.provenance.tracker, new Set());
    byTracker.get(r.provenance.tracker).add(songKey(r.artist, r.title));
  }
  for (const a of artists) a.priorityTitles = byTracker.get(a.tracker)?.size ?? 0;
  const originals = join(root, "bulk", "store.json");
  const prior = existsSync(originals) ? Object.values(read(originals).records) : [];
  const priorTitles = new Set(prior.map(r => songKey(r.artist, r.title)));
  const previousOwners = new Set(prior.map(r => key(r.trackerArtist)).filter(Boolean));
  const all = [...prior, ...records];
  const summary = {
    activeDirectoryEntries: index.length, eligibleSheets: index.filter(r => !r.unsupported).length,
    attempted: artists.length + errors.length, errors: Object.fromEntries(Object.entries(Object.groupBy(errors, e => e.error)).map(([k,v]) => [k,v.length])),
    newTrackers: artists.length, trackersWithCandidates: artists.filter(a => a.fullOrOriginalTitles > 0).length,
    trackersWith30Titles: artists.filter(a => a.fullOrOriginalTitles >= 30).length,
    priorityTitles: distinct(prioritized), trackersWith30PriorityTitles: artists.filter(a => a.priorityTitles >= 30).length,
    buckets: Object.fromEntries(Object.entries(Object.groupBy(records, discoveryBucket)).map(([k,v]) => [k,v.length])),
    importedRows: rows.length, distinctVersions: records.length, distinctTitles: distinct(records),
    newDistinctTitles: distinct(records.filter(r => !priorTitles.has(songKey(r.artist, r.title)))),
    fullOrOriginal: main.length, fullOrOriginalTitles: distinct(main),
    ogFiles: main.filter(r => r.completeness === "OG File").length,
    ambiguousCandidates: main.filter(r => r.ambiguous).length, lowQualityCandidates: main.filter(r => ["lq", "recording"].includes(r.quality)).length,
    snippets: records.filter(r => r.completeness === "Snippet").length, incomplete: records.filter(r => r.completeness === "Incomplete").length,
    unknown: records.filter(r => r.completeness === "Unknown").length,
    totalTrackerArtists: new Set([...previousOwners, ...artists.map(a => key(a.artist))]).size,
    combinedDistinctTitles: distinct(all), combinedFullOrOriginalTitles: distinct(all.filter(candidate)),
    providerSearches: 0, newVerifiedSources: 0, newAuthorizedSources: 0,
  };
  writeRows(join(out, "records.ndjson"), records.map(r => ({
    recording: r.recording, trackerArtist: r.trackerArtist, bucket: discoveryBucket(r), artist: r.artist, title: r.title, version: r.version, era: r.era, aliases: r.aliases,
    guests: r.guests, producers: r.producers, type: r.type, expectedSeconds: r.expectedSeconds,
    completeness: r.completeness, quality: r.quality, releaseStatus: r.releaseStatus, ambiguous: Boolean(r.ambiguous),
    releaseConflict: Boolean(r.releaseConflict), origins: r.origins, reviewStatus: "pending", availability: "unknown",
  })));
  for (const [name, data] of Object.entries({ summary, artists, errors, corrections, "identity-splits": [...ambiguous] })) {
    const path = join(out, name + ".json");
    writeFileSync(path + ".tmp", JSON.stringify(data, null, 2) + "\n");
    renameSync(path + ".tmp", path);
  }
  return summary;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(buildGrid(resolve(process.argv[2] ?? "../vault-review")));
}

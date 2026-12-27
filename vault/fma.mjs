// FMA by Defferrard et al., https://github.com/mdeff/fma (metadata CC BY 4.0).
// Extract only descriptive fields from the published metadata ZIP.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { key, recordingId, songKey } from "./ids.mjs";
import { parseDuration } from "./import.mjs";
import { planQueries } from "./match.mjs";

export function category(title, album) {
  if (/\b(?:instrumental|karaoke|cover|snippet|preview|rehearsal|type beat|live|remix)\b/i.test(title + " " + album)) return null;
  const marker = /\b(demos?|unreleased|outtakes?|alternate takes?|rough mix(?:es)?)\b/i;
  const t = title.match(marker);
  if (t && (t.index > 0 && /[(\[\-–—]/.test(title.slice(0, t.index)) || /\b(?:demo|outtake|alternate take|rough mix)$/i.test(title) && !/\bmy demo$/i.test(title))) return t[1];
  if (/\b(?:no demo|mixed|rarities|forgotten|compilation)\b/i.test(album)) return null;
  return album.match(marker)?.[1] ?? null;
}

export async function discoverFma(root) {
  const dir = join(root, "research");
  // macOS unzip lacks support for the archive's BZIP2 compression.
  const child = spawn("python3", ["-c", `
import csv, io, json, sys, zipfile
fields = "artist_name track_title album_id album_title track_instrumental track_id track_duration track_url license_url".split()
with zipfile.ZipFile(sys.argv[1]) as archive:
    for row in csv.DictReader(io.TextIOWrapper(archive.open("fma_metadata/raw_tracks.csv"), encoding="utf-8")):
        print(json.dumps({k:row[k] for k in fields}))
`, join(dir, "fma_metadata.zip")]);
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve() : reject(new Error("Cannot extract FMA metadata")));
  });
  const store = JSON.parse(readFileSync(join(root, "bulk", "store.json")));
  const queries = Object.values(store.records);
  const targets = new Set(queries.flatMap(q => [q.title, ...q.aliases].map(t => songKey(q.artist, t))));
  const discoveries = [], crossMatches = [];
  let scanned = 0;
  for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
    const row = JSON.parse(line);
    scanned++;
    const field = name => row[name].trim();
    const artist = field("artist_name"), title = field("track_title"), album = field("album_title");
    const marker = category(title, album);
    const cross = targets.has(songKey(artist, title));
    if ((!marker && !cross) || !key(artist) || !key(title) || field("track_instrumental") !== "0") continue;
    const source = "fma:" + field("track_id");
    const seconds = parseDuration(field("track_duration")).seconds;
    const url = field("track_url").replace(/^http:/, "https:");
    if (!/^https:\/\/freemusicarchive\.org\/music\//.test(url)) continue;
    const listing = { source, artist, title, album, albumId: field("album_id"), seconds, url, licenseClaim: field("license_url") };
    if (cross) crossMatches.push(listing);
    if (!marker || !seconds || seconds < 45 || /^(?:unknown|various artists|anonymous)$/i.test(artist)
      || /^(?:untitled|demo|unreleased|track|outtake)(?: \d+)?$/i.test(key(title))) continue;
    // These seed new searches. A provider cannot corroborate its own metadata.
    const base = title.replace(/\s*[([](?:original |early )?(?:demo|outtake|unreleased|alternate take|rough mix)(?: version)?[)\]]\s*$/i, "").trim();
    if (!key(base)) continue;
    const version = marker.toLowerCase().replace(/s$/, "");
    const record = { artist, title: base, version, expectedSeconds: seconds, aliases: [], guests: [], producers: [],
      recording: "fma-seed:" + recordingId({ artist, title: base, version }), completeness: "Unknown", quality: "unknown" };
    discoveries.push({ ...record, ...planQueries(record), origin: listing });
  }
  await done;
  if (!scanned) throw new Error("Incomplete archive");
  const path = join(dir, "fma.json");
  const info = { attribution: "FMA by Defferrard et al. https://github.com/mdeff/fma — CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (filtered and normalized)", scanned, crossMatches, discoveries };
  writeFileSync(path + ".tmp", JSON.stringify(info, null, 2));
  renameSync(path + ".tmp", path);
  return { scanned, crossMatches: crossMatches.length, discoveries: discoveries.length, artists: new Set(discoveries.map(r => key(r.artist))).size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(await discoverFma(resolve(process.argv[2] ?? "../vault-review")));
}

export function albumQueries(root) {
  const seeds = JSON.parse(readFileSync(join(root, "research", "fma.json"))).discoveries;
  const albums = new Map();
  for (const { origin } of seeds) {
    if (!key(origin.album) || !origin.albumId) continue;
    albums.set(origin.albumId, { artist: origin.artist, title: origin.album, albumId: origin.albumId, aliases: [], queries: [] });
  }
  return [...albums.values()];
}

export function albumItems(root, lookup) {
  return albumQueries(root).flatMap(r => (lookup(root, r)?.listings ?? [])
    .filter(l => l.source.endsWith("-" + r.albumId) && key(l.title) === key(r.title) && l.licenseClaim)
    .map(l => l.source));
}

const cc = url => String(url ?? "").match(/^https?:\/\/creativecommons\.org\/(licenses|publicdomain)\/([\w-]+)\/(\d\.\d)(?:\/[a-z]{2})?\/?$/)?.[0].replace(/^http:/, "https:").replace(/\/$/, "");

// Archive mirrors often contain a whole album. Require one identifiable track within it.
// The archive and FMA share a catalogue. These are cross-references, not listener verdicts.
export function resolveTrack(seed, item) {
  const origin = seed.origin;
  if (!item || item.restricted || ![item.collection].flat().includes("freemusicarchive")
    || !item.source.endsWith("-" + origin.albumId) || !cc(item.license) || cc(item.license) !== cc(origin.licenseClaim)) return null;
  const matches = (item.tracks ?? []).filter(t => key(t.artist) === key(origin.artist) && key(t.title) === key(origin.title));
  if (matches.length !== 1) return null;
  const track = matches[0];
  const delta = Math.abs(track.seconds - origin.seconds);
  return {
    artist: seed.artist, title: seed.title, version: seed.version, recording: seed.recording,
    source: origin.source, archiveItem: item.source, track: track.track, seconds: track.seconds,
    album: origin.album, licenseClaim: cc(item.license), durationDelta: delta,
    confidence: delta <= 5 ? "high" : "medium", reviewStatus: "pending", availability: "unknown",
    evidence: ["collection", "album_id", "album_title", "artist", "track_title", "license_agreement"],
  };
}

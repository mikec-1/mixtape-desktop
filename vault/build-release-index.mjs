// node vault/build-release-index.mjs <metadata.json> from the repo root (Node 22.18+).
// Input: iTunes song search results by artist, reduced to [artistName, trackName] pairs.
// Keep only credits matching Vault songs. No audio, provider links or on-open searches.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { creditKey, matchesCredits, releaseTitle } from "../src/vault/releaseMatch.ts";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const releases = Object.create(null);
for (const [by, title] of process.argv.slice(2).flatMap(path => Object.values(read(path)).flat())) {
  const key = releaseTitle(title);
  if (!key || /\b(?:karaoke|tribute|originally performed by)\b/i.test(by + " " + title)) continue;
  const guests = title.match(/[(\[{](?:feat\.?|ft\.?|featuring|with)\s+([^)\]}]+)/i)?.[1];
  const credits = [...new Set([by, guests ?? ""].flatMap(s => s.split(/,\s+|\s+&\s+/)).map(creditKey).filter(Boolean))].sort();
  const entries = releases[key] ??= [];
  if (!entries.some(other => credits.join() === other.join())) entries.push(credits);
}

const dir = "src/vault";
const files = [...readdirSync(dir + "/artists").filter(f => f.endsWith(".json")).map(f => "artists/" + f),
  "travis-scott.json", "juice-wrld.json", "devCatalogue.json"];
const index = new Map();
for (const file of files) {
  const data = read(dir + "/" + file);
  for (const r of data.records ?? data) {
    const title = releaseTitle(r.title);
    for (const credits of releases[title] ?? []) {
      if (!matchesCredits(r, credits)) continue;
      if (!index.has(title)) index.set(title, new Set());
      index.get(title).add(JSON.stringify(credits));
    }
  }
}
if (!index.size) throw Error("No matching titles. Supply release metadata before rebuilding the index.");
const rows = [...index.keys()].sort().map(title => JSON.stringify(title) + ":[" + [...index.get(title)].sort().join() + "]");
writeFileSync(dir + "/releaseIndex.json", "{\n" + rows.join(",\n") + "\n}\n");

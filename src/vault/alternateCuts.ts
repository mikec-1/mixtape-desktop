import { issued } from "./curation";
import { matchesCredits, releaseTitle, type ReleaseIndex } from "./releaseMatch";
import type { VaultRecord } from "./types";
import { songKey } from "./versions";

// Classify the whole version group before narrowing by era or query. A single
// tagged version is enough, but a V2 or demo alone says nothing about release.
export function alternateCuts(records: VaultRecord[], releases: ReleaseIndex, titles: string[]) {
  const known = new Set(titles.map(releaseTitle).filter(Boolean));
  const cuts = new Set<string>();
  for (const r of records) {
    const key = songKey(r);
    if (cuts.has(key)) continue;
    const title = releaseTitle(r.title);
    if (["alternate_version", "renamed_release", "released"].includes(r.releaseStatus ?? "")
      || r.releasedAs || issued.get(r.trackerArtist)?.has(r.title)
      || /\b(?:(?:alt\.?|alternate|alternative) version|extended|unreleased verse|alternate verse)\b/i.test([r.type, r.version].join(" "))
      || /\(extended\)$/i.test(r.title)
      || (r.artist === r.trackerArtist && known.has(title))
      || (Object.hasOwn(releases, title) && releases[title].some(credits => matchesCredits(r, credits)))) cuts.add(key);
  }
  return cuts;
}

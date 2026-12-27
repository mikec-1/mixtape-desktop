import type { VaultRecord, VaultResolution } from "./types";

const normalize = (s: string) => s.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ");
export const songKey = (r: VaultRecord) => JSON.stringify([r.trackerArtist, normalize(r.artist), normalize(r.title)]);

export function groupVersions(records: VaultRecord[]) {
  const groups = new Map<string, VaultRecord[]>();
  for (const r of records) {
    const key = songKey(r);
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  }
  return groups;
}

// Presentation only. Never discard a demo or issue a lookup to score it.
export function versionScore(r: VaultRecord, res?: VaultResolution, tags: string[] = [], accepted = false) {
  if (res && !res.choice) return -100;
  const seconds = res?.choice?.seconds || r.expectedSeconds;
  const short = tags.includes("Snippet") || r.completeness === "Snippet";
  const quality = tags.includes("Poor quality") ? -10 : tags.includes("Studio quality") ? 10
    : ({ lossless: 8, cdq: 7, hq: 5, lq: -5, recording: -5 } as Record<string, number>)[r.quality ?? ""] ?? 0;
  const match = accepted || res?.matchTier === "verified" ? 24 : res?.matchTier === "strict" ? 12 : 0;
  return match + quality + (short ? -50 : r.completeness === "Incomplete" ? -15 : 0)
    + (seconds ? seconds >= 90 ? 3 : -2 : 0)
    + (res?.choice?.versionIdentity === "exact" ? 5 : res?.choice?.versionIdentity === "alternative" ? -10 : 0);
}

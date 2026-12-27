import type { VaultRecord } from "./types";

export type ReleaseIndex = Record<string, string[][]>;

export const creditKey = (name: string) => name.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export const releaseTitle = (title: string) => creditKey(title
  .replace(/[(\[{](?:feat\.?|ft\.?|featuring|with)\s+[^)\]}]+[)\]}]/gi, "")
  .replace(/\s*(?:[-–—]\s*|[(\[])(?:extended(?: (?:mix|version|cut))?|(?:alt\.?|alternate|alternative) version|og|demo|single)[)\]]?$/i, ""));

// A removed feature can change the lead credit. Two shared performers still identify
// the collaboration, even when the tracker puts the missing guest first.
export function matchesCredits(r: VaultRecord, credits: string[]) {
  if (credits.includes(creditKey(r.artist))) return true;
  if (!r.guests || r.guests.length < 2) return false;
  const guests = new Set(r.guests.map(creditKey));
  return credits.filter(name => guests.has(name)).length >= 2;
}

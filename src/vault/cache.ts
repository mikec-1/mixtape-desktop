import { safeJson, safeLsDel, safeLsGet, safeLsSet } from "../storage";
import type { VaultResolution } from "./types";

// Cache metadata only. Keep a short list of alternatives so Versions works on a warm start.
const key = "vault-live-matches-v1";
type Entry = { id: string; revision: string; result: VaultResolution };
const entries = () => {
  const rows = safeJson<Entry[]>(safeLsGet(key), []);
  return Array.isArray(rows) ? rows.filter(row => row?.result?.choice?.source && row.result.mode === "live" &&
    Array.isArray(row.result.shortlist) && Array.isArray(row.result.decisions) && Date.now() - row.result.resolvedAt < 6 * 3600_000) : [];
};
export function cachedMatch(id: string, revision: string, excluded: Set<string>) {
  return entries().find(row => row.id === id && row.revision === revision && ![row.result.choice, ...row.result.shortlist]
    .some(d => d && excluded.has(d.source)))?.result;
}
export function saveMatch(id: string, revision: string, resolution?: VaultResolution) {
  const rows = entries().filter(row => row.id !== id);
  if (resolution?.mode === "live" && resolution.choice && !resolution.failures.length) {
    const shortlist = resolution.shortlist.slice(0, 5);
    const result = { ...resolution, shortlist, decisions: [resolution.choice, ...shortlist.filter(d => d.source !== resolution.choice!.source)] };
    rows.unshift({ id, revision, result });
  }
  safeLsSet(key, JSON.stringify(rows.slice(0, 96)));
}
export const clearMatches = () => safeLsDel(key);

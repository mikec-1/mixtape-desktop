import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { idb } from "./store";
import type { Track } from "./yt";

// Old Mixtape's weekly editions (roll.ts), as plain arithmetic so the time zone doesn't matter. 1970-01-01 was a
// Thursday, so a three-day shift turns the week over at Monday 00:00 UTC. Release Radar's week starts on Friday.
const DAY = 864e5;
export const edition = (at = Date.now()) => Math.floor((at + 3 * DAY) / (7 * DAY));
export const weekOf = (id: string) => edition(id === "radar" ? Date.now() - 4 * DAY : Date.now());

// The same list in the same order all week, a new order the next (mulberry32 from an FNV-1a of the key and week).
export function shuffled<T>(list: T[], key: string, week = edition()) {
  let h = 2166136261 ^ week;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => { h = (h + 0x6d2b79f5) | 0; let z = Math.imul(h ^ (h >>> 15), 1 | h); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// Each mix as it was made for its week. One copy per account: it syncs (mix:<id>), so the first computer to make
// it this week makes it for all of them, and it stays put till next week. There's no Refresh.
export type WeeklyMix = { week: number; tracks: Track[]; cover?: string; coverX?: number };
export const useWeekly = create<{ mixes: Record<string, WeeklyMix> }>()(persist(() => ({ mixes: {} }), { name: "weekly", storage: createJSONStorage(() => idb) }));
export const weeklyReady = new Promise<void>((r) => (useWeekly.persist.hasHydrated() ? r() : useWeekly.persist.onFinishHydration(() => r())));
export const keepWeek = (id: string, week: number, tracks: Track[]) =>
  useWeekly.setState((s) => {
    const prev = s.mixes[id];
    const extras = prev?.week === week && prev.cover ? { cover: prev.cover, ...(prev.coverX !== undefined && { coverX: prev.coverX }) } : {};
    return { mixes: { ...s.mixes, [id]: { week, tracks, ...extras } } };
  });
export const keepWeekCover = (id: string, week: number, cover: string, coverX?: number) =>
  useWeekly.setState((s) => {
    const cur = s.mixes[id];
    if (!cur || cur.week !== week || (cur.cover === cover && cur.coverX === coverX)) return s;
    return { mixes: { ...s.mixes, [id]: { ...cur, cover, ...(coverX !== undefined && { coverX }) } } };
  });

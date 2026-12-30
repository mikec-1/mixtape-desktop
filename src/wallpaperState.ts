import type { Line } from "./lyrics";

export type Scene = { id: string; title: string; artist: string; coverOnly?: boolean; cover?: string; fallback?: string; lines?: Line[] };
export type Clock = { generation: number; time: number; rate: number; paused: boolean; calm: boolean };
export type Frame = Clock & { scene: Scene };
export type Update = Clock & { seq: number; scene?: Scene };

// Never combine an incoming track's metadata with the outgoing deck's time.
export function wallpaperFrame(last: Frame | undefined, clock: Clock & { local: boolean }, pending: boolean, scene?: Scene): Frame | undefined {
  if (!scene || pending || !clock.local || (clock.paused && last?.generation !== clock.generation)) {
    return last && { ...last, paused: true, calm: clock.calm };
  }
  return { ...clock, scene };
}

export function sameScene(a: Scene, b: Scene) {
  return a.id === b.id && a.title === b.title && a.artist === b.artist && a.coverOnly === b.coverOnly && a.cover === b.cover && a.fallback === b.fallback && a.lines === b.lines;
}

// A blank timestamp marks a rest, but a brief breath should flow like an
// ordinary line change. Measure the gap in listening time, including speed.
export function phrase(lines: Line[], time: number, rate = 1) {
  let lo = 0, hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= time) lo = mid + 1;
    else hi = mid;
  }
  let i = lo - 1, j = lo;
  while (i >= 0 && !lines[i].text.trim()) i--;
  while (j < lines.length && !lines[j].text.trim()) j++;
  const row = lines[i], start = lines[j]?.time ?? Infinity;
  const end = row ? Math.min(lines[i + 1]?.time ?? Infinity,
    row.words?.at(-1)?.end ?? row.end ?? row.time + 6) : -Infinity;
  const gap = (start - end) / rate;
  if (gap >= 1.35) {
    const leave = end + .12 * rate, arrive = start - .52 * rate;
    if (time >= arrive) return { index: j, next: start };
    if (time >= leave) return { index: -1, next: arrive };
  }
  const nextWord = row?.words?.find(w => w.time > time)?.time ?? Infinity;
  return { index: i, next: Math.min(nextWord, gap >= 1.35 ? end + .12 * rate : start) };
}

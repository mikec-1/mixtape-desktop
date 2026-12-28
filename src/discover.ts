// Short previews should begin on a phrase, even when the song doesn't have a chorus.
type Line = { text: string; time: number };
export const DISCOVER_SECONDS = 20;

// Only sample audio the player has already decoded. Two readings per second are
// enough to distinguish a sustained section from a single loud hit.
export function previewLevels(buffer: Pick<AudioBuffer, "getChannelData" | "sampleRate">) {
  const samples = buffer.getChannelData(0), step = Math.round(buffer.sampleRate / 2);
  return Array.from({ length: Math.ceil(samples.length / step) }, (_, i) => {
    let power = 0, n = 0;
    for (let j = i * step; j < Math.min(samples.length, (i + 1) * step); j += 31) power += samples[j] ** 2, n++;
    return Math.sqrt(power / n);
  });
}

export function discoverStart(lines: Line[], duration: number, levels: number[] = [], seconds = DISCOVER_SECONDS) {
  const last = duration - seconds;
  if (!Number.isFinite(last) || last <= 0) return 0;
  const fallback = Math.min(last, duration / 3);
  const words = lines.map(({ text, time }) => ({ time, key: text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") }))
    .filter(x => x.key && x.time >= 0 && x.time < duration);
  // Match consecutive lines even if the surrounding verse or the final line changes.
  const pairs = new Map<string, number>();
  const hooks = new Set<number>();
  for (let i = 0; i + 1 < words.length; i++) {
    const a = words[i], b = words[i + 1];
    if (a.key === b.key || b.time <= a.time || b.time - a.time > 8) continue;
    const key = a.key + "|" + b.key, first = pairs.get(key);
    if (first === undefined) pairs.set(key, i);
    else if (a.time - words[first].time >= 10) hooks.add(first), hooks.add(i);
  }

  const sorted = levels.slice().sort((a, b) => a - b);
  const peak = sorted[Math.floor(sorted.length * .95)] || 0;
  const energy = levels.map(v => peak ? Math.min(1, v / peak) : 0);
  const score = (time: number) => {
    const start = Math.floor(time * 2);
    const clip = energy.slice(start, start + seconds * 2);
    const mean = clip.reduce((sum, v) => sum + v, 0) / (seconds * 2);
    const lift = (clip[0] || 0) - (energy[start - 2] ?? clip[0] ?? 0);
    return mean * 3 + lift * .4 - Math.abs(time - fallback) / duration;
  };
  let best = fallback, high = -Infinity;
  const tryStart = (time: number, bonus = 0) => {
    if (time < 0 || time > last) return;
    const value = score(time) + bonus;
    if (value > high) best = time, high = value;
  };
  if (peak) for (let i = 0; i < energy.length; i++) tryStart(i / 2);
  words.forEach(({ time }, i) => {
    if (time < Math.min(5, last) && !hooks.has(i)) return;
    // Prefer the start of a repeated run, with a short pickup before the first word.
    const hook = hooks.has(i) && !hooks.has(i - 1);
    tryStart(Math.max(0, time - .35), hook ? 4 : .45);
  });
  return best;
}

// Keep a short breath between phrases intact. During longer rests leave
// the last phrase mounted while it fades, then cue the next one just early.
export function lyricFrame(lines: (Line & { end?: number; words?: { end?: number }[] })[], time: number) {
  let i = lines.length - 1;
  while (i >= 0 && (lines[i].time > time || !lines[i].text.trim())) i--;
  const row = lines[i];
  const end = row?.words?.at(-1)?.end ?? row?.end ?? Math.min(lines[i + 1]?.time ?? Infinity, (row?.time ?? -Infinity) + 6);
  let next = i + 1;
  while (next < lines.length && !lines[next].text.trim()) next++;
  const start = lines[next]?.time ?? Infinity;
  if (start - end <= 1.6 || time <= end + .38) return { index: i, rest: false };
  if (time >= start - .42) return { index: next, rest: false };
  return { index: i, rest: true };
}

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

type Candidate = { id: string; artists: { name: string }[] };
export type Direction = "similar" | "different";

function rankUpcoming<T extends Candidate>(history: T[], upcoming: T[], direction: Direction, genres: (name: string) => string[]) {
  const names = (t: T) => t.artists.map(a => a.name.toLowerCase());
  const recent = direction === "similar" ? history.slice(-1) : history.slice(-3);
  const artists = new Set(recent.flatMap(names)), tags = new Set(recent.flatMap(t => names(t).flatMap(genres)));
  const score = (t: T) => {
    const same = names(t).some(n => artists.has(n));
    const kinds = names(t).flatMap(genres);
    const shared = kinds.some(g => tags.has(g));
    if (direction === "similar") return (same ? 2 : 0) + (shared ? 1 : 0);
    return (same ? -3 : 0) + (shared ? -1 : kinds.length && tags.size ? 1 : 0);
  };
  const ranked = direction === "different" ? [...upcoming].reverse() : [...upcoming];
  return ranked.sort((a, b) => score(b) - score(a));
}

// Keep history intact. Move a handful of matches forward, then resume the mix.
// When genre tags are missing, prefer different artists for variety.
export function steerDiscover<T extends Candidate>(
  feed: T[], at: number, direction: Direction, genres: (artist: string) => string[],
  radio: T[] = [], key: (t: T) => string = t => t.id,
) {
  const history = feed.slice(0, at + 1), upcoming = feed.slice(at + 1);
  const ranked = rankUpcoming(history, upcoming, direction, genres);
  const seen = new Set(history.map(key)), ids = new Set(history.map(t => t.id)), chosen: T[] = [], leads = new Set<string>();
  for (const t of [...radio, ...ranked]) {
    const lead = t.artists[0]?.name.toLowerCase();
    if (ids.has(t.id) || seen.has(key(t)) || (lead && leads.has(lead))) continue;
    seen.add(key(t));
    ids.add(t.id);
    leads.add(lead);
    chosen.push(t);
    if (chosen.length === 3) break;
  }
  return [...history, ...chosen, ...upcoming.filter(t => !ids.has(t.id) && !seen.has(key(t)))];
}

// A prompt occupies a real scroll position, but never enters the music queue.
// Its anchor is the preceding song, including when scrolling backwards.
export type Prompt = "quick" | "mix";
export function discoverReels(count: number) {
  const reels: { at: number; prompt?: Prompt }[] = [];
  for (let at = 0; at < count; at++) {
    reels.push({ at });
    if (at + 1 < count && (at === 1 || (at === 6 && count - at > 4))) reels.push({ at, prompt: at === 1 ? "quick" : "mix" });
  }
  return reels;
}

export type SoundPoint = { x: number; y: number };

// Metadata gives a coarse energy signal. Avoid guessing from an artist's
// popularity or the volume of a mastered track.
function energyHint(title: string, tags: string[]) {
  if (/\b(acoustic|unplugged|slowed|lullaby|piano version)\b/i.test(title)) return -1;
  if (/\b(sped up|club mix|hardstyle|nightcore)\b/i.test(title)) return 1;
  const slow = /\b(chill\w*|ambient|lo[ -]?fi|downtempo|acoustic|smooth jazz|dream pop|ballad|sleep|mellow|soft rock|bossa nova|relaxation)\b/i;
  const fast = /\b(dance|edm|techno|house|drum (?:and|&) bass|dnb|hardcore|punk|metal|rave|hyperpop|trance|hardstyle|reggaeton|dubstep|disco)\b/i;
  return Number(tags.some(g => fast.test(g))) - Number(tags.some(g => slow.test(g)));
}

export function mapDiscover<T extends Candidate & { title: string }>(
  feed: T[], at: number, { x, y }: SoundPoint, genres: (artist: string) => string[], known: T[],
) {
  const history = feed.slice(0, at + 1), pool = feed.slice(at + 1);
  const names = (t: T) => t.artists.map(a => a.name.trim().toLowerCase()).filter(Boolean);
  const heard = new Set(known.map(t => t.id));
  const artists = new Set(known.flatMap(names)), recent = new Set(history.flatMap(names));
  const tags = new Set([...artists, ...recent].flatMap(genres));
  const ranked = pool.map((song, index) => {
    const acts = names(song), styles = acts.flatMap(genres);
    const familiar = heard.has(song.id) ? 1 : acts.some(a => artists.has(a)) ? .75
      : acts.some(a => recent.has(a)) ? .45 : styles.some(g => tags.has(g)) ? .15 : -.6;
    const score = (1 - 2 * x) * familiar + (1 - 2 * y) * energyHint(song.title, styles);
    // A small gesture should favour close contenders in the original queue.
    return { song, score: score - .3 * index / pool.length };
  });
  const picks = ranked.sort((a, b) => b.score - a.score).slice(0, 4).map(r => r.song);
  return [...history, ...picks, ...pool.filter(t => !picks.includes(t))];
}

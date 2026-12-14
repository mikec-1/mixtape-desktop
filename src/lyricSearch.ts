import { fetch as tauriFetch } from "./http";
import { latin, sameSong } from "./import";
import { searchKind, type Artist, type Hit, type Track } from "./yt";

export type LyricHit = { track: Track; snippet?: string };

const hex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
const NETEASE = {
  Referer: "https://music.163.com/",
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
  Cookie: `NMTID=${hex(16)}; os=pc; appver=3.1.17.204416`,
};
const GENIUS = import.meta.env.VITE_GENIUS_TOKEN || "";

const timeout = (ms = 4000) => {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
};

const wordsOf = (s: string) => {
  const all = latin(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const long = all.filter((w) => w.length >= 2);
  return long.length ? long : all;
};

const normKey = (s: string) =>
  latin(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

const stripHtml = (s: string) =>
  s
    .replace(/<\/?b>/gi, "")
    .replace(/\s+/g, " ")
    .trim();

const clipSnippet = (s: string, max = 110) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

/** Whether a search query looks like a lyric phrase rather than a short title or pasted link. */
export function looksLikeLyricQuery(query: string): boolean {
  const q = query.trim();
  if (!q || /https?:\/\/|youtu\.be\/|spotify:|music\.youtube\.com/i.test(q)) return false;
  const cjk = (q.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu) ?? []).length;
  if (cjk >= 6) return true;
  const words = q.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return words.length >= 3 && q.length >= 10;
}

/** Bounded Levenshtein distance: returns max + 1 as soon as distance exceeds max. */
function editDist(a: string, b: string, max: number): number {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > max) return max + 1;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

const normWords = (s: string) =>
  latin(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

const wordMatches = (w: string, hayWords: string[], hayText: string) => {
  if (hayWords.includes(w)) return true;
  if (w.length >= 4 && hayText.includes(w)) return true;
  if (w.length >= 5) {
    const max = w.length >= 8 ? 2 : 1;
    return hayWords.some((hw) => editDist(w, hw, max) <= max);
  }
  return false;
};

/** Whether the query directly matches a track's title/artist names (including minor typos), so it's not merely a lyric hit. */
export function isTitleArtistMatch(query: string, title: string, artists: string[]): boolean {
  const qw = wordsOf(query);
  if (!qw.length) return false;
  const hay = latin(`${title} ${artists.join(" ")}`)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ");
  const hayWords = hay.split(/\s+/).filter(Boolean);
  const hits = qw.filter((w) => wordMatches(w, hayWords, hay)).length;
  return hits / qw.length >= 0.75;
}

/** Extracts the best matching lyric snippet and confidence from NetEase's lyric search lines. */
export function extractNeteaseSnippet(query: string, lines?: string[]): { snippet: string; score: number } | undefined {
  if (!lines?.length) return undefined;
  const qw = wordsOf(query);
  if (!qw.length) return undefined;
  const clean = lines.map(stripHtml).filter(Boolean);
  if (!clean.length) return undefined;

  const allText = latin(clean.join(" "))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ");
  const allWords = new Set(allText.split(/\s+/).filter(Boolean));
  const songScore = qw.filter((w) => allWords.has(w)).length / qw.length;
  if (songScore < 0.6) return undefined;

  // Prefer lines tagged with <b> by NetEase, or the tightest 1-2 line window matching query words.
  const boldIndices = lines
    .map((raw, i) => (/<b>/i.test(raw) ? i : -1))
    .filter((i) => i >= 0);

  let bestText = "";
  let bestWin = 0;

  const scoreWindow = (parts: string[], bonus = 0) => {
    const joined = parts.filter(Boolean).join(" · ");
    if (!joined) return;
    const winWords = latin(joined)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .split(/\s+/)
      .filter(Boolean);
    const w = new Set(winWords);
    const ratio = qw.filter((x) => w.has(x)).length / qw.length;
    let inOrder = false;
    if (qw.length >= 2) {
      let at = 0;
      for (const word of winWords) if (word === qw[at] && ++at === qw.length) { inOrder = true; break; }
    }
    const rank = ratio + bonus + (inOrder ? 0.08 : 0);
    if (rank > bestWin || (rank === bestWin && joined.length < bestText.length)) {
      bestWin = rank;
      bestText = joined;
    }
  };

  if (boldIndices.length) {
    for (let k = 0; k < boldIndices.length; k++) {
      const i = boldIndices[k];
      const next = boldIndices[k + 1] === i + 1 ? stripHtml(lines[i + 1]) : "";
      scoreWindow([stripHtml(lines[i]), next], 0.05);
    }
  }
  for (let i = 0; i < clean.length; i++) {
    scoreWindow([clean[i]]);
    if (i + 1 < clean.length) scoreWindow([clean[i], clean[i + 1]]);
  }

  const rawWin = Math.min(1, bestWin);
  if (!bestText || (rawWin < 0.45 && !boldIndices.length)) return undefined;
  return { snippet: clipSnippet(bestText), score: songScore * 0.4 + rawWin * 0.6 };
}

type Candidate = { title: string; artist: string; snippet?: string; score: number };
const candidateCache = new Map<string, Promise<Candidate[]>>();

async function neteaseLyricCandidates(query: string): Promise<Candidate[]> {
  const r = await tauriFetch(
    `https://music.163.com/api/search/pc?${new URLSearchParams({ s: query, type: "1006", limit: "8", offset: "0" })}`,
    { method: "POST", headers: NETEASE, signal: timeout() },
  );
  if (!r.ok) return [];
  const j = (await r.json().catch(() => undefined)) as {
    result?: { songs?: { name?: string; artists?: { name?: string }[]; lyrics?: string[] }[] };
  } | undefined;
  const songs = j?.result?.songs ?? [];
  const out: Candidate[] = [];
  for (const s of songs) {
    const title = s.name?.trim();
    const artist = s.artists?.[0]?.name?.trim();
    if (!title || !artist) continue;
    const matched = extractNeteaseSnippet(query, s.lyrics);
    if (!matched) continue;
    out.push({ title, artist, snippet: matched.snippet, score: matched.score });
  }
  return out;
}

async function geniusLyricCandidates(query: string): Promise<Candidate[]> {
  if (!GENIUS) return [];
  const r = await tauriFetch(
    `https://api.genius.com/search?${new URLSearchParams({ q: query, text_format: "plain", access_token: GENIUS })}`,
    { signal: timeout() },
  );
  if (!r.ok) return [];
  const j = (await r.json().catch(() => undefined)) as {
    response?: { hits?: { type?: string; result?: { title?: string; primary_artist?: { name?: string } } }[] };
  } | undefined;
  const hits = j?.response?.hits ?? [];
  const out: Candidate[] = [];
  for (const h of hits) {
    const title = h.result?.title?.trim();
    const artist = h.result?.primary_artist?.name?.trim();
    if (!title || !artist) continue;
    if (isTitleArtistMatch(query, title, [artist])) continue;
    out.push({ title, artist, score: 0.65 });
    if (out.length >= 3) break;
  }
  return out;
}

function fetchCandidates(query: string): Promise<Candidate[]> {
  const k = query.trim().toLowerCase();
  const hit = candidateCache.get(k);
  if (hit) return hit;
  const p = Promise.allSettled([neteaseLyricCandidates(query), geniusLyricCandidates(query)])
    .then(([ne, ge]) => {
      const merged = [
        ...(ne.status === "fulfilled" ? ne.value : []),
        ...(ge.status === "fulfilled" ? ge.value : []),
      ].sort((a, b) => b.score - a.score || +!!b.snippet - +!!a.snippet);
      const unique = new Map<string, Candidate>();
      for (const c of merged) {
        const key = `${normKey(c.title)}|${normKey(c.artist)}`;
        const prev = unique.get(key);
        if (!prev || (!prev.snippet && c.snippet) || c.score > prev.score) unique.set(key, c);
      }
      return [...unique.values()].slice(0, 4);
    })
    .catch(() => {
      candidateCache.delete(k);
      return [] as Candidate[];
    });
  candidateCache.set(k, p);
  if (candidateCache.size > 30) candidateCache.delete(candidateCache.keys().next().value!);
  return p;
}

function pickBestTrack(c: Candidate, tracks: Track[]): Track | undefined {
  const ct = normKey(c.title);
  const ca = normKey(c.artist);
  if (!ct || !ca) return undefined;
  return (
    tracks.find((t) => {
      const tt = normKey(t.title);
      const titleOk = tt === ct || tt.includes(ct) || ct.includes(tt);
      const artistOk = t.artists.some((a) => {
        const ta = normKey(a.name);
        return ta === ca || ta.includes(ca) || ca.includes(ta);
      });
      return titleOk && artistOk;
    }) ??
    tracks.find((t) =>
      t.artists.some((a) => {
        const ta = normKey(a.name);
        return ta === ca || ta.includes(ca) || ca.includes(ta);
      }),
    )
  );
}

/** Searches NetEase/Genius by lyric phrase and resolves matched songs onto playable YouTube Music tracks. */
export async function searchByLyrics(query: string, existing: Track[] = []): Promise<LyricHit[]> {
  if (!looksLikeLyricQuery(query)) return [];
  const candidates = await fetchCandidates(query);
  if (!candidates.length) return [];

  const resolved = await Promise.all(
    candidates.slice(0, 3).map(async (c): Promise<LyricHit | undefined> => {
      const reused = pickBestTrack(c, existing);
      if (reused) return { track: reused, snippet: c.snippet };
      const tracks = await searchKind(`${c.title} ${c.artist}`, "song").catch(() => [] as Track[]);
      const found = pickBestTrack(c, tracks);
      return found ? { track: found, snippet: c.snippet } : undefined;
    }),
  );

  const out: LyricHit[] = [];
  for (const h of resolved) {
    if (!h) continue;
    if (out.some((x) => sameSong(x.track, h.track))) continue;
    out.push(h);
  }
  return out;
}

const toHit = (t: Track): Hit => ({
  id: t.id,
  title: t.title,
  sub: ["Song", ...t.artists.map((a: Artist) => a.name)].join(" • "),
  thumb: t.thumb,
  track: t,
});

/** Lifts matching tracks from the user's library (Liked, playlists, recent) ahead of noisy global results. */
export function boostLibraryMatches(
  query: string,
  existingTop: Hit | undefined,
  existingSongs: Track[],
  library: Track[],
): { top: Hit | undefined; songs: Track[] } {
  if (query.trim().length < 3 || !library.length) return { top: existingTop, songs: existingSongs };
  const qw = wordsOf(query);
  if (!qw.length) return { top: existingTop, songs: existingSongs };

  const unique: Track[] = [];
  for (const t of library) {
    if (unique.some((x) => sameSong(x, t))) continue;
    if (!isTitleArtistMatch(query, t.title, t.artists.map((a) => a.name))) continue;
    const titleHay = latin(t.title).toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ");
    const titleWords = normWords(t.title);
    if (!qw.some((w) => wordMatches(w, titleWords, titleHay))) continue;
    unique.push(t);
  }
  if (!unique.length) return { top: existingTop, songs: existingSongs };

  const ordered = [
    ...unique.filter((t) => isTitleArtistMatch(query, t.title, [])),
    ...unique.filter((t) => !isTitleArtistMatch(query, t.title, [])),
  ];
  const picked = ordered.slice(0, 2).map((t) => existingSongs.find((e) => sameSong(e, t)) ?? t);
  const songs = [...picked, ...existingSongs.filter((s) => !picked.some((p) => sameSong(p, s)))];

  const topIsArtist = !!existingTop?.id.startsWith("UC");
  const topMatches =
    !!existingTop &&
    isTitleArtistMatch(query, existingTop.title, existingTop.track ? existingTop.track.artists.map((a) => a.name) : [existingTop.sub]);
  const top = topIsArtist || topMatches ? existingTop : toHit(picked[0]);
  return { top, songs };
}

/** Merges lyric-matched songs into search results without displacing genuine title matches. */
export function mergeLyricMatches(
  query: string,
  existingTop: Hit | undefined,
  existingSongs: Track[],
  lyricHits: LyricHit[],
): { top: Hit | undefined; songs: Track[]; badges: Map<string, string> } {
  const badges = new Map<string, string>();
  const valid = lyricHits.filter((h) => !isTitleArtistMatch(query, h.track.title, h.track.artists.map((a) => a.name)));
  if (!valid.length) return { top: existingTop, songs: existingSongs, badges };

  const canonical: LyricHit[] = [];
  const extraNew: Track[] = [];
  const pool = [...(existingTop?.track ? [existingTop.track] : []), ...existingSongs];

  for (const h of valid) {
    const match = pool.find((t) => sameSong(t, h.track));
    const use = match ?? h.track;
    if (!badges.has(use.id)) badges.set(use.id, h.snippet ?? "");
    if (!canonical.some((c) => sameSong(c.track, use))) canonical.push({ track: use, snippet: h.snippet });
    if (!match && !extraNew.some((t) => sameSong(t, use))) extraNew.push(use);
  }

  const topIsTitle =
    !!existingTop &&
    isTitleArtistMatch(query, existingTop.title, existingTop.track ? existingTop.track.artists.map((a) => a.name) : [existingTop.sub]);
  const titleSongs = existingSongs.filter((t) => isTitleArtistMatch(query, t.title, t.artists.map((a) => a.name)));
  const otherSongs = existingSongs.filter((t) => !isTitleArtistMatch(query, t.title, t.artists.map((a) => a.name)));

  if (topIsTitle || titleSongs.length > 0) {
    const songs = [
      ...titleSongs,
      ...otherSongs.filter((t) => badges.has(t.id)),
      ...extraNew.slice(0, 2),
      ...otherSongs.filter((t) => !badges.has(t.id)),
    ];
    return { top: existingTop, songs, badges };
  }

  const songs = [
    ...extraNew,
    ...existingSongs.filter((t) => badges.has(t.id)),
    ...existingSongs.filter((t) => !badges.has(t.id)),
  ];
  const top = toHit(canonical[0].track);

  return { top, songs, badges };
}

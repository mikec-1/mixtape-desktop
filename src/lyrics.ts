import { timeLyrics, usePerf } from "./perf";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "./http";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { type LyricsSource, canAlign, playhead, stopped, idb, idbDel, idbDelete, idbGet, idbKeys, idbPut, notify, setLyricLine, songBytes, subscribeAudio, useOnline, useSettings, useStore } from "./store";
import { latin } from "./import";
import { t as tr } from "./i18n";
import { recording as heard } from "./deezer";
import { collection, credits, edges, searchKind, stripVersion, type Track } from "./yt";
import { clock as mmss, useLocal } from "./local";
import { version } from "../package.json";
import { remixOf } from "./remix";

// A line starts at time (seconds) and, where the source says, ends at end. Text "" is a break (♪).
// Word-synced lyrics time each word (Apple's, each syllable) too, and the words make up the line's text.
// bg is backing vocals; roman the source's own romanisation of the line.
export type Word = { time: number; end?: number; text: string };
// bgWords times the backing vocals the same way; side "end" puts a duet's other singer on the right.
export type Line = { time: number; end?: number; text: string; words?: Word[]; bg?: string; bgWords?: Word[]; roman?: string; side?: "end"; part?: true };
// Unsynced lyrics have time 0 on every line, and "" between verses. source "you": your own (useMine).
// slid: how far (s) the source's times were moved to fit this song (align). alt: another copy LRCLIB's
// uploads disagreed with, which the song itself picks between (align). borrowed: a streamed slowed or sped-up
// version's, BORROWED when they're its original's (twin), 0 when it has none; any other number is from an
// older way of borrowing, and asked again.
// remix: a remix or edit's sections were looked for in the song (moved, repeated or cut ones put where it sings them).
export type Lyrics = { lines: Line[]; synced: boolean; source: string; instrumental?: boolean; writers?: string; slid?: number; alt?: Line[]; borrowed?: number; remix?: boolean | number };
const REMIX_VER = 9;
export const BORROWED = 2;

// In the app requests go through Rust like YouTube's (yt.ts), so CORS never matters; a browser uses its own.
const http = tauriFetch;
const timeout = (ms = 10_000) => {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
};

// LRCLIB: free, community-made, mostly synced, some word by word (its Lyricsfile YAML).
type Hit = { id: number; trackName: string; artistName: string; albumName?: string | null; duration: number; instrumental: boolean; plainLyrics: string | null; syncedLyrics: string | null; lyricsfile?: string | null; hasWordSync?: boolean };
// LRCLIB asks apps to say who they are; this header is its browser-friendly User-Agent.
const LRCLIB = { "Lrclib-Client": `Mixtape v${version} (https://github.com/mikec-1/mixtape-desktop)` };

const norm = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
// Across scripts too, so a Cyrillic title finds lyrics filed under its Latin spelling (norm stays as it was: it keys your lyrics).
const alike = (a: string, b: string) => {
  const x = norm(latin(a)), y = norm(latin(b));
  return !!x && !!y && (x.includes(y) || y.includes(x));
};
const seconds = (d?: string) => d?.split(":").reduce((s, n) => s * 60 + +n, 0) || undefined;

// The song's name alone: no "(feat. …)", "[Official Video]" or "- 2011 Remaster", and for a music
// video titled "Artist - Song", just the song.
function title(t: Track) {
  let s = t.title
    .replace(/\s*[([][^)\]]*\b(feat|ft|with|prod|official|lyrics?|audio|video|visuali[sz]er|remaster(ed)?|explicit|version|edit)\b[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+[^-]*\b(remaster(ed)?|version|edit)\b.*$/i, "");
  const by = /^(.+?)\s+[-–—]\s+(.+)$/.exec(s);
  if (by && t.artists.some((a) => alike(a.name, by[1]))) s = by[2];
  return s.trim() || t.title;
}

// Mixtape's test for "the same song": the bare titles contain one another, both are the same version
// (a remix, live, acoustic or sped-up take only matches the same take), one of the song's artists
// matches, and the length is within 20 s. Closest length wins after that.
const VERSION = /\b(remix|mix|version|edit|live|acoustic|instrumental|demo|reprise|cover|bootleg|dub|radio|extended|sped|slowed|vip|flip|rework|unplugged|session|karaoke)\b/;
const versionKey = (s: string) => [...s.toLowerCase().matchAll(/[([]([^)\]]*)[)\]]|\s[-–—]\s(.*)$/g)].map((m) => (m[1] ?? m[2]).trim()).filter((g) => g && !/^(feat|ft|with)\b/.test(g) && !g.includes("remaster") && VERSION.test(g)).map((g) => g.replace(/[^\p{L}\p{N}]/gu, "")).sort().join("|");
export const sameVersion = (a: string, b: string) => { const x = versionKey(a), y = versionKey(b); return !x === !y && (!x || x.includes(y) || y.includes(x)); };
const matches = (t: Track, name: string, artists: string[], secs?: number) =>
  alike(name, title(t)) && sameVersion(name, t.title) && (!artists.length || !t.artists.length || artists.some((a) => t.artists.some((b) => alike(a, b.name)))) && (!secs || !seconds(t.duration) || Math.abs(secs - seconds(t.duration)!) <= 20);

const rank = (r: Hit) => (r.hasWordSync && r.lyricsfile ? 0 : r.syncedLyrics ? 1 : r.plainLyrics ? 2 : r.instrumental ? 3 : 4);
// The first three lines, bare, so copies of the same lyrics group together however they're timed.
// Synced lyrics that can't fit this song: crammed by someone who never heard it (a quarter of the lines
// under a second apart, where even Rap God has one in a hundred), or still singing after it ends (timed
// to a longer cut). Uploads of a bad copy can outvote the good one.
const offbeat = (r: Hit, secs?: number) => {
  const ts = parseLrc(r.syncedLyrics ?? "").filter((l) => l.text).map((l) => l.time).sort((a, b) => a - b);
  return (ts.length > 8 && ts.filter((x, i) => i && x - ts[i - 1] < 1).length > ts.length / 4) || (!!secs && ts.length > 0 && ts.at(-1)! > secs + 1);
};
const print = (r: Hit) => (r.syncedLyrics ?? r.plainLyrics ?? "").split(/\r?\n/).map((l) => l.replace(/\[[^\]]*\]/g, "").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").trim()).filter(Boolean).slice(0, 3).join("|");

// undefined: LRCLIB doesn't have it (404).
async function lrclibApi<T>(path: "get" | "search", q: Record<string, string>): Promise<T | undefined> {
  const go = () => http(`https://lrclib.net/api/${path}?${new URLSearchParams(q)}`, { headers: LRCLIB, signal: timeout() });
  let r = await go();
  // Busy, or too many asks: asked again after 1, 2 and 3 s, since its busy spells come in bursts that
  // outlast one short wait.
  for (let i = 1; i <= 3 && (r.status === 503 || r.status === 429); i++) r = await new Promise((ok) => setTimeout(ok, 1000 * Math.min(5, +(r.headers.get("Retry-After") ?? 0) || i))).then(go);
  if (r.status === 404) return undefined;
  if (!r.ok) throw new Error(`LRCLIB: ${r.status}`);
  return r.json();
}

async function lrclib(t: Track): Promise<Lyrics | undefined> {
  const name = title(t);
  const artist = t.artists[0]?.name ?? "";
  const secs = seconds(t.duration);
  // LRCLIB's exact match (title, artist, album, length within 2 s) and a search by title and artist at once;
  // a free-text search, which forgives credits written differently, only when neither has it. Then
  // Mixtape's consensus, since anyone can upload: the lyrics most copies agree on win (the exact match
  // breaks a tie, then the song's album, then the newest upload), and within them word sync, then line
  // sync, then the closest length. Copies that can't fit the song don't vote while a well-timed one exists; otherwise
  // they count as plain words.
  const [exact, found] = await Promise.all([
    artist ? lrclibApi<Hit>("get", { track_name: name, artist_name: artist, ...(t.album && { album_name: t.album }), ...(secs && { duration: String(secs) }) }) : undefined,
    lrclibApi<Hit[]>("search", artist ? { track_name: name, artist_name: artist } : { track_name: name }),
  ]);
  const same = (r: Hit) => rank(r) < 4 && matches(t, r.trackName, [r.artistName], r.duration);
  let hits = [exact, ...(found ?? [])].filter((r): r is Hit => !!r && same(r));
  if (!hits.length) hits = ((await lrclibApi<Hit[]>("search", { q: `${name} ${artist}`.trim() })) ?? []).filter(same);
  const fine = hits.filter((r) => !r.syncedLyrics || !offbeat(r, secs));
  hits = fine.some((r) => r.syncedLyrics) ? fine : hits.map((r) => (r.syncedLyrics && offbeat(r, secs) ? { ...r, syncedLyrics: null, hasWordSync: false } : r));
  const groups = new Map<string, Hit[]>();
  for (const r of new Map(hits.map((r) => [r.id, r])).values()) groups.set(print(r), [...(groups.get(print(r)) ?? []), r]);
  const kept = exact && hits.find((r) => r.id === exact.id);
  const won = kept ? print(kept) : undefined;
  const album = (g: Hit[]) => +g.some((r) => !!t.album && !!r.albumName && alike(r.albumName, t.album));
  const newest = (g: Hit[]) => Math.max(...g.map((r) => r.id)); // ponytail: a guess (later uploads are usually fixes); the song's audio would know
  const off = (r: Hit) => (secs ? Math.abs(r.duration - secs) : 0);
  const voted = [...groups].sort(([a, x], [b, y]) => y.length - x.length || +(b === won) - +(a === won) || album(y) - album(x) || newest(y) - newest(x)).map(([, g]) => g.sort((a, b) => rank(a) - rank(b) || off(a) - off(b))[0]);
  const best = voted[0];
  if (!best) return;
  const source = "LRCLIB";
  if (rank(best) === 0) {
    const lines = await lyricsfile(best.lyricsfile!).catch(() => undefined);
    if (lines?.length) return { lines: tidy(lines), synced: true, source };
  }
  if (best.syncedLyrics) {
    const lines = parseLrc(best.syncedLyrics);
    // The runner-up's timed lines go along, for the song to pick between when its words are timed.
    const alt = voted.slice(1).find((r) => r.syncedLyrics)?.syncedLyrics;
    if (lines.length) return { lines: tidy(lines), synced: true, source, ...(alt && { alt: tidy(parseLrc(alt)) }) };
  }
  if (best.plainLyrics) return { lines: plain(best.plainLyrics), synced: false, source };
  return { lines: [], synced: false, source, instrumental: true };
}

const plain = (text: string): Line[] => text.trim().split(/\r?\n/).map((l) => ({ time: 0, text: l.trim() }));

const stamp = (m: string, s: string) => +m * 60 + +s.replace(":", ".");
const STAMP = /^\s*\[(\d+):(\d+(?:[.:]\d+)?)\]/;

// LRC: "[mm:ss.xx]line"; a line sung more than once has several stamps; [offset:ms] moves them all.
// Enhanced LRC also times the words inside a line: "[00:12.00]<00:12.00>Word <00:12.50>by <00:12.90>word<00:13.40>".
export function parseLrc(lrc: string): Line[] {
  const lines: Line[] = [];
  let offset = 0;
  for (let row of lrc.split(/\r?\n/)) {
    const off = /^\[offset:\s*([+-]?\d+)\]/i.exec(row);
    if (off) offset = +off[1] / 1000;
    const times: number[] = [];
    for (let m; (m = STAMP.exec(row)); row = row.slice(m[0].length)) times.push(stamp(m[1], m[2]));
    const line = words(row);
    // Word times belong to one singing of the line, so a repeated line keeps only its text.
    for (const time of times) lines.push(times.length > 1 ? { time, text: line.text } : { ...line, time });
  }
  // A positive offset makes lyrics appear sooner.
  return offset ? lines.map((l) => shift(l, -offset)) : lines;
}

function words(row: string): Omit<Line, "time"> {
  const parts = row.split(/<(\d+):(\d+(?:[.:]\d+)?)>/); // text, then (minutes, seconds, text) per word
  if (parts.length < 4) return { text: row.trim() };
  const ws: Word[] = [];
  let end: number | undefined;
  for (let i = 1; i < parts.length; i += 3) {
    const time = stamp(parts[i], parts[i + 1]);
    if (parts[i + 2]) ws.push({ time, text: parts[i + 2] });
    else end = time; // a closing stamp: when the last word stops
  }
  if (!ws.length) return { text: parts[0].trim() };
  ws[0].text = parts[0].trimStart() + ws[0].text;
  ws[ws.length - 1].text = ws[ws.length - 1].text.trimEnd();
  if (end !== undefined) ws[ws.length - 1].end = end;
  return { text: ws.map((w) => w.text).join("").trim(), words: ws, end };
}

const shiftWord = (w: Word, by: number): Word => ({ ...w, time: w.time + by, end: w.end === undefined ? undefined : w.end + by });
const shift = (l: Line, by: number): Line => ({
  ...l,
  time: l.time + by,
  end: l.end === undefined ? undefined : l.end + by,
  words: l.words?.map((w) => shiftWord(w, by)),
  bgWords: l.bgWords?.map((w) => shiftWord(w, by)),
});

export const stretched = (l: Lyrics, speed: number, lag: number): Lyrics => {
  if (!l.synced) return l;
  const at = (s: number) => lag + s / speed;
  const word = (w: Word) => ({ ...w, time: Math.max(0, at(w.time)), end: w.end === undefined ? undefined : Math.max(0, at(w.end)) });
  const keep = (xs?: Line[]) =>
    xs?.flatMap((x): Line[] => {
      const time = at(x.time);
      if (time < -0.05) return [];
      const end = x.end === undefined ? undefined : Math.max(0, at(x.end));
      return [{ ...x, time: Math.max(0, time), end, words: x.words?.map(word), bgWords: x.bgWords?.map(word) }];
    });
  return { ...l, lines: keep(l.lines) ?? [], alt: keep(l.alt) };
};

// LRCLIB's Lyricsfile: YAML with times in ms. Words carry their own trailing space. The parser loads
// only for word-synced songs.
type LyricsfileDoc = {
  metadata?: { offset_ms?: number };
  lines?: { text?: unknown; start_ms?: unknown; end_ms?: unknown; words?: { text?: unknown; start_ms?: unknown; end_ms?: unknown }[] }[];
};
async function lyricsfile(yaml: string): Promise<Line[]> {
  const doc = (await import("yaml")).parse(yaml) as LyricsfileDoc;
  const s = (ms: unknown) => (typeof ms === "number" ? ms / 1000 : undefined);
  const offset = s(doc.metadata?.offset_ms) ?? 0;
  return (doc.lines ?? []).flatMap((l) => {
    const time = s(l.start_ms);
    if (time === undefined) return [];
    const ws = (l.words ?? []).flatMap((w) => (s(w.start_ms) === undefined || w.text == null ? [] : [{ time: s(w.start_ms)!, end: s(w.end_ms), text: String(w.text) }]));
    const line: Line = ws.length ? { time, end: s(l.end_ms), text: ws.map((w) => w.text).join("").trim(), words: ws } : { time, end: s(l.end_ms), text: String(l.text ?? "").trim() };
    return [offset ? shift(line, -offset) : line];
  });
}

// In time order, with a ♪ for a long intro and for gaps the source marks with an end time.
function tidy(lines: Line[]): Line[] {
  const out: Line[] = [];
  for (const l of [...lines].sort((a, b) => a.time - b.time)) {
    const last = out.at(-1);
    if (last?.end !== undefined && l.time - last.end > 4) out.push({ time: last.end, text: "" });
    if (!(l.text === "" && out.at(-1)?.text === "")) out.push(l);
  }
  if (out[0] && out[0].time > 3 && out[0].text) out.unshift({ time: 0, text: "" });
  return out;
}

// NetEase Cloud Music, for synced lyrics LRCLIB doesn't have: a search, then the song's lyrics. Its API
// expects its own web player, so requests carry its Referer, a browser's User-Agent and an NMTID cookie (a
// random one, as NeteaseCloudMusicApi sends). A page can't set those or call it across origins, so in a
// browser this source fails and there are no lyrics; in the app it goes through Rust.
const hex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
const NETEASE = {
  Referer: "https://music.163.com/",
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
  Cookie: `NMTID=${hex(16)}; os=pc; appver=3.1.17.204416`,
};
type Song = { id: number; name: string; artists?: { name: string }[]; duration?: number }; // duration in ms
// The credits NetEase opens its lyrics with: "作词 : …", "Composer: …".
const CREDIT = /^(作词|作曲|编曲|制作人?|监制|混音|母带|和声|录音|吉他|贝斯|鼓|弦乐|出品|发行|企划|统筹|词|曲|lyrics|lyricist|composer|producers?|arranger|written by|mix(ed|ing)?|master(ed|ing)?)\s*(by)?\s*[:：]/i;

// NetEase YRC: "[lineMs,durMs](wordMs,durMs,0)syllable..." syllable/word-synced format.
export function parseYrc(yrc: string): Line[] {
  const out: Line[] = [];
  for (const raw of yrc.split(/\r?\n/)) {
    const row = raw.trim();
    if (!row || row.startsWith("{")) continue;
    const lm = /^\[(\d+),(\d+)\]/.exec(row);
    if (!lm) continue;
    const time = +lm[1] / 1000, end = (+lm[1] + +lm[2]) / 1000;
    const ws: Word[] = [];
    for (const m of row.slice(lm[0].length).matchAll(/\((\d+),(\d+)(?:,\d+)?\)([^(\r\n]*)/g)) {
      if (!m[3]) continue;
      const wt = +m[1] / 1000, wd = +m[2] / 1000;
      ws.push({ time: wt, end: wt + wd, text: m[3] });
    }
    const text = ws.map((w) => w.text).join("").trim();
    if (!text && !ws.length) continue;
    if (ws.length) ws[ws.length - 1].text = ws[ws.length - 1].text.trimEnd();
    out.push({ time, end, text, ...(ws.length && { words: ws }) });
  }
  return out;
}

async function netease(t: Track, words?: string): Promise<Lyrics | undefined> {
  const name = title(t);
  const artist = t.artists[0]?.name ?? "";
  const secs = seconds(t.duration);
  const call = async (path: string, q: Record<string, string>, method = "GET") => {
    const r = await http(`https://music.163.com/api/${path}?${new URLSearchParams(q)}`, { method, headers: NETEASE, signal: timeout() });
    if (!r.ok) throw new Error(`NetEase: ${r.status}`);
    const j = await r.json();
    if (j?.code != null && j.code !== 200) throw new Error(`NetEase: ${j.code}`); // -462 is it turning bots away, with a 200: not a miss
    return j;
  };
  // Mixtape's way: the four closest in length that pass the same-song test, their lyrics fetched at once.
  const off = (s: Song) => (secs && s.duration ? Math.abs(s.duration / 1000 - secs) : 0);
  const songs: Song[] = ((await call("search/pc", { s: `${name} ${artist}`.trim(), type: "1", limit: "10", offset: "0" }, "POST"))?.result?.songs ?? [])
    .filter((s: Song) => matches(t, s.name, s.artists?.map((a) => a.name) ?? [], s.duration && s.duration / 1000))
    .sort((a: Song, b: Song) => off(a) - off(b))
    .slice(0, 4);
  const got = await Promise.allSettled(songs.map((s) => call("song/lyric", { id: String(s.id), lv: "1", kv: "1", tv: "-1", yv: "1" })));
  if (got.length && got.every((g) => g.status === "rejected")) throw (got[0] as PromiseRejectedResult).reason;
  const source = "NetEase";
  // Prefer uncensored syllable-synced YRC over line-only LRC when available.
  const yrcs = got
    .map((g) => (g.status === "fulfilled" && typeof g.value?.yrc?.lyric === "string" ? parseYrc(g.value.yrc.lyric).filter((l) => !CREDIT.test(l.text)) : []))
    .filter((lines) => lines.some((l) => l.words?.length));
  const cleanYrc = yrcs.find((lines) => !lines.some((l) => l.text.includes("**")));
  if (cleanYrc) return { lines: tidy(cleanYrc), synced: true, source };
  const lrcs = got.map((g) => (g.status === "fulfilled" && typeof g.value?.lrc?.lyric === "string" ? (g.value.lrc.lyric as string) : ""));
  // Synced only: NetEase's untimed lyrics come stamped all at 0.
  const synced = lrcs.map((l) => parseLrc(l).filter((l) => !CREDIT.test(l.text))).filter((lines) => lines.filter((l) => l.time > 0).length > 1);
  if (!synced.length) return lrcs[0]?.includes("纯音乐，请欣赏") ? { lines: [], synced: false, source, instrumental: true } : undefined; // "pure music, enjoy"
  // With LRCLIB's plain words, the copy they fit best, wearing them; else the first that isn't censored.
  const fit = words ? synced.map((lines) => reskin(lines, words)).sort((a, b) => b.score - a.score)[0] : undefined;
  const lines = fit && fit.score >= 0.55 ? fit.lines : (synced.find((lines) => !lines.some((l) => l.text.includes("**"))) ?? synced[0]);
  return { lines: tidy(lines), synced: true, source };
}

// Mixtape's reskin: NetEase's timings carrying LRCLIB's words, which are usually typed out with more care
// (NetEase's are often censored or misheard). Walking forward through LRCLIB's words, each timed line takes
// the run that shares the most words with it (a near one first, then up to 25 words ahead); a line with no
// good match keeps its own. score: how well every line matched, on average.
const token = (w: string) => latin(w).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function reskin(timed: Line[], text: string) {
  const words = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !CREDIT.test(l) && !/^[[(].*[\])]$/.test(l)).flatMap((l) => l.split(/\s+/));
  const keys = words.map(token);
  const overlap = (a: Set<string>, from: number, len: number) => {
    const b = new Set(keys.slice(from, from + len).filter(Boolean));
    let both = 0;
    for (const w of b) if (a.has(w)) both++;
    return both / (a.size + b.size - both || 1);
  };
  let at = 0, sum = 0, count = 0;
  const lines = timed.map((l) => {
    const own = l.text.split(/\s+/).filter(Boolean);
    const mine = new Set(own.map(token).filter(Boolean));
    if (!mine.size) return l;
    count++;
    const best = (from: number, to: number) => {
      let top = { score: 0, from: 0, len: 0 };
      for (let i = from; i <= to && i < words.length; i++)
        for (let len = Math.max(1, own.length - 1); len <= own.length + 2 && i + len <= words.length; len++) {
          const score = overlap(mine, i, len);
          if (score > top.score) top = { score, from: i, len };
        }
      return top;
    };
    let m = best(at, at + 2);
    if (m.score < 0.5) { const far = best(at + 3, at + 25); if (far.score >= 0.55) m = far; }
    if (m.score < 0.34) return l;
    at = m.from + m.len;
    sum += m.score;
    return { ...l, text: words.slice(m.from, at).join(" "), words: undefined };
  });
  return { lines, score: count ? sum / count : 0 };
}

// Apple Music's lyrics, timed word by word, from the index am-lyrics uses: looked up by title, artist,
// album and length, then the TTML file it points to (on lrc.red). A result counts only if it's the same
// recording (title and main artist, length within 3 s) and timed by the word, which the index says, so
// anything else costs no second request; and only if every line fits inside the song. One 3 s budget
// for both requests, so a slow answer never holds up LRCLIB's.
type AppleHit = { track_name?: string; artist_name?: string; duration?: number; timing_type?: string; lyricsUrl?: unknown };
async function apple(t: Track): Promise<Lyrics | undefined> {
  const name = title(t);
  const artist = t.artists[0]?.name ?? "";
  const secs = seconds(t.duration);
  if (!artist) return;
  const signal = timeout(3000);
  const q = new URLSearchParams({ track: name, artist, ...(t.album && { album: t.album }), ...(secs && { duration: String(secs) }) });
  const r = await http(`https://lyrics-api.binimum.org/?${q}`, { signal });
  if (r.status === 404) return;
  if (!r.ok) throw new Error(`Apple lyrics: ${r.status}`);
  const hits: AppleHit[] = (await r.json())?.results ?? [];
  const candidates = hits
    .filter(
      (h): h is AppleHit & { lyricsUrl: string } =>
        typeof h.lyricsUrl === "string" &&
        (!h.timing_type || h.timing_type === "word") &&
        (!h.track_name || (alike(h.track_name, name) && sameVersion(h.track_name, t.title))) &&
        (!h.artist_name || alike(h.artist_name, artist)) &&
        (!secs || !h.duration || Math.abs(h.duration - secs) <= 12),
    )
    .sort((a, b) => (secs ? Math.abs((a.duration ?? secs) - secs) - Math.abs((b.duration ?? secs) - secs) : 0));
  const url = candidates[0]?.lyricsUrl;
  if (!url) return;
  let parsed: URL;
  try { parsed = new URL(url); } catch { return; }
  if (parsed.protocol !== "https:") return;
  // The file lives wherever the index says; off the app's allowlist, the webview fetches it itself.
  const file = await http(parsed.href, { signal }).catch(() => fetch(parsed.href, { signal }));
  if (!file.ok) throw new Error(`Apple lyrics file: ${file.status}`);
  const lyrics = parseTtml(await file.text());
  const last = lyrics?.lines.at(-1);
  if (!lyrics?.lines.some((l) => l.words) || (secs && last && (last.end ?? last.time) > secs + 12)) return;
  return lyrics;
}

// "12.3", "1:02.345", "1:02:03.4", or with a unit: "12.3s", "450ms".
const UNITS: Record<string, number> = { h: 3600, m: 60, s: 1, ms: 0.001 };
function clock(v: string | null) {
  const unit = v && /^([\d.]+)(h|m|s|ms)$/.exec(v.trim());
  if (unit) return +unit[1] * UNITS[unit[2]];
  const n = v?.trim().split(":").reduce((s, x) => s * 60 + +x, 0);
  return n === undefined || Number.isNaN(n) ? undefined : n;
}

// Proportionally subdivide an occasional multi-word span inside an otherwise word/syllable-timed line.
function subdivideMultiWord(ws: Word[], lineEnd?: number): Word[] {
  const out: Word[] = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (!/\S\s+\S/.test(w.text.trim())) {
      out.push(w);
      continue;
    }
    const end = w.end ?? ws[i + 1]?.time ?? lineEnd ?? w.time + 1;
    const chunks = w.text.match(/\S+\s*/g) ?? [w.text];
    const total = chunks.reduce((s, c) => s + Math.max(1, c.trim().length), 0) || 1;
    let at = w.time;
    const dur = Math.max(0.05, end - w.time);
    for (const c of chunks) {
      const span = (dur * Math.max(1, c.trim().length)) / total;
      out.push({ time: at, end: at + span, text: c });
      at += span;
    }
  }
  return out;
}

// Apple's TTML: a <p> a line and a timed <span> a syllable (or nested word/syllable spans), with a space between
// spans where a word ends. Backing vocals are spans marked ttm:role="x-bg"; songwriters and sometimes a
// romanisation (by each line's key) sit in the head.
const NS = { itunes: "http://music.apple.com/lyric-ttml-internal", ttm: "http://www.w3.org/ns/ttml#metadata", lrc: "http://lrc.red/lyric-ttml-internal" };
const attr = (el: Element, name: string, ...ns: string[]) => el.getAttribute(name) || ns.map((n) => el.getAttributeNS(n, name.split(":")[1])).find(Boolean) || null;
export function parseTtml(xml: string): Lyrics | undefined {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const timing = attr(doc.documentElement, "itunes:timing", NS.itunes);
  if (doc.getElementsByTagName("parsererror").length || (timing && timing !== "Word")) return;
  const roman = new Map<string, string>();
  for (const x of doc.querySelectorAll("transliteration text")) {
    const key = x.getAttribute("for");
    if (key && x.textContent?.trim()) roman.set(key, x.textContent.trim().replace(/\s+/g, " "));
  }
  const agents = new Map([...doc.getElementsByTagNameNS(NS.ttm, "agent")].map((a) => [attr(a, "xml:id", "http://www.w3.org/XML/1998/namespace") ?? "", a.getAttribute("type") ?? ""]));
  const singers: (string | undefined)[] = [];
  const lines: Line[] = [];
  let prevDiv: Element | null = null;
  for (const p of doc.getElementsByTagName("p")) {
    const main = syllables(p.childNodes);
    const pEnd = clock(p.getAttribute("end"));
    // If every span holds multiple words (line/phrase-timed disguised as word-timed), let the word finder time it;
    // otherwise subdivide only the occasional multi-word span so valid syllables stay intact.
    if (main.words.length) {
      const multi = main.words.filter((w) => /\S\s+\S/.test(w.text.trim())).length;
      if (multi === main.words.length) (main.loose = main.words.map((w) => w.text).join("")), (main.words = []);
      else if (multi > 0) main.words = subdivideMultiWord(main.words, pEnd);
    }
    const time = clock(p.getAttribute("begin")) ?? main.words[0]?.time;
    if (time === undefined) continue;
    const key = attr(p, "itunes:key", NS.itunes, NS.lrc);
    const bgParts = main.bgs.map((el) => syllables(el.childNodes));
    const bgText = bgParts.map((b) => (b.words.length ? b.words.map((w) => w.text).join("") : b.loose).trim()).filter(Boolean).join(" ");
    const bgWords: Word[] = [];
    for (let bi = 0; bi < bgParts.length; bi++) {
      const b = bgParts[bi];
      if (!b.words.length) continue;
      if (bgWords.length && !/\s$/.test(bgWords[bgWords.length - 1].text)) bgWords[bgWords.length - 1].text += " ";
      bgWords.push(...b.words);
    }
    if (bgWords.length) bgWords[bgWords.length - 1].text = bgWords[bgWords.length - 1].text.trimEnd();
    const div = p.parentElement?.tagName.toLowerCase() === "div" ? p.parentElement : null;
    const part = lines.length > 0 && !!div && !!prevDiv && div !== prevDiv;
    prevDiv = div;
    singers.push(attr(p, "ttm:agent", NS.ttm) ?? undefined);
    lines.push({
      time,
      end: pEnd,
      text: (main.words.length ? main.words.map((w) => w.text).join("") : main.loose).trim(),
      ...(main.words.length && { words: main.words }),
      ...(bgText && { bg: bgText, ...(bgWords.length && { bgWords }) }),
      ...(key && roman.has(key) && { roman: roman.get(key) }),
      ...(part && { part: true as const }),
    });
  }
  sides(singers, agents).forEach((side, i) => side && (lines[i].side = side));
  const writers = [...doc.getElementsByTagName("songwriter")].map((w) => w.textContent?.trim()).filter(Boolean).join(", ");
  return lines.length ? { lines: tidy(lines), synced: true, source: "Apple Music", ...(writers && { writers }) } : undefined;
}

// A line's (or its backing vocals') timed spans: syllables, with recursion for nested word/syllable <span>s
// and a space after a span where a word ends.
function walkSyllables(nodes: NodeListOf<ChildNode>, words: Word[], bgs: Element[]) {
  let loose = "";
  for (const node of nodes) {
    if (!(node instanceof Element)) {
      if (/\s/.test(node.textContent ?? "") && words.length && !/\s$/.test(words[words.length - 1].text)) words[words.length - 1].text += " ";
      else if (!/\s/.test(node.textContent ?? "")) loose += node.textContent ?? "";
    } else if (attr(node, "ttm:role", NS.ttm) === "x-bg") {
      bgs.push(node);
    } else if ([...node.children].some((c) => attr(c, "ttm:role", NS.ttm) !== "x-bg" && clock(c.getAttribute("begin")) !== undefined)) {
      loose += walkSyllables(node.childNodes, words, bgs);
    } else {
      const time = clock(node.getAttribute("begin"));
      if (time === undefined) loose += node.textContent ?? "";
      else words.push({ time, end: clock(node.getAttribute("end")), text: node.textContent ?? "" });
    }
  }
  return loose;
}
function syllables(nodes: NodeListOf<ChildNode>) {
  const words: Word[] = [], bgs: Element[] = [];
  const loose = walkSyllables(nodes, words, bgs);
  if (words.length) words[words.length - 1].text = words[words.length - 1].text.trimEnd();
  return { words, loose, bgs };
}

// Duets, as am-lyrics lays them out: the first singer on the left, and each change of singer swaps
// sides; a group (everyone) stays left. If nearly every line ended up right, all of them flip.
function sides(singers: (string | undefined)[], types: Map<string, string>) {
  let left = true, last: string | undefined;
  const out = singers.map((id): "start" | "end" | undefined => {
    if (!id) return;
    const type = types.get(id) || (id === "v1000" ? "group" : id === "v2000" ? "other" : "person");
    if (type === "group") return "start";
    left = last === undefined ? type !== "other" : id !== last ? !left : left;
    last = id;
    return left ? "start" : "end";
  });
  const marked = out.filter(Boolean).length;
  const right = out.filter((s) => s === "end").length;
  const flip = marked > 0 && Math.round((right / marked) * 100) >= 85;
  return out.map((s) => (s === "end" ? (flip ? undefined : "end") : s === "start" && flip ? "end" : undefined));
}

// Where lyrics come from, the first that has them: Apple's word-timed lyrics, LRCLIB's synced ones, then
// NetEase Cloud Music's (wearing LRCLIB's plain words when it has them, as Mixtape does), then LRCLIB's
// plain ones. Apple and LRCLIB are asked at once, so a song Apple lacks waits no longer than LRCLIB takes;
// NetEase (slower, and far away) only when neither has synced lyrics. None: just no lyrics, with no error,
// and a source that didn't answer is asked again the next time they're shown. Settings → Lyrics can
// switch any of them off.
const SOURCES = { apple: "Apple Music", lrclib: "LRCLIB", netease: "NetEase" } as const;
const off = (name: string) => useSettings.getState().lyricsOff.some((k) => SOURCES[k] === name);
// One source picked for a song (the lyrics view's Source panel) is the only one asked for it, even if it's off.
export const useSource = create<{ songs: Record<string, LyricsSource> }>()(persist(() => ({ songs: {} }), { name: "lyrics-source", storage: createJSONStorage(() => idb) }));
const pinned = (t: Track) => useSource.getState().songs[songKey(t)];
export function pickSource(t: Track, from?: LyricsSource) {
  useSource.setState((s) => { const songs = { ...s.songs }; if (from) songs[songKey(t)] = from; else delete songs[songKey(t)]; return { songs }; });
  lookAgain(t);
}
export type LyricMatch = { id: string; title: string; artists: Track["artists"]; duration?: string; album?: string; thumb?: string };
export const useLyricMatch = create<{ songs: Record<string, LyricMatch> }>()(
  persist(() => ({ songs: {} }), { name: "lyrics-match", storage: createJSONStorage(() => idb) }),
);
export const useMatchedSong = (t?: Track) => useLyricMatch((s) => (t ? s.songs[heard(t)] : undefined));
export function matchLyrics(t: Track, target?: Track) {
  useLyricMatch.setState((s) => {
    const songs = { ...s.songs };
    if (target) songs[heard(t)] = { id: target.id, title: target.title, artists: target.artists, duration: target.duration, album: target.album, thumb: target.thumb };
    else delete songs[heard(t)];
    return { songs };
  });
  lookAgain(t);
}
// The Source panel's look at each source on its own, kept for the session (again: ask it afresh). null: it has none.
const peeks = new Map<string, Promise<Lyrics | null>>();
export function peek(t: Track, from: LyricsSource, again?: boolean) {
  const k = `${from}:${songKey(t)}`;
  if (again || !peeks.has(k)) peeks.set(k, original(t).then(({ as, fit }) => ({ apple, lrclib, netease } as const)[from](as).then((l) => fit(l) ?? null)).catch(() => (peeks.delete(k), null)));
  return peeks.get(k)!;
}
// A source that didn't answer (busy, slow, offline for a moment) is asked twice more before giving up, so
// "no lyrics" means none were found, not that a source hiccuped.
// A slowed or sped-up file (local.ts SongEdit) asks as the original, by its name and length, and stretches
// what comes back to fit.
// A streamed slowed or sped-up version ("… (Hardstyle Slowed)") borrows the original's lyrics and is stretched by
// how their lengths differ: the song with the same name minus those words, from its own release first, else
// the top YouTube Music result by that name (by the same artist if there is one, as slowed uploads are often
// someone else's). A length that's off by more than any slowed or sped-up edit is a different song, and asks as itself.
const SPEED = /\s*\b(?:(?:super|ultra)\s+)?(?:slowed(?:\s*(?:\+|&|and)\s*reverb)?|sped\s*up|speed\s*up|nightcore)\b/gi;
const EDIT_TAG = /\b(remix|rmx|tiktok|tik\s*tok|edit|reverb|bass\s*boosted|hardstyle|jersey\s*club|flip|rework|bootleg|vip|mashup|8d|extended|radio\s*edit|club\s*mix|dub|phonk|pitched|slowed|sped\s*up|speed\s*up|nightcore|lyrics?|official|audio|video)\b/i;
// A local file counts too unless its song info already says its speed (original() stretches those itself).
const sped = (t: Track) => !(t.file && useLocal.getState().edits[t.file]?.speed) && t.title.search(SPEED) >= 0;

// Extract clean original song title & artists from remixes, speed edits, and fan uploads.
export function editBaseQuery(t: Track): { title: string; artists: Track["artists"]; speedEdit: boolean } | undefined {
  const speedEdit = sped(t);
  if (!speedEdit && !EDIT_TAG.test(t.title) && !(!t.albumId && /\s+[-–—~]\s+/.test(t.title))) return undefined;
  let plain = t.title.replace(/[ﾉノ∕⁄／⧸]/g, "/");
  const preEmoji = plain.replace(/\s*[\p{Extended_Pictographic}].*$/u, "").trim();
  if (preEmoji) plain = preEmoji;
  plain = plain.replace(/\s*["„“][^"“”]{3,}["“”]?\s*$/, "").trim();
  const VERSION_WORDS = /\b(?:remix|rmx|edit|mix|version|slowed|sped\s*up|speed\s*up|nightcore|reverb|vip|flip|rework|bootleg|dub|extended|radio|club|acoustic|instrumental|remaster(?:ed)?|mashup|hardstyle|phonk|pitched|jersey\s*club|bass\s*boosted|8d|official|audio|video|lyrics?)\b/gi;
  let artists: Track["artists"] | undefined;
  const split = /^(.+?)\s+[-–—~]\s+(.+)$/.exec(plain);
  if (split) {
    const lhs = split[1].trim(), rhs = split[2].trim();
    const hasVersion = EDIT_TAG.test(rhs) || VERSION.test(rhs.toLowerCase()) || SPEED.test(rhs);
    const rhsRest = rhs.replace(VERSION_WORDS, "").replace(/[+&/|\s\-–—]+/g, " ").trim();
    const lhsIsArtist = t.artists.some((a) => alike(a.name, lhs));
    const rhsIsRemixer = !!rhsRest && !/[([/|]/.test(rhs) && t.artists.some((a) => alike(a.name, rhsRest));
    const rhsIsVersionSuffix = hasVersion && (!rhsRest || (!!t.albumId && !lhsIsArtist) || rhsIsRemixer);
    if (rhsIsVersionSuffix) {
      plain = lhs;
    } else if (lhs.length <= 70 && !/^(official|lyrics?|audio|video|remix|tiktok|tik\s*tok|edit|prod\.?)\b/i.test(lhs)) {
      const parsedArtists = credits(lhs).map((name) => ({ name }));
      if (parsedArtists.length) {
        artists = parsedArtists;
        plain = rhs;
      }
    }
  }
  const cleaned = plain
    .replace(/\s*[([][^)\]]*\b(?:remix|rmx|tiktok|tik\s*tok|edit|slowed|sped\s*up|speed\s*up|nightcore|reverb|bass\s*boosted|hardstyle|jersey\s*club|flip|rework|bootleg|vip|mashup|8d|extended|club\s*mix|radio\s*edit|phonk|pitched|lyrics?|official|audio|video|visuali[sz]er|hd|hq|4k|feat|ft|with|prod)\b[^)\]]*[)\]]/gi, "")
    .replace(/\s+[-–—]\s+[^-–—]*\b(?:remix|rmx|edit|mix|version|slowed|sped\s*up|speed\s*up|nightcore|reverb|vip|flip|rework|bootleg|dub|extended|radio|club|acoustic|instrumental|remaster(?:ed)?|mashup|hardstyle|phonk|pitched|jersey\s*club|bass\s*boosted|8d)\b.*$/i, "")
    .replace(SPEED, "")
    .replace(/(?:^|\s)[/|]\s*(?:slowed|sped\s*up|reverb|remix|rmx|edit|lyrics?|tiktok).*$/i, "")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/(\s*[-–|/~]\s*)+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return undefined;
  return { title: cleaned, artists: artists ?? t.artists, speedEdit };
}

const twins = new Map<string, Promise<Track | undefined>>();
// Find the original catalogue track behind a speed edit, remix, or "Artist - Song (Remix)" upload.
const twin = (t: Track) => {
  const base = editBaseQuery(t);
  if (!base) return Promise.resolve(undefined);
  const baseNorm = norm(base.title);
  const artistNorms = base.artists.flatMap((a) => credits(a.name)).map((n) => norm(n)).filter(Boolean);
  const pick = (ts: Track[]) => {
    const xs = ts.filter((x) => x.id !== t.id && [x.title, x.title.replace(/\s*[([][^)\]]*[)\]]/g, "")].some((n) => norm(n) === baseNorm));
    return xs.find((x) => x.artists.some((a) => artistNorms.includes(norm(a.name)))) ?? xs[0];
  };
  const query = `${base.title} ${base.artists.slice(0, 2).map((a) => a.name).join(" ")}`.trim();
  const k = `${t.albumId ?? ""}|${baseNorm}|${artistNorms.slice(0, 2).join(",")}`;
  if (!twins.has(k)) {
    twins.set(
      k,
      (async () => (t.albumId && pick((await collection(t.albumId).catch(() => undefined))?.tracks ?? [])) || pick(await searchKind(query, "song")))().catch(() => {
        twins.delete(k);
        return undefined;
      }),
    );
  }
  return twins.get(k)!;
};
const fitBorrowed = (t: Track, o: Track, forceStretch = false) => {
  const speed = (seconds(o.duration) ?? 0) / (seconds(t.duration) ?? 0);
  const stretch = !!speed && speed >= 0.6 && speed <= 1.6 && (forceStretch || speed < 0.88 || speed > 1.12);
  return <L extends Lyrics | null | undefined>(l: L) =>
    (l ? { ...(stretch ? stretched(l, speed, 0) : l), alt: undefined, borrowed: stretch ? BORROWED : 0 } : l) as L;
};
async function original(t: Track) {
  const manual = useLyricMatch.getState().songs[heard(t)];
  if (manual) return { as: manual, fit: fitBorrowed(t, manual, sped(t)), twin: manual };
  const e = t.file ? useLocal.getState().edits[t.file] : undefined;
  if (e?.speed) {
    // A song editor edit borrows its original's lyrics as they are (remix.ts); its trim is in the lag.
    const own = remixOf(t.file!)?.of, speed = e.speed;
    const as = own ?? { ...t, title: stripVersion(t.title), duration: mmss((seconds(t.duration) ?? 0) * speed) };
    const fit = <L extends Lyrics | null | undefined>(l: L) =>
      (l ? { ...stretched(l, speed, e.lag ?? edges[t.id]?.from ?? 0), alt: undefined, borrowed: BORROWED } : l) as L;
    return { as, fit, ...(own && { twin: own }) };
  }
  const o = sped(t) ? await twin(t) : undefined, speed = o && (seconds(o.duration) ?? 0) / (seconds(t.duration) ?? 0);
  // Borrowed lyrics are already fit to the original's recording, so the edit's own sound never moves them or
  // picks LRCLIB's other copy (useLyrics): a slowed mix is too far from what that hears to judge.
  const mark = (borrowed: number) => <L extends Lyrics | null | undefined>(l: L) => (l && sped(t) ? { ...(borrowed ? stretched(l, speed!, 0) : l), alt: undefined, borrowed } : l) as L;
  if (!o || !speed || speed < 0.6 || speed > 1.6) return { as: t, fit: mark(0) };
  return { as: o, fit: mark(BORROWED), twin: o };
}
// The original's lyrics as it shows them, already moved to fit its own recording and with the words found in
// it, so its slowed or sped-up version is as well timed as it is, and nothing's aligned again on the edit's sound.
async function shown(o: Track) {
  const l = await stored(o);
  const kept = l?.synced ? await idbGet<{ words: (Word[] | null)[] }>(`words:v14:${heard(o)}:${hash(l.lines)}`).catch(() => undefined) : undefined;
  return withWords(l, kept?.words);
}
async function find(t: Track): Promise<Lyrics | null> {
  const { as, fit, twin: foundTwin } = await original(t);
  let res: Lyrics | null = null;
  for (let i = 0; ; i++)
    try {
      res = fit(foundTwin && !pinned(t) ? await shown(foundTwin) : await ask(as, pinned(t)));
      break;
    } catch (e) {
      if (i === 2) throw e;
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
  if (res || foundTwin || pinned(t) || sped(t)) return res;
  const base = editBaseQuery(t);
  if (!base) return null;
  const o = await twin(t).catch(() => undefined);
  if (o) {
    const l = await shown(o).catch(() => null);
    if (l) return fitBorrowed(t, o, false)(l);
  }
  const fallback = await ask({ ...t, title: base.title, artists: base.artists.length ? base.artists : t.artists, album: undefined, duration: undefined }).catch(() => null);
  return fallback ? { ...fallback, alt: undefined, borrowed: 0 } : null;
}
async function ask(t: Track, pin?: LyricsSource): Promise<Lyrics | null> {
  let down = false;
  const miss = () => void (down = true);
  const use = (name: string, from: (t: Track) => Promise<Lyrics | undefined>) => ((pin ? SOURCES[pin] !== name : off(name)) ? undefined : from(t).catch(miss));
  const fromLrclib = use(SOURCES.lrclib, lrclib);
  const fromApple = await use(SOURCES.apple, apple);
  if (fromApple) return fromApple;
  const l = await fromLrclib;
  if (l?.synced || l?.instrumental) return l;
  const found = (await use(SOURCES.netease, (t) => netease(t, l?.lines.map((x) => x.text).join("\n")))) ?? l;
  if (found) return found;
  if (down) throw new Error(tr("lyrics.sourceNoAnswer"));
  return null;
}

// A song file's own lyrics (local.rs local_lyrics), ahead of every source: synced ones in its tags, then a
// .lrc file beside it, then plain ones in its tags. Read each time, not kept: they're on disk already,
// and you may have just fixed the .lrc.
export async function fromFile(path: string): Promise<Lyrics | undefined> {
  const { embedded, lrc } = await invoke<{ embedded?: string; lrc?: string }>("local_lyrics", { path }).catch(() => ({ embedded: undefined, lrc: undefined }));
  const synced = (text?: string) => !!text && text.split(/\r?\n/).some((r) => STAMP.test(r));
  if (synced(embedded)) return { lines: tidy(parseLrc(embedded!)), synced: true, source: tr("lyrics.sourceSongFile") };
  if (synced(lrc)) return { lines: tidy(parseLrc(lrc!)), synced: true, source: tr("lyrics.sourceLrcFile") };
  if (embedded?.trim()) return { lines: plain(embedded), synced: false, source: tr("lyrics.sourceSongFile") };
}

// A downloaded song's lyrics, fetched now (if they aren't kept already) so they're there offline.
// How many songs' lyrics are kept, and forgetting them (Settings → Library). Yours stay; a downloaded
// song's are fetched again the next time it plays online.
export const keptLyrics = () => idbKeys("lyrics:").then((k) => k.length);
export const forgetLyrics = () => idbDelete("lyrics:");

// Forgets what's kept for this song and asks every source again: for a miss kept from a bad day, or a
// song a source has since added.
export function lookAgain(t: Track) {
  const key = `lyrics:${heard(t)}`;
  put(key, {});
  idbDel(`lyrics:v10:${heard(t)}`).catch(() => {}).then(() => stored(t)).then((value) => put(key, { value }), () => put(key, { failed: true }));
}

export const keepLyrics = (t: Track) => stored(t).then(() => {}, () => {});

// Lyrics found are kept on disk, so a song heard before has them at once, even offline, with no request.
// A miss is kept two days, then asked again, as sources keep adding songs. It's only a miss for the name it
// was asked with: a recording heard under YouTube's Latin "Bla Bla" first finds "Бла Бла" when a song
// carrying that name plays it (missed, read by useLyrics). ponytail: never pruned (a few KB a song); bump
// the version when a source is added, or what's read from one changes (v2: Apple's backing-vocal timings
// and duet sides; v3: Mixtape's matching; v4: no copies that can't fit the song;
// v5: a span holding several words isn't a word; v6: CTC syllable alignment, YRC & word-sync slide;
// v9: strict version match on remixes so official remix lyrics aren't replaced or resequenced over the studio original;
// v10: invalidate cached remix outputs after expanding catalogue/specific-remix detection and baseline gating).
const missed = new Map<string, string>();
const askedKey = (t: Track) => songKey(t) + (useLyricMatch.getState().songs[heard(t)]?.id ? `~m:${useLyricMatch.getState().songs[heard(t)]!.id}` : editBaseQuery(t) ? "~3" : "");
async function stored(t: Track): Promise<Lyrics | null> {
  // A source you picked beats the file's own lyrics; This File (no pick) puts them first.
  const own = t.file && !pinned(t) ? await fromFile(t.file) : undefined;
  if (own) return own;
  // Lyrics found under the song's old name (a video renamed to its song or remix) are asked for again.
  const key = `lyrics:v10:${heard(t)}`, asked = askedKey(t); // ~2: a miss from before versions borrowed their original's (or read "Artist ~ Song" names) is asked again
  const kept = await idbGet<{ at: number; lyrics: Lyrics | null; asked?: string }>(key).catch(() => undefined);
  const pin = pinned(t), use = kept && !(kept.lyrics?.remix && kept.lyrics.remix !== REMIX_VER) && !(sped(t) && kept.lyrics && kept.lyrics.borrowed !== 0 && kept.lyrics.borrowed !== BORROWED) && (kept.lyrics ? (!kept.asked || kept.asked.replace(/~\d*$/, "") === asked.replace(/~\d*$/, "")) && (pin ? kept.lyrics.source === SOURCES[pin] : !off(kept.lyrics.source)) : kept.asked === asked && Date.now() - kept.at < 2 * 86_400_000);
  // A rebuilt remix waiting to be rebuilt again shows as it was while no source answers.
  const lyrics = use ? kept.lyrics : await find(t).catch((e) => { if (kept?.lyrics?.remix && kept.lyrics.remix !== REMIX_VER && !off(kept.lyrics.source)) return undefined; throw e; });
  if (lyrics === undefined) return kept!.lyrics;
  if (!use) idbPut(key, { at: Date.now(), lyrics, asked }).catch(() => {});
  if (!lyrics) missed.set(heard(t), asked);
  return lyrics;
}

// Lyrics you wrote or fixed yourself. They beat every source, and are kept by song (its bare title and
// main artist), so they stay when the song comes back under another id. text is LRC, or plain.
export type Mine = { title: string; artist: string; text: string; at: number };
export const useMine = create<{ songs: Record<string, Mine> }>()(persist(() => ({ songs: {} }), { name: "my-lyrics", storage: createJSONStorage(() => idb) }));
export const songKey = (t: Track) => `${norm(title(t))}|${norm(t.artists[0]?.name ?? "")}`;
export const titleOf = title;

// Synced once every line has its time. Until then (partway through stamping them) they read as plain
// text, so no line goes missing.
const parsedMine = new WeakMap<Mine, Lyrics>();
export function fromMine(mine: Mine): Lyrics {
  let l = parsedMine.get(mine);
  if (!l) {
    const rows = mine.text.split(/\r?\n/).filter((r) => r.trim() && !/^\[[a-z]+:/i.test(r)); // not [ar:…] tags
    const synced = rows.length > 0 && rows.every((r) => STAMP.test(r));
    l = synced
      ? { lines: tidy(parseLrc(mine.text)), synced, source: "you" }
      : { lines: plain(mine.text.replace(/^\s*(\[\d+:\d+(?:[.:]\d+)?\]\s*)+/gm, "")), synced, source: "you" };
    parsedMine.set(mine, l);
  }
  return l;
}

export function saveMine(key: string, { title, artist, track }: { title: string; artist: string; track?: Track }, text: string) {
  if (!text.trim()) return removeMine(key);
  useMine.setState((s) => ({ songs: { ...s.songs, [key]: { title, artist, text, at: Date.now() } } }));
  notify({ text: tr("lyrics.saved"), detail: artist ? `${title} · ${artist}` : title, thumb: track?.thumb });
}
export function removeMine(key: string) {
  const was = useMine.getState().songs[key];
  if (!was) return;
  useMine.setState((s) => ({ songs: Object.fromEntries(Object.entries(s.songs).filter(([k]) => k !== key)) }));
  notify({ text: tr("lyrics.removed"), detail: was.title, undo: () => (useMine.setState((s) => ({ songs: { ...s.songs, [key]: was } })), useStore.setState({ toast: undefined })) });
}

// Any lyrics as text to edit: LRC when synced, so the times survive.
export const lrcTime = (t: number) => {
  const cs = Math.max(0, Math.round(t * 100));
  return `${String(Math.floor(cs / 6000)).padStart(2, "0")}:${((cs % 6000) / 100).toFixed(2).padStart(5, "0")}`;
};
export const asText = (l: Lyrics) => l.lines.map((x) => (l.synced ? `[${lrcTime(x.time)}] ${x.text}` : x.text)).join("\n");

// Each song's lyrics, translation and romanisation, fetched once and shared by every view showing them.
// A result with neither value nor failed is still loading, and so is an early one: part of the value, with more to come.
type Result<T> = { value?: T; failed?: true; early?: true };
const results = new Map<string, Result<unknown>>();
class CancelledError extends Error {}
const listeners = new Set<() => void>();
function put(key: string, r: Result<unknown>) {
  results.delete(key);
  results.set(key, r);
  if (results.size > 60) results.delete(results.keys().next().value!);
  listeners.forEach((l) => l());
}
function drop(key: string) {
  results.delete(key);
  listeners.forEach((l) => l());
}
function fetchOnce(key: string, fn: () => Promise<unknown>) {
  const r = results.get(key);
  if (r && !r.failed) return;
  put(key, {});
  fn().then(
    (value) => put(key, { value }),
    (e) => (e instanceof CancelledError ? drop(key) : put(key, { failed: true })),
  );
}
const subscribe = (cb: () => void) => (listeners.add(cb), () => void listeners.delete(cb));
export { subscribe as subscribeLyrics };
function useResult<T>(key: string | undefined, fn: () => Promise<T>) {
  const online = useOnline(); // what failed offline goes again on reconnect
  useEffect(() => void (key && fetchOnce(key, fn)), [key, online]);
  const r = useSyncExternalStore(subscribe, () => (key ? results.get(key) : undefined)) as Result<T> | undefined;
  return { ...r, loading: !!key && !r?.failed && (r?.value === undefined || !!r.early), retry: () => key && fetchOnce(key, fn) };
}

// Each song's own timing nudge (s; positive shows the lyrics later), kept by song like your lyrics.
export const useTiming = create<{ songs: Record<string, number> }>()(persist(() => ({ songs: {} }), { name: "lyrics-timing", storage: createJSONStorage(() => idb) }));
export function nudgeLyrics(t: Track, by: number | null) {
  const key = songKey(t);
  useTiming.setState((s) => {
    const next = by === null ? 0 : Math.round(((s.songs[key] ?? 0) + by) * 100) / 100;
    const { [key]: _, ...rest } = s.songs;
    return { songs: next ? { ...rest, [key]: next } : rest };
  });
}
const shifted = new WeakMap<Lyrics, { by: number; l: Lyrics }>();
function timed<L extends Lyrics | null | undefined>(l: L, by = 0): L {
  if (!l || !by || !l.synced) return l;
  let hit = shifted.get(l);
  if (hit?.by !== by) shifted.set(l, (hit = { by, l: { ...l, lines: l.lines.map((x) => shift(x, by)) } }));
  return hit.l as L;
}

// Word timings from the song itself (align.rs), for synced lines that only time themselves, worked out
// once a lyrics view shows the song and kept on disk by song and lyrics, so fixing them times them again.
// The model knows Latin letters, in any language, so only lines in Latin script (accents dropped) or Cyrillic (spelt out
// in Latin) go; the rest, and any line it can't find, keep the estimate. Each line's index gets its words,
// or null. Fetched lyrics found to be off from the song as a whole (timed to another upload) are kept
// moved, so every view has them right; your own stay where you put them.
const SPELLED = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\s]*$/u;
const CYRILLIC = Object.fromEntries([..."абвгдеёжзийклмнопрстуфхцчшщъыьэюяіїєґ"].map((c, i) => [c, "A B V G D E YO ZH Z I Y K L M N O P R S T U F H TS CH SH SHCH - Y - E YU YA I YI YE G".split(" ")[i].replace("-", "")]));
const letters = (w: string) => w.toLowerCase().replace(/[а-яёіїєґ]/g, (c) => CYRILLIC[c]).normalize("NFKD").replace(/\p{M}/gu, "").replace(/[’‘`]/g, "'").toUpperCase().replace(/[^A-Z']/g, "");
const hash = (lines: Line[]) => [...lines.map((l) => `${l.time}${l.text}`).join("\n")].reduce((h, c) => (h * 31 + c.codePointAt(0)!) | 0, 0) >>> 0;

// A song's lyrics in sections: the blocks between breaks ("" lines) or pauses of 2.5 s or more. A section sung again
// (a chorus) is the first one's id. all: every one in order, as written; else each once. end: where it stops (the
// break, the next line, or its last line's end).
export type Section = { id: number; lines: Line[]; end: number };
// ponytail: a line without an end is guessed to last 80 ms a letter, at most 6 s; a source's own ends are better.
const lineEnd = (x: Line) => x.end ?? x.time + Math.min(6, x.text.length * 0.08);
const cutEnd = (last: Line, next: Line) => (next.time > last.time ? Math.min(next.time, lineEnd(last)) : lineEnd(last));
function subdivideBlock(block: { lines: Line[]; end: number }): { lines: Line[]; end: number }[] {
  const n = block.lines.length;
  if (n <= 8) return [block];
  let bestK = 4, bestScore = -Infinity;
  for (let k = 4; k <= n - 4; k++) {
    const gap = Math.max(0, block.lines[k].time - lineEnd(block.lines[k - 1]));
    const score = gap + (k % 4 === 0 ? 0.4 : 0) - 0.04 * Math.abs(k - n / 2);
    if (score > bestScore) (bestScore = score), (bestK = k);
  }
  const left = { lines: block.lines.slice(0, bestK), end: cutEnd(block.lines[bestK - 1], block.lines[bestK]) };
  const right = { lines: block.lines.slice(bestK), end: block.end };
  return [...subdivideBlock(left), ...subdivideBlock(right)];
}
export function splitLyricSections(lines: Line[], all = false): Section[] {
  const tier1: { lines: Line[]; end: number }[] = [];
  let cur: Line[] = [];
  const close = (end: number) => (cur.length && tier1.push({ lines: cur, end }), (cur = []));
  for (const x of lines) {
    const prev = cur.at(-1);
    if (!x.text.trim()) close(prev && x.time <= prev.time ? lineEnd(prev) : x.time);
    else {
      if (prev && (x.part || x.time - lineEnd(prev) >= 2.5)) {
        close(x.part ? cutEnd(prev, x) : Math.min(x.time, lineEnd(prev) + 2.5));
      }
      cur.push(x);
    }
  }
  if (cur.length) close(lineEnd(cur.at(-1)!));

  // Tier 2: detect repeated multi-line blocks (choruses/hooks/pre-hooks) inside continuous lyrics.
  const flat: { b: number; i: number; key: string }[] = [];
  const blockStart: number[] = [];
  tier1.forEach((blk, b) => {
    blockStart.push(flat.length);
    blk.lines.forEach((line, i) => flat.push({ b, i, key: norm(line.text) }));
  });
  const cutBefore = new Set<number>(blockStart);
  for (let a = 0; a < flat.length; a++) {
    if (!flat[a].key) continue;
    for (let b = a + 1; b < flat.length; b++) {
      if (flat[a].key !== flat[b].key) continue;
      if (a > 0 && flat[a - 1].key === flat[b - 1].key) continue;
      let len = 1;
      while (a + len < b && b + len < flat.length && flat[a + len].key && flat[a + len].key === flat[b + len].key) len++;
      if (len >= 2) {
        let chars = 0;
        for (let k = 0; k < len; k++) chars += flat[a + k].key.length;
        if (chars >= 16) {
          cutBefore.add(a);
          cutBefore.add(a + len);
          cutBefore.add(b);
          if (b + len < flat.length) cutBefore.add(b + len);
        }
      }
    }
  }
  const tier2: { lines: Line[]; end: number }[] = [];
  tier1.forEach((blk, b) => {
    const base = blockStart[b];
    const cuts = [0];
    for (let i = 1; i < blk.lines.length; i++) if (cutBefore.has(base + i)) cuts.push(i);
    cuts.push(blk.lines.length);
    for (let c = 0; c < cuts.length - 1; c++) {
      const slice = blk.lines.slice(cuts[c], cuts[c + 1]);
      const end = c + 1 === cuts.length - 1 ? blk.end : cutEnd(slice.at(-1)!, blk.lines[cuts[c + 1]]);
      tier2.push(...subdivideBlock({ lines: slice, end }));
    }
  });

  const ids = new Map<string, number>();
  return tier2.flatMap((b) => {
    const key = b.lines.map((x) => norm(x.text)).join("|"), seen = ids.has(key);
    if (!seen) ids.set(key, ids.size);
    return seen && !all ? [] : [{ id: ids.get(key)!, ...b }];
  });
}
// Where a song's best stretch starts, for hearing it the first time: the section sung most (the chorus), its first time round.
// No timed words, or nothing sung twice: a third of the way in. Never so late that the stretch runs out of song.
export function bestPart(lines: Line[], length: number, stretch: number) {
  const all = splitLyricSections(lines, true), sung = (s?: Section) => (s ? all.filter((x) => x.id === s.id).length : 1);
  const top = all.reduce<Section | undefined>((best, s) => (sung(s) > sung(best) ? s : best), undefined);
  return Math.max(0, Math.min(top ? top.lines[0].time : length / 3, length - stretch));
}
export const lyricsOf = (t: Track) => stored(t).catch(() => null);
// The sections where the song sings them (offset: when each starts), as lines; a break between two further apart than
// `gap` (7 s, where the lyrics show dots: a shorter break would only be a wider space between two lines).
export type Placed = { section_id: number; offset: number; score: number };
export function placeSections(sections: Section[], placed: Placed[], gap = 7): Line[] {
  const by = new Map(sections.map((s) => [s.id, s])), out: Line[] = [];
  const ps = [...placed].filter((p) => by.has(p.section_id)).sort((a, b) => a.offset - b.offset);
  ps.forEach((p, k) => {
    const s = by.get(p.section_id)!, d = p.offset - s.lines[0].time;
    const nextOffset = ps[k + 1]?.offset ?? Infinity;
    const clampTime = (t: number) => (gap >= 0 && Number.isFinite(nextOffset) ? Math.min(t, nextOffset) : t);
    const move = <W extends Word>(w: W): W => ({ ...w, time: clampTime(w.time + d), end: w.end === undefined ? undefined : clampTime(w.end + d) });
    const shifted = gap >= 0 && Number.isFinite(nextOffset) ? s.lines.filter((x, idx) => idx === 0 || x.time + d < nextOffset - 0.05) : s.lines;
    out.push(...shifted.map((x) => ({ ...move(x), words: x.words?.map(move), bgWords: x.bgWords?.map(move) })));
    if (nextOffset - (s.end + d) >= gap) out.push({ time: clampTime(s.end + d), text: "" });
  });
  return out;
}
// The editor's sections, and laid out in a new order from `at`: each keeps the time it had until the next began, so ones
// left beside each other stay where they were. Every break is written, so the sections read back as they are.
export type Part = Section & { span: number };
export const lyricParts = (lines: Line[]): Part[] => splitLyricSections(lines, true).map((s, k, ss) => ({ ...s, span: (ss[k + 1]?.lines[0].time ?? s.end) - s.lines[0].time }));
export const layParts = (ps: Part[], at: number): Line[] => placeSections(ps.map((p, k) => ({ ...p, id: k })), ps.map((_, k) => ({ section_id: k, offset: (at += k ? ps[k - 1].span : 0), score: 0 })), -Infinity);
// What Whisper heard (transcribe_segments), matched to the sections of the real lyrics by the words and word pairs
// they share, spelt alike across scripts (Cyrillic and accents as Latin letters). A section starts again where a
// segment matches an earlier line of it than the last one did (a chorus twice in a row). Only the lyrics are shown.
export type Segment = { start: number; end: number; text: string };
const grams = (text: string) => {
  const w = (text.match(WORDS) ?? []).map((x) => letters(x) || norm(x)).filter(Boolean);
  return new Set([...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)]);
};
export function matchTranscriptToSections(segments: Segment[], sections: Section[]): Placed[] {
  const lines = sections.flatMap((s) => s.lines.map((x, j) => ({ s, j, g: grams(j + 1 < s.lines.length ? `${x.text} ${s.lines[j + 1].text}` : x.text) })));
  const out: (Placed & { j: number; until: number })[] = [];
  for (const seg of segments) {
    const g = grams(seg.text);
    if (g.size < 3) continue;
    let best: (typeof lines)[number] | undefined, score = 0, bestN = 0;
    for (const l of lines) {
      let n = 0;
      for (const x of g) if (l.g.has(x)) n++;
      const sc = n / Math.min(g.size, l.g.size);
      // A tie within a section goes to the later line: each line's words also count for the one before it.
      if (sc > score || (sc === score && l.s === best?.s)) (score = sc), (bestN = n), (best = l);
    }
    // ponytail: 35% of grams (at least 2) must match to tolerate Whisper misspellings on fast vocals.
    if (!best || score < 0.35 || bestN < 2) continue;
    const last = out.at(-1), offset = seg.start - (best.s.lines[best.j].time - best.s.lines[0].time);
    if (last && last.section_id === best.s.id && best.j > last.j) (last.j = best.j), (last.until = seg.end), (last.score = Math.max(last.score, score));
    else if (!last || offset >= last.until - 1) out.push({ section_id: best.s.id, offset: Math.max(0, offset), score, j: best.j, until: seg.end });
  }
  return out.map(({ section_id, offset, score }) => ({ section_id, offset, score }));
}

function splitCore(core: string): string[] {
  const vowels: { index: number; end: number }[] = [];
  for (const m of core.matchAll(/[aeiouy]+/gi)) vowels.push({ index: m.index, end: m.index + m[0].length });
  if (vowels[0]?.index === 0 && /^y[aeiou]/i.test(core)) {
    vowels[0].index += 1;
    if (vowels[0].index >= vowels[0].end) vowels.shift();
  }
  if (vowels.length > 1) {
    const last = vowels[vowels.length - 1];
    const syllabicLe = /[bcdfghjklmnpqrstvwxz]le$/i.test(core);
    if (last.index === core.length - 1 && core[last.index].toLowerCase() === "e" && !syllabicLe) vowels.pop();
    else if (last.index === core.length - 2 && (/[^td]ed$/i.test(core) || (/[^aeiou]es$/i.test(core) && !/(?:s|z|x|ch|sh|c|g)es$/i.test(core)))) vowels.pop();
  }
  if (core.length < 5 || vowels.length < 2) return [core];
  const cuts: number[] = [];
  let prev = 0;
  for (let i = 0; i < vowels.length - 1; i++) {
    const a = vowels[i].end, b = vowels[i + 1].index, cons = core.slice(a, b).toLowerCase();
    let cut = -1;
    if (vowels[i + 1].index === core.length - 1 && /[bcdfghjklmnpqrstvwxz]le$/i.test(core) && cons.length >= 2) cut = b - 2;
    else if (cons.length === 1) cut = a;
    else if (cons.length >= 2) {
      if (cons === "ck" || cons === "ng") cut = b;
      else if (/(?:thr|str|spr|scr|chr|sch)$/.test(cons)) cut = b - 3;
      else if (/(?:th|ch|sh|ph|wh|qu|pl|bl|cl|fl|gl|pr|br|cr|dr|fr|gr|tr|st|sp|sk|sm|sn|sw)$/.test(cons)) cut = b - 2;
      else cut = a + Math.floor(cons.length / 2);
    }
    if (cut > prev && cut < core.length) cuts.push(cut), (prev = cut);
  }
  if (!cuts.length) return [core];
  const out: string[] = [];
  let at = 0;
  for (const c of cuts) out.push(core.slice(at, c)), (at = c);
  out.push(core.slice(at));
  return out;
}

/** Splits an English/Latin word (preserving leading/trailing punctuation and trailing space) into natural syllables. */
export function splitSyllables(wordWithSpace: string): string[] {
  const m = /^([^A-Za-z]*)([A-Za-z]+(?:-[A-Za-z]+)*)([^A-Za-z]*)$/.exec(wordWithSpace);
  if (!m) return [wordWithSpace];
  const [, pre, body, suf] = m;
  const segs = body.split("-");
  const clean: string[] = [];
  segs.forEach((seg, idx) => {
    const parts = splitCore(seg);
    if (idx < segs.length - 1) parts[parts.length - 1] += "-";
    clean.push(...parts);
  });
  if (clean.length) {
    clean[0] = pre + clean[0];
    clean[clean.length - 1] += suf;
  }
  return clean.length ? clean : [wordWithSpace];
}

// On the web the same aligner runs in a worker (align.ts), kept for the next song so the model loads once.
type Aligned = [number, ([number, number][] | null)[], boolean];
type Early = [number, [number, number][] | null][]; // the words of the lines heard so far, by their place in the list
// alignGen starts at the clock: Rust keeps the highest it has seen, so after a page reload a count from 1 read as cancelled.
let worker: Worker | undefined, asked = 0, alignGen = Date.now();
const answers = new Map<number, (r: { ok?: unknown; error?: string; early?: Early }) => void>();
const cancelPendingAlign = () => {
  const gen = ++alignGen;
  if ("__TAURI_INTERNALS__" in window) void invoke("cancel_align", { generation: gen }).catch(() => {});
  else worker?.postMessage({ cancel: gen });
};
const alignHere = (pcm: Float32Array, lines: unknown, alt?: unknown, slideOnly?: boolean, gen?: number, sampleOnly?: boolean, maxSlide?: number, early?: (got: Early) => void) =>
  // at, since: where the song is playing, and since when if it's going, so the part being sung is heard first.
  inWorker<Aligned>(pcm, { lines, alt, slideOnly, gen, sampleOnly, maxSlide, at: playhead(), since: stopped() ? undefined : Date.now() }, early);
// What's being done to the lyrics of a song (its heard id), for the corner of the lyrics view: the step, and how far a long
// part of it is (hearing the whole song, downloading the word finder), as align.rs and align.ts report it.
export type LyricStep = "song" | "sections" | "whisper" | "words" | "sync";
export const useLyricWork = create<{ song?: string; step?: LyricStep; part?: ["listen" | "model", number] }>(() => ({}));
const working = (t: Track, step: LyricStep) => useLyricWork.setState({ song: heard(t), step, part: undefined });
const worked = (t: Track) => useLyricWork.getState().song === heard(t) && useLyricWork.setState({ song: undefined, step: undefined, part: undefined });
const progress = (part: ["listen" | "model", number]) => useLyricWork.getState().song && useLyricWork.setState({ part });
if ("__TAURI_INTERNALS__" in window) import("@tauri-apps/api/event").then(({ listen }) => listen<["listen" | "model", number]>("lyric-work", (e) => progress(e.payload)));
const inWorker = <T>(pcm: Float32Array, msg: object, early?: (got: Early) => void) => new Promise<T>((ok, no) => {
  if (!worker) {
    const w = (worker = new Worker(new URL("./align.ts", import.meta.url), { type: "module" }));
    const fail = (msg: string) => {
      for (const cb of answers.values()) cb({ error: msg });
      answers.clear();
      if (worker === w) worker = undefined;
    };
    w.onmessage = ({ data }) => (data.part ? progress(data.part) : (answers.get(data.id)?.(data), data.early || answers.delete(data.id)));
    w.onerror = () => fail("Alignment worker failed");
    w.onmessageerror = () => fail("Alignment worker message failed");
  }
  answers.set(++asked, (r) => (r.early ? early?.(r.early) : r.ok ? ok(r.ok as T) : no(new Error(r.error))));
  const copy = pcm.slice();
  worker.postMessage({ ...msg, id: asked, pcm: copy }, [copy.buffer]);
});
function packAlign(pcm: Float32Array, lines: unknown, alt?: unknown, slideOnly?: boolean, gen?: number, sampleOnly?: boolean, maxSlide?: number) {
  return pack(pcm, { lines, ...(alt !== undefined && { alt }), ...(slideOnly && { slide_only: true }), ...(sampleOnly && { sample_only: true }), ...(maxSlide !== undefined && { max_slide: maxSlide }), ...(gen !== undefined && { gen }) });
}
// The raw body Rust reads: [u32 length][JSON][the song as 16-bit samples].
function pack(pcm: Float32Array, json: object) {
  const payload = { ...json, format: "i16" };
  const meta = new TextEncoder().encode(JSON.stringify(payload));
  const i16 = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]));
    i16[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
  }
  const pcmBytes = new Uint8Array(i16.buffer, i16.byteOffset, i16.byteLength);
  const out = new Uint8Array(4 + meta.byteLength + pcmBytes.byteLength);
  new DataView(out.buffer).setUint32(0, meta.byteLength, true);
  out.set(meta, 4);
  out.set(pcmBytes, 4 + meta.byteLength);
  return out;
}
async function runAlign(pcm: Float32Array, lines: unknown, alt: unknown, slideOnly: boolean, gen: number, sampleOnly: boolean, maxSlide?: number, early?: (got: Early) => void): Promise<Aligned> {
  if (gen !== alignGen) throw new CancelledError();
  try {
    return "__TAURI_INTERNALS__" in window
      ? await invoke<Aligned>("align_words", packAlign(pcm, lines, alt, slideOnly, gen, sampleOnly, maxSlide))
      : await alignHere(pcm, lines, alt, slideOnly, gen, sampleOnly, maxSlide, early);
  } catch (e) {
    if (gen !== alignGen || /cancelled/i.test(String(e))) throw new CancelledError();
    throw e;
  }
}
// Another of align.rs's (or whisper.rs's) commands on the song, cancelled like the word finder; on the web,
// align.ts's port of resequence_remix.
async function native<T>(cmd: string, pcm: Float32Array, json: object, gen: number): Promise<T> {
  if (gen !== alignGen) throw new CancelledError();
  try {
    return await ("__TAURI_INTERNALS__" in window ? invoke<T>(cmd, pack(pcm, { ...json, gen })) : inWorker<T>(pcm, { reseq: json, gen }));
  } catch (e) {
    if (gen !== alignGen || /cancelled/i.test(String(e))) throw new CancelledError();
    throw e;
  }
}
// The song at 16 kHz mono, filtered to the vocal band (120 Hz – 4.5 kHz) so bass/cymbals don't confuse alignment.
// Kept briefly in RAM (last 2 tracks) so judge() reuses hearable() without re-decoding the song.
const pcmCache = new Map<string, Promise<Float32Array>>();
function hearable(t: Track): Promise<Float32Array> {
  const k = heard(t);
  const hit = pcmCache.get(k);
  if (hit) return hit;
  const run = (async () => {
    const raw = await songBytes(t);
    let buf: AudioBuffer;
    try {
      buf = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(raw.slice(0));
    } catch (e) {
      if (!("__TAURI_INTERNALS__" in window)) throw e;
      const pcmBytes = await invoke<ArrayBuffer>("audio_decode_mono16k", raw);
      const pcm = new Float32Array(pcmBytes);
      if (!pcm.length) throw e;
      const tmp = new OfflineAudioContext(1, pcm.length, 16000);
      buf = tmp.createBuffer(1, pcm.length, 16000);
      buf.copyToChannel(pcm, 0);
    }
    const length = Math.max(1, Math.ceil(buf.duration * 16000));
    try {
      const ctx = new OfflineAudioContext(1, length, 16000);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 120;
      hp.Q.value = 0.7;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 4500;
      lp.Q.value = 0.7;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(ctx.destination);
      src.start(0);
      const filtered = await ctx.startRendering();
      return filtered.getChannelData(0);
    } catch {
      const pcm = new Float32Array(buf.length);
      for (let c = 0; c < buf.numberOfChannels; c++) buf.getChannelData(c).forEach((v, i) => (pcm[i] += v / buf.numberOfChannels));
      return pcm;
    }
  })().catch((e) => {
    if (pcmCache.get(k) === run) pcmCache.delete(k);
    throw e;
  });
  pcmCache.set(k, run);
  if (pcmCache.size > 2) pcmCache.delete(pcmCache.keys().next().value!);
  return run;
}
const isCatalogueTrack = (t: Track) =>
  !t.file &&
  (!!t.albumId ||
    !!t.isrc ||
    /^(?:sp|dz):/.test(t.id) ||
    /lh3\.googleusercontent\.com|cdn-images\.dzcdn\.net|i\.scdn\.co|mzstatic\.com/.test(t.thumb ?? ""));
const GENERIC_VERSION = /^(?:remix|rmx|edit|mix|version|tiktokremix|tiktokedit|slowed|spedup|speedup|nightcore|reverb|bootleg|flip|mashup)$/;
const hasSpecificVersion = (s: string) => {
  const v = versionKey(s);
  return !!v && !GENERIC_VERSION.test(v);
};
export const isOfficialTrack = (t: Track) =>
  !editBaseQuery(t) && !useLyricMatch.getState().songs[heard(t)] && isCatalogueTrack(t);
export const shouldResequenceRemix = (t: Track, l: Lyrics, manualMatch = false) => {
  if (manualMatch || l.borrowed !== undefined || t.file) return true;
  if (isCatalogueTrack(t) || hasSpecificVersion(t.title)) return false;
  return true;
};

const nextTime = (lines: Line[], i: number) => lines[i].end ?? lines.slice(i + 1).find((x) => x.time > lines[i].time)?.time ?? Infinity;
async function align(t: Track, l: Lyrics, key: string, fetched: boolean): Promise<(Word[] | null)[]> {
  const myGen = alignGen;
  const manualMatch = !!useLyricMatch.getState().songs[heard(t)];
  const official = isOfficialTrack(t);
  const explicitEdit = !!(editBaseQuery(t) || manualMatch);
  const maxSlide = official ? 2.5 : !shouldResequenceRemix(t, l, manualMatch) ? 5 : 8;
  // Remixes using borrowed original lyrics, fan uploads, manual matches, and local files run section resequencing;
  // official catalogue tracks (including official remixes whose fetched lyrics natively match that remix) are kept intact.
  if (fetched && shouldResequenceRemix(t, l, manualMatch) && l.remix !== REMIX_VER) {
    const res = await remixed(t, l, myGen, false, !explicitEdit).then(
      (lines) => ({ lines }),
      (e) => {
        if (e instanceof CancelledError) throw e;
        console.warn("[remix]", e);
        return undefined;
      },
    );
    if (res) {
      const use = { ...l, ...(res.lines && { lines: res.lines, alt: undefined, slid: undefined }), remix: REMIX_VER };
      idbPut(`lyrics:v10:${heard(t)}`, { at: Date.now(), lyrics: use }).catch(() => {});
      put(`lyrics:${heard(t)}`, { value: use });
      if (res.lines) return [];
      l = use;
    }
  }
  const kept = await idbGet<{ by: number; words: (Word[] | null)[] }>(key).catch(() => undefined);
  if (kept) return slide(t, l, kept, fetched);
  const job = (lines: Line[]) => {
    const want = lines.flatMap((line, i) => (line.text && !line.words && SPELLED.test(line.text) ? [i] : []));
    const parts = want.map((i) => (lines[i].text.match(WORDS) ?? []).flatMap(splitSyllables));
    // A line before a long instrumental is looked for in its first 12 s, not across the break; keep trailing spaces so aligner separates words without breaking syllables.
    return {
      want,
      parts,
      send: want.map((i, k) => ({
        start: lines[i].time,
        end: Math.min(nextTime(lines, i), lines[i].time + 12),
        words: parts[k].map((p) => letters(p) + (/\s$/.test(p) ? " " : "")),
      })),
    };
  };
  const shownJob = job(l.lines), other = fetched && l.alt ? job(l.alt) : undefined;
  let use = l, { want, parts } = shownJob, out = l.lines.map((): Word[] | null => null), by = 0;
  if (want.length) {
    await new Promise((r) => setTimeout(r, 300));
    if (myGen !== alignGen) throw new CancelledError();
    working(t, "song");
    const pcm = await hearable(t);
    working(t, "words");
    const line = (k: number, got: [number, number][] | null | undefined) => got?.map(([time, end], j) => ({ time, end, text: parts[k][j] })) ?? null;
    // On the web, lines show their words as they're found, the ones being sung first; only the full answer is kept.
    const soon = [...out];
    const early = (got: Early) => myGen === alignGen && (got.forEach(([k, x]) => (soon[want[k]] = line(k, x))), put(key, { value: [...soon], early: true }));
    const [slid, got, alt] = await runAlign(pcm, shownJob.send, other?.want.length ? other.send : undefined, false, myGen, false, maxSlide, early);
    // The song fit the other copy clearly better: it's what this song shows from now on, its words kept under it.
    if (alt) {
      ({ want, parts } = other!);
      use = { ...l, lines: l.alt!, alt: undefined };
      out = use.lines.map(() => null);
      key = `words:v14:${heard(t)}:${hash(use.lines)}`;
      idbPut(`lyrics:v10:${heard(t)}`, { at: Date.now(), lyrics: use }).catch(() => {});
      put(`lyrics:${heard(t)}`, { value: use });
    }
    want.forEach((i, k) => (out[i] = line(k, got[k])));
    by = Math.abs(slid) <= maxSlide ? slid : 0;
  } else if (fetched && l.slid === undefined && !official) {
    // Unofficial video uploads, local files, and remixes can still carry a global offset on pre-timed word lyrics;
    // official YouTube Music Art Tracks match the studio master and keep their word timestamps unshifted.
    const timedIdx = l.lines.flatMap((line, i) => (line.text && line.words?.length && SPELLED.test(line.text) ? [i] : []));
    if (timedIdx.length >= 4) {
      await new Promise((r) => setTimeout(r, 300));
      if (myGen !== alignGen) throw new CancelledError();
      const send = timedIdx.map((i) => ({
        start: l.lines[i].time,
        end: Math.min(nextTime(l.lines, i), l.lines[i].time + 12),
        words: (l.lines[i].text.match(WORDS) ?? []).map(letters),
      }));
      working(t, "song");
      const pcm = await hearable(t);
      working(t, "sync");
      const wantFullLp = l.source === SOURCES.apple && !pinned(t) && !sped(t);
      const [slid] = await runAlign(pcm, send, undefined, true, myGen, !wantFullLp, maxSlide);
      by = Math.abs(slid) <= maxSlide ? slid : 0;
    }
  }
  idbPut(key, { by, words: out }).catch(() => {});
  const words = await slide(t, use, { by, words: out }, fetched);
  return use === l ? words : []; // the other copy's words reach it under its own key
}
// The lines as align.rs takes them: each with where it may be sung and its words in letters (none for other scripts).
const spoken = (lines: Line[], end: number) => lines.map((x, i) => ({ start: x.time, end: Math.min(lines[i + 1]?.time ?? end, x.time + 12), words: SPELLED.test(x.text) ? (x.text.match(WORDS) ?? []).map(letters).filter(Boolean) : [] }));
type Resequenced = { placed: Placed[]; reordered: boolean; strong: boolean; rigid: number; score: number; moved: boolean };
// A remix's lyrics as it sings them, or undefined to keep them as written: someone's shared timing for this upload
// first, else the sections found by ear (resequence_remix), else, when that's unsure, by what Whisper hears.
// force: the editor's Auto-Sync, which always places the sections it's given (and shares only if you say so).
// guess: a song not known to be a remix, changed only when its sections are clearly sung elsewhere (no Whisper).
async function remixed(t: Track, l: Lyrics, gen: number, force = false, guess = false): Promise<Line[] | undefined> {
  const video = remixId(t);
  const shared = video && !force && !guess ? await sharedRemix(video) : undefined;
  if (shared?.length) return shared;
  // Every section as written (a hook three times), so the matcher can keep the lyrics' order; each once to place.
  const all = splitLyricSections(l.lines, true), sections = all.filter((s, i) => all.findIndex((x) => x.id === s.id) === i);
  if (sections.length < 2) return undefined;
  await new Promise((r) => setTimeout(r, 300));
  if (gen !== alignGen) throw new CancelledError();
  working(t, "song");
  const pcm = await hearable(t);
  if (gen !== alignGen) throw new CancelledError();
  working(t, "sections");
  const r = await native<Resequenced>("resequence_remix", pcm, { lines: spoken(l.lines.filter((x) => x.text.trim()), Infinity), sections: sections.map((s) => ({ id: s.id, lines: spoken(s.lines, s.end) })), order: all.map((s) => [s.id, s.lines[0].time]), force }, gen);
  if (r.reordered && (!guess || r.moved)) {
    const lines = placeSections(sections, r.placed);
    // ponytail: "sure" = 2 per letter better than as written; shared for everyone signed in to start from.
    if (video && !force && r.score - r.rigid > 2) void shareRemix(video, lines, t.title);
    return lines;
  }
  if (r.strong || guess || !("__TAURI_INTERNALS__" in window)) return undefined;
  if (l.borrowed === undefined && r.rigid > -5.5) return undefined;
  working(t, "whisper");
  const placed = matchTranscriptToSections(await native<Segment[]>("transcribe_segments", pcm, {}, gen), sections);
  return hasEnoughSectionCoverage(sections, placed) ? placeSections(sections, placed) : undefined;
}
export function hasEnoughSectionCoverage(sections: Section[], placed: Placed[]): boolean {
  if (placed.length < 2 || !sections.length) return false;
  const by = new Map(sections.map((s) => [s.id, s]));
  const totalLines = sections.reduce((n, s) => n + s.lines.length, 0);
  if (!totalLines) return false;
  const uniqueIds = new Set(placed.map((p) => p.section_id).filter((id) => by.has(id)));
  const uniqueLines = [...uniqueIds].reduce((n, id) => n + (by.get(id)?.lines.length ?? 0), 0);
  const placedLines = placed.reduce((n, p) => n + (by.get(p.section_id)?.lines.length ?? 0), 0);
  if (placedLines * 2 < totalLines) return false;
  return sections.length < 3 || (uniqueIds.size >= 2 && uniqueLines * 5 >= totalLines * 2);
}
export const autoSync = (t: Track, lines: Line[]) => remixed(t, { lines, synced: true, source: "you" }, alignGen, true).finally(() => worked(t));
// The YouTube upload a song plays, which shared remix timings are kept by (none for files and songs not found yet).
export const remixId = (t: Track) => { const id = heard(t); return /^[\w-]{11}$/.test(id) ? id : undefined; };
// Remix timings people shared (remix_lyrics), by YouTube upload; read and shared signed in, nothing if the table isn't there.
const sharedRemix = (video: string) =>
  import("./account").then(({ table, useAccount }) => (useAccount.getState().user ? table<{ lrc: string }[]>(`remix_lyrics?select=lrc&video_id=eq.${video}`) : [])).then(([row]) => (row ? tidy(parseLrc(row.lrc)) : undefined), () => undefined);
export const shareRemix = (video: string, lines: Line[], title: string) =>
  import("./account").then(({ table, useAccount }) => useAccount.getState().user && table("remix_lyrics", { method: "POST", headers: { prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ video_id: video, lrc: lines.map((x) => `[${lrcTime(x.time)}] ${x.text}`).join("\n"), source_title: title.slice(0, 300) }) })).catch(() => {});
// Fetched lyrics the song is `by` later than: kept moved (with their words, under the moved lyrics' key),
// which shows them everywhere and brings the lyrics view back here for the words.
async function slide(t: Track, l: Lyrics, { by, words }: { by: number; words: (Word[] | null)[] }, fetched: boolean) {
  if (!by || !fetched) return words;
  const moved = { ...timed(l, by), slid: (l.slid ?? 0) + by, alt: undefined };
  if (words.some(Boolean)) {
    await idbPut(`words:v14:${heard(t)}:${hash(moved.lines)}`, {
      by: 0,
      words: words.map((w) => w?.map((x) => ({ ...x, time: x.time + by, end: x.end === undefined ? undefined : x.end + by })) ?? null),
    }).catch(() => {});
  }
  idbPut(`lyrics:v10:${heard(t)}`, { at: Date.now(), lyrics: moved }).catch(() => {});
  put(`lyrics:${heard(t)}`, { value: moved });
  return words;
}
// Apple Music and LRCLIB both timing the words (Automatic picks Apple's first): the word finder listens to the
// song, and whichever copy's word times sit closer to where it hears those words is the song's lyrics from then
// on. Judged once a song (the verdict kept under key), only on the lyrics view with Words on.
async function judge(t: Track, a: Lyrics, key: string) {
  const myGen = alignGen;
  const kept = await idbGet<boolean>(key).catch(() => undefined);
  if (kept === false) return false;
  const b = await peek(t, "lrclib");
  if (!b?.synced || !b.lines.some((x) => x.words?.length)) return false;
  let won: boolean | undefined = kept;
  if (won === undefined) {
    await new Promise((r) => setTimeout(r, 300));
    if (myGen !== alignGen) throw new CancelledError();
    working(t, "song");
    const pcm = await hearable(t);
    working(t, "sync");
    const [ae, an] = await drift(pcm, a.lines, myGen), [be, bn] = await drift(pcm, b.lines, myGen);
    // ponytail: a 50 ms margin and 20 words each; tune if close calls flip the wrong way.
    won = an >= 20 && bn >= 20 && be / bn < ae / an - 0.05;
    idbPut(key, won).catch(() => {});
  }
  if (won) idbPut(`lyrics:v10:${heard(t)}`, { at: Date.now(), lyrics: b }).catch(() => {}), put(`lyrics:${heard(t)}`, { value: b });
  return won;
}
// How far (s, summed) a copy's word times sit from where the model hears those words in its own lines, and how many
// words. Both copies get slid onto the song as a whole afterwards, so only how well the words line up counts.
async function drift(pcm: Float32Array, lines: Line[], gen: number): Promise<[number, number]> {
  const ls = lines.flatMap((x, i) => (x.words?.length && SPELLED.test(x.text) ? [{ x, end: Math.min(nextTime(lines, i), x.time + 12) }] : []));
  const send = ls.map(({ x, end }) => ({ start: x.time, end, words: x.words!.map((w) => letters(w.text) + (/\s$/.test(w.text) ? " " : "")) }));
  const [, got] = await runAlign(pcm, send, undefined, false, gen, false);
  let sum = 0, n = 0;
  ls.forEach(({ x }, k) => got[k]?.forEach(([time], j) => x.words![j] && ((sum += Math.abs(x.words![j].time - time)), n++)));
  return [sum, n];
}
export function syncLineTimes(lines: Line[]): Line[] {
  let changed = false;
  let prevTime = -Infinity;
  let prevLast = -Infinity;
  const next = lines.map((line) => {
    let time = line.time;
    if (line.words?.length && line.words[0].time < time) {
      time = Math.max(prevTime, Math.min(time, Math.max(0, line.words[0].time, prevTime + 0.05)));
      if (time !== line.time) changed = true;
    } else if (line.words?.length && prevLast >= time && line.words[0].time > time) {
      // The line before is still singing its last word: wait briefly for this line's first (capped so late words can never snowball lines behind).
      time = Math.min(line.words[0].time, time + 0.75);
      if (time !== line.time) changed = true;
    }
    if (time < prevTime) {
      time = prevTime;
      changed = true;
    }
    prevTime = time;
    prevLast = line.words?.length ? line.words[line.words.length - 1].time : -Infinity;
    return time === line.time ? line : { ...line, time };
  });
  return changed ? next : lines;
}
const worded = new WeakMap<Lyrics, { words?: (Word[] | null)[]; l: Lyrics }>();
const normalizedWords = new WeakMap<Lyrics, Lyrics>();
function withWords<L extends Lyrics | null | undefined>(l: L, words?: (Word[] | null)[]): L {
  if (!l || !l.synced) return l;
  if (!words?.some(Boolean)) {
    if (!l.lines.some((x) => x.words?.length)) return l;
    let hit = normalizedWords.get(l);
    if (!hit) {
      const lines = syncLineTimes(l.lines);
      hit = lines === l.lines ? l : { ...l, lines };
      normalizedWords.set(l, hit);
    }
    return hit as L;
  }
  let hit = worded.get(l);
  if (hit?.words !== words) {
    const merged = l.lines.map((x, i) => (words[i] ? { ...x, words: words[i]! } : x));
    worded.set(l, (hit = { words, l: { ...l, lines: syncLineTimes(merged) } }));
  }
  return hit.l as L;
}

// A song's lyrics: your own if you wrote some, otherwise what the sources have. words: time the words of
// lines that only time themselves from the song (the lyrics views), unless Settings → Lyrics says not to.
export function useLyrics(t?: Track, words = false) {
  const mine = useMine((s) => (t ? s.songs[songKey(t)] : undefined));
  const by = useTiming((s) => (t ? s.songs[songKey(t)] : undefined));
  const matchId = useMatchedSong(t)?.id;
  const fetched = useResult(t && !mine ? `lyrics:${heard(t)}` : undefined, () => timeLyrics(stored(t!)));
  // None found under the name it had then (renamed to its original title since, or another song playing
  // the same recording): ask again under this one.
  const name = t && askedKey(t);
  useEffect(() => void (t && !mine && fetched.value === null && missed.get(heard(t)) !== name && lookAgain(t)), [fetched.value, name, matchId]);
  // A source busy for longer than find waits (LRCLIB often is): asked again by itself every 10 s while it's on screen.
  useEffect(() => {
    if (!fetched.failed) return;
    const id = setTimeout(() => navigator.onLine && fetched.retry(), 10000);
    return () => clearTimeout(id);
  }, [fetched.failed]);
  const base = mine ? fromMine(mine) : fetched.value;
  // Aligned before the timing nudge, so nudging shifts the found words instead of looking again in the wrong place.
  const want = useSettings((s) => s.lyricsWords) && words && !!t && !!base?.synced && base.borrowed !== BORROWED;
  const key = want ? `words:v14:${heard(t!)}:${hash(base!.lines)}` : undefined;
  const aligned = useResult(key, () => align(t!, base!, key!, !mine).finally(() => worked(t!)));
  const rival = want && !mine && base!.borrowed === undefined && base!.source === SOURCES.apple && !pinned(t!) && !sped(t!) ? `judge:v2:${heard(t!)}` : undefined;
  useResult(rival, () => judge(t!, base!, rival!).finally(() => worked(t!)));
  const value = timed(withWords(base, aligned.value), by);
  // timing: the words are still being found (the song has to download first), so nothing guesses at them meanwhile.
  return mine ? { value, loading: false, timing: aligned.loading, retry: () => {} } : { ...fetched, value, timing: aligned.loading };
}
// Without a hook: what's known now, for the mini player and the editor.
// raw: without the song's timing nudge (the editor, so saving doesn't bake it in twice).
export const lyricsNow = (t: Track, raw = false) => {
  const mine = useMine.getState().songs[songKey(t)];
  let l = mine ? fromMine(mine) : (results.get(`lyrics:${heard(t)}`)?.value as Lyrics | null | undefined);
  if (!raw && l?.synced && l.borrowed !== BORROWED && useSettings.getState().lyricsWords) {
    const aligned = results.get(`words:v14:${heard(t)}:${hash(l.lines)}`)?.value as (Word[] | null)[] | undefined;
    l = withWords(l, aligned);
  }
  return raw ? l : timed(l, useTiming.getState().songs[songKey(t)]);
};

// This song's lyrics load before you press play (the one left up at launch too), and the next song's while
// this one plays, so they're there the moment it starts.
useStore.subscribe((s, was) => {
  if (s.queue[s.index]?.id !== was.queue[was.index]?.id) cancelPendingAlign();
  if (s.index !== was.index || s.queue !== was.queue) for (const t of [s.queue[s.index], s.queue[s.index + 1]]) if (t) {
    // Performance budget: how long this song's lyrics took, 0 when they were already there (fetched while the last one played).
    const now = t === s.queue[s.index] && t.id !== was.queue[was.index]?.id, key = `lyrics:${heard(t)}`;
    if (now && results.get(key)?.value !== undefined) usePerf.setState({ lyricsMs: 0 });
    fetchOnce(key, () => (now ? timeLyrics(stored(t)) : stored(t)));
  }
});

// The mini player, menu bar player and notch show it too (store.ts sends it along).
setLyricLine(lyricPart, lyricNear);

// The line being sung and a few around it, for the notch's stack (store.ts Near).
function lyricNear() {
  const { queue, index } = useStore.getState();
  const l = queue[index] ? lyricsNow(queue[index]) : undefined;
  if (!l?.synced || !l.lines.length) return undefined;
  const at = lineAt(l.lines, playhead()), on = useSettings.getState().notch.words; // Settings → Notch, apart from the lyrics sheet's
  const ks = [at - 1, at, at + 1, at + 2, at + 3].filter((k) => k < l.lines.length);
  // Each line's words as the lyrics sheet lights them: their own timings, else (Word by Word on) spread by length. Each
  // ends where wordProgressInto has it end, so the notch only has to count.
  const words = ks.map((k) => {
    const line = l.lines[k], ws = !line?.text ? undefined : line.words && (on || !canAlign) ? line.words : on ? estimateWords(l.lines, k, line.text) : undefined;
    return ws?.map((w, j): [number, number, string] => [w.time, w.end ?? ws[j + 1]?.time ?? line.end ?? Math.min(l.lines[k + 1]?.time ?? Infinity, w.time + 1), w.text]);
  });
  const times = ks.map((k): [number, number] | undefined => {
    const line = l.lines[k];
    return line ? [line.time, line.end ?? l.lines[k + 1]?.time ?? line.time + 4] : undefined;
  });
  return { at, lines: ks.map((k) => (k < 0 ? "" : l.lines[k].text)), words, times };
}

// The line being sung ("" between lines, undefined without synced lyrics, or with Settings' peek off). Where there's
// room for only max letters (the menu bar, the mini player), a longer line shows in parts cut between words, each while
// it's sung: by the words' own times where the source has them, else spread over the line by length.
export function lyricPart(max = Infinity) {
  const { queue, index } = useStore.getState(), now = playhead();
  const l = queue[index] && useSettings.getState().lyricsPeek ? lyricsNow(queue[index]) : undefined;
  if (!l?.synced) return undefined;
  const i = lineAt(l.lines, now), line = l.lines[i], text = line?.text ?? "";
  if (text.length <= max) return text;
  const size = text.length / Math.ceil(text.length / max), parts = [""];
  for (const w of text.split(/\s+/)) {
    const p = parts.at(-1)!;
    if (p && (p.length + 1 + w.length > max || p.length >= size)) parts.push(w);
    else parts[parts.length - 1] = p ? `${p} ${w}` : w;
  }
  const end = line.end ?? l.lines[i + 1]?.time ?? line.time + 4;
  const sung = line.words?.length ? line.words.filter((w) => w.time <= now).reduce((n, w) => n + w.text.length, 0) : ((now - line.time) / Math.max(end - line.time, 0.1)) * text.length;
  let at = 0;
  return parts.find((p) => (at += p.length + 1) > sung) ?? parts.at(-1)!;
}

const lineAt = (lines: Line[], now: number) => {
  let i = -1;
  while (lines[i + 1] && lines[i + 1].time <= now) i++;
  return i;
};
export const lineNow = (l?: Lyrics | null) => (l?.synced ? lineAt(l.lines, playhead()) : -1);

// The line being sung (-1 before the first), read live from the player. It re-renders only when the line
// changes, not on every timeupdate; those come about four times a second, so a timer lands each change
// on the beat. lead looks that many seconds ahead (the scroll starts early, to land on time).
export function useLine(lyrics?: Lyrics | null, lead = 0) {
  const lines = lyrics?.synced ? lyrics.lines : undefined;
  const [seen, setSeen] = useState<{ lines?: Line[]; at: number }>({ at: -1 });
  useEffect(() => {
    if (!lines) return;
    let timer = 0, frame = 0;
    const update = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      const now = playhead() + lead;
      const at = lineAt(lines, now);
      setSeen((s) => (s.lines === lines && s.at === at ? s : { lines, at }));
      const next = lines[at + 1];
      if (next && !stopped()) {
        const rem = (next.time - now) / (useSettings.getState().speed || 1);
        if (rem <= 0.4) frame = requestAnimationFrame(update);
        else timer = setTimeout(update, Math.max(10, (rem - 0.3) * 1000));
      }
    };
    update();
    const off = subscribeAudio(update);
    return () => (off(), clearTimeout(timer), cancelAnimationFrame(frame));
  }, [lines, lead]);
  return !lines ? -1 : seen.lines === lines ? seen.at : lineAt(lines, playhead() + lead);
}

// How far through each of line i's words the song is, 0 to 1. A last word with no end of its own
// is held for a second at most, so a gap after it doesn't stretch it out.
export function wordProgressInto(words: Word[], lines: Line[], i: number, now: number, out: Float32Array): Float32Array {
  const line = lines[i], nextLineTime = lines[i + 1]?.time ?? Infinity;
  for (let j = 0; j < words.length; j++) {
    const w = words[j];
    const end = w.end ?? words[j + 1]?.time ?? line.end ?? Math.min(nextLineTime, w.time + 1);
    const p = (now - w.time) / Math.max(0.05, end - w.time);
    out[j] = p <= 0 ? 0 : p >= 1 ? 1 : p;
  }
  return out;
}
export function wordProgress(words: Word[], lines: Line[], i: number, now: number) {
  return [...wordProgressInto(words, lines, i, now, new Float32Array(words.length))];
}

// Syllables into words: a word ends where a syllable ends in a space. Its motion, as am-lyrics picks it
// for word-timed lyrics: Chinese and Japanese characters rise in one by one; a word held a second or
// more (seven letters at most) swells and glows; right-to-left scripts and the rest just lift.
export type Group = { first: number; count: number; start: number; end: number; space: string; motion: "emphasis" | "rise" | "none" };
const RTL = /[\u0590-\u08ff]/;
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff]/;
export const isRtl = (s: string) => RTL.test(s);
export function groups(words: Word[], real: boolean): Group[] {
  const out: Group[] = [];
  let first = 0;
  words.forEach((w, i) => {
    if (!/\s$/.test(w.text) && i < words.length - 1) return;
    const syl = words.slice(first, i + 1);
    const text = syl.map((x) => x.text).join("").trim();
    const end = Math.max(...syl.map((x, j) => x.end ?? syl[j + 1]?.time ?? words[i + 1]?.time ?? x.time + 1));
    const n = [...text].length;
    const motion = !real || !n || RTL.test(text) ? "none" : HAN.test(text) ? (n > 1 ? "rise" : "none") : end - syl[0].time >= 1 && n <= 7 ? "emphasis" : "none";
    out.push({ first, count: syl.length, start: syl[0].time, end, space: /\s*$/.exec(w.text)![0], motion });
    first = i + 1;
  });
  return out;
}

// Springs, as am-lyrics moves things. springProgress: 0 to 1, critically damped, settling in about
// response seconds. sampleSpring: where a spring that started at position with velocity is after time.
export const springProgress = (t: number, response: number) => {
  if (t <= 0) return 0;
  const phase = (2 * Math.PI * t) / Math.max(0.001, response);
  return 1 - (1 + phase) * Math.exp(-phase);
};
export function sampleSpring(position: number, velocity: number, t: number, frequency: number, damping = 0.9 * frequency) {
  const omega = Math.sqrt(frequency * frequency - damping * damping);
  const decay = Math.exp(-damping * t), cos = Math.cos(omega * t), sin = Math.sin(omega * t);
  return {
    position: decay * (position * cos + ((velocity + damping * position) / omega) * sin),
    velocity: decay * (velocity * cos - ((damping * velocity + frequency * frequency * position) / omega) * sin),
  };
}

// Chinese and Japanese go without spaces, so there each character is a word.
const CJK = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}";
const WORDS = new RegExp(`[${CJK}]\\s*|[^\\s${CJK}]+\\s*`, "gu");
// A word's length in letters; a Chinese, Japanese or Korean character is a syllable, so it counts three.
const WIDE = new RegExp(`[${CJK}\\p{Script=Hangul}]`, "u");
const size = (word: string) => [...word].reduce((n, c) => n + (WIDE.test(c) ? 3 : /[\p{L}\p{N}]/u.test(c) ? 1 : 0), 0) || 1;

// Word timings for a line that only has its own: its time shared out by the words' lengths. At most
// about 0.13 s a letter, so a line before a long instrumental doesn't crawl across it. A guess (a held
// note or a pause mid-line throws it), so real timings win.
export function estimateWords(lines: Line[], i: number, text: string): Word[] {
  const line = lines[i];
  const parts = text.match(WORDS) ?? [];
  const beats = parts.map(size);
  const total = beats.reduce((a, b) => a + b, 0);
  const room = (line.end ?? lines[i + 1]?.time ?? line.time + 10) - line.time;
  const span = Math.min(room * 0.9, total * 0.13 + 0.5);
  let at = line.time;
  return parts.map((text, j) => {
    const time = at;
    at += (span * beats[j]) / total;
    return { time, end: at, text };
  });
}

// Google Translate's free endpoints, the ones its Chrome extension calls: t translates each line on its
// own and says what language it was in; single with dt=rm romanises. ponytail: unofficial, like InnerTube.
async function google(path: string, body: URLSearchParams) {
  const r = await http(`https://translate.googleapis.com/translate_a/${path}`, { method: "POST", body, signal: timeout() });
  if (!r.ok) throw new Error(`Google Translate: ${r.status}`);
  return r.json();
}
const sameLanguage = (a: string, b: string) => a.split("-")[0].toLowerCase() === b.split("-")[0].toLowerCase();

// Each line's translation; undefined for breaks and for lines already in your language.
async function translate(lines: string[], to: string) {
  const want = lines.flatMap((l, i) => (l ? [i] : []));
  const res: (string | [string, string?])[] = await google(`t?client=dict-chrome-ex&sl=auto&tl=${to}`, new URLSearchParams(want.map((i) => ["q", lines[i]])));
  const out: (string | undefined)[] = lines.map(() => undefined);
  want.forEach((i, k) => {
    const [text, from] = typeof res[k] === "string" ? [res[k]] : res[k] ?? [];
    if (text && !(from && sameLanguage(from, to)) && norm(text) !== norm(lines[i])) out[i] = text;
  });
  return out;
}

// A letter in some script other than Latin: the lines romanisation is for.
const OTHER = /(?!\p{Script=Latin})\p{L}/u;
// One request for the whole song: "¶" between lines comes back intact. Lines already in Latin
// letters stay out of it, or Google reads English as Japanese ("haro maifurendo").
async function romanise(lines: string[]) {
  const want = lines.flatMap((l, i) => (OTHER.test(l) ? [i] : []));
  const res = await google("single?client=dict-chrome-ex&sl=auto&tl=en&dt=rm", new URLSearchParams({ q: want.map((i) => lines[i]).join("\n¶\n") }));
  const all = (res?.[0] as unknown[][] | undefined)?.find((s) => s?.[0] == null && typeof s[3] === "string")?.[3] as string | undefined;
  const parts = all?.split(/\s*¶\s*/);
  if (parts?.length !== want.length) throw new Error("Romanisation came back misaligned");
  const out: (string | undefined)[] = lines.map(() => undefined);
  want.forEach((i, k) => (out[i] = parts[k]));
  return out;
}

// Your language unless Settings picks one. Google wants zh-CN or zh-TW for Chinese, a bare code otherwise.
export function translateTarget(pick = useSettings.getState().translateTo) {
  const l = pick || navigator.language || "en";
  return /^zh/i.test(l) ? (/TW|HK|MO|Hant/i.test(l) ? "zh-TW" : "zh-CN") : l.split("-")[0].toLowerCase();
}

// The script each language is written in, for the ones that aren't Latin.
const SCRIPTS: Record<string, RegExp> = {
  ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
  zh: /\p{Script=Han}/u,
  ko: /\p{Script=Hangul}/u,
  ru: /\p{Script=Cyrillic}/u,
  uk: /\p{Script=Cyrillic}/u,
  el: /\p{Script=Greek}/u,
  ar: /\p{Script=Arabic}/u,
  fa: /\p{Script=Arabic}/u,
  he: /\p{Script=Hebrew}/u,
  hi: /\p{Script=Devanagari}/u,
  th: /\p{Script=Thai}/u,
};
const ENGLISH = new Set("the you your and that with what this don't i'm it's just know like love when we be for of is are it my to i in on all can".split(" "));

// Which switches a song gets. Romanise: some lines are in a non-Latin script. Translate: the lyrics
// don't look like your language. For lyrics in Latin letters only English can be told apart (by its
// commonest words), so speakers of other Latin-script languages get Translate on all of them.
function inspect(lines: Line[], to: string) {
  const text = lines.map((l) => l.text).join("\n");
  const lang = to.split("-")[0];
  const romanise = lines.some((l) => OTHER.test(l.text));
  const letters = [...text.matchAll(/\p{L}/gu)].map((m) => m[0]);
  const own = SCRIPTS[lang];
  let translate: boolean;
  if (own) translate = letters.filter((c) => own.test(c)).length < letters.length / 2;
  else if (lang !== "en") translate = true;
  else {
    const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
    translate = romanise || words.filter((w) => ENGLISH.has(w)).length < words.length * 0.15;
  }
  return { translate: translate && letters.length > 0, romanise };
}

// Translation and romanisation for a song's lyrics, fetched when their switch is on (Settings keeps
// the switches, so they stay on for the next song that has them).
export function useExtras(t: Track | undefined, lyrics: Lyrics | null | undefined) {
  const on = { translate: useSettings((s) => s.lyricsTranslate), romanise: useSettings((s) => s.lyricsRomanise) };
  const to = translateTarget(useSettings((s) => s.translateTo));
  const can = useMemo(() => (lyrics?.lines.length ? inspect(lyrics.lines, to) : { translate: false, romanise: false }), [lyrics, to]);
  const texts = () => lyrics!.lines.map((l) => l.text);
  const tr = useResult(t && can.translate && on.translate ? `translate:${t.id}:${to}` : undefined, () => translate(texts(), to));
  // Apple's lyrics sometimes bring their own romanisation: no request needed then.
  const own = useMemo(() => (lyrics?.lines.some((l) => l.roman) ? lyrics.lines.map((l) => l.roman) : undefined), [lyrics]);
  const rm = useResult(t && can.romanise && on.romanise && !own ? `romanise:${t.id}` : undefined, () => romanise(texts()));
  const romanised = on.romanise && can.romanise ? (own ?? rm.value) : undefined;
  return { can, on, to, translation: tr.value, romanised, loading: tr.loading || rm.loading, failed: tr.failed || rm.failed, retry: () => (tr.retry(), rm.retry()) };
}

// Genius: what a song is about, and the explanations of its most-wanted lines only (the artist's own,
// or well voted; five at most), not every line. Its official API needs a token (VITE_GENIUS_TOKEN):
// without one this stays off. The site's own API sits behind a bot check.
const GENIUS = import.meta.env.VITE_GENIUS_TOKEN || "";
export type Note = { fragment: string; text: string; votes: number; artist: boolean; url: string };
type Meaning = { about?: string; notes: Note[]; url: string };
async function genius(path: string, q: Record<string, string> = {}) {
  const r = await http(`https://api.genius.com/${path}?${new URLSearchParams({ ...q, text_format: "plain", access_token: GENIUS })}`, { signal: timeout() });
  if (!r.ok) throw new Error(`Genius ${r.status}`);
  return (await r.json()).response;
}
async function meaning(t: Track): Promise<Meaning | null> {
  const name = title(t);
  const { hits } = await genius("search", { q: `${name} ${t.artists[0]?.name ?? ""}` });
  const hit = hits.map((h: any) => h.result).find((r: any) => alike(r.title, name) && sameVersion(r.title, t.title) && t.artists.some((a) => alike(a.name, r.primary_artist?.name ?? "") || alike(a.name, r.artist_names ?? "")));
  if (!hit) return null;
  const [{ song }, { referents }] = await Promise.all([genius(`songs/${hit.id}`), genius("referents", { song_id: String(hit.id), per_page: "50" })]);
  const notes: Note[] = referents.flatMap((r: any) => {
    const a = r.annotations?.[0];
    return a?.state === "accepted" && (a.verified || a.votes_total >= 10) && a.body?.plain?.trim() ? [{ fragment: r.fragment, text: a.body.plain.trim(), votes: a.votes_total, artist: !!a.verified, url: a.share_url ?? a.url ?? hit.url }] : [];
  });
  notes.sort((a, b) => +b.artist - +a.artist || b.votes - a.votes);
  const about = song.description?.plain?.trim();
  return { about: about && about !== "?" ? about : undefined, notes: notes.slice(0, 5), url: hit.url };
}
// The lyric line a bit of text is: the first whose words hold most of its words (60%). A word or two alone matches too much.
const wordsOf = (s: string) => s.split(/\s+/).map(norm).filter(Boolean);
function lineOf(lines: Line[], text: string, from = 0) {
  const want = wordsOf(text);
  if (want.length < 2) return -1;
  let best = -1, score = 0.6;
  for (let i = from; i < lines.length; i++) {
    const has = new Set(wordsOf(lines[i].text)), s = want.filter((w) => has.has(w)).length / want.length;
    if (s > score) (best = i), (score = s);
  }
  return best;
}
// Each explained line points at its note (a note can cover a few lines); a line already explained keeps the better note.
export function useGenius(t: Track | undefined, lyrics: Lyrics | null | undefined) {
  const r = useResult(GENIUS && t ? `genius:${t.id}` : undefined, () => meaning(t!));
  const value = r.value;
  const notes = useMemo(() => {
    const by: (Note | undefined)[] = [];
    if (!lyrics?.lines.length) return by;
    for (const n of value?.notes ?? []) {
      const parts = n.fragment.split("\n").filter((p) => p.trim());
      const from = lineOf(lyrics.lines, parts[0]);
      if (from < 0) continue;
      const end = parts.length > 1 ? lineOf(lyrics.lines, parts.at(-1)!, from) : from, to = end >= from && end - from <= parts.length + 1 ? end : from;
      if (by.slice(from, to + 1).some(Boolean)) continue;
      for (let i = from; i <= to; i++) by[i] = n;
    }
    return by;
  }, [value, lyrics]);
  return { about: value?.about, url: value?.url, notes };
}

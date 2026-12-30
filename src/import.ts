import { invoke } from "@tauri-apps/api/core";
import { fetch, finalUrl, inApp, itunes } from "./http";
import { asSongs, aboutVideo, names, nameVideo, visible, collection, credits, myCollection, myHistory, myPlaylists, useYtMusic, ytOn, details, publicDetails, parseUploadMeta, searchKind, searchYouTube, parseSecs, knob, type MyList, type Track } from "./yt";
import { addPlays, addToPlaylist, begin, idbGet, idbPut, likeAll, patchAll, setTwin, useImports, likedAs, needAccount, newPlaylist, notify, open, play, seeIt, useHistory, useLibrary, useStore, type View } from "./store";
import { getLang, t as tr, tc } from "./i18n";
import { covers, length, playlist as dzPlaylist, profile as dzProfile, trackById as dzTrack } from "./deezer";
import { playlist as scPlaylist, profile as scProfile, resolve as scResolve, scFresh } from "./soundcloud";
import { itemOf } from "./routes";

// id: Spotify's (sp:…) when the list has it, so it's the same song as one brought over by signing in.
export type CsvTrack = { title: string; artist: string; album?: string; secs?: number; isrc?: string; id?: string; thumb?: string; explicit?: boolean; local?: boolean };
export const rowOf = (t: Track): CsvTrack => ({ title: t.title, artist: t.artists.map((a) => a.name).join(", "), album: t.album, secs: parseSecs(t.duration), isrc: t.isrc });
// A Spotify track id from a URI, a link (with optional ?si=...) or on its own (22 letters and digits).
const spotifyId = (s?: string) => s?.trim().match(/(?:^|[:/])([A-Za-z0-9]{22})(?:[?#].*)?$/)?.[1];

// RFC 4180 (with automatic `,`, `;`, or `\t` delimiter detection): quoted fields, "" escapes, CRLF or LF.
export function parseCsv(text: string): string[][] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  let sep = ",";
  {
    const counts = { ",": 0, ";": 0, "\t": 0 };
    let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') q = !q;
      else if (!q && (ch === "\n" || ch === "\r")) break;
      else if (!q && (ch === "," || ch === ";" || ch === "\t")) counts[ch]++;
    }
    if (counts["\t"] > counts[sep as ","] && counts["\t"] >= counts[";"]) sep = "\t";
    else if (counts[";"] > counts[sep as ","]) sep = ";";
  }
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') (field += '"'), i++;
      else quoted = false;
    } else if (c === '"' && !field) quoted = true;
    else if (c === sep) row.push(field), (field = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

// Exportify, TuneMyMusic and most generic exports.
export function parsePlaylistCsv(text: string): CsvTrack[] {
  const [head, ...rows] = parseCsv(text);
  if (!head) return [];
  const h = head.map((x) => x.trim().toLowerCase());
  const col = (...names: string[]) => h.findIndex((x) => names.includes(x));
  const title = col("track name", "title", "song", "name", "track");
  const artist = col("artist name(s)", "artist name", "artist", "artists", "artist(s)", "artists name");
  const album = col("album name", "album");
  const dur = col("duration (ms)", "track duration (ms)", "duration (s)", "duration", "length");
  const durHeader = h[dur] ?? "", isMsCol = /\(ms\)|\bms\b/i.test(durHeader), isSecCol = /\((?:s|sec|secs)\)|\bsecs?\b/i.test(durHeader);
  const isrc = col("isrc"), uri = col("track uri", "spotify - id", "spotify id"), image = col("album image url"), explicit = col("explicit");
  if (title < 0 || artist < 0) return [];
  return rows.flatMap((r) => {
    const t = r[title]?.trim(), a = r[artist]?.trim();
    if (!t || !a) return [];
    const d = r[dur]?.trim() ?? "", n = Number(d);
    const secs = n > 0 ? Math.round(isMsCol ? n / 1000 : isSecCol ? n : n > 1000 ? n / 1000 : n) : parseSecs(d);
    const sp = spotifyId(r[uri]);
    const exp = (r[explicit] ?? "").trim().toLowerCase();
    return [{ title: t, artist: a, album: r[album]?.trim() || undefined, secs, isrc: r[isrc]?.trim() || undefined, id: sp && `sp:${sp}`, thumb: r[image]?.trim() || undefined, explicit: exp === "true" || exp === "1" || exp === "yes" }];
  });
}

// Other scripts spelled the way their songs get titled in Latin letters, so "Она не я" finds "Ona ne ya"
// and "Σ' αγαπώ" finds "S' agapo". Cyrillic goes first, before й and ё lose their marks; Greek after,
// once its accents are off.
const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya", є: "ye", і: "i", ї: "yi", ґ: "g",
  ў: "u", ђ: "dj", ј: "j", љ: "lj", њ: "nj", ћ: "c", џ: "dz",
};
const SPELL: Record<string, string> = {
  α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "f", χ: "ch", ψ: "ps", ω: "o",
  ł: "l", ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ð: "d", þ: "th", ı: "i",
};
export const latin = (s: string) =>
  s.toLowerCase().replace(/[\u0400-\u04ff]/g, (c) => CYRILLIC[c] ?? c).normalize("NFKD").replace(/\p{M}/gu, "").replace(/ου/g, "ou").replace(/[^\x00-\x7f]/g, (c) => SPELL[c] ?? c);

// Accents off, plus the stylings artists love: !ce → ice, mon€ → mone, rmx → remix.
const norm = (s: string) => latin(s).replace(/€/g, "e").replace(/(^|\s)!([a-z])/g, "$1i$2").replace(/\brmx\b/g, "remix");
const squash = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "");

// Words of 2+ letters, unless that leaves nothing ("A", "4").
function words(s: string) {
  const all = norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const long = all.filter((w) => w.length > 1);
  return long.length ? long : all;
}

const TAG = "(?:extended|radio|club|original|album|single|acoustic|instrumental|vocal|dub|bonus|\\d{4})?\\s*(?:mix|version|edit|cut|remaster(?:ed)?|deluxe|anniversary|live|session|track|bonus)";
// Drops feature credits and version tags but keeps titles like "Stay With Me".
export const bareTitle = (t: string) =>
  t
    .replace(/\s*[([]\s*(?:feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]]/gi, " ")
    .replace(/\s+(?:feat|ft|featuring)\b\.?\s+[^()[\]-]+/gi, " ")
    .replace(new RegExp(`\\s*[([]\\s*${TAG}[^)\\]]*[)\\]]`, "gi"), " ")
    .replace(new RegExp(`\\s+-\\s+${TAG}.*$`, "i"), "")
    .replace(/\s+/g, " ")
    .trim() || t;

// One song however it's spelled or wherever it's from: Spotify's "Она не я" is YouTube Music's "Ona ne ya".
// Guests and version tags don't count, but the length does, so a live cut stays a song of its own.
const keys = new WeakMap<Track, string>();
const versionTag = (s: string) =>
  [...s.toLowerCase().matchAll(/\b(remix|rmx|tiktok|tik\s*tok|edit|slowed|sped\s*up|speed\s*up|nightcore|reverb|bass\s*boosted|hardstyle|jersey\s*club|mashup|bootleg|flip|rework|vip|live|acoustic|unplugged|instrumental|karaoke|cover|8d|extended|pitched|dub|club\s*mix|radio\s*edit|demo)\b/g)]
    .map((m) => m[0].replace(/\s+/g, ""))
    .sort()
    .join("|");
export const songOf = (t: Track) => keys.get(t) ?? (keys.set(t, `${squash(norm(bareTitle(t.title)))}|${squash(norm(t.artists[0]?.name ?? ""))}`), keys.get(t)!);
export const sameSong = (a: Track, b: Track) =>
  a.id === b.id ||
  (versionTag(a.title) === versionTag(b.title) &&
    songOf(a) === songOf(b) &&
    Math.abs((parseSecs(a.duration) ?? 0) - (parseSecs(b.duration) ?? 0)) <= (a.duration && b.duration ? 10 : Infinity));

const rowArtists = (s: string) => s.split(/[;/]/).flatMap(credits);

const EXTRA = new Set("remix mix edit version vip flip bootleg sped speed up slowed reverb tiktok tik tok nightcore extended radio club original remaster remastered live acoustic instrumental deluxe explicit clean bonus single prod feat ft featuring with lofi lo fi bass boosted 8d".split(" "));

// Someone else's recording of it: karaoke, instrumentals, covers. Their titles name the real artist
// ("I Love It (Originally Performed By Icona Pop) [Karaoke Version]"), so they'd pass the artist check.
const FAKE = /\b(?:karaoke|instrumental|tribute|covers?|made famous|originally performed|in the style of|backing track)\b/g;

// The wrong song is worse than no song: the title must be there, and one of the artists.
export function matches(row: CsvTrack, c: Track) {
  const hay = norm(`${c.title} ${c.artists.map((a) => a.name).join(" ")}`);
  const wanted = norm(`${row.title} ${row.artist} ${row.album ?? ""}`);
  if (hay.match(FAKE)?.some((w) => !wanted.includes(w))) return false;
  const plain = squash(hay);
  const has = (w: string) => plain.includes(w);

  // Mixtape's rule too: an upload called just "Popular" by the right artist is "Popular - TikTok Remix".
  // Only when what the row has over it is version talk or the artists' names: "Love" isn't "Love Me Like You Do".
  const theirs = words(bareTitle(c.title)), mine = words(bareTitle(row.title)), by = squash(norm(c.artists.map((a) => a.name).join(" ")));
  const names = rowArtists(row.artist), named = new Set(names.flatMap(words));
  if (theirs.length && theirs.every((w) => mine.includes(w)) && mine.every((w) => theirs.includes(w) || named.has(w) || EXTRA.has(w) || /^\d{4}$/.test(w)) && names.some((a) => words(a).every((w) => by.includes(w)))) return true;

  const title = words(bareTitle(row.title));
  const need = title.length <= 2 ? title.length : Math.ceil(title.length * 0.7);
  if (title.filter(has).length < need) return false;

  // Identity first (Mixtape §4): one of the artists must be there too; the length only ranks what passed.
  return rowArtists(row.artist).some((a) => words(a).every(has));
}

const NOISE = ["official video", "music video", "lyric video", "live", "cover", "remix", "sped up", "slowed", "reverb", "mashup", "intro", "trailer", "8d", "extended", "bass boosted", "nightcore"];
const BOOTLEG = ["ai cover", "ai verse", "leak", "unreleased", "snippet", "bootleg", "fan made", "fanmade", "concept", "remake", "reimagined", "open verse", "added verse"];

// Lower is better: search rank and length difference, Topic channels and audio uploads first, other people's uploads, covers and bootlegs last.
function score(row: CsvTrack, c: Track, rank: number) {
  const title = c.title.toLowerCase(), wanted = row.title.toLowerCase();
  const off = row.secs && Math.abs((parseSecs(c.duration) ?? row.secs) - row.secs);
  let s = rank * 2 + (off ? off + (off > 20 ? 160 : 0) : 0);
  if (!c.stranger && c.artists.some((a) => a.name.endsWith("- Topic"))) s -= 120;
  // Someone else's upload ("Drake Media", "FUEGO 95.9") goes after the artist's own, even their music video.
  if (!own(row, c)) s += 150;
  if (/official audio|[([]audio[)\]]/.test(title)) s -= 40;
  for (const w of NOISE) if (title.includes(w) && !wanted.includes(w)) s += 40;
  for (const w of BOOTLEG) if (title.includes(w) && !wanted.includes(w)) s += 100;
  return s;
}

// Uploaded by one of the artists: their channel, Topic or VEVO (verified, when it's from all of YouTube).
const own = (row: CsvTrack, c: Track) => {
  if (c.stranger) return false;
  const mine = new Set(rowArtists(row.artist).map((a) => squash(norm(a))));
  return c.artists.some((a) => mine.has(squash(norm(a.name).replace(/\s*-\s*topic$|vevo$/, ""))));
};

// Another take of the song: a remix, sped-up, live or bass-boosted copy, unless that's the one wanted. And the
// other way: a slowed or sped-up song (often a Spotify local file) isn't the official one, which runs at another
// speed; any slowed take will do ("slowed" finds "slowed & reverb"), and the length picks the one it is.
const EDIT = /\b(?:remix|mix|edit|sped|slowed|reverb|nightcore|mashup|8d|extended|live|acoustic|boosted|loop|hour)\b/g, SPEED = /\b(?:sped|slowed|reverb|nightcore|8d|boosted)\b/g, RELEASE_TAG = /\b(?:original|album|single|radio)\s+(?:mix|edit|version)\b/gi;
export const edit = (row: CsvTrack, c: Track) => {
  const mine = norm(row.title), theirs = norm(c.title).replace(RELEASE_TAG, " "), fast = mine.match(SPEED);
  return !!theirs.match(EDIT)?.some((w) => !mine.includes(w) && !(fast && w.match(SPEED))) || !!fast?.some((w) => !theirs.includes(w));
};

const best = (row: CsvTrack, cs: Track[], exclude?: string) =>
  cs.map((c, i) => [c, score(row, c, i)] as const).filter(([c]) => (!exclude || c.id !== exclude) && matches(row, c) && !edit(row, c)).sort((a, b) => a[1] - b[1])[0]?.[0];

// Keeps the spreadsheet's names; uses YouTube's artists only when they're the same people, so the artist links work.
function toTrack(row: CsvTrack, c: Track): Track {
  const theirs = norm(c.artists.map((a) => a.name).join(" "));
  const names = rowArtists(row.artist);
  const same = c.artists.some((a) => a.id) && names.every((a) => words(a).every((w) => theirs.includes(w)));
  return { ...c, title: row.title, album: row.album ?? c.album, artists: same ? c.artists : names.map((name) => ({ name })) };
}

const SEARCH = { song: (q: string) => searchKind(q, "song"), video: (q: string) => searchKind(q, "video"), youtube: searchYouTube };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// A failed search is YouTube throttling, not a missing song: wait and try again rather than count it as not found.
async function retry<T>(run: () => Promise<T>, waits = [2000, 6000, 15000]): Promise<T> {
  for (const ms of waits) {
    try {
      return await run();
    } catch {
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
      await sleep(ms);
    }
  }
  return run();
}

// A song's copy on YouTube (deezer.ts youtubeId), cheapest search first: ISRC, songs, music videos, the
// second credited artist, then all of YouTube.
export async function findSong(row: CsvTrack, exclude?: string) {
  const cache = new Map<string, Promise<Track[]>>();
  const artists = rowArtists(row.artist);
  const q = (a = artists[0] ?? row.artist) => `${bareTitle(row.title)} ${a}`;
  const steps: [keyof typeof SEARCH, string | undefined][] = [["song", row.isrc], ["song", q()], ["video", q()], ["song", artists[1] && q(artists[1])], ["youtube", q()]];
  const get = ([kind, query]: (typeof steps)[number]) => {
    const key = `${kind}:${query!.toLowerCase()}`;
    if (!cache.has(key)) cache.set(key, retry(() => SEARCH[kind](query!)).catch(() => []));
    return cache.get(key)!;
  };
  let guess: [Track, number] | undefined;
  for (const step of steps) {
    if (!step[1]) continue;
    const cs = await get(step), hit = best(row, cs, exclude);
    if (!hit) continue;
    // The artist's own copy: done, unless its length is far off (a music video with an intro). Anyone else's
    // (a 113-view "DRAKE ONE DANCE" when YouTube Music hasn't the song) is kept while the other searches look
    // for theirs or a better one; a long title alone comes last.
    const near = !row.secs || Math.abs((parseSecs(hit.duration) ?? row.secs) - row.secs) <= 10;
    if (own(row, hit) && near) return toTrack(row, hit);
    const s = score(row, hit, cs.indexOf(hit)) + (byArtist(row, hit) ? 0 : 1000);
    if (!guess || s < guess[1]) guess = [hit, s];
  }
  return guess && toTrack(row, guess[0]);
}
// The song a track is of, for Wrong Version's searches. A fan upload ("Drake - Hotline Bling (Official Audio)" by
// Drake Media, no album) is the song it's of.
export function wanted(t: Track): CsvTrack {
  const [, by, named] = (!t.album && !t.file && !/^(dz|sp|csv):/.test(t.id) && t.title.match(/^(.+?)\s+[-–]\s+(.+)$/)) || [];
  return by ? { ...rowOf(t), artist: by, title: named.replace(/\s*[([](?:official\s*)?(?:audio|video|music\s*video|lyrics?(?:\s*video)?|visuali[sz]er)[)\]]/gi, "").trim() } : rowOf(t);
}
// Every copy of the song the searches turn up, likeliest first, for picking another when it plays the wrong
// version. Only copies by the artist, and no remixes or sped-up takes, so the list ends on the song. A music video
// runs longer than the song, so length doesn't rank them: the released song comes before the video.
export async function versions(row: CsvTrack) {
  row = { ...row, secs: undefined };
  const q = `${bareTitle(row.title)} ${rowArtists(row.artist)[0] ?? row.artist}`;
  const got = await Promise.all([row.isrc ? searchKind(row.isrc, "song") : [], searchKind(q, "song"), searchKind(q, "video")].map((p) => Promise.resolve(p).catch(() => [] as Track[])));
  return [...new Map(got.flat().map((c) => [c.id, c])).values()]
    .filter((c) => matches(row, c) && byArtist(row, c) && !edit(row, c))
    .map((c, i) => [c, score(row, c, i)] as const)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 8)
    .map(([c]) => c);
}
const byArtist = (row: CsvTrack, c: Track) => {
  const hay = squash(norm(`${c.title} ${c.artists.map((a) => a.name).join(" ")}`));
  return rowArtists(row.artist).some((a) => words(a).every((w) => hay.includes(w)));
};

// Runs fn over items a few at a time, saying how many are done.
export async function pool<T, R>(items: T[], fn: (x: T) => Promise<R>, each: (done: number, got: R) => void, stopped = () => false) {
  const out: R[] = [];
  let next = 0, done = 0;
  // ponytail: 6 at once; at 12 YouTube started refusing searches.
  await Promise.all(
    Array.from({ length: Math.min(6, items.length) }, async () => {
      while (next < items.length && !stopped()) {
        const i = next++;
        out[i] = await fn(items[i]);
        each(++done, out[i]);
      }
    }),
  );
  return out;
}
// Apple Music's File → Library → Export Library (or one playlist's Export): a plist of every song, then the
// playlists by song id. Loved or favourited songs become likes when it's the whole library.
type Plist = string | number | boolean | Plist[] | { [k: string]: Plist };
const plist = (n: Element): Plist =>
  n.tagName === "dict" ? Object.fromEntries([...n.children].flatMap((k, i, a) => (k.tagName === "key" && a[i + 1] ? [[k.textContent!, plist(a[i + 1])]] : []))) :
  n.tagName === "array" ? [...n.children].map(plist) : n.tagName === "integer" || n.tagName === "real" ? Number(n.textContent) : n.tagName === "true" ? true : n.tagName === "false" ? false : n.textContent ?? "";
export function parseAppleLibrary(xml: string) {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) return { playlists: [], loved: [], parseError: true as const };
  const root = doc.querySelector("plist > dict");
  const lib = (root ? plist(root) : {}) as { Tracks?: Record<string, Record<string, Plist>>; Playlists?: Record<string, Plist>[] };
  const row = (t: Record<string, Plist>): CsvTrack | undefined => (t.Name && t.Artist ? { title: String(t.Name), artist: String(t.Artist), ...(t.Album && { album: String(t.Album) }), ...(t["Total Time"] && { secs: Math.round(Number(t["Total Time"]) / 1000) }) } : undefined);
  const tracks = lib.Tracks ?? {}, all = lib.Playlists ?? [];
  const playlists = all.filter((p) => !p.Master && !p["Distinguished Kind"] && !p.Folder && p.Visible !== false && !("Smart Info" in p) && !("Smart Criteria" in p)).map((p) => ({
    name: String(p.Name || "Apple Music Playlist"),
    rows: ((p["Playlist Items"] ?? []) as Record<string, Plist>[]).flatMap((i) => { const r = tracks[String(i["Track ID"])] && row(tracks[String(i["Track ID"])]); return r ? [r] : []; }),
  })).filter((p) => p.rows.length);
  const loved = all.some((p) => p.Master) ? Object.values(tracks).filter((t) => t.Loved || t.Favorited).flatMap((t) => row(t) ?? []) : [];
  return { playlists, loved };
}

const splitDash = (raw: string): [string, string] => {
  const s = raw.trim();
  const i = s.includes(" - ") ? s.indexOf(" - ") : s.indexOf(" – ");
  return i > 0 ? [s.slice(0, i).trim(), s.slice(i + 3).trim()] : ["", s];
};
const stemFromPath = (raw: string) => {
  const leaf = raw.trim().split(/[?#]/)[0].split(/[\\/]/).pop() ?? "";
  let stem = leaf.replace(/\.[^.]+$/, "");
  try { stem = decodeURIComponent(stem); } catch {}
  if (!stem.includes(" ")) stem = stem.replace(/_/g, " ");
  return stem.replace(/^\d{1,2}\s*[.-]\s+(?=.+\s+[-–]\s+)/, "").trim();
};

export function parseM3u(text: string): { name?: string; rows: CsvTrack[] } {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  let name: string | undefined;
  let ext: { secs?: number; label: string } | undefined;
  const rows: CsvTrack[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const pl = line.match(/^#PLAYLIST:\s*(.+)$/i);
      if (pl) name = pl[1].trim();
      const info = line.match(/^#EXTINF:\s*([^,\s]+)[^,]*,(.*)$/i);
      if (info) {
        const secs = Number(info[1]);
        ext = { secs: Number.isFinite(secs) && secs > 0 ? Math.round(secs) : undefined, label: info[2].trim() };
      }
      continue;
    }
    const label = ext?.label || stemFromPath(line);
    const [artist, title] = splitDash(label);
    if (title) rows.push({ title, artist, ...(ext?.secs && { secs: ext.secs }) });
    ext = undefined;
  }
  return { name, rows };
}

export function parsePls(text: string): CsvTrack[] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const items = new Map<number, { file?: string; title?: string; len?: number }>();
  for (const rawLine of text.split(/\r?\n/)) {
    const m = rawLine.trim().match(/^(File|Title|Length)(\d+)\s*=\s*(.*)$/i);
    if (!m) continue;
    const idx = Number(m[2]), cur = items.get(idx) ?? {};
    const kind = m[1].toLowerCase(), val = m[3].trim();
    if (kind === "file") cur.file = val;
    else if (kind === "title") cur.title = val;
    else if (kind === "length") cur.len = Number(val);
    items.set(idx, cur);
  }
  const rows: CsvTrack[] = [];
  for (const [, it] of [...items.entries()].sort((a, b) => a[0] - b[0])) {
    const label = it.title || (it.file ? stemFromPath(it.file) : "");
    const [artist, title] = splitDash(label);
    if (title) rows.push({ title, artist, ...(it.len && Number.isFinite(it.len) && it.len > 0 && { secs: Math.round(it.len) }) });
  }
  return rows;
}

export function parseXspf(text: string): { name?: string; rows: CsvTrack[]; parseError?: true } {
  const doc = new DOMParser().parseFromString(text, "text/xml");
  if (doc.querySelector("parsererror")) return { rows: [], parseError: true };
  const childText = (el: Element, tag: string) => [...el.children].find((c) => c.localName === tag)?.textContent?.trim() || "";
  const name = childText(doc.documentElement, "title") || undefined;
  const rows: CsvTrack[] = [];
  for (const tr of [...doc.getElementsByTagName("track")]) {
    const title = childText(tr, "title");
    if (!title) continue;
    const artist = childText(tr, "creator"), album = childText(tr, "album"), image = childText(tr, "image");
    const durMs = Number(childText(tr, "duration"));
    rows.push({
      title,
      artist,
      ...(album && { album }),
      ...(Number.isFinite(durMs) && durMs > 0 && { secs: Math.round(durMs / 1000) }),
      ...(image && { thumb: image }),
    });
  }
  return { name, rows };
}

export async function importPlaylistFile(file: File) {
  if (needAccount()) return;
  const text = await file.text(), head = text.slice(0, 600), ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const stem = file.name.replace(/\.[^.]+$/, "") || tr("import.defaultPlaylistName");
  if (ext === "m3u" || ext === "m3u8" || /^\s*#EXTM3U\b/im.test(head)) {
    const { name, rows } = parseM3u(text);
    if (!rows.length) return void notify({ text: tr("import.couldntImportPlaylist"), detail: tr("import.noPlayableEntries", { file: file.name }) });
    const n = name || stem, run = begin("Playlist File"), id = importRows(n, rows);
    return run.done(n), id;
  }
  if (ext === "pls" || /^\s*\[playlist\]/im.test(head)) {
    const rows = parsePls(text);
    if (!rows.length) return void notify({ text: tr("import.couldntImportPlaylist"), detail: tr("import.noPlaylistEntries", { file: file.name }) });
    const run = begin("Playlist File"), id = importRows(stem, rows);
    return run.done(stem), id;
  }
  if (ext === "xspf" || (head.includes("<playlist") && !head.includes("<plist"))) {
    const { name, rows, parseError } = parseXspf(text);
    if (parseError) return void notify({ text: tr("import.couldntImportPlaylist"), detail: tr("import.invalidXml", { file: file.name }) });
    if (!rows.length) return void notify({ text: tr("import.couldntImportPlaylist"), detail: tr("import.noTracks", { file: file.name }) });
    const n = name || stem, run = begin("Playlist File"), id = importRows(n, rows);
    return run.done(n), id;
  }
  if (/^\s*<\?xml|<plist/.test(head)) {
    const { playlists, loved, parseError } = parseAppleLibrary(text), run = begin("Apple Music");
    if (parseError) return void notify({ text: tr("import.couldntImportPlaylist"), detail: tr("import.invalidXml", { file: file.name }) });
    if (!playlists.length && !loved.length) return void notify({ text: tr("import.couldntImportPlaylist"), detail: tr("import.notAppleLibrary", { file: file.name }) });
    if (loved.length) importRows("Liked Songs", loved, undefined, true);
    const ids = playlists.map((p) => importRows(p.name, p.rows));
    if (playlists.length + (loved.length ? 1 : 0) > 1) notify({ text: tr("import.importedAppleLibrary"), detail: [tc("playlist", playlists.length), loved.length && tc("lovedSong", loved.length)].filter(Boolean).join(" · ") });
    return run.done(stem), ids[0];
  }
  const rows = parsePlaylistCsv(text);
  if (!rows.length) return void notify({ text: tr("import.couldntImportPlaylist"), detail: tr("import.noTitleArtistCols", { file: file.name }) });
  const run = begin("Playlist File"), id = importRows(stem, rows);
  return run.done(stem), id;
}
// The ids of the playlists that came in.
export async function importCsvPaths(paths: string[]) {
  const done: string[] = [];
  for (const p of paths) {
    const name = p.split(/[\\/]/).pop()!;
    await invoke<string>("read_text", { path: p }).then((text) => importPlaylistFile(new File([text], name))).then((n) => n && done.push(n), (e) => notify({ text: tr("import.couldntImportPlaylist"), detail: `${name}: ${e}` }));
  }
  return done;
}
// The system's own picker, as the webview's lets any file through on macOS.
export const pickPlaylists = () => invoke<string[]>("pick_text_files", { title: tr("import.pickPlaylistTitle"), filterName: tr("import.pickPlaylistFilter"), extensions: ["csv", "tsv", "xml", "m3u", "m3u8", "pls", "xspf"], multiple: true }).then((ps) => importCsvPaths(ps ?? []), () => [] as string[]);

// Playlists and albums from a link. Spotify's and Apple Music's own pages list the songs (Spotify's embed the first 100,
// its web player the rest), which are then matched like a CSV; Deezer's come as they are, and YouTube Music's just open.
export const isLink = (text: string) => !!itemOf(text) || /^https:\/\/(open\.spotify\.com|spotify\.link|music\.apple\.com|(www\.)?deezer\.com|link\.deezer\.com|deezer\.page\.link|((music|www|m)\.)?youtube\.com|youtu\.be|((m|on)\.)?soundcloud\.com|(www\.)?listenbrainz\.org)\//.test(text.trim());
const UA = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15" };
const page = (url: string) => fetch(url, { headers: UA }).then((r) => {
  if (r.ok) return r.text();
  if (r.status === 429 && url.includes("spotify")) {
    const at = new Date(Date.now() + Number(r.headers.get("Retry-After") || 60) * 1000).toLocaleTimeString(getLang(), { hour: "2-digit", minute: "2-digit" });
    return Promise.reject(Object.assign(new Error(tr("spotify.waitUntil", { time: at })), { retryAt: at }));
  }
  return Promise.reject(new Error(tr("import.pageAnsweredStatus", { status: r.status })));
});
const script = (html: string, id: string) => JSON.parse(html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`))?.[1] ?? "null");

// The biggest picture Spotify gives.
type Pic = { url: string; width?: number; maxWidth?: number };
const big = (s?: Pic[]) => s?.reduce((a, b) => ((b.width ?? b.maxWidth ?? 0) > (a.width ?? a.maxWidth ?? 0) ? b : a))?.url;
const art = (e: any): string | undefined => big(e?.coverArt?.sources) ?? big(e?.visualIdentity?.image);
// What a Spotify embed page holds. Each page also carries a guest pass to the web player's own API (an hour long),
// kept for spQuery.
let pass: { token: string; until: number } | undefined;
async function embed(path: string) {
  const d = script(await page(`https://open.spotify.com/embed/${path}`), "__NEXT_DATA__")?.props?.pageProps?.state, s = d?.settings?.session;
  if (s?.accessToken) pass = { token: s.accessToken, until: s.accessTokenExpirationTimestampMs - 60_000 };
  return d?.data?.entity;
}
// A query to the Spotify web player's API, as a guest: whole playlists of any size, and songs 100 at a time.
// ponytail: its query ids (knob) change when Spotify ships; set the new ones in resolver.json, and the old
// 100-song embed answers until then.
async function spGuestToken(fresh = false): Promise<string> {
  if (fresh || !pass || pass.until < Date.now()) await embed("track/4cOdK2wGLETKBW3PvgPWqT");
  if (!pass?.token) throw new Error(tr("import.couldntReachSpotify"));
  return pass.token;
}
export type SpSearchArtist = { id: string; name: string; followers?: { total?: number }; popularity?: number };
export type SpSearchTrack = { name: string; artists: { id: string; name: string }[] };
const normArtist = (s: string) => squash(latin(s));
const nonLatin = (s: string) => /[^\p{Script=Latin}\p{N}\s\p{P}\p{S}]/u.test(s);
const cleanTrackTitle = (s: string) => s.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, "").trim();
export function pickSpotifyArtist(name: string, songs: string[], artists: SpSearchArtist[] = [], tracks: SpSearchTrack[] = []): string | undefined {
  const want = normArtist(name);
  if (!want) return undefined;
  const wantNonLatin = nonLatin(name);
  const wantSongs = songs.map((s) => normArtist(cleanTrackTitle(s))).filter((s) => s.length >= 2);
  const songMatches = (trackName: string) => {
    const tn = normArtist(cleanTrackTitle(trackName));
    return !!tn && wantSongs.some((ws) => tn === ws || (Math.min(tn.length, ws.length) >= 4 && (tn.includes(ws) || ws.includes(tn))));
  };
  for (const t of tracks) {
    if (!songMatches(t.name)) continue;
    const exact = t.artists.find((a) => normArtist(a.name) === want);
    if (exact) return exact.id;
  }
  for (const t of tracks) {
    if (!songMatches(t.name)) continue;
    const primary = t.artists[0];
    if (primary && wantNonLatin !== nonLatin(primary.name) && artists.some((a) => a.id === primary.id)) return primary.id;
  }
  const exactArtists = artists
    .filter((a) => normArtist(a.name) === want)
    .sort((a, b) => ((b.followers?.total ?? 0) - (a.followers?.total ?? 0)) || ((b.popularity ?? 0) - (a.popularity ?? 0)));
  return exactArtists[0]?.id;
}
export function parseSpotifyListeners(html: string): string | undefined {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  for (const tag of metas) {
    const prop = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    if (prop !== "og:description" && prop !== "description" && prop !== "twitter:description") continue;
    const content = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];
    const hit = content?.match(/([\d.,]+\s*[KMB]?)\s+monthly\s+listeners/i)?.[1]?.replace(/\s+/g, "");
    if (hit && !/^[0.,]+$/.test(hit)) return hit;
  }
  const hit = html.match(/([\d.,]+\s*[KMB]?)\s+monthly\s+listeners/i)?.[1]?.replace(/\s+/g, "");
  return hit && !/^[0.,]+$/.test(hit) ? hit : undefined;
}
const spListenersMem = new Map<string, Promise<string | undefined>>();
async function spSearch(params: Record<string, string>, tries = 0): Promise<any> {
  const token = await spGuestToken(tries > 0);
  const spFetch = inApp ? fetch : globalThis.fetch;
  const r = await spFetch(`https://api.spotify.com/v1/search?${new URLSearchParams(params)}`, { headers: { authorization: `Bearer ${token}` } });
  if (r.status === 401 && tries === 0) {
    pass = undefined;
    return spSearch(params, 1);
  }
  return r.ok ? r.json().catch(() => undefined) : undefined;
}
export function spotifyMonthlyListeners(name: string, songs: string[] = []): Promise<string | undefined> {
  const key = normArtist(name);
  if (!key) return Promise.resolve(undefined);
  const hit = spListenersMem.get(key);
  if (hit) return hit;
  if (spListenersMem.size >= 300) spListenersMem.clear();
  const task = (async () => {
    const cached = await idbGet<{ v?: string; at: number }>(`sp-listeners:${key}`).catch(() => undefined);
    if (cached && Date.now() - cached.at < (cached.v ? 86_400_000 : 21_600_000)) return cached.v;
    let spId: string | undefined;
    const probeSongs = songs.map(cleanTrackTitle).filter((s) => s.length >= 2).slice(0, 2);
    for (const s of probeSongs) {
      const d = await spSearch({ type: "artist,track", limit: "8", q: `${name} ${s}` });
      spId = pickSpotifyArtist(name, songs, d?.artists?.items, d?.tracks?.items);
      if (spId) break;
    }
    if (!spId) {
      const d = await spSearch({ type: "artist", limit: "10", q: name });
      spId = pickSpotifyArtist(name, songs, d?.artists?.items, []);
    }
    if (!spId) {
      await idbPut(`sp-listeners:${key}`, { at: Date.now() }).catch(() => {});
      return undefined;
    }
    const r = await fetch(`https://open.spotify.com/artist/${spId}`, { headers: { "User-Agent": "Mixtape/1.0", "Accept-Language": "en-US,en;q=0.9" } });
    if (!r.ok) {
      spListenersMem.delete(key);
      return undefined;
    }
    const v = parseSpotifyListeners(await r.text());
    await idbPut(`sp-listeners:${key}`, { ...(v && { v }), at: Date.now() }).catch(() => {});
    return v;
  })().catch(() => {
    spListenersMem.delete(key);
    return undefined;
  });
  spListenersMem.set(key, task);
  return task;
}
async function spQuery(op: string, hash: string, variables: object, tries = 0): Promise<any> {
  const token = await spGuestToken(tries > 0);
  const r = await fetch("https://api-partner.spotify.com/pathfinder/v2/query", { method: "POST", headers: { ...UA, authorization: `Bearer ${token}`, "content-type": "application/json", "app-platform": "WebPlayer" }, body: JSON.stringify({ operationName: op, variables, extensions: { persistedQuery: { version: 1, sha256Hash: hash } } }) });
  if (r.status === 401 && tries === 0) {
    pass = undefined;
    return spQuery(op, hash, variables, 1);
  }
  if (r.status === 429 && tries < 2) {
    const ra = Number(r.headers.get("Retry-After"));
    await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 15_000) : 2000 * (tries + 1));
    return spQuery(op, hash, variables, tries + 1);
  }
  const j = r.ok ? await r.json() : undefined;
  if (!j?.data) throw new Error(tr("spotify.answeredStatus", { status: r.status }));
  return j.data;
}
// Songs, plus what else people put in playlists: a song uploaded as a podcast episode (its podcast's name as the
// artist) and their own files (artist from the tags, else from "Artist - Title"), which play the same file here (local.ts linkFiles).
// Removed episodes come as empty RestrictedContent, which Spotify hides too.
const spRow = (t: any): CsvTrack | undefined => {
  if (t?.__typename === "Episode" && t.name) return { title: t.name, artist: t.podcastV2?.data?.name ?? "", secs: Math.round((t.episodeDuration?.totalMilliseconds ?? 0) / 1000) || undefined, id: `sp:${String(t.uri).split(":").pop()}`, thumb: big(t.coverArt?.sources) };
  const [, by, named] = t?.__typename === "LocalTrack" ? (t.artistName ? [, t.artistName, t.name] : (t.name?.match(/^(.+?) - (.+)$/) ?? [, "", t.name])) : [];
  if (named) return { title: named, artist: by, ...(t.albumName && { album: t.albumName }), secs: Math.round((t.localTrackDuration?.totalMilliseconds ?? 0) / 1000) || undefined, ...(t.uri && { id: `sp:${t.uri}` }), local: true };
  return t?.__typename === "Track" && t.name ? { title: t.name, artist: t.artists?.items?.map((a: any) => a.profile?.name).join(", ") ?? "", album: t.albumOfTrack?.name, secs: Math.round(((t.trackDuration ?? t.duration)?.totalMilliseconds ?? 0) / 1000) || undefined, id: `sp:${String(t.uri).split(":").pop()}`, explicit: t.contentRating?.label === "EXPLICIT", thumb: big(t.albumOfTrack?.coverArt?.sources) } : undefined;
};
const found = (xs: (CsvTrack | undefined)[]) => xs.filter((r): r is CsvTrack => !!r);
// Every song on a public Spotify playlist, 500 a page.
async function spPlaylist(id: string) {
  const at = (offset: number) => spQuery("fetchPlaylistContents", knob("spPlaylist"), { uri: `spotify:playlist:${id}`, offset, limit: 500 }).then((d) => d.playlistV2.content);
  const first = await at(0), total: number = first.totalCount, rest = Array.from({ length: Math.ceil(total / 500) - 1 }, (_, i) => (i + 1) * 500);
  const pages = await pool(rest, (o) => at(o).catch(() => at(o)), (n) => notify({ text: tr("import.readingPlaylist"), detail: tr("common.ofCount", { done: Math.min(total, (n + 1) * 500), total }), sticky: true }));
  return found([first, ...pages].flatMap((c) => c.items.map((i: any) => spRow(i.itemV2?.data))));
}
// Spotify songs by id, 100 a query; if the query fails, each from its own embed page, 6 at a time.
async function spSongs(ids: string[]) {
  const say = (n: number) => notify({ text: tr("import.readingSongs"), detail: tr("common.ofCount", { done: Math.min(n, ids.length), total: ids.length }), sticky: true });
  const hundreds = Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100));
  const quick = await pool(hundreds, (c) => spQuery("decorateContextTracks", knob("spTracks"), { uris: c.map((id) => `spotify:track:${id}`) }).then((d) => found(d.tracks.map((t: unknown, i: number) => { const r = spRow(t); return r && { ...r, id: `sp:${c[i]}` }; }))), (n) => say(n * 100)).then((r) => r.flat(), () => []);
  if (quick.length) return quick;
  let fail: unknown;
  const slow = found(await pool(ids, (id) => spSong(id).catch((e) => void (fail ??= e)), (n) => n % 6 || say(n)));
  if (!slow.length) throw fail ?? new Error(tr("import.spotifyNoSongs"));
  return slow;
}
// A Spotify song from its embed page, cover included.
async function spSong(id: string): Promise<CsvTrack | undefined> {
  const e = await embed(`track/${id}`);
  return e?.name ? { title: e.name, artist: e.artists?.map((a: { name: string }) => a.name).join(", ") ?? "", secs: Math.round(e.duration / 1000), id: `sp:${id}`, explicit: e.isExplicit, thumb: art(e) } : undefined;
}
// A song uploaded as a podcast episode, from its embed page: its podcast's name as the artist, as spRow has it.
async function spEpisode(id: string): Promise<CsvTrack | undefined> {
  const e = await embed(`episode/${id}`);
  return e?.name ? { title: e.name, artist: e.subtitle ?? e.show?.name ?? "", secs: Math.round((e.duration ?? 0) / 1000) || undefined, id: `sp:${id}`, thumb: art(e) } : undefined;
}
// One of your own files, from the link Spotify copies for it (local/artist/album/title/seconds): the same row and id a whole playlist's import gives it.
const spLocal = (path: string): CsvTrack | undefined => {
  path = path.split(/[?#]/)[0];
  const parts = path.split("/"), [artist, album, title, secs] = parts.map((x) => decodeURIComponent(x.replace(/\+/g, " ")));
  const [, by, named] = artist ? [, artist, title] : (title?.match(/^(.+?) - (.+)$/) ?? [, "", title]);
  return named ? { title: named, artist: by!, ...(album && { album }), secs: Number(secs) || undefined, id: `sp:spotify:local:${parts.join(":")}`, local: true } : undefined;
};
// Songs copied in Spotify (a playlist's ⌘A, ⌘C) or pasted as URIs: links and track/episode/local items in order.
export type SpotifyPastedItem = { kind: "track" | "episode"; id: string } | { kind: "local"; path: string };
export function extractSpotifyTrackLinks(text: string): SpotifyPastedItem[] {
  const out: SpotifyPastedItem[] = [];
  const re = /open\.spotify\.com\/(?:intl-[\w-]+\/)?(?:(track|episode)\/([A-Za-z0-9]{22})|local\/((?:(?!https?:)\S)+))|spotify:(track|episode):([A-Za-z0-9]{22})/g;
  for (const m of text.matchAll(re)) {
    if (m[3]) out.push({ kind: "local", path: m[3] });
    else out.push({ kind: (m[1] || m[4]) as "track" | "episode", id: m[2] || m[5] });
  }
  return out;
}
async function resolveSpotifyItems(items: SpotifyPastedItem[]) {
  const only = (k: "track" | "episode") => [...new Set(items.flatMap((x) => (x.kind === k ? [x.id] : [])))];
  const ids = only("track"), eps = only("episode");
  const got = new Map([...(ids.length ? await spSongs(ids) : []), ...found(await pool(eps, (id) => spEpisode(id).catch(() => undefined), () => {}))].map((r) => [r.id, r]));
  return found(items.map((x) => (x.kind === "local" ? spLocal(x.path) : got.get(`sp:${x.id}`))));
}
const nextPastedName = () => {
  const names = new Set(useLibrary.getState().playlists.map((p) => p.name));
  let name = tr("import.pastedFromSpotify");
  for (let i = 2; names.has(name); i++) name = tr("import.pastedFromSpotifyN", { n: i });
  return name;
};
export async function importSpotifyClipboard(text: string, opts?: { liked?: boolean; name?: string }) {
  const items = extractSpotifyTrackLinks(text);
  if (!items.length) return undefined;
  const rows = await resolveSpotifyItems(items);
  if (!rows.length) return undefined;
  const run = begin("Spotify");
  if (opts?.liked) {
    importRows("Liked Songs", rows, undefined, true);
    run.done("Liked Songs");
    return { count: rows.length, name: "Liked Songs" };
  }
  const name = opts?.name?.trim() || nextPastedName();
  const id = importRows(name, rows);
  run.done(name);
  return { count: rows.length, name, id };
}

export type PublicSpotifyPlaylist = { id: string; name: string; images?: { url: string }[] | null; items?: { total: number }; tracks?: { total: number }; owner?: { id: string; display_name?: string } };
const unescHtml = (s: string) => s.replace(/&(amp|quot|#39|#x27|lt|gt);/g, (m, k: string) => ({ amp: "&", quot: '"', "#39": "'", "#x27": "'", lt: "<", gt: ">" } as Record<string, string>)[k] ?? m);
export async function parseSpotifyUser(raw: string): Promise<string | undefined> {
  let s = raw.trim();
  if (!s) return undefined;
  const uri = s.match(/^spotify:user:([A-Za-z0-9._-]+)$/i);
  if (uri) return uri[1];
  if (/^https:\/\/spotify\.link\//i.test(s)) {
    const r = await fetch(s, { headers: UA });
    const landed = finalUrl(r);
    s = /spotify\.com\/(?!s\/)/.test(landed) ? landed : ((await r.text()).match(/https:\/\/open\.spotify\.com\/[^"'\s<>]+/)?.[0] ?? landed);
  }
  const url = s.match(/open\.spotify\.com\/(?:intl-[\w-]+\/)?user\/([^/?#\s]+)/i);
  if (url) return decodeURIComponent(url[1]);
  if (!s.includes("://") && !s.includes("/") && /^[A-Za-z0-9._-]{1,64}$/.test(s)) return s;
  return undefined;
}
export async function readSpotifyProfile(input: string): Promise<{ id: string; name: string; photo?: string; playlists: PublicSpotifyPlaylist[] }> {
  const id = await parseSpotifyUser(input);
  if (!id) throw new Error(tr("import.pasteSpotifyProfile"));
  const spApi = inApp ? fetch : globalThis.fetch;
  const getPlaylists = async () => {
    let tok = await spGuestToken(), next: string | null = `https://api.spotify.com/v1/users/${encodeURIComponent(id)}/playlists?limit=50`, pages = 0;
    const list: PublicSpotifyPlaylist[] = [];
    while (next && pages < 4) {
      let r = await spApi(next, { headers: { ...(inApp ? UA : {}), authorization: `Bearer ${tok}` } });
      if (r.status === 401) {
        tok = await spGuestToken(true);
        r = await spApi(next, { headers: { ...(inApp ? UA : {}), authorization: `Bearer ${tok}` } });
      }
      if (!r.ok) throw new Error(tr("spotify.answeredStatus", { status: r.status }));
      const d = await r.json();
      if (Array.isArray(d.items)) list.push(...d.items);
      next = typeof d.next === "string" ? d.next : null;
      pages++;
    }
    return list.filter((p) => p?.id && p?.name);
  };
  const getMeta = async () => {
    const html = await fetch(`https://open.spotify.com/user/${encodeURIComponent(id)}`, { headers: { "User-Agent": "Mixtape/1.0" } }).then((r) => (r.ok ? r.text() : ""));
    const title = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
    const img = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];
    return { title: title ? unescHtml(title).trim() : undefined, photo: img ? unescHtml(img).trim() : undefined };
  };
  const [plRes, metaRes] = await Promise.allSettled([getPlaylists(), getMeta()]);
  const playlists = plRes.status === "fulfilled" ? plRes.value : [];
  const meta = metaRes.status === "fulfilled" ? metaRes.value : undefined;
  if (plRes.status === "rejected" && !meta?.title) throw new Error(tr("import.spotifyProfileNotFound"));
  const name = meta?.title || playlists.find((p) => p.owner?.id === id)?.owner?.display_name || id;
  return { id, name, photo: meta?.photo, playlists };
}

// What a link holds: a page to open, songs to match, or (from Deezer) songs as they are.
export type Linked = { song: Track } | { view: View } | { name: string; cover?: string; rows: CsvTrack[]; cut?: boolean } | { name: string; cover?: string; tracks: Track[] };
export async function readLink(text: string): Promise<Linked | undefined> {
  // Songs copied in Spotify (a playlist's ⌘A, ⌘C) come as a link each, every one with no cap of 100: songs and episodes by their
  // 22-character id, your own files with their names in the link, which ends where the next starts (a search field runs them together).
  // Songs are read 100 at a time into a new playlist, in the copied order, repeats included.
  const links = extractSpotifyTrackLinks(text);
  if (links.length > 1) return { name: nextPastedName(), rows: await resolveSpotifyItems(links) };
  // A SoundCloud song or playlist comes over as it is, and plays from there (soundcloud.ts); a profile is importLink's.
  if (/^https:\/\/((m|on)\.)?soundcloud\.com\//.test(text.trim())) {
    const r = await scResolve(text);
    return r && !("user" in r) ? r : undefined;
  }
  // Mixtape's own (routes.ts): a page opens, a song is read from where it came from.
  const own = itemOf(text);
  if (own && own.kind !== "song") return { view: { name: own.kind === "artist" ? "artist" : "collection", id: await (await import("./account")).fullId(own.id) } };
  if (own?.id.startsWith("sc:")) return { song: await scFresh(own.id) };
  let url = new URL(own ? (own.id.startsWith("dz:") ? `https://www.deezer.com/track/${own.id.slice(3)}` : own.id.startsWith("sp:") ? `https://open.spotify.com/track/${own.id.slice(3)}` : `https://music.youtube.com/watch?v=${own.id}`) : text.trim());
  // Share links (spotify.link, link.deezer.com, deezer.page.link) go to the real page, by a redirect or from the page itself.
  if (/^(spotify\.link|link\.deezer\.com|deezer\.page\.link)$/.test(url.host)) {
    const r = await fetch(url, { headers: UA });
    const landed = finalUrl(r);
    url = new URL(/spotify\.com|deezer\.com\/(?!s\/)/.test(landed) ? landed : ((await r.text()).match(/https:\/\/(open\.spotify\.com|www\.deezer\.com)\/[^"'\s<>]+/)?.[0] ?? landed));
  }
  const [kind, id] = url.pathname.replace(/^\/(intl-[\w-]+|[a-z]{2})(?=\/)/, "").split("/").filter(Boolean);
  const list = url.searchParams.get("list"), v = url.host === "youtu.be" ? kind : url.searchParams.get("v");
  // A song's link (a playlist's or album's when it has both) is that song, to play.
  if (url.host.endsWith("youtube.com") || url.host === "youtu.be") {
    if (list) return { view: { name: "collection", id: list.startsWith("VL") ? list : `VL${list}` } };
    if (kind === "browse" && id) return { view: { name: "collection", id } };
    // YouTube's full answer if it comes soon, or else the title and artist alone; the full one again when there's neither.
    const full = v ? details(v) : undefined;
    const d = v ? ((await Promise.race([full!.catch(() => undefined), sleep(1500).then(() => undefined)])) || (await publicDetails(v).catch(() => undefined)) || (await full)) : undefined;
    const parsed = v && d && !d.albumId ? parseUploadMeta(d.title, d.artists[0]?.name ?? "") : undefined;
    if (v && d) return { song: { id: v, ...d, ...(parsed ?? {}), thumb: `https://i.ytimg.com/vi/${v}/hqdefault.jpg` } };
  } else if (url.host.endsWith("deezer.com") && kind === "track" && id) {
    const d = await dzTrack(id);
    if (d) return { song: d };
  } else if (url.host === "open.spotify.com" && (kind === "track" || kind === "episode") && id) {
    const r = kind === "episode" ? await spEpisode(id) : await spSong(id);
    if (r) return { song: asIs(r) };
  } else if (url.host === "open.spotify.com" && kind === "local") {
    const localPath = url.pathname.replace(/^\/(?:intl-[\w-]+\/)?local\//, "");
    const r = spLocal(localPath);
    if (r) return { song: asIs(r) };
  } else if (url.host === "music.apple.com" && (kind === "song" || url.searchParams.get("i"))) {
    const songId = (kind === "song" ? url.pathname.replace(/\/+$/, "").split("/").pop() : url.searchParams.get("i"))!;
    const [a] = await itunes("lookup", { id: songId, country: url.pathname.match(/^\/([a-z]{2})\//)?.[1] ?? "us" }, true);
    if (a?.trackName) return { song: asIs({ title: a.trackName, artist: a.artistName, album: a.collectionName, secs: Number.isFinite(a.trackTimeMillis) ? Math.round(a.trackTimeMillis / 1000) : undefined, thumb: a.artworkUrl100?.replace("100x100bb", "600x600bb"), explicit: a.trackExplicitness === "explicit" }) };
  } else if (url.host.endsWith("deezer.com") && id) {
    if (kind === "album") return { view: { name: "collection", id: `dz:album:${id}` } };
    if (kind === "playlist") return dzPlaylist(id);
  } else if (url.host === "open.spotify.com" && id && (kind === "playlist" || kind === "album")) {
    const [e, whole] = await Promise.all([embed(`${kind}/${id}`).catch(() => undefined), kind === "playlist" ? import("./spotify").then((m) => m.wholePlaylistMeta(id)) : undefined]); // loaded here: importing spotify.ts up top starts local.ts before store.ts is ready
    const cover = art(e) ?? whole?.cover;
    if (whole?.tracks.length) return { name: e?.name ?? whole.name ?? tr("spotify.defaultPlaylist"), cover, tracks: whole.tracks };
    // Past the embed's 100, the whole playlist from the web player's API; the embed's 100 if that fails.
    const all = e && kind === "playlist" ? await spPlaylist(id).catch((x) => void console.warn("Spotify playlist query failed:", String(x))) : undefined;
    if (all?.length) return { name: e.name, cover, rows: all };
    if (e?.trackList?.length) return { name: e.name, cover, rows: e.trackList.map((t: { uri?: string; title: string; subtitle: string; duration: number }) => ({ title: t.title, artist: t.subtitle, album: kind === "album" ? e.name : undefined, secs: Math.round(t.duration / 1000), id: spotifyId(t.uri) && `sp:${spotifyId(t.uri)}` })), cut: e.trackList.length >= 90 }; // the embed leaves out what isn’t a song, so 100 shows as fewer
    // A private playlist's page is Spotify's "Page not found", the same as a wrong link.
    if (!e && kind === "playlist") throw new Error(tr("import.spotifyPlaylistPrivate"));
  } else if (url.host.endsWith("listenbrainz.org") && kind === "playlist" && id && /^[0-9a-f-]{36}$/i.test(id)) {
    const j = await fetch(`https://api.listenbrainz.org/1/playlist/${id}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(tr("scrobble.lbAnsweredStatus", { status: r.status })))));
    const pl = j?.playlist;
    const rows: CsvTrack[] = (pl?.track ?? []).filter((t: any) => t?.title).map((t: any) => ({
      title: String(t.title),
      artist: String(t.creator ?? ""),
      ...(t.album && { album: String(t.album) }),
      ...(Number.isFinite(t.duration) && t.duration > 0 && { secs: Math.round(t.duration / 1000) }),
    }));
    if (rows.length) return { name: String(pl?.title || tr("scrobble.lbDefaultPlaylist")), rows };
  } else if (url.host === "music.apple.com" && /^(playlist|album)$/.test(kind)) {
    type Link = { title: string };
    const sections: { itemKind: string; items: any[] }[] = script(await page(url.href), "serialized-server-data")?.data?.[0]?.data?.sections ?? [];
    const head = sections[0]?.items?.[0], by = head?.subtitleLinks?.map((l: Link) => l.title).join(", ");
    const rows = sections.filter((s) => s.itemKind === "trackLockup").flatMap((s) => s.items).filter((t) => t?.title).map((t) => ({ title: t.title, artist: t.subtitleLinks?.map((l: Link) => l.title).join(", ") || by || "", album: t.tertiaryLinks?.[0]?.title ?? (kind === "album" ? head?.title : undefined), secs: Number.isFinite(t.duration) ? Math.round(t.duration / 1000) : undefined, thumb: t.artwork?.dictionary?.url?.replace("{w}x{h}bb.{f}", "300x300bb.jpg") }));
    if (rows.length && head?.title) return { name: head.title, cover: head.artwork?.dictionary?.url?.replace("{w}x{h}bb.{f}", "600x600bb.jpg"), rows, cut: kind === "playlist" && rows.length >= 90 };
  }
}

// Music videos come in as their songs (the album's audio, the length lyrics sites know), so the library never changes
// under you afterwards; one with no song stays a video. A song that was there as its video too comes once.
const songsOf = async (ts: Track[], stopped?: () => boolean) => [...new Map((await asSongs(ts, stopped)).map((t) => [t.id, t])).values()];

// A playlist from YouTube or YouTube Music, saved to your Library as a playlist of your own (merged if already imported).
export async function importYouTube(text: string) {
  const list = new URL(text.trim()).searchParams.get("list");
  if (!list) return notify({ text: tr("import.couldntImportLink"), detail: tr("import.pasteYoutubePlaylist") });
  const listId = list.startsWith("VL") ? list : `VL${list}`;
  notify({ text: tr("import.readingPlaylist"), sticky: true });
  try {
    const c = await collection(listId);
    if (!c.tracks.length) return notify({ text: tr("import.couldntImportPlaylistLink"), detail: tr("import.emptyOrPrivate") });
    const songs = await songsOf(c.tracks);
    const had = useLibrary.getState().playlists.find((p) => !p.saved && (p.ytId === listId || p.name === c.title));
    const run = begin("YouTube");
    let id: string, added = songs.length;
    if (had) {
      const fresh = songs.filter((t) => !had.tracks.some((x) => sameSong(x, t)));
      if (fresh.length) addToPlaylist(had.id, fresh);
      if (!had.ytId) setTwin(had.id, { ytId: listId });
      id = had.id;
      added = fresh.length;
    } else {
      id = newPlaylist(songs, undefined, c.title, c.thumb);
      setTwin(id, { ytId: listId });
    }
    run.done(c.title);
    notify({ text: tr("import.imported", { name: c.title }), detail: added ? tc("song", added) : tr("import.alreadyUpToDate"), thumb: c.thumb, action: seeIt({ name: "playlist", id }) });
  } catch (e) {
    notify({ text: tr("import.couldntImportPlaylistLink"), detail: String(e instanceof Error ? e.message : e) });
  }
}

// Your YouTube Music library, signed in with YouTube's TV code: liked songs,
// every playlist (private ones too) and recent plays. Its songs are YouTube Music's own, so nothing needs matching.
// A playlist already here by that id/name only gets the songs it's missing. Cancel takes back the whole run.
// pick: what the connect sheet's list ticked (views.tsx YtConnect); without it, everything comes.
export async function importYouTubeMusic(pick?: { liked: boolean; lists: MyList[] }) {
  if (needAccount()) return; // a guest on the website: asked to sign up before Google, not after the import
  const { auth } = useYtMusic.getState();
  if (!pick) return void useStore.setState({ dialog: { kind: "youtube" } }); // its own sheet: sign in, then choose (views.tsx)
  let stopped = false;
  const say = (text: string, detail?: string) => notify({ text, detail, sticky: true, action: { label: tr("common.cancel"), run: () => (stopped = true) } });
  const brought: string[] = [], seenNew: string[] = [], run = begin("YouTube Music");
  try {
    if (pick?.liked ?? true) {
      say(tr("import.importingLiked"));
      const raw = (await myCollection("VLLM")).tracks;
      for (const t of raw) seenNew.push(`LM:${t.id}`);
      const liked = (await songsOf(raw, () => stopped)).filter((t) => !likedAs(t));
      if (liked.length && !stopped) likeAll(liked, true);
      brought.push(tc("likedSong", liked.length));
    }
    const lists = pick?.lists ?? (await myPlaylists());
    for (const [i, l] of lists.entries()) {
      if (stopped) break;
      say(tr("import.importingPlaylists"), tr("common.ofCount", { done: i + 1, total: lists.length }));
      const c = await myCollection(l.id).catch(() => undefined);
      if (c) for (const t of c.tracks) seenNew.push(`${l.id}:${t.id}`);
      const had = c && useLibrary.getState().playlists.find((p) => !p.saved && (p.ytId === l.id || p.name === c.title));
      const fresh = c ? (await songsOf(c.tracks, () => stopped)).filter((t) => !had?.tracks.some((x) => sameSong(x, t))) : [];
      if (stopped) break;
      if (fresh.length) {
        if (had) {
          addToPlaylist(had.id, fresh);
          if (!had.ytId || !had.from) setTwin(had.id, { ytId: l.id, from: "YouTube Music" });
        } else {
          const nid = newPlaylist(fresh, undefined, c!.title, c!.thumb ?? l.thumb);
          fromYouTube([nid]);
          setTwin(nid, { ytId: l.id });
        }
      } else if (had && !had.ytId) setTwin(had.id, { ytId: l.id });
    }
    if (lists.length && !stopped) brought.push(tc("playlist", lists.length));
    // A TV sign-in (auth) only sees YouTube's watch history, videos and all, so recent plays come over with a cookie only.
    if (!stopped && !auth) {
      say(tr("import.importingRecent"));
      const plays = await myHistory();
      await addPlays(plays), brought.push(tc("play", plays.length));
    }
    if (stopped) return run.back(), notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") });
    if (seenNew.length) {
      try {
        const cur = JSON.parse(localStorage.getItem("ytSeen") ?? "[]");
        const merged = new Set<string>(Array.isArray(cur) ? cur : []);
        for (const k of seenNew) merged.add(k);
        localStorage.setItem("ytSeen", JSON.stringify([...merged]));
      } catch {}
    }
    run.done("YouTube Music Library"), void swapVideos(), notify({ text: tr("import.importedFromYtm"), detail: brought.join(", "), action: seeIt({ name: "library" }) });
  } catch (e) {
    run.done("YouTube Music Library"); // what came before it failed stays, and can be undone
    // YouTube's own reason, when it gave one, says more than the status code.
    const why = (() => { try { return JSON.parse((e as { info?: string }).info ?? "").error.message as string; } catch { return undefined; } })();
    notify({ text: tr("import.couldntImportYtm"), detail: why ?? String(e instanceof Error ? e.message : e) });
  }
}

// Sync Library: while connected, songs liked on YouTube Music (with Likes Both Ways on) and songs added to the
// playlists you brought from it (matched by id or name) come over on launch and every half hour. Only what's new since
// the last look: a list's first look just notes what's there, and a song you took out here stays out.
// ponytail: additions only; a song taken out on YouTube stays here until you take it out too.
export async function syncYouTubeMusic() {
  if (!ytOn("sync") || ytOn("separate")) return; // kept separate: it's read live in Library instead
  if (!useLibrary.persist.hasHydrated()) await new Promise((r) => useLibrary.persist.onFinishHydration(r));
  const safeArr = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const safePut = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
  const seen = new Set<string>(safeArr("ytSeen")), looked = new Set([...seen].map((k) => k.split(":")[0]));
  const fresh = (key: string, ts: Track[]) => ts.filter((t) => { const k = `${key}:${t.id}`, is = !seen.has(k); seen.add(k); return is && looked.has(key); }); // a list's first look only notes
  if (ytOn("likes")) { const liked = (await songsOf(fresh("LM", (await myCollection("VLLM")).tracks))).filter((t) => !likedAs(t)); if (liked.length) likeAll(liked, true); }
  const mine = useLibrary.getState().playlists.filter((p) => p.from === "YouTube Music" && !p.saved);
  if (mine.length) for (const l of await myPlaylists()) {
    const had = mine.find((p) => (p.ytId ? p.ytId === l.id : p.name === l.title)), c = had && (await myCollection(l.id).catch(() => undefined));
    if (had && !had.ytId) setTwin(had.id, { ytId: l.id });
    const add = c ? (await songsOf(fresh(l.id, c.tracks))).filter((t) => !had.tracks.some((x) => sameSong(x, t))) : [];
    if (add.length) addToPlaylist(had!.id, add);
  }
  safePut("ytSeen", JSON.stringify([...seen]));
  void swapVideos();
}
if (typeof window !== "undefined") {
  const sync = () => void syncYouTubeMusic().catch((e) => console.warn("YouTube Music sync:", e));
  setTimeout(() => (sync(), setInterval(sync, 30 * 60_000)), 20_000);
}

// Playlists brought from YouTube Music say so, in their subtitle and under Library's YouTube Music chip.
const fromYouTube = (ids: string[]) => useLibrary.setState((s) => ({ playlists: s.playlists.map((p) => (ids.includes(p.id) && !p.from ? { ...p, from: "YouTube Music" as const } : p)) }));

// Music videos already in your library become their songs, each looked at once (an import swaps new ones as they come),
// and playlists from YouTube Music imports before playlists kept where they came from get their tag. Only YouTube's own
// videos (an 11-character id and no album): a Spotify or CSV song is found when it plays. A song you already have
// takes its video's place once, so nothing is in a list twice. Only videos with no song are remembered, so one imported again swaps again.
// ponytail: a search that failed counts as no song; forget "noSongs" to retry.
export async function swapVideos() {
  if (!useImports.persist.hasHydrated()) await new Promise((r) => useImports.persist.onFinishHydration(r));
  fromYouTube(useImports.getState().runs.filter((r) => r.from === "YouTube Music").flatMap((r) => r.playlists));
  const l = useLibrary.getState(), all = [...l.liked, ...l.playlists.flatMap((p) => p.tracks), ...useStore.getState().queue, ...useHistory.getState().recent];
  // A video titled only in invisible characters (some uploaders do it; imports call it "Untitled") takes the name of
  // the song YouTube heard in it, and keeps its own sound. Uploaded by someone else, it's their remix of it
  // (Jme's "Break It Off" on his ManBetterKnow channel), credited to them first.
  // ponytail: a channel name, not the artist it belongs to (ManBetterKnow, not Jme): YouTube doesn't link them.
  // "heardFix": once, songs named before the uploader was credited (their name and artist are the song heard).
  // "ownerFix": once, videos looked at before a channel named after an artist counted as theirs are looked at again.
  const safeArr = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  const safePut = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
  try { if (!localStorage.getItem("ownerFix")) localStorage.removeItem("noSongs"), localStorage.setItem("ownerFix", "1"); } catch {}
  const seen = new Set<string>(safeArr("noSongs"));
  const fix = (() => { try { return localStorage.getItem("heardFix"); } catch { return "1"; } })() ? [] : all.filter((t) => !t.file && !t.albumId && t.artists.length === 1 && seen.has(t.id));
  const blank = [...new Map([...all.filter((t) => !t.file && !names[t.id] && (t.title === "Untitled" || !visible(t.title ?? ""))), ...fix].map((t) => [t.id, t])).values()];
  // With no song heard: the uploader's one song (credited to them) of the same length (to the second), else the description's first line
  // if it reads like a name, else the day it came out ("Untitled · 5 Aug 2026"), as Jme's nameless drops have nothing else.
  // ponytail: a short first line is taken as the name, even one like "slowed + reverb by …"; Edit Song Info fixes it.
  const name = async (t: Track): Promise<Partial<Track> | undefined> => {
    const { heard: h, by, date, about } = await aboutVideo(t.id);
    if (h) {
      if (fix.includes(t) && !(h.title === t.title && h.artist === t.artists[0].name)) return;
      const theirs = h.by && h.by !== h.artist;
      return { title: theirs ? `${h.title} (Remix)` : h.title, artists: theirs ? [{ name: h.by }, { name: h.artist }] : [{ name: h.artist }] };
    }
    if (fix.includes(t)) return;
    const secs = parseSecs(t.duration), same = secs && by ? (await searchKind(by, "song").catch(() => [])).filter((s) => s.artists.some((a) => a.name.toLowerCase() === by.toLowerCase()) && Math.abs((parseSecs(s.duration) ?? -9) - secs) <= 1) : [];
    if (same.length === 1) return { title: same[0].title, artists: same[0].artists };
    const line = about.split("\n")[0].trim();
    if (line && line.length <= 60 && !/https?:|www\.|@|#/.test(line)) return { title: line };
    const day = new Date(/[A-Z][a-z]{2} \d{1,2}, \d{4}/.exec(date)?.[0] ?? NaN);
    if (!isNaN(+day)) return { title: `Untitled · ${day.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` };
  };
  const heard = (await pool(blank, (t) => name(t).then((p) => p && ([t.id, p] as [string, Partial<Track>]), () => undefined), () => {})).filter((x): x is [string, Partial<Track>] => !!x);
  heard.forEach(([id, p]) => (seen.add(id), nameVideo(id, p.title!))), heard.length && patchAll(new Map(heard)), safePut("heardFix", "1");
  const vids = [...new Map(all.filter((t) => !t.albumId && !t.file && /^[\w-]{11}$/.test(t.id) && !seen.has(t.id)).map((t) => [t.id, t])).values()];
  if (!vids.length) return;
  const songs = await asSongs(vids), swap = new Map<string, Partial<Track>>();
  songs.forEach(({ at: _, ...s }, i) => s.id !== vids[i].id && swap.set(vids[i].id, s));
  // The runs that brought them follow the new ids, so Undo and Remove Music still find them.
  const to = new Set([...swap.values()].map((s) => s.id)), once = (ts: Track[]) => ts.filter((t, i) => !to.has(t.id) || ts.findIndex((x) => x.id === t.id) === i);
  if (swap.size) patchAll(swap), useLibrary.setState((st) => ({ liked: once(st.liked), playlists: st.playlists.map((p) => ({ ...p, tracks: once(p.tracks) })) })), useImports.setState((st) => ({ runs: st.runs.map((r) => ({ ...r, liked: r.liked.map((id) => swap.get(id)?.id ?? id) })) }));
  if (typeof navigator === "undefined" || navigator.onLine) safePut("noSongs", JSON.stringify([...seen, ...vids.filter((t) => !swap.has(t.id)).map((t) => t.id)]));
  try { localStorage.removeItem("swapped"); localStorage.removeItem("noSong"); } catch {}
}

function addOrMergePlaylist(name: string, tracks: Track[], cover?: string) {
  const had = useLibrary.getState().playlists.find((p) => p.name === name && !p.saved);
  if (!had) return newPlaylist(tracks, undefined, name, cover);
  const fresh = tracks.filter((t) => !had.tracks.some((x) => sameSong(x, t)));
  if (fresh.length) addToPlaylist(had.id, fresh);
  return had.id;
}

// Everything in someone's Deezer library, from their profile link. Its songs come over as they are.
async function deezerProfile(id: string) {
  let stopped = false;
  const say = (text: string, detail?: string) => notify({ text, detail, sticky: true, action: { label: tr("common.cancel"), run: () => (stopped = true) } });
  say(tr("import.readingDeezer"));
  const { liked, lists, albums, artists } = await dzProfile(id, (i, n) => say(tr("import.importingPlaylists"), tr("common.ofCount", { done: i, total: n })), () => stopped);
  if (stopped) return notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") });
  if (!liked.length && !lists.length && !albums.length && !artists.length) return notify({ text: tr("import.nothingToImport"), detail: tr("import.deezerPrivate") });
  const brought: string[] = [], run = begin("Deezer");
  if (liked.length) likeAll(liked, true), brought.push(tc("likedSong", liked.length));
  for (const l of lists) addOrMergePlaylist(l.name, l.tracks, l.cover);
  if (lists.length) brought.push(tc("playlist", lists.length));
  await import("./spotify").then((m) => m.bringOver("Deezer", albums, artists, brought, run)); // loaded here, as in readLink
}

// Someone's SoundCloud likes and playlists, from their profile link. The songs come over as they are.
async function soundcloudProfile(user: { id: number; name: string }) {
  let stopped = false;
  const say = (text: string, detail?: string) => notify({ text, detail, sticky: true, action: { label: tr("common.cancel"), run: () => (stopped = true) } });
  say(tr("import.readingSoundcloud"));
  const { liked, lists } = await scProfile(user.id, () => stopped);
  if (stopped) return notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") });
  if (!liked.length && !lists.length) return notify({ text: tr("import.nothingToImport"), detail: tr("import.soundcloudEmpty", { name: user.name }) });
  const brought: string[] = [], run = begin("SoundCloud");
  if (liked.length) likeAll(liked, true), brought.push(tc("likedSong", liked.length));
  let addedLists = 0;
  for (const [i, l] of lists.entries()) {
    if (stopped) break;
    say(tr("import.importingPlaylists"), tr("common.ofCount", { done: i + 1, total: lists.length }));
    const p = await scPlaylist(l).catch(() => undefined);
    if (p?.tracks.length) addOrMergePlaylist(p.name, p.tracks, p.cover), addedLists++;
  }
  if (stopped) return run.back(), notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") });
  if (addedLists) brought.push(tc("playlist", addedLists));
  run.done("SoundCloud Library"), notify({ text: tr("import.importedFromSoundcloud"), detail: brought.join(", "), action: seeIt({ name: "library" }) });
}

// Where a link is from, for Past Imports.
export const service = (link: string) => ([[/spotify/, "Spotify"], [/apple/, "Apple Music"], [/deezer/, "Deezer"], [/listenbrainz/, "ListenBrainz"], [/music\.youtube/, "YouTube Music"], [/youtu/, "YouTube"], [/soundcloud/, "SoundCloud"]] as const).find(([r]) => r.test(link))?.[1] ?? "Link";
// read: what Search already read from the link (or the error it got), so it isn't read twice.
export async function importLink(text: string, read?: Linked | Error) {
  if (needAccount()) return;
  notify({ text: tr("import.readingLink"), sticky: true });
  try {
    let target = text.trim();
    if (/^https:\/\/(spotify\.link|link\.deezer\.com|deezer\.page\.link)\//.test(target)) {
      const r = await fetch(target, { headers: UA });
      target = finalUrl(r);
    }
    if (/open\.spotify\.com\/(?:intl-[\w-]+\/)?user\/[^/?#]+/i.test(target) || /^spotify:user:/i.test(target)) {
      const p = await (await import("./spotify")).connectProfile(target);
      useStore.setState({ toast: undefined, dialog: { kind: "spotify" } });
      notify({ text: tr("import.connectedProfile", { name: p.name }), detail: tc("publicPlaylist", p.playlists.length) });
      return;
    }
    const me = target.match(/deezer\.com\/(?:[\w-]+\/)?profile\/(\d+)/)?.[1];
    if (me) return await deezerProfile(me);
    if (/soundcloud\.com\//.test(target) && !read) {
      const r = await scResolve(target);
      if (r && "user" in r) return await soundcloudProfile(r.user);
      read = r;
    }
    if (read instanceof Error) throw read;
    const got = read ?? (await readLink(text));
    if (!got) return notify({ text: tr("import.couldntOpenLink"), detail: tr("import.couldntOpenLinkDetail") });
    if ("view" in got) return useStore.setState({ toast: undefined }), open(got.view);
    if ("song" in got) return useStore.setState({ toast: undefined }), play([got.song], 0), covers([got.song], "now");
    const run = begin(service(text)), id = "tracks" in got ? newPlaylist(got.tracks, undefined, got.name, got.cover) : importRows(got.name, got.rows, got.cover)!;
    run.done(got.name);
    if ("tracks" in got) open({ name: "playlist", id });
    // ponytail: signed out (or someone else's) Spotify shows a playlist's first 100 songs; a CSV brings the rest.
    if ("cut" in got && got.cut) {
      const keys = /Mac/.test(navigator.userAgent) ? "⌘A, ⌘C" : "Ctrl+A, Ctrl+C";
      useStore.setState((s) => ({ toast: s.toast?.text === tr("import.imported", { name: got.name }) ? { ...s.toast, detail: tr("import.first100Detail", { keys }) } : s.toast }));
    }
    return id;
  } catch (e) {
    const wait = (e as { retryAt?: string })?.retryAt;
    const m = String(e instanceof Error ? e.message : e);
    notify(wait ? { text: tr("spotify.askedToWait"), detail: tr("import.tryAgainAt", { time: wait }) } : { text: tr("import.couldntImportLink"), detail: m });
  }
}

// A song as the list has it, found on YouTube the first time it's played (deezer.ts youtubeId), as Mixtape
// does, so a list of any length comes over at once.
const asIs = (r: CsvTrack): Track => ({
  id: r.id ?? `csv:${squash(norm(r.title))}:${squash(norm(rowArtists(r.artist).join(" ")))}${r.secs ? `:${r.secs}` : ""}`,
  title: r.title,
  artists: rowArtists(r.artist).map((name) => ({ name })),
  album: r.album ?? "",
  ...(r.thumb && { thumb: r.thumb }),
  ...(r.secs && { duration: length(r.secs) }),
  ...(r.explicit && { explicit: true as const }),
  ...(r.isrc && { isrc: r.isrc }),
  ...(r.local && { local: true as const }),
});
export const rowsToTracks = (rows: CsvTrack[]): Track[] => rows.map(asIs);
// Rows into a new playlist, or with liked into Liked Songs (cover is then only the toast's). Covers for songs
// without one come in after.
// Songs already there (same playlist name, or liked) are skipped, so the same file twice adds nothing.
export function importRows(name: string, rows: CsvTrack[], cover?: string, liked = false) {
  const l = useLibrary.getState(), had = liked ? undefined : l.playlists.find((p) => p.name === name && !p.saved);
  const tracks = rows.map(asIs).filter((t) => !(liked ? l.liked : had?.tracks ?? []).some((x) => sameSong(x, t)));
  const display = liked ? tr("app.likedSongs") : name;
  if (!tracks.length) return notify({ text: tr("import.alreadyInLibrary"), detail: display, action: seeIt({ name: "playlist", id: had?.id ?? "liked" }) }), had?.id;
  if (liked) likeAll(tracks, true);
  else if (had) addToPlaylist(had.id, tracks);
  const id = liked ? undefined : had?.id ?? newPlaylist(tracks, undefined, name, cover);
  notify({ text: tr("import.imported", { name: display }), detail: tc("song", tracks.length), thumb: cover ?? tracks.find((t) => t.thumb)?.thumb, action: seeIt({ name: "playlist", id: id ?? "liked" }), undo: id && !had ? () => (useLibrary.setState((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) })), useStore.setState({ toast: undefined })) : undefined });
  void covers(tracks);
  return id;
}

export function demo() {
  const rows = parsePlaylistCsv(
    [
      `Track Name,Artist Name(s),Album Name,Duration (ms),ISRC`,
      `"The Less I Know, The Better",Tame Impala,Currents,216000,AUUM71500303`,
      `!ce Cream Sped Up,Ysl Pierre,Album,120000,`,
      `Blame (feat. John Newman) - Extended Version,Calvin Harris;John Newman,Motion,329000,`,
      `2019 (justbars rmx),Pashanim,Single,104000,`,
      `WIEN LEBT,mon€;paqay,wienbra,115000,`,
      `Навернопотомучто,Vremya i Steklo,Album,204000,`,
      `Boss Orange feat. RB030 (Bonus),Pashanim;RB030,Album,150000,`,
      `Verstappen Garten,Akh;Can;keyblade;Tony Hilfiger,Single,130000,`,
      `Popular - TikTok Remix,TommyMuzzic;ZeddMusique,Single,150000,`,
    ].join("\n"),
  );
  const t = (title: string, artist: string, duration = "3:00"): Track => ({ id: title, title, artists: [{ name: artist }], duration });
  const ok = (c: boolean, what: string) => { if (!c) throw new Error(what); };
  ok(rows.length === 9 && rows[0].title === "The Less I Know, The Better" && rows[0].secs === 216 && rows[0].isrc === "AUUM71500303", "csv");
  ok(bareTitle(rows[6].title) === "Boss Orange", "bareTitle");
  ok(["spotify:track:4cOdK2wGLETKBW3PvgPWqT", "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"].every((u) => spotifyId(u) === "4cOdK2wGLETKBW3PvgPWqT") && !spotifyId("abc"), "spotify id");
  ok(!best(rows[1], [t("Tyga - Ice Cream (Official Music Video)", "Tyga")]), "rejects the wrong Ice Cream");
  ok(JSON.stringify(spLocal("SEREBRO/Mi+Mi+Mi/Mi+Mi+Mi/195")) === JSON.stringify({ title: "Mi Mi Mi", artist: "SEREBRO", album: "Mi Mi Mi", secs: 195, id: "sp:spotify:local:SEREBRO:Mi+Mi+Mi:Mi+Mi+Mi:195", local: true }) && spLocal("//SEREBRO+-+%D0%9C%D0%B8/12")?.artist === "SEREBRO", "a pasted file of your own");
  ok(!!best(rows[2], [t("Blame (feat. John Newman)", "Calvin Harris", "3:32")]), "Blame");
  ok(!!best(rows[3], [t("Pashanim - 2019 (justbars rmx)", "Pashanim Nulldreinull", "1:44")]), "2019");
  ok(!!best(rows[4], [t("WIEN LEBT", "mon€ - Topic", "1:55")]), "WIEN LEBT");
  ok(!!best(rows[5], [t("Время и Стекло - Навернопотомучто", "Время и Стекло", "3:24")]), "Cyrillic");
  ok(!!best(rows[7], [t("Verstappen Garten", "keyblade", "2:10")]), "collab");
  ok(!!best(rows[8], [t("Popular", "TommyMuzzic - Topic", "2:31")]), "upload with a shorter title");
  ok(!best(rows[8], [t("Popular", "The Weeknd", "3:35")]), "same name, other artist");
  ok(!best({ title: "Love Me Like You Do", artist: "Ellie Goulding" }, [t("Love", "Ellie Goulding")]), "a shorter title that's another song");
  ok(best({ title: "ОТПУСТИ МЕНЯ slowed", artist: "SEREBRO", secs: 259 }, [t("ОТПУСТИ МЕНЯ", "SEREBRO - Topic", "3:48"), t("serebro - отпусти меня (slowed)", "vstan", "4:58"), t("SEREBRO - ОТПУСТИ МЕНЯ (slowed & reverb)", "Midnight beats", "4:20"), t("Отпусти меня (sped up)", "SEREBRO", "3:00")])?.duration === "4:20", "slowed isn't the official song");
  ok(!!best({ title: "Save Your Tears (Remix) (with Ariana Grande)", artist: "The Weeknd;Ariana Grande" }, [t("Save Your Tears", "The Weeknd")]), "the original for a remix");
  ok(!best({ title: "I Love It", artist: "Icona Pop", secs: 157 }, [t("I Love It (Originally Performed By Icona Pop) [Karaoke Version]", "Sing King", "2:37")]), "karaoke-only comes up unavailable");
  ok(!best({ title: "Some Long Viral Sound Title", artist: "Someone", secs: 120 }, [t("Some Long Viral Sound Title", "Random Channel", "2:00")]), "no artist, no match, whatever the length");
  ok(rowArtists("Tyler, The Creator;Kali Uchis").join("|") === "Tyler, The Creator|Kali Uchis" && rowArtists("Drake, 21 Savage & Future").length === 3 && rowArtists("Earth, Wind & Fire featuring The Emotions").join("|") === "Earth, Wind & Fire|The Emotions", "bands with a comma stay one artist");
  return "ok";
}

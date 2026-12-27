import { fetch, itunes } from "./http";
import { ThumbsDown, ThumbsUp, Undo2 } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { findSong, latin, rowOf, versions, wanted } from "./import";
import { t as tr } from "./i18n";
import { heard } from "./recognize";
import { safeJson, safeLsSet } from "./storage";
import { notify, patch, patchAll, replay } from "./store";
import { credits, details, featured, isCompilationAlbum, keepNames, nameOf, parseSecs, stripVersion, useNames, type Artist, type Collection, type Track } from "./yt";
export { isCompilationAlbum };

// Albums saved from Deezer (when artist pages came from there) still open from it, as in Mixtape. A song
// from here only goes to YouTube when it's played (youtubeId).
// Calls go out ~9 a second, under Deezer's 50 per 5 s; the same call within a minute is answered from
// memory (or waits on the one already out), and one turned away for the quota goes again a little later.
let slot = 0;
const cache = new Map<string, { at: number; body: Promise<any> }>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// lang: the language to ask in; Deezer titles a song in it where the label gave one (see released). It puts
// some artists' names in it too ("Калвин Харрис"), so by default no language is asked for: left out, a
// browser would send its own.
// soon: a cover on screen, which goes in its own line rather than behind an artist page's album lists
// (a burst over the quota is turned away and goes again).
let soonSlot = 0;
async function get(path: string, tries = 0, lang = "*", soon = false): Promise<any> {
  const key = `${lang} ${path}`, hit = cache.get(key);
  if (!hit || Date.now() - hit.at > 60_000) {
    if (cache.size >= 240) cache.clear();
    const wait = Math.max(0, (soon ? soonSlot : slot) - Date.now());
    if (soon) soonSlot = Date.now() + wait + 110;
    else slot = Date.now() + wait + 110;
    cache.set(key, { at: Date.now(), body: sleep(wait).then(() => fetch(`https://api.deezer.com/${path}`, { headers: { "accept-language": lang } })).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Deezer ${r.status}`)))) });
  }
  const data = await cache.get(key)!.body.catch((e) => (cache.delete(key), Promise.reject(e)));
  if (!data?.error) return data;
  cache.delete(key);
  // Deezer answers errors with a 200: code 4 is the quota, 700 is busy. Anything else fails the same again.
  const { code, message = "" } = data.error;
  if ((code === 4 || code === 700 || /quota/i.test(message)) && tries < 3) return sleep(2 ** tries * 700 + Math.random() * 300).then(() => get(path, tries + 1, lang, soon));
  throw new Error(message || tr("deezer.noAnswer"));
}

type DzArtist = { id: number; name: string };
type DzAlbum = { id: number; title: string; cover_xl?: string; release_date?: string; record_type?: string; artist?: DzArtist; contributors?: DzArtist[] };
type DzTrack = { id: number; title: string; duration?: number; rank?: number; explicit_lyrics?: boolean; isrc?: string; artist: DzArtist; album?: DzAlbum; contributors?: DzArtist[] };

export const isDeezer = (id: string) => id.startsWith("dz:");
const who = (a: DzArtist): Artist => ({ id: `dz:artist:${a.id}`, name: nameOf(a.name, `dz:artist:${a.id}`) });
export const length = (s = 0) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const toTrack = (t: DzTrack, album = t.album): Track => ({
  id: `dz:${t.id}`,
  title: t.title,
  artists: (t.contributors?.length ? t.contributors : [t.artist]).map(who),
  album: album?.title ?? "",
  ...(album && { albumId: `dz:album:${album.id}`, thumb: album.cover_xl }),
  duration: length(t.duration),
  ...(t.explicit_lyrics && { explicit: true as const }),
  ...(t.isrc && { isrc: t.isrc }),
});
export const trackById = async (id: string): Promise<Track | undefined> => {
  const d = await get(`track/${id}`).catch(() => undefined);
  return d?.title ? toTrack(d) : undefined;
};
const KIND: Record<string, string> = { album: "Album", ep: "EP", single: "Single", compile: "Compilation" };

// One of each song, the explicit version where there are both.
function explicitFirst(tracks: DzTrack[]) {
  const best = new Map<string, DzTrack>();
  for (const t of tracks) {
    const key = `${t.title}|${t.artist?.name}`.toLowerCase(), had = best.get(key);
    if (!had || (!had.explicit_lyrics && t.explicit_lyrics)) best.set(key, t);
  }
  return [...best.values()];
}

// An artist's ten most played songs, as Mixtape's artist pages have them: ranked by streams rather than
// YouTube views. Deezer's own top is its plays of late, so its 100 are ranked again by its all-time score,
// which comes close to Spotify's Popular (8 of ANNA ASTI's 10). The artist is the one with this exact name
// and the most fans. Labels give Russian songs a
// Latin title for every other language, so asked in Russian they come back as released ("Лампочки", not
// "Lampochki"); other songs read the same either way.
// ponytail: Russian only; other scripts' originals need Apple Music (it keeps them whatever the country).
const bare = (s: string) => latin(s).replace(/[^\p{L}\p{N}]+/gu, "");
// A list of songs titled as released, by artists named as they name themselves.
async function released(path: string): Promise<DzTrack[]> {
  const [rows, ru] = await Promise.all([get(path), get(path, 0, "ru").catch(() => undefined)]);
  const titles = new Map<number, DzTrack>((ru?.data ?? []).map((t: DzTrack) => [t.id, t]));
  return ((rows.data ?? []) as DzTrack[]).map((t) => ({ ...t, title: titles.get(t.id)?.title ?? t.title, album: titles.get(t.id)?.album ?? t.album }));
}
// Titles come back as soon as the top is in, and covers (with album lists to read) after, as albums.
export async function topSongs(name: string): Promise<{ songs: Track[]; all: Track[]; albums: Promise<{ songs: Track[]; releaseTitles: string[] }> }> {
  const found = ((await get(`search/artist?q=${encodeURIComponent(name)}&limit=25`)).data ?? []) as (DzArtist & { nb_fan?: number })[];
  const a = found.filter((x) => bare(x.name) === bare(name)).sort((x, y) => (y.nb_fan ?? 0) - (x.nb_fan ?? 0))[0];
  if (!a) return { songs: [], all: [], albums: Promise.resolve({ songs: [], releaseTitles: [] }) };
  const albumsOf = get(`artist/${a.id}/albums?limit=100`).then(
    (r): DzAlbum[] => (r.data ?? []).filter((x: DzAlbum) => x.record_type === "album").reverse(),
    () => [] as DzAlbum[],
  );
  const ranked = explicitFirst((await released(`artist/${a.id}/top?limit=100`)).sort((x, y) => (y.rank ?? 0) - (x.rank ?? 0)));
  const top = ranked.slice(0, 10);
  const all = ranked.map((t) => featured(toTrack(t)));
  // Like Spotify, a single that later made an album shows that album (its first, if several).
  const albums = albumsOf
    .then(async (albums) => {
      const lists = await Promise.all(albums.map((al) => get(`album/${al.id}/tracks?limit=100`, 0, "ru").then((r): DzTrack[] => r.data ?? [], () => [])));
      const on = new Map<string, DzAlbum>();
      lists.forEach((ts, i) => ts.forEach((t) => on.has(t.title.toLowerCase()) || on.set(t.title.toLowerCase(), albums[i])));
      // Reuse these tracklists for Vault, including deeper cuts outside the top 100.
      const releaseTitles = [...new Set([...on.keys(), ...ranked.map(t => t.title.toLowerCase())])];
      return { songs: top.map((t) => toTrack(t, on.get(t.title.toLowerCase()))), releaseTitles };
    })
    .catch(() => ({ songs: top.map((t) => toTrack(t)), releaseTitles: ranked.map(t => t.title) }));
  return { songs: top.map((t) => ({ ...toTrack(t), album: "", albumId: undefined, thumb: undefined })), all, albums };
}

export async function featuringSongs(name: string): Promise<Track[]> {
  const rows = await released(`search/track?q=${encodeURIComponent(`feat. ${name}`)}&limit=50`).catch((): DzTrack[] => []);
  return explicitFirst(rows).map((t) => featured(toTrack(t)));
}

// Its songs name only the lead artist; withGuests adds the rest.
export async function album(id: string): Promise<Collection> {
  const n = id.slice(9);
  const [a, list] = await Promise.all([get(`album/${n}`) as Promise<DzAlbum & { duration?: number }>, get(`album/${n}/tracks?limit=100`).then((r): DzTrack[] => r.data ?? [])]);
  const tracks = explicitFirst(list).map((t) => toTrack(t, a));
  const mins = Math.round((a.duration ?? 0) / 60);
  return {
    title: a.title,
    by: (a.contributors?.length ? a.contributors : a.artist ? [a.artist] : []).map(who),
    kind: KIND[a.record_type ?? ""],
    meta: [a.release_date?.slice(0, 4), `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`, mins ? `${mins} min` : ""].filter((x): x is string => !!x),
    thumb: a.cover_xl,
    tracks,
  };
}

// A playlist from a link: all its songs, 100 to a call, imported as they are (each finds its YouTube copy when played).
export async function playlist(id: string) {
  const p = await get(`playlist/${id}`), list: DzTrack[] = [];
  for (let i = 0; i < p.nb_tracks; i += 100) list.push(...((await get(`playlist/${id}/tracks?index=${i}&limit=100`)).data ?? []));
  return { name: p.title as string, cover: p.picture_xl as string | undefined, tracks: list.map((t) => toTrack(t)) };
}

// Someone's library from their profile link (deezer.com/profile/…): favourite songs, playlists (Loved Tracks
// is the favourites again, so it's left out), saved albums and followed artists. A private one gives none.
const every = async <T,>(path: string): Promise<T[]> => {
  const out: T[] = [];
  for (let i = 0, total = 1; i < total; i += 100) {
    const r = await get(`${path}${path.includes("?") ? "&" : "?"}index=${i}&limit=100`);
    out.push(...(r.data ?? [])), (total = r.total ?? 0);
    if (!r.data?.length) break;
  }
  return out;
};
export async function profile(id: string, onProgress?: (done: number, total: number) => void, stopped = () => false) {
  const [liked, lists, albums, artists] = await Promise.all([every<DzTrack>(`user/${id}/tracks`), every<{ id: number; title: string; picture_xl?: string; is_loved_track?: boolean }>(`user/${id}/playlists`), every<DzAlbum>(`user/${id}/albums`), every<DzArtist>(`user/${id}/artists`)]);
  const playlists: { name: string; cover?: string; tracks: Track[] }[] = [];
  const own = lists.filter((l) => !l.is_loved_track);
  for (let i = 0; i < own.length && !stopped(); i++) {
    const l = own[i];
    onProgress?.(i + 1, own.length);
    const tracks = await every<DzTrack>(`playlist/${l.id}/tracks`).then((ts) => ts.map((t) => toTrack(t)), () => []);
    if (tracks.length) playlists.push({ name: l.title, cover: l.picture_xl, tracks });
  }
  return { liked: liked.map((t) => toTrack(t)), lists: playlists, albums: albums.map((a) => ({ name: a.title, by: a.artist?.name ?? "" })), artists: artists.map((a) => a.name) };
}

// An album's songs with their guests, from each song's own entry, as in Mixtape. One request a song, so
// the page shows the album first and these a moment later; a song with no guests, or one that fails,
// stays as it was.
export const withGuests = (tracks: Track[]) =>
  Promise.all(tracks.map((t) => (isDeezer(t.id) ? get(`track/${t.id.slice(3)}`).then((d: DzTrack) => (d.contributors && d.contributors.length > 1 ? { ...t, artists: d.contributors.map(who) } : t), () => t) : t)));

// A song from Deezer, Spotify or a CSV plays from its copy on YouTube, found the first time it's played or
// queued up next, and remembered; one without a cover takes the copy's. Any song can be pinned to another
// version (Wrong Version…).
const found: Record<string, string> = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("youtubeIds") : null, {});
const finding = new Map<string, Promise<string>>();
const keep = (id: string, yt: string) => ((found[id] = yt), safeLsSet("youtubeIds", JSON.stringify(found)));
// The YouTube song an imported one was found as, if it has been.
export const known = (id: string): string | undefined => found[id];
// The recording a song plays: its YouTube upload once found, else itself (a file of yours is its own). What
// per-recording things are kept under (lyrics, timings, where the sound starts), so a song saved twice shares them.
export const recording = (t: Track) => (t.file ? t.id : (found[t.id] ?? t.id));
export const foundWhenPlayed = (id: string) => /^(dz|sp|csv|sc):/.test(id);
// A song from your files is looked up the same way, for its radio.
export function youtubeId(t: Track): Promise<string> {
  if (!t.thumb || isCompilationAlbum(t.album)) covers([t], "now");
  if (!(foundWhenPlayed(t.id) || t.file) || found[t.id]) return Promise.resolve(found[t.id] ?? t.id);
  if (!finding.has(t.id))
    finding.set(
      t.id,
      // A file is heard, then looked for as what it is: first if it has no artist (its name could be any
      // song), else only when its tags don't find it.
      (t.file && !t.artists.length ? hear(t).then((hit) => hit ?? findSong(rowOf(t))) : findSong(rowOf(t)).then((hit) => hit ?? (t.file ? hear(t) : undefined)))
        .then((hit) => (hit ? (keep(t.id, hit.id), !t.thumb && !t.file && hit.thumb && patch(t.id, { thumb: hit.thumb }), hit.id) : Promise.reject(new Error(tr("deezer.couldntFindYoutube", { title: t.title })))))
        .finally(() => finding.delete(t.id)),
    );
  return finding.get(t.id)!;
}
const hear = (t: Track) => heard(t.file!, { title: t.title, artist: t.artists.map((a) => a.name).join(", "), feat: "", album: t.album ?? "" }).then((f) => f && findSong({ ...rowOf(t), title: f.edit.title, artist: [f.edit.artist, f.edit.feat].filter(Boolean).join(", "), album: f.edit.album, isrc: f.edit.isrc }), () => undefined);
// A version you pick (Wrong Version…) is pinned and synced (account.ts version:<id>), so every computer plays
// it; the ones you turned down are passed over by Try Another. As in Mixtape, the song keeps its own details, so
// its searches always look for it and never drift to whatever the last copy was. Mixtape §4.
type Version = { id: string; no?: string[] };
export const useVersions = create<{ songs: Record<string, Version> }>()(persist(() => ({ songs: {} }), { name: "versions" }));
useVersions.subscribe((s, was) => {
  for (const id of new Set([...Object.keys(s.songs), ...Object.keys(was.songs)])) {
    const v = s.songs[id]?.id;
    if (v !== was.songs[id]?.id) (v ? keep(id, v) : findAgain([id])), replay(id);
  }
});
// YouTube songs an earlier Wrong Version renamed to the copy they played; each gets its own details back from
// YouTube the next time it's looked for.
const renamed = new Set<string>(safeJson<string[] | null>(typeof localStorage !== "undefined" ? localStorage.getItem("renamed") : null, null) ?? Object.keys(useVersions.getState().songs).filter((id) => !foundWhenPlayed(id)));
safeLsSet("renamed", JSON.stringify([...renamed]));
// Once: copies turned down while searches drifted to other songs are forgotten, so the song's own come back.
if (typeof localStorage !== "undefined" && localStorage.getItem("unrejected") !== "1") safeLsSet("unrejected", "1"), useVersions.setState((s) => ({ songs: Object.fromEntries(Object.entries(s.songs).map(([k, v]) => [k, { id: v.id }])) }));
// Once: copies found before unverified channels stopped counting as the artist's own (a fake "Drake - Topic") are
// looked for again; the versions you picked stay.
if (typeof localStorage !== "undefined" && localStorage.getItem("strangers") !== "1") {
  for (const k of Object.keys(found)) delete found[k];
  for (const [k, v] of Object.entries(useVersions.getState().songs)) found[k] = v.id;
  safeLsSet("youtubeIds", JSON.stringify(found)), safeLsSet("strangers", "1");
}
async function own(t: Track) {
  const d = renamed.has(t.id) ? await details(t.id).catch(() => undefined) : undefined;
  if (!d?.title) return t;
  renamed.delete(t.id), safeLsSet("renamed", JSON.stringify([...renamed]));
  const p = { title: d.title, artists: d.artists, album: d.album, albumId: d.albumId, duration: d.duration ?? t.duration };
  patch(t.id, p);
  return { ...t, ...p };
}
const use = (t: Track, id: string, no?: string[]) => useVersions.setState((s) => ({ songs: { ...s.songs, [t.id]: { id, no } } }));
const ruledOut = (no: string[]) => [...new Set(no)].filter((x) => !foundWhenPlayed(x));
export function pin(t: Track, v: Track) {
  const was = found[t.id] ?? t.id, no = useVersions.getState().songs[t.id]?.no ?? [];
  if (v.id === was) return;
  use(t, v.id, ruledOut([...no, was]).filter((x) => x !== v.id));
  notify({ text: tr("deezer.rightVersion"), detail: `${v.title} · ${v.artists.map((a) => a.name).join(", ")}`, thumb: v.thumb, sticky: true, actions: [...(foundWhenPlayed(was) ? [] : [{ label: tr("deezer.goBackEarlier"), icon: Undo2, run: () => back(t, was) }]), { label: tr("deezer.tryAnother"), icon: ThumbsDown, run: () => void tryAnother(t) }, { label: tr("deezer.keepVersion"), icon: ThumbsUp, run: () => notify({ text: tr("deezer.keepingVersion", { title: t.title }) }) }] });
}
// The earlier copy was better after all: the new one is ruled out and the old one plays again.
function back(t: Track, was: string) {
  const s = useVersions.getState().songs[t.id];
  use(t, was, ruledOut([...(s?.no ?? []), ...(s ? [s.id] : [])]).filter((x) => x !== was));
  notify({ text: tr("deezer.backToEarlier", { title: t.title }) });
}
// Wrong Version: the next likeliest copy you haven't turned down plays, with a card to go back or try
// another, as in Mixtape. Once every one has been tried, back to the first.
export async function tryAnother(t: Track) {
  const no = useVersions.getState().songs[t.id]?.no ?? [];
  notify({ text: no.length ? tr("deezer.lookingAnotherRuledOut", { title: t.title, count: no.length }) : tr("deezer.findingDifferentSource", { title: t.title }), thumb: t.thumb, sticky: true });
  t = await own(t);
  const list = await versions(wanted(t)).catch(() => []), now = found[t.id] ?? t.id;
  const next = list.find((c) => c.id !== now && !no.includes(c.id));
  if (next) return pin(t, next);
  if (!list.length) return notify({ warn: true, text: tr("deezer.noOtherVersions") });
  if (!list.some((c) => c.id !== now)) return notify({ text: tr("deezer.onlyVersion", { title: t.title }) });
  use(t, list[0].id);
  notify({ text: tr("deezer.everyVersion", { title: t.title }), detail: tr("deezer.backToFirst") });
}
// A YouTube song whose sound runs well over or under its listed length is another cut of it: YouTube Music's
// albums sometimes point a song at its music video ("Isterichka": listed 3:42, heard 4:09). Its released
// copy is looked up as an imported song's would be, and played from then on.
export async function releasedCut(t: Track, heard: number) {
  const listed = parseSecs(t.duration);
  if (!listed || found[t.id] || Math.abs(heard - listed) <= 10) return;
  const hit = await findSong(rowOf(t), t.id).catch(() => undefined);
  if (!hit || hit.id === t.id || Math.abs((parseSecs(hit.duration) ?? heard) - listed) > 5) return;
  keep(t.id, hit.id);
  return hit.id;
}
// An explicit song's clean copy (one YouTube Music doesn't badge), for Prefer Clean; undefined when it has none.
const cleans = new Map<string, Promise<string | undefined>>();
export const cleanCopy = (t: Track) => (cleans.has(t.id) || cleans.set(t.id, versions(wanted(t)).then((l) => l.find((c) => !c.explicit)?.id, () => undefined)), cleans.get(t.id)!);
// Lets these be looked for again next time they play.
export const findAgain = (ids: string[]) => (ids.forEach((id) => delete found[id]), safeLsSet("youtubeIds", JSON.stringify(found)));
// Once, after karaoke and instrumental copies stopped counting as matches, and again after other people's uploads
// went behind the artist's own, and once more after other people's uploads stopped ending the search: every song
// not pinned is looked for again.
if (typeof localStorage !== "undefined") {
  let refound: string | null = null;
  try { refound = localStorage.getItem("refound"); } catch {}
  if (refound !== "3") safeLsSet("refound", "3"), findAgain(Object.keys(found).filter((id) => !useVersions.getState().songs[id]));
}

// Covers (and lengths) for songs that came without them (a CSV), by ISRC, three calls out at a time so
// others still get in. The songs on screen go first (onScreen: replacing the last screen's) and are drawn
// as soon as they're in; the rest are written a few seconds' worth at a time, so a big list isn't redrawn
// and saved for every song.
let screen: Track[] = [], workers = 0, flush: ReturnType<typeof setTimeout> | undefined, due = Infinity;
const rest: Track[] = [], tried = new Set<string>(), got = new Map<string, Partial<Track>>();
const save = (ms: number) => {
  if (Date.now() + ms >= due) return;
  clearTimeout(flush), (due = Date.now() + ms);
  flush = setTimeout(() => (patchAll(new Map(got)), got.clear(), (due = Infinity)), ms);
};
const SP_TRACK_ID = /^sp:[A-Za-z0-9]{22}$/;
const normTitle = (s: string) => bare(stripVersion(s).replace(/\s*[([][^)\]]*[)\]]/g, ""));
async function itunesCover(t: Track, soon: boolean): Promise<{ thumb: string; album?: string } | undefined> {
  const cleanTitle = stripVersion(t.title).replace(/\s*[([][^)\]]*[)\]]/g, "").trim() || t.title;
  const artist = t.artists[0]?.name ?? "";
  if (!cleanTitle.trim()) return undefined;
  const results = await itunes("search", { term: `${cleanTitle} ${artist}`.trim(), entity: "song", limit: "10" }, soon);
  const wantTitle = normTitle(t.title), replacingComp = isCompilationAlbum(t.album), secs = parseSecs(t.duration);
  const candidates = results.filter((c: any) => {
    if (!c?.artworkUrl100 || !c?.trackName || !c?.artistName) return false;
    if (replacingComp && isCompilationAlbum(c.collectionName)) return false;
    const candTitle = normTitle(c.trackName);
    if (!wantTitle || candTitle !== wantTitle) return false;
    const candArtist = bare(c.artistName);
    return t.artists.some((a) => {
      const b = bare(a.name);
      return b.length > 0 && (candArtist.includes(b) || b.includes(candArtist));
    });
  });
  if (!candidates.length) return undefined;
  const score = (c: any) =>
    (!isCompilationAlbum(c.collectionName) ? 10 : 0) +
    (secs && c.trackTimeMillis && Math.abs(c.trackTimeMillis / 1000 - secs) <= 6 ? 4 : 0) +
    (bare(c.trackName) === bare(t.title) ? 2 : 0) +
    (c.collectionType !== "Compilation" ? 2 : 0);
  const best = [...candidates].sort((a, b) => score(b) - score(a))[0];
  return {
    thumb: String(best.artworkUrl100).replace("100x100bb", "600x600bb"),
    ...(best.collectionName && { album: String(best.collectionName) }),
  };
}
const put = (t: Track, p: Partial<Track>, ms: number) => (got.set(t.id, { ...got.get(t.id), ...p }), save(ms));
async function coverNext() {
  workers++;
  for (;;) {
    const soon = screen.length > 0, t = screen.shift() ?? rest.shift();
    if (!t) break;
    if (tried.has(t.id)) continue;
    tried.add(t.id);
    // A call that failed (offline, the quota) is tried again next time the song is on screen.
    // Songs from a Spotify link have no ISRC (and no album, if the link's list didn't say), so their cover and album are
    // Spotify's own, from the song's page: "Artist · Album · Song · Year" (no quota to queue behind).
    let { thumb, album } = t;
    if (t.isrc && !thumb) {
      const d: DzTrack | undefined = await get(`track/isrc:${t.isrc}`, 0, undefined, soon).catch((e) => {
        if (!(e instanceof Error && /no data|not found|800|404/i.test(e.message))) tried.delete(t.id);
        return undefined;
      });
      if (d?.album?.cover_xl) (thumb = d.album.cover_xl), (album = d.album.title), put(t, { thumb, ...(!t.duration && d.duration && { duration: length(d.duration) }) }, soon ? 150 : 5000);
    } else if (SP_TRACK_ID.test(t.id) && (!thumb || !album)) {
      const doc = await fetch(`https://open.spotify.com/track/${t.id.slice(3)}`, { headers: { "User-Agent": "Mozilla/5.0" } }).then((r) => (r.ok ? r.text() : undefined)).then((h) => (h ? new DOMParser().parseFromString(h, "text/html") : undefined)).catch(() => void tried.delete(t.id));
      const meta = (p: string) => doc?.querySelector(`meta[property="${p}"]`)?.getAttribute("content") ?? undefined, about = meta("og:description")?.split(" · ");
      thumb ??= meta("og:image"), album ||= about?.length === 4 && about[2] === "Song" ? about[1] : undefined;
      if (thumb || album) put(t, { ...(!t.thumb && thumb && { thumb }), ...(!t.album && album && { album }) }, soon ? 150 : 1500);
    }
    // No cover, or a compilation's: Apple may have the song's own. What there is shows meanwhile, and stays if Apple has none.
    if (tried.has(t.id) && (!thumb || isCompilationAlbum(album))) soon ? apple.unshift({ ...t, thumb }) : apple.push({ ...t, thumb }), void appleNext();
  }
  workers--;
}
// Apple is asked for one song at a time, away from the lookups above: it allows few calls a minute, and refuses them
// all after a burst. Songs with no cover at all go straight away (the first 15, then every 3 s); the rest wait their turn.
let apple: Track[] = [], asking = false, straight = 0;
async function appleNext() {
  if (asking) return;
  asking = true;
  for (let t; (t = apple.shift()); ) {
    const { id, thumb, album } = t, hit = await itunesCover(t, !thumb).catch(() => void tried.delete(id));
    if (hit) put(t, { thumb: hit.thumb, ...((!album || isCompilationAlbum(album)) && hit.album && { album: hit.album }) }, 150);
    if (!thumb && ++straight > 15) await sleep(3000);
  }
  asking = false;
}
// now: the song just played, ahead of everything.
export function covers(tracks: Track[], onScreen: boolean | "now" = false) {
  const need = tracks.filter((t) => (!t.thumb || isCompilationAlbum(t.album) || (!t.album && SP_TRACK_ID.test(t.id))) && !t.file && !tried.has(t.id));
  if (onScreen && apple.length) { const on = new Set(tracks.map((t) => t.id)); apple = [...apple.filter((t) => on.has(t.id)), ...apple.filter((t) => !on.has(t.id))]; }
  if (onScreen === "now") screen.unshift(...need);
  else if (onScreen) screen = need;
  else rest.push(...need);
  while (workers < 6 && (screen.length || rest.length)) void coverNext();
}

// Songs titled in Latin letters that were released in another script ("Lampochki" for "Лампочки"): labels
// give YouTube Music and Deezer those for English. Apple Music keeps the original, so a song you play or
// save is looked for among its artist's songs there, by how its title sounds and how long it is, and
// renamed everywhere. Each song is looked up once, each artist once a launch, and Apple is asked every 3 s
// at most, under its ~20 a minute. Spotify's and your own files' titles are already as released.
// ponytail: Cyrillic and Greek only (what latin() spells); Japanese or Korean would need romanising.
export const sound = (s: string) => latin(s).replace(/[^a-z0-9]+/g, "").replace(/shch/g, "s").replace(/[sc]h/g, (m) => m[0]).replace(/zh/g, "z").replace(/kh|x/g, "h").replace(/ts/g, "c").replace(/[jy]/g, "i");
// An artist's genre as Apple Music files them ("Hip-Hop/Rap", "Alternative"), for Home's genre mix. Kept on this computer.
const genres: Record<string, string> = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("genres") : null, {});
export const genreOf = (name: string): Promise<string | undefined> =>
  bare(name) in genres ? Promise.resolve(genres[bare(name)] || undefined) : itunes("search", { term: name, entity: "musicArtist", limit: "5" }).then((as) => {
    genres[bare(name)] = as.find((a) => bare(a.artistName) === bare(name))?.primaryGenreName ?? "";
    safeLsSet("genres", JSON.stringify(genres));
    return genres[bare(name)] || undefined;
  }, () => undefined);
type AppleSong = { wrapperType?: string; artistName: string; trackName: string; trackTimeMillis?: number };
// The same name, whatever its capitals or script ("Rem Digga" and "Рем Дигга").
const alike = (a: string, b: string) => bare(a) === bare(b) || (!!sound(a) && sound(a) === sound(b));
// An artist as Apple credits them on a song, lead or guest: "MACAN" for Deezer's "Macan".
export const spelled = (name: string, x: { artistName: string; trackName: string }) =>
  credits(`${x.artistName}, ${/[([](?:feat|ft)\.?\s+([^)\]]+)/i.exec(x.trackName)?.[1] ?? ""}`).find((n) => alike(n, name));
const catalogues = new Map<string, Promise<AppleSong[]>>();
function songsBy(name: string) {
  const k = bare(name);
  if (!catalogues.has(k)) {
    const p = itunes("search", { term: name, entity: "musicArtist", limit: "5" }).then((as) => as.find((a) => alike(a.artistName, name))).then((a) => (a ? itunes("lookup", { id: String(a.artistId), entity: "song", limit: "200" }) : [])).then((r: AppleSong[]) => r.filter((x) => x.wrapperType === "track"));
    catalogues.set(k, p);
    p.catch(() => catalogues.delete(k));
  }
  return catalogues.get(k)!;
}
const OTHER = /(?!\p{Script=Latin})\p{L}/u;
// What lists show a song as, whether or not it's in your library (search results, albums).
export const useOriginals = create<Record<string, string>>(() => safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("originals") : null, {}));
// The same song there also says how its artists spell their names, which Deezer doesn't always ("Macan", "Rem Digga").
export async function original(ts: Track[]) {
  for (const t of ts) {
    if (t.file || /^(sp|csv):/.test(t.id) || !t.artists[0]) continue;
    const had = useOriginals.getState()[t.id], titled = had !== undefined || OTHER.test(t.title);
    const unsure = t.artists.filter((a) => isDeezer(a.id ?? "") && !OTHER.test(a.name) && !(a.id! in useNames.getState()));
    if (had) patch(t.id, { title: had });
    if (titled && !unsure.length) continue;
    const songs = await songsBy(nameOf(t.artists[0].name, t.artists[0].id)).catch(() => undefined), secs = parseSecs(t.duration), heard = sound(t.title);
    if (!songs) continue;
    const long = songs.filter((x) => !secs || !x.trackTimeMillis || Math.abs(x.trackTimeMillis / 1000 - secs) <= 3);
    const plain = (s: string) => sound(s.replace(/\s*[([].*/, "")), same = unsure.length && plain(t.title) ? long.find((x) => plain(x.trackName) === plain(t.title)) : undefined;
    const found = same ? unsure.flatMap((a) => { const n = spelled(a.name, same); return n ? [[a.id!, n === a.name ? "" : n]] : []; }) : [];
    if (found.length) keepNames(Object.fromEntries(found));
    if (titled) continue;
    const x = long.find((x) => OTHER.test(x.trackName) && sound(x.trackName) === heard);
    useOriginals.setState({ [t.id]: x?.trackName ?? "" });
    safeLsSet("originals", JSON.stringify(useOriginals.getState()));
    if (x) patch(t.id, { title: x.trackName });
  }
}

// Songs saved while Deezer still put artists' names in your language ("Калвин Харрис") get the artist's own name back,
// each artist asked once. One that only changes script could be either way round ("Мадонна", "Рем Дигга"), so Apple says.
export async function ownNames(ts: Track[]) {
  const of = new Map<string, Track>(), found: Record<string, string> = {}, unsure: Track[] = [];
  for (const t of ts) for (const a of t.artists) if (isDeezer(a.id ?? "") && OTHER.test(a.name) && !useNames.getState()[a.id!]) of.set(a.id!, t);
  await Promise.all([...of].map(async ([id, t]) => {
    const name: string | undefined = (await get(`artist/${id.slice(10)}`).catch(() => undefined))?.name;
    if (!name) return;
    if (useNames.getState()[id] === "" || OTHER.test(name) || !alike(name, t.artists.find((a) => a.id === id)!.name)) found[id] = name;
    else unsure.push({ ...t, artists: t.artists.map((a) => (a.id === id ? { ...a, name } : a)) });
  }));
  if (Object.keys(found).length) keepNames(found);
  await original(unsure);
  const right = unsure.flatMap((t) => t.artists).filter((a) => of.has(a.id ?? "") && useNames.getState()[a.id!] === ""); // Deezer's own spelling
  if (right.length) keepNames(Object.fromEntries(right.map((a) => [a.id!, a.name])));
}

// When an artist's records came out, from Deezer (YouTube Music only says the year). Of the artists with
// the same name, the one with most fans (a name can have an empty duplicate).
export async function releaseDates(name: string) {
  const a = ((await get(`search/artist?q=${encodeURIComponent(name)}&limit=5`)).data as (DzArtist & { nb_fan?: number })[] | undefined)?.filter((x) => latin(x.name) === latin(name)).sort((x, y) => (y.nb_fan ?? 0) - (x.nb_fan ?? 0))[0];
  if (!a) return [];
  return ((await get(`artist/${a.id}/albums?limit=100`)).data as DzAlbum[]).flatMap((x) => (x.release_date ? [{ title: x.title, date: x.release_date }] : []));
}

// A genre's most played artists right now, the artists of Deezer's song chart for it (its artist chart ignores the genre; as old Mixtape's genre pages).
const GENRE_IDS: Record<string, number> = { Pop: 132, "Hip-Hop": 116, Rock: 152, Indie: 85, Electronic: 106, "R&B": 165, Jazz: 129, Classical: 98, "K-Pop": 16, Country: 84, Metal: 464, Latin: 197 };
export const genreArtists = async (genre: string): Promise<{ name: string; thumb?: string }[]> => {
  if (!GENRE_IDS[genre]) return [];
  const rows: { artist: DzArtist & { picture_xl?: string } }[] = (await get(`chart/${GENRE_IDS[genre]}/tracks?limit=100`)).data ?? [];
  return [...new Map(rows.map(({ artist: a }) => [a.id, { name: who(a).name, thumb: a.picture_xl }])).values()].slice(0, 20);
};

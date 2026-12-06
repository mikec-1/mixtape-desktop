import { useMemo } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { appCacheDir } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { fetch } from "./http";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { heard } from "./recognize";
import { files, forget, idb, locate, notify, patch, patchAll, seeIt, useHistory, useLibrary, useStore } from "./store";
import { t as tr, tc } from "./i18n";
import { albumOf, credits, learnAct, searchKind, stripVersion, type Track } from "./yt";

// Your own music: folders on this computer, read by src-tauri/src/local.rs. What a scan found is kept,
// so Local Files is there at once on launch; a scan in the background then picks up what changed.
// Only in the app: a browser can't read your folders.
export const canHaveFiles = "__TAURI_INTERNALS__" in window;
type LocalFile = { path: string; mtime: number; title: string; artist: string; album: string; albumArtist: string; year?: string; genre?: string; isrc?: string; track: number; disc: number; duration: number; cover?: string };
// What you typed over a song's own tags when it was dropped in (SongImport in views.tsx). cover: a picture URL;
// isrc: the release's code when Shazam heard it, so it's found on YouTube exactly. speed: a slowed or sped-up
// file's, against the original (0.95: 5% slower); lag: where the original's start falls in the file (s).
export type SongEdit = { title: string; artist: string; feat: string; album: string; year?: string; genre?: string; cover?: string; isrc?: string; albumId?: string; speed?: number; lag?: number };
type Local = { folders: string[]; files: Record<string, LocalFile>; edits: Record<string, SongEdit>; skip: string[]; scanning: boolean };
export const useLocal = create<Local>()(
  persist((): Local => ({ folders: [], files: {}, edits: {}, skip: [], scanning: false }), { name: "local", storage: createJSONStorage(() => idb), partialize: ({ folders, files, edits, skip }) => ({ folders, files, edits, skip }) }),
);

export const clock = (s: number) => ((n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`)(Math.max(0, Math.round(s)));
// "A; B" and "A / B" are two artists; "A, B" may be one band, so it stays one.
// "X - Topic" (a file saved from YouTube) is X.
const artists = (s: string) => (s ? s.split(/\s*;\s*|\s+\/\s+/).filter(Boolean).map((name) => ({ name: name.replace(/\s*-\s*topic$/i, "") })) : []);
export const fileTrack = (f: LocalFile): Track => {
  const e = useLocal.getState().edits?.[f.path];
  return {
    id: `file:${f.path}`,
    file: f.path,
    title: e?.title || f.title,
    artists: e ? [e.artist, ...credits(e.feat)].filter(Boolean).map((name) => ({ name })) : artists(f.artist || f.albumArtist),
    album: (e ? e.album : f.album) || undefined,
    thumb: e?.cover ?? (f.cover && convertFileSrc(f.cover)),
    duration: clock(f.duration),
    ...((e?.isrc || f.isrc) && { isrc: e?.isrc || f.isrc }),
    ...(e?.albumId && { albumId: e.albumId }),
  };
};

// A song's tags read the way you'd write them: "Artist - Song (feat. X) [Official Audio]" from a bare
// file name split up, the feature taken out of either field, the upload junk dropped.
const FEAT = /(?<=\S)\s+[([]?\s*\b(?:feat|ft|featuring)\b\.?\s+([^)\]]+?)\s*[)\]]?\s*$/i;
export function guessTags(f: Pick<LocalFile, "title" | "artist" | "album" | "year" | "genre">): SongEdit {
  let title = f.title.replace(/_/g, " ").replace(/\s*[([](?:official\s*)?(?:music\s*)?(?:audio|video|lyrics?|visuali[sz]er|hq|hd)[^)\]]*[)\]]/gi, "").trim();
  let artist = f.artist;
  if (!artist) {
    title = title.replace(/^(?:\d{1,2}\.\s+|\d{1,2}\s+-\s+(?=.+\s+-\s+))/, "");
    if (title.includes(" - ")) [artist, title] = [title.slice(0, title.indexOf(" - ")), title.slice(title.indexOf(" - ") + 3)];
  }
  const feats: string[] = [];
  const take = (s: string) => s.replace(FEAT, (_, who: string) => (feats.push(who.trim()), ""));
  title = take(title).trim();
  artist = take(artist).trim();
  return { title, artist, feat: feats.join(", "), album: f.album, ...(f.year && { year: f.year }), ...(f.genre && { genre: f.genre }) };
}
// Songs with no artist go last.
const by = (a: LocalFile, b: LocalFile) =>
  (a.albumArtist || a.artist || "\uffff").localeCompare(b.albumArtist || b.artist || "\uffff", undefined, { sensitivity: "base" }) ||
  a.album.localeCompare(b.album, undefined, { sensitivity: "base" }) ||
  a.disc - b.disc ||
  a.track - b.track ||
  a.title.localeCompare(b.title);
// Your files as songs, by artist, album and track number.
export function useLocalTracks() {
  const files = useLocal((s) => s.files);
  const edits = useLocal((s) => s.edits);
  return useMemo(() => Object.values(files).sort(by).map(fileTrack), [files, edits]); // eslint-disable-line react-hooks/exhaustive-deps
}
export const localTracks = () => Object.values(useLocal.getState().files).sort(by).map(fileTrack);
files.has = (path) => !!useLocal.getState().files[path];

export async function addFolder() {
  const picked = await open({ directory: true, multiple: true, title: tr("local.addFolderTitle") }).catch(() => null);
  const chosen = [picked ?? []].flat(), add = chosen.filter((f) => !useLocal.getState().folders.includes(f));
  if (!chosen.length) return false;
  if (!add.length) return notify({ text: tr("local.alreadyInLocal"), detail: tr("local.songsThere", { songs: tc("song", localTracks().length) }), action: seeIt({ name: "local" }) }), true;
  // Adding a folder again brings back songs taken out of it before.
  useLocal.setState((s) => ({ folders: tidy([...s.folders, ...add]), skip: s.skip.filter((p) => !add.some((f) => inside(p, f))) }));
  await scanned(add);
  return true;
}
// A folder goes straight in; the songs with weak tags (no artist or no artwork) wait behind Review on the toast.
async function scanned(folders: string[]) {
  const before = new Set(Object.keys(useLocal.getState().files));
  await rescan();
  const { files, edits } = useLocal.getState(), dirs = folders.filter((d) => !files[d]); // dropped songs aren't folders
  if (!dirs.length) return;
  const weak = Object.values(files).filter((f) => !before.has(f.path) && !edits[f.path] && dirs.some((d) => inside(f.path, d)) && (!f.artist || !f.cover)).map((f) => f.path);
  notify({ text: tr("local.folderAdded"), detail: tr("local.songsInLocal", { songs: tc("song", localTracks().length) }), action: weak.length ? { label: tr("local.reviewSongs", { songs: tc("song", weak.length) }), run: () => useStore.setState({ dialog: { kind: "songs", paths: weak } }) } : seeIt({ name: "local" }) });
}
// Songs dropped on the window: kept in Local Files like a folder of one.
export async function addFiles(paths: string[]) {
  useLocal.setState((s) => ({ folders: tidy([...s.folders, ...paths]), skip: s.skip.filter((p) => !paths.includes(p)) }));
  await scanned(paths);
  // Songs on their own get a look over first.
  const songs = paths.filter((p) => useLocal.getState().files[p]);
  // More dropped while still looking over the last ones: they join the end of that list.
  if (songs.length) useStore.setState(({ dialog: d }) => ({ dialog: { kind: "songs", paths: [...new Set([...(d?.kind === "songs" && !d.editing ? d.paths : []), ...songs])] } }));
}
// The song an edit is of, from Apple's catalogue (as Mixtape does it): searched without "slowed", "sped up"
// and the like, then kept only when the title's words are all in the result's and either artist's name
// holds the other's. The title stays as yours ("ОТПУСТИ МЕНЯ slowed"); artist, album, year, genre and
// cover come from the original, so the edit sits with that artist.
// A "$" reads as an S, so Ke$ha is Kesha and A$AP is ASAP.
const words = (s: string) => new Set(s.toLowerCase().replace(/\$/g, "s").replace(/\(\s*(?:feat|ft|with)\b[^)]*\)/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1));
const within = (a: Set<string>, b: Set<string>) => a.size > 0 && [...a].every((w) => b.has(w));
const jaccard = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length / (new Set([...a, ...b]).size || 1);
type Apple = { trackName: string; artistName: string; collectionName: string; releaseDate?: string; primaryGenreName?: string; artworkUrl100?: string; trackTimeMillis?: number };
// note: what to check before taking it, shown by the confidence badge.
export type Found = { edit: SongEdit; source: "Apple Music" | "YouTube Music" | "Shazam"; sure: boolean; note?: string; version?: string };
// The best of Apple's results for the song read this way round, if any is it.
function apple(e: SongEdit, results: Apple[], secs?: number): Found | undefined {
  const t = words(stripVersion(e.title)), a = words(e.artist);
  const best = results
    .filter((x) => !/karaoke|tribute|made famous|instrumental/i.test(x.trackName) && within(t, words(stripVersion(x.trackName))) && (!a.size || within(a, words(x.artistName)) || within(words(x.artistName), a)))
    .map((x) => ({ x, score: jaccard(t, words(stripVersion(x.trackName))) * 0.65 + (a.size ? jaccard(a, words(x.artistName)) : 0.5) * 0.35, exact: jaccard(words(e.title), words(x.trackName)) === 1 }))
    // The release that's named just as yours ("… (Hardstyle Ultra Slowed)") beats its siblings, then the closest length.
    .sort((p, q) => q.score - p.score || +q.exact - +p.exact || (secs ? Math.abs((p.x.trackTimeMillis ?? 0) / 1000 - secs) - Math.abs((q.x.trackTimeMillis ?? 0) / 1000 - secs) : 0))[0];
  if (!best || best.score < 0.25) return;
  const x = best.x, orig = (x.trackTimeMillis ?? 0) / 1000;
  // A file well off the original's length is likely sped up or slowed (or another cut), so it isn't sure and
  // gets heard too, which tells. ponytail: 4 s or 3%, a guess; widen it if radio edits get flagged.
  const off = secs && orig && Math.abs(secs - orig) > Math.max(4, orig * 0.03) ? secs - orig : 0;
  const [artist, ...feat] = credits(x.artistName);
  // Shazam couldn't say (it's heard next if it can) and the title names the edit: the lengths give its speed.
  // ponytail: rough, as a different cut throws it off; word alignment corrects any lag, not the speed.
  const speed = off && /\b(?:slowed|sped)\b/i.test(e.title) ? orig / secs! : undefined;
  return {
    edit: { ...e, artist, feat: e.feat || feat.join(", "), album: x.collectionName.replace(/\s*-\s*(Single|EP)$/i, ""), year: x.releaseDate?.slice(0, 4), genre: x.primaryGenreName, cover: x.artworkUrl100?.replace("100x100bb", "1000x1000bb"), speed, lag: undefined },
    source: "Apple Music",
    // A title alone ("lmao") matches too many songs to be sure of.
    sure: best.score >= 0.6 && a.size > 0 && !off,
    // Says what it did with the length: an edit named in the title takes the original's info; otherwise it may be another version.
    ...(off && { note: tr(off < 0 ? (speed ? "local.noteShorterOriginal" : "local.noteShorterApple") : (speed ? "local.noteLongerOriginal" : "local.noteLongerApple"), { secs: Math.round(Math.abs(off)), duration: clock(orig) }) }),
  };
}
// The first of YouTube Music's top songs with all the title's words and the artist (a lot of edits, and
// some whole artists, are only there): its artwork and album.
function youtube(e: SongEdit, results: Track[]): Found | undefined {
  const t = words(stripVersion(e.title)), a = words(e.artist);
  const y = results.slice(0, 5).find((y) => within(t, words(stripVersion(y.title))) && (!a.size || y.artists.some((n) => within(a, words(n.name)) || within(words(n.name), a))));
  return y && { edit: { ...e, album: e.album || y.album || "", cover: y.thumb }, source: "YouTube Music", sure: false };
}
const key = (s: string) => s.trim().toLowerCase();
// A search that fails or takes over 6 s counts as finding nothing, so the sheet never waits on it.
const capped = <T,>(p: Promise<T>, none: T) => Promise.race([p.catch(() => none), new Promise<T>((ok) => setTimeout(() => ok(none), 6000))]);
type Row = Apple & { wrapperType?: string; artistId?: number };
const STORES = ["gb", "us", "au", "ca"];
const appleCache = new Map<string, Promise<Row[]>>();
let appleSlot = 0;
const itunes = (path: string, q: Record<string, string>) => {
  const qs = `${path}?${new URLSearchParams(q)}`;
  const hit = appleCache.get(qs);
  if (hit) return hit;
  // Gentle spacing so dropping a whole album doesn't trip Apple's rate limit, with the 6 s timeout per request after its turn.
  const wait = Math.max(0, appleSlot - Date.now());
  appleSlot = Math.max(appleSlot, Date.now()) + 350;
  const p = new Promise<void>((ok) => setTimeout(ok, wait)).then(() =>
    capped(fetch(`https://itunes.apple.com/${qs}`).then((r) => (r.ok ? (r.json() as Promise<{ results: Row[] }>) : Promise.reject())).then((r) => r.results), []),
  );
  appleCache.set(qs, p);
  if (appleCache.size > 200) appleCache.delete(appleCache.keys().next().value!);
  void p.then((r) => r.length || appleCache.delete(qs), () => appleCache.delete(qs));
  return p;
};
// Mixtape's search: the title in all four stores, plus every song the artist has (found in GB first, then
// US, AU, CA). Apple's text search leaves a lot out ("Mist" by EsDeeKid); the artist's catalogue has it.
// ponytail: GB first and the other stores only on a miss, as Apple throttles bursts (and a throttled
// request reads as nothing found, which picks the wrong release).
async function catalogue(e: SongEdit, where = STORES.slice(0, 1)) {
  const stores = async (q: (country: string) => Promise<Row[]>) => (await Promise.all(where.map(q))).flat();
  const title = stripVersion(e.title), artist = e.artist.trim() || title;
  const [named, ids] = await Promise.all([
    stores((country) => itunes("search", { term: title, media: "music", entity: "song", limit: "25", country })),
    Promise.all(where.map((country) => itunes("search", { term: artist, entity: "musicArtist", limit: "5", country }))),
  ]);
  const id = ids.find((r) => r[0]?.artistId)?.[0].artistId;
  const theirs = id ? await stores((country) => itunes("lookup", { id: String(id), entity: "song", limit: "200", country })) : [];
  const seen = new Set<string>();
  return [...named, ...theirs].filter((x) => x.wrapperType === "track" && !seen.has(key(`${x.trackName}|${x.artistName}`)) && !!seen.add(key(`${x.trackName}|${x.artistName}`)));
}
export async function lookUp(e: SongEdit, secs?: number): Promise<Found | undefined> {
  const [songs, ys] = await Promise.all([catalogue(e), capped(searchKind(`${stripVersion(e.artist)} ${stripVersion(e.title)}`.trim(), "song"), [])]);
  if (!apple(e, songs)) songs.push(...(await catalogue(e, STORES.slice(1))));
  // "Song - Artist" is as common as "Artist - Song": a miss is looked up again the other way round.
  const flip = { ...e, title: e.artist, artist: e.title };
  const flipped = !apple(e, songs) && e.artist ? await catalogue(flip) : [];
  songs.push(...flipped);
  const hit = apple(e, songs, secs) ?? (e.artist ? apple(flip, flipped, secs) : undefined) ?? youtube(e, ys) ?? (e.artist ? youtube(flip, ys) : undefined);
  // Its album page is that of the same song on YouTube Music, whatever the album is called.
  const albumId = hit && albumOf(ys, hit.edit.title, hit.edit.artist, secs);
  if (hit) return albumId ? { ...hit, edit: { ...hit.edit, albumId } } : hit;
  // Found in neither (unreleased, say): the artists the searches did turn up still say which way round it is.
  const apples = new Set(songs.flatMap((x) => credits(x.artistName).map(key))), yts = new Set(ys.flatMap((y) => y.artists.map((n) => key(n.name))));
  const named = (s: string) => apples.has(key(s)) || yts.has(key(s));
  const way = named(e.artist) ? e : e.artist && named(e.title) ? flip : undefined;
  if (way) return { edit: way, source: apples.has(key(way.artist)) ? "Apple Music" : "YouTube Music", sure: false };
}
// Credits get split at & and the like, but some are one act ("ARTIK & ASTI"): two names side by side that Apple
// lists as one artist stay one, here and in every credit from now on (yt.ts credits).
// ponytail: pairs only; an act of three names has to be in yt.ts BANDS.
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
async function wholeActs(f?: Found) {
  const names = f ? [f.edit.artist, ...credits(f.edit.feat)].filter(Boolean) : [];
  if (names.length < 2) return f;
  const findPair = async (term: string, match: string) => {
    const byStore = async (country: string) => (await itunes("search", { term, entity: "musicArtist", limit: "5", country })).find((x) => squash(x.artistName) === match)?.artistName;
    return (await byStore(STORES[0])) ?? (await Promise.all(STORES.slice(1).map(byStore))).find(Boolean);
  };
  const pairs = await Promise.all(names.slice(1).map((n, i) => findPair(`${names[i]} & ${n}`, squash(names[i] + n))));
  if (!pairs.some(Boolean)) return f;
  const out: string[] = [];
  for (let i = 0; i < names.length; i++) out.push(pairs[i] ?? names[i]), pairs[i] && (learnAct(pairs[i]!), i++);
  return { ...f!, edit: { ...f!.edit, artist: out[0], feat: out.slice(1).join(", ") } };
}
// The song a file is. One with no artist (just "lmao.mp3") is heard first, since its name could be any song;
// one with an artist is looked up, and heard only if the lookup isn't sure.
export async function identify(path: string, e: SongEdit) {
  const hear = () => heard(path, e).catch(() => undefined), secs = useLocal.getState().files[path]?.duration;
  if (!e.artist) return wholeActs((await hear()) ?? (await lookUp(e, secs).catch(() => undefined)));
  const f = await lookUp(e, secs).catch(() => undefined);
  if (f?.sure) return wholeActs(f);
  const h = await hear();
  // Heard as someone's edit of the song found by name: that song, with the edit in its title (a slowed one's gives its speed).
  const v = h?.version, title = stripVersion(e.title) !== e.title.replace(/\s+/g, " ").trim() || !v ? e.title : `${e.title} (${v})`;
  // Only a slowed or sped-up one is looked up again (for its speed), and kept only from the same service, so a
  // throttled second ask never trades Apple's album, year and cover for a YouTube guess.
  if (v && f) {
    const r = /Slowed|Sped/.test(v) ? await lookUp({ ...e, title }, secs).catch(() => undefined) : undefined;
    return wholeActs(r?.source === f.source ? r : { ...f, edit: { ...f.edit, title } });
  }
  // The name lookup came back empty (Apple throttles bursts): asked again a moment later for the original, else an
  // edit someone posted keeps your file's artist, and its own cover, not the poster's.
  if (v && h && e.artist) return wholeActs((await new Promise((ok) => setTimeout(ok, 2000)).then(() => lookUp({ ...e, title }, secs)).catch(() => undefined)) ?? { ...h, edit: { ...h.edit, title, artist: e.artist, feat: e.feat, album: e.album, year: undefined, cover: e.cover } });
  return wholeActs(h ?? f);
}
export const addedFiles = (paths: string[]) => {
  const trk = fileTrack(useLocal.getState().files[paths[0]]);
  notify({ text: paths.length > 1 ? tr("local.addedCount", { songs: tc("song", paths.length) }) : tr("local.addedTitle", { title: trk.title }), detail: tr("local.inYourLocalFiles"), thumb: trk.thumb, action: seeIt({ name: "local" }) });
};
// Takes songs out of Mixtape, not off the disk: songs dropped on their own go, ones in a folder are passed
// over by later scans. Gone from your playlists and the queue too.
export function removeFiles(paths: string[]) {
  const out = new Set(paths);
  const trk = paths.length === 1 && useLocal.getState().files[paths[0]] && fileTrack(useLocal.getState().files[paths[0]]);
  useLocal.setState((s) => {
    const drop = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([p]) => !out.has(p)));
    const files = drop(s.files);
    // A folder whose last song goes goes with it, rather than staying with 0 songs found.
    const folders = s.folders.filter((f) => !out.has(f) && Object.keys(files).some((p) => inside(p, f)));
    return { folders, files, edits: drop(s.edits), skip: [...s.skip, ...paths.filter((p) => folders.some((f) => inside(p, f)))].filter((p) => folders.some((f) => inside(p, f))) };
  });
  forget(paths.map((p) => `file:${p}`));
  notify({ text: tr("local.removedFromLocal"), detail: trk ? trk.title : tc("song", paths.length), thumb: trk ? trk.thumb : undefined });
}
// No entry twice, and none inside another (a song dropped in from a folder you have, or a folder inside one).
const tidy = (folders: string[]) => [...new Set(folders)].filter((f, _, all) => !all.some((g) => g !== f && inside(f, g)));
const normPath = (s: string) => {
  const p = s.replace(/\\/g, "/");
  return /^[A-Za-z]:\//.test(p) ? p.toLowerCase() : p;
};
const inside = (path: string, folder: string) => {
  const p = normPath(path), f = normPath(folder).replace(/\/+$/, "");
  if (p === f) return true;
  return f ? p.startsWith(`${f}/`) : p.startsWith("/");
};
export function removeFolder(folder: string) {
  const before = Object.keys(useLocal.getState().files);
  useLocal.setState((s) => {
    const folders = s.folders.filter((f) => f !== folder);
    return { folders, skip: s.skip.filter((p) => !inside(p, folder)), files: Object.fromEntries(Object.entries(s.files).filter(([p]) => folders.some((f) => inside(p, f)))) };
  });
  const files = useLocal.getState().files;
  forget(before.filter((p) => !files[p]).map((p) => `file:${p}`));
}

// Reads the folders again: only files whose modified time changed are read for tags. One at a time: asked
// for while one runs, it runs once more after, so a folder added or removed meanwhile is seen.
let last = Promise.resolve();
let waiting: Promise<void> | undefined;
// Rescan Now also brings back songs taken out of the folders before.
export const rescanAll = () => (useLocal.setState({ skip: [] }), rescan());
export const rescan = () => (waiting ??= last.then(() => ((waiting = undefined), (last = scan()))));
async function scan() {
  useLocal.setState((s) => ({ folders: tidy(s.folders) }));
  const { folders, files } = useLocal.getState();
  useLocal.setState({ scanning: true });
  try {
    // A cover saved somewhere else (the app's id changed, or its cache moved) is read from the file again.
    const dir = await appCacheDir().catch(() => "");
    const known = Object.fromEntries(Object.values(files).filter((f) => !f.cover || f.cover.startsWith(dir)).map((f) => [f.path, f.mtime]));
    const r = await invoke<{ files: LocalFile[]; unchanged: string[]; unreadable: string[] }>("scan_music", { folders, known });
    if (r.unreadable.length) notify({ text: tr("local.couldntOpen", { names: r.unreadable.map((f) => f.split(/[\\/]/).filter(Boolean).at(-1)).join(", ") }), detail: tr("local.unreadableDetail") });
    const next: Record<string, LocalFile> = {};
    for (const p of r.unchanged) if (files[p]) next[p] = files[p];
    for (const f of r.files) next[f.path] = f;
    const now = useLocal.getState();
    const skip = new Set(now.skip);
    useLocal.setState({ files: Object.fromEntries(Object.entries(next).filter(([p]) => !skip.has(p) && now.folders.some((f) => inside(p, f)))) });
  } catch (e) {
    notify({ text: tr("local.couldntReadMusic"), detail: String(e) });
  } finally {
    useLocal.setState({ scanning: false });
  }
  void linkFiles(true);
}

// A song that was a file on Spotify (import.ts, spotify.ts: local) plays the same file here: one in Local
// Files, else one Spotify lists (local.rs spotify_files), which joins Local Files as a song on its own. Found by
// "Artist Title" or the file's name, or by its title and length. Each song is looked for once a launch or rescan.
const tried = new Set<string>();
let spotifyFiles: Promise<LocalFile[]> | undefined;
const secs = (d?: string) => d?.split(":").reduce((s, n) => s * 60 + +n, 0) ?? 0;
const same = (t: Track, f: LocalFile) => {
  const e = useLocal.getState().edits[f.path], names = new Set([f.title, `${f.artist} ${f.title}`, `${f.albumArtist} ${f.title}`, f.path.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, ""), ...(e ? [e.title, `${e.artist} ${e.title}`] : [])].map(squash));
  return (!!t.artists.length && names.has(squash(`${t.artists.map((a) => a.name).join(" ")} ${t.title}`))) || (names.has(squash(t.title)) && Math.abs(secs(t.duration) - f.duration) <= 2);
};
export async function linkFiles(again = false) {
  if (!canHaveFiles || !useLocal.persist.hasHydrated()) return;
  if (again) tried.clear(), (spotifyFiles = undefined);
  const l = useLibrary.getState(), all = [...l.liked, ...l.playlists.flatMap((p) => p.tracks), ...useStore.getState().queue, ...useHistory.getState().recent];
  // A file from Spotify, even one an older import didn't mark as yours (its id says so), plays from your copy once one matches.
  // Recently Played is read from what each song was when played, so its files take your edits made since.
  const fresh = new Map(useHistory.getState().recent.flatMap((t) => { const f = t.file && !tried.has(t.id) && useLocal.getState().files[t.file]; return f ? [[t.id, fileTrack(f)] as const] : []; }));
  const want = [...new Map(all.filter((t) => (t.local || t.id.startsWith("sp:spotify:local:")) && !t.file && !tried.has(t.id)).map((t) => [t.id, t])).values()];
  for (const t of [...want, ...fresh.keys()]) tried.add(typeof t === "string" ? t : t.id);
  if (fresh.size) patchAll(fresh);
  // A song linked to a file Local Files lost (its list wiped, the app's data moved) gets the file back if it's still there.
  const { files, skip } = useLocal.getState(), lost = [...new Set(all.flatMap((t) => (t.file && !files[t.file] && !skip.includes(t.file) && !tried.has(t.file) ? [t.file] : [])))];
  lost.forEach((p) => tried.add(p));
  const back = lost.length ? await invoke<{ files: LocalFile[] }>("scan_music", { folders: lost, known: {} }).then((r) => r.files, () => []) : [];
  if (back.length) useLocal.setState((s) => ({ folders: tidy([...s.folders, ...back.map((f) => f.path)]), files: { ...s.files, ...Object.fromEntries(back.map((f) => [f.path, f])) } }));
  if (!want.length) return;
  spotifyFiles ??= invoke<string[]>("spotify_files").then((folders) => (folders.length ? invoke<{ files: LocalFile[] }>("scan_music", { folders, known: {} }).then((r) => r.files) : []), () => []);
  const mine = Object.values(useLocal.getState().files), theirs = await spotifyFiles, add = new Map<string, LocalFile>(), ps = new Map<string, Partial<Track>>();
  for (const t of want) {
    const f = mine.find((f) => same(t, f)) ?? theirs.find((f) => same(t, f));
    if (!f) continue;
    if (!useLocal.getState().files[f.path]) add.set(f.path, f);
    ps.set(t.id, { ...fileTrack(f), local: undefined });
  }
  if (add.size) useLocal.setState((s) => ({ folders: tidy([...s.folders, ...add.keys()]), files: { ...s.files, ...Object.fromEntries(add) } }));
  if (ps.size) patchAll(ps);
}
useLibrary.subscribe(() => void linkFiles());
useHistory.subscribe(() => void linkFiles()); // Recently Played comes in after launch
// Locate File…: the file picked joins Local Files as a song on its own and plays wherever the song was kept.
if (canHaveFiles) locate.file = async (trk) => {
  const path = await open({ title: tr("local.locateTitle", { title: trk.title }), filters: [{ name: tr("common.songs"), extensions: ["mp3", "m4a", "aac", "flac", "wav", "aif", "aiff", "ogg", "oga", "opus"] }] }).catch(() => null);
  if (!path) return;
  useLocal.setState((s) => ({ folders: tidy([...s.folders, path]), skip: s.skip.filter((p) => p !== path) }));
  await rescan();
  const f = useLocal.getState().files[path];
  if (f) patch(trk.id, { ...fileTrack(f), local: undefined }), notify({ text: tr("local.foundTitle", { title: fileTrack(f).title }), detail: tr("local.playsFromFile"), thumb: fileTrack(f).thumb });
};

// At launch: let the webview play from the folders (permission doesn't outlive the app), then look again.
const boot = () => {
  const { folders } = useLocal.getState();
  if (canHaveFiles && folders.length) void invoke("allow_music", { folders }).then(rescan, () => {});
  else void linkFiles();
};
if (useLocal.persist.hasHydrated()) boot();
else useLocal.persist.onFinishHydration(boot);

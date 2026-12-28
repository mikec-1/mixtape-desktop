import { discoverReels, type Prompt, DISCOVER_SECONDS, discoverStart, previewLevels } from "./discover";
import type { Profile } from "./account";
import { rude } from "./rude";
import { getLang, t as tr, tc, tLang, type Lang, type PlainKey } from "./i18n";
import { useSyncExternalStore, type ReactNode } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { LucideIcon } from "lucide-react";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { art, artBase, asSongs, shownAs, beats, decoded, details, releaseArtists, edges, fetchAudio, hear, parseSecs, soundStart, playAudio, wav, radio, searchKind, credits, checkNames, nameOf, useNames, useYtMusic, useYtPrefs, ytLike, ytPlayed, recordTrendingPlay, type Album, type Artist, type Quality, type Track } from "./yt";
import { cleanCopy, covers, findAgain, foundWhenPlayed, isCompilationAlbum, known, original, ownNames, recording, releasedCut, youtubeId } from "./deezer";
import { sameSong, songOf } from "./import";
import { inApp } from "./http";
import { isSoundCloud, scAudio } from "./soundcloud";
import { safeJson, safeLsDel, safeLsGet, safeLsSet } from "./storage";
import { clearDiscordRpc, sendNowPlaying, sendScrobble } from "./scrobble";
import { endSkip, markFound, startSkip, startViewSwitch } from "./perf";
import { getAnalyticsConsent, setAnalyticsConsent } from "./analytics";
import { setUsageEnabled, track, type UsageEvent } from "./stats";
import { NOTCH, type NotchPrefs } from "./notchLayout";
import { NativePlayer, nativeSpectrum, playNativeFile, playNativeStream, syncNativeEq, syncNativeNowPlaying, useNativeAudio } from "./nativeAudio";

export type Root = "home" | "browse" | "search" | "library" | "settings";
export const ROOTS: Root[] = ["home", "browse", "search", "library", "settings"];
// "playlist" is one of yours; id "liked" is Liked Songs. "collection" is an album or playlist on YouTube Music.
// "shared" is someone's public playlist (id "<owner>/<playlist>"), "profile" someone's profile (account.ts).
export type View =
  | { name: Root | "discover" | "history" | "recent" | "added" | "local" | "charts" | "releases" | "wrapped" | "mixtape" | "ytmusic" | "nonstop" }
  | { name: "artist" | "collection" | "playlist" | "folder" | "shared" | "profile" | "mix" | "radio" | "thisis" | "featuring" | "genre" | "station"; id: string; by?: string } // by: the artist's name, to find them on YT Music when id is "" (or from Deezer)
  | { name: "discography"; id: string; params?: string; artist?: string }
  | { name: "likedBy"; id: string; thumb?: string; old?: boolean; saved?: boolean } // id: the artist's name; saved: their songs in your playlists instead
  | { name: "remix"; id: string; track: Track }; // the song editor (views/editor.tsx), for the song with this id

export const viewKey = (v: View): string =>
  v.name === "artist"
    ? `artist:${v.id || v.by || ""}`
    : v.name === "discography"
      ? `discography:${v.id}:${v.params ?? ""}`
      : v.name === "likedBy"
        ? `likedBy:${v.id}:${v.saved ? 1 : 0}:${v.old ? 1 : 0}`
        : "id" in v
          ? `${v.name}:${v.id}`
          : v.name;

type State = {
  stack: View[];
  ahead: View[]; // what Back left, for Forward
  sheet?: "playing" | "lyrics"; // the full-screen sheet over everything but the player bar: Now Playing, or just the lyrics
  dialog?: Dialog;
  pane?: string; // the Settings pane showing
  query: string; // the search field
  queue: Track[]; // what's been played, the current track, then Up Next
  index: number;
  added: number; // how many after the current track you queued yourself; Add to Queue goes after them
  original?: Track[]; // the queue's order before Shuffle, to put back
  source?: string; // the library key of the list the queue was started from, whose Play turns to Pause
  radio?: true; // the queue is a radio: of that list, or of its first song when there isn't one
  shuffle: boolean | "smart"; // Smart Shuffle mixes recommended tracks (rec) into Up Next
  shuffles: Record<string, boolean | "smart">; // each list's own Shuffle, by library key: playing from a list uses its setting
  repeat: "off" | "all" | "one";
  sleep?: number | "track"; // when the sleep timer pauses: a time, or the end of this track
  loading: boolean;
  error: string;
  toast?: Toast;
  update?: { version: string; notes?: string; run?: () => void; done?: true; step?: "download" | "install" | "restart"; part?: number }; // a new version, at the top of the window (update.ts); while it goes in, step and how much has downloaded (part, 0–1); done once it went in (What's New)
  more?: "finding" | "none"; // Autoplay looking for similar songs, or finding none
  held?: Track; // the song the player bar keeps showing while a new list's first song loads (Mixtape §8)
  queuedNow?: true; // the song playing is one you queued, for Remove Queued Songs Once Played
  heard?: string[]; // songs this queue has actually played, so the Queue's Played leaves out the list's songs you started after
  passed?: Track[]; // songs this queue skipped because they aren't available, for the strip's View
};
// A modal over everything: the lyrics editor (for a song, by its key in lyrics.ts useMine; track when it's
// one Mixtape knows, to stamp times with while it plays), or a lyric card of the playing song.
export type Dialog =
  | { kind: "edit"; key: string; title: string; artist: string; text: string; track?: Track }
  | { kind: "card"; track: Track; pick: number[] }
  | { kind: "songs"; paths: string[]; editing?: boolean; again?: true } // again: songs already in, looked up afresh
  | { kind: "info"; track: Track } // Edit Song Info for a streamed song
  | { kind: "notice"; title: string; text: string } | { kind: "signins" } | { kind: "reports" }
  | { kind: "warn"; title: string; text: string; yes: string; then: () => void; art?: ReactNode[]; or?: { label: string; then: () => void } } // or: a safe second answer, which Return picks
  | { kind: "link"; youtube?: true }
  | { kind: "new"; link?: string }
  | { kind: "spotify" }
  | { kind: "youtube" }
  | { kind: "export"; id?: string } // to Spotify: a playlist by its id, or your Liked Songs
  | { kind: "saved"; track: Track }
  | { kind: "update" }
  | { kind: "passed" }
  | { kind: "delete" }
  | { kind: "jam"; code?: string }
  | { kind: "people" }
  | { kind: "guest"; summary: string; onAdd: () => void; onKeep: () => void; onDiscard: () => void }
  | { kind: "nonstopIntro" }
  | { kind: "join"; track?: Track }; // track: the song you tried to play, shown on the prompt
// Feedback for a library change: what happened, to what, and a way back.
// ms: how long it stays (a card with choices to make stays longer); actions: more than one button, drawn as
// bare icons; for: a song it's about, so it goes once another plays.
export type Toast = { id: number; text: string; detail?: string; thumb?: string; undo?: () => void; action?: { label: string; run: () => void }; actions?: { label: string; icon?: LucideIcon; run: () => void }[]; ms?: number; sticky?: boolean; warn?: boolean; for?: string };

// Your library, in IndexedDB: no 5 MB cap like localStorage, and the same code runs in the web build.
// ponytail: the whole library is rewritten on every change; per-row SQLite if imports reach ~100k tracks.
// plays is the listening history, one row a play (keys count up, so newest last), appended without
// rewriting the rest.
const db = new Promise<IDBDatabase>((ok, fail) => {
  const r = indexedDB.open("sleeve", 2);
  r.onupgradeneeded = () => {
    if (!r.result.objectStoreNames.contains("kv")) r.result.createObjectStore("kv");
    if (!r.result.objectStoreNames.contains("plays")) r.result.createObjectStore("plays", { autoIncrement: true });
  };
  r.onblocked = () => console.warn("IndexedDB upgrade blocked by another tab");
  r.onsuccess = () => {
    r.result.onversionchange = () => r.result.close();
    ok(r.result);
  };
  r.onerror = () => fail(r.error);
});
const kv = <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, store = "kv") =>
  db.then((d) => new Promise<T>((ok, fail) => {
    const r = fn(d.transaction(store, mode).objectStore(store));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }));
// Lyrics found online are kept here too (lyrics.ts), one entry a song.
export const idbGet = <T,>(key: string) => kv<T | undefined>("readonly", (s) => s.get(key));
export const idbPut = (key: string, value: unknown) => kv("readwrite", (s) => s.put(value, key));
export const idbDel = (key: string) => kv("readwrite", (s) => s.delete(key)).then(() => {});
const range = (prefix: string) => IDBKeyRange.bound(prefix, prefix + "\uffff");
export const idbKeys = (prefix: string) => kv<IDBValidKey[]>("readonly", (s) => s.getAllKeys(range(prefix)));
export const idbDelete = (prefix: string) => kv("readwrite", (s) => s.delete(range(prefix)));
export const idbBytes = (prefix: string) => kv<unknown[]>("readonly", (s) => s.getAll(range(prefix))).then((v) => new Blob([JSON.stringify(v)]).size);
export const idb: StateStorage = {
// Libraries saved before the move are still in localStorage until their first write here.
  getItem: async (k) => (await kv<string | undefined>("readonly", (s) => s.get(k))) ?? safeLsGet(k),
  setItem: (k, v) => kv("readwrite", (s) => s.put(v, k)).then(() => safeLsDel(k)),
  removeItem: (k) => kv("readwrite", (s) => s.delete(k)).then(() => {}),
};

// The queue and modes survive a relaunch (stored in IndexedDB so large queues never hit localStorage's 5 MB cap).
export const useStore = create<State>()(
  persist(
    (): State => ({ stack: [{ name: "home" }], ahead: [], query: "", queue: [], index: -1, added: 0, shuffle: false, shuffles: {}, repeat: "off", loading: false, error: "" }),
    { name: "player", storage: createJSONStorage(() => idb), partialize: ({ queue, index, added, original, source, radio, shuffle, shuffles, repeat, heard }) => ({ queue, index, added, original, source, radio, shuffle, shuffles, repeat, heard }) },
  ),
);
const { setState: set, getState: get } = useStore;

const MAX_HISTORY = 50;
const compact = (list: View[]) => list.filter((v, i) => i === 0 || viewKey(v) !== viewKey(list[i - 1]));

export const open = (view: View) => {
  const s = get();
  const current = s.stack.at(-1);
  if (current && viewKey(current) === viewKey(view)) {
    if (s.sheet) set({ sheet: undefined });
    return;
  }
  startViewSwitch();
  set((st) => {
    const top = st.stack.at(-1);
    if (top && viewKey(top) === viewKey(view)) return st.sheet ? { sheet: undefined } : st;
    const stack = [...st.stack, view];
    return { stack: stack.length > MAX_HISTORY ? stack.slice(-MAX_HISTORY) : stack, ahead: [], sheet: undefined };
  });
};
// Back and Forward walk the linear page history, as in a browser or Spotify.
export const back = () => {
  if (get().stack.length <= 1) return;
  startViewSwitch();
  set((s) => (s.stack.length > 1 ? { stack: s.stack.slice(0, -1), ahead: [s.stack.at(-1)!, ...s.ahead], sheet: undefined } : s));
};
export const forward = () => {
  if (!get().ahead.length) return;
  startViewSwitch();
  set((s) => (s.ahead.length ? { stack: [...s.stack, s.ahead[0]], ahead: s.ahead.slice(1), sheet: undefined } : s));
};
export const canBack = (s: State) => s.stack.length > 1;
export const canForward = (s: State) => s.ahead.length > 0;
export const go = (name: Root, _top = false) => open({ name });
// The Library filtered and ordered (the sidebar's Albums, Artists and Playlists, and Home's doors).
export const showLibrary = (libraryFilter?: LibraryFilter, librarySort?: "added") => (useSettings.setState({ libraryFilter, ...(librarySort && { librarySort }) }), go("library"));
// Opens that sheet, or closes it if it's the one showing.
export const toggleSheet = (sheet: State["sheet"]) => set((s) => ({ sheet: s.sheet === sheet ? undefined : sheet }));
export const report = (e: unknown) => (console.warn("Playback:", e), set({ error: e instanceof Error ? e.message : String(e), loading: false }));

// about, cover (a data URL of the image you picked, or a link to an imported playlist's own) and sort (how its page lists the songs) are yours to
// set; folder is the folder it's in. public: anyone with its link can see it (account.ts).
export type Playlist = { id: string; name: string; tracks: Track[]; about?: string; cover?: string; folder?: string; sort?: TrackSort; public?: boolean; at?: number; made?: string; saved?: { at: string; by: Profile }; look?: { colour: string; by?: { name: string; id?: string } }; spotify?: SpotifyLink; from?: "YouTube Music"; ytId?: string }; // from: the service it was imported from (Library's chip); made: the mix or radio it was saved from; look: its cover's colour and the radio's artist, to keep its cover
export type SortKey = "custom" | "title" | "artist" | "album" | "added" | "duration";
export type TrackSort = SortKey | `-${SortKey}`; // "-": the other way round, from a column header clicked again
export type Folder = { id: string; name: string; at?: number };
export type Followed = { id: string; name: string; thumb?: string; at?: number };
// pinned holds library keys (libraryKey), newest pin first. hidden songs and blocked artists are
// skipped wherever a queue moves on by itself, and left out of radio.
export type Library = { liked: Track[]; saved: Album[]; playlists: Playlist[]; followed: Followed[]; folders: Folder[]; pinned: string[]; hidden: Track[]; blocked: (Artist & { at?: number })[]; genres: { id: string; at?: number }[] };
const empty = (): Library => ({ liked: [], saved: [], playlists: [], followed: [], folders: [], pinned: ["liked", "local"], hidden: [], blocked: [], genres: [] });
// Spotify songs it had blanked (spotify.ts real) came over nameless before that was caught; they're dropped on load.
const blank = (t: Track) => t.id.startsWith("sp:") && !t.title;
// Version 1 pins Liked Songs for libraries made before it was pinned by default, and version 2 Local Files.
export const useLibrary = create<Library>()(persist(empty, { name: "library", storage: createJSONStorage(() => idb), version: 2, migrate: (s, v) => {
  const pinned = (s as Library).pinned ?? [], liked = v < 1 ? ["liked", ...pinned.filter((k) => k !== "liked")] : pinned;
  return { ...(s as Library), pinned: liked.includes("local") ? liked : [...liked.slice(0, liked.indexOf("liked") + 1), "local", ...liked.slice(liked.indexOf("liked") + 1)] };
}, merge: (saved, now) => {
  const s = { ...now, ...(saved as Partial<Library>) };
  return mended({ ...s, liked: s.liked.filter((t) => !blank(t)), playlists: s.playlists.map((p) => (p.tracks.some(blank) ? { ...p, tracks: p.tracks.filter((t) => !blank(t)) } : p)) });
} }));
// A song saved without its artists list (from a Jam or a friend's row) would break every page that reads it, so it gets an empty one.
const bare = (t: Track) => !Array.isArray(t.artists);
function mended(l: Library): Library {
  const fix = (ts: Track[]) => (ts.some(bare) ? ts.map((t) => (bare(t) ? { ...t, artists: [] } : t)) : ts);
  return { ...l, liked: fix(l.liked), playlists: l.playlists.map((p) => (p.tracks.some(bare) ? { ...p, tracks: fix(p.tracks) } : p)) };
}
useLibrary.subscribe((l, was) => { if ((l.liked !== was.liked || l.playlists !== was.playlists) && (l.liked.some(bare) || l.playlists.some((p) => p.tracks.some(bare)))) useLibrary.setState(mended(l)); });
const lib = useLibrary.setState;
// A deleted playlist's or folder's pages leave the history, so Back and Forward never land on one.
useLibrary.subscribe((l, was) => {
  if (l.playlists === was.playlists && l.folders === was.folders) return;
  const live = (v: View) => (v.name === "playlist" ? v.id === "liked" || l.playlists.some((p) => p.id === v.id) : v.name !== "folder" || l.folders.some((f) => f.id === v.id));
  useStore.setState((s) => {
    const nextStack = compact(s.stack.filter(live));
    const stack = nextStack.length ? nextStack : ([{ name: "home" }] as View[]);
    const topKey = viewKey(stack.at(-1)!);
    const ahead = compact(s.ahead.filter(live)).filter((v, i) => i > 0 || viewKey(v) !== topKey);
    return { stack, ahead };
  });
});
let toasts = 0;
// A sticky toast stays until replaced; one with the same text updates in place (import progress).
export const notify = (t: Omit<Toast, "id">) => {
  const current = get().toast;
  // Progress on the same thing updates in place and keeps the first cover it got, so it doesn't flick between songs.
  const same = current?.sticky && t.sticky && current.text === t.text;
  set({ toast: { ...t, id: same ? current.id : ++toasts, thumb: (same && current.thumb) || t.thumb } });
};

// A toast's View: opens what was just added or made, unless you're on its page already.
export function seeIt(v: View) {
  const here = get().stack.at(-1);
  if (here && viewKey(here) === viewKey(v)) return;
  return { label: tr("common.view"), run: () => (set({ toast: undefined }), open(v)) };
}

// Every library change goes through here: apply it, say so, offer Undo. Undo puts back only the
// lists this change touched. ponytail: an edit to the same list in between (a rename) is undone with it.
// When you last changed your library on purpose (here, or by confirming a warning), so sync can tell what
// you removed from what went missing (account.ts).
export let deliberate = 0;
export const meantIt = () => void (deliberate = Date.now());
// The website without an account: playing and changing the library ask you to sign up instead (account.ts sets guest).
export const gate = { guest: () => false };
export const needAccount = (track?: Track) => gate.guest() && (set({ dialog: { kind: "join", track } }), true);
function change(text: string, about: { title?: string; thumb?: string } | undefined, fn: (s: Library) => Partial<Library>, undoable = true, see?: View) {
  if (needAccount()) return;
  meantIt();
  const before = useLibrary.getState();
  const patch = fn(before);
  lib(patch);
  const restore = Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof Library]]));
  notify({ text, detail: about?.title, thumb: about?.thumb, action: see && seeIt(see), undo: undoable ? () => (meantIt(), lib(restore), set({ toast: undefined })) : undefined });
}

const has = (list: { id: string }[], id: string) => list.some((x) => x.id === id);
const orphan = (src?: string, l = useLibrary.getState()) => (src === "liked" ? !l.liked.length : !!src?.startsWith("playlist:") && !has(l.playlists, src.slice(9)));
const toggleIn = <T extends { id: string }>(list: T[], x: T) => (has(list, x.id) ? list.filter((y) => y.id !== x.id) : [{ ...x, at: Date.now() }, ...list]);
const playlist = (id: string) => useLibrary.getState().playlists.find((p) => p.id === id);
// Changing one yourself moves it up the Library's Recents (as playing does; opening doesn't). Syncs use edit, so they don't.
const mine = (id: string, fn: (p: Playlist) => Partial<Playlist>) => (touch(libraryKey("playlist", id)), edit(id, fn));
const edit = (id: string, fn: (p: Playlist) => Partial<Playlist>) => (s: Library) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, ...fn(p) } : p)) });
// A song as a list keeps it: without what only the queue cares about.
const entry = ({ rec: _, fresh: __, ...t }: Track): Track => ({ ...t, at: Date.now() });

// The liked song that's this one: the same id, or the same song from another source or in another script
// (sameSong). Liked Songs is filed by id and by song once per change, not once per look.
const filed = new WeakMap<Track[], Map<string, Track[]>>();
export function likedAs(t: Track, liked = useLibrary.getState().liked) {
  let m = filed.get(liked);
  if (!m) {
    filed.set(liked, (m = new Map()));
    for (const x of liked) for (const k of [x.id, songOf(x)]) m.set(k, [...(m.get(k) ?? []), x]);
  }
  return [...(m.get(t.id) ?? []), ...(m.get(songOf(t)) ?? [])].find((x) => sameSong(x, t));
}
export const toggleLike = (t: Track, stationId?: string, silentNote = false) => {
  const mine = likedAs(t), on = stationId ? useNonstop.getState().stations.find((s) => s.id === stationId) : stationOf(get().source);
  if (!mine) void original([t]);
  if (!mine && on && (t.fresh || !knownLibrarySong(t))) {
    useNonstop.setState((n) => ({
      found: [{ t: entry(t), on: on.id, at: Date.now() }, ...n.found.filter((f) => !sameSong(f.t, t))],
      stations: silentNote ? n.stations : n.stations.map((s) => (s.id === on.id ? { ...s, notes: [...s.notes, { at: Date.now(), kind: "like" as const, title: t.title }].slice(-80) } : s)),
    }));
  }
  void ytLike(recording(t), !mine).catch((e) => console.warn("Couldn't like it on YouTube Music:", e)); // with Likes Both Ways on
  touch(libraryKey("liked"));
  change(mine ? tr("store.removedFromLiked") : tr("store.addedToLiked"), t, (s) => ({ liked: mine ? s.liked.filter((x) => x !== mine) : [entry(t), ...s.liked] }), true, mine ? undefined : { name: "playlist", id: "liked" });
  if (!mine) set((s) => (s.toast ? { toast: { ...s.toast, action: { label: tr("app.playlists"), run: () => set({ toast: undefined, dialog: { kind: "saved", track: t } }) } } } : s));
};
// Several picked in a list: all in, or all out, with one Undo.
export const likeAll = (ts: Track[], on: boolean) => (
  on && void original(ts),
  touch(libraryKey("liked")),
  change(on ? tr("store.addedToLiked") : tr("store.removedFromLiked"), { title: tc("song", ts.length), thumb: ts[0]?.thumb }, (s) => {
    const mine = new Set(ts.map((t) => likedAs(t, s.liked)));
    return { liked: on ? [...ts.filter((t) => !likedAs(t, s.liked)).map(entry), ...s.liked] : s.liked.filter((x) => !mine.has(x)) };
  }, true, on ? { name: "playlist", id: "liked" } : undefined));
// Once: a song liked twice under two ids or spellings, from before likes knew them as one, becomes one,
// with the names you had first and the version you liked last. And songs titled in Cyrillic or Greek look
// for their YouTube copy again, now that titles match across scripts (they often found the music video).
function tidy() {
  try { if (localStorage.sameSongs) return; } catch {}
  safeLsSet("sameSongs", "1");
  const l = useLibrary.getState(), kept: Track[] = [], at = new Map<string, number[]>();
  for (const x of [...l.liked].reverse()) {
    const same = at.get(songOf(x)) ?? [], i = same.find((i) => sameSong(kept[i], x));
    if (i === undefined) at.set(songOf(x), [...same, kept.push(x) - 1]);
    else kept[i] = { ...x, title: kept[i].title, artists: kept[i].artists, album: kept[i].album, at: kept[i].at };
  }
  if (kept.length < l.liked.length) lib({ liked: kept.reverse() });
  findAgain([...l.liked, ...l.hidden, ...l.playlists.flatMap((p) => p.tracks)].filter((t) => foundWhenPlayed(t.id) && /[\u0370-\u03ff\u0400-\u04ff]/.test(t.title)).map((t) => t.id));
}
if (useLibrary.persist.hasHydrated()) tidy();
else useLibrary.persist.onFinishHydration(tidy);
// The queue keeps only songs still in the list it came from, so unliking (or a sync) shrinks it too. The song
// playing, ones you queued and Autoplay's stay. A list that's gone leaves just the song playing.
function prune(l = useLibrary.getState()) {
  const { queue, index, added, original, source } = get();
  if (!source || !queue.length) return;
  if (orphan(source, l)) return set((s) => ({ queue: s.queue.slice(0, s.index + 1), original: undefined, added: 0, source: undefined }));
  const pl = source.startsWith("playlist:") && l.playlists.find((p) => p.id === source.slice(9)), ids = pl && new Set(pl.tracks.map((t) => t.id));
  if (source !== "liked" && !ids) return;
  const keep = (t: Track, i: number) => i === index || (i > index && i <= index + added) || t.auto || t.rec || (ids ? ids.has(t.id) : !!likedAs(t, l.liked));
  const rest = queue.filter(keep);
  if (rest.length === queue.length) return;
  const left = new Set(rest.map((t) => t.id));
  set({ queue: rest, index: index - queue.slice(0, index).filter((t, i) => !keep(t, i)).length, original: original?.filter((t) => left.has(t.id)) });
}
const settle = () => useLibrary.persist.hasHydrated() && useStore.persist.hasHydrated() && prune();
useLibrary.persist.onFinishHydration(settle);
useStore.persist.onFinishHydration(settle);
settle();
useLibrary.subscribe((l) => void (useLibrary.persist.hasHydrated() && prune(l)));
export const toggleSave = (a: Album, on = !has(useLibrary.getState().saved, a.id)) =>
  change(on ? tr("store.savedToLibrary") : tr("store.removedFromLibrary"), a, (s) => ({ saved: toggleIn(s.saved, a) }), true, on ? { name: "collection", id: a.id } : undefined);
// Several at once, quietly (the artists picked when you first open Mixtape).
export const follow = (artists: Followed[]) =>
  needAccount() ||
  lib((s) => ({ followed: [...artists.filter((a) => !has(s.followed, a.id)).map((a) => ({ ...a, at: Date.now() })), ...s.followed] }));
export const toggleFollow = (a: Followed, on = !has(useLibrary.getState().followed, a.id)) =>
  change(on ? tr("store.following") : tr("store.unfollowed"), { title: a.name, thumb: a.thumb }, (s) => ({ followed: toggleIn(s.followed, a) }), true, on ? { name: "artist", id: a.id } : undefined);
// A genre kept in your library opens its live page, rather than freezing it into a playlist.
export const toggleGenre = (id: string, on = !has(useLibrary.getState().genres, id)) =>
  change(on ? tr("store.savedToLibrary") : tr("store.removedFromLibrary"), { title: id }, (s) => ({ genres: toggleIn(s.genres, { id }) }), true, on ? { name: "genre", id } : undefined);
export const addToPlaylist = (id: string, tracks: Track[]) => (
  void original(tracks),
  change(tr("store.addedToName", { name: playlist(id)?.name ?? "" }), tracks[0], mine(id, (p) => ({ tracks: [...p.tracks, ...tracks.map(entry)] })), true, { name: "playlist", id }));
export const removeFromPlaylist = (id: string, at: number[]) =>
  change(tr("store.removedFromName", { name: playlist(id)?.name ?? "" }), at.length > 1 ? { title: tc("song", at.length), thumb: playlist(id)?.tracks[at[0]]?.thumb } : playlist(id)?.tracks[at[0]], mine(id, (p) => ({ tracks: p.tracks.filter((_, i) => !at.includes(i)) })));
// Rows picked together move together, in their order, to either side of the one they're dropped on.
export const movePlaylistTrack = (id: string, from: number[], to: number) =>
  lib(mine(id, (p) => {
    if (from.includes(to)) return {};
    const rest = p.tracks.filter((_, i) => !from.includes(i));
    const at = rest.indexOf(p.tracks[to]) + (from[0] < to ? 1 : 0);
    return { tracks: [...rest.slice(0, at), ...from.map((i) => p.tracks[i]), ...rest.slice(at)] };
  }));
// A public playlist's name and description are seen by others, so they keep clear of slurs and swearing (rude.ts).
const seen = (id: string, text: string) => !!playlist(id)?.public && rude(text) && (notify({ text: tr("common.notSaved"), detail: tr("common.rudeBlocked"), warn: true }), true);
export const renamePlaylist = (id: string, name: string) => seen(id, name) || lib(mine(id, () => ({ name })));
export const describePlaylist = (id: string, about: string) => seen(id, about) || lib(mine(id, () => ({ about })));
// A saved mix follows the live one: its songs become the mix's songs now (only when they changed, so nothing syncs for nothing).
export const followSaved = (id: string, { name, about, cover, tracks }: Playlist) => {
  const p = playlist(id), now = { name, about, cover, tracks };
  if (p && JSON.stringify(now) !== JSON.stringify({ name: p.name, about: p.about, cover: p.cover, tracks: p.tracks })) lib(edit(id, () => now));
};
// A saved playlist its owner stopped sharing (made private or deleted) leaves your Library. Not undoable: it can't come back.
export function unshared(id: string) {
  const p = playlist(id);
  if (p) change(tr("store.noLongerShared"), { title: p.name, thumb: p.cover ?? p.tracks[0]?.thumb }, (s) => ({ playlists: s.playlists.filter((x) => x.id !== id), pinned: s.pinned.filter((k) => k !== libraryKey("playlist", id)) }), false);
}
export const keepUp = (id: string, tracks: Track[]) => playlist(id)?.tracks.map((t) => t.id).join() === tracks.map((t) => t.id).join() || lib(edit(id, () => ({ tracks })));
export const sortPlaylist = (id: string, sort: TrackSort) => lib(edit(id, () => ({ sort })));
export const setCover = (id: string, cover?: string) => change(cover ? tr("store.coverChanged") : tr("store.coverRemoved"), { title: playlist(id)?.name, thumb: cover }, mine(id, () => ({ cover })));
// Settings → Danger Zone. Both come back with Undo on the toast.
export const deleteAllPlaylists = () => change(tr("store.playlistsDeleted"), undefined, (s) => ({ playlists: [], folders: [], pinned: s.pinned.filter((k) => !/^(playlist|folder):/.test(k)) }));
export const clearLibrary = () => change(tr("store.libraryCleared"), undefined, () => ({ ...empty() }));
export function deletePlaylist(id: string) {
  const p = playlist(id);
  if (p) change(tr("store.playlistDeleted"), { title: p.name, thumb: p.cover ?? p.tracks[0]?.thumb }, (s) => ({ playlists: s.playlists.filter((x) => x.id !== id), pinned: s.pinned.filter((k) => k !== libraryKey("playlist", id)) }));
}
// Its copy goes straight after it, in the same folder.
export function duplicatePlaylist(id: string) {
  const p = playlist(id);
  if (!p) return;
  const { saved: _, ...own } = p, copy = { ...own, id: crypto.randomUUID(), name: tr("store.playlistCopyName", { name: p.name }), at: Date.now() }; // a duplicate is yours to change
  change(tr("store.playlistDuplicated"), { title: copy.name, thumb: p.cover ?? p.tracks[0]?.thumb }, (s) => {
    const at = s.playlists.findIndex((x) => x.id === id);
    return { playlists: [...s.playlists.slice(0, at + 1), copy, ...s.playlists.slice(at + 1)] };
  }, true, { name: "playlist", id: copy.id });
  return copy.id;
}
// An empty one opens straight onto its page, which says enough; one made from a song gets a toast.
// Its twin on Spotify (spotify.ts syncLinked). pull: changes there come here; push: changes here go there; both:
// merged. base: the songs (songOf keys) Spotify had after the last sync, to tell an add from a removal.
export type SpotifyLink = { id: string; pull?: true; push?: true; base: string[] };
export const setTwin = (id: string, p: Partial<Pick<Playlist, "spotify" | "tracks" | "ytId" | "from">>) => lib(mine(id, () => p));
export function newPlaylist(tracks: Track[] = [], folder?: string, name?: string, cover?: string, made?: string, look?: Playlist["look"]) {
  if (needAccount()) return "";
  const p: Playlist = { id: crypto.randomUUID(), name: name || tr("store.defaultPlaylistName", { n: useLibrary.getState().playlists.length + 1 }), tracks: tracks.map(entry), at: Date.now(), ...(folder && { folder }), ...(cover && { cover }), ...(made && { made }), ...(look && { look }) };
  if (tracks.length) change(tr("store.addedToName", { name: p.name }), tracks[0], (s) => ({ playlists: [...s.playlists, p] }), false, { name: "playlist", id: p.id });
  else lib((s) => ({ playlists: [...s.playlists, p] }));
  return p.id;
}

// Every import (Settings → Library → Past Imports) keeps what it added, so it can be undone for 7 days, and
// Stop mid-import takes all of it back. Whatever is new in the library between its start and end is its.
// ponytail: a like you make by hand while an import runs counts as the import's; tag entries if that bites.
type Added = { playlists: string[]; liked: string[]; saved: string[]; followed: string[] };
export type Run = Added & { id: string; from: string; name: string; at: number; start?: number; songs: number };
export const useImports = create<{ runs: Run[] }>()(persist(() => ({ runs: [] as Run[] }), { name: "imports", storage: createJSONStorage(() => idb) }));
const ids = (l = useLibrary.getState()) => ({ playlists: new Set(l.playlists.map((x) => x.id)), liked: new Set(l.liked.map((x) => x.id)), saved: new Set(l.saved.map((x) => x.id)), followed: new Set(l.followed.map((x) => x.id)) });
const importEvent = (from: string): UsageEvent =>
  from.startsWith("Spotify") ? "import_spotify"
    : from === "Apple Music" ? "import_apple"
    : from === "YouTube Music" || from === "YouTube" ? "import_ytm"
    : from === "Deezer" ? "import_deezer"
    : from === "SoundCloud" ? "import_soundcloud"
    : "import_file";
export function begin(from: string) {
  const was = ids(), start = Date.now();
  const added = (): Added => { const now = ids(); return { playlists: [...now.playlists].filter((x) => !was.playlists.has(x)), liked: [...now.liked].filter((x) => !was.liked.has(x)), saved: [...now.saved].filter((x) => !was.saved.has(x)), followed: [...now.followed].filter((x) => !was.followed.has(x)) }; };
  return {
    done: (name: string) => {
      const a = added(), songs = a.liked.length + useLibrary.getState().playlists.filter((p) => a.playlists.includes(p.id)).reduce((n, p) => n + p.tracks.length, 0);
      if (Object.values(a).some((x) => x.length)) {
        useImports.setState((s) => ({ runs: [{ id: crypto.randomUUID(), from, name, at: Date.now(), start, songs, ...a }, ...s.runs].slice(0, 30) }));
        track(importEvent(from));
      }
    },
    back: () => takeBack(added()),
  };
}
const takeBack = (a: Added) => lib((s) => ({ playlists: s.playlists.filter((x) => !a.playlists.includes(x.id)), liked: s.liked.filter((x) => !a.liked.includes(x.id)), saved: s.saved.filter((x) => !a.saved.includes(x.id)), followed: s.followed.filter((x) => !a.followed.includes(x.id)), pinned: s.pinned.filter((k) => !a.playlists.some((id) => k === libraryKey("playlist", id))) }));
// Everything a service's imports brought (Disconnect → Remove Music): each run taken back, and its tagged playlists.
// Liked songs swapped from videos since (import.ts swapVideos) have new ids, so a like made during a run goes too.
// ponytail: runs from before swapVideos kept their ids have no start, so the 5 minutes before the run ended stand in.
export function dropImports(from: string) {
  const rs = useImports.getState().runs.filter((r) => r.from === from), was = useLibrary.getState();
  const during = (t: Track) => !t.file && rs.some((r) => t.at! >= (r.start ?? r.at - 300_000) && t.at! <= r.at);
  rs.forEach(takeBack), lib((s) => ({ playlists: s.playlists.filter((p) => p.from !== from), liked: s.liked.filter((t) => !during(t)) }));
  useImports.setState((s) => ({ runs: s.runs.filter((r) => r.from !== from) }));
  const now = useLibrary.getState(), gone = (a: { id: string }[], b: { id: string }[]) => a.filter((x) => !b.some((y) => y.id === x.id)).length;
  const gl = gone(was.liked, now.liked), gp = gone(was.playlists, now.playlists), gs = gone(was.saved, now.saved), gf = gone(was.followed, now.followed);
  const what = [gl && tc("likedSong", gl), gp && tc("playlist", gp), gs && tc("album", gs), gf && tc("artist", gf)].filter(Boolean);
  notify({ text: tr("store.removedFromService", { from }), detail: what.join(", ") || tr("store.nothingLeftFromService", { from }) });
}
export const undoRun = (r: Run) => (takeBack(r), useImports.setState((s) => ({ runs: s.runs.filter((x) => x.id !== r.id) })), notify({ text: tr("store.importUndone"), detail: r.name }));

// Public: anyone with its link can see it and play it (account.ts playlistLink).
export const setPublic = (id: string, on: boolean) => on && [playlist(id)?.name, playlist(id)?.about].some(rude) ? notify({ text: tr("store.cantMakePublic"), detail: tr("common.rudeBlocked"), warn: true }) :
  change(on ? tr("store.playlistPublic") : tr("store.playlistPrivate"), { title: on ? tr("store.playlistPublicDetail") : playlist(id)?.name }, mine(id, () => ({ public: on || undefined })));
// Someone's shared playlist in your Library, as Spotify saves one: it follows theirs (follow) and can't be changed, only
// duplicated. saved: its "<owner>/<playlist>" and owner, so it's saved once, counts as a save and shows whose it is.
export function copyPlaylist({ public: _, folder: __, ...p }: Playlist, saved?: Playlist["saved"]) {
  const copy = { ...p, id: crypto.randomUUID(), at: Date.now(), ...(saved && { saved }) };
  change(tr("store.savedToYourLibrary"), { title: p.name, thumb: p.cover ?? p.tracks[0]?.thumb }, (s) => ({ playlists: [...s.playlists, copy] }), true, { name: "playlist", id: copy.id });
  return copy.id;
}

// Folders hold playlists (one level, as in Spotify's sidebar). Deleting one keeps its playlists.
export function newFolder(playlists: string[] = []) {
  if (needAccount()) return "";
  const f = { id: crypto.randomUUID(), name: tr("store.defaultFolderName", { n: useLibrary.getState().folders.length + 1 }), at: Date.now() };
  lib((s) => ({ folders: [...s.folders, f], playlists: s.playlists.map((p) => (playlists.includes(p.id) ? { ...p, folder: f.id } : p)) }));
  return f.id;
}
export const renameFolder = (id: string, name: string) => lib((s) => ({ folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)) }));
export function deleteFolder(id: string) {
  const f = useLibrary.getState().folders.find((x) => x.id === id);
  if (f) change(tr("store.folderDeleted"), { title: f.name }, (s) => ({ folders: s.folders.filter((x) => x.id !== id), playlists: s.playlists.map((p) => (p.folder === id ? { ...p, folder: undefined } : p)), pinned: s.pinned.filter((k) => k !== libraryKey("folder", id)) }));
}
export function moveToFolder(id: string, folder?: string) {
  const name = folder ? useLibrary.getState().folders.find((f) => f.id === folder)?.name : undefined;
  change(name ? tr("store.movedToFolder", { name }) : tr("store.movedOutOfFolder"), { title: playlist(id)?.name, thumb: playlist(id)?.cover ?? playlist(id)?.tracks[0]?.thumb }, edit(id, () => ({ folder })));
}

// What the Library page lists, by kind and id: "liked" and "local" are one of a kind.
export type LibraryKind = "liked" | "local" | "playlist" | "folder" | "album" | "artist" | "genre";
export const libraryKey = (kind: LibraryKind, id = "") => (id ? `${kind}:${id}` : kind);
export const togglePin = (key: string) => needAccount() || lib((s) => ({ pinned: s.pinned.includes(key) ? s.pinned.filter((k) => k !== key) : [key, ...s.pinned] }));

// Hiding a song, or every song by an artist. They stay where they are, dimmed, and play when you pick
// them yourself; a queue moving on by itself passes over them.
export const toggleHide = (t: Track) =>
  change(has(useLibrary.getState().hidden, t.id) ? tr("store.songUnhidden") : tr("store.songHidden"), t, (s) => ({ hidden: toggleIn(s.hidden, entry(t)) }));
export const artistKey = (a: Artist) => a.id ?? a.name.toLowerCase();
export function toggleBlock(a: Artist) {
  const on = useLibrary.getState().blocked.some((b) => artistKey(b) === artistKey(a));
  change(on ? tr("store.hearAgain", { name: a.name }) : tr("store.wontHear", { name: a.name }), { title: on ? undefined : tr("store.wontHearDetail") }, (s) => ({
    blocked: on ? s.blocked.filter((b) => artistKey(b) !== artistKey(a)) : [{ id: a.id, name: a.name, at: Date.now() }, ...s.blocked],
  }));
}
let off: { hidden: Track[]; blocked: Artist[]; ids: Set<string>; artists: Set<string> } | undefined;
export function skipped(t: Track) {
  const { hidden, blocked } = useLibrary.getState();
  if (off?.hidden !== hidden || off.blocked !== blocked)
    off = { hidden, blocked, ids: new Set(hidden.map((x) => x.id)), artists: new Set(blocked.flatMap((b) => [b.name.toLowerCase(), ...(b.id ? [b.id] : [])])) };
  return off.ids.has(t.id) || (!!t.explicit && useSettings.getState().explicit === "skip") || t.artists.some((a) => off!.artists.has(a.name.toLowerCase()) || (!!a.id && off!.artists.has(a.id)));
}

// Replaces the whole library from an export file; Undo brings the old one back.
export const restoreLibrary = (l: Partial<Library> & Pick<Library, "liked" | "saved" | "playlists">) =>
  change(tr("store.libraryRestored"), { title: `${tc("likedSong", l.liked.length)}, ${tc("playlist", l.playlists.length)}, ${tc("album", l.saved.length)}` }, () => ({ ...empty(), ...l }), true, { name: "library" });

// Songs from some lists come without an album or a length (a music video has neither), and ones kept
// before artists were read properly can have two in one ("Jazeek & Luciano"). Each is looked up once a
// launch, two at a time, from its own entry on YT Music, and the answer written back wherever it's kept.
// Songs found on YouTube when played (deezer.ts) have no entry there to read.
const needsFill = (t: Track) => !t.file && !foundWhenPlayed(t.id) && (t.album === undefined || !t.duration || (!t.albumId && t.artists.some((a) => credits(a.name).length > 1)));
const asked = new Set<string>();
const toFill: Track[] = [];
let filling = 0;
export function fill(tracks: Track[]) {
  for (const t of tracks) if (needsFill(t) && !asked.has(t.id)) asked.add(t.id), toFill.push(t);
  while (filling < 2 && toFill.length) void fillNext();
}
async function fillNext() {
  filling++;
  for (let t; (t = toFill.shift()); ) {
    const d = await details(t.id).catch(() => undefined);
    if (d) {
      patch(t.id, { album: d.album ?? t.album ?? "", ...(d.albumId && { albumId: d.albumId }), ...(!t.duration && d.duration && { duration: d.duration }), ...(d.artists.length && (d.albumId || !t.stranger || d.artists.length > t.artists.length) && { artists: d.artists }) });
      if (isCompilationAlbum(d.album) || !t.thumb) covers([{ ...t, album: d.album ?? t.album }], false);
    }
  }
  filling--;
}
// A single that plays takes its release's artists too (yt.ts releaseArtists).
const credit = (t: Track) => void releaseArtists(t).then((more) => more.length && patch(t.id, { artists: [...t.artists, ...more] }));
// Changes songs wherever they're kept: your lists, the queue, recently played.
export const patch = (id: string, p: Partial<Track>) => patchAll(new Map([[id, p]]));
export function patchAll(ps: Map<string, Partial<Track>>) {
  const fix = (list: Track[]) => (list.some((x) => ps.has(x.id)) ? list.map((x) => (ps.has(x.id) ? { ...x, ...ps.get(x.id) } : x)) : list);
  const l = useLibrary.getState();
  const liked = fix(l.liked), hidden = fix(l.hidden), playlists = l.playlists.map((pl) => ((t) => (t === pl.tracks ? pl : { ...pl, tracks: t }))(fix(pl.tracks)));
  if (liked !== l.liked || hidden !== l.hidden || playlists.some((pl, i) => pl !== l.playlists[i])) lib({ liked, hidden, playlists });
  set((s) => ({ queue: fix(s.queue), ...(s.held && ps.has(s.held.id) && { held: { ...s.held, ...ps.get(s.held.id) } }) }));
  const n = useNonstop.getState(), stations = n.stations.map((st) => {
    const seeds = fix(st.seeds);
    const trail = st.trail?.some((p) => ps.has(p.t.id)) ? st.trail.map((p) => (ps.has(p.t.id) ? { ...p, t: { ...p.t, ...ps.get(p.t.id) } } : p)) : st.trail;
    return seeds === st.seeds && trail === st.trail ? st : { ...st, seeds, trail };
  }), found = n.found.some((f) => ps.has(f.t.id)) ? n.found.map((f) => (ps.has(f.t.id) ? { ...f, t: { ...f.t, ...ps.get(f.t.id) } } : f)) : n.found;
  if (found !== n.found || stations.some((st, i) => st !== n.stations[i])) useNonstop.setState({ stations, found });
  useHistory.setState((s) => ({ recent: ((r) => (r === s.recent ? r : r.filter((x, i) => r.findIndex((y) => y.id === x.id) === i)))(fix(s.recent)) })); // two copies linked to one file are one song
  // And in the plays kept for History, Most Played and the mixes. ponytail: reads every play each time; an index on id if that slows.
  void db.then((d) => { const r = d.transaction("plays", "readwrite").objectStore("plays").openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; const p = c.value as Play; if (ps.has(p.t.id)) c.update({ ...p, t: { ...p.t, ...ps.get(p.t.id) } }); c.continue(); }; }).catch(() => {});
}

// An artist found renamed (yt.ts checkNames) is renamed in every song you keep, and in the artists you follow.
useNames.subscribe(async (now, was) => {
  if (!Object.keys(now).some((n) => now[n] && !was[n])) return;
  const old = (a: { id?: string; name: string }) => nameOf(a.name, a.id) !== a.name, kept: Track[] = [];
  await plays((p) => (kept.push(p.t), true)).catch(() => {});
  const l = useLibrary.getState();
  kept.push(...l.liked, ...l.hidden, ...l.playlists.flatMap((pl) => pl.tracks), ...get().queue, ...useHistory.getState().recent);
  const fixed = new Map(kept.filter((t) => t.artists.some(old)).map((t) => [t.id, { artists: t.artists.map((a) => ({ ...a, name: nameOf(a.name, a.id) })) }]));
  if (fixed.size) patchAll(fixed);
  if (l.followed.some(old)) lib((s) => ({ followed: s.followed.map((a) => ({ ...a, name: nameOf(a.name, a.id) })) }));
});

// Takes songs out of everywhere they're kept (a file removed from Mixtape). One playing stops, and the
// song after it waits in its place.
export function forget(ids: string[]) {
  const out = new Set(ids);
  const gone = (x: Track) => out.has(x.id);
  const keep = (list: Track[]) => (list.some(gone) ? list.filter((x) => !gone(x)) : list);
  const l = useLibrary.getState();
  const liked = keep(l.liked), hidden = keep(l.hidden), playlists = l.playlists.map((pl) => ((t) => (t === pl.tracks ? pl : { ...pl, tracks: t }))(keep(pl.tracks)));
  if (liked !== l.liked || hidden !== l.hidden || playlists.some((pl, i) => pl !== l.playlists[i])) lib({ liked, hidden, playlists });
  const { queue, index, added, original } = get();
  const stop = !!queue[index] && gone(queue[index]);
  if (stop) latest++, pause(), audio.removeAttribute("src"), audio.load(), (resume.time = 0);
  const rest = keep(queue);
  const before = queue.slice(0, index).filter(gone).length;
  set({
    queue: rest,
    original: original && keep(original),
    index: Math.min(index - before, rest.length - 1),
    added: ((n) => (stop && n ? n - 1 : n))(added - queue.slice(index + 1, index + 1 + added).filter(gone).length), // the next one queued may now be playing
    ...(stop && { loading: false }),
  });
  useHistory.setState((s) => ({ recent: keep(s.recent) }));
}
// Another account (or none): nothing plays, and the queue, pages and sheets are a new install's. A new version's banner stays.
export function resetPlayer() {
  stopPreview(false);
  latest++, pause(), players.forEach((p) => (p.removeAttribute("src"), p.load())), (resume.time = 0);
  set({ ...useStore.getInitialState(), update: get().update });
}

// When each thing in your library was last opened or played from, for the Library's Recents order.
export const useRecents = create<Record<string, number>>()(persist(() => ({}), { name: "recents", storage: createJSONStorage(() => idb) }));
export const touch = (key: string) => useRecents.setState({ [key]: Date.now() });

// Recent searches, Spotify-style: what you searched for and what you opened from the results. Last 10.
export type RecentSearch = { id: string; kind: "query" | "artist" | "album" | "track"; title: string; subtitle?: string; thumb?: string; track?: Track };
export const useRecentSearches = create<{ items: RecentSearch[] }>()(persist(() => ({ items: [] as RecentSearch[] }), { name: "recent_searches", storage: createJSONStorage(() => idb) }));
export function addRecentSearch(item: RecentSearch) {
  if (usePrivate.getState().on || !useSettings.getState().history) return;
  useRecentSearches.setState((s) => ({ items: [item, ...s.items.filter((x) => x.id !== item.id)].slice(0, 10) }));
}

// Listening history. A play counts after 30 s of listening (all of a shorter song), as on Spotify. recent
// is the last 50 songs, newest first, one entry per song however many copies it has (sameSong), read once
// at launch and kept up to date here.
export type Play = { t: Track; at: number; from?: string }; // from: the queue it played in (a library key), for History's sittings; older plays have none
export const useHistory = create<{ recent: Track[] }>()(() => ({ recent: [] }));
const RECENT = 50;
const remember = (t: Track, list: Track[]) => [t, ...list.filter((x) => !sameSong(x, t))].slice(0, RECENT);
void (async () => {
  const seen: Track[] = [];
  await plays((p) => (seen.length < RECENT && !seen.some((x) => sameSong(x, p.t)) && seen.push(p.t), seen.length < RECENT)).catch(() => {});
  useHistory.setState((s) => ({ recent: [...s.recent, ...seen.filter((t) => !s.recent.some((x) => sameSong(x, t)))].slice(0, RECENT) }));
  // Plays kept before songs were kept up to date in them: each music video becomes its song, and a file's "X - Topic"
  // just X. Once; after that only plays newer than the last sweep, since patchAll keeps them up to date.
  // (swept2: everyone's whole history is read once more, for artists' names in your language, see ownNames.)
  let sweptRaw: string | null = null;
  try { sweptRaw = localStorage.swept2 ?? null; } catch {}
  const from = Number(sweptRaw ?? -1), olds = new Map<string, Track>();
  let last = from;
  await plays((p, key) => (last = Math.max(last, key), olds.set(p.t.id, p.t), key > from)).catch(() => {});
  const vids = [...olds.values()].filter((t) => !t.albumId && !t.file && /^[\w-]{11}$/.test(t.id)), songs = await asSongs(vids);
  const topic = [...olds.values()].filter((t) => t.artists.some((a) => / - topic$/i.test(a.name)));
  patchAll(new Map([...topic.map((t) => [t.id, { artists: t.artists.map((a) => ({ ...a, name: a.name.replace(/\s*-\s*topic$/i, "") })) }] as const), ...vids.flatMap((t, i) => (songs[i].id !== t.id ? [[t.id, shownAs(t, songs[i])] as const] : []))]));
  safeLsSet("swept2", String(last));
  const own = (l = useLibrary.getState()) => void ownNames([...olds.values(), ...l.liked, ...l.hidden, ...l.playlists.flatMap((p) => p.tracks), ...get().queue]);
  useLibrary.persist.hasHydrated() ? own() : useLibrary.persist.onFinishHydration(own);
})();
// A private session (Settings → Privacy, until Mixtape quits or 6 hours pass) or history switched off: plays aren't kept.
export const usePrivate = create<{ on: boolean }>()(() => ({ on: false }));
let privateEnds: ReturnType<typeof setTimeout> | undefined;
usePrivate.subscribe((s) => {
  clearTimeout(privateEnds);
  if (s.on) privateEnds = setTimeout(() => usePrivate.setState({ on: false }), 6 * 3600_000);
});
function logPlay(t: Track) {
  if (usePrivate.getState().on || !useSettings.getState().history) return;
  const { rec: _, at: __, via: ___, ...track } = t;
  void kv("readwrite", (s) => s.add({ t: track, at: Date.now(), from: get().source } satisfies Play), "plays").catch(() => {});
  useHistory.setState((s) => ({ recent: remember(track, s.recent) }));
  void import("./genres").then((g) => g.learn(track.artists.map((a) => a.name))).catch(() => {});
}
// Plays newest first, each handed to each until it returns false; before: a key to carry on from.
export async function plays(each: (p: Play, key: number) => boolean, before?: number) {
  const d = await db;
  return new Promise<void>((ok, fail) => {
    const r = d.transaction("plays").objectStore("plays").openCursor(before === undefined ? null : IDBKeyRange.upperBound(before, true), "prev");
    r.onsuccess = () => {
      const c = r.result;
      if (c && each(c.value as Play, c.key as number)) c.continue();
      else ok();
    };
    r.onerror = () => fail(r.error);
  });
}
// Plays from elsewhere (Spotify's recently played), put in time order among yours; ones already in are skipped.
// ponytail: rewrites the whole history, fine for tens of thousands of plays.
export async function addPlays(add: Play[]) {
  if (!useSettings.getState().history || !add.length) return;
  // Read and rewritten in one transaction, so a play logged meanwhile isn't lost.
  const tx = (await db).transaction("plays", "readwrite"), s = tx.objectStore("plays"), r = s.getAll();
  let sorted: Play[] = [];
  r.onsuccess = () => {
    const had = new Set((r.result as Play[]).map((p) => `${p.t.id} ${p.at}`));
    sorted = [...r.result, ...add.filter((p) => !had.has(`${p.t.id} ${p.at}`))].sort((a, b) => a.at - b.at);
    s.clear();
    for (const p of sorted) s.add(p);
  };
  await new Promise((ok, fail) => ((tx.oncomplete = ok), (tx.onerror = () => fail(tx.error))));
  const seen: Track[] = [];
  for (const p of sorted.reverse()) if (!seen.some((x) => sameSong(x, p.t)) && seen.push(p.t) >= RECENT) break;
  useHistory.setState({ recent: seen });
  const counts = new Map<string, number>();
  for (const p of add) for (const a of p.t.artists) counts.set(a.name, (counts.get(a.name) ?? 0) + 1);
  const topNames = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([n]) => n);
  if (topNames.length) void import("./genres").then((g) => g.learn(topNames)).catch(() => {});
}
export function clearHistory(quiet?: boolean) {
  // Recently Played empties once the plays are gone, so Home (which reads them again then) can't read them mid-clear.
  void kv("readwrite", (s) => s.clear(), "plays").finally(() => useHistory.setState({ recent: [] }));
  if (quiet) return; // signing out: the account's plays aren't yours to clear here
  notify({ text: tr("store.historyCleared") });
  // And the Spotify plays the server fetched for it (spotify_history), so they're gone there too.
  void import("./account").then(({ table, useAccount }) => { const id = useAccount.getState().user?.id; if (id) return table(`spotify_plays?user_id=eq.${id}`, { method: "DELETE" }); }).catch(() => {});
}

const onlineChange = (cb: () => void) => (addEventListener("online", cb), addEventListener("offline", cb), () => (removeEventListener("online", cb), removeEventListener("offline", cb)));
export const useOnline = () => useSyncExternalStore(onlineChange, () => navigator.onLine);

// Two players, so the next track can buffer under this one (gapless) and fade in over it (crossfade).
// audio is whichever is playing now; the other is idle, buffering, or fading out.
type AudioPlayer = HTMLAudioElement | NativePlayer;
const players: AudioPlayer[] = useNativeAudio ? [new NativePlayer(0), new NativePlayer(1)] : [new Audio(), new Audio()];
export const audioElements: readonly AudioPlayer[] = players;
// On the web the song streams from another site; without CORS mode the equalizer's Web Audio would get silence.
if (!inApp) for (const p of players) if (p instanceof HTMLAudioElement) p.crossOrigin = "anonymous";
export let audio: AudioPlayer = players[0];
// Dev only: a hot update would build a second store with its own players, and the old one plays on and still answers the menu bar's buttons. Reload instead.
import.meta.hot?.accept(() => location.reload());
const other = () => (audio === players[0] ? players[1] : players[0]);

// After a relaunch nothing is loaded yet: Play picks up where you left off.
const resume: { time?: number; volume?: number; muted?: boolean } = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("resume") : null, {});
// Your volume is vol; each player plays at vol × its track's normalisation × its crossfade.
let vol = resume.volume ?? 1;
let muted = !!resume.muted;
const loudness = new Map<AudioPlayer, number>(); // dB over YouTube's reference level
const fades = new Map<AudioPlayer, number>();
const gains = new Map<AudioPlayer, GainNode>(); // once the EQ routes the players through Web Audio
function level(p: AudioPlayer) {
  // YouTube's own rule: loud tracks come down to the reference, quiet ones aren't boosted (no clipping).
  const db = useSettings.getState().normalize ? Math.max(0, loudness.get(p) ?? 0) : 0;
  const v = muted ? 0 : Math.min(1, vol * 10 ** (-db / 20) * (fades.get(p) ?? 1));
  const g = gains.get(p);
  if (g) (g.gain.value = v), (p.volume = 1);
  else p.volume = v;
}
export function setVolume(v: number) {
  vol = Math.min(1, Math.max(0, v));
  muted = false;
  players.forEach(level);
  emit();
  save();
}
export const nudgeVolume = (by: number) => setVolume(vol + by);
export const setMuted = (m: boolean) => ((muted = m), players.forEach(level), emit(), save());

// Where the playing song's sound starts and stops: heard from this stream, or kept from the last time.
const sound = () => ((b, t) => padded(b?.src === audio.src ? b : (t && edges[recording(t)]) || { from: 0, to: Infinity }, t))(beats.get(audio), get().queue[get().index]);
// A music video found for a catalogue song runs over 8 s past its listed length: it stops 2 s after that length,
// counted from where its sound starts. Mixtape §4. ponytail: a spoken intro isn't silence, so it still plays.
const padded = (s: { from: number; to: number }, t?: Track) => ((l) => (l && audio.duration > l + 8 ? { from: s.from, to: Math.min(s.to, s.from + l + 2) } : s))(t && !t.file && parseSecs(t.duration));
const lead = (t: Track) => edges[recording(t)]?.from ?? 0;
// Before the song's loaded (just relaunched), seeking moves where it'll start.
const seekPlayer = (s: number) => void (audio.src ? (audio.currentTime = s + sound().from) : ((resume.time = s + sound().from), emit()));
export const seekTo = (s: number) => {
  if (!guestControls()) seekPlayer(s);
};
// Live player state, snapshotted on each media event. useSyncExternalStore needs a stable snapshot:
// reading audio.currentTime directly changes between calls and loops React.
// Time and length leave out silence at either end (yt.ts hear), like Mixtape: 0:00 is where the sound starts.
// Until the song's loaded (a relaunch, or still fetching), they're where it'll start and its listed length.
let mirror: { at: number; since: number; speed: number; playing: boolean; duration: number } | undefined, ticking: ReturnType<typeof setInterval> | undefined; // a Jam on the host's device (showAlong)
let dip = 0, pausing = false; // the play/pause fade's timer, and a pause still fading out (glide)
const read = () => mirror ? { paused: !mirror.playing, time: mirrored(mirror), duration: mirror.duration, volume: vol, muted } : ((s, src) => ({ paused: audio.paused || pausing, time: Math.max(0, (src ? audio.currentTime : (resume.time ?? 0)) - s.from), duration: Math.min(src ? audio.duration : (parseSecs(get().queue[get().index]?.duration) ?? NaN), s.to + 0.3) - s.from, volume: vol, muted }))(sound(), !!audio.src);
// Wave shapes of the last songs heard here (App.tsx Wave), which a Jam host also sends its guests.
export const shapes: Record<string, number[]> = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("waves") : null, {});
let snapshot = read();
export const seekBy = (by: number) => ((s) => seekTo(Math.min(s.duration || 0, Math.max(0, s.time + by))))(read());
const listeners = new Set<() => void>();
const emit = () => ((snapshot = read()), listeners.forEach((l) => l()));
const on = (e: string, fn: () => void) => players.forEach((p) => p.addEventListener(e, () => p === audio && fn()));
for (const e of ["timeupdate", "durationchange", "play", "pause", "emptied"]) on(e, emit);
const subscribe = (cb: () => void) => (listeners.add(cb), () => void listeners.delete(cb));
export const useAudio = () => useSyncExternalStore(subscribe, () => snapshot);
export const usePaused = () => useSyncExternalStore(subscribe, () => snapshot.paused);
export const useVolume = () => useSyncExternalStore(subscribe, () => snapshot.volume);
export const useMuted = () => useSyncExternalStore(subscribe, () => snapshot.muted);
// For what needs the player's events without re-rendering on each (lyrics.ts useLine, the karaoke fill).
export const subscribeAudio = subscribe;
export const audioSnapshot = () => snapshot;

export const shuffled = <T,>(list: T[]) => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

// Downloaded songs (offline.ts sets these) play from disk, and while offline they and your own files are
// all that can play: a queue moving on by itself passes over the rest, and lists dim them. A song file
// that isn't on this computer (synced from another) can't play either; local.ts says which are.
export const downloads: { read?: (id: string) => ReturnType<typeof fetchAudio> | undefined; has?: (id: string) => boolean } = {};
export const files: { has?: (path: string) => boolean } = {};
// A song that couldn't be found or played (online) is marked Unavailable and passed over for a day, then
// tried again; picking it tries at once. Mixtape §4: never "something close" in its place.
export const useMissing = create<{ songs: Record<string, number> }>()(persist(() => ({ songs: {} }), { name: "missing" }));
const missing = (t: Track, on: boolean) => useMissing.setState((s) => (!on === !(s.songs[t.id] ?? 0) ? s : on ? { songs: { ...s.songs, [t.id]: Date.now() } } : { songs: Object.fromEntries(Object.entries(s.songs).filter(([id]) => id !== t.id)) }));
const fileUrl = (path: string) => (/^https?:\/\//.test(path) ? path : convertFileSrc(path));
export const gone = (t: Track) => (t.file ? (!/^https?:\/\//.test(t.file) && files.has?.(t.file) === false) : !!t.local || Date.now() - (useMissing.getState().songs[t.id] ?? 0) < 86_400_000);
// A song that was your own file on Spotify and isn't found here (local.ts linkFiles) doesn't play some other
// recording in its place: picking it says so, with Locate File… (local.ts sets it).
export const locate: { file?: (t: Track) => void } = {};
const notHere = (t: Track) => !!t.local && !t.file && (notify({ warn: true, text: tr("store.localFileTitle", { title: t.title }), detail: tr("store.localFileDetail"), ...(locate.file && { action: { label: tr("store.locateFile"), run: () => (set({ toast: undefined }), locate.file!(t)) } }) }), true);
export const unavailable = (t: Track) => gone(t) || ((!t.file || /^https?:\/\//.test(t.file)) && !navigator.onLine && !downloads.has?.(t.id));
const playable = (t: Track) => !skipped(t) && !unavailable(t);

// Instant skip: the songs coming up are fetched while this one plays, and recent ones are kept.
// ponytail: in memory (~5 MB a song), the songs ahead plus 4, so a whole queue is ~125 MB; a disk cache if that bites.
const cache = new Map<string, ReturnType<typeof fetchAudio>>();
function fetchCached({ id, ...t }: Track) {
  const dl = downloads.read?.(id);
  const q = useSettings.getState().quality;
  // Prefer Clean: an explicit song plays its clean copy when YouTube Music has one.
  const clean = t.explicit && useSettings.getState().explicit === "clean" ? cleanCopy({ id, ...t }) : Promise.resolve(undefined);
  const stream = () => clean.then((c) => c ?? youtubeId({ id, ...t })).then(async (y) => { const got = await fetchAudio(y, q), cut = y === id && got.duration && (await releasedCut({ id, ...t }, got.duration)); return cut ? fetchAudio(cut, q) : got; });
  // A SoundCloud song plays from SoundCloud in the app (the web's proxy can't carry its streams), else its YouTube match.
  const sc = isSoundCloud(id) && inApp ? () => scAudio({ id, ...t }).catch((e) => (console.warn("SoundCloud stream:", e), stream())) : stream;
  const p = cache.get(id) ?? (dl ? dl.catch(sc) : sc());
  cache.delete(id);
  cache.set(id, p);
  if (cache.size > useSettings.getState().ahead + 4) cache.delete(cache.keys().next().value!);
  p.catch(() => cache.delete(id));
  p.then((d) => { for (const c of d.chunks) c.catch(() => { if (cache.get(id) === p) cache.delete(id); }); }, () => {});
  return p;
}
// A playing song's stream (the Sound panel's Now Streaming): its type, origin, and bitrate (from stream info immediately, or once chunks land). Never fetches.
export const streamOf = (t: Track) =>
  cache.get(t.id)?.then(async (d) => ({
    mime: d.mime,
    kbps: d.kbps || (d.duration ? Math.round(((await Promise.all(d.chunks)).reduce((n, c) => n + c.byteLength, 0) * 8) / d.duration / 1000) : 0),
    origin: d.origin,
    itag: d.itag,
    note: d.note,
  }));
// A song's whole file, to work things out from its sound (lyrics.ts word timings). Usually here already.
export const songBytes = (t: Track) =>
  t.file ? fetch(fileUrl(t.file)).then((r) => r.arrayBuffer()) : fetchCached(t).then((d) => Promise.all(d.chunks)).then((c) => new Blob(c).arrayBuffer());
// A song pinned to another version (deezer.ts pin): its old audio goes, and if it's the one on, it goes on
// from the same place in the new one.
export function replay(id: string) {
  cache.delete(id);
  if (ready?.id === id) ready = undefined;
  if (get().queue[get().index]?.id === id) void load(get().index, audio.currentTime);
}
// Fetching ahead (the queue, a song you rest on, a page you open) takes at most 2 downloads at once (3 when
// fetching 5 or more ahead), so the song you press play on never waits behind them, and a song that failed
// sits out 5 minutes. Mixtape's rules.
let busy = 0;
const failed = new Map<string, number>();
export function warm(t: Track) {
  if (t.file || cache.has(t.id) || busy >= (useSettings.getState().ahead >= 5 ? 3 : 2) || Date.now() - (failed.get(t.id) ?? 0) < 300_000 || unavailable(t)) return;
  busy++;
  return fetchCached(t).catch(() => failed.set(t.id, Date.now())).finally(() => (busy--, prefetch()));
}
// The songs ahead in the queue, as many as Settings says. Ones already fetched are touched, so songs
// you only rested on drop out of the cache before them.
const prefetch = () => {
  const { queue, index } = get();
  for (let n = 0, i = index; n < useSettings.getState().ahead; n++) {
    i = nextIndex(i);
    const t = queue[i];
    if (!t || i === index) break;
    if (cache.has(t.id)) void fetchCached(t);
    else warm(t);
  }
};
// How loud six parts of the sound are right now, bass to treble, 0 to 1 (the menu-bar bars, startup.ts);
// empty until the song's been heard.
export function spectrum() {
  if (useNativeAudio) {
    const live = nativeSpectrum();
    if (live.length) return live;
  }
  const l = beats.get(audio), f = Math.floor(audio.currentTime * 30);
  return l?.src === audio.src ? l.bands.map((b) => b[f] ?? 0) : [];
}
// The logo's six bars following the music: the menu bar's (startup.ts) and the playing song's (views.tsx Eq). Each
// part against its own last few seconds (the loudest and quietest it's been, easing back), so every bar spans its
// whole height on the beat, even in a loud, flat master; up fast, down gently. Until the song's been heard (or if
// that failed), a gentle sway instead of bars that look frozen. Not moving, they settle back into the logo.
// Call it 30 times a second.
export const LOGO = [0.17, 0.5, 0.96, 0.32, 0.69, 0.25];
export function follower() {
  const hi = LOGO.map(() => 0), lo = LOGO.map(() => 1);
  let levels = [...LOGO];
  return (moving: boolean) => {
    const heard = moving ? spectrum() : [], t = performance.now() / 1000;
    const s = !moving ? [] : heard.some((v) => v > 0) ? heard : LOGO.map((_, i) => 0.5 + 0.35 * Math.sin(t * (2.1 + i * 0.7) + i * 1.9));
    const goal = s.length ? s.map((v, i) => ((hi[i] = Math.max(v, hi[i] - 0.01)), (lo[i] = Math.min(v, lo[i] + 0.01)), (v - lo[i]) / Math.max(hi[i] - lo[i], 0.25))) : LOGO;
    levels = levels.map((v, i) => v + (goal[i] - v) * (goal[i] > v ? 0.7 : 0.3));
    return { levels, still: !moving && levels.every((v, i) => Math.abs(v - LOGO[i]) < 0.01) };
  };
}

// A song file on this computer plays from disk through the asset protocol: no stream to fetch, and it
// seeks like any file. A webview that won't stream that into a player (WebKitGTK, on Linux) gets the file
// read whole and played from memory instead. start resumes partway in; autoplay false only loads it.
async function playFile(el: AudioPlayer, path: string, start = 0, autoplay = true, key?: string) {
  if (el instanceof NativePlayer) return playNativeFile(el, path, start, autoplay, key);
  URL.revokeObjectURL(el.src);
  const url = fileUrl(path);
  el.src = url;
  const loads = await new Promise<boolean>((ok) => {
    const done = (e: Event) => (el.removeEventListener("loadedmetadata", done), el.removeEventListener("error", done), ok(e.type === "loadedmetadata"));
    el.addEventListener("loadedmetadata", done), el.addEventListener("error", done);
  });
  if (el.src !== url) return;
  if (!loads) {
    const blob = await (await fetch(url)).blob();
    if (el.src !== url) return;
    el.src = URL.createObjectURL(blob);
  }
  if (whole() && !autoplay) { // one playing now starts as it is, and the EQ joins it (load, reopen)
    const at = el.src, w = await wav([fetch(at).then((r) => r.arrayBuffer())], eqNow(), path);
    if (el.src !== at) return URL.revokeObjectURL(w.url);
    if (at.startsWith("blob:")) URL.revokeObjectURL(at);
    el.src = w.url, decoded.set(el, w.url);
  }
  const src = el.src, bytes = fetch(src).then((r) => r.arrayBuffer());
  // Never heard: hearing it all takes seconds, so its first moments say where to start it (before hear, which uses
  // up the bytes). Capped, and if they can't say it steps past the silence once it's all heard (timeupdate).
  // ponytail: always the case for m4a, which won't decode cut short; a Range read of its index if it's ever noticed.
  const opening = !start && key && !(key in edges) ? bytes.then(soundStart).catch(() => 0) : undefined;
  void bytes.then((b) => hear(el, b, key)).catch(() => {});
  if (opening) {
    start = await Promise.race([opening, new Promise<number>((ok) => setTimeout(ok, 1000, 0))]);
    if (el.src !== src) return;
    // The clock counts from here too, until hear has the real ends. (Saved with the rest, so no Infinity: JSON makes it null.)
    if (start && key && !(key in edges)) edges[key] = { from: start, to: 1e9 };
  }
  // A preloaded song can already be playing by now: only ever forward.
  if (start > el.currentTime) el.currentTime = start;
  if (autoplay) await el.play();
}

// A Jam guest sends playback intents to the host. Its personal queue stays paused and preserved until leaving.
type JamPlayback = "host" | { select: (track: Track) => void; enqueue: (tracks: Track[], soon: boolean) => void; skip: (direction: "next" | "prev") => void; toggle: () => void };
type SavedQueue = Pick<State, "queue" | "index" | "original" | "added" | "queuedNow" | "source" | "radio" | "more" | "heard" | "held">;
let jamPlayback: JamPlayback | undefined;
let savedPersonal: SavedQueue | undefined;
export function setJamPlayback(mode?: JamPlayback) {
  if (mode) stopPreview(mode === "host");
  jamPlayback = mode;
  if (mirror) setMirror();
  if (!mode || mode === "host") {
    if (savedPersonal) {
      const snap = savedPersonal;
      savedPersonal = undefined;
      latest++;
      set({ ...snap, loading: false, error: undefined });
      const cur = snap.queue[snap.index];
      if (cur) setMediaSession(cur), setAccent(art(cur.thumb, 64));
    }
    speed();
    return;
  }
  if (!savedPersonal) {
    const s = get();
    savedPersonal = { queue: s.queue, index: s.index, original: s.original, added: s.added, queuedNow: s.queuedNow, source: s.source, radio: s.radio, more: s.more, heard: s.heard, held: s.held };
  }
  latest++;
  tuning++;
  ready = undefined;
  clearInterval(ramp);
  clearInterval(dip);
  pausing = false;
  if (audio.src) resume.time = audio.currentTime;
  for (const player of players) {
    player.pause();
    URL.revokeObjectURL(player.src);
    player.removeAttribute("src");
    player.load();
  }
  set({ loading: false, held: undefined });
  emit();
}
const guestControls = () => typeof jamPlayback === "object" ? jamPlayback : undefined;
// A Jam guest playing along hears the host's song here, kept within 1 s of the host. Their controls still steer the host.
let along = false, shown = false;
// On the host's device the guest's own app still shows the Jam's song (lyrics, menu bar, colours, Now Playing), silent,
// with the player's clock running on the host's, so the lyrics and the menu bar keep up with it.
const mirrored = (m: NonNullable<typeof mirror>) => Math.min(m.duration || Infinity, m.at + (m.playing ? (Math.max(0, Date.now() - m.since) / 1000) * m.speed : 0));
// The song's own clock, for lyrics: the host's in a Jam on their device (nothing plays here), else this player's.
export const playhead = () => (mirror ? mirrored(mirror) + sound().from : audio.currentTime), stopped = () => (mirror ? !mirror.playing : audio.paused);
function setMirror(m?: typeof mirror) {
  (mirror = m), clearInterval(ticking), (ticking = m?.playing ? setInterval(emit, 250) : undefined), emit();
}
export function showAlong(track?: Track, at = 0, playing = false, duration = 0, since = Date.now(), speed = 1) {
  if (!guestControls()) return;
  pause();
  if (track && get().queue[get().index]?.id !== track.id) {
    set({ queue: [track], index: 0, original: undefined, added: 0, queuedNow: undefined, source: undefined, radio: undefined, more: undefined, heard: [] });
    shown = true; setMediaSession(track); setAccent(art(track.thumb, 64));
  }
  setMirror(track ? { at, since, speed, playing, duration } : undefined);
}
export function playAlong(track?: Track, at = 0, playing = false, hostSpeed = 1) {
  if (!guestControls()) return;
  if (mirror) setMirror();
  if (!track || !playing) {
    latest++;
    return pause();
  }
  players.forEach((p) => {
    if (p.playbackRate !== hostSpeed) p.defaultPlaybackRate = p.playbackRate = hostSpeed;
  });
  const s = get();
  if (s.queue[s.index]?.id === track.id && s.loading) return;
  if (s.queue[s.index]?.id !== track.id || !audio.src || shown) {
    shown = false;
    set({ queue: [track], index: 0, original: undefined, added: 0, queuedNow: undefined, source: undefined, radio: undefined, more: undefined, heard: [] });
    along = true;
    const loading = load(0, at + lead(track));
    along = false;
    return loading;
  }
  if (Math.abs(read().time - at) > 1.0) seekPlayer(at);
  if (audio.paused || pausing) unpause();
}

// Start playing a list (an album, a playlist, search results) from one of its tracks. from: the library
// key of what it's from, for the Library's Recents order, and whose own Shuffle setting it plays with.
// A song you pick plays even if it's hidden.
export function play(queue: Track[], index: number, from?: string, shuffle = from ? (get().shuffles[from] ?? false) : get().shuffle) {
  const guest = guestControls();
  if (guest && queue[index]) return guest.select(queue[index]);
  if (!queue[index] || needAccount(queue[index]) || notHere(queue[index])) return;
  if (from) touch(from);
  queue = queue.map((t) => ({ ...t, ...(t.auto && { auto: undefined }), ...(!from?.startsWith("nonstop:") && t.fresh && { fresh: undefined }) })); // a song Autoplay once added (kept so in History) is a plain song in a new queue
  const original = shuffle ? queue : undefined;
  if (original) (queue = [queue[index], ...shuffled(queue.filter((_, i) => i !== index))]), (index = 0);
  set({ queue, original, shuffle, added: 0, queuedNow: undefined, source: from, radio: from?.startsWith("radio:") || undefined, more: undefined, passed: undefined, heard: [], held: get().queue[get().index] });
  const loading = load(index); // sets index before its first await, which recommend() reads
  if (get().shuffle === "smart") void recommend();
  return loading;
}
export function shufflePlay(tracks: Track[], from?: string) {
  const ok = tracks.flatMap((t, i) => (playable(t) ? [i] : []));
  return play(tracks, ok.length ? ok[Math.floor(Math.random() * ok.length)] : 0, from, (from ? get().shuffles[from] : get().shuffle) || true); // Smart Shuffle stays smart
}
// Where a list starts when you press its Play: its first song you haven't hidden.
export const firstPlayable = (tracks: Track[]) => Math.max(0, tracks.findIndex(playable));
// A song's radio: it plays now and its "watch next" mix fills Up Next.
export function startRadio(t: Track, from?: string) {
  const guest = guestControls();
  if (guest) return guest.select(t);
  play([t], 0, from);
  set({ radio: true });
  if (get().repeat !== "off") extend(t); // load() only does it when the queue would otherwise stop
}

// An artist's or playlist's radio: the "watch next" mixes of a few of its songs, taken in turn.
async function mix(seeds: Track[], skip = new Set<string>()) {
  const mixes = await Promise.all(seeds.map((t) => youtubeId(t).then(radio).catch(() => [])));
  const list = mixes.flatMap((m) => m.map((t, i) => [i, t] as const)).sort((a, b) => a[0] - b[0]).flatMap(([, t]) => (skip.has(t.id) || skip.has(songOf(t)) || skipped(t) ? [] : (skip.add(t.id), skip.add(songOf(t)), [t]))); // one song once, whatever its id
  void original(list.slice(0, 20)); // radio titles are Latin too ("Isterichka" for "Истеричка")
  return list;
}
// A radio's songs, from three of its seeds picked at random: a different set each time.
export const radioList = (tracks: Track[]) => mix(shuffled(tracks.filter((t) => !skipped(t))).slice(0, 3));
export async function radioFrom(tracks: Track[], from?: string) {
  const list = await radioList(tracks);
  if (!list.length) return notify({ warn: true, text: tr("store.noRadio") });
  play(list, 0, from, false);
  set({ radio: true });
}

// Nonstop: a station plays until you stop it. Its dial is how much of it is new to you (0 all yours, 1 all new): new songs
// come from its seeds' radio, yours from your likes, playlists and recent plays matching the station's artists or mood.
export const NONSTOP_MOODS = [
  { id: "Late night", colour: "lilac", query: "late night slow songs", genres: ["R&B", "Soul", "Indie", "Jazz", "Electronic"], nameKey: "nonstop.mood.lateNight", subKey: "nonstop.mood.lateNightSub", subEn: "Slow and warm" },
  { id: "Morning", colour: "butter", query: "easy morning acoustic songs", genres: ["Indie", "Pop", "Soul", "Country", "Jazz"], nameKey: "nonstop.mood.morning", subKey: "nonstop.mood.morningSub", subEn: "Light and easy" },
  { id: "Focus", colour: "sky", query: "instrumental focus music", genres: ["Classical", "Jazz", "Electronic", "Indie"], nameKey: "nonstop.mood.focus", subKey: "nonstop.mood.focusSub", subEn: "No words, no fuss" },
  { id: "Run", colour: "tomato", query: "running workout songs", genres: ["Hip Hop", "Dance/House", "Electronic", "Pop", "Drum & Bass", "Rock"], nameKey: "nonstop.mood.run", subKey: "nonstop.mood.runSub", subEn: "Fast, then faster" },
  { id: "Sunday", colour: "lime", query: "sunday drive feel good songs", genres: ["Pop", "Indie", "Soul", "R&B", "Reggae/Dancehall", "Afrobeats"], nameKey: "nonstop.mood.sunday", subKey: "nonstop.mood.sundaySub", subEn: "Windows down" },
  { id: "Loud", colour: "bubblegum", query: "loud rock anthems", genres: ["Rock", "Metal", "Hip Hop", "Drill", "Grime"], nameKey: "nonstop.mood.loud", subKey: "nonstop.mood.loudSub", subEn: "Turn it up" },
  { id: "Rain", colour: "cobalt", query: "rainy day cosy songs", genres: ["Indie", "Jazz", "Soul", "Classical", "R&B"], nameKey: "nonstop.mood.rain", subKey: "nonstop.mood.rainSub", subEn: "Grey and cosy" },
] as const satisfies readonly { id: string; colour: string; query: string; genres: readonly string[]; nameKey: PlainKey; subKey: PlainKey; subEn: string }[];

export const stationDisplayName = (name: string, lang: Lang = getLang()) => {
  const mood = NONSTOP_MOODS.find((m) => m.id === name);
  if (mood) return tLang(lang, mood.nameKey);
  if (name === "Rediscover") return tLang(lang, "nonstop.rediscover");
  if (name.startsWith("From ")) return tLang(lang, "nonstop.fromTitle", { title: name.slice(5) });
  return name;
};
export const stationDisplayAbout = (about: string, lang: Lang = getLang()) => {
  const mood = NONSTOP_MOODS.find((m) => m.subEn === about);
  if (mood) return tLang(lang, mood.subKey);
  if (about === "Forgotten favourites from your library") return tLang(lang, "nonstop.rediscoverAbout");
  if (about.startsWith("Songs like ")) return tLang(lang, "nonstop.songsLike", { title: about.slice(11) });
  return about;
};

export const NONSTOP_DIALS = { familiar: 0, mix: 0.5, new: 1 } as const;
export type DialMode = keyof typeof NONSTOP_DIALS;
export const dialMode = (d: number): DialMode => (d < 0.25 ? "familiar" : d > 0.75 ? "new" : "mix");

export type StationNudge = "slower" | "faster" | "deep";
export type StationNote = { at: number; kind?: "dial" | "like" | "more" | "skip" | "dismiss" | "seed" | "nudge"; text?: string; dir?: "new" | "yours"; dial?: number; title?: string; artist?: string; count?: number; liked?: true; nudge?: StationNudge | null };
export type StationPlay = { at: number; t: Track; fresh?: true };
export type Station = { id: string; name: string; mood?: string; nudge?: StationNudge; colour: string; about: string; seeds: Track[]; dial: number; at: number; notes: StationNote[]; trail?: StationPlay[]; dismissed?: string[] };
export const stationMoodId = (st: Station) => st.mood ?? NONSTOP_MOODS.find((m) => m.id === st.name)?.id;
export function uniqueCoverThumbs(tracks: Track[], limit = 4): string[] {
  const seenUrls = new Set<string>();
  const seenAlbumIds = new Set<string>();
  const seenAlbumNames = new Set<string>();
  const picked: Track[] = [];
  const out: string[] = [];
  const normUrl = (u: string) =>
    artBase(u)
      .replace(/\/\d+x\d+-/, "/SIZE-")
      .replace(/ab67616d0000[0-9a-f]{4}/i, "ab67616d0000SIZE");
  for (const t of tracks) {
    if (!t.thumb) continue;
    const urlKey = normUrl(t.thumb);
    if (seenUrls.has(urlKey)) continue;
    if (picked.some((p) => sameSong(p, t))) continue;
    const albName = t.album?.trim() ? `${(t.artists[0]?.name ?? "").toLowerCase()}|${t.album.trim().toLowerCase()}` : undefined;
    if ((t.albumId && seenAlbumIds.has(t.albumId)) || (albName && seenAlbumNames.has(albName))) continue;
    seenUrls.add(urlKey);
    if (t.albumId) seenAlbumIds.add(t.albumId);
    if (albName) seenAlbumNames.add(albName);
    picked.push(t);
    out.push(t.thumb);
    if (out.length >= limit) break;
  }
  return out;
}
export type Found = { t: Track; on: string; at: number };
export const NONSTOP: boolean = true;
export const useNonstop = create<{ stations: Station[]; found: Found[]; dial: number; updating?: string }>()(
  persist(() => ({ stations: [] as Station[], found: [] as Found[], dial: 0.5 }), { name: "nonstop", storage: createJSONStorage(() => idb), partialize: ({ stations, found, dial }) => ({ stations, found, dial }) }),
);
export const stationOf = (from?: string) => (from?.startsWith("nonstop:") ? useNonstop.getState().stations.find((s) => s.id === from.slice(8)) : undefined);
const editStation = (id: string, fn: (s: Station) => Partial<Station>) => useNonstop.setState((n) => ({ stations: n.stations.map((s) => (s.id === id ? { ...s, ...fn(s) } : s)) }));
// The songs you know, by id and by song. ponytail: rebuilt when the library or recent plays change, fine for tens of thousands.
const REDISCOVER_AGE_MS = 30 * 86_400_000;
let knownFor: [Library, Track[], Set<string>] | undefined;
let knownLibFor: [Library, Set<string>] | undefined;
let rediscoverFor: [Library, Track[], Set<string>] | undefined;
const librarySongs = () => { const l = useLibrary.getState(); return [...l.liked, ...l.playlists.flatMap((p) => p.tracks)]; };
const yourSongs = () => [...librarySongs(), ...useHistory.getState().recent];
export function knownLibrarySong(t: Track) {
  const l = useLibrary.getState();
  if (knownLibFor?.[0] !== l) knownLibFor = [l, new Set(librarySongs().flatMap((x) => [x.id, songOf(x)]))];
  return knownLibFor[1].has(t.id) || knownLibFor[1].has(songOf(t));
}
export function isRediscoveredSong(t: Track) {
  const l = useLibrary.getState(), r = useHistory.getState().recent;
  if (rediscoverFor?.[0] !== l || rediscoverFor?.[1] !== r) {
    const cutoff = Date.now() - REDISCOVER_AGE_MS;
    const recentIds = new Set(r.flatMap((x) => [x.id, songOf(x)]));
    const pool = l.liked.filter((x) => x.at !== undefined && x.at <= cutoff && !recentIds.has(x.id) && !recentIds.has(songOf(x)));
    rediscoverFor = [l, r, new Set(pool.flatMap((x) => [x.id, songOf(x)]))];
  }
  return rediscoverFor[2].has(t.id) || rediscoverFor[2].has(songOf(t));
}
export function knownSong(t: Track) {
  const l = useLibrary.getState(), r = useHistory.getState().recent;
  if (knownFor?.[0] !== l || knownFor[1] !== r) knownFor = [l, r, new Set(yourSongs().flatMap((x) => [x.id, songOf(x)]))];
  return knownFor[2].has(t.id) || knownFor[2].has(songOf(t));
}
// Interleave yours and new-to-you tracks in ratio set by dial (0 = all yours, 1 = all new).
export function interleaveStation(mine: Track[], fresh: Track[], dial: number, limit = 40): Track[] {
  const m = [...mine], f = [...fresh], out: Track[] = [];
  const d = Math.max(0, Math.min(1, dial));
  for (let n = 0; out.length < limit && (f.length || m.length); ) {
    const take = (Math.round((out.length + 1) * d) > n && f.length) || !m.length ? f : m;
    if (take === f) n++;
    out.push(take.shift()!);
  }
  return out;
}
// A station's next stretch, the new and yours taken in turn by its dial. skip: what's played or queued already.
async function stationSongs(st: Station, skip = new Set<string>()) {
  const blocked = new Set([...skip, ...(st.dismissed ?? [])]);
  const moodId = stationMoodId(st);
  const nudgeAnchor = st.seeds[0]?.artists[0]?.name ?? moodId ?? st.seeds[0]?.title ?? "";
  const nudgeQuery = st.nudge === "slower" && nudgeAnchor ? `${nudgeAnchor} acoustic slow chill` : st.nudge === "faster" && nudgeAnchor ? `${nudgeAnchor} upbeat energetic` : undefined;
  const [mixedRaw, nudgedRaw] = await Promise.all([
    mix(shuffled(st.seeds).slice(0, 3), new Set(blocked)),
    nudgeQuery ? searchKind(nudgeQuery, "song").catch(() => [] as Track[]) : Promise.resolve([] as Track[]),
  ]);
  const rawPool = st.nudge === "deep" && mixedRaw.length > 10 ? mixedRaw.slice(4) : mixedRaw;
  const merged = [...nudgedRaw, ...rawPool];
  const seenRadio = new Set(blocked);
  const radioTracks: Track[] = [];
  for (const t of merged) {
    const k = songOf(t);
    if (skipped(t) || seenRadio.has(t.id) || seenRadio.has(k)) continue;
    seenRadio.add(t.id), seenRadio.add(k);
    radioTracks.push(t);
  }
  const fresh = radioTracks.filter((t) => !knownSong(t) && !knownLibrarySong(t)).map((t) => ({ ...t, fresh: true as const }));
  const by = new Set([...st.seeds, ...radioTracks].flatMap((t) => t.artists.map((a) => a.name)));
  const allYours = yourSongs();
  // A song can be in your library more than once and not every copy has its cover (a recent play, an old import): use one that does.
  const covers = new Map(allYours.filter((t) => t.thumb).flatMap((t) => [[t.id, t.thumb], [songOf(t), t.thumb]]));
  const seenMine = new Set(blocked);
  const mine: Track[] = [];
  const pushMine = (pool: Track[]) => {
    for (const raw of pool) {
      if (skipped(raw)) continue;
      const k = songOf(raw);
      if (seenMine.has(raw.id) || seenMine.has(k)) continue;
      seenMine.add(raw.id), seenMine.add(k);
      mine.push(raw.thumb ? raw : { ...raw, thumb: covers.get(raw.id) ?? covers.get(k) });
    }
  };
  const artistYours = allYours.filter((t) => t.artists.some((a) => by.has(a.name)));
  if (st.nudge === "deep") {
    const deepMine = artistYours.filter(isRediscoveredSong);
    pushMine(shuffled([...deepMine, ...librarySongs().filter(isRediscoveredSong)]));
  }
  pushMine(shuffled([...radioTracks.filter(knownSong), ...artistYours]));
  const moodDef = NONSTOP_MOODS.find((m) => m.id === moodId);
  if (moodDef && mine.length < 20) {
    const { genresOf } = await import("./genres");
    const want = new Set<string>(moodDef.genres);
    pushMine(shuffled(allYours.filter((t) => t.artists.some((a) => genresOf(a.name).some((g) => want.has(g))))));
  }
  if (st.dial < 0.95 && mine.length < 15) pushMine(shuffled(allYours));
  return interleaveStation(mine, fresh, st.dial, 40);
}
const STATION_COLOURS = ["tomato", "bubblegum", "butter", "lime", "sky", "cobalt", "lilac"] as const;
const stationColour = (id: string) => STATION_COLOURS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % STATION_COLOURS.length];
// A station by name/mood, made if it's new: a mood (kept, so it keeps its dial) or one from songs. Its id, or nothing if it couldn't be made.
export async function makeStation(name: string, colour: string, about: string, seeds: Track[] | string, mood?: string) {
  let st = useNonstop.getState().stations.find((s) => (mood && s.mood === mood) || s.name === name);
  if (!st) {
    let songs: Track[];
    if (typeof seeds === "string") {
      const ytSongs = (await searchKind(seeds, "song").catch(() => [] as Track[])).slice(0, 8);
      const moodDef = NONSTOP_MOODS.find((m) => m.id === (mood ?? name));
      let libSeeds: Track[] = [];
      if (moodDef) {
        const { genresOf } = await import("./genres");
        const want = new Set<string>(moodDef.genres);
        libSeeds = shuffled(librarySongs().filter((t) => !skipped(t) && t.artists.some((a) => genresOf(a.name).some((g) => want.has(g))))).slice(0, 2);
      }
      songs = [...libSeeds, ...ytSongs.filter((t) => !libSeeds.some((x) => sameSong(x, t)))].slice(0, 8);
    } else {
      songs = seeds;
    }
    if (!songs.length) return void notify({ warn: true, text: tr("store.couldntStartStation") });
    st = { id: Math.random().toString(36).slice(2, 10), name, ...(mood && { mood }), colour, about, seeds: songs, dial: useNonstop.getState().dial, at: Date.now(), notes: [], trail: [], dismissed: [] };
    useNonstop.setState((n) => ({ stations: [st!, ...n.stations] }));
  }
  return st.id;
}
export const startStation = (...a: Parameters<typeof makeStation>) => makeStation(...a).then((id) => (id ? playStation(id) : undefined));
export async function playStation(id: string, anchor?: Track) {
  const st = useNonstop.getState().stations.find((s) => s.id === id);
  if (!st) return;
  editStation(id, () => ({ at: Date.now() }));
  set({ repeat: "off" });
  const list = await stationSongs(st, anchor ? new Set([anchor.id, songOf(anchor)]) : undefined);
  const full = anchor ? [anchor, ...list] : list;
  if (!full.length) return notify({ warn: true, text: tr("store.nothingToPlayStation") });
  play(full, 0, `nonstop:${id}`, false);
}
export async function stationFromSong(t: Track, openPage = false) {
  const name = `From ${t.title}`, about = `Songs like ${t.title}`, colour = stationColour(t.id);
  const id = await makeStation(name, colour, about, [t]);
  if (!id) return undefined;
  const s = get(), key = `nonstop:${id}`;
  if (!(s.source === key && s.queue[s.index] && sameSong(s.queue[s.index], t))) await playStation(id, t);
  if (openPage) open({ name: "station", id });
  return id;
}
// A new dial or seed takes effect from the next song: Up Next is picked again (songs you queued yourself stay).
let restationSeq = 0;
export async function restation(id: string) {
  const key = `nonstop:${id}`, st = stationOf(key);
  if (!st || get().source !== key) return;
  const seq = ++restationSeq;
  useNonstop.setState({ updating: id });
  try {
    const { queue, index, added } = get(), list = await stationSongs(st, inQueue(queue.slice(0, index + 1 + added)));
    if (seq !== restationSeq || get().source !== key) return;
    if (list.length) set((s) => ({ queue: [...s.queue.slice(0, s.index + 1 + s.added), ...list] })), prefetch();
  } finally {
    if (seq === restationSeq) useNonstop.setState({ updating: undefined });
  }
}
export function setDial(id: string, dial: number) {
  const clamped = Math.max(0, Math.min(1, dial));
  const st = stationOf(`nonstop:${id}`);
  const was = st?.dial ?? clamped;
  if (Math.abs(was - clamped) < 0.01) return;
  const now = Date.now(), dir: "new" | "yours" = clamped > was ? "new" : "yours";
  editStation(id, (s) => {
    if (!(s.trail?.length)) return { dial: clamped };
    const lastPlayAt = s.trail.at(-1)?.at ?? 0;
    const last = s.notes.at(-1);
    const note: StationNote = { at: now, kind: "dial", dir, dial: clamped };
    const notes = last?.kind === "dial" && last.at >= lastPlayAt
      ? [...s.notes.slice(0, -1), note]
      : [...s.notes, note];
    return { dial: clamped, notes: notes.slice(-80) };
  });
  useNonstop.setState({ dial: clamped });
}
// More Like This: the song becomes one of the station's seeds.
export function moreLike(id: string, t: Track) {
  editStation(id, (s) => ({
    seeds: [t, ...s.seeds.filter((x) => x.id !== t.id)].slice(0, 8),
    notes: [...s.notes, { at: Date.now(), kind: "more" as const, title: t.title, artist: t.artists[0]?.name }].slice(-80),
  }));
  void restation(id);
}
// Like a discovery (if not already liked) and steer the station toward it in one clean Trail event.
export function keepOnStation(id: string, t: Track) {
  const wasLiked = !!likedAs(t);
  if (!wasLiked) toggleLike(t, id, true);
  editStation(id, (s) => ({
    seeds: [t, ...s.seeds.filter((x) => x.id !== t.id)].slice(0, 8),
    notes: [...s.notes, { at: Date.now(), kind: "more" as const, title: t.title, artist: t.artists[0]?.name, ...(wasLiked ? {} : { liked: true as const }) }].slice(-80),
  }));
  void restation(id);
}
export type TrailMoment = {
  at: number;
  t: Track;
  fresh?: boolean;
  isNow?: boolean;
  before: StationNote[];
  during: StationNote[];
};
function normalizeNote(n: StationNote): StationNote {
  if (n.kind || !n.text) return n;
  if (n.text === "Dial to more new") return { ...n, kind: "dial", dir: "new", dial: 1 };
  if (n.text === "Dial to more yours") return { ...n, kind: "dial", dir: "yours", dial: 0 };
  if (n.text.startsWith("More like ")) return { ...n, kind: "more", title: n.text.slice(10) };
  return n;
}
function coalesceNotes(list: StationNote[]): StationNote[] {
  const out: StationNote[] = [];
  for (const n of list) {
    const prev = out.at(-1);
    if (n.kind === "dial" && prev?.kind === "dial") out[out.length - 1] = n;
    else if (n.kind === "nudge" && prev?.kind === "nudge") out[out.length - 1] = n;
    else if (n.kind === "skip" && prev?.kind === "skip") out[out.length - 1] = { ...n, count: (prev.count ?? 1) + (n.count ?? 1) };
    else if (n.kind === "more" && prev?.kind === "like" && Math.abs(n.at - prev.at) < 5000) out[out.length - 1] = { ...n, liked: true };
    else out.push(n);
  }
  return out;
}
export function buildTrailTimeline(trail: StationPlay[], notes: StationNote[], curTrack?: Track): TrailMoment[] {
  const moments: TrailMoment[] = trail.map((p) => ({ at: p.at, t: p.t, fresh: p.fresh, before: [], during: [] }));
  if (curTrack) {
    const last = moments.at(-1);
    if (last && sameSong(last.t, curTrack)) last.isNow = true;
    else moments.push({ at: Date.now(), t: curTrack, fresh: curTrack.fresh, isNow: true, before: [], during: [] });
  }
  if (!moments.length) return [];
  const sortedNotes = notes.map(normalizeNote).sort((a, b) => a.at - b.at);
  for (const n of sortedNotes) {
    if (n.at < moments[0].at) {
      if (n.kind !== "dial") moments[0].before.push(n);
      continue;
    }
    const last = moments.at(-1)!;
    if (n.at >= last.at) {
      last.during.push(n);
      continue;
    }
    const nextIdx = moments.findIndex((m) => m.at > n.at);
    if (nextIdx > 0) moments[nextIdx].before.push(n);
  }
  for (const m of moments) {
    m.before = coalesceNotes(m.before);
    m.during = coalesceNotes(m.during);
  }
  return moments;
}
export function addSeed(id: string, t: Track) {
  editStation(id, (s) => ({
    seeds: [t, ...s.seeds.filter((x) => x.id !== t.id)].slice(0, 8),
    notes: [...s.notes, { at: Date.now(), kind: "seed" as const, title: t.title, artist: t.artists[0]?.name }].slice(-80),
  }));
  if (get().source === `nonstop:${id}`) void restation(id);
}
export function setNudge(id: string, nudge?: StationNudge) {
  const cur = useNonstop.getState().stations.find((s) => s.id === id);
  if (!cur) return;
  const nextNudge = cur.nudge === nudge ? undefined : nudge;
  const now = Date.now();
  editStation(id, (s) => {
    if (!s.trail?.length) return { nudge: nextNudge };
    const lastPlayAt = s.trail.at(-1)?.at ?? 0;
    const last = s.notes.at(-1);
    const note: StationNote = { at: now, kind: "nudge", nudge: nextNudge ?? null };
    const notes = last?.kind === "nudge" && last.at >= lastPlayAt
      ? [...s.notes.slice(0, -1), note]
      : [...s.notes, note];
    return { nudge: nextNudge, notes: notes.slice(-80) };
  });
  if (get().source === `nonstop:${id}`) void restation(id);
}
export function dismissOnStation(id: string, queueIndex: number, t: Track) {
  const key = `nonstop:${id}`;
  if (get().source === key && get().queue[queueIndex]?.id === t.id) removeFromQueue(queueIndex);
  editStation(id, (s) => ({
    dismissed: [...new Set([t.id, songOf(t), ...(s.dismissed ?? [])])].slice(0, 200),
    notes: [...s.notes, { at: Date.now(), kind: "dismiss" as const, title: t.title }].slice(-80),
  }));
  if (get().source === key && get().queue.length - get().index - 1 < 8) void restation(id);
}
export function renameStation(id: string, name: string) {
  const clean = name.trim();
  if (clean) editStation(id, () => ({ name: clean, mood: undefined }));
}
export function refreshStation(id: string) {
  if (get().source === `nonstop:${id}`) return restation(id);
  return playStation(id);
}
export async function startRediscoverStation(openPage = false) {
  const ok = (t: Track) => !t.file && !t.local && !skipped(t);
  const recentIds = new Set(useHistory.getState().recent.flatMap((x) => [x.id, songOf(x)]));
  const notRecent = (t: Track) => !recentIds.has(t.id) && !recentIds.has(songOf(t));
  const likedPlayable = useLibrary.getState().liked.filter(ok);
  const allPlayable = librarySongs().filter(ok);
  const forgotten = likedPlayable.filter(isRediscoveredSong);
  const oldLiked = likedPlayable.filter(notRecent);
  const oldLib = allPlayable.filter(notRecent);
  const pool = forgotten.length ? forgotten : oldLiked.length ? oldLiked : oldLib.length ? oldLib : allPlayable;
  const seeds = shuffled(pool).slice(0, 8);
  if (!seeds.length) return void notify({ warn: true, text: tr("store.couldntStartStation") });
  const id = await makeStation("Rediscover", "butter", "Forgotten favourites from your library", seeds);
  if (!id) return undefined;
  await playStation(id);
  if (openPage) open({ name: "station", id });
  return id;
}
export async function stationFromArtist(artistName: string, openPage = false) {
  const target = artistName.toLowerCase();
  const mine = yourSongs().filter((t) => !t.file && !t.local && !skipped(t) && t.artists.some((a) => a.name.toLowerCase() === target));
  let seeds = shuffled(mine).slice(0, 6);
  if (seeds.length < 2) {
    const found = await searchKind(artistName, "song").catch(() => [] as Track[]);
    const unique = found.filter((t) => !skipped(t) && !seeds.some((s) => sameSong(s, t)));
    seeds = [...seeds, ...unique].slice(0, 6);
  }
  if (!seeds.length) return void notify({ warn: true, text: tr("store.couldntStartStation") });
  const id = await makeStation(`From ${artistName}`, stationColour(artistName), `Songs like ${artistName}`, seeds);
  if (!id) return undefined;
  if (get().source !== `nonstop:${id}`) await playStation(id);
  if (openPage) open({ name: "station", id });
  return id;
}
export async function stationFromTracks(name: string, tracks: Track[], openPage = false) {
  const streamed = tracks.filter((t) => !t.file && !t.local && !skipped(t));
  const pool = streamed.length ? streamed : tracks.filter((t) => !skipped(t));
  const seeds = shuffled(pool).slice(0, 6);
  if (!seeds.length) return void notify({ warn: true, text: tr("store.couldntStartStation") });
  const id = await makeStation(`From ${name}`, stationColour(name), `Songs like ${name}`, seeds);
  if (!id) return undefined;
  if (get().source !== `nonstop:${id}`) await playStation(id);
  if (openPage) open({ name: "station", id });
  return id;
}
// The station playing, if one is.
export const usePlaying = () => { const src = useStore((s) => s.source); return useNonstop((n) => (src?.startsWith("nonstop:") ? n.stations.find((s) => s.id === src.slice(8)) : undefined)); };
export const unfind = (id: string) => useNonstop.setState((n) => ({ found: n.found.filter((f) => f.t.id !== id) }));
export const removeStation = (id: string) => useNonstop.setState((n) => ({ stations: n.stations.filter((s) => s.id !== id), found: n.found.filter((f) => f.on !== id) }));

// The next song a queue moves on to by itself, passing over hidden songs, blocked artists, and offline
// what isn't downloaded: an index
// into the queue, or queue.length when there's none. Repeat All goes round to the start.
function nextIndex(from: number, wrap = get().repeat === "all") {
  const { queue } = get();
  for (let i = from + 1; i < queue.length; i++) if (playable(queue[i])) return i;
  if (wrap) for (let i = 0; i <= from && i < queue.length; i++) if (playable(queue[i])) return i;
  return queue.length;
}

let latest = 0;
let ramp = 0; // the crossfade's timer
let ready: { id: string; el: AudioPlayer } | undefined; // the next track, buffered in the idle player
async function load(index: number, start = 0, fade = 0) {
  const track = get().queue[index];
  if ((guestControls() && !along) || !track || needAccount(track) || notHere(track)) return; // a queue left over from before you signed out resumes, skips and jumps here
  stopPreview(false);
  startSkip();
  const me = ++latest;
  void original([track]);
  void checkNames(track.artists.map((a) => a.name));
  // A music video, wherever it was queued from, takes its song's name, artists, album and cover (the swap in import.ts only
  // reaches your library), so lyrics are found. It keeps its own id and sound, so nothing reloads, and no album
  // link, so the next launch's swap still makes it the song itself.
  if (!track.albumId && !track.file && /^[\w-]{11}$/.test(track.id)) void asSongs([track]).then(([s]) => s.id !== track.id && patch(track.id, shownAs(track, s)));
  // Skipping forward uses up the tracks you queued; going back leaves them to the old order. ponytail: added resets.
  // With Remove Queued Songs Once Played on, moving on from a song you queued takes it out, as in Spotify.
  set((s) => {
    const drop = index > s.index && s.queuedNow && useSettings.getState().dropQueued && s.queue[s.index];
    return { queue: drop ? s.queue.filter((_, i) => i !== s.index) : s.queue, index: drop ? index - 1 : index, queuedNow: index > s.index && index - s.index <= s.added ? true : undefined, added: index > s.index ? Math.max(0, s.added - (index - s.index)) : 0, loading: true, error: "", heard: s.heard?.includes(track.id) ? s.heard : [...(s.heard ?? []), track.id] };
  });
  index = get().index;
  const activeStation = stationOf(get().source);
  if (activeStation) {
    const prevTrail = activeStation.trail ?? [];
    const lastPlayed = prevTrail.at(-1);
    if (!(lastPlayed?.t.id === track.id && Date.now() - lastPlayed.at < 10_000)) {
      editStation(activeStation.id, (s) => ({
        trail: [...(s.trail ?? []), { at: Date.now(), t: entry(track), ...(track.fresh && { fresh: true as const }) }].slice(-60),
      }));
    }
  }
  const old = audio;
  const buffered = ready?.id === track.id && !start;
  start ||= lead(track); // a song heard before starts where its sound does
  resume.time = start;
  audio = buffered ? ready!.el : other();
  ready = undefined;
  clearInterval(ramp), clearInterval(dip), (pausing = false);
  // The other player stops and lets go of its track, so one still starting (a quick skip and back) can't
  // play over this one. A crossfade lets the old track play out.
  for (const p of players) if (fade && p === old) continue;
  else if (buffered && p === audio) p.pause();
  else p.pause(), URL.revokeObjectURL(p.src), p.removeAttribute("src"), p.load();
  fades.set(audio, fade ? 0 : 1);
  level(audio);
  emit();
  setMediaSession(track);
  setAccent(art(track.thumb, 64));
  listened(start);
  fill([track]), covers([track], "now"), credit(track);
  if (!guestControls() && get().repeat === "off" && (useSettings.getState().autoplay || stationOf(get().source))) fillSoon(index); // autoplay; a station always goes on
  try {
    if (buffered) await audio.play();
    else if (track.file) loudness.set(audio, 0), level(audio), await playFile(audio, track.file, start, true, track.id);
    else {
      const data = await fetchCached(track);
      if (me !== latest) return;
      markFound();
      // Playing at all means it's there: a long mix still loading the rest loses its Unavailable at once.
      audio.addEventListener("playing", () => me === latest && missing(track, false), { once: true });
      loudness.set(audio, data.loudness), level(audio);
      await (audio instanceof NativePlayer
        ? playNativeStream(audio, data, start, true, recording(track), () => me !== latest)
        : playAudio(audio, data, start, true, recording(track), undefined, () => me !== latest));
    }
    if (me !== latest) return;
    if (whole() && !buffered) void reopen(); // starts at once, and the EQ takes over once it's rendered (a second)
    missing(track, false);
    if (!guestControls()) prefetch();
    if (fade) crossfade(old, audio, fade);
  } catch (e) {
    if (me !== latest) return; // cut short by the next load: its audio is still good for going back
    audio.removeAttribute("src");
    cache.delete(track.id);
    report(e);
    if (guestControls()) {
      set({ error: e instanceof Error ? e.message : String(e) });
      return;
    }
    // Say so where it can't be missed, and move on to the next song, never wrapping round, so a queue of
    // songs that won't play can't loop forever.
    const after = nextIndex(index, false), by = track.artists.map((a) => a.name).join(", ");
    // YouTube wants you signed in for it (age-restricted, or it thinks you're a bot): with Ask to Sign In on, it stops
    // here and asks, rather than counting the song as missing and moving on.
    if (navigator.onLine && !useYtMusic.getState().auth && useYtPrefs.getState().ask && ((e as { needsSignIn?: boolean })?.needsSignIn || /sign in/i.test(String(e instanceof Error ? e.message : e))))
      return notify({ warn: true, sticky: true, text: tr("store.needsYtm", { title: track.title }), detail: tr("store.needsYtmDetail"), action: { label: tr("store.connectEllipsis"), run: () => set({ toast: undefined, dialog: { kind: "youtube" } }) } });
    // No connection isn't a missing song: nothing is marked Unavailable or skipped, and it plays once you're back online.
    // WebKit's onLine lags behind a dropped connection, so a request that never got out counts too.
    if (!navigator.onLine || /error sending request|failed to fetch|load failed|network ?error|connection/i.test(String(e instanceof Error ? e.message : e))) {
      set({ error: "" });
      const again = () => get().queue[get().index]?.id === track.id && (set({ toast: undefined }), void load(get().index, start));
      addEventListener("online", again, { once: true });
      return notify({ warn: true, sticky: true, text: tr("store.willPlayOnline", { title: track.title }), action: { label: tr("common.tryAgain"), run: again } });
    }
    if (jamPlayback === "host") {
      const detail = e instanceof Error ? e.message : String(e);
      set({ error: detail });
      notify({ warn: true, text: tr("store.couldntPlayHost", { title: track.title }), detail, action: { label: tr("common.tryAgain"), run: () => { if (get().queue[get().index]?.id === track.id) void load(get().index); } } });
      return;
    }
    const msg = e instanceof Error ? e.message : String(e);
    if ((e as { retryable?: boolean })?.retryable || /stream request failed: (403|429|5\d\d)|couldn’t play this song \((429|5\d\d)\)|sourcebuffer/i.test(msg)) {
      audio.pause();
      set({ error: "" });
      return notify({ warn: true, text: tr("store.couldntStream", { title: track.title }), detail: tr("store.streamInterrupted"), action: { label: tr("common.tryAgain"), run: () => { if (get().queue[get().index]?.id === track.id) (set({ toast: undefined }), void load(get().index, start)); } } });
    }
    if (navigator.onLine) missing(track, true);
    if (after < get().queue.length && navigator.onLine) return pass([track, ...get().queue.slice(index + 1, after).filter(gone)]), void load(after);
    notify({ warn: true, text: navigator.onLine ? tr("store.couldntFindSong", { title: track.title }) : tr("store.offline"), detail: after < get().queue.length ? tr("store.skippedBy", { artist: by }) : by, action: { label: tr("common.tryAgain"), run: () => (set({ toast: undefined }), void load(index)) } });
    if (after < get().queue.length) return void load(after);
  } finally {
    if (me === latest) set({ loading: false, held: undefined });
  }
}
// "Skipped 2 songs that aren't available" over the player bar, with View listing them (views.tsx Passed).
function pass(tracks: Track[]) {
  const was = get().passed ?? [], add = tracks.filter((t) => !was.some((p) => p.id === t.id));
  if (!add.length) return;
  const passed = [...was, ...add];
  set({ passed });
  notify({ warn: true, text: tc("skippedSong", passed.length), ms: 8000, action: { label: tr("common.view"), run: () => (set({ toast: undefined }), set({ dialog: { kind: "passed" } })) } });
}
// Equal-power curves, so the overlap doesn't dip in the middle.
function crossfade(from: AudioPlayer, to: AudioPlayer, seconds: number) {
  const t0 = performance.now();
  ramp = setInterval(() => {
    const x = Math.min(1, (performance.now() - t0) / (seconds * 1000));
    fades.set(to, Math.sin((x * Math.PI) / 2)), fades.set(from, Math.cos((x * Math.PI) / 2));
    level(to), level(from);
    if (x === 1) clearInterval(ramp), from.pause();
  }, 50);
}
// Gapless: the next track buffers in the idle player in the last 20 s, so ended can start it at once.
async function preload(t: Track) {
  const el = other();
  if (!el.paused) return; // still fading out
  ready = { id: t.id, el };
  try {
    if (t.file) return loudness.set(el, 0), await playFile(el, t.file, lead(t), false, t.id);
    if (el instanceof NativePlayer) {
      const data = await fetchCached(t);
      if (ready?.el !== el || ready.id !== t.id) return;
      loudness.set(el, data.loudness);
      await playNativeStream(el, data, lead(t), false, recording(t), () => ready?.el !== el || ready.id !== t.id);
      return;
    }
    const data = await fetchCached(t), w = await decode(data);
    if (ready?.el !== el || ready.id !== t.id) return w && URL.revokeObjectURL(w.url);
    loudness.set(el, data.loudness);
    await playAudio(el, data, lead(t), false, recording(t), w, () => ready?.el !== el || ready.id !== t.id);
  } catch {
    if (ready?.el === el) ready = undefined;
  }
}
on("timeupdate", () => {
  // A quiet end ends the song. A song heard for the first time steps past its quiet start once that's
  // worked out (a second or so in); after that it starts there.
  const { from, to } = sound();
  if (!audio.paused && from > 0.5 && audio.currentTime < from - 0.25) audio.currentTime = from;
  else if (!audio.paused && audio.currentTime > to + 0.3) audio.currentTime = audio.duration;
  const { queue, index, repeat, sleep, loading } = get();
  if (guestControls()) return;
  const t = queue[nextIndex(index)];
  if (!t || loading || repeat === "one" || sleep === "track") return;
  const left = Math.min(audio.duration, to + 0.3) - audio.currentTime;
  const fade = useSettings.getState().crossfade;
  if (left < fade + 20 && ready?.id !== t.id) void preload(t);
  if (fade && left <= fade) advance(fade); // load() swaps audio, so this fires once
});
on("playing", () => (endSkip(), set({ loading: false, held: undefined })));
// A song that came without a length gets the one its stream says.
on("durationchange", () => {
  const t = get().queue[get().index];
  if (t && !t.duration && Number.isFinite(audio.duration) && audio.duration > 0) patch(t.id, { duration: `${Math.floor(audio.duration / 60)}:${String(Math.floor(audio.duration % 60)).padStart(2, "0")}` });
});

// The queue ran out: carry on with the last track's radio, minus anything already in it. If that finds
// nothing (a song not on YouTube, a hiccup), the radio of the few songs before it.
async function extend(seed: Track) {
  set({ more: "finding" });
  const before = get().queue;
  const st = stationOf(get().source);
  let more = st ? await stationSongs(st, inQueue(before)) : await mix([seed]);
  if (!more.length) more = await mix(before.slice(Math.max(0, before.length - 4), -1).reverse());
  const { queue } = get();
  if (queue.at(-1)?.id !== seed.id) return set({ more: undefined }); // you queued or played something else meanwhile
  const ids = inQueue(queue), add = more.filter((t) => !ids.has(t.id)).map((t) => ({ ...t, auto: true as const }));
  set({ queue: [...queue, ...add], more: add.length ? undefined : "none" });
  prefetch();
}
// The ids a queue holds, with the YouTube ones its imported songs were found as, so a radio doesn't
// bring back the song it started from.
const inQueue = (queue: Track[]) => new Set(queue.flatMap((t) => [t.id, known(t.id) ?? t.id, songOf(t)]));

// Reopened on the last song: fill Next Up now, not when you press Play. Only the main window calls it (startup.ts).
export function fillUpNext() {
  if (guestControls()) return;
  const { queue, index, repeat } = get();
  if (queue[index] && get().more !== "finding" && repeat === "off" && (useSettings.getState().autoplay || !!stationOf(get().source))) fillSoon(index);
}
// Autoplay finds its songs ten before the end, so Up Next shows them under its heading (as Spotify's does), and
// tries again on the last song if it found none.
function fillSoon(index: number) {
  const { queue, more } = get(), ahead = queue.slice(index + 1).filter(playable);
  if (!ahead.length || (ahead.length <= 10 && !more && !ahead.some((t) => t.auto))) void extend(queue.at(-1)!);
}

export function jump(index: number) {
  const guest = guestControls(), track = get().queue[index];
  if (guest && track) return guest.select(track);
  return load(index);
}
function advance(fade = 0) {
  const { queue, index } = get(), i = nextIndex(index);
  pass(queue.slice(index + 1, i).filter(gone));
  return load(i, 0, fade);
}
// With Crossfade on, skipping blends too, over at most 2 s. Mixtape §8.
const blend = () => Math.min(2, useSettings.getState().crossfade);
export const next = () => {
  const guest = guestControls();
  if (guest) return guest.skip("next");
  const st = stationOf(get().source);
  if (st && heard < 25 && get().queue[get().index]) {
    const now = Date.now(), lastTrailAt = st.trail?.at(-1)?.at ?? 0;
    editStation(st.id, (s) => {
      const last = s.notes.at(-1);
      const notes = last?.kind === "skip" && (last.at >= lastTrailAt || now - last.at < 20_000)
        ? [...s.notes.slice(0, -1), { at: now, kind: "skip" as const, count: (last.count ?? 1) + 1 }]
        : [...s.notes, { at: now, kind: "skip" as const, count: 1 }];
      return { notes: notes.slice(-80) };
    });
  }
  return advance(blend());
};
export function prev() {
  const guest = guestControls();
  if (guest) return guest.skip("prev");
  const { queue, index } = get();
  let i = index - 1;
  while (i >= 0 && !playable(queue[i])) i--;
  return read().time > 3 || i < 0 ? seekTo(0) : load(i, 0, blend());
}
on("ended", () => {
  if (guestControls()) return;
  const { sleep, repeat } = get();
  if (sleep === "track") return sleepIn();
  if (repeat === "one") seekTo(0), listened(0), audio.play();
  else advance(blend());
});

// The listening history counts a play once it's been listened to for 30 s, or all of a shorter song
// (playing time, so seeking past doesn't count). listened restarts the count for a song starting at.
let heard = 0, was = 0, logged = false, scrobbled = false, startedAt = Date.now();
const listened = (at: number) => {
  heard = 0;
  was = at;
  logged = false;
  scrobbled = false;
  startedAt = Date.now();
};
on("timeupdate", () => {
  const step = audio.currentTime - was;
  was = audio.currentTime;
  if (step <= 0 || step > 2) return;
  heard += step;
  const t = get().queue[get().index];
  if (!t) return;
  if (!logged && heard >= Math.min(30, (audio.duration || 31) - 1)) {
    logged = true;
    logPlay(t);
    if (!usePrivate.getState().on && !t.file) {
      void ytPlayed(recording(t)).catch((e) => console.warn("Couldn't send the play to YouTube:", e));
      void recordTrendingPlay(t);
    }
  }
  const dur = audio.duration || 0;
  if (!scrobbled && dur > 30 && heard >= Math.min(dur / 2, 240)) {
    scrobbled = true;
    sendScrobble(t, startedAt, dur);
  }
});

on("play", () => {
  const t = get().queue[get().index];
  if (t) ((s) => sendNowPlaying(t, s.duration || undefined, s.time))(read());
});
on("pause", () => clearDiscordRpc());
usePrivate.subscribe((s) => s.on && clearDiscordRpc());

// Play and pause fade over 0.3 s, as Mixtape's do, so neither clicks; the button shows paused at once. Mixtape §8.
function glide(el: AudioPlayer, to: number, done?: () => void) {
  clearInterval(dip);
  const from = fades.get(el) ?? 1, t0 = performance.now();
  let last = t0;
  dip = setInterval(() => {
    // Timers running late (macOS slowing a background app) would step the fade a second at a time: it ends at once instead.
    const now = performance.now(), x = now - last > 100 ? 1 : Math.min(1, (now - t0) / 300);
    last = now;
    fades.set(el, from + (to - from) * x), level(el);
    if (x === 1) clearInterval(dip), done?.();
  }, 16);
}
// Pausing mid-crossfade stops both tracks and leaves the new one at full level.
export function pause() {
  clearInterval(ramp);
  const el = audio;
  players.forEach((p) => p !== el && p.pause());
  if (el.paused) return;
  (pausing = true), emit();
  if (useNativeAudio) pushNowPlaying();
  glide(el, 0, () => ((pausing = false), el.pause(), fades.set(el, 1), level(el)));
}
function unpause() {
  if (audio.paused) fades.set(audio, 0), level(audio);
  (pausing = false), audio.play().catch(() => {}), glide(audio, 1);
}
export const toggle = () => (guestControls() ? guestControls()!.toggle() : get().error && jamPlayback === "host" ? load(get().index) : !audio.src && !get().loading ? load(get().index, resume.time) : audio.paused || pausing ? unpause() : pause());
// First listen (Home): the best 15 seconds of a song you've never played, in a player of its own, so your queue, history
// and lyrics never see it. Your own song waits, and carries on where it was after.
export const PREVIEW = 15;
export const useDiscoverMode = create<{ auto: boolean }>(() => ({ auto: safeLsGet("discoverAuto") === "1" }));
export function setDiscoverAuto(auto: boolean) {
  safeLsSet("discoverAuto", auto ? "1" : "0");
  useDiscoverMode.setState({ auto });
}
export const usePreview = create<{ id?: string; left: number; loading?: boolean; paused?: boolean; feed?: Track[]; at?: number; prompt?: Prompt }>()(() => ({ left: PREVIEW }));
const taster = new Audio();
// The visual timeline follows the preview, never the paused queue player.
export function discoverClock(t: Track) {
  const time = taster.currentTime, beat = beats.get(taster);
  return { time: Math.max(0, time - lead(t)), elapsed: Math.max(0, time - tasteFrom),
    power: beat?.src === taster.src ? beat.bands[0]?.[Math.floor(time * 30)] ?? 0 : 0 };
}
if (!inApp) taster.crossOrigin = "anonymous";
let tasting = 0, tasteFrom = 0, waiting = false; // waiting: your own song was playing
export function stopPreview(carryOn = true) {
  if (!usePreview.getState().id && !usePreview.getState().prompt) return;
  tasting++;
  const go = carryOn && waiting;
  waiting = false;
  usePreview.setState({ id: undefined, left: PREVIEW, loading: false, paused: false, feed: undefined, at: undefined, prompt: undefined });
  taster.pause(), URL.revokeObjectURL(taster.src), taster.removeAttribute("src"), taster.load();
  if (go) unpause();
}
const wordsOf = (t: Track) => import("./lyrics").then(async l => {
  const x = await l.lyricsOf(t);
  return { lines: x?.synced && !x.instrumental ? x.lines : [], bestPart: l.bestPart };
}).catch(() => undefined);
export const warmPreview = (t: Track) => (warm(t), void wordsOf(t));
// Freeze the order for a session. Liking a song mustn't move the one under your finger.
export function startDiscover(tracks: Track[]) {
  const feed = Array.from(new Map(tracks.map(t => [t.id, t])).values());
  if (feed.length) void preview(feed[0], feed, 0);
}
export function showDiscoverReel(position: number) {
  const { feed } = usePreview.getState();
  if (!feed) return;
  const reel = discoverReels(feed.length)[position];
  if (!reel) return;
  const { at, prompt } = reel;
  if (!prompt) return void preview(feed[at], feed, at);
  // Cancel any in-flight preview. Keep the original queue paused until exit.
  tasting++;
  taster.pause();
  URL.revokeObjectURL(taster.src);
  taster.removeAttribute("src");
  taster.load();
  usePreview.setState({ id: undefined, left: 0, loading: false, paused: true, at, prompt });
}
export function stepDiscover(by: 1 | -1) {
  const { feed, at, prompt } = usePreview.getState();
  if (!feed || at === undefined) return;
  const position = discoverReels(feed.length).findIndex(r => r.at === at && r.prompt === prompt);
  if (position >= 0) showDiscoverReel(position + by);
}
export function toggleDiscover() {
  const { feed, loading, prompt } = usePreview.getState();
  if (!feed || loading || prompt) return;
  if (!taster.paused) taster.pause(), usePreview.setState({ paused: true });
  else {
    const me = tasting;
    void taster.play().catch(() => { if (me === tasting) stopPreview(); });
  }
}
export async function preview(t: Track, feed?: Track[], at = 0) {
  if (jamPlayback || needAccount(t)) return; // a Jam's song is everyone's: it isn't yours to pause
  const me = ++tasting, stale = () => me !== tasting;
  if (!audio.paused && !pausing) (waiting = true), pause();
  taster.pause();
  const seconds = feed ? DISCOVER_SECONDS : PREVIEW;
  usePreview.setState({ id: t.id, left: seconds, loading: true, paused: false, feed, at, prompt: undefined });
  try {
    // Bound the whole wait, including decoding and a stream that never starts.
    setTimeout(() => {
      if (!stale() && usePreview.getState().loading) {
        stopPreview();
        notify({ warn: true, text: tr("store.couldntStream", { title: t.title }) });
      }
    }, 12_000);
    const [data, words] = await Promise.all([fetchCached(t), Promise.race([wordsOf(t), new Promise<undefined>((r) => setTimeout(r, feed ? 350 : 1500))])]);
    if (stale()) return;
    // The Mac app's web view can't be counted on for Opus: it's decoded whole there, as with the EQ on (wav).
    const w = useNativeAudio && data.chunks.length && !/mp4|mpeg/.test(data.mime) ? await wav(data.chunks) : undefined;
    if (stale()) return w && URL.revokeObjectURL(w.url);
    const length = w?.buf.duration || data.duration || parseSecs(t.duration) || 180;
    const offset = lead(t);
    if (feed) {
      const lines = words?.lines ?? [];
      const timed = offset ? lines.map(({ text, time }) => ({ text, time: time + offset })) : lines;
      tasteFrom = discoverStart(timed, length, w && previewLevels(w.buf), seconds);
    } else tasteFrom = words ? Math.min(offset + words.bestPart(words.lines, length, seconds), Math.max(0, length - seconds)) : length / 3;
    loudness.set(taster, data.loudness), level(taster);
    await playAudio(taster, data, tasteFrom, true, undefined, w, stale);
  } catch (e) {
    if (stale()) return;
    console.warn("First listen:", e), stopPreview();
    notify({ warn: true, text: tr("store.couldntStream", { title: t.title }) });
  }
}
taster.addEventListener("playing", () => {
  if (taster.paused || usePreview.getState().prompt) return;
  const { feed, at, loading } = usePreview.getState();
  usePreview.setState({ loading: false, paused: false });
  if (loading && feed && at !== undefined) feed.slice(at + 1, at + 3).forEach(warmPreview);
});
function finishPreview() {
  const { loading, feed, paused, at } = usePreview.getState();
  if (loading) return;
  if (!feed) return stopPreview();
  if (paused) return;
  if (useDiscoverMode.getState().auto && at !== undefined && feed[at + 1]) return stepDiscover(1);
  const me = tasting;
  taster.currentTime = tasteFrom;
  usePreview.setState({ left: DISCOVER_SECONDS });
  if (taster.paused) void taster.play().catch(() => { if (me === tasting) stopPreview(); });
}
taster.addEventListener("ended", () => { if (taster.ended) finishPreview(); });
taster.addEventListener("timeupdate", () => {
  if (!usePreview.getState().id || usePreview.getState().loading) return;
  level(taster); // the volume and mute are yours
  const seconds = usePreview.getState().feed ? DISCOVER_SECONDS : PREVIEW;
  const left = Math.min(seconds, seconds - taster.currentTime + tasteFrom);
  left > 0 ? usePreview.setState({ left }) : finishPreview();
});
on("playing", () => pausing || stopPreview(false)); // your own song started some other way (the Play key, the menu bar)
let saved = 0;
const save = () => {
  saved = audio.currentTime;
  safeLsSet("resume", JSON.stringify({ time: audio.src ? audio.currentTime : resume.time, volume: vol, muted }));
};
on("timeupdate", () => Math.abs(audio.currentTime - saved) > 5 && save());
on("pause", save);
addEventListener("pagehide", save);

// Smart Shuffle: radio from the current track and two upcoming ones, mixed into Up Next (Spotify's
// pattern). Several seeds, because a queue that is itself a radio already holds its seed's mix.
async function recommend() {
  const { queue, index } = get();
  const seed = queue[index];
  const recs = seed ? await mix([seed, ...shuffled(queue.slice(index + 1).filter((t) => !skipped(t))).slice(0, 2)], inQueue(queue)) : [];
  if (!recs.length) return notify({ text: tr("store.noRecommendations") });
  const now = get();
  if (now.shuffle !== "smart" || now.queue[now.index]?.id !== seed?.id) return; // you moved on meanwhile
  const at = now.index + 1 + now.added;
  // A recommendation after your second track, then after every third. Leaving Smart Shuffle drops them: they aren't in original.
  const rest = now.queue.slice(at).flatMap((t, i) => (i % 3 === 1 && recs.length ? [t, { ...recs.shift()!, rec: true as const }] : [t]));
  const tail = now.queue.length - at < 2 ? recs.map((t) => ({ ...t, rec: true as const })) : []; // a queue too short to mix into gets them all after it
  set({ queue: [...now.queue.slice(0, at), ...rest, ...tail] });
}

// Off, Shuffle, Smart Shuffle, as in Spotify. It's also the setting of the list that's playing.
export const toggleShuffle = () => {
  if (guestControls()) return;
  const { shuffle, queue, index, added, original, source, radio } = get();
  const keep = queue.slice(0, index + 1 + added); // played, current, and what you queued stay put
  if (!shuffle) set({ shuffle: true, original: queue, queue: [...keep, ...shuffled(queue.slice(keep.length))] });
  else if (shuffle === true) set({ shuffle: "smart" }), void recommend();
  else {
    const ids = new Set(keep.map((t) => t.id));
    const at = keep.filter((t) => !t.rec).at(-1)?.id; // a recommendation isn't in original
    const rest = original ? original.slice(original.findIndex((t) => t.id === at) + 1) : queue.slice(keep.length);
    set({ shuffle: false, original: undefined, queue: [...keep, ...rest.filter((t) => !ids.has(t.id) && !t.rec)] });
  }
  if (source && !radio) set((s) => ({ shuffles: { ...s.shuffles, [source]: s.shuffle } }));
  prefetch();
};
// A list's Shuffle button: while the queue plays from that list it's the player's Shuffle, otherwise only the list's setting.
export const toggleListShuffle = (key: string) => {
  const { source, radio, shuffles } = get();
  if (source === key && !radio) return toggleShuffle();
  const now = shuffles[key];
  set({ shuffles: { ...shuffles, [key]: !now ? true : now === true ? "smart" : false } });
};
export const cycleRepeat = () => {
  if (!guestControls()) set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" }));
};

// Play Next goes straight after the current track; Add to Queue after what you've already queued.
export function enqueue(tracks: Track[], soon: boolean, quiet = false) {
  if (needAccount()) return;
  const guest = guestControls();
  if (guest) return guest.enqueue(tracks, soon);
  const { queue, index, added } = get();
  if (!queue[index]) return play(tracks, 0);
  const at = index + 1 + (soon ? 0 : added);
  set({ queue: [...queue.slice(0, at), ...tracks, ...queue.slice(at)], added: added + tracks.length });
  if (!quiet) notify({ text: soon ? tr("store.playingNext") : tr("store.addedToQueue"), detail: tracks.length > 1 ? tc("song", tracks.length) : tracks[0]?.title, thumb: tracks[0]?.thumb, action: ((s) => s.queue && !s.panel)(useSettings.getState()) ? undefined : { label: tr("common.view"), run: () => (set({ toast: undefined }), useSettings.setState({ queue: true, panel: undefined })) } });
  prefetch();
}
// Indexes are into the whole queue; Up Next only offers ones after the current track. A song dropped in another
// lane joins it: into Next in Queue it counts as queued, into Autoplay it's one of its songs (views.tsx QueuePanel).
export const moveInQueue = (from: number, to: number) =>
  set((s) => {
    if (from === s.index || from === to || from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length) return s;
    const queue = [...s.queue], mine = (i: number) => i > s.index && i <= s.index + s.added;
    const { auto, ...t } = queue.splice(from, 1)[0];
    queue.splice(to, 0, s.queue[to]?.auto && !mine(to) ? { ...t, auto: true } : t);
    let index = s.index;
    if (from < s.index && to >= s.index) index--;
    else if (from > s.index && to <= s.index) index++;
    return { queue, index, added: s.added + +mine(to) - +mine(from) };
  });
export const removeFromQueue = (i: number) => set((s) => ({ queue: s.queue.filter((_, j) => j !== i), index: i < s.index ? s.index - 1 : s.index, added: i > s.index && i <= s.index + s.added ? Math.max(0, s.added - 1) : s.added })); // a played song taken out keeps the same one playing
export function clearQueue() {
  const { queue, added, original } = get();
  set((s) => ({ queue: s.queue.slice(0, s.index + 1), added: 0, original: undefined }));
  notify({ text: tr("store.queueCleared"), undo: () => set({ queue, added, original, toast: undefined }) });
}

let sleepTimer = 0;
export function sleepIn(minutes?: number | "track", quiet?: boolean) {
  clearTimeout(sleepTimer);
  if (typeof minutes === "number") sleepTimer = setTimeout(() => { if (!guestControls()) pause(); set({ sleep: undefined }); }, minutes * 60_000);
  set({ sleep: typeof minutes === "number" ? Date.now() + minutes * 60_000 : minutes });
  if (minutes && !quiet) notify({ text: tr("store.sleepTimerSet"), detail: minutes === "track" ? tr("store.sleepEndOfTrack") : tr("store.sleepInMinutes", { duration: tc("minute", minutes) }) });
  else if (get().toast?.text === tr("store.sleepTimerSet")) set({ toast: undefined });
}

// An image's most prominent vivid hue, by chroma-weighted 30° hue buckets.
// Grey or dark artwork, with no hue to speak of, gives its average colour. Undefined if it can't be read.
export const hueOf = (src: string) =>
  new Promise<string | undefined>((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // googleusercontent and ytimg allow it; a tainted canvas can't be read
    img.onerror = () => done(undefined);
    img.onload = () => {
      try {
        const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, 24, 24);
        const px = ctx.getImageData(0, 0, 24, 24).data;
        const buckets = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
        const avg = [0, 0, 0];
        for (let i = 0; i < px.length; i += 4) {
          const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
          avg[0] += r; avg[1] += g; avg[2] += b;
          const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
          if (d < 40) continue;
          const h = (max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60;
          const k = buckets[Math.floor(((h + 360) % 360) / 30)], w = (d / 255) ** 2;
          k.w += w; k.r += r * w; k.g += g * w; k.b += b * w;
        }
        const k = buckets.reduce((a, b) => (b.w > a.w ? b : a)), n = px.length / 4;
        done(k.w > 1.5 ? `rgb(${k.r / k.w} ${k.g / k.w} ${k.b / k.w})` : `rgb(${avg[0] / n} ${avg[1] / n} ${avg[2] / n})`);
      } catch {
        done(undefined);
      }
    };
    img.src = src;
  });

// The UI's one colour: the artwork's hue. index.css clamps it to a readable lightness and fades between tracks.
let accentSrc: string | undefined;
function setAccent(src?: string) {
  accentSrc = src;
  if (!useSettings.getState().artworkAccent) return document.documentElement.style.removeProperty("--accent-raw");
  if (!src) return;
  void hueOf(src).then((c) => c && src === accentSrc && easeAccent(document.documentElement, c));
}
// Eases an element's --accent-raw straight across to c (oklab), so it never passes through other hues on the way (going round the
// colour wheel in oklch did: yellow to red by way of green). Opposite colours meet in a soft grey half way, as a crossfade would.
export function easeAccent(el: HTMLElement, c: string) {
  const from = getComputedStyle(el).getPropertyValue("--accent-raw").trim();
  el.getAnimations().forEach((a) => a.id === "tint" && a.cancel());
  el.style.setProperty("--accent-raw", c);
  if (from) el.animate([0, 25, 50, 75, 100].map((p) => ({ "--accent-raw": `color-mix(in oklab, ${c} ${p}%, ${from})` })), { id: "tint", duration: 600, easing: "ease" });
}

// Nonchalant: a page's own room (App.tsx Room), by page id: a mix's or radio's cover as a still picture (views.tsx MixPage, RadioCover).
export const useRooms = create<Record<string, string>>(() => ({}));

export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]; // old Mixtape's 10 bands

// Small and read synchronously at startup, so the theme is right on the first frame: localStorage.
// sidebarWidth is the expanded width; closed, the sidebar is the icon rail. queue is the panel beside the page and panel what it shows (unset: the Queue, recent: Recently Played, now: Now Playing), queueWidth its width; coverWidth the cover on album and playlist pages (unset: it follows the window); nowWidth the song's side of Now Playing beside the lyrics or Up Next.
// crossfade is in seconds (0 is gapless); eq is dB per EQ_BANDS band. lyricsPeek is the line on the player bar;
// lyricsWords lights lyrics word by word (timing the words of lyrics that only time lines from the song, lyrics.ts align, or by estimate), or else whole lines; translateTo is a language code, "" for
// the system's (lyrics.ts translateTarget). lyricsStill keeps the lyrics from moving: they don't follow the
// system's Reduce Motion, so they look the same for everyone unless this is on. lyricsDrift keeps the lyrics
// backdrop's colours drifting, whatever either Reduce Motion says. lyricsGenius shows Genius explanations with the lyrics. The Library page keeps
// its view, order and filter; likedSort is how Liked Songs lists its songs (a playlist keeps its own).
export type LibrarySort = "recents" | "added" | "name" | "creator";
// trackCols: how song lists share their width between Title, Album and Date Added (views.tsx TrackList).
export const TRACK_COLS: [number, number, number] = [5, 3, 2];
export type LibraryFilter = "playlists" | "albums" | "artists" | "genres" | "songs" | "downloaded" | "youtube";
type Settings = {
  theme: "system" | "light" | "dark"; look?: "classic" | "nonchalant"; artworkAccent: boolean; sidebar: boolean; sidebarWidth: number; folded?: ("library" | "playlists")[]; openFolders?: string[]; sidebarHidden?: string[]; sidebarOrder?: Partial<Record<"top" | "lib" | "blocks", string[]>>; queue: boolean; panel?: "now" | "recent" | "sound"; queueWidth: number; coverWidth?: number; nowWidth?: number; nowSide?: "lyrics" | "queue" | "none";
  quality: Quality; ahead: number; storageLimitGb?: number; browse: boolean; normalize: boolean; crossfade: number; eq: number[]; eqOn: boolean;
  lyricsPeek: boolean; lyricsWords: boolean; lyricsTranslate: boolean; lyricsRomanise: boolean; translateTo: string; lyricsStill: boolean; lyricsDrift: boolean; lyricsGenius: boolean;
  libraryView: "grid" | "list"; librarySort: LibrarySort; libraryFilter?: LibraryFilter; hideRecent?: boolean; homeHidden?: string[]; homeFolded?: string[]; likedSort: TrackSort; localSort: TrackSort; trackCols: [number, number, number];
  autoplay: boolean; reduceMotion: "system" | "on" | "off"; glass?: boolean | "liquid"; zoom: number; lyricsOff: LyricsSource[]; history: boolean;
  keymap: Record<string, string>; loginHidden: boolean; closeToTray: boolean; country: string;
  menuBar: "off" | "icon" | "song" | "lyrics"; // the menu bar (tray) player, and what shows beside its icon (Mac only)
  menuBarFor: string[]; // the accounts that turned it on; it only shows while one of them is signed in
  notchFor: string[]; notch: NotchPrefs; // the notch player (notch.tsx, Mac only): the accounts that turned it on, the same way, and how it looks (Settings → Notch)
  listenBrainzToken: string; lastfmSessionKey: string; lastfmUsername: string; discordRpc: boolean;
  resumeQueue: boolean; pauseOnDevice: boolean; dropQueued: boolean; // Settings → Playback
  autoUpdate: boolean; // Settings → About: small updates install as you quit (update.ts)
  crashReports: boolean; // Settings → Privacy: off until you turn it on (crash.ts)
  usageStats: boolean; // Settings → Privacy: anonymous feature counts (stats.ts)
  speed: number; // Settings → Playback, 0.5× to 2×
  vinyl: boolean; // the player bar's Speed panel: faster sounds higher, like a record
  explicit: "play" | "clean" | "skip"; // Settings → Playback: skip passes explicit songs over like hidden ones (skipped)
  releaseAlerts: boolean; releasesSeen?: { at: number; ids?: string[] }; // Settings → Playback: new-release alerts (views.tsx watchReleases)
  shareActivity: boolean; // Settings → Privacy: share what you're playing in Friend Activity (friends.ts)
  friends: boolean; // Friend Activity right panel open
  outputUid?: string; // saved macOS output device UID for per-app routing
};
export type LyricsSource = "apple" | "lrclib" | "netease";
const defaultCountry = () => {
  try {
    const code = typeof navigator !== "undefined" ? navigator.language?.split("-")?.[1] : undefined;
    return (code && code.length === 2 ? code : "US").toUpperCase();
  } catch {
    return "US";
  }
};

export const useSettings = create<Settings>()(
  persist(
    (): Settings => ({
      theme: "system", artworkAccent: true, sidebar: true, sidebarWidth: 240, queue: false, queueWidth: 320,
      quality: "high", ahead: 1, storageLimitGb: 0, browse: true, normalize: true, crossfade: 0, eq: EQ_BANDS.map(() => 0), eqOn: false,
      lyricsPeek: true, lyricsWords: true, lyricsTranslate: false, lyricsRomanise: false, translateTo: "", lyricsStill: false, lyricsDrift: true, lyricsGenius: true,
      libraryView: globalThis.matchMedia?.("(max-width: 767px)").matches ? "list" : "grid", librarySort: "recents", likedSort: "custom", localSort: "custom", trackCols: TRACK_COLS,
      autoplay: true, reduceMotion: "system", zoom: 1, lyricsOff: [], history: true, keymap: {}, loginHidden: false, closeToTray: false, menuBar: "off", menuBarFor: [], notchFor: [], notch: NOTCH,
      country: defaultCountry(),
      listenBrainzToken: "", lastfmSessionKey: "", lastfmUsername: "", discordRpc: false,
      resumeQueue: true, pauseOnDevice: true, dropQueued: false, autoUpdate: true, crashReports: false, usageStats: inApp || getAnalyticsConsent() === "granted", speed: 1, vinyl: false, explicit: "play", releaseAlerts: false, shareActivity: true, friends: false,
    }),
    // Version 1: the menu bar player starts off, so it only appears once you turn it on. 2: the equalizer went from 6 bands to 10.
    // 3: Reduce Motion went from a switch (off meant the system's setting) to System, On or Off. 4: anonymous usage counts default on on desktop and off until accepted on web. 5: Reduce Motion defaults off so animations show unless turned on. 6: the notch player, off for everyone. 7: notch lyric lines. 8: Canopy-inspired notch tabs & controls.
    { name: "settings", version: 8, migrate: (s, v) => ({ ...(s as Settings), ...(v < 6 && { notchFor: [] }), ...(v < 7 && { notch: { ...NOTCH, lines: (s as { notchLyrics?: boolean }).notchLyrics === false ? 0 : 2 } }), ...(v < 8 && { notch: { ...NOTCH, ...(s as Settings).notch } }), ...(v < 1 && { menuBar: "off", menuBarFor: [] }), ...(v < 2 && { eq: EQ_BANDS.map(() => 0), eqOn: false }), ...(v < 4 && { usageStats: inApp }), ...(v < 3 && { reduceMotion: (s as { reduceMotion: unknown }).reduceMotion === true ? "on" : "system" }) }) },
  ),
);
// Both players keep your speed from song to song (a new song resets playbackRate to the default), pitch kept
// unless Vinyl links them. Only touched when they change: each write restarts WebKit's time-stretcher, which
// stutters and doubles the sound (and every other setting change ran this too).
const speed = (s = useSettings.getState(), was?: Settings) => {
  players.forEach((p) => { if (!guestControls() && p.playbackRate !== s.speed) p.defaultPlaybackRate = p.playbackRate = s.speed; if (p.preservesPitch === s.vinyl) p.preservesPitch = !s.vinyl; });
  if (useNativeAudio && was && (s.speed !== was.speed || s.vinyl !== was.vinyl)) pushNowPlaying();
};
speed(), useSettings.subscribe(speed);
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
// Intel Macs can't time words from the song (lib.rs can_align), so they highlight whole lines like Spotify:
// lyricsWords stays off there and Settings → Lyrics hides its switch.
export let canAlign = true;
// Liquid Glass needs macOS 26 (lib.rs can_liquid): before that Settings hides it, and a Mac that had it falls back to Glass.
const useLiquidCap = create<{ ok: boolean }>(() => ({ ok: false }));
export const useCanLiquid = () => useLiquidCap((s) => s.ok);
if ("__TAURI_INTERNALS__" in window) void invoke<boolean>("can_liquid").then((ok) => { useLiquidCap.setState({ ok }); if (!ok && useSettings.getState().glass === "liquid") useSettings.setState({ glass: true }); }, () => {});
if ("__TAURI_INTERNALS__" in window) void invoke<boolean>("can_align").then((ok) => { canAlign = ok; if (!ok) useSettings.setState({ lyricsWords: false }); }, () => {});
// Every preference back to how it started; Last.fm and ListenBrainz stay signed in.
export function resetSettings() {
  const { listenBrainzToken, lastfmSessionKey, lastfmUsername } = useSettings.getState();
  useSettings.setState({ ...useSettings.getInitialState(), listenBrainzToken, lastfmSessionKey, lastfmUsername, lyricsWords: canAlign });
  notify({ text: tr("store.settingsReset") });
}
useSettings.subscribe((s, was) => {
  if (was?.discordRpc && !s.discordRpc) clearDiscordRpc();
});
// Reduce Motion: yours, or the system's when you leave it on System.
export const sysCalm = matchMedia("(prefers-reduced-motion: reduce)");
export const onSysCalm = (f: () => void) => (sysCalm.addEventListener("change", f), () => sysCalm.removeEventListener("change", f));
export const calm = (s = useSettings.getState()) => s.reduceMotion === "on" || (s.reduceMotion === "system" && sysCalm.matches);
sysCalm.addEventListener("change", () => applySettings(useSettings.getState()));
const applySettings = (s: Settings, was?: Settings) => {
  document.documentElement.dataset.theme = s.theme; // index.css: color-scheme picks every token's light or dark value
  localStorage.theme = s.theme; // index.html reads it before anything loads, for the iPhone's status bar
  document.documentElement.dataset.look = s.look ?? "classic"; // index.css and App.tsx: Nonchalant, the new look, while you try it
  // The Mac's glass window (and its menus) follow your theme too, not just the system's.
  if (s.theme !== was?.theme && document.documentElement.classList.contains("mac")) void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().setTheme(s.theme === "system" ? null : s.theme));
  document.documentElement.dataset.motion = calm() ? "reduce" : ""; // index.css: the only switch it reads, so On and Off win over the system
  const solid = s.look === "nonchalant"; // Nonchalant paints its own window, so it's always solid; Glass stays a Classic choice
  document.documentElement.classList.toggle("glass", !solid && s.glass !== false); // index.css: the Mac's glass window, on unless you turn it off
  document.documentElement.classList.toggle("liquid", !solid && s.glass === "liquid"); // index.css and App.tsx: macOS's own glass panels behind the sidebar, queue and player
  if (s.zoom !== was?.zoom && "__TAURI_INTERNALS__" in window) {
    // The page's blurs pause while it re-lays out (index.css .zooming): over the see-through Liquid Glass window each would sample the desktop again and flash dark.
    document.documentElement.classList.add("zooming"), clearTimeout(zooming), (zooming = window.setTimeout(() => document.documentElement.classList.remove("zooming"), 400));
    void import("@tauri-apps/api/webview").then(({ getCurrentWebview }) => getCurrentWebview().setZoom(s.zoom));
    // The Mac frame's sizes (index.css --z) follow in the resize the new zoom causes, which comes in the same frame as its layout:
    // set any sooner or later, the sidebar drew one frame at the old sizes and jumped.
    zoomTo = s.zoom;
  }
  if (s.usageStats !== was?.usageStats) setUsageEnabled(s.usageStats);
  if (was && s.usageStats !== was.usageStats && !inApp) setAnalyticsConsent(s.usageStats);
  if (s.artworkAccent !== was?.artworkAccent) setAccent(accentSrc);
  if (s.normalize !== was?.normalize) players.forEach(level);
  if (was && s.quality !== was.quality) {
    cache.clear();
    ready = undefined;
    const cur = get().queue[get().index];
    if (cur && !cur.file && !downloads.has?.(cur.id) && audio.src) {
      const at = audio.currentTime;
      if (!audio.paused) void load(get().index, at);
      else {
        resume.time = at;
        URL.revokeObjectURL(audio.src), audio.removeAttribute("src"), audio.load();
        emit();
      }
    }
  }
  if (useNativeAudio) {
    if (!was || s.eq !== was.eq || s.eqOn !== was.eqOn) syncNativeEq(s.eqOn ? s.eq : []);
  } else if (s.eq !== was?.eq || s.eqOn !== was?.eqOn) live ? equalize(s.eqOn ? s.eq : []) : was && (clearTimeout(retune), s.eqOn !== was.eqOn ? void reopen() : (retune = setTimeout(reopen, 150))); // the switch at once, the curve once you pause
};

// The equalizer is the only Web Audio in the app, built the first time a band moves off 0: routing
// a media element through Web Audio is permanent, and plain <audio> is the safest path on WebKit.
export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Acoustic: [4, 4, 3, 1, 2, 2, 3, 3, 2, 1],
  "Bass Boost": [6, 8, 5, 2, 0, -1, -1, 0, 0, 0],
  "Bass Reducer": [-6, -5, -4, -2, 0, 0, 0, 0, 0, 0],
  Classical: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
  Dance: [5, 6, 4, 0, 2, 3, 4, 3, 2, 0],
  Deep: [6, 5, 3, 1, 2, 1, 0, -2, -4, -5],
  Electronic: [5, 4, 1, 0, -2, 1, 0, 1, 3, 5],
  "Hip-Hop": [6, 5, 2, 0, -1, 1, 3, 3, 2, 1],
  Jazz: [4, 3, 1, 2, -1, -1, 0, 1, 3, 4],
  "Late Night": [-5, -4, -1, 2, 4, 5, 4, 3, 1, 0],
  Latin: [5, 4, 1, 0, -1, -1, -1, 1, 3, 5],
  Loudness: [6, 5, 0, 0, -2, 0, -1, -4, 5, 2],
  Lounge: [-3, -1, 0, 1, 4, 2, 0, -1, 2, 1],
  Piano: [2, 1, 0, 2, 3, 1, 2, 4, 3, 2],
  Pop: [-1, -1, 0, 2, 4, 4, 2, 0, -1, -1],
  "R&B": [6, 5, 3, -1, -2, 2, 3, 3, 4, 5],
  Rock: [4, 3, 1, -1, -1, 0, 1, 2, 3, 4],
  "Small Speakers": [6, 5, 4, 2, 0, -1, -1, 0, 1, 2],
  "Spoken Word": [-4, -3, 0, 2, 4, 5, 5, 4, 1, -1],
  "Treble Boost": [0, 0, 0, 0, 0, 1, 2, 4, 5, 6],
  "Treble Reducer": [0, 0, 0, 0, 0, -1, -2, -4, -5, -6],
  Vocal: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
};
// Chromium (Windows) runs the equalizer live through Web Audio. WebKit plays a sped-up song through Web Audio
// twice over and loops its end on pause, so there a song with the EQ on is decoded whole with the EQ rendered in
// (yt.ts wav) and played as WAV. ponytail: a song you pick starts as it is and the EQ takes over a second in
// (reopen), and an EQ change re-renders the song (retune); songs buffered ahead come EQ'd.
const live = /Chrom|Edg/.test(navigator.userAgent);
const eqNow = () => ((s) => (s.eqOn ? s.eq : []))(useSettings.getState());
const whole = () => !useNativeAudio && !live && eqNow().some((g) => g);
const decode = (data: Awaited<ReturnType<typeof fetchCached>>) => (whole() && data.chunks.length ? wav(data.chunks, eqNow()) : undefined);
// The EQ changed: the song is rendered again and the new sound takes over from the old in the idle player,
// in a quick crossfade from the same moment, so the song never stops. The song buffered next is let go so it
// loads the same way.
let retune: ReturnType<typeof setTimeout> | undefined, tuning = 0, zooming = 0, zoomTo = 1;
// The first zoom loads the webview module first and can land after the 400ms, so .zooming lasts until 400ms after the zoom's own resize.
addEventListener("resize", () => (document.documentElement.style.setProperty("--z", String(zoomTo)), document.documentElement.classList.contains("zooming") && (clearTimeout(zooming), (zooming = window.setTimeout(() => document.documentElement.classList.remove("zooming"), 400)))));
async function reopen() {
  ready = undefined;
  const t = get().queue[get().index], from = audio, to = other(), me = ++tuning;
  if (useNativeAudio || !(from instanceof HTMLAudioElement) || !(to instanceof HTMLAudioElement)) return;
  if (!t || !from.src || (!whole() && decoded.get(from) !== from.src)) return;
  if (!to.paused) return void (retune = setTimeout(reopen, 1000)); // still fading out the last song
  const w = t.file ? await wav([fetch(fileUrl(t.file)).then((r) => r.arrayBuffer())], eqNow(), t.file) : await wav((await fetchCached(t)).chunks, eqNow());
  if (me !== tuning || audio !== from || get().queue[get().index] !== t || !to.paused) return URL.revokeObjectURL(w.url);
  URL.revokeObjectURL(to.src), (to.src = w.url), decoded.set(to, w.url);
  const b = beats.get(from); // the waves stay: same song, same beat
  b?.src === from.src ? beats.set(to, { ...b, src: w.url }) : void hear(to, w.buf, t.file ? t.id : recording(t));
  await new Promise((ok) => to.addEventListener("loadedmetadata", ok, { once: true }));
  if (me !== tuning || audio !== from) return;
  loudness.set(to, loudness.get(from) ?? 0), fades.set(to, from.paused ? 1 : 0), level(to);
  // Lined up before it's heard, by measuring while it plays silent. WebKit's clock lies for a moment after a seek
  // (it says lined up, then stalls a quarter second), so after each seek it waits till its clock keeps pace with
  // the old one's, then seeks again by however far off it still is. Never by playing faster or slower: WebKit's
  // pitch-keeping adds its own delay, and that was the loop.
  const seek = (at: number) => new Promise((ok) => (to.addEventListener("seeked", ok, { once: true }), (to.currentTime = at)));
  const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const end = performance.now() + 4000; // never longer than this: it swaps regardless after
  const steady = async () => { for (let ok = 0; ok < 3 && !from.paused && performance.now() < end; ) { const a = to.currentTime, b = from.currentTime; await sleep(100); ok = Math.abs(to.currentTime - a - (from.currentTime - b)) < 0.02 ? ok + 1 : 0; } }; // three 100 ms in a row: its clock settles about 0.4 s after a seek
  if (from.paused) await seek(from.currentTime);
  else {
    let lead = 0.24 * from.playbackRate; // how far ahead to aim: a seek while playing lands about this late
    await seek(from.currentTime + lead), await to.play();
    for (let i = 0; i < 4 && !from.paused && me === tuning && performance.now() < end; i++) {
      await steady();
      const off = from.currentTime - to.currentTime;
      if (Math.abs(off) < 0.03) break; // 30 ms is too short to hear as a repeat
      lead += off, await seek(from.currentTime + lead);
    }
    if (from.paused) to.pause(), fades.set(to, 1), level(to); // paused meanwhile: it takes over at full level
  }
  if (me !== tuning || audio !== from) return to.pause(); // a newer change took over
  audio = to, emit();
  if (!from.paused) clearInterval(ramp), crossfade(from, to, 0.08);
}
let bands: BiquadFilterNode[] | undefined;
function equalize(eq: number[]) {
  if (!live || (!bands && eq.every((g) => !g))) return;
  if (!bands) {
    const ctx = new AudioContext();
    bands = EQ_BANDS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking"; // lowshelf at 32 Hz, highshelf at 16 kHz, octave peaking bells in between
      b.frequency.value = f;
      if (b.type === "peaking") b.Q.value = 1.41;
      return b;
    });
    bands.reduce((a, b) => (a.connect(b), b)).connect(ctx.destination);
    for (const p of players) {
      if (!(p instanceof HTMLAudioElement)) continue;
      const g = ctx.createGain();
      ctx.createMediaElementSource(p).connect(g).connect(bands[0]);
      gains.set(p, g), level(p);
    }
    on("play", () => void ctx.resume()); // a context made before any click starts suspended
    if (!audio.paused) void ctx.resume();
  }
  bands.forEach((b, i) => (b.gain.value = eq[i] ?? 0));
}
applySettings(useSettings.getState());
// Settings → Playback: start with an empty queue instead of the last one, and pause when headphones
// come out (any audio device change, so plugging some in pauses too).
if (!useSettings.getState().resumeQueue) useStore.setState({ queue: [], index: -1, added: 0, original: undefined });
navigator.mediaDevices?.addEventListener("devicechange", () => !guestControls() && useSettings.getState().pauseOnDevice && !audio.paused && pause());
useSettings.subscribe(applySettings);

function pushNowPlaying(t = get().queue[get().index]) {
  if (!useNativeAudio || !t) return;
  syncNativeNowPlaying({
    title: t.title,
    artist: t.artists.map((a) => a.name).join(", "),
    album: t.album,
    artwork: art(t.thumb, 512),
    duration: Number.isFinite(audio.duration) ? audio.duration : (parseSecs(t.duration) ?? 0),
    elapsed: Math.max(0, audio.src ? audio.currentTime : (resume.time ?? 0)),
    rate: useSettings.getState().speed,
    playing: !audio.paused && !pausing,
  });
}

// Media keys, Control Center / taskbar controls.
function setMediaSession(t: Track) {
  if (useNativeAudio) pushNowPlaying(t);
  if (!("mediaSession" in navigator)) return;
  const src = art(t.thumb, 512);
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: t.artists.map((a) => a.name).join(", "),
    album: t.album,
    artwork: src ? [{ src, sizes: "512x512" }] : [],
  });
}
if (useNativeAudio) {
  for (const e of ["play", "pause", "seeked", "durationchange"]) on(e, () => pushNowPlaying());
  void listen<"play" | "pause" | "toggle" | "next" | "prev">("native-media-key", ({ payload }) => {
    if (payload === "play") {
      if (audio.paused || pausing) void toggle();
    } else if (payload === "pause") {
      if (!audio.paused && !pausing) pause();
    } else if (payload === "toggle") void toggle();
    else if (payload === "next") void next();
    else if (payload === "prev") void prev();
  });
  void listen<number>("native-media-seek", ({ payload }) => seekTo(payload));
  void listen("audio-device-lost", () => {
    if (!guestControls() && useSettings.getState().pauseOnDevice && !audio.paused) pause();
  });
  const restoreOutput = () => {
    const uid = useSettings.getState().outputUid;
    if (!uid) return;
    void invoke<{ id: number; uid: string }[]>("audio_outputs")
      .then((list) => {
        const found = list.find((o) => o.uid === uid);
        if (found) return invoke("set_audio_output", { id: found.id });
      })
      .catch(() => {});
  };
  if (useSettings.persist.hasHydrated()) restoreOutput();
  else useSettings.persist.onFinishHydration(restoreOutput);
}
if ("mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler("play", () => void toggle());
  ms.setActionHandler("pause", pause);
  ms.setActionHandler("nexttrack", next);
  ms.setActionHandler("previoustrack", prev);
  ms.setActionHandler("seekto", (d) => seekTo(d.seekTime ?? 0));
  // iOS puts ±10 s buttons in place of next/previous while these have WebKit's own handlers.
  for (const a of ["seekbackward", "seekforward"] as const) ms.setActionHandler(a, null);
  // The lock screen's time and length are Mixtape's (silence and a music video's extra left out, read), not the stream's own.
  let shown = NaN;
  const place = (always: boolean) => {
    const s = read();
    if (!(s.duration > 0) || !Number.isFinite(s.duration) || (!always && s.duration === shown)) return;
    shown = s.duration;
    ms.playbackState = s.paused ? "paused" : "playing";
    try { ms.setPositionState({ duration: s.duration, position: Math.min(s.time, s.duration), playbackRate: audio.playbackRate || 1 }); } catch {}
  };
  for (const e of ["play", "pause", "seeked", "durationchange", "ratechange"]) on(e, () => place(true));
  on("timeupdate", () => place(false)); // the length settles once the sound's edges are heard
}

// The restored queue's track shows (and colours the app) before anything plays. The queue loads from IndexedDB after startup, so wait for it.
const restore = () => { const t = get().queue[get().index]; if (t && !accentSrc) setMediaSession(t), setAccent(art(t.thumb, 64)); };
if (useStore.persist.hasHydrated()) restore();
else useStore.persist.onFinishHydration(restore);

// The mini player (mini.tsx), the menu bar player (bar.tsx) and the notch player (notch.tsx) are windows of their own with no audio:
// this window sends them what's playing and runs the buttons they press (remote).
// line is the lyric being sung ("" between lines) when the song has synced lyrics (lyrics.ts sets lyricLine).
export type MiniState = ReturnType<typeof read> & { track?: Track; loading: boolean; accent: string; line?: string; part?: string; near?: Near; calm: boolean; liked: boolean; index: number; next: Track[]; look?: "classic" | "nonchalant"; notch?: NotchPrefs } & Pick<State, "shuffle" | "repeat" | "sleep">;
// The lines around the one being sung (at; -1 before the first), from the line before it: the notch stacks them. words
// times each line's words, [start, end, text], where the lyrics sheet would light them word by word. times gives [start, end] per line.
export type Near = { at: number; lines: string[]; words: ([number, number, string][] | undefined)[]; times?: ([number, number] | undefined)[] };
let lyricLine: (max?: number) => string | undefined = () => undefined, lyricNear: () => Near | undefined = () => undefined;
let miniFit = Infinity; // letters the mini player has room for (its fit), so it gets the line in parts that fit
let miniOpen = false, barOpen = false, notchOpen = false;
export const setLyricLine = (fn: typeof lyricLine, near: typeof lyricNear) => void ((lyricLine = fn), (lyricNear = near));
export const setWindowActive = (win: "mini" | "bar" | "notch", active: boolean) => {
  if (win === "mini") miniOpen = active;
  else if (win === "bar") barOpen = active;
  else notchOpen = active;
  if (win === "notch") notchBars(active);
  if (active) shareEmit();
};
const shareEmit = (force = false) => {
  if (!force && !miniOpen && !barOpen && !notchOpen) return;
  const { queue, index, loading, shuffle, repeat, sleep } = get();
  const t = queue[index];
  const state: MiniState = { ...snapshot, track: t, loading, accent: document.documentElement.style.getPropertyValue("--accent-raw"), line: lyricLine(), part: lyricLine(miniFit), near: notchOpen ? lyricNear() : undefined, calm: calm(), liked: !!t && !!likedAs(t), index, next: queue.slice(index + 1, index + 6), shuffle, repeat, sleep, look: useSettings.getState().look, notch: useSettings.getState().notch };
  if (force || miniOpen) void emitTo("mini", "player", state);
  if (force || barOpen) void emitTo("bar", "player", state);
  if (force || notchOpen) void emitTo("notch", "player", state);
};
const share = () => (syncNotchBars(), shareEmit(false));
// The notch's bars follow the music like the menu bar's: the levels, 30 times a second while it's up and something plays.
// Paused (or with Reduce Motion) they settle back into the logo and stop being sent. The playhead goes with them (and
// on its own while it moves), for the notch to light the lyrics word by word.
let notchBeat: ReturnType<typeof setInterval> | undefined;
const followNotch = follower();
function notchBars(on: boolean) {
  clearInterval(notchBeat);
  notchBeat = undefined;
  if (!on) return;
  let resting = false, was = -1;
  const beat = () => {
    const { levels, still } = followNotch(!snapshot.paused && !calm()), t = playhead();
    if (!(still && resting) || t !== was) void emitTo("notch", "levels", { levels, t });
    resting = still, was = t;
    if (still && resting && snapshot.paused) {
      clearInterval(notchBeat);
      notchBeat = undefined;
    }
  };
  beat();
  if (!snapshot.paused || !resting) notchBeat = setInterval(beat, 1000 / 30);
}
const syncNotchBars = () => void (notchOpen && !notchBeat && !snapshot.paused && notchBars(true));
const main = () => void WebviewWindow.getByLabel("main").then((w) => w?.show().then(() => w.setFocus()));
// The menu bar player's search: your liked songs at once (more: YouTube Music's are on the way), then theirs.
async function find(q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const mine = useLibrary.getState().liked.filter((t) => words.every((w) => `${t.title} ${t.artists.map((a) => a.name).join(" ")}`.toLowerCase().includes(w))).slice(0, 3);
  void emitTo("bar", "found", { q, songs: mine, more: true });
  const songs = words.length ? await searchKind(q, "song").catch(() => []) : [];
  const ids = new Set(mine.map((t) => t.id));
  void emitTo("bar", "found", { q, songs: [...mine, ...songs.filter((t) => !ids.has(t.id))].slice(0, 7) });
}
const remote = {
  ready: () => shareEmit(true), toggle, next, prev, jump, shuffle: toggleShuffle, repeat: cycleRepeat, mini: () => void toggleMini(), find,
  miniVis: (on: boolean) => setWindowActive("mini", on),
  notchVis: (on: boolean) => setWindowActive("notch", on),
  like: () => void (get().queue[get().index] && toggleLike(get().queue[get().index])),
  seek: seekTo,
  fit: (n: number) => ((miniFit = n), share()),
  volume: setVolume, mute: setMuted,
  sleep: (m?: number | "track") => sleepIn(m),
  // Play Now starts a radio from the song, as Start Radio does; soon puts it next instead.
  play: ({ t, soon }: { t: Track; soon?: boolean }) => (soon ? enqueue([t], true) : startRadio(t)),
  // To a page of the app (the song's album or artist), or just the window.
  show: (view?: View) => (main(), view && open(view)),
  sheet: (sheet: "playing" | "lyrics") => (main(), set({ sheet })),
  quit: () => void WebviewWindow.getByLabel("main").then((w) => w?.destroy()), // lib.rs exits once main is gone
};
export type Remote = { [K in keyof typeof remote]: [K, ...Parameters<(typeof remote)[K]>] }[keyof typeof remote];
if ("__TAURI_INTERNALS__" in window) {
  listeners.add(share);
  useStore.subscribe(share);
  useLibrary.subscribe(share);
  useSettings.subscribe(share), onSysCalm(share); // Reduce Motion reaches the other windows too
  void listen<Remote>("remote", ({ payload: [c, arg] }) => {
    if (typeof c === "string" && Object.hasOwn(remote, c)) (remote[c] as (a?: unknown) => unknown)(arg);
  });
}
// The same sizes as mini.tsx (which only imports types from here, so it never builds a second player), or the size you dragged it to.
const miniSize = { more: [380, 140], minimal: [320, 64] } as const;
const miniLimits = { more: { min: [300, 120], max: [720, 260] }, minimal: { min: [240, 56], max: [640, 96] } } as const;

export async function toggleMini() {
  const mini = await WebviewWindow.getByLabel("mini");
  if (mini) return mini.close();
  // Borderless and transparent: mini.tsx draws the rounded card and its own close button, at the size it was left (Minimal or More).
  let miniLook: string | null = null;
  try { miniLook = localStorage.miniLook ?? null; } catch {}
  const look = miniLook === "minimal" ? "minimal" : "more", { min, max } = miniLimits[look];
  let [width, height]: readonly number[] = miniSize[look];
  let savedMini: string | null = null;
  try { savedMini = localStorage.getItem(`mini-${look}`); } catch {}
  [width, height] = safeJson(savedMini, [width, height]);
  new WebviewWindow("mini", { title: "Mixtape", width, height, minWidth: min[0], minHeight: min[1], maxWidth: max[0], maxHeight: max[1], resizable: true, alwaysOnTop: true, visibleOnAllWorkspaces: true, decorations: false, transparent: true, shadow: true, visible: false, focus: false }); // mini.tsx shows it once it's a panel
}

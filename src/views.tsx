import { Children, createContext, Fragment, lazy, Suspense, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from "react";
import { inApp, onBroadcast } from "./http";
import { createPortal, flushSync } from "react-dom";
import { create as createStore } from "zustand";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open as openFile } from "@tauri-apps/plugin-dialog";
import { emitTo, listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { Card } from "./alert";
import { bars, eqBars, Mark } from "./mark";
import { Bars, stillOf } from "./bars";
import qrcode from "qrcode-generator";
export { Mark };
import { type LucideIcon, Megaphone, Flag, MapPin, Music2, Moon, Clock, Sunrise, Compass, Flame, Sprout, Palette, CalendarDays, Bell, FileSearch, CirclePlay, Split,  CornerDownLeft, FolderOpen, ScanSearch, ListVideo, ArrowLeftRight, Globe, KeyRound, Mail, ShieldCheck, ArrowDown, ArrowUp, Ban, CircleCheck, CircleMinus, CirclePlus, Eye, FolderInput, FolderPlus, HeartOff, ImageOff, Import, ListEnd, ListMinus, ListPlus, ListStart, ListX, Lock, PinOff, RefreshCw, UserMinus, TriangleAlert, CircleAlert, ChevronRight, ListMusic, SlidersHorizontal, Sun, Info, Command, CodeXml, LifeBuoy, MessageSquare, MicVocal, UserRound, Power, ArrowDownToLine, Disc3, Link2, ArrowUpDown, Trash2, AudioLines, BadgeCheck, CircleArrowDown, Clock3, CaseSensitive, Check, ChevronDown, ChevronUp, Copy, Download, Link, Ellipsis, EyeOff, Folder as FolderIcon, GripVertical, HardDrive, Heart, History as HistoryIcon, ImageDown, ImagePlus, Languages, LayoutGrid, List, Maximize2, Minimize2, Music, Pencil, PencilLine, Pin, Play, Pause, Plus, Quote, Share, BookText, Radio, Search as SearchIcon, Shuffle, Sparkle, Upload, UserCheck, UserPlus, Users, X, Shield, FileText, AtSign, Cloud, LogOut, LogIn, UserCog, Settings as SettingsIcon, WandSparkles, ZoomIn, ZoomOut, Timer, Infinity as Endless, ListRestart, Headphones, Gauge, MousePointer2, AudioWaveform, SlidersVertical, PanelBottom, PanelTopClose, AppWindow, Wind, Image as FileSpreadsheet, RotateCw, RotateCcw, Bug, Ear, Wifi, BatteryFull, CloudDownload, Sparkles, User, UserX, ArrowUpRight, SkipBack, SkipForward } from "lucide-react";
import {
  EQ_BANDS, canLiquid, calm, sysCalm, onSysCalm, EQ_PRESETS, addToPlaylist, canAlign, audio, playhead, stopped, back, go, clearHistory, resetPlayer, fill as fillIn, clearQueue, deleteFolder, deletePlaylist, describePlaylist, duplicatePlaylist, enqueue, firstPlayable, jump, libraryKey, moveInQueue,
  copyPlaylist, followSaved, unshared, movePlaylistTrack, moveToFolder, newFolder, newPlaylist, notify, open, play, plays, plural, removeFromPlaylist, radioFrom, radioList, removeFromQueue, renameFolder, renamePlaylist, report, restoreLibrary, setCover, setPublic,
  likedAs, meantIt, shufflePlay, sleepIn, spectrum, follower, skipped, sortPlaylist, keepUp, unavailable, gone, useMissing, patch, TRACK_COLS, startRadio, subscribeAudio, toggle, toggleBlock, toggleFollow, toggleGenre, toggleHide, toggleLike, likeAll, togglePin, toggleSave, useAudio, useHistory, useLibrary, useOnline, usePrivate, useRecents, useSettings, useStore, type LyricsSource,
  useRecentSearches, addRecentSearch, showLibrary, idbGet, idbPut, idbBytes, idbDelete, deleteAllPlaylists, clearLibrary, resetSettings, warm as fetchAhead, toggleShuffle, toggleListShuffle,
  type Dialog, type Library as LibraryData, type LibraryFilter, type LibraryKind, type LibrarySort, type Play as PlayRow, type Playlist, type SortKey, type TrackSort, type View,
  hueOf,
  easeAccent,
  useRooms,
  begin, dropImports, undoRun, useImports, setTwin, locate,
  stationOf, NONSTOP, useNonstop, makeStation, startStation, playStation, unfind, setDial, moreLike, restation, removeStation, knownSong, usePlaying,
} from "./store";
import { asText, BORROWED, useGenius, type Note, estimateWords, forgetLyrics, fromFile, groups, isRtl, lineNow, lookAgain, peek, pickSource, useSource, lrcTime, lyricsNow, nudgeLyrics, removeMine, sampleSpring, saveMine, songKey, springProgress, titleOf, translateTarget, useExtras, useLine, useLyrics, useMine, useTiming, wordProgress, type Group, type Lyrics, type Word } from "./lyrics";
import { albumByName, albumBySong, art, asSongs, shownAs, useSwaps, artist, artistByName, charts, collection as ytCollection, discography, genre as genrePage, moodLists, moods, newReleases, parseSecs, topSongs, home, lastHome, radio, search, searchKind, searchSongs, suggestions, useNames, useYtMusic, useYtPrefs, myCollection, ytSignIn, ytWho, type YtWho, myPlaylists, nameVideo, aboutVideo, visible, type MyList, type Album, type Hit, type Artist, type SearchArtist, type Track, type Mood } from "./yt";
import { album as deezerAlbum, covers as coversFor, findAgain, genreOf, isDeezer, genreArtists, original, releaseDates, topSongs as dzTop, tryAnother, useOriginals, withGuests, known, youtubeId } from "./deezer";
import { addFolder, canHaveFiles, fileTrack, guessTags, identify, localTracks, lookUp, addedFiles, removeFiles, removeFolder, rescan, rescanAll, useLocal, useLocalTracks, type SongEdit } from "./local";
import { canDownload, download, downloadedSize, listTracks, progress, removeAllDownloads, removeDownload, forgetArt, useOffline } from "./offline";
import { canSignIn, table, changeEmail, changePassword, claimHandle, cleanHandle, deleteAccount, enterCode, me, exportAll, sendCode, signInWithPassword, fromLink, jamFromLink, legal, playlistLink, profileLink, publicProfile, setProfile, sharedLink, sharedPlaylist, signOut, syncNow, unsynced, useAccount, useOwner, type Profile, type Snap } from "./account";
import { avatarSrc } from "./avatar";
import { blockUser, followUser, reportUser, unblockUser, unfollowUser, useFriends } from "./friends";
import { rude, RUDE } from "./rude";
import { jamAdd, jamJump, jamMove, jamRemove, slimTrack, useJam, type JamTrack } from "./jam";
import { FindPeopleDialog, FollowsDialog, JamDialog } from "./social";
import { say, SignIn, useFree } from "./signin";
import { keepWeek, shuffled, useWeekly, weeklyReady, weekOf } from "./weekly";
import { genresOf, learn, useGenres } from "./genres";
import { Wall } from "./wall";
import { bind, capsOf, comboFrom, comboOf, KEYS, resetKeys, ZOOMS, zoomStep, setRecording, showCombo } from "./keys";
import { version } from "../package.json";
import { clearDiscordRpc, lastfmAuthFinish, lastfmAuthStart, lastfmSignOut } from "./scrobble";
import { importLink, importRows, importYouTube, importYouTubeMusic, importPlaylistFile, isLink, pickPlaylists, readLink, sameSong, songOf } from "./import";
import { canWrite, connect, contents, disconnect, FOLLOW, HISTORY, holds, importSpotify, missingLikes, pickSpotifyData, plan, sendLikes, sendPlaylist, syncLinked, syncPlays, uri, useSpotify, whoAmI, WRITE, type Match } from "./spotify";
import { isSoundCloud, scFresh } from "./soundcloud";

// An album from Deezer (artist pages) or YouTube Music (search, Home).
// Your own YouTube Music lists (kept separate, read live) open through your sign-in: they're private. One is known as yours
// once Library has listed it, or by a copy kept from before (ownLists starts empty after a restart); a playlist the public
// page shows empty is tried as yours too, since that's how a private one answers.
const collection = async (id: string) => {
  if (isDeezer(id)) return deezerAlbum(id);
  const mine = (id: string) => (ownLists.add(id), liveList(id));
  if (!useYtMusic.getState().auth || !id.startsWith("VL")) return ytCollection(id);
  if (ownLists.has(id) || liveCache.has(id) || (await idbGet(`ytlist:${id}`).catch(() => undefined))) return mine(id);
  const c = await ytCollection(id).catch(() => undefined);
  return c?.tracks.length ? c : mine(id);
};
const ownLists = new Set(["VLLM"]);
// Read live, covered by its own picture (Liked Music has its own cover: YtLikedCover).
// Your own lists take dozens of TV pages to read, so an open shows the last answer at once (kept on disk, so after a
// restart too) and quietly fetches a fresh one, which replaces it on screen when it's in (the "ytlist" event). The list shows as soon as
// YouTube gives it; videos are swapped for their songs after (each row updates as its song arrives), and the swapped list is kept.
// Each video keeps the song it got the first time (was: the ids YouTube gave), so it isn't searched again.
type Live = Awaited<ReturnType<typeof myCollection>> & { was?: string[] };
const liveCache = new Map<string, Live>();
const liveFetch = async (id: string, kept?: Live) => {
  const c = await myCollection(id), picked = new Map(kept?.was?.map((v, i) => [v, kept.tracks[i]]));
  // The cover is Library's (TV pages give none), or the one kept; with neither (Library hasn't listed them since a restart), Library is asked.
  const cover = () => lastLists.find((l) => l.id === id)?.thumb ?? kept?.thumb;
  let now: Live["tracks"] = [];
  const keep = (tracks: Live["tracks"]) => {
    const out: Live = { ...c, tracks: (now = tracks), was: c.tracks.map((t) => t.id), thumb: c.thumb ?? cover() };
    liveCache.set(id, out), void idbPut(`ytlist:${id}`, out), dispatchEvent(new CustomEvent("ytlist", { detail: id })); return out;
  };
  if (!c.tracks.length && kept?.tracks.length) return kept; // an empty answer never wipes a list you had
  const out = keep(c.tracks.map((t) => picked.get(t.id) ?? t));
  if (!out.thumb) void myPlaylists().then((ls) => { ls.forEach((l) => ownLists.add(l.id)), (lastLists = ls); if (cover()) keep(now); }, () => {});
  void asSongs(out.tracks).then(keep, () => {});
  return out;
};
const liveList = async (id: string) => {
  const kept = liveCache.get(id) ?? (await idbGet<Live>(`ytlist:${id}`).catch(() => undefined));
  if (!kept?.was || !kept.tracks.length) return liveFetch(id); // kept before the swap was, or kept empty: once more, with songs
  liveFetch(id, kept).catch(() => {});
  return kept;
};
let lastLists: MyList[] = [];
// Your YouTube Music playlists, asked again each time Library shows them; the last answer shows meanwhile.
function useMyLists(on: boolean) {
  const [lists, setLists] = useState(lastLists);
  useEffect(() => void (on && myPlaylists().then((ls) => (ls.forEach((l) => ownLists.add(l.id)), setLists((lastLists = ls))), report)), [on]);
  return on ? lists : [];
}
// Liked Music and your YouTube Music playlists as Library items, for the Library's YouTube Music tab and the sidebar.
export function useYtLists(on: boolean, q = "") {
  const mine = useMyLists(on);
  return useMemo(() => (on ? [{ id: "VLLM", title: "Liked Music" } as MyList, ...mine] : []).map((l, i): Item => ({ key: `yt:${l.id}`, kind: "album", id: l.id, title: l.title, sub: "Playlist · YouTube Music", at: -i, creator: "", thumb: l.thumb })).filter((i) => !q || fold(i.title).includes(fold(q))), [on, mine, q]);
}

// Runs fn whenever deps change; responses for superseded deps are dropped. Keeps old data while reloading.
function useAsync<T>(fn: () => Promise<T> | undefined, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: false });
  useEffect(() => {
    let stale = false;
    const p = fn();
    if (!p) return setState({ loading: false });
    setState((s) => ({ ...s, loading: true }));
    p.then(
      (data) => !stale && setState({ data, loading: false }),
      (e) => !stale && setState({ error: String(e), loading: false }),
    );
    return () => void (stale = true);
  }, deps);
  return state;
}

const fold = (s = "") => s.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
const matches = (t: Track, q: string) => fold([t.title, t.album, ...(t.artists ?? []).map((a) => a.name)].join(" ")).includes(fold(q));

// A tile per genre, opening its page. Each has a full page: songs, playlists, albums and artists (Chill had only playlists, so it went).
const genres = [
  ["Pop", "#dc148c"],
  ["Hip-Hop", "#ba5d07"],
  ["Rock", "#e91429"],
  ["Indie", "#608108"],
  ["Electronic", "#0d73ec"],
  ["R&B", "#8c1932"],
  ["Jazz", "#8d67ab"],
  ["Classical", "#7d4b32"],
  ["K-Pop", "#148a08"],
  ["Country", "#477d95"],
  ["Metal", "#503750"],
  ["Latin", "#1e3264"],
] as const;

// Charts' and New Releases' tile pictures, as on Spotify: the cover of the top trending song and the newest
// release (a genre's tile has its made cover). Kept for a week, so Search and Browse open without asking again.
const tileArt = async () => {
  const names = ["Charts", "New Releases"];
  const kept = await idbGet<{ at: number; art: Record<string, string> }>("browse-art").catch(() => undefined);
  // A genre new since the week's pictures were kept (Country) gets one without waiting out the week.
  if (kept && Date.now() - kept.at < 7 * 864e5 && names.every((n) => n in kept.art)) return kept.art;
  const cover = (n: string) => (n === "Charts" ? charts().then((s) => s[0]?.tracks[0]?.thumb) : newReleases().then((a) => a[0]?.thumb));
  const art = Object.fromEntries((await Promise.all(names.map(async (n) => [n, await cover(n).catch(() => undefined)] as const))).filter(([, t]) => t));
  if (Object.keys(art).length) void idbPut("browse-art", { at: Date.now(), art });
  return art as Record<string, string>;
};

const TABS = { all: "All", songs: "Songs", albums: "Albums", artists: "Artists", playlists: "Playlists" };
const KINDS = { songs: "song", albums: "album", artists: "artist", playlists: "playlist" } as const;
const rememberTrack = (t: Track) => addRecentSearch({ id: t.id, kind: "track", title: t.title, subtitle: t.artists.map((a) => a.name).join(", "), thumb: t.thumb, track: t });
// A top result or suggestion: a song plays (then its radio), an artist or album opens.
const openHit = (h: Hit) =>
  h.track ? (rememberTrack(h.track), startRadio(h.track))
  : h.id.startsWith("UC") ? (addRecentSearch({ id: h.id, kind: "artist", title: h.title, thumb: h.thumb }), open({ name: "artist", id: h.id, by: h.title }))
  : (addRecentSearch({ id: h.id, kind: "album", title: h.title, subtitle: h.sub.split(" • ").slice(1).join(", ") || undefined, thumb: h.thumb }), open({ name: "collection", id: h.id }));

// The pill picked last and each search's results, so coming back to Search, or to a pill, draws at once.
// ponytail: in memory for this launch only, the last 50.
let lastTab: keyof typeof TABS = "all";
// A song played from the suggestions is what you were searching for, so it's that search's top result.
const picked = new Map<string, Hit>();
const kept = new Map<string, unknown>();
const keep = <T,>(key: string, v: T) => (kept.set(key, v), kept.size > 50 && kept.delete(kept.keys().next().value!), v);
type Found = Awaited<ReturnType<typeof search>>;
// A pasted song link (YouTube, Spotify, Apple Music, Deezer, SoundCloud) finds that very song rather than words matching the link; a playlist's or album's link opens it, or imports it when it's a list of songs (Spotify, Apple Music).
async function searchOrLink(q: string): Promise<Found> {
  const r = isLink(q) ? await readLink(q).catch((e: Error) => e) : undefined;
  if (r instanceof Error || (r && "name" in r)) return void importLink(q, r), { top: undefined, songs: [], albums: [], artists: [], playlists: [] };
  if (r && "view" in r) open(r.view);
  if (r && "song" in r) return { top: { id: r.song.id, title: r.song.title, sub: ["Song", r.song.artists.map((a) => a.name).join(", ")].join(" • "), thumb: r.song.thumb, track: r.song }, songs: [r.song], albums: [], artists: [], playlists: [] };
  return r && "view" in r ? { top: undefined, songs: [], albums: [], artists: [], playlists: [] } : search(q);
}
type Items = (Track & Album & SearchArtist)[];

export function Search() {
  const query = useStore((s) => s.query);
  const [term, setTerm] = useState(() => query.trim());
  const [tab, pickTab] = useState(lastTab);
  const setTab = (t: keyof typeof TABS) => (pickTab((lastTab = t)));
  const [pick, setPick] = useState(-1);
  const [typing, setTyping] = useState(false);
  const recents = useRecentSearches((s) => s.items);
  useEffect(() => {
    const t = setTimeout(() => setTerm(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);
  const online = useOnline(); // a search that failed offline runs again on reconnect
  const ok = term && !fromLink(term) && !jamFromLink(term);
  const key = `${tab}:${term}`;
  // Tagged with its pill: the last pill's results stay up while the next one's load, and aren't its kind.
  const { data, error, loading } = useAsync(() => (ok && !kept.has(key) ? (tab === "all" ? searchOrLink(term) : tab === "songs" ? searchSongs(term) : searchKind(term, KINDS[tab])).then((v) => ({ tab, v: keep(key, v) })) : undefined), [key, online]);
  const shown = kept.get(key) ?? (data?.tab === tab ? data.v : undefined);
  const all = tab === "all" ? (shown as Found | undefined) : undefined;
  const list = tab !== "all" ? (shown as Items | undefined) : undefined;
  const sugs = useAsync(() => (typing && query.trim() && !isLink(query) ? suggestions(query) : undefined), [typing && query]).data;
  const options: (Hit | string)[] = typing && sugs ? [...sugs.hits.slice(0, 3), ...sugs.text.slice(0, 6)] : [];
  // A Mixtape link pasted in opens what it's for.
  useEffect(() => {
    const jam = jamFromLink(query);
    if (jam) { useStore.setState({ query: "", dialog: { kind: "jam", code: jam } }); return; }
    const view = fromLink(query);
    if (view) useStore.setState({ query: "" }), open(view);
  }, [query]);
  const go = (q: string) => (useStore.setState({ query: q }), setTerm(q), setTyping(false), addRecentSearch({ id: q.toLowerCase(), kind: "query", title: q }));
  const choose = (o: Hit | string) => (typeof o === "string" ? go(o) : (setTyping(false), o.track && query.trim() && picked.set(query.trim(), o), openHit(o)));
  // A song picked from results plays alone, then its radio (Mixtape §9), not the rest of the results.
  const playFrom = (list: Track[]) => (i: number) => (rememberTrack(list[i]), startRadio(list[i]));
  const more = (t: keyof typeof TABS) => () => (document.querySelector("main > div")?.scrollTo({ top: 0 }), setTab(t));
  const top = picked.get(term) ?? all?.top;
  // The top 3 songs start fetching, one after another so the queue's own fetches still get through: almost every pick.
  const first = (all ? [top?.track, ...all.songs] : tab === "songs" ? (list as Track[] | undefined) ?? [] : []).filter((t): t is Track => !!t).slice(0, 3);
  useEffect(() => {
    let gone = false;
    void (async () => { for (const t of first) if (!gone) await browsing(t); })();
    return () => void (gone = true);
  }, [first.map((t) => t.id).join()]);
  // An artist on top fills the rows from their page, as on Spotify: their albums, and their "Fans might also like"
  // rather than strangers who share the name (and it warms the page for the click).
  const byArtist = !!top && !top.track && top.id.startsWith("UC");
  const page = useAsync(() => (byArtist ? loadArtist(top!.id, top!.title).page : undefined), [byArtist && top!.id]).data;
  const artists = !all ? [] : !byArtist ? all.artists : page?.fans.length ? page.fans : page ? all.artists.filter((a) => a.id !== top!.id) : [];
  const albums = !all ? [] : [...all.albums, ...(byArtist && page ? page.albums.filter((a) => !all.albums.some((b) => b.id === a.id)) : [])];
  // The first songs found get their titles as released (deezer.ts original).
  useEffect(() => void original((all?.songs ?? (tab === "songs" ? list : undefined) ?? []).slice(0, 10)), [all, list, tab]);
  const typed = query.toLowerCase();
  // A typed search that led to a card you opened (typed "drake", opened Drake) shows only as the card.
  const things = recents.filter((r) => r.kind !== "query"), queries = recents.filter((r) => r.kind === "query" && !things.some((x) => x.title.toLowerCase() === r.id));
  const forget = (id: string) => useRecentSearches.setState((s) => ({ items: s.items.filter((x) => x.id !== id) }));
  // A searched link is remembered as the song it found, not as the link.
  useEffect(() => void (isLink(term) && top?.track && recents.some((r) => r.id === term.toLowerCase()) && (forget(term.toLowerCase()), rememberTrack(top.track))), [top]);
  // The albums of the songs you played last, one card each.
  const played = useHistory((s) => s.recent);
  const playedAlbums = useMemo(() => [...new Map(played.filter((t) => t.albumId).map((t) => [t.albumId!, { id: t.albumId!, title: t.album ?? t.title, by: t.artists.map((a) => a.name).join(", "), thumb: t.thumb }])).values()], [played]);
  // Recently Played and Browse open in place to show the rest.
  const [opened, setOpened] = useState<string[]>([]);
  const flip = (k: string) => () => setOpened((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: the sketch's Search (index.css .ns-page, .ns-q)

  return (
    <div className={`animate-enter px-8 pt-14 pb-8 ${ns ? "ns-page" : ""}`}>
      <div className="relative" onBlur={() => setTyping(false)}>
        {/* The placeholder doubles as the page title. */}
        <input
          autoFocus
          value={query}
          onChange={(e) => (useStore.setState({ query: e.target.value }), setTyping(true), setPick(-1))}
          onKeyDown={(e) => {
            const n = options.length;
            if (n && (e.key === "ArrowDown" || e.key === "ArrowUp")) e.preventDefault(), setPick((i) => (i + (e.key === "ArrowDown" ? 1 : n - 1 + (i < 0 ? 1 : 0))) % n);
            else if (n && e.key === "Escape") e.stopPropagation(), setTyping(false);
            else if (e.key === "Enter" && query.trim()) options[pick] !== undefined ? choose(options[pick]) : go(query.trim());
          }}
          placeholder="Search"
          aria-label="Search"
          name="q"
          autoComplete="off"
          spellCheck={false}
          className={ns ? "ns-q w-full bg-transparent outline-none" : "w-full bg-transparent text-display text-[clamp(56px,8cqw,80px)]! caret-brand outline-none placeholder:text-muted"}
        />
        {ns && <p className="ns-kick mt-3.5">Songs · Artists · Albums · Playlists</p>}
        {options.length > 0 && (
          <div role="listbox" className="absolute top-full left-0 z-50 mt-2 w-full max-w-xl overflow-hidden rounded-2xl bg-paper py-1.5 shadow-2xl ring-1 ring-ink/10">
            {options.map((o, i) => (
              <Fragment key={typeof o === "string" ? o : o.id}>
                {typeof o === "string" && typeof options[i - 1] === "object" && <div className="mx-4 my-1.5 h-px bg-ink/10" />}
                <button role="option" aria-selected={i === pick} onMouseDown={(e) => (e.preventDefault(), choose(o))} onMouseEnter={() => setPick(i)} className={`flex w-full items-center gap-3.5 px-4 text-left ${typeof o === "string" ? "py-2.5" : "py-2"} ${i === pick ? "bg-ink/[0.07]" : ""}`}>
                  {typeof o === "string" ? (
                    <>
                      <SearchIcon size={15} className="shrink-0 text-muted" />
                      {/* What you typed stays plain; the rest of the suggestion is bold, as on Spotify. */}
                      <span className="truncate">{o.toLowerCase().startsWith(typed) ? <>{o.slice(0, typed.length)}<b className="font-bold">{o.slice(typed.length)}</b></> : <b className="font-bold">{o}</b>}</span>
                    </>
                  ) : (
                    <>
                      <img src={art(o.thumb, 96)} alt="" className={`size-10 shrink-0 bg-ink/[0.06] object-cover ${o.id.startsWith("UC") ? "rounded-full" : "rounded-md"}`} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{o.title}</span>
                        <span className="block truncate text-sm text-muted">{o.sub}</span>
                      </span>
                    </>
                  )}
                </button>
              </Fragment>
            ))}
          </div>
        )}
      </div>

      {query ? (
        <div role="tablist" className={`mt-6 ${TABS_TRACK}`}>
          {Object.entries(TABS).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id as keyof typeof TABS)} className={tabButton(tab === id)}>
              {label}
            </button>
          ))}
        </div>
      ) : (
        <>
          {recents.length > 0 && (
            <Section title="Recent Searches" action={<button onClick={() => useRecentSearches.setState({ items: [] })} className={soft}>Clear</button>}>
              {/* What you typed is a pill; what you opened from the results is a card. */}
              {queries.length > 0 && (
                <div className={`flex flex-wrap gap-2 ${things.length ? "mb-6" : ""}`}>
                  {queries.map((r) => (
                    <span key={r.id} className="flex h-9 items-center rounded-full bg-ink/[0.09] transition-colors hover:bg-ink/[0.14]">
                      <button onClick={() => go(r.title)} className="press h-full max-w-64 truncate pr-1 pl-3.5 text-[13px] font-semibold">{r.title}</button>
                      <button onClick={() => forget(r.id)} aria-label={`Remove ${r.title}`} className="press mr-1.5 grid size-6 place-items-center rounded-full text-muted hover:bg-ink/10 hover:text-ink"><X size={13} /></button>
                    </span>
                  ))}
                </div>
              )}
              {things.length > 0 && (
                <div className="flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none]">
                  {things.map((r) => (
                    <div key={r.id} className="group relative w-36 shrink-0">
                      <button
                        onClick={() => (r.kind === "artist" ? open({ name: "artist", id: r.id, by: r.title }) : r.kind === "album" ? open({ name: "collection", id: r.id }) : r.track && startRadio(r.track))}
                        className="press block w-full text-left"
                      >
                        <div className={`grid aspect-square place-items-center overflow-hidden bg-disc text-muted ${r.kind === "artist" ? "rounded-full" : "rounded-lg"}`}>
                          {r.thumb && <img src={art(r.thumb, 300)} alt="" className="size-full object-cover" />}
                        </div>
                        <div className="mt-2 truncate text-[15px] font-semibold">{r.title}</div>
                        <div className="truncate text-[13px] text-muted">{r.subtitle ?? { query: "Search", artist: "Artist", album: "Album", track: "Song" }[r.kind]}</div>
                      </button>
                      <button
                        onClick={() => forget(r.id)}
                        aria-label={`Remove ${r.title}`}
                        className="press absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          )}
          {playedAlbums.length > 0 && (
            <section className="mt-12 grid gap-3">
              <ShelfTitle title="Recently Played" open={opened.includes("played")} run={playedAlbums.length > 6 ? flip("played") : undefined} />
              <Albums items={opened.includes("played") ? playedAlbums : playedAlbums.slice(0, 8)} grid className={opened.includes("played") ? ALL : SIX} />
            </section>
          )}
          <section className="mt-12 grid gap-3">
            <ShelfTitle title={ns ? "Browse All" : "Browse"} open={opened.includes("browse")} run={flip("browse")} />
            <div className={`grid covers c4 gap-4 ${opened.includes("browse") ? "" : "one"}`}>
              {genres.slice(0, opened.includes("browse") ? undefined : 10).map(([g], i) => (
                <Tile key={g} name={g} colour={GENRE_FUN[i]} under="" genre={g} run={() => open({ name: "genre", id: g })} />
              ))}
            </div>
          </section>
        </>
      )}
      {error && <div title={error}><Empty className="mt-6" title="Search didn’t go through" text="Check your connection and try again." /></div>}

      {term && (all || list) && (
        <div aria-busy={loading} className={`transition-opacity duration-200 ${loading ? "opacity-40" : ""}`}>
          {all ? (
            <>
              {/* Spotify's layout: the top result beside the first songs, then a row of each kind. */}
              <div className={`grid gap-x-6 ${top ? "@3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}>
                {top && <Section title="Top Result"><TopResult hit={top} /></Section>}
                {all.songs.length > 0 && (
                  <Section title="Songs" run={more("songs")}>
                    <TrackList tracks={all.songs.slice(0, 4)} header={false} noAlbum={!!top} onPlay={playFrom(all.songs)} />
                  </Section>
                )}
              </div>
              {artists.length > 0 && <Section title="Artists" run={more("artists")}><ArtistCards items={artists} remember /></Section>}
              {albums.length > 0 && <Section title="Albums" run={more("albums")}><Albums items={albums} remember /></Section>}
              {all.playlists.length > 0 && <Section title="Playlists" run={more("playlists")}><Albums items={all.playlists} remember /></Section>}
            </>
          ) : !list?.length ? (
            <Empty className="mt-8" title={`No ${TABS[tab].toLowerCase()} found`} text={`Nothing matches “${term}”. Check the spelling, or try fewer words.`} />
          ) : (
            <div className="mt-6">
              {tab === "songs" ? <TrackList tracks={list} onPlay={playFrom(list)} /> : tab === "artists" ? <ArtistCards items={list} grid remember /> : <Albums items={list} grid remember />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// The big card for the best match: round art for an artist, square for the rest, and a play button for what plays.
function TopResult({ hit }: { hit: Hit }) {
  const artist = hit.id.startsWith("UC"), [kind, ...rest] = hit.sub.split(" • ");
  const playable = hit.track || !artist, ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`group relative ${ns ? "ns-top" : ""} rounded-2xl bg-ink/[0.05] p-5 transition-colors duration-200 hover:bg-ink/[0.09]`}>
      <button onClick={() => openHit(hit)} {...(hit.track ? warmSong(hit.track) : artist ? warm({ id: hit.id, name: hit.title }) : {})} className="press block w-full text-left">
        <img src={art(hit.thumb, 400)} alt="" className={`size-24 bg-disc object-cover shadow-lg shadow-black/20 ${artist ? "rounded-full" : "rounded-lg"}`} />
        <div className="mt-5 line-clamp-2 text-[32px] leading-tight font-extrabold tracking-[-0.03em] text-balance">{hit.title}</div>
        <div className="mt-1.5 flex min-w-0 items-center gap-2 text-sm text-muted">
          <span className="shrink-0 rounded-full bg-ink/[0.09] px-2.5 py-0.5 text-[13px] font-semibold text-ink">{kind}</span>
          <span className="truncate">{rest.join(" • ")}</span>
        </div>
      </button>
      {playable && (
        <button
          onClick={() => (hit.track ? openHit(hit) : playCollection(hit.id))}
          aria-label={`Play ${hit.title}`}
          className="absolute right-5 bottom-5 grid size-12 translate-y-1 place-items-center rounded-full bg-brand text-white opacity-0 shadow-[0_8px_16px_-6px_rgb(0_0_0/0.45)] transition-[opacity,translate,scale] duration-200 ease-(--ease-out) group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 active:scale-95"
        >
          <Play size={20} className="ml-0.5 fill-current" />
        </button>
      )}
    </div>
  );
}

const playCollection = (id: string) => collection(id).then((c) => play(c.tracks, 0), report);
const count = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

// Right-click menus are Mixtape's own on every platform, drawn like the player bar's panels (MenuList), so
// they look the same on a Mac, on Windows and on the web.
export const popup = (items: Entry[]) => showMenu({ items, at: pointer });
// Pickers (a sort order, a country) are Mixtape's own menu, opened under the button, so they look like the app.
// end: lined up with the button's right edge instead (a button at the top right), at least as wide as a menu.
export const pick = (items: Entry[], from: HTMLElement, end = false) => { const r = from.getBoundingClientRect(); showMenu({ items, at: end ? [r.left, r.bottom + 6, r.top - 6, 0, r.right] : [r.left, r.bottom + 6, r.top - 6, r.width], from }); };
type Shown = { items: Entry[]; at: number[]; from?: HTMLElement };
// Sent as a window event, not through a module variable, so a hot reload of this file in dev can't leave menus opening nowhere.
let pointer = [0, 0];
const showMenu = (m: Shown) => dispatchEvent(new CustomEvent("menu", { detail: m }));
addEventListener("pointerdown", (e) => (pointer = [e.clientX, e.clientY]), true);
export function WebMenu() {
  const [menu, setMenu] = useState<Shown>();
  useEffect(() => {
    const show = (e: Event) => setMenu((e as CustomEvent<Shown>).detail);
    addEventListener("menu", show);
    return () => removeEventListener("menu", show);
  }, []);
  const close = () => (setMenu(undefined), menu?.from?.focus({ preventScroll: true }));
  useEffect(() => {
    if (!menu) return;
    // Escape closes it; the arrows move between rows, and Return picks one (they're buttons).
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") return e.stopPropagation(), close();
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault(), e.stopPropagation();
      const rows = [...document.querySelectorAll<HTMLElement>("[data-menu] > div > [role=menuitem]:enabled")], i = rows.indexOf(document.activeElement as HTMLElement), down = e.key === "ArrowDown";
      rows.at(i < 0 ? (down ? 0 : -1) : (i + (down ? 1 : -1)) % rows.length)?.focus();
    };
    addEventListener("keydown", keys, true);
    return () => removeEventListener("keydown", keys, true);
  }, [menu]);
  if (!menu) return null;
  return (
    // Scrolling outside leaves it open and scrolls whatever's under the pointer, every tick of the gesture.
    <div className="fixed inset-0 z-[100]" onPointerDown={(e) => e.target === e.currentTarget && close()} onContextMenu={(e) => e.target === e.currentTarget && close()} onWheel={(e) => {
      if (e.target !== e.currentTarget) return;
      for (let el = document.elementsFromPoint(e.clientX, e.clientY)[1] as HTMLElement | null; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el.scrollBy({ top: e.deltaY, left: e.deltaX });
    }}>
      <MenuList items={menu.items} close={close} at={menu.at} />
    </div>
  );
}
// Kept inside the window: it opens up or left of the pointer, and a submenu to the left, when there's no room.
function MenuList({ items: all, close, at }: { items: Entry[]; close: () => void; at?: number[] }) {
  // A divider only between rows: menus built from parts (itemMenu) can leave one at an end, or two together.
  const items = all.filter((e, i) => e.item !== "Separator" || (i > 0 && i < all.length - 1 && all[i + 1].item !== "Separator" && all.slice(0, i).some((x) => x.item !== "Separator")));
  const [open, setOpen] = useState<number>(), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!at) return void (el.getBoundingClientRect().right > innerWidth - 4 && (el.style.left = "auto", el.style.right = "100%", el.style.margin = "0 4px 0 0"));
    const up = at[1] + el.offsetHeight > innerHeight - 4; // no room below: above the pointer, or the button
    el.style.left = `${Math.max(4, Math.min(at[4] ? at[4] - el.offsetWidth : at[0], innerWidth - el.offsetWidth - 4))}px`;
    el.style.top = `${Math.max(4, up ? (at[2] ?? at[1]) - el.offsetHeight : at[1])}px`;
    el.style.transformOrigin = `${up ? "bottom" : "top"} ${at[4] ? "right" : "left"}`;
    const on = el.querySelector<HTMLElement>("[aria-checked=true]"); // a long list opens on your choice
    on?.scrollIntoView({ block: "nearest" }), on?.focus({ preventScroll: true });
  }, [at]);
  const long = at && !items.some((e) => e.items), fit = at?.[3]; // a submenu would be cut off by scrolling; a picker's menu is as wide as its button
  return (
    <div ref={box} role="menu" data-menu={at ? "" : undefined} style={fit ? { minWidth: fit } : undefined} className={`${at ? "fixed animate-menu" : "absolute -top-1.5 left-full ml-1.5"} ${long ? "max-h-[min(26rem,calc(100vh-8px))] overflow-y-auto" : ""} ${fit ? "" : "min-w-40"} rounded-[11px] bg-paper p-1.5 text-sm text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10`}>
      {items.map((e, i) => {
        if (e.item === "Separator") return <div key={i} className="mx-2.5 my-1.5 h-px bg-ink/10" />;
        // A header can be a row too (who you are, opening your profile).
        if (e.item === "Header") return e.action ? <div key={i}><button role="menuitem" onClick={() => (close(), (e.action as () => void)())} className="w-full rounded-[5px] px-2.5 py-2 text-left outline-none hover:bg-ink/[0.07] focus-visible:bg-ink/[0.07]">{e.node as ReactNode}</button></div> : <div key={i} className="px-2.5 pt-2 pb-1.5">{e.node as ReactNode}</div>;
        if (e.item === "Name") return <NameRow key={i} make={e.make as (n: string) => void} close={close} />;
        const Icon = e.checked ? ((e.mark as LucideIcon | undefined) ?? Check) : e.icon, off = e.enabled === false, bad = e.icon === Trash2; // a delete reads red
        return (
          <div key={i} className="relative" onMouseEnter={() => setOpen(i)}>
            <button role="menuitem" aria-checked={e.checked as boolean | undefined} disabled={off} onClick={() => (e.items ? setOpen(i) : (close(), (e.action as (() => void) | undefined)?.()))} className={`flex h-9 w-full items-center gap-3 rounded-[5px] px-2.5 text-left outline-none focus-visible:bg-ink/[0.07] enabled:hover:bg-ink/[0.07] disabled:opacity-40 ${bad ? "text-tomato-ink" : ""}`}>
              {Icon ? <Icon size={16} className={`shrink-0 ${bad ? "" : "text-muted"}`} /> : <span className="w-4 shrink-0" />}
              <span className="flex-1 truncate">{e.text as string}</span>
              {e.items && <ChevronRight size={14} className="text-muted" />}
            </button>
            {e.items && open === i && <MenuList items={e.items} close={close} />}
          </div>
        );
      })}
    </div>
  );
}
type Entry = { icon?: LucideIcon; items?: Entry[]; [k: string]: unknown };
// Add to Playlist's New Playlist: the row turns into a name box (like Saved In's), and Return or Create makes it.
function NameRow({ make, close }: { make: (n: string) => void; close: () => void }) {
  const [name, setName] = useState<string>();
  if (name === undefined) return <div><button role="menuitem" onClick={() => setName("")} className="flex h-9 w-full items-center gap-3 rounded-[5px] px-2.5 text-left outline-none focus-visible:bg-ink/[0.07] hover:bg-ink/[0.07]"><Plus size={16} className="shrink-0 text-muted" /><span className="flex-1 truncate">New Playlist</span></button></div>;
  return (
    <form onSubmit={(e) => (e.preventDefault(), name.trim() && (close(), make(name.trim())))} onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()} className="flex h-9 items-center gap-3 rounded-[5px] pr-1.5 pl-2.5">
      <Plus size={16} className="shrink-0 text-muted" />
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name" aria-label="New playlist name" autoComplete="off" spellCheck={false} className="w-24 min-w-0 flex-1 bg-transparent caret-accent outline-none placeholder:text-muted" />
      <button disabled={!name.trim()} className="press text-xs font-semibold text-accent transition-colors disabled:text-muted/50">Create</button>
    </form>
  );
}

// Anything that deletes asks first (Warning): what goes, and a red button that Return presses.
// art: the cover of what's going, shown beside the question. Asked like Spotify: "Delete X from Library?", then "This will…".
export const warn = (title: string, yes: string, then: () => void, text = "", art?: ReactNode[], or?: { label: string; then: () => void }) => useStore.setState({ dialog: { kind: "warn", title, text, yes, then, art, or } });
const goneArt = (ts: Track[]) => ts.slice(0, 1).map((t) => <img key={t.id} src={art(t.thumb, 200)} alt="" className="size-full object-cover" />);
const named = (ts: Track[]) => (ts.length === 1 ? `“${ts[0].title}”` : count(ts.length));
const it = (ts: Track[]) => (ts.length === 1 ? "it" : "them");
// The removals songs' menus and ⌘⌫ share.
const unlike = (ts: Track[]) => warn(`Remove ${named(ts)} from Liked Songs?`, "Remove", () => likeAll(ts, false), `This will remove ${it(ts)} from Liked Songs.`, goneArt(ts));
const unlist = (id: string, at: number[], ts: Track[]) => warn(`Remove ${named(ts)} from Playlist?`, "Remove", () => removeFromPlaylist(id, at), `This will remove ${it(ts)} from “${useLibrary.getState().playlists.find((p) => p.id === id)?.name}”.`, goneArt(ts));
const unsave = (key: string) => warn(`Remove “${useOffline.getState().lists[key]?.title}” from Downloads?`, "Remove", () => removeDownload(key), "This will delete its downloaded songs from this computer.");
const unfile = (ts: Track[]) => warn(`Remove ${named(ts)} from Mixtape?`, "Remove", () => removeFiles(ts.map((t) => t.file!)), `This will remove ${it(ts)} from Mixtape. ${ts.length === 1 ? "The file stays" : "The files stay"} on your disk.`, goneArt(ts));

// Add to Playlist: a new one, or one of yours (not a saved mix or someone's playlist), but the one they're from.
function toPlaylist(ts: Track[], but?: string): Entry {
  const playlists = useLibrary.getState().playlists.filter((p) => !p.made && !p.saved && p.id !== but);
  return { text: "Add to Playlist", icon: ListPlus, items: [{ item: "Name", make: (n: string) => newPlaylist(ts, undefined, n) }, ...(playlists.length ? [{ item: "Separator" as const }] : []), ...playlists.map((p) => ({ text: p.name, icon: ListMusic, action: () => addToPlaylist(p.id, ts) }))] };
}

// from: the row is in one of your playlists, or in the queue (an index into the whole queue).
export function trackMenu(t: Track, from?: { playlist: string; index: number } | { queue: number }, extra: Entry[] = []) {
  const { liked, hidden } = useLibrary.getState();
  const by = t.artists;
  const q = from && "queue" in from ? from.queue : -1;
  const { index, queue } = useStore.getState();
  popup([
    ...(q < 0
      ? [
          { text: "Play Next", icon: ListStart, action: () => enqueue([t], true) },
          { text: "Add to Queue", icon: ListEnd, action: () => enqueue([t], false) },
          ...(useJam.getState().code ? [{ text: "Add to Jam", icon: Radio, action: () => void jamAdd(t) }] : []),
        ]
      : [
          ...(q > index + 1 ? [{ text: "Move Up", icon: ArrowUp, action: () => moveInQueue(q, q - 1) }] : []),
          ...(q < queue.length - 1 ? [{ text: "Move Down", icon: ArrowDown, action: () => moveInQueue(q, q + 1) }] : []),
          { text: "Remove from Queue", icon: ListX, action: () => removeFromQueue(q) },
        ]),
    // Your own file on Spotify, not found here: find it, or settle for YouTube's recording (store.ts notHere).
    ...(t.local && !t.file ? [...(locate.file ? [{ text: "Locate File…", icon: FileSearch, action: () => locate.file!(t) }] : []), { text: "Play from YouTube Instead", icon: CirclePlay, action: () => patch(t.id, { local: undefined }) }] : []),
    ...(t.file || t.local ? [] : [{ text: "Start Radio", icon: Radio, action: () => startRadio(t, tuneIn(t.title, [t], t.artists[0])) }, { text: "Wrong Version? Re-resolve", icon: RefreshCw, action: () => void tryAnother(t) }]),
    ...(t.file
      ? [
          { text: "Edit Song Info…", icon: PencilLine, action: () => useStore.setState({ dialog: { kind: "songs", paths: [t.file!], editing: true } }) },
          showFiles([t.file!]),
          { text: "Remove from Mixtape", icon: Trash2, action: () => unfile([t]) },
        ]
      : [{ text: "Edit Song Info…", icon: PencilLine, action: () => useStore.setState({ dialog: { kind: "info", track: t } }) }]),
    { text: "Edit Lyrics…", icon: MicVocal, action: () => editLyrics(t) },
    { item: "Separator" as const },
    likedAs(t, liked) ? { text: "Remove from Liked Songs", icon: HeartOff, action: () => unlike([t]) } : { text: "Add to Liked Songs", icon: Heart, action: () => toggleLike(t) },
    toPlaylist([t]),
    ...(from && "playlist" in from ? [{ text: "Remove from This Playlist", icon: ListMinus, action: () => unlist(from.playlist, [from.index], [t]) }] : []),
    { text: hidden.some((x) => x.id === t.id) ? "Unhide Song" : "Hide Song", icon: hidden.some((x) => x.id === t.id) ? Eye : EyeOff, action: () => toggleHide(t) },
    ...(useAccount.getState().user && !t.file && !t.local ? [{ text: "Set as Profile Song", icon: Sparkles, action: () => (setProfile({ song: slimTrack(t) }), notify({ text: "Profile Song Set", detail: t.title })) }] : []),
    ...(by.length ? [{ item: "Separator" as const }] : []),
    ...(by.length === 1 ? [{ text: `Go to ${by[0].name}`, icon: UserRound, action: () => goToArtist(by[0]) }] : by.length ? [{ text: "Go to Artist", icon: UserRound, items: by.map((a) => ({ text: a.name, icon: UserRound, action: () => goToArtist(a) })) }] : []),
    ...(hasAlbum(t) ? [{ text: "Go to Album", icon: Disc3, action: () => goToAlbum(t) }] : []),
    ...(extra.length ? [{ item: "Separator" as const }, ...extra] : []),
    ...(importedFrom(t) ? [{ item: "Separator" as const }, { item: "Header", node: <span className="flex items-center gap-3 text-[13px] text-muted"><Cloud size={16} className="shrink-0" />Imported from {importedFrom(t)}</span> }] : []),
  ]);
}

// Where a song was brought in from, said once instead of a mark on every row: in its menu, and in the header of a list that's mostly such songs.
const importedFrom = (t: Track) => (t.id.startsWith("sp:") ? "Spotify" : t.id.startsWith("csv:") ? "a CSV file" : "");
const listFrom = (ts: Track[]) => ((f) => (f && ts.filter((t) => importedFrom(t) === f).length > ts.length / 2 ? `Imported from ${f}` : ""))(ts[0] && importedFrom(ts[0]));

// Several songs picked in a list at once: what applies to all of them. at: their places in a playlist.
function tracksMenu(ts: Track[], playlist?: { id: string; at: number[] }) {
  const { liked } = useLibrary.getState();
  const allLiked = ts.every((t) => likedAs(t, liked));
  const files = ts.every((t) => t.file);
  popup([
    { text: "Play Next", icon: ListStart, action: () => enqueue(ts, true) },
    { text: "Add to Queue", icon: ListEnd, action: () => enqueue(ts, false) },
    ...(files ? [{ text: "Edit Song Info…", icon: PencilLine, action: () => useStore.setState({ dialog: { kind: "songs", paths: ts.map((t) => t.file!), editing: true } }) }, { text: `Review ${plural(ts.length, "Song")}…`, icon: ScanSearch, action: () => review(ts) }, showFiles(ts.map((t) => t.file!))] : []),
    { item: "Separator" as const },
    allLiked ? { text: "Remove from Liked Songs", icon: HeartOff, action: () => unlike(ts) } : { text: "Add to Liked Songs", icon: Heart, action: () => likeAll(ts, true) },
    toPlaylist(ts),
    ...(playlist ? [{ text: "Remove from This Playlist", icon: ListMinus, action: () => unlist(playlist.id, playlist.at, ts) }] : []),
    ...(files ? [{ text: "Remove from Mixtape", icon: Trash2, action: () => unfile(ts) }] : []),
  ]);
}

const albumMenu = (a: Album) =>
  popup([
    { text: "Play", icon: Play, action: () => playCollection(a.id) },
    { text: "Play Next", icon: ListStart, action: () => collection(a.id).then((c) => enqueue(c.tracks, true), report) },
    { text: "Add to Queue", icon: ListEnd, action: () => collection(a.id).then((c) => enqueue(c.tracks, false), report) },
    useLibrary.getState().saved.some((x) => x.id === a.id) ? { text: "Remove from Library", icon: CircleMinus, action: () => warn(`Remove “${a.title}” from Library?`, "Remove", () => toggleSave(a), "This will remove it from your Library.") } : { text: "Add to Library", icon: CirclePlus, action: () => toggleSave(a) },
  ]);

const LIKED = "ns-liked bg-linear-to-br from-[#ff375f] to-[#b80f3c]";
// A playlist with no artwork yet still gets its own colour, picked from its id.
const tints = ["from-[#ff375f] to-[#ff9f0a]", "from-[#0a84ff] to-[#30d158]", "from-[#bf5af2] to-[#ff375f]", "from-[#ff9f0a] to-[#ffd60a]", "from-[#5e5ce6] to-[#64d2ff]", "from-[#30d158] to-[#0a84ff]"];
const tint = (id: string) => `bg-linear-135 ${tints[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % tints.length]}`;
// A page's big title: set tight, so its letters hang past its lines; nothing around it clips them. It
// gets smaller the longer it is, so a long one takes two or three lines instead of running on.
const TITLE = "leading-[0.92] font-extrabold tracking-[-0.04em] text-balance break-words";
const titleSize = (text = "") => (text.length <= 16 ? "text-[clamp(36px,6.5cqw,80px)]" : text.length <= 32 ? "text-[clamp(32px,5cqw,64px)]" : "text-[clamp(28px,3.6cqw,46px)]");
const title = (text?: string) => `${TITLE} ${titleSize(text)}`;

// Every album and playlist page (index.css .rec): the record on the left (cover, name, who, what, the controls),
// the songs on the right. Albums and YouTube Music playlists pass glow for a wash of the cover's colours.
// Once the big Play scrolls away (so there is only ever one on screen), a glass bar with Play and the name slides down. tools: search and order, over the songs.
// Nonchalant: a mix, album or artist page wears its own colour (index.css [data-pages] > div), while the frame keeps
// the playing song's; playing from the page brings the frame round to it. colour is a CSS colour, src a cover to take it from.
// It sits on the page's own slot, not the card, so it goes the moment the page does: back on Home, or another tab, it's gone.
function usePageHue(src?: string, colour?: string) {
  const ns = useSettings((s) => s.look === "nonchalant" && s.artworkAccent), [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const page = el?.closest<HTMLElement>("[data-pages] > div");
    if (!page) return;
    if (!ns || !(src || colour)) return void page.style.removeProperty("--accent-raw");
    let live = true;
    void (colour ? Promise.resolve(colour) : hueOf(src!)).then((c) => c && live && easeAccent(page, c));
    return () => void (live = false);
  }, [ns, src, colour, el]);
  return setEl;
}

function Record({ cover, glow, hue, name, title, who, about, meta, tracks, from, actions, tools, children }: { cover: ReactNode; glow?: string; hue?: string; name: string; title: ReactNode; who?: ReactNode; about?: ReactNode; meta: ReactNode; tracks: Track[]; from?: string; actions: ReactNode; tools?: ReactNode; children: ReactNode }) {
  const head = useRef<HTMLDivElement>(null);
  const width = useSettings((s) => s.coverWidth);
  const hued = usePageHue(glow && art(glow, 120), hue);
  const [sizing, setSizing] = useState(false), grab = useRef({ x: 0, w: 0 }); // where the drag started and the cover's width then: it moves by the pointer's travel, so nothing jumps
  // The grip shows while the pointer moves over the page and fades a moment after it stops, like a Mac scroll bar.
  const idle = useRef(0), wake = (e: React.PointerEvent<HTMLElement>) => { const el = e.currentTarget; el.dataset.awake = ""; clearTimeout(idle.current); idle.current = window.setTimeout(() => delete el.dataset.awake, 1200); };
  const size = (w?: number) => useSettings.setState({ coverWidth: w && Math.round(Math.min(440, Math.max(200, w))) });
  const drag = (on: boolean) => (setSizing(on), (document.documentElement.style.cursor = on ? "col-resize" : ""), document.documentElement.classList.toggle("resizing", on));
  return (
    <div ref={hued} className="rec animate-enter" onPointerMove={wake} onPointerLeave={(e) => (clearTimeout(idle.current), delete e.currentTarget.dataset.awake)} style={width ? ({ "--kw": `${width}px` } as CSSProperties) : undefined}>
      <GlassBar watch={head} name={name} tracks={tracks} from={from} />
      {glow && <div className="rec-glow"><img src={art(glow, 120)} alt="" /></div>}
      <div className="rec-grid">
        <div className="rec-col">
        <aside className="rec-side">
          <div className="rec-cover">{cover}</div>
          <div className="grid min-w-0 gap-2.5">
            <div>{title}</div>
            {/* What's under the name is in the Mac's own type, as in the library's cards. */}
            <div className="sys grid gap-2.5 [&_p]:text-[14px]">
              {about}
              {who && <div className="rec-who">{who}</div>}
              <p className="text-muted tabular-nums">{meta}</p>
            </div>
          </div>
          <div ref={head} className="rec-act">
            <PlayButton tracks={tracks} from={from} />
            {actions}
          </div>
          {/* Drag beside the cover to resize it, on every page; double-click puts it back, arrows work too. */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Cover Size"
            title="Drag to resize. Double-click to reset."
            tabIndex={0}
            data-on={sizing || undefined}
            onPointerDown={(e) => e.button === 0 && (e.preventDefault(), (grab.current = { x: e.clientX, w: e.currentTarget.parentElement!.offsetWidth }), e.currentTarget.setPointerCapture(e.pointerId), drag(true))}
            onPointerMove={(e) => sizing && size(grab.current.w + e.clientX - grab.current.x)}
            onLostPointerCapture={() => drag(false)}
            onDoubleClick={() => size()}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
              if (by) size(e.currentTarget.parentElement!.offsetWidth + by), e.preventDefault();
            }}
            className="rec-grip"
          />
        </aside>
        </div>
        <section className="rec-songs">
          {tools && <div className="rec-tools">{tools}</div>}
          {children}
        </section>
      </div>
    </div>
  );
}

// The glass bar along the top of a record or artist: Play and the name, once the page's own name scrolls under it. It sits on
// the page card rather than in the scrolling page, so in Liquid Glass the page can fade out under it (index.css); only while its page shows.
function GlassBar({ watch, name, tracks, from }: { watch: RefObject<HTMLElement | null>; name: string; tracks: Track[]; from?: string }) {
  const [stuck, setStuck] = useState(false), [main, setMain] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const page = watch.current!.closest<HTMLElement>(".overflow-y-auto")!, shown = () => setMain(page.hidden ? null : page.closest("main"));
    // A hidden page reports its name as scrolled away, so that's skipped: going Back to it would flash the bar.
    const io = new IntersectionObserver(([e]) => page.hidden || setStuck(!e.isIntersecting && e.boundingClientRect.top < 80), { root: page, rootMargin: "-64px 0px 0px 0px" });
    const mo = new MutationObserver(shown);
    io.observe(watch.current!);
    mo.observe(page, { attributes: true, attributeFilter: ["hidden"] });
    shown();
    return () => (io.disconnect(), mo.disconnect());
  }, []);
  // Tells the card a bar is up, so the page fades out under it (index.css; WebKit wouldn't match a :has() for it).
  useEffect(() => { main?.toggleAttribute("data-bar", stuck); return () => main?.removeAttribute("data-bar"); }, [main, stuck]);
  return main && createPortal(
    <div data-tauri-drag-region className={`rec-top ${stuck ? "on" : ""}`}>
      <PlayButton tracks={tracks} from={from} small />
      <b className="min-w-0 truncate text-[17px] font-bold tracking-[-0.015em]">{name}</b>
    </div>,
    main,
  );
}

// A list's name you can change, as big as the title it is; it wraps like one (the hidden copy sets its height).
// Both get room above and below that their margins take back, so an emoji, taller than the tight lines, isn't cut off.
// It's a draft while you type, saved when you leave it: saving rewrites the whole library, too slow for every key.
function NameField({ value: saved, onDone, label }: { value: string; onDone: (v: string) => void; label: string }) {
  const ns = useSettings((s) => s.look) === "nonchalant";
  const [value, setValue] = useState(saved);
  useEffect(() => setValue(saved), [saved]);
  return (
    <h1 className="rec-title group grid">
      <span aria-hidden className="invisible col-start-1 row-start-1 -my-[0.12em] py-[0.12em] whitespace-pre-wrap">{value} </span>
      {/* Nonchalant: the name with its last word in the accent, like every other page's; it steps aside while you type. */}
      {ns && <span aria-hidden className="pointer-events-none col-start-1 row-start-1 -my-[0.12em] py-[0.12em] whitespace-pre-wrap group-focus-within:invisible"><Label title={value} /></span>}
      <textarea
        value={value}
        rows={1}
        onChange={(e) => setValue(e.target.value.replace(/\n/g, " "))}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
        onBlur={(e) => onDone(e.target.value)}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        className={`col-start-1 row-start-1 -my-[0.12em] resize-none overflow-hidden bg-transparent py-[0.12em] [text-align:inherit] outline-none ${ns ? "text-transparent focus:text-inherit" : ""}`}
      />
    </h1>
  );
}

const pill = "press flex h-10 items-center gap-2 rounded-full px-5 font-semibold";
// The record's quiet icon buttons beside Play (Play is the one filled control in the row).
const ghost = "press grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:text-ink disabled:opacity-50";
// Save and Download: a ring, then once done the app's orange disc with a white mark, the same size so nothing jumps.
const Ring = ({ on, children }: { on: boolean; children: ReactNode }) => <span className={`grid size-[26px] place-items-center rounded-full ${on ? "bg-brand text-white" : "border-2 border-current"}`}>{children}</span>;
const MoreButton = ({ menu }: { menu: () => void }) => <button onClick={menu} aria-label="More" title="More" aria-haspopup="menu" className={ghost}><Ellipsis size={24} /></button>;
// It opens the radio's page, "<list> Radio", as Spotify does.
const radioItem = (tracks: Track[], from?: string) => ({ text: "Start Radio", icon: Radio, action: () => void radioFrom(tracks, tuneIn(sourceName(from, tracks, useLibrary.getState()) ?? tracks[0]?.title ?? "Song", tracks)) });
// What every list's ⋯ menu starts with, as in Spotify and Apple Music. but: a playlist of yours, left out of Add to Playlist.
const listItems = (tracks: Track[], from?: string, but?: string): Entry[] => (tracks.length ? [{ text: "Play Next", icon: ListStart, action: () => enqueue(tracks, true) }, { text: "Add to Queue", icon: ListEnd, action: () => enqueue(tracks, false) }, radioItem(tracks, from), { item: "Separator" }, toPlaylist(tracks, but)] : []);
// Its page on YouTube Music (an artist, an album or a playlist there), for Copy Link.
const ytLink = (id: string) => (!id || isDeezer(id) ? undefined : /^(MPRE|UC)/.test(id) ? `https://music.youtube.com/browse/${id}` : `https://music.youtube.com/playlist?list=${id.replace(/^VL/, "")}`);
// Play turns to Pause only on the list that started the queue, not on every list holding the song.
// Shuffle is a switch, as in Spotify (Off, On, Smart), and each list has its own; with it on, Play starts on a random song.
export const playList = (tracks: Track[], from?: string) => ((from ? useStore.getState().shuffles[from] : useStore.getState().shuffle) ? shufflePlay(tracks, from) : play(tracks, firstPlayable(tracks), from));
function PlayButton({ tracks, from, small }: { tracks: Track[]; from?: string; small?: boolean }) {
  const here = useStore((s) => !!from && s.source === from && (!s.radio || from.startsWith("radio:")) && s.index >= 0);
  const { paused } = useAudio();
  const pausing = here && !paused;
  const Icon = pausing ? Pause : Play, ns = useSettings((s) => s.look) === "nonchalant";
  // Nonchalant: the accent pill with its word, like Home's Keep Going; the glass bar's a smaller one.
  if (ns) return <button onClick={() => (here ? toggle() : playList(tracks, from))} disabled={!tracks.length} className={`ns-go disabled:opacity-50 ${small ? "h-9! gap-2! pr-4! pl-3.5! text-[14px]!" : "mr-2"}`}><Icon size={16} className="fill-current" /><span className="grid">{/* as wide as "Pause" either way, so the hero doesn't resize */}{["Play", "Pause"].map((w) => <span key={w} className={`[grid-area:1/1] ${(w === "Pause") === pausing ? "" : "invisible"}`}>{w}</span>)}</span></button>;
  return (
    <button onClick={() => (here ? toggle() : playList(tracks, from))} disabled={!tracks.length} aria-label={pausing ? "Pause" : "Play"} title={pausing ? "Pause" : "Play"} className={`press grid shrink-0 place-items-center rounded-full bg-brand text-white disabled:opacity-50 ${small ? "size-9" : "rec-play mr-3 size-14"}`}>
      <Icon size={small ? 16 : 24} className={`fill-current ${pausing ? "" : "ml-0.5"}`} />
    </button>
  );
}

function ShuffleButton({ from, className, icon = 17 }: { from?: string; className: string; icon?: number }) {
  const shuffle = useStore((s) => (from ? s.shuffles[from] : s.shuffle));
  const label = shuffle === "smart" ? "Smart Shuffle" : shuffle ? "Shuffle On" : "Shuffle";
  return (
    <button onClick={() => (from ? toggleListShuffle(from) : toggleShuffle())} aria-pressed={!!shuffle} aria-label={label} title={label} className={`press relative grid size-10 place-items-center rounded-full transition-colors ${className}`}>
      <Shuffle size={icon} />
      {shuffle === "smart" && <Sparkle size={9} className="absolute top-1.5 right-1.5 fill-current" />}
    </button>
  );
}
const shuffleGhost = "text-muted hover:text-ink aria-pressed:text-brand-ink";

// Download a list to play offline (offline.ts): a ring with an arrow; while it downloads, the ring fills up round a
// stop square; once it's all here, the orange disc. Pressing it again stops or removes the download, as in Spotify. about: what to keep with it, asked for on the press.
// tracks: its songs, so a list whose songs all came down with other lists (an album of liked songs) shows as downloaded too;
// pressing that keeps it as a download of its own, which looks the same.
function DownloadButton({ id, about, tracks }: { id: string; about: () => Parameters<typeof download>[1]; tracks: Track[] }) {
  const state = useOffline();
  useLibrary((l) => l.playlists), useLibrary((l) => l.liked); // a playlist growing moves the ring back
  if (!canDownload) return null;
  const streamed = tracks.filter((t) => !t.file), p = progress(id, state) ?? (streamed.length && streamed.every((t) => state.songs[t.id]) ? { done: false, saved: 0, total: 0, have: true } : undefined);
  const done = p && ("have" in p || p.done), label = !p ? "Download" : done ? "Downloaded" : `Downloading, ${p.saved} of ${p.total}`;
  return (
    <button onClick={() => (p && "have" in p ? download(id, about()) : p?.done ? unsave(id) : p ? removeDownload(id) : download(id, about()))} aria-label={p && !("have" in p) ? (p.done ? "Remove Download" : "Stop Download") : label} title={label} className={ghost}>
      {p && !done ? (
        // The ring runs round the button's own 40px edge, the stop square in the middle.
        <svg viewBox="0 0 40 40" aria-hidden className="size-10 -rotate-90">
          <circle cx="20" cy="20" r="19" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
          <circle cx="20" cy="20" r="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${(p.total ? p.saved / p.total : 0) * 119.4} 119.4`} className="transition-[stroke-dasharray] duration-300" />
          <rect x="15" y="15" width="10" height="10" rx="2" fill="currentColor" />
        </svg>
      ) : (
        <Ring on={!!p}><ArrowDown size={16} strokeWidth={2.6} /></Ring>
      )}
    </button>
  );
}

// A page still loading: the logo's bars breathing in the middle (after 300ms, so a quick one never flashes).
const PageLoader = ({ say }: { say?: string }) => <div className="grid h-[min(70vh,600px)] place-items-center"><Waiting size={40} say={say ? [say] : []} /></div>;
// After a page's own lines, a few of these in a new order each time, so a long wait doesn't read the same twice.
const WAIT_LINES = ["Flipping through the crates…", "Rewinding the tape…", "Dusting off the vinyl…", "Untangling the headphones…", "Checking the B-sides…", "Asking the DJ nicely…", "Skipping the long intros…", "Tuning the guitar…"];
// The loader with a line under it saying what's going on, fading in with it, then stepping on every few seconds and
// staying on the last, so a slow load never looks stuck.
function Waiting({ size, say }: { size: number; say: string[] }) {
  const [lines] = useState(() => [...say, ...WAIT_LINES.map((l) => [Math.random(), l] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, l]) => l), "Almost there…", "YouTube Music is taking its time…"]), [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((i) => Math.min(i + 1, lines.length - 1)), 3500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex flex-col items-center gap-4">
      <Loader size={size} />
      <p key={n} aria-live="polite" className={`h-5 text-sm text-muted ${n ? "animate-enter" : "[animation:fade_0.2s_0.3s_both]"}`}>{lines[n]}</p>
    </div>
  );
}
const Skeleton = ({ className }: { className: string }) => (
  <div role="status" className={`animate-pulse bg-ink/[0.07] ${className}`}>
    <span className="sr-only">Loading…</span>
  </div>
);

// The fun palette, for something with no colour of its own: picked from its id, so it keeps the same one.
const FUN = ["tomato", "bubblegum", "butter", "lime", "sky", "cobalt", "lilac"];
// The same colour as a class, for a made playlist or folder's cover and the glow behind its page.
const funAt = (id: string) => [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % FUN.length;
const funBg = (id: string) => ["bg-tomato", "bg-bubblegum", "bg-butter", "bg-lime", "bg-sky", "bg-cobalt", "bg-lilac"][funAt(id)];
// Each palette colour deepened for a masthead that white text sits on (the boards' tints).
const MAST: Record<string, string> = { tomato: "#6d1f14", bubblegum: "#6a2c4e", butter: "#6b5410", lime: "#3f5a12", sky: "#1f3f70", cobalt: "#1c2f73", lilac: "#3d2f66" };
const greeting = (h = new Date().getHours()) => (h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
// A shelf's heading; with run, it opens the whole list (›), or with open, shows the rest in place (›, ⌄ once open).
// more: classes that hide the ⌄ where the row already shows everything.
// A shelf heading; big: Home's lead shelves, in display type.
const BIG_TITLE = "text-[clamp(32px,4cqw,44px)] leading-none font-extrabold tracking-[-0.03em]";
type TitleProps = { title: string; run?: () => void; open?: boolean; more?: string; big?: boolean; count?: number };
// Nonchalant: the shelf's count beside its title, as 06 (index.css .ns-count; hidden in the classic look).
// Nonchalant: the last word in the accent, as in the sketch's "Heavy Rotation" (index.css .ns-em).
const Label = ({ title, count }: TitleProps) => { const ns = useSettings((s) => s.look) === "nonchalant", i = title.lastIndexOf(" "); return <>{ns && i > 0 ? <>{title.slice(0, i + 1)}<em className="ns-em">{title.slice(i + 1)}</em></> : title}{!!count && <sup className="ns-count">{String(count).padStart(2, "0")}</sup>}</>; };
const HeadTitle = ({ title, run, open, more = "", big, count }: TitleProps) =>
  !run ? <h2 className={big ? BIG_TITLE : "text-xl font-bold"}><Label title={title} count={count} /></h2>
  : open === undefined ? <button onClick={run} className={`press flex items-center gap-1 justify-self-start ${big ? BIG_TITLE : "text-xl font-bold"}`}><Label title={title} count={count} /><ChevronRight size={big ? 28 : 20} className="text-muted" /></button>
  : <button onClick={run} aria-expanded={open} title={open ? "Show Less" : "Show More"} className={`press flex items-center gap-1 justify-self-start ${big ? BIG_TITLE : "text-xl font-bold"}`}><Label title={title} count={count} /><ChevronRight size={big ? 28 : 20} className={`text-muted transition-transform duration-200 ${open ? "rotate-90" : ""} ${more}`} /></button>;
// On Home a shelf's one chevron shows or hides the whole shelf (an open one shows everything), and it stays as you left it
// (settings homeFolded, by title). The title itself opens the full list, where there is one.
const Foldable = createContext(false);
const foldShelf = (k: string) => useSettings.setState((s) => ({ homeFolded: s.homeFolded?.includes(k) ? s.homeFolded.filter((x) => x !== k) : [...(s.homeFolded ?? []), k] }));
function ShelfTitle(p: TitleProps) {
  const on = useContext(Foldable), closed = useSettings((s) => on && !!s.homeFolded?.includes(p.title)), ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => void ref.current?.closest("section")?.toggleAttribute("data-folded", closed), [closed]); // index.css hides the rest of the section
  const type = p.big ? BIG_TITLE : "text-xl font-bold";
  return !on ? <HeadTitle {...p} /> : (
    <div ref={ref} data-fold className="flex items-center gap-1.5 justify-self-start">
      {p.run ? <button onClick={p.run} className={`press hover:underline ${type}`}><Label {...p} /></button> : <h2 className={type}><Label {...p} /></h2>}
      <button onClick={() => foldShelf(p.title)} aria-expanded={!closed} aria-label={`${closed ? "Show" : "Hide"} ${p.title}`} title={closed ? "Show" : "Hide"} className="fold press grid size-8 place-items-center rounded-full text-muted transition-[opacity,background-color] duration-150 hover:bg-ink/[0.07] hover:text-ink"><ChevronDown size={18} className={`transition-transform duration-200 ease-(--ease-out) ${closed ? "-rotate-90" : ""}`} /></button>
    </div>
  );
}
// Taking a mix or radio off Home (settings homeHidden, by its queue key), with Undo.
const hideFromHome = (key: string, name: string) => (useSettings.setState((s) => ({ homeHidden: [...(s.homeHidden ?? []), key] })), notify({ text: "Removed from Home", detail: name, undo: () => (useSettings.setState((s) => ({ homeHidden: s.homeHidden?.filter((x) => x !== key) })), useStore.setState({ toast: undefined })) }));
// The logo's six bars: the wordmark's mark.
// Loading, wherever there's nowhere better to show it: the logo's bars breathing in grey, after 300ms (index.css .loader).
// The playing list's or song's bars: the menu bar's, following the music (store.ts follower), all moved together
// 30 times a second. Paused, or with Reduce Motion (Settings → Appearance), they settle back into the still logo.
const eqs = new Set<HTMLSpanElement>(), follow = follower(), sixteen = bars(16);
let eqTimer: ReturnType<typeof setInterval> | undefined, eqMoving = false;
const eqTick = () => {
  const { levels, still } = follow(eqMoving), w = sixteen[0].w, span = sixteen[5].x + w - sixteen[0].x;
  for (const el of eqs) [...el.children].forEach((b, i) => ((b as HTMLElement).style.transform = still ? "" : `scaleY(${(w + (span - w) * levels[i]) / sixteen[i].h})`));
  if (still || !eqs.size) (clearInterval(eqTimer), (eqTimer = undefined));
};
export function Eq({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLSpanElement>(null), still = useSettings(calm), sys = useSyncExternalStore(onSysCalm, () => sysCalm.matches);
  useLayoutEffect(() => { const el = ref.current!; eqs.add(el); return () => void eqs.delete(el); }, []);
  useEffect(() => void ((eqMoving = !paused && !still), eqTimer ?? (eqTimer = setInterval(eqTick, 1000 / 30))), [paused, still, sys]);
  return <span ref={ref} role="img" aria-label={paused ? "Paused" : "Playing"} className="eq">{eqBars(16)}</span>;
}

// The same, for the playing song's row: only this re-renders as the song plays, not the whole list.
const RowEq = () => <Eq paused={useAudio().paused} />;
// A white play triangle over a song's cover while its row is hovered.
// Always on its own layer: WebKit makes one only while it fades, and the row's buttons after it shift half a pixel.
const CoverPlay = () => <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-[inherit] bg-black/40 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100"><Play size={16} className="fill-current" /></span>;
export const Loader = ({ size = 16, className = "text-muted" }: { size?: number; className?: string }) => <span role="status" aria-label="Loading" style={{ width: size, height: size }} className={`eq loader ${className}`}>{eqBars(size)}</span>;
// A button that's working shows these in place of its label.
export const Dots = () => <span aria-label="Working" className="dots"><i /><i /><i /></span>;
export const BARS = "M21.32 45.57a3.05 3.05 0 0 1 6.1 0v8.85a3.05 3.05 0 0 1 -6.1 0ZM31.57 36.94a3.05 3.05 0 0 1 6.1 0v26.11a3.05 3.05 0 0 1 -6.1 0ZM41.82 25.09a3.05 3.05 0 0 1 6.1 0v49.83a3.05 3.05 0 0 1 -6.1 0ZM52.07 41.55a3.05 3.05 0 0 1 6.1 0v16.89a3.05 3.05 0 0 1 -6.1 0ZM62.32 32.12a3.05 3.05 0 0 1 6.1 0v35.76a3.05 3.05 0 0 1 -6.1 0ZM72.57 43.54a3.05 3.05 0 0 1 6.1 0v12.92a3.05 3.05 0 0 1 -6.1 0Z";
const ALL = "grid covers c6 gap-x-4 gap-y-6"; // SIX, every card showing (columns per page width: index.css .covers)
const SIX = "grid covers c6 one gap-4";
const FOUR_ALL = "grid covers c4 gap-x-5 gap-y-7"; // FOUR, every card showing
const FOUR = "grid covers c4 one gap-5"; // SIX's bigger cards
// Each width step of .covers, for hiding a shelf's › where everything already fits in the row.
const STEPS = ["@max-[760px]:hidden", "@min-[760px]:@max-[1200px]:hidden", "@min-[1200px]:@max-[1500px]:hidden", "@min-[1500px]:@max-[1800px]:hidden", "@min-[1800px]:@max-[2100px]:hidden", "@min-[2100px]:@max-[2400px]:hidden", "@min-[2400px]:@max-[2700px]:hidden", "@min-[2700px]:hidden"];

// Your way in, on one screen: a greeting in the playing song's colour with your week in a line, big doors to
// what you play from most, your lists as tiles, mixes made from your plays, moods, and new music around yours.
// Your own parts are read from this computer, so they're there at once and offline; the rest fills in after.
// Once the row is too narrow for Jump back in (300px) and every card (200px) side by side, Jump back in goes full width and the cards sit in a row under it, rather than squeezing until titles cut off. Indexed by card count; 4 means no Jump back in, where four cards go two by two.
const STACK = ["", "@max-[580px]:grid-cols-1 @max-[580px]:[&>:first-child]:col-span-full", "@max-[800px]:grid-cols-2 @max-[800px]:[&>:first-child]:col-span-full", "@max-[1020px]:grid-cols-3 @max-[1020px]:[&>:first-child]:col-span-full", "@max-[960px]:grid-cols-2"];
export function Home() {
  const l = useLibrary(), recents = useRecents();
  const local = useLocal((s) => (s.folders.length ? Object.keys(s.files).length : -1));
  const hidden = useSettings((s) => s.homeHidden);
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: Keep Going in the greeting stands in for Jump back in (index.css .ns-home)
  const queued = useStore((s) => !!s.queue[s.index]) && !ns, resume = queued && !hidden?.includes("door:resume"), recent = useHistory((s) => s.recent);
  const made = useMixes(), t = made?.taste, handle = useAccount((s) => s.profile?.name?.trim());
  const items = libraryItems(l, recents, "recents", undefined, "", local);
  // The shelf under the cards, like old Mixtape's: the last two playlists or albums, then songs you played till it's two rows of four.
  // Hide from Home takes a tile off for good (homeHidden as tile:…); the next one moves up.
  const kept = (k: string) => !hidden?.includes(`tile:${k}`), offShelf = (k: string, name: string) => ({ text: "Hide from Home", icon: EyeOff, action: () => hideFromHome(`tile:${k}`, name) });
  const quick = items.filter((i) => i.kind !== "liked" && i.kind !== "local" && i.kind !== "recent" && kept(i.key)).slice(0, 2);
  const songs = recent.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i && kept(x.id)).slice(0, 8 - quick.length);
  const added = items.filter((i) => i.kind === "album" || i.kind === "playlist").sort((a, b) => b.at - a.at).slice(0, 8);
  // Every door you can put on Home; right-click one to show another instead, drag to reorder (settings homeDoors).
  const all: Record<string, [string, LucideIcon, string, string, () => void]> = {
    liked: ["Liked Songs", Heart, "tomato", count(l.liked.length), () => open({ name: "playlist", id: "liked" })],
    albums: ["Albums", Disc3, "lilac", plural(l.saved.length, "album"), () => showLibrary("albums")],
    artists: ["Artists", MicVocal, "lime", plural(l.followed.length, "artist"), () => showLibrary("artists")],
    playlists: ["Playlists", ListMusic, "bubblegum", plural(l.playlists.length, "playlist"), () => showLibrary("playlists")],
    ...(local >= 0 && { local: ["On this Mac", HardDrive, "sky", count(local), () => open({ name: "local" })] as [string, LucideIcon, string, string, () => void] }),
    added: ["Recently Added", Plus, "cobalt", "Newest first", () => open({ name: "added" })],
    history: ["History", HistoryIcon, "butter", "Everything you’ve played", () => open({ name: "history" })],
    ...(NONSTOP && { nonstop: ["Nonstop", Endless, "lilac", "Plays until you stop it", () => open({ name: "nonstop" })] as [string, LucideIcon, string, string, () => void] }),
  };
  const order = useSettings((s) => s.homeDoors), keys = [...(order ?? []), "liked", "albums", local >= 0 ? "local" : "artists", "history", ...Object.keys(all)].filter((k, i, a) => all[k] && a.indexOf(k) === i);
  const mixes = made?.mixes.filter((m) => !hidden?.includes(mixFrom(m.id))) ?? [];
  // Cards right-clicked away (Hide Card, homeHidden as door:…) leave a gap rather than letting the next one in,
  // Jump back in's included: its slot stays its own while something's queued. Add Card fills a gap.
  const slots = keys.slice(0, queued ? 3 : 4), shown = slots.filter((k) => !hidden?.includes(`door:${k}`));
  const setDoors = (list: string[]) => useSettings.setState({ homeDoors: list });
  // The other cards get a fresh shuffle of the fun palette each time you come Home, one colour per card so hiding,
  // adding or moving one never repaints the rest; a card that would match the Jump back in card takes a spare.
  const playing = useCoverColour(useStore((s) => s.queue[s.index]));
  const [deal] = useState(() => FUN.map((c) => [Math.random(), c] as const).sort((a, b) => a[0] - b[0]).map(([, c]) => c));
  const base = (k: string) => deal[Object.keys(all).indexOf(k) % deal.length];
  const colourOf = (k: string) => (base(k) !== playing || !queued ? base(k) : deal.find((c) => c !== playing && !shown.some((x) => base(x) === c)) ?? base(k));
  const unhide = (...ks: string[]) => useSettings.setState((s) => ({ homeHidden: s.homeHidden?.filter((x) => !ks.some((k) => x === `door:${k}`)) }));
  const gaps = [...(queued && !resume ? ["resume"] : []), ...slots.filter((k) => !shown.includes(k))];
  // A card from past the slots goes into the first empty one.
  const add = (x: string) => { const into = slots.includes(x) ? x : gaps.find((k) => k !== "resume")!; setDoors(keys.map((y) => (y === into ? x : y === x ? into : y))); unhide(x, into); };
  const addCard = gaps.length > 0 && { text: "Add Card", icon: Plus, items: [...(gaps.includes("resume") ? [{ text: "Jump back in", action: () => unhide("resume") }] : []), ...(gaps.some((k) => k !== "resume") ? keys.filter((x) => !shown.includes(x)).map((x) => ({ text: all[x][0], action: () => add(x) })) : [])] };
  // The cards sit above the recent plays, or below them (settings homeCardsBelow).
  const below = useSettings((s) => !!s.homeCardsBelow), top = useRef<HTMLDivElement>(null);
  const flip = quick.length + songs.length > 0 && (resume || shown.length > 0) && { text: below ? "Move Cards Above Recents" : "Move Cards Below Recents", icon: below ? ArrowUp : ArrowDown, action: () => useSettings.setState({ homeCardsBelow: !below }) };
  const cardMenu = [...(addCard ? [addCard] : []), ...(flip ? [flip] : [])];
  const hideCard = (k: string, name: string) => ({ text: "Hide Card", icon: EyeOff, action: () => hideFromHome(`door:${k}`, name) });
  const doorMenu = (k: string) => popup([hideCard(k, all[k][0]), ...cardMenu, { text: "Show Instead", icon: ArrowLeftRight, items: keys.filter((x) => !shown.includes(x)).map((x) => ({ text: all[x][0], action: () => (setDoors(keys.map((y) => (y === k ? x : y === x ? k : y))), unhide(x)) })) }]);
  // Dragging a card: it lifts off and follows the pointer, a dashed outline holds the slot it would land in, and the
  // others slide aside (FLIP). Dragged past the middle of the recent plays, the cards move to the other side of them.
  // Let go, and it settles into the outline.
  const [drag, setDrag] = useState<{ k: string; x: number; y: number; dx: number; dy: number; w: number; h: number; land?: DOMRect }>();
  const live = useRef({ keys, below }), moved = useRef(false), recentsEl = useRef<HTMLUListElement>(null), flipFrom = useRef<Map<Element, DOMRect>>(undefined);
  live.current = { keys, below };
  const snap = (sel: string) => (flipFrom.current = new Map([...document.querySelectorAll(sel)].map((el) => [el, el.getBoundingClientRect()])));
  useLayoutEffect(() => {
    const m = flipFrom.current;
    flipFrom.current = undefined;
    m?.forEach((r, el) => { const n = el.getBoundingClientRect(), dx = r.left - n.left, dy = r.top - n.top; if (el.isConnected && (dx || dy)) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { id: "flip", duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }); });
  });
  const grab = (k: string) => (e: React.PointerEvent<HTMLElement>) => {
    moved.current = false;
    if (e.button || (e.target as Element).closest('[aria-label="Hide Card"]')) return;
    const r = e.currentTarget.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    const go = (ev: PointerEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moved.current = true;
      document.documentElement.classList.add("dragging");
      setDrag({ k, x: ev.clientX, y: ev.clientY, dx: x0 - r.left, dy: y0 - r.top, w: r.width, h: r.height });
      const { keys: ks, below: b } = live.current, still = (n: Element) => !n.getAnimations().some((a) => a.id === "flip"); // a card still sliding aside doesn't count yet
      const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n.hasAttribute("data-door") && still(n))?.getAttribute("data-door");
      if (over && over !== k) return (snap("[data-door]"), setDoors([...ks.slice(0, ks.indexOf(over)).filter((x) => x !== k), ...(ks.indexOf(over) > ks.indexOf(k) ? [over, k] : [k, over]), ...ks.slice(ks.indexOf(over) + 1).filter((x) => x !== k)]));
      const rec = recentsEl.current?.getBoundingClientRect();
      if (rec && still(recentsEl.current!) && (ev.clientY > rec.top + rec.height / 2) !== b) (snap("[data-flip]"), useSettings.setState({ homeCardsBelow: !b }));
    };
    const end = () => {
      removeEventListener("pointermove", go), removeEventListener("pointerup", end), removeEventListener("pointercancel", end);
      if (!moved.current) return;
      document.documentElement.classList.remove("dragging");
      const land = document.querySelector(`[data-door="${k}"]`)?.getBoundingClientRect();
      setDrag((d) => d && land && { ...d, land });
      setTimeout(() => setDrag(undefined), 280);
    };
    addEventListener("pointermove", go), addEventListener("pointerup", end), addEventListener("pointercancel", end);
  };
  // Nothing played or made yet: what everyone's playing comes straight under the cards, so a first Home isn't empty.
  const fresh = !quick.length && !recent.length && !mixes.length;
  const discover = [<Trending key="t" title="Trending Now" />, <Playlists key="p" />, <PopularArtists key="a" />, <Genres key="g" title="Browse All" />];
  const bring = () => (go("settings", true), useStore.setState({ pane: "linked" }));
  const face = (k: string) => { const [name, Icon, , sub] = all[k]; return <><Icon size={28} data-move={k} /><span className="grid min-w-0 gap-1"><span className="truncate pb-0.5 text-[28px] leading-none font-extrabold tracking-[-0.02em]">{name}</span><span className="truncate text-[13px] font-semibold opacity-70">{sub}</span></span></>; };
  return (
    <div className={`animate-enter relative ${ns ? "ns-home" : ""}`}>
      <div aria-hidden className="home-glow" />
      <Foldable.Provider value>
      <div onContextMenu={(e) => { if (!e.defaultPrevented && cardMenu.length && top.current && e.clientY < (top.current.nextElementSibling ?? top.current).getBoundingClientRect()[top.current.nextElementSibling ? "top" : "bottom"]) (e.preventDefault(), popup(cardMenu)); }} className="relative grid gap-14 px-8 pt-14 pb-8">
        <div className={`grid gap-3 ${ns ? "ns-hero" : ""}`}>
          {ns ? <h1 className="text-display">{greeting().split(" ")[0]} <em>{greeting().split(" ")[1]}</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]! text-balance">{greeting()}{handle && <>, <span className="whitespace-nowrap">{handle}</span></>}</h1>}
          {/* A short week (under five plays) says only how it began; a real one counts it up. */}
          {t?.first && t.weekPlays < 5 && (
            <p className="text-[clamp(17px,1.8cqw,21px)] font-semibold tracking-[-0.01em] text-muted">
              This week started with <button onClick={() => open({ name: "history" })} className="text-ink hover:underline">{t.first.title}</button>
              {t.first.artists[0] && <> by <button onClick={() => goToArtist(t.first!.artists[0])} {...warm(t.first.artists[0])} className="text-ink hover:underline">{t.first.artists[0].name}</button></>}
            </p>
          )}
          {t && t.weekPlays >= 5 && (
            <p className="text-[clamp(17px,1.8cqw,21px)] font-semibold tracking-[-0.01em] text-muted">
              <button onClick={() => open({ name: "history" })} className="text-ink hover:underline">{hm(t.week)}</button> of music this week
              {t.weekBy.length > 0 && <>, mostly {t.weekBy.map((a, i, all) => <Fragment key={a.name}>{i ? (i === all.length - 1 ? " and " : ", ") : ""}<button onClick={() => goToArtist(a)} {...warm(a)} className="text-ink hover:underline">{a.name}</button></Fragment>)}</>}
            </p>
          )}
          {ns && <HomeActs />}
        </div>
        <NewComputer />
        <div ref={top} className="grid gap-4">
          {resume || shown.length ? <div style={{ "--cols": !resume ? "repeat(4,minmax(0,1fr))" : shown.length < 3 ? `minmax(300px,440px)${" minmax(200px,calc((100% - 48px) / 4))".repeat(shown.length)}` : "minmax(300px,440px) repeat(3,minmax(200px,1fr))" /* a card is a quarter of the row, as in Made for you, and only shares the row's rest with Jump back in when all three are out; Jump back in gives way first */ } as React.CSSProperties} data-flip className={`grid max-w-[1500px] grid-cols-(--cols) gap-4 ${below ? "order-1" : ""} ${STACK[resume ? shown.length : 4]} @max-xl:grid-cols-2`}>
            {resume && <Resume items={items} extra={[hideCard("resume", "Jump back in"), ...cardMenu]} hide={() => hideFromHome("door:resume", "Jump back in")} />}
            {shown.map((k) => (
              <div key={k} data-door={k} onContextMenu={(e) => (e.preventDefault(), doorMenu(k))} onPointerDown={grab(k)} onClickCapture={(e) => moved.current && (e.stopPropagation(), (moved.current = false))} className={`door group relative ${drag?.k === k ? "" : "transition-[translate] duration-300 ease-(--ease-out) hover:-translate-y-1"}`}>
                {drag?.k === k ? <div className="h-48 rounded-2xl border-2 border-dashed border-ink/25 bg-ink/[0.04]" /> : <>
                  <button onClick={all[k][4]} style={{ background: `var(--color-${colourOf(k)})` }} className="press grid h-48 w-full content-between rounded-2xl p-5 text-left text-on-colour transition-[box-shadow] duration-300 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">{face(k)}</button>
                  <Unpin onClick={() => hideFromHome(`door:${k}`, all[k][0])} />
                </>}
              </div>
            ))}
          </div> : null}
          {quick.length + songs.length > 0 && (
            <ul ref={recentsEl} data-flip className={`grid max-w-[1500px] grid-cols-4 gap-2 @max-4xl:grid-cols-2 ${ns ? "ns-recents" : ""}`}>
              {songs.map((x) => (
                <li key={x.id} onContextMenu={(e) => (e.preventDefault(), trackMenu(x, undefined, [offShelf(x.id, x.title)]))} className="group relative flex h-[52px] items-center gap-3 overflow-hidden rounded-md bg-ink/[0.05] text-[14px] font-bold transition-colors hover:bg-ink/[0.09]">
                  <button onClick={() => play([x], 0)} aria-label={`Play ${x.title}`} className="hit" />
                  <img src={art(x.thumb, 104)} alt="" className="pointer-events-none size-[52px] shrink-0 bg-disc object-cover" />
                  <span className="pointer-events-none line-clamp-2 min-w-0 flex-1 leading-[1.15]">{ns ? <><b>{x.title}</b><small>{x.artists.map((a) => a.name).join(", ")}</small></> : x.title}</span>
                  <span aria-hidden className="rp pointer-events-none mr-2.5 grid size-[30px] shrink-0 scale-90 place-items-center rounded-full bg-brand text-white opacity-0 shadow-[0_2px_8px_rgb(0_0_0/0.25)] transition-[opacity,scale] duration-150 group-hover:scale-100 group-hover:opacity-100">
                    <Play size={12} className="ml-px fill-current" />
                  </span>
                </li>
              ))}
              {quick.map((item) => (
                <li key={item.key} onContextMenu={(e) => (e.preventDefault(), itemMenu(item, [offShelf(item.key, item.title)]))} className="group relative flex h-[52px] items-center gap-3 overflow-hidden rounded-md bg-ink/[0.05] text-[14px] font-bold transition-colors hover:bg-ink/[0.09]">
                  <button onClick={() => open(itemView(item))} aria-label={`Open ${item.title}`} className="hit" />
                  <div className={`pointer-events-none shrink-0 overflow-hidden bg-disc ${item.kind === "artist" ? "ml-1.5 size-10 rounded-full" : "size-[52px]"}`}><ItemCover item={item} /></div>
                  <span className="pointer-events-none line-clamp-2 min-w-0 flex-1 leading-[1.15]">{ns ? <><b>{item.title}</b><small>{item.sub}</small></> : item.title}</span>
                  {l.pinned.includes(item.key) && <PinMark />}
                  {item.kind !== "folder" && (
                    <button onClick={() => void itemTracks(item).then((t) => playList(t, item.key), report)} aria-label={`Play ${item.title}`} className="rp press relative mr-2.5 grid size-[30px] shrink-0 scale-90 place-items-center rounded-full bg-brand text-white opacity-0 shadow-[0_2px_8px_rgb(0_0_0/0.25)] transition-[opacity,scale] duration-150 group-hover:scale-100 group-hover:opacity-100 focus-visible:opacity-100">
                      <Play size={12} className="ml-px fill-current" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        {fresh && discover}
        {fresh && (ns ? ( // Modern: nothing made yet, so the doors' quiet card rather than a coloured band
          <div className="relative min-h-[180px] max-w-[1500px] overflow-hidden rounded-2xl bg-(--ns-raise) p-[22px] shadow-[inset_0_0_0_1px_var(--ns-ring)]">
            <Mark size={120} className="absolute top-1/2 right-10 -translate-y-1/2 fill-(--ns-a) opacity-30" />
            <b className="block font-display text-[clamp(28px,7cqw,44px)] leading-[0.95] font-extrabold tracking-[-0.03em]">Made for <em className="text-(--ns-a)">you</em></b>
            <p className="mt-2 max-w-[min(34ch,60cqw)] text-[14px] text-(--ns-dim)">Bring your library over or play a few songs, and this fills with mixes made for you.</p>
            <button onClick={bring} className="press relative mt-4 inline-flex h-9 items-center gap-2 rounded-full bg-(--ns-a) px-4 text-[13px] font-semibold text-paper"><Import size={15} aria-hidden />Bring Your Library</button>
          </div>
        ) : (
          <Band colour="lime" className="min-h-[180px] rounded-2xl p-[22px]">
            <b className="block max-w-[8ch] text-[clamp(28px,7cqw,44px)] leading-[0.95] font-extrabold tracking-[-0.03em] [font-stretch:87.5%]">Made for you</b>
            <p className="mt-2 max-w-[min(30ch,50cqw)] text-[14px] font-semibold">Bring your library over or play a few songs, and this fills with mixes made for you.</p>
            <button onClick={bring} className="press mt-4 inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-paper"><Import size={15} aria-hidden />Bring Your Library</button>
          </Band>
        ))}
        {mixes.length > 0 && <Shelf title="Made for you" count={mixes.length} big lead>{(grid) => <div className={grid}>{mixes.map((m, i) => <MixCard key={m.id} m={m} t={made!.taste} no={i} />)}</div>}</Shelf>}
        {made && made.genres.length > 0 && <Shelf title="Your Genres" count={made.genres.length} big>{(grid) => <div className={grid}>{made.genres.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
        {made && made.smart.length > 0 && <Shelf title="Made by Mixtape" count={made.smart.length} big>{(grid) => <div className={grid}>{made.smart.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
        {t && <Radios t={t} />}
        {t && <Recommended t={t} />}
        {t && <Rotation t={t} />}
        {ns ? <Released t={t} /> : ( // Nonchalant: New Release From leads Recently Released's row (Newest), in Home's own container so its covers are a mix's size
          <div className="grid grid-cols-[minmax(0,400px)_minmax(0,1fr)] gap-8 empty:hidden @max-4xl:grid-cols-1 [&>:only-child]:col-span-full">
            <NewRelease t={t} />
            <div className="@container empty:hidden"><Released t={t} /></div>
          </div>
        )}
        {t?.top.slice(0, 2).map((a) => <Fans key={a.name} name={a.name} id={a.id} />)}
        {!fresh && discover.slice(0, 3)}
        {added.length > 0 && (
          <section className="grid gap-3">
            <ShelfTitle title="Recently Added" run={() => open({ name: "added" })} />
            <LibraryItems items={[...items.filter((i) => i.kind === "liked"), ...added].slice(0, 8)} view="grid" grid={ns ? FOUR_ALL : SIX} />
          </section>
        )}
        <OnThisDay />
        <Stats />
        {!fresh && discover[3]}
      </div>
      {drag && createPortal(<div style={{ left: drag.land?.left ?? drag.x - drag.dx, top: drag.land?.top ?? drag.y - drag.dy, width: drag.w, height: drag.h, background: `var(--color-${colourOf(drag.k)})` }} className={`door-ghost pointer-events-none fixed z-50 grid content-between rounded-2xl p-5 text-on-colour ${drag.land ? "landing" : ""}`}>{face(drag.k)}</div>, document.body)}
      </Foldable.Provider>
    </div>
  );
}
// Nonchalant's greeting buttons: Keep Going (the queue, where it stopped) and Shuffle Liked Songs.
function HomeActs() {
  const queued = useStore((s) => !!s.queue[s.index]), paused = useAudio().paused, liked = useLibrary((s) => s.liked);
  return (
    <div className="ns-acts">
      {queued && <button onClick={toggle} className="ns-go">{paused ? <Play size={16} className="fill-current" /> : <Pause size={16} className="fill-current" />}{paused ? "Keep Going" : "Pause"}</button>}
      {liked.length > 0 && <button onClick={() => shufflePlay(liked, "liked")} className="ns-ghost"><Shuffle size={17} />Shuffle Liked Songs</button>}
    </div>
  );
}
const hm = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.max(1, Math.round(s / 60))} min`);

// What Home makes from your last 90 days of plays: your week, what's on repeat, every song you played, and
// your artists, most played first. Read once and kept ten minutes, so going back to Home is instant.
type Taste = { week: number; weekPlays: number; first?: Track; weekBy: { name: string; id?: string }[]; repeat: Track[]; played: Set<string>; albums: Set<string>; rotation: [Track, number][]; most: Track[]; recent: Set<string>; weekMost: Track[]; top: { name: string; id?: string; n: number; tracks: Track[] }[]; hours: number[]; total: number; local: number; artists: number };
let taste: { at: number; p: Promise<Taste> } | undefined;
// A song as it is now, not as it was when played or kept for the week: a file with your edits and cover since,
// else the library's copy (renamed artists, versions picked). ponytail: the library map is made each call.
const libById = () => { const l = useLibrary.getState(); return new Map([...l.liked, ...l.playlists.flatMap((p) => p.tracks)].map((x) => [x.id, x])); };
const asNow = (t: Track, lib: Map<string, Track>) => { const f = t.file && useLocal.getState().files[t.file]; return f ? fileTrack(f) : shownAs(lib.get(t.id) ?? t, useSwaps.getState()[t.id]); };
function readTaste() {
  if (taste && Date.now() - taste.at < 600e3) return taste.p; // ponytail: up to ten minutes old
  const now = Date.now(), since = now - 90 * 864e5, recent = now - 60 * 864e5, month = now - 30 * 864e5, week = now - 7 * 864e5;
  const repeat = new Map<string, [Track, number]>(), thisWeek = new Map<string, [Track, number]>(), played = new Set<string>(), albums = new Set<string>(), last = new Map<string, [Track, number, number]>(), by = new Map<string, { name: string; id?: string; n: number; w: number; songs: Map<string, [Track, number]> }>();
  const bump = (m: Map<string, [Track, number]>, t: Track) => m.set(t.id, [t, (m.get(t.id)?.[1] ?? 0) + 1]);
  const most = (m: Map<string, [Track, number]>, min = 1) => [...m.values()].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]).map(([t]) => t);
  let secsWeek = 0, weekPlays = 0, first: Track | undefined, total = 0, local = 0;
  const hours = Array<number>(24).fill(0);
  const lib = libById();
  const p = plays(({ t: was, at }) => {
    if (at < since) return false;
    const t = asNow(was, lib);
    played.add(t.id);
    (hours[new Date(at).getHours()]++, total++, was.file && local++);
    if (t.albumId) albums.add(t.albumId);
    const l = last.get(t.id);
    last.set(t.id, [t, l?.[1] ?? at, (l?.[2] ?? 0) + 1]); // newest play first, so the first seen is the latest
    if (at >= month) bump(repeat, t);
    if (at >= week) (secsWeek += secs(t.duration), weekPlays++, (first = t), bump(thisWeek, t)); // newest first, so the last seen is the week's first
    const a = t.artists[0], k = fold(a?.name);
    if (a) {
      const e = by.get(k) ?? { name: a.name, id: a.id, n: 0, w: 0, songs: new Map() };
      (e.n++, at >= week && e.w++, bump(e.songs, t), by.set(k, e));
    }
    return true;
  }).catch(() => {}).then((): Taste => {
    const artists = [...by.values()];
    return {
      week: secsWeek,
      weekPlays,
      first,
      // An artist counts as "mostly" with two plays or more and a fifth of the week's.
      weekBy: artists.filter((a) => a.w >= 2 && a.w * 5 >= weekPlays).sort((a, b) => b.w - a.w).slice(0, 3).map(({ name, id }) => ({ name, id })),
      repeat: most(repeat, 3).slice(0, 30),
      played,
      albums,
      rotation: [...last.values()].filter(([, , n]) => n >= 2).slice(0, 6).map(([x, at]) => [x, at]),
      most: [...last.values()].filter(([, , n]) => n >= 2).sort((a, b) => b[2] - a[2]).slice(0, 25).map(([x]) => x),
      recent: new Set([...last.values()].filter(([, at]) => at >= recent).map(([x]) => x.id)),
      weekMost: most(thisWeek).slice(0, 25),
      top: artists.sort((a, b) => b.n - a.n).slice(0, 10).map((a) => ({ name: a.name, id: a.id, n: a.n, tracks: most(a.songs) })),
      hours, total, local, artists: artists.length,
    };
  });
  taste = { at: now, p };
  return p;
}

// The weekly mixes, as old Mixtape's (mixGenerator.ts, recommend.ts) and Spotify's: Daily Mix 1–6 (one of your
// artists each: your songs by them, with ones like them in between), Discover Weekly (only songs you've never
// played), Release Radar, On Repeat and Time Capsule. They're made from your library as well as your plays, so an
// imported library has them on day one. Each is made once a week (weekly.ts) and keeps its colour.
// seeds: the songs whose radio fills it in, once online.
type Mix = { id: string; name: string; colour: string; about: string; tracks: Track[]; seeds?: Track[]; fill?: () => Promise<Track[]> };
// Your artists, most first, and your songs by each: the ones you play, then the ones with the most songs in your
// library. Hidden songs and blocked artists never count.
type Yours = { name: string; id?: string; tracks: Track[] };
function yourArtists(t: Taste, l: LibraryData) {
  const by = new Map<string, Yours>(), lib = new Map<string, Yours>(), seen = new Set<string>();
  for (const a of t.top) by.set(fold(a.name), { ...a, tracks: a.tracks.filter((x) => !skipped(x)) });
  for (const x of [...l.liked, ...l.playlists.flatMap((p) => p.tracks)]) {
    const a = x.artists[0], k = fold(a?.name);
    if (!a || seen.has(x.id) || skipped(x)) continue;
    seen.add(x.id), lib.set(k, { name: a.name, id: a.id, tracks: [...(lib.get(k)?.tracks ?? []), x] });
  }
  for (const [k, a] of [...lib].sort((a, b) => b[1].tracks.length - a[1].tracks.length)) {
    const had = by.get(k);
    by.set(k, had ? { ...had, tracks: [...new Map([...had.tracks, ...a.tracks].map((x) => [x.id, x])).values()] } : a);
  }
  return [...by.values()].filter((a) => a.tracks.length);
}
function madeMixes(t: Taste, l: LibraryData): Mix[] {
  const yours = yourArtists(t, l), liked = l.liked.filter((x) => !skipped(x)), year = Date.now() - 365 * 864e5;
  // Each Daily Mix is one of your artists and up to four more in their genre, as Spotify's are.
  const used = new Set<Yours>(), daily: Mix[] = [];
  for (const a of yours) {
    if (daily.length === 6 || used.has(a) || a.tracks.length < 3) continue;
    const g = genresOf(a.name)[0], group = [a, ...(g ? yours.filter((b) => b !== a && !used.has(b) && genresOf(b.name)[0] === g).slice(0, 4) : [])];
    group.forEach((b) => used.add(b));
    const tracks = shuffled(group.flatMap((b) => b.tracks.slice(0, 12)), `daily-${fold(a.name)}`).slice(0, 30), i = daily.length;
    daily.push({ id: `daily-${i + 1}`, name: `Daily Mix ${i + 1}`, colour: ["lilac", "lime", "sky", "bubblegum", "butter", "cobalt"][i], about: `${group.slice(0, 3).map((b) => b.name).join(", ")} and more: your favourites, with new finds in between. New every Monday.`, tracks, seeds: group.slice(0, 2).map((b) => b.tracks[0]) });
  }
  const old = liked.filter((x) => (x.at ?? 0) < year), capsule = (old.length >= 10 ? old : liked.slice(-Math.ceil(liked.length / 3))).filter((x) => !t.played.has(x.id));
  const mixes: Mix[] = [
    ...daily,
    { id: "discover", name: "Discover Weekly", colour: "butter", about: "Songs you’ve never played, picked from the ones you love. New every Monday.", tracks: [], seeds: (t.repeat.length ? t.repeat : yours.map((a) => a.tracks[0])).slice(0, 3) },
    // Like old Mixtape's: a few songs off each of their newest records, newest first.
    { id: "radar", name: "Release Radar", colour: "tomato", about: "New music from the artists you play. Fresh every Friday.", tracks: [], fill: () => releasesFor(t).then((rs) => Promise.all(rs.slice(0, 8).map((r) => collection(r.id).then((c) => c.tracks.slice(0, 3), () => [] as Track[])))).then((l) => l.flat()) },
    // Your newest likes top it up, so it's there before you've played much.
    { id: "repeat", name: "On Repeat", colour: "bubblegum", about: "The songs you can’t stop playing, and your newest loves. New every Monday.", tracks: [...new Map([...t.repeat.filter((x) => !skipped(x)), ...liked].map((x) => [x.id, x])).values()].slice(0, 30) },
    // Liked over a year ago (or the oldest third of your likes) and not played in three months.
    { id: "capsule", name: "Time Capsule", colour: "cobalt", about: "Songs you loved a while back. A different few every Monday.", tracks: shuffled(capsule, "capsule").slice(0, 30) },
  ];
  // A mix needs ten songs, like old Mixtape's made lists, or something to fill it with.
  return yours.length ? mixes.filter((m) => m.tracks.length >= 10 || m.seeds?.length || m.fill) : [];
}
// Old Mixtape's "Made by Mixtape" smart playlists, kept up as you play. Each needs ten songs to show.
// ponytail: this device's plays only, until plays sync (1.2).
function smartMixes(t: Taste, liked: Track[]): Mix[] {
  const yours = new Set(t.top.map((a) => fold(a.name)));
  return [
    { id: "most", name: "Most Played", colour: "lime", about: "Your 25 most played songs of the last three months.", tracks: t.most },
    { id: "gems", name: "Hidden Gems", colour: "lilac", about: "Liked songs by artists you rarely play, that you haven’t played in three months.", tracks: liked.filter((x) => !t.played.has(x.id) && !yours.has(fold(x.artists[0]?.name))).slice(0, 50) },
    { id: "forgotten", name: "Forgotten Favourites", colour: "butter", about: "Liked songs you haven’t played in two months, a new handful every Monday.", tracks: shuffled(liked.filter((x) => !t.recent.has(x.id)), "forgotten").slice(0, 50) },
    { id: "deal", name: "Weekly Deal", colour: "tomato", about: "Your most played songs of the last seven days.", tracks: t.weekMost },
  ].filter((m) => m.tracks.length >= 10);
}
// Home's genre shelf: a mix per genre with 15 or more of your songs, biggest first, in a new order each week.
function genreMixes(t: Taste, l: LibraryData): Mix[] {
  const by = new Map<string, Track[]>();
  for (const a of yourArtists(t, l)) { const g = genresOf(a.name)[0]; if (g) by.set(g, [...(by.get(g) ?? []), ...a.tracks]); }
  return [...by].filter(([, x]) => x.length >= 15).sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([g, x], i): Mix => ({ id: `genre-${fold(g).replace(/\W+/g, "-")}`, name: g, colour: ["sky", "bubblegum", "lime", "butter", "lilac", "tomato"][i], about: `The ${g} in your library, in a new order every Monday.`, tracks: shuffled(x, `genre-${g}`).slice(0, 50) }));
}
// The genre you play most, by your top artists' genres, and the songs of yours in it (Radios uses it).
type Genre = { name: string; tracks: Track[] };
const genreFor = (t: Taste) => Promise.all(t.top.slice(0, 8).map((a) => genreOf(a.name))).then((gs): Genre | undefined => {
  const by = new Map<string, Taste["top"]>();
  gs.forEach((g, i) => g && by.set(g, [...(by.get(g) ?? []), t.top[i]]));
  const [name, artists] = [...by].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  if (!name || artists.length < 2) return undefined;
  const tracks = artists.flatMap((a) => a.tracks.slice(0, 8).map((x, i) => [i, x] as const)).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  return { name: name.replace("Hip-Hop/Rap", "Hip-Hop"), tracks: tracks.slice(0, 20) };
});
let genre: Promise<Genre | undefined> | undefined;
function useMixes() {
  const l = useLibrary(), t = useAsync(readTaste, []).data, tags = useGenres((s) => s.artists);
  // Your artists' genres are looked up in the background, and the mixes are made again as they come in.
  useEffect(() => void (t && learn(yourArtists(t, l).slice(0, 60).map((a) => a.name))), [t, l.liked, l.playlists]);
  return useMemo(() => t && { taste: t, mixes: madeMixes(t, l), smart: smartMixes(t, l.liked), genres: genreMixes(t, l) }, [t, l.liked, l.playlists, l.hidden, l.blocked, tags]);
}
// A mix as made this week: the copy kept for the week if there is one, else made now (with its radio songs, once
// online) and kept. Discover is only radio songs; the others take turns with yours. A song you hide or an artist you
// block mid-week drops out at once.
const filled = new Map<string, Promise<Track[]>>();
// Another account (or none): nothing Home made from the last one's plays, or its searches, carries over.
useAccount.subscribe((s, p) => void (s.user?.id !== p.user?.id && ((taste = genre = radar = undefined), filled.clear(), kept.clear())));
// A mix that came in from another computer replaces this one's.
useWeekly.subscribe((s, p) => Object.keys(s.mixes).forEach((id) => s.mixes[id] !== p.mixes[id] && filled.delete(id)));
const withRadio = (m: Mix, t: Taste) => Promise.all(m.seeds!.map((s) => youtubeId(s).then(radio).catch(() => [] as Track[]))).then((lists) => {
  if (!lists.some((l) => l.length)) return []; // offline or failed: try again next time
  const seen = new Set([...m.tracks.map((x) => x.id), ...(m.id === "discover" ? [...t.played, ...useLibrary.getState().liked.map((x) => x.id)].flatMap((id) => [id, known(id) ?? id]) : [])]); // an imported song's YouTube one too
  const fresh = lists.flatMap((l) => l.map((x, i) => [i, x] as const)).sort((a, b) => a[0] - b[0]).flatMap(([, x]) => (seen.has(x.id) || skipped(x) ? [] : (seen.add(x.id), [x])));
  return m.id === "discover" ? fresh.slice(0, 30) : [...m.tracks.flatMap((x, i) => (fresh[i] ? [x, fresh[i]] : [x])), ...fresh.slice(m.tracks.length)].slice(0, 40);
});
function fillMix(m: Mix, t: Taste) {
  let p = WEEKLY.test(m.id) ? filled.get(m.id) : Promise.resolve(m.tracks); // the others are kept up as you play
  if (!p) filled.set(m.id, (p = weeklyReady.then(() => {
    const week = weekOf(m.id), had = useWeekly.getState().mixes[m.id];
    if (had?.week === week) return had.tracks;
    return (m.fill ? m.fill() : m.seeds?.length ? withRadio(m, t) : Promise.resolve(m.tracks)).then((l) => (l.length ? keepWeek(m.id, week, l) : filled.delete(m.id), l.length ? l : m.tracks));
  })));
  // One song once: a radio find can be the same song as one of yours under another id (Spotify's and YouTube's).
  return p.then((l) => { const lib = libById(), seen = new Set<string>(); return l.filter((x) => !skipped(x) && !seen.has(songOf(x)) && !!seen.add(songOf(x))).map((x) => asNow(x, lib)); });
}
// done: the fill came back (empty, if YouTube Music didn't answer). again: bump it to try again.
function useMixFill(m?: Mix, t?: Taste, again = 0) {
  const online = useOnline(), had = useWeekly((s) => m && s.mixes[m.id]), files = useLocal((s) => s.files), edits = useLocal((s) => s.edits), r = useAsync(() => (m && t ? fillMix(m, t) : undefined), [m, t, online, again, had, files, edits]); // an edited song shows at once
  return { tracks: r.data ?? m?.tracks ?? [], done: !r.loading && (!!r.data || !!r.error) };
}
const useMixTracks = (m?: Mix, t?: Taste) => useMixFill(m, t).tracks;
// What a mix's page says while it's filling, past the first few seconds.
const MIX_SAYS: Record<string, string[]> = {
  radar: ["Checking your artists for new drops…", "Unboxing their newest releases…"],
  discover: ["Digging past what you already know…", "Hunting for your next favourite…"],
};
const mixFrom = (id: string) => `mix:${id}`;
const mixNames: Record<string, string> = {}; // for "Pick up where you left off"

// Bars that breathe while hovered (in a .group), or while what they stand for is playing (index.css .wave).
function Wave({ from, move, children }: { from?: string; move?: string; children: ReactNode }) {
  const on = useStore((s) => !!from && s.source === from && s.index >= 0), paused = useSyncExternalStore(subscribeAudio, () => audio.paused);
  return <g className="wave" style={{ "--n": Children.count(children) } as CSSProperties} data-move={move} data-on={(on && !paused) || undefined}>{children}</g>;
}

// A mix's made cover, as the Design Language's: black bars on the mix's colour, centred like the logo's, one per
// song and as tall as it is long next to the others, and the name in the bottom-left corner. Before it has songs, a set shape.
// How each made cover's bars move (index.css .wave). On Repeat and anything unnamed keep the travelling wave.
const MOVES: Record<string, string> = { radar: "sweep", genre: "kick", discover: "spark", forgotten: "fade", capsule: "fade" }, ARTIST_MOVES: Record<string, string> = { lilac: "close", lime: "run", sky: "weave" };
const SHAPE = [14, 24, 34, 20, 38, 26, 16, 30, 12];
// The weekly mixes (and playlists saved from them) are Spotify's tiles instead: the mix's top artwork, with its name on a band of its colour.
const WEEKLY = /^(daily-\d|discover|radar|repeat|capsule)$/, SMART = /^(most|gems|forgotten|deal)$/;
function MixCover({ m, tracks, shape = SHAPE, from = mixFrom(m.id), no }: { m: Mix; tracks: Track[]; shape?: number[]; from?: string; no?: number }) {
  const top = WEEKLY.test(m.id) && tracks.find((x) => x.thumb)?.thumb, num = no !== undefined && <span className="ns-num">{String(no + 1).padStart(2, "0")}</span>; // Nonchalant: its place on its shelf (index.css .ns-num)
  // The mix's lead artist's photo (its first song's artist), for the Lens cover below.
  const lead = top ? tracks.find((x) => x.artists[0])?.artists[0] : undefined, online = useOnline();
  const photo = useAsync(() => (lead && online ? (lead.id?.startsWith("UC") ? Promise.resolve(lead.id) : artistByName(lead.name)).then((id) => (id ? loadArtist(id, lead.name).page.then((p) => p.banner) : undefined)) : undefined), [lead?.name, online]).data;
  const x = useAsync(() => (photo ? subjectX(photo) : undefined), [photo]).data;
  if (useSettings((s) => s.look) === "nonchalant") return <NsCover id={m.id} name={m.name} colour={m.colour} src={top ? art(top, 600) : undefined} from={from} num={num} />;
  // Lens (the mix covers sketch's B): the face sharp in the middle, melting into blur at the edges, the mix's colour a dot top left.
  const src = photo ? art(photo, 600) : top && art(top, 600), pos = `${(x ?? 0.5) * 100}% 30%`;
  if (src) return (
    <div style={{ "--c": `var(--color-${m.colour})` } as CSSProperties} className="@container relative size-full overflow-hidden bg-disc text-white">
      <img src={src} alt="" style={{ objectPosition: pos }} className="absolute inset-0 size-full scale-125 object-cover blur-[14px] saturate-[1.6] brightness-90" />
      <img src={src} alt="" style={{ objectPosition: pos }} className="lens absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-linear-to-t from-black/65 to-transparent to-50%" />
      <i className="absolute top-[7%] left-[7%] size-[6cqw] rounded-full bg-(--c) shadow-[0_0_0_1.2cqw_rgb(255_255_255/0.2)] @max-[80px]:hidden" />
      {num}
      <span className="cover-name absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-2 py-[0.15em] font-display text-[13cqw] @max-[80px]:text-[17cqw] leading-[0.9] font-extrabold tracking-[-0.02em] [font-stretch:75%]">{m.name}</span>
    </div>
  );
  const list = tracks.slice(0, 9).map((x) => secs(x.duration)), lo = Math.min(...list), hi = Math.max(...list);
  const h = list.length >= 5 ? list.map((s) => 12 + 28 * ((s - lo) / (hi - lo || 1))) : shape, x0 = 50 - (h.length * 8.2 - 3.2) / 2;
  return (
    <div style={{ background: `var(--color-${m.colour})` }} className="@container relative size-full text-on-colour">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full @max-[80px]:translate-y-[3%] @max-[80px]:scale-[1.2]" aria-hidden>
        <Wave from={from} move={m.id.startsWith("artist-") ? ARTIST_MOVES[m.colour] : MOVES[m.id.replace(/-.*/, "")]}>{h.map((y, i) => <rect key={i} style={{ "--i": i, "--d": Math.abs(i - (h.length - 1) / 2), "--r": (i * 5 % 9) / 9 } as CSSProperties} x={x0 + i * 8.2} y={36 - y / 2} width={5} height={y} rx={2.5} fill="currentColor" />)}</Wave>
      </svg>
      {/* In the sidebar's small cover the name and the wave grow, so they still read. */}
      {num}
      {SMART.test(m.id) && <Sparkle aria-label="Smart playlist" className="ns-spark absolute top-[8%] left-[9%] size-[9cqw] fill-current @max-[80px]:hidden" />}
      <span className="cover-name absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-3 py-[0.15em] font-display text-[13cqw] @max-[80px]:text-[20cqw] leading-[0.9] font-extrabold tracking-[-0.02em] text-balance [font-stretch:75%]">{m.name}</span>
    </div>
  );
}

// Nonchalant's made cover (the sketch's E+ and T2): fine bars from the picture (or the name's cloud of light) in its colour,
// its number in mono in the corner and its name in wide type fading from white into its colour (index.css .ns-cover).
function NsCover({ id, name, colour, src, at, from, num }: { id: string; name: string; colour: string; src?: string; at?: number; from?: string; num?: ReactNode }) {
  return (
    <div style={{ "--c": `var(--color-${colour})`, "--n": Math.max(1, ...name.split(" ").map((w) => w.length)) } as CSSProperties} className="ns-cover @container relative size-full">
      <Bars src={src} name={id} colour={colour} from={from} at={at} />
      {num}
      {name && <span className="cover-name">{name}</span>}
    </div>
  );
}

// A mix on Home: its cover opens it, the orange button plays it (Pause, once it's playing), and under it, who's in it.
function MixCard({ m, t, no }: { m: Mix; t: Taste; no?: number }) {
  const tracks = useMixTracks(m, t), from = mixFrom(m.id), ns = useSettings((s) => s.look) === "nonchalant";
  const here = useStore((s) => s.source === from && s.index >= 0), paused = useSyncExternalStore(subscribeAudio, () => audio.paused);
  const who = [...new Set(tracks.map((x) => x.artists[0]?.name).filter(Boolean))];
  mixNames[from] = m.name;
  const start = () => (here ? toggle() : void fillMix(m, t).then((l) => (l.length ? playList(l, from) : notify({ warn: true, text: "Go online to fill this mix" }))));
  return (
    <div onContextMenu={(e) => (e.preventDefault(), popup([{ text: "Play", icon: Play, action: start }, radioItem(tracks, from), { item: "Separator" }, { text: "Remove from Home", icon: EyeOff, action: () => hideFromHome(from, m.name) }]))} className="group relative grid content-start gap-2.5">
      <button onClick={() => open({ name: "mix", id: m.id })} aria-label={`Open ${m.name}`} className="hit" />
      <div className="pointer-events-none relative aspect-square overflow-hidden rounded-xl [&_.cover-name]:right-[28%] transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
        <MixCover m={m} tracks={tracks} no={no} />
        <button onClick={start} aria-label={here && !paused ? `Pause ${m.name}` : `Play ${m.name}`} style={ns ? { background: `var(--color-${m.colour})` } : undefined} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full bg-brand ${ns ? "text-on-colour" : "text-white"} shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
        {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
      <span className="pointer-events-none line-clamp-2 text-[15px] leading-snug font-medium tracking-[-0.005em] text-pretty text-ink/65">{who.length ? `${who.slice(0, 3).join(", ")}${who.length > 3 ? " and more" : ""}` : "New to you"}</span>
    </div>
  );
}

// A mix or radio kept in your Library, as Spotify's: a saved mix follows the live one (FollowMix), a saved radio keeps
// the songs it had (a radio is new every time). The playlist remembers where it came from; once kept, the ✓ opens it.
const useMade = (from: string) => useLibrary((l) => l.playlists.filter((p) => p.made === from).pop()?.id);
const keepMade = (from: string, name: string, tracks: Track[], look: Playlist["look"]) => {
  const id = useLibrary.getState().playlists.filter((p) => p.made === from).pop()?.id;
  return id ? open({ name: "playlist", id }) : void newPlaylist(tracks, undefined, name, undefined, from, look);
};
function SaveMade({ from, name, tracks, look }: { from: string; name: string; tracks: Track[]; look: Playlist["look"] }) {
  const kept = !!useMade(from), label = kept ? "Open Saved Playlist" : "Save as Playlist";
  return (
    <button onClick={() => keepMade(from, name, tracks, look)} disabled={!tracks.length} aria-pressed={kept} aria-label={label} title={label} className={ghost}>
      <Ring on={kept}>{kept ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.6} />}</Ring>
    </button>
  );
}

// A saved mix brings its songs up to date with the live mix while you look at it or the mix. Offline it stays as it
// was, since the mix then lacks its radio songs. A mix that's gone (an artist you stopped playing) keeps its last songs.
// ponytail: it only updates when opened, so the Library's count can be a visit behind; run it on Home's mixes if that shows.
function useFollow(m: Mix | undefined, tracks: Track[], kept?: string) {
  useEffect(() => void (kept && m && navigator.onLine && tracks.length && keepUp(kept, tracks)), [kept, tracks]);
}
function FollowMix({ id, mix }: { id: string; mix: string }) {
  const made = useMixes(), m = [...(made?.mixes ?? []), ...(made?.smart ?? []), ...(made?.genres ?? [])].find((x) => x.id === mix);
  useFollow(m, useMixTracks(m, made?.taste), id);
  return null;
}

// A mix's own page, like Recently Played's.
export function MixPage({ id }: { id: string }) {
  const made = useMixes(), m = [...(made?.mixes ?? []), ...(made?.smart ?? []), ...(made?.genres ?? [])].find((x) => x.id === id);
  const [again, setAgain] = useState(0), { tracks, done } = useMixFill(m, made?.taste, again), from = mixFrom(id);
  const plain = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: a mix's page is a playlist's, with who's in it under the name
  const hidden = useSettings((s) => s.homeHidden), no = m && [made!.mixes.filter((x) => !hidden?.includes(mixFrom(x.id))), made!.smart, made!.genres].find((l) => l.includes(m))?.indexOf(m); // its number on Home
  useFollow(m, tracks, useMade(from));
  // Nonchalant: the room behind the page (App.tsx Room) is the mix's own cover, blown up and blurred, as the sketch has it.
  const top = m && WEEKLY.test(m.id) ? tracks.find((x) => x.thumb)?.thumb : undefined;
  useEffect(() => void (plain && m && stillOf(top && art(top, 600), m.id, m.colour).then((u) => useRooms.setState({ [id]: u }))), [plain, id, m?.id, m?.colour, top]);
  if (!made) return null;
  if (!m) return <Lost title="Nothing here yet" text="This mix is empty for now. Play a few more songs and it comes back." action={findSongs} />;
  const who = [...new Set(tracks.map((x) => x.artists[0]?.name).filter(Boolean))], kind = made.genres.includes(m) ? "Genre Mix" : id.startsWith("daily-") ? "Daily Mix" : "Mix";
  return (
    <Record
      cover={<MixCover m={m} tracks={tracks} no={no} />}
      hue={`var(--color-${m.colour})`}
      name={m.name}
      title={<h1 className="rec-title"><Label title={m.name} /></h1>}
      about={plain ? who.length > 0 && <p className="text-balance text-brand-ink">{who.slice(0, 3).join(", ")}{who.length > 3 && " and more"}</p> : <p className="text-[13px] leading-[1.45] text-pretty text-muted">{m.about}</p>}
      who={<ByMixtape />}
      meta={plain ? <>{kind} · <MadeFor tracks={tracks} /></> : <MadeFor tracks={tracks} />}
      tracks={tracks}
      from={from}
      actions={<><ShuffleButton from={from} icon={24} className={shuffleGhost} /><SaveMade from={from} name={m.name} tracks={tracks} look={{ colour: m.colour }} />{plain && <DownloadButton id={from} about={() => ({ title: m.name, thumb: tracks.find((x) => x.thumb)?.thumb, collection: { title: m.name, by: [], meta: [], tracks } })} tracks={tracks} />}<MoreButton menu={() => popup(listItems(tracks, from))} /></>}
    >
      {tracks.length ? (
        <TrackList tracks={tracks} from={from} numbered />
      ) : done ? (
        <Empty className="mx-3" title="Didn’t come through" text={`${m.name} didn’t load this time.`} action={{ label: "Try Again", run: () => setAgain((n) => n + 1) }} />
      ) : (
        <div className="grid place-items-center py-16"><Waiting size={32} say={MIX_SAYS[id] ?? ["Mixing your favourites with new finds…"]} /></div>
      )}
    </Record>
  );
}

// A shelf that fills one row and shows the rest in place with its heading's ›, only where there's more than a row.
// big: FOUR's bigger cards; lead: a display heading too.
function Shelf({ title, count, big, lead, round, children }: { title: string; count: number; big?: boolean; lead?: boolean; round?: boolean; children: (grid: string) => ReactNode }) {
  const [asked, setMore] = useState(false), home = useContext(Foldable), more = home || asked, cols = big ? [3, 4, 5, 6, 7, 8, 9, 10] : [4, 6, 8, 10, 12, 14, 16, 18]; // Home's shelves show everything
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: every cover on Home is a mix's size, artists (round) stay smaller
  return (
    <section className={`grid ${lead ? "gap-5" : big ? "gap-4" : "gap-3"}`}>
      <ShelfTitle title={title} count={count} big={lead} {...(count > cols[0] && !home && { run: () => setMore(!more), open: more, more: cols.map((n, i) => (count <= n ? STEPS[i] : "")).join(" ") })} />
      {children(more ? (big || (home && ns && !round) ? FOUR_ALL : ALL) : big ? FOUR : SIX)}
    </section>
  );
}

// Back in Rotation: songs you've played more than once, last played first. From Your Shelves: four saved
// albums you haven't played in three months, a different four each day.
function Rotation({ t }: { t: Taste }) {
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: From Your Shelves gets its own row, its covers a mix's size (FOUR shows 3, 4 or 5 of them)
  const saved = useLibrary((s) => s.saved), current = useStore((s) => s.queue[s.index]);
  const shelves = useMemo(() => {
    const day = new Date().toDateString(), daily = (id: string) => [...id + day].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 0);
    const resting = saved.filter((a) => !t.albums.has(a.id));
    return [...(resting.length >= 4 ? resting : saved)].sort((a, b) => daily(a.id) - daily(b.id)).slice(0, ns ? 5 : 4);
  }, [saved, t, ns]);
  const songs = t.rotation.map(([x]) => x);
  if (!songs.length && !shelves.length) return null;
  return (
    <div className={`grid gap-12 @max-4xl:grid-cols-1 ${songs.length && shelves.length && !ns ? "grid-cols-[3fr_2fr]" : ""}`}>
      {songs.length > 0 && (
        <section className="grid content-start gap-4">
          <ShelfTitle title="Back in Rotation" run={() => open({ name: "history" })} />
          <ol className={`-mx-2 grid gap-x-6 gap-y-1 ${shelves.length && !ns ? "grid-cols-2 @max-6xl:grid-cols-1" : "grid-cols-[repeat(auto-fill,minmax(300px,1fr))]"}`}>
            {t.rotation.map(([x, at], i) => (
              <li key={x.id} {...warmSong(x)} onContextMenu={(e) => (e.preventDefault(), trackMenu(x))} className="group relative flex items-center gap-3.5 rounded-xl px-2 py-2 transition-colors hover:bg-ink/[0.04]">
                <button onClick={() => play(songs, i)} aria-label={`Play ${x.title}`} className="hit" />
                <div className="pointer-events-none relative size-13 shrink-0 overflow-hidden rounded-lg bg-disc"><img src={art(x.thumb, 120)} alt="" loading="lazy" className="size-full object-cover" /><CoverPlay /></div>
                <div className="min-w-0 flex-1">
                  <div className={`truncate font-semibold ${current && sameSong(current, x) ? "text-accent" : ""}`}><SongName t={x} /></div>
                  <div className="truncate text-sm text-muted"><Badges t={x} /><Artists list={x.artists} /></div>
                </div>
                <span className="sys shrink-0 text-[13px] text-muted">{ago(at)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {shelves.length > 0 && (
        <section className="grid content-start gap-4">
          <ShelfTitle title="From Your Shelves" run={() => showLibrary("albums")} />
          <Albums items={shelves} className={ns ? FOUR : "grid grid-cols-2 gap-4 @min-[1400px]:grid-cols-4"} />
        </section>
      )}
    </div>
  );
}

// The records by the artists you play most and the ones you follow that came out in the last six weeks,
// newest first, as old Mixtape's radar. YouTube Music only gives a year, so the day comes from Deezer, matched by title;
// one Deezer doesn't know isn't shown. Kept for the visit; an offline try is tried again.
// out: the day it came out; face and artist: its artist's photo and page.
type Release = Album & { out: string; face?: string; artist?: string };
let radar: Promise<Release[]> | undefined;
const bare = (s = "") => fold(s).replace(/\s*[([].*$|\s+-\s+(single|ep)$/i, "").trim();
function releasesFor(t: Taste) {
  const who = [...new Map([...yourArtists(t, useLibrary.getState()).slice(0, 8), ...useLibrary.getState().followed.slice(0, 12)].map((a) => [fold(a.name), a])).values()];
  const from = new Date(Date.now() - 42 * 864e5).toISOString().slice(0, 10), today = new Date().toISOString().slice(0, 10);
  radar ??= Promise.all(who.map((a) => Promise.all([(a.id?.startsWith("UC") ? Promise.resolve(a.id) : artistByName(a.name)).then((id) => (id ? loadArtist(id, a.name).page.then((p) => [...p.singles, ...p.albums].map((x) => ({ ...x, by: x.by ?? p.name, face: p.banner, artist: id }))) : [])), releaseDates(a.name).catch(() => [])]).then(([yt, dz]) => {
    const when = new Map(dz.filter((d) => d.date >= from && d.date <= today).map((d) => [bare(d.title), d.date]));
    return yt.flatMap((x) => (when.has(bare(x.title)) ? [{ ...x, out: when.get(bare(x.title))! }] : []));
  }, () => [] as Release[]))).then((lists) => {
    const out = [...new Map(lists.flat().sort((a, b) => b.out.localeCompare(a.out)).map((a) => [a.id, a])).values()];
    if (!out.length) radar = undefined;
    return out;
  });
  return radar;
}

// Old Mixtape's release alerts (InviteNotifier.checkNewReleases): at most every 20 hours, records out in the last
// seven days by artists you follow. The first check on this computer only learns what's out; each one sends three at most.
// ponytail: releasesFor looks at the first 12 you follow; page through the rest if people follow more.
export async function watchReleases() {
  const { releaseAlerts, releasesSeen: was } = useSettings.getState(), follow = new Set(useLibrary.getState().followed.map((a) => fold(a.name)));
  if (!releaseAlerts || !follow.size || !navigator.onLine || Date.now() - (was?.at ?? 0) < 20 * 36e5) return;
  useSettings.setState({ releasesSeen: { ...was, at: Date.now() } });
  radar = undefined;
  const week = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), out = (await releasesFor(await readTaste())).filter((r) => r.out >= week && follow.has(fold(r.by)));
  if (!out.length) return; // offline or nothing out: the next check still only learns if this was the first
  const fresh = out.filter((r) => !was?.ids?.includes(r.id));
  useSettings.setState({ releasesSeen: { at: Date.now(), ids: [...(was?.ids ?? []), ...fresh.map((r) => r.id)].slice(-200) } });
  if (was?.ids && fresh.length) void tell(fresh.slice(0, 3));
}
// Desktop: Mixtape's own card at the top right (alert.tsx), one after another, which needs no permission. The web: the browser's notifications.
const allowAlerts = async () => canHaveFiles || ("Notification" in window && (await Notification.requestPermission()) === "granted");
async function tell(rs: Release[]) {
  if (!canHaveFiles) return void (Notification.permission === "granted" && rs.forEach((r) => (new Notification(`New from ${r.by}`, { body: r.title, icon: art(r.thumb, 300) }).onclick = () => (focus(), open({ name: "collection", id: r.id })))));
  const cards: Card[] = await Promise.all(rs.map(async (r) => ({ id: r.id, title: r.title, by: r.by, kind: r.kind, out: r.out, thumb: art(r.thumb, 300), wash: await hueOf(art(r.thumb, 64) ?? ""), calm: calm() })));
  if (await WebviewWindow.getByLabel("alert")) return void emitTo("alert", "cards", cards);
  new WebviewWindow("alert", { url: `/#${encodeURIComponent(JSON.stringify(cards))}`, title: "Mixtape", width: 384, height: 116, resizable: false, decorations: false, transparent: true, shadow: true, alwaysOnTop: true, skipTaskbar: true, visibleOnAllWorkspaces: true, acceptFirstMouse: true, visible: false, focus: false }); // alert.tsx shows it once it's a panel
}
if (canHaveFiles) void listen<string>("play-record", (e) => void playCollection(e.payload)); // the card's Play

// Old Mixtape's "New release from": the newest record by an artist you play, bigger than a card, with its day.
function NewRelease({ t }: { t?: Taste }) {
  const online = useOnline(), r = useAsync(() => (online && t ? releasesFor(t) : undefined), [t, online]).data?.[0];
  if (!r) return null;
  return (
    <section className="grid content-start gap-3">
      <ShelfTitle title="New Release From" />
      <div className="grid gap-3">
        <button onClick={() => r.artist && open({ name: "artist", id: r.artist, by: r.by })} className="press flex items-center gap-3 justify-self-start text-[17px] font-semibold">
          <img src={art(r.face, 96)} alt="" className="size-10 rounded-full bg-disc object-cover" />{r.by}
        </button>
        <div className="group relative flex items-center gap-3.5 rounded-2xl bg-ink/[0.05] p-3 transition-colors hover:bg-ink/[0.08]">
          <button onClick={() => open({ name: "collection", id: r.id })} aria-label={`Open ${r.title}`} className="hit" />
          <img src={art(r.thumb, 300)} alt="" className="pointer-events-none size-[112px] shrink-0 rounded-[10px] bg-disc object-cover shadow-[0_3px_14px_rgb(0_0_0/0.18)] transition-shadow group-hover:shadow-[0_7px_28px_rgb(0_0_0/0.32)]" />
          <div className="pointer-events-none grid min-w-0 flex-1 gap-1">
            {r.kind && <span className="text-[11.5px] font-semibold tracking-[0.04em] text-muted uppercase">{r.kind}</span>}
            <b className="line-clamp-2 text-xl leading-tight font-bold tracking-[-0.01em]">{r.title}</b>
            <span className="text-[12px] text-muted">{new Date(`${r.out}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>
          </div>
          <button onClick={() => void playCollection(r.id)} aria-label={`Play ${r.title}`} className="press relative grid size-[42px] shrink-0 place-items-center rounded-full bg-brand text-white shadow-[0_3px_14px_rgb(0_0_0/0.3)]"><Play size={15} className="ml-0.5 fill-current" /></button>
        </div>
      </div>
    </section>
  );
}

// Recently Released, like old Mixtape's: your artists' newest records first, then this week's new ones by
// anyone you play or follow; with none of yours, this week's new releases.
function Released({ t }: { t?: Taste }) {
  const online = useOnline(), followed = useLibrary((s) => s.followed);
  const yours = useAsync(() => (online && t ? releasesFor(t) : undefined), [t, online]).data;
  const week = useAsync(() => (online ? newReleases() : undefined), [online]).data;
  const list = useMemo(() => {
    const names = new Set([...followed.map((a) => fold(a.name)), ...(t?.top.map((a) => fold(a.name)) ?? [])]), by = (a: Album) => fold(a.by).split(/, | & /).some((n) => names.has(n));
    return [...new Map([...(yours ?? []), ...(week?.filter(by) ?? [])].map((a) => [a.id, a])).values()];
  }, [yours, week, followed, t]);
  const shown = list.length ? list : week ?? [], r = useSettings((s) => s.look) === "nonchalant" ? yours?.[0] : undefined;
  if (!shown.length) return null;
  const albums = (className: string) => <Albums items={shown.filter((a) => a.id !== r?.id).slice(0, r ? 14 : 16).map((a) => ({ ...a, year: undefined }))} className={className} />;
  return <Shelf title={list.length ? "Recently Released" : "New Releases"} count={shown.length}>{(grid) => <>{r && <Newest r={r} />}{albums(grid)}</>}</Shelf>;
}

// Nonchalant's New Release From: a banner the width of the row above Recently Released's covers, on the artist's photo,
// with the record's cover in its first column (a mix's size, in line with the covers under it), then its day, name and artist.
function Newest({ r }: { r: Release }) {
  return (
    <div onContextMenu={(e) => (e.preventDefault(), albumMenu(r))} className={`group relative isolate mb-4 overflow-hidden rounded-xl bg-disc text-white ${FOUR_ALL} wide`}>
      <button onClick={() => open({ name: "collection", id: r.id })} aria-label={`Open ${r.title}`} className="hit" />
      {r.face && <img src={art(r.face, 1200)} alt="" className="pointer-events-none absolute inset-0 -z-10 size-full object-cover object-[50%_30%] transition-transform duration-500 ease-(--ease-out) group-hover:scale-[1.03]" />}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-black/90 via-black/60 to-black/15" />
      <img src={art(r.thumb, 600)} alt="" className="pointer-events-none aspect-square w-full object-cover" />
      <div className="pointer-events-none col-[2/-1] flex min-w-0 flex-col py-6 pr-6">
        <span className="font-mono text-[12px] tracking-[0.06em] text-white/70 uppercase">New {r.kind ?? "release"} · {new Date(`${r.out}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
        <b className="mt-auto line-clamp-2 max-w-[18ch] text-[clamp(28px,3.6cqw,52px)] leading-[0.95] font-extrabold tracking-[-0.03em] [font-stretch:87.5%]">{r.title}</b>
        <div className="mt-4 flex items-center gap-4">
          <button onClick={() => r.artist && open({ name: "artist", id: r.artist, by: r.by })} className="press pointer-events-auto relative min-w-0 truncate text-[16px] font-semibold text-white/85 hover:text-white hover:underline">{r.by}</button>
          <button onClick={() => void playCollection(r.id)} aria-label={`Play ${r.title}`} className="press pointer-events-auto relative ml-auto grid size-12 shrink-0 place-items-center rounded-full bg-brand text-white shadow-lg shadow-black/30"><Play size={19} className="ml-0.5 fill-current" /></button>
        </div>
      </div>
    </div>
  );
}

// Artists like one you play most, from their YouTube Music page's "Fans also like", as old Mixtape's "Because you listened to".
function Fans({ name, id }: { name: string; id?: string }) {
  const online = useOnline();
  const fans = useAsync(() => (online ? (id?.startsWith("UC") ? Promise.resolve(id) : artistByName(name)).then((x) => (x ? loadArtist(x, name).page.then((a) => a.fans) : [])) : undefined), [name, id, online]).data;
  if (!fans?.length) return null;
  return <Shelf title={`Because You Listened to ${name}`} count={fans.length} round>{(grid) => <ArtistCards items={fans.slice(0, 16)} className={grid} />}</Shelf>;
}

// Old Mixtape's Recommended Songs: your two top artists' radio, minus what you've played, twelve at a time.
// Refresh rolls the next twelve. Kept for the visit; an offline try is tried again.
const recs = new Map<string, Promise<Track[]>>();
function Recommended({ t }: { t: Taste }) {
  const online = useOnline(), by = t.top.slice(0, 2), key = by.map((a) => a.name).join();
  const list = useAsync(() => {
    if (!online || !by.length) return undefined;
    if (!recs.has(key)) recs.set(key, Promise.all(by.flatMap((a) => a.tracks.slice(0, 2)).map((x) => youtubeId(x).then(radio).catch(() => [] as Track[]))).then((ls) => {
      const seen = new Set(t.played), out = ls.flatMap((l) => l.map((x, i) => [i, x] as const)).sort((a, b) => a[0] - b[0]).flatMap(([, x]) => (seen.has(x.id) || skipped(x) ? [] : (seen.add(x.id), [x])));
      if (!out.length) recs.delete(key);
      return out;
    }));
    return recs.get(key);
  }, [key, online]).data ?? [];
  const [page, setPage] = useState(0), pages = Math.floor(list.length / 12);
  if (!pages) return null;
  const shown = list.slice((page % pages) * 12, (page % pages) * 12 + 12);
  return (
    <section className="grid gap-3">
      <div className="flex items-end justify-between gap-4">
        <div className="grid gap-0.5"><ShelfTitle title="Recommended Songs" /><span className="text-[13px] text-muted">From around {by.map((a) => a.name).join(" and ")}</span></div>
        {pages > 1 && <button onClick={() => setPage(page + 1)} aria-label="Refresh" title="Show Others" className={round2}><RefreshCw size={16} /></button>}
      </div>
      <TrackGrid tracks={shown} wrap={2} />
    </section>
  );
}

// Radios, like old Mixtape's: one from what's trending, your genre's, and each of your top three artists'.
function Radios({ t }: { t: Taste }) {
  const trending = useCharts("ZZ")?.[0]?.tracks, g = useAsync(() => (genre ??= genreFor(t)), [t]).data;
  const list: [string, Track[], { name: string; id?: string }?][] = [...(trending?.length ? [["Trending Radio", trending] as [string, Track[]]] : []), ...(g ? [[`${g.name} Radio`, g.tracks] as [string, Track[]]] : []), ...t.top.filter((a) => a.tracks.length).slice(0, 3).map((a): [string, Track[], { name: string; id?: string }] => [`${a.name} Radio`, a.tracks, a])];
  const hidden = useSettings((s) => s.homeHidden), shown = list.filter(([name]) => !hidden?.includes(`radio:${name.replace(/ Radio$/, "")}`));
  if (!useOnline() || list.length < 2 || !shown.length) return null;
  return <Shelf title="Radios" count={shown.length} big>{(grid) => <div className={grid}>{shown.map(([name, tracks, by], i) => <RadioCard key={name} no={i} name={name} colour={GENRE_FUN[i + 2]} tracks={tracks} by={by} />)}</div>}</Shelf>;
}

// The radios Home showed, by their queue key, for their pages. ponytail: kept for this run only, like the history that opens them.
type RadioInfo = { name: string; colour: string; tracks: Track[]; by?: { name: string; id?: string } };
const radios: Record<string, RadioInfo> = {};
// Opens a radio's page (Home's own, if it showed one by that name).
function tuneIn(name: string, tracks: Track[], by?: { name: string; id?: string }) {
  const id = `radio:${name}`;
  radios[id] ??= { name: `${name} Radio`, colour: GENRE_FUN[name.length % GENRE_FUN.length], tracks, by };
  open({ name: "radio", id });
  return id;
}

// A radio's cover, as the Design Language's: an artist's is their photo, placed on them, with "<name> Radio" over a dark
// fade at the bottom (on Home its name stops short of the corner Play comes up in); one with no photo (trending, a genre, an artist without one) is a made cover in its colour. Bare (its own page, its name under it): the cover alone.
function RadioCover({ r: { name, colour, tracks, by }, bare, no, room }: { r: RadioInfo; bare?: boolean; no?: number; room?: string }) {
  const photo = useAsync(() => (by ? (by.id?.startsWith("UC") ? Promise.resolve(by.id) : artistByName(by.name)).then((id) => (id ? loadArtist(id, by.name).page.then((p) => p.banner) : undefined)) : undefined), [by?.name]).data;
  const x = useAsync(() => (photo ? subjectX(photo) : undefined), [photo]).data;
  const ns = useSettings((s) => s.look) === "nonchalant", num = no !== undefined && <span className="ns-num">{String(no + 1).padStart(2, "0")}</span>; // Nonchalant: its place on Home's shelf, like the mixes
  // On the radio's own page, its cover is the room behind it (App.tsx Room), as a mix's is.
  useEffect(() => void (ns && room && !(photo && x === undefined) && stillOf(photo && art(photo, 600), `radio-${name}`, colour, x).then((u) => useRooms.setState({ [room]: u }))), [ns, room, photo, x, name, colour]);
  if (photo && ns) return <NsCover id={`radio-${name}`} name={bare ? "" : name} colour={colour} src={art(photo, 600)} at={x ?? 0.5} from={`radio:${name.replace(/ Radio$/, "")}`} num={num} />; // Nonchalant: the photo as bars, like the sketch's Daily Mixes
  return photo ? (
    <div className="@container relative size-full bg-disc text-left text-white">
      <img src={art(photo, 600)} alt="" style={{ objectPosition: `${(x ?? 0.5) * 100}% 30%` }} className="absolute inset-0 size-full object-cover" />
      {!bare && <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 via-45% to-transparent" />}
      {!bare && <span className="cover-name absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-3 py-[0.15em] font-display text-[13cqw] leading-[0.9] font-extrabold tracking-[-0.02em] text-balance [font-stretch:75%]">{name}</span>}
    </div>
  ) : <MixCover m={{ id: `radio-${name}`, name: bare ? "" : name, colour, about: "", tracks: [] }} tracks={tracks} no={no} />;
}

// A radio on Home, like a mix: the cover opens its page, the orange button starts it (Pause, once it's playing).
function RadioCard({ no, ...r }: RadioInfo & { no?: number }) {
  const from = `radio:${r.name.replace(/ Radio$/, "")}`; // the queue says "Next from: <name> Radio"
  radios[from] = r;
  const here = useStore((s) => s.source === from && s.index >= 0), paused = useSyncExternalStore(subscribeAudio, () => audio.paused), ns = useSettings((s) => s.look) === "nonchalant";
  const start = () => (here ? toggle() : void radioFrom(r.tracks, from)), kept = useMade(from), look = { colour: r.colour, by: r.by };
  const menu = () => popup([
    { text: here && !paused ? "Pause" : "Play", icon: here && !paused ? Pause : Play, action: start },
    ...(r.by ? [{ text: "Go to Artist", icon: UserRound, action: () => goToArtist(r.by as Artist) }] : []),
    { text: kept ? "Open Saved Playlist" : "Save as Playlist", icon: kept ? ListMusic : Plus, action: () => (kept ? keepMade(from, r.name, [], look) : void radioList(r.tracks).then((l) => l.length && keepMade(from, r.name, l, look))) },
    { item: "Separator" },
    { text: "Remove from Home", icon: EyeOff, action: () => hideFromHome(from, r.name) },
  ]);
  return (
    <div onContextMenu={(e) => (e.preventDefault(), menu())} className="group relative aspect-square">
      <button onClick={() => open({ name: "radio", id: from })} aria-label={`Open ${r.name}`} className="hit" />
      <div className="pointer-events-none relative size-full overflow-hidden rounded-xl [&_.cover-name]:right-[28%] transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
        <RadioCover r={r} no={no} />
        <button onClick={start} aria-label={here && !paused ? `Pause ${r.name}` : `Play ${r.name}`} style={ns ? { background: `var(--color-${r.colour})` } : undefined} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full bg-brand ${ns ? "text-on-colour" : "text-white"} shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
          {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
    </div>
  );
}

// A radio's own page. It never stays the same: while it plays, it's the live queue (what's on and what's next,
// refilled as it goes) with what it already played under Played; otherwise a fresh set each time you open it.
export function RadioPage({ id }: { id: string }) {
  const here = useStore((s) => s.source === id && s.index >= 0), queue = useStore((s) => s.queue), index = useStore((s) => s.index);
  // After a relaunch only the queue knows the radio that's playing.
  const r = radios[id] ?? (here ? (radios[id] = { name: `${id.slice(6)} Radio`, colour: GENRE_FUN[id.length % GENRE_FUN.length], tracks: queue }) : undefined);
  const fresh = useAsync(() => (r && !here ? radioList(r.tracks) : Promise.resolve([])), [id, here]).data;
  const [query, setQuery] = useState(""), q = query.trim(), kept = useMade(id);
  if (!r) return null;
  const tracks = here ? queue.slice(index) : fresh ?? [], trail = here ? queue.slice(0, index).reverse() : [], all = [...trail.slice().reverse(), ...tracks];
  const find = (list: Track[]) => (q ? list.filter((t) => matches(t, q)) : list), shown = find(tracks), played = find(trail);
  const who = [...new Map(r.tracks.flatMap((x) => x.artists.slice(0, 1)).map((a) => [a.name, a])).values()].slice(0, 3);
  return (
    <Record
      cover={<RadioCover r={r} bare room={id} />}
      name={r.name}
      title={<h1 className="rec-title"><Label title={r.name} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">Songs like {who.length ? <span className="font-semibold text-ink/90 [&_[role=link]]:underline [&_[role=link]]:decoration-ink/30 [&_[role=link]]:underline-offset-2 [&_[role=link]:hover]:decoration-current"><Artists list={who} /></span> : "these"}. It keeps going, and it's new every time you start it.</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={all} meta={here ? "Playing now" : tracks.length ? undefined : "Tuning in…"} />}
      tracks={tracks}
      from={id}
      actions={
        <>
          <ShuffleButton from={id} icon={24} className={shuffleGhost} />
          <SaveMade from={id} name={r.name} tracks={all} look={{ colour: r.colour, by: r.by }} />
          <DownloadButton id={id} about={() => ({ title: r.name, thumb: all[0]?.thumb, collection: { title: r.name, by: [], meta: [], tracks: all } })} tracks={all} />
          <MoreButton menu={() => popup([{ text: "Play Next", icon: ListStart, action: () => enqueue(tracks, true) }, { text: "Add to Queue", icon: ListEnd, action: () => enqueue(tracks, false) }, { item: "Separator" }, toPlaylist(all), { text: kept ? "Open Saved Playlist" : "Save as Playlist", icon: kept ? ListMusic : Plus, action: () => keepMade(id, r.name, all, { colour: r.colour, by: r.by }) }])} />
        </>
      }
      tools={all.length > 5 && <PlaylistSearch value={query} onChange={setQuery} label="Search in Radio" />}
    >
      {tracks.length ? (shown.length || played.length ? shown.length > 0 && <TrackList tracks={shown} from={id} /> : <Empty className="mx-3" title="No matches" text={`No songs match “${q}”.`} />) : fresh ? <Empty className="mx-3" title="No radio for this one" text="Try starting one from another song." /> : <div className="grid place-items-center py-16"><Waiting size={32} say={[`Tuning in to ${r.name}…`, "Picking songs with the same energy…"]} /></div>}
      {played.length > 0 && <><h3 className="mt-8 mb-2 px-2 text-[20px] font-bold">Played</h3><TrackList tracks={played} from={id} onPlay={(i) => play(played, i, id)} header={false} /></>}
    </Record>
  );
}

// Nonstop: pick a mood and it plays until you stop it. The dial is how much of it is new to you.
const MOODS = [["Late night", "Slow and warm", "lilac", "late night slow songs"], ["Morning", "Light and easy", "butter", "easy morning acoustic songs"], ["Focus", "No words, no fuss", "sky", "instrumental focus music"], ["Run", "Fast, then faster", "tomato", "running workout songs"], ["Sunday", "Windows down", "lime", "sunday drive feel good songs"], ["Loud", "Turn it up", "bubblegum", "loud rock anthems"], ["Rain", "Grey and cosy", "cobalt", "rainy day cosy songs"]] as const;
const dialWord = (d: number) => (d < 0.17 ? "familiar" : d > 0.67 ? "new" : "mix");
const DIALS = { familiar: 0, mix: 1 / 3, new: 1 };
const dialSays = (d: number) => (d < 0.05 ? "All yours" : d > 0.95 ? "All new" : d <= 0.5 ? `1 in ${Math.round(1 / d)} new` : `${Math.round(1 / (1 - d)) - 1} in ${Math.round(1 / (1 - d))} new`);
// Starting one shows on the tile it came from until it plays.
const useTuning = createStore<{ name?: string }>(() => ({}));
const tuneTo = (name: string, run: () => Promise<unknown>) => (useTuning.setState({ name }), void run().finally(() => useTuning.setState({ name: undefined })));
const fromSong = (t: Track) => tuneTo(`From ${t.title}`, () => startStation(`From ${t.title}`, FUN[funAt(t.id)], `Songs like ${t.title}`, [t]));

export function NonstopPage() {
  const ns = useSettings((s) => s.look) === "nonchalant", { stations, found, dial } = useNonstop(), st = usePlaying(), tuning = useTuning((s) => s.name);
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), { paused } = useAudio(), now = queue[index];
  const pick = (w: keyof typeof DIALS) => { useNonstop.setState({ dial: DIALS[w] }); if (st) setDial(st.id, DIALS[w]), void restation(st.id); };
  // Modern: laid out as Your Mixes, a title then shelves of mix-sized covers; each station's dial lives on its own page.
  if (ns) return (
    <div className="@container animate-enter ns-page grid gap-8 px-8 pt-14 pb-10">
      <div className="ns-hero grid"><h1 className="text-display">Play <em>Nonstop</em></h1><p>Pick a mood. It plays until you stop it.</p></div>
      <section className="grid gap-4">
        <ShelfTitle title="Moods" count={MOODS.length + 1} />
        <div className={FOUR_ALL}>
          {[...MOODS, ["This song", now ? `Start from ${now.title}` : "Start from anything", now ? FUN[funAt(now.id)] : "lilac", ""] as const].map(([name, sub, colour, q], i) => {
            // This song stands for the song station playing, so opening it goes to that station, not a new one from whatever song it's on now.
            const on = q ? st?.name === name : !!st?.name.startsWith("From "), seeds = q || (now && [now]);
            const make = () => (q ? makeStation(name, colour, sub, q) : makeStation(`From ${now!.title}`, colour, `Songs like ${now!.title}`, [now!]));
            const onOpen = on ? () => open({ name: "station", id: st!.id }) : seeds ? () => tuneTo(name, () => make().then((id) => id && open({ name: "station", id }))) : () => go("search");
            const onPlay = on ? toggle : q ? () => tuneTo(name, () => startStation(name, colour, sub, q)) : now ? () => fromSong(now) : () => go("search");
            return <NsTile key={name} no={i} id={`mood-${name}`} name={name} colour={colour} sub={tuning === name || (!q && !!tuning?.startsWith("From ")) ? "Tuning in…" : on ? "Playing" : sub} here={on} paused={paused} onOpen={onOpen} onPlay={onPlay} />;
          })}
        </div>
      </section>
      {stations.length > 0 && <Shelf title="Your stations" count={stations.length} big>{(grid) => <div className={grid}>{stations.map((s, i) => (
        <NsTile key={s.id} no={i} id={s.id} from={`nonstop:${s.id}`} name={s.name} colour={s.colour} sub={st?.id === s.id ? "Playing" : s.about} here={st?.id === s.id} paused={paused} onOpen={() => open({ name: "station", id: s.id })} onPlay={st?.id === s.id ? toggle : () => void playStation(s.id)}
          onMenu={() => popup([{ text: "Play", icon: Play, action: () => void playStation(s.id) }, { item: "Separator" }, { text: "Remove Station", icon: Trash2, action: () => warn(`Remove ${s.name}?`, "Remove", () => removeStation(s.id), "Its dial, seeds and the songs found on it go.") }])} />
      ))}</div>}</Shelf>}
      {found.length > 0 && (
        <section className="grid gap-3">
          <ShelfTitle title="Found on Nonstop" count={found.length} />
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[760px]:grid-cols-2">
            {found.map((f, i) => (
              <div key={f.t.id} onDoubleClick={() => play(found.map((x) => x.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(f.t, undefined, [{ text: "Remove from Found on Nonstop", icon: X, action: () => unfind(f.t.id) }]))} className="group flex items-center gap-3 rounded-lg p-1.5 text-left hover:bg-(--ns-raise)">
                <Thumb t={f.t} />
                <span className="grid min-w-0 flex-1"><b className="truncate text-[14px] font-semibold">{f.t.title}</b><span className="truncate text-[13px] text-muted">{f.t.artists.map((a) => a.name).join(", ")} · on {stations.find((s) => s.id === f.on)?.name ?? "a station"}</span></span>
                <button onClick={() => unfind(f.t.id)} aria-label={`Remove ${f.t.title} from Found on Nonstop`} title="Remove" className="press grid size-8 shrink-0 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"><X size={16} /></button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <div className={ns ? "ns-hero grid" : "flex items-end justify-between gap-6"}>
        {ns ? <h1 className="text-display">Play <em>nonstop</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">Nonstop</h1>}
        {ns && <p>Pick a mood. It plays until you stop it.</p>}
        <div className={ns ? "ns-acts" : "mb-2"}><Segments label="How much is new" tabs value={dialWord(st?.dial ?? dial)} options={[["familiar", "Familiar"], ["mix", "Mix"], ["new", "New"]]} onPick={pick} /></div>
      </div>
      {st && (
        <div role="link" tabIndex={0} onClick={() => open({ name: "station", id: st.id })} onKeyDown={(e) => e.key === "Enter" && open({ name: "station", id: st.id })} style={ns ? undefined : { background: `var(--color-${st.colour})` }} className={`press group relative isolate grid h-52 cursor-pointer content-between overflow-hidden rounded-2xl px-8 py-6 ${ns ? "text-white shadow-[inset_0_0_0_1px_var(--ns-ring)] [text-shadow:0_1px_16px_rgb(0_0_0/0.5)]" : "text-on-colour"}`}>
          {ns ? <span className="absolute inset-0 -z-10"><Bars name={st.id} colour={st.colour} from={`nonstop:${st.id}`} /><span className="absolute inset-0 bg-linear-to-r from-black/60 to-transparent" /></span> : <Mark size={220} className="absolute -right-6 -bottom-16 -z-10 rotate-[-14deg] fill-on-colour opacity-15" />}
          <span className={ns ? "ns-kick text-white/70!" : "text-[13px] font-semibold opacity-70"}>Playing</span>
          <div className="grid gap-2"><h2 className={`font-display text-[clamp(40px,7cqw,64px)]! leading-[0.9]! font-extrabold ${ns ? "tracking-[-0.04em]!" : "tracking-[-0.03em] [font-stretch:75%]"}`}>{st.name}</h2><p className={ns ? "text-[13px] font-medium text-white/75" : "text-[13px] font-semibold opacity-75"}>{st.about} · {plural(index + 1, "song")} so far · {dialSays(st.dial)}</p></div>
          <button onClick={(e) => (e.stopPropagation(), toggle())} aria-label={paused ? "Play" : "Pause"} className={`press absolute bottom-6 right-8 grid size-14 place-items-center rounded-full ${ns ? "bg-(--ns-a) text-[#0d0d0f]" : "bg-on-colour text-white"}`}>{paused ? <Play size={24} className="ml-0.5 fill-current" /> : <Pause size={24} className="fill-current" />}</button>
          <span className="absolute top-6 right-8 grid justify-items-end gap-2"><span className="flex">{queue.slice(index + 1, index + 4).map((t, i) => <img key={i} src={art(t.thumb, 96)} alt="" className={`-ml-3 size-10 rounded-md bg-disc object-cover ${ns ? "shadow-[0_0_0_2px_#0b0b0c]" : "shadow-[0_0_0_2px_var(--color-on-colour)]"}`} />)}</span><span className={`flex items-center ${ns ? "ns-kick text-white/70!" : "text-[13px] font-semibold"}`}>Up next<ChevronRight size={14} /></span></span>
        </div>
      )}
      <div className="grid grid-cols-4 gap-3 @max-[640px]:grid-cols-2">
        {[...MOODS, ["This song", now ? `Start from ${now.title}` : "Start from anything", "", ""] as const].map(([name, sub, colour, q]) => {
          const on = q ? st?.name === name : !!st?.name.startsWith("From "), busy = tuning === name || (!colour && !!tuning?.startsWith("From "));
          return (
            <button key={name} onClick={() => (on ? open({ name: "station", id: st!.id }) : colour ? tuneTo(name, () => startStation(name, colour, sub, q)) : now ? fromSong(now) : go("search"))} style={colour && !ns ? { background: `var(--color-${colour})` } : undefined} className={`press group relative isolate grid h-24 content-between overflow-hidden rounded-2xl p-4 text-left ${ns ? (colour ? "text-white shadow-[inset_0_0_0_1px_var(--ns-ring)] [text-shadow:0_1px_12px_rgb(0_0_0/0.6)]" : "bg-(--ns-raise) shadow-[inset_0_0_0_1px_var(--ns-ring)]") : colour ? "text-on-colour" : "bg-ink/[0.07]"}`}>
              {ns ? colour && <span className="absolute inset-0 -z-10"><Bars name={`mood-${name}`} colour={colour} /></span> : <Mark size={112} className={`absolute -right-5 -bottom-6 -z-10 rotate-[-14deg] ${colour ? "fill-on-colour opacity-20" : "fill-ink opacity-10"}`} />}
              <b className={`flex items-center gap-2 font-display leading-none font-extrabold ${ns ? "text-[22px] tracking-[-0.04em]" : "text-[28px] tracking-[-0.02em] [font-stretch:75%]"}`}>{name}{on && <Eq paused={paused} />}</b>
              <span className={ns ? `ns-kick truncate ${colour ? "text-white/75!" : ""}` : "truncate text-[12px] font-semibold opacity-70"}>{busy ? "Tuning in…" : sub}</span>
            </button>
          );
        })}
      </div>
      {stations.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">Your stations</h2><p className="text-[13px] text-muted">Every station you start is kept, with its dial and seeds.</p></div>
          <div className="grid grid-cols-4 gap-3 @max-[760px]:grid-cols-2">
            {stations.map((s) => (
              <button key={s.id} onClick={() => open({ name: "station", id: s.id })} onContextMenu={(e) => (e.preventDefault(), popup([{ text: "Play", icon: Play, action: () => void playStation(s.id) }, { item: "Separator" }, { text: "Remove Station", icon: Trash2, action: () => warn(`Remove ${s.name}?`, "Remove", () => removeStation(s.id), "Its dial, seeds and the songs found on it go.") }]))} className={`press group flex items-center gap-3 rounded-xl p-2 text-left ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}>
                {ns ? <span className="relative size-14 shrink-0 overflow-hidden rounded-md"><Bars name={s.id} colour={s.colour} from={`nonstop:${s.id}`} /></span> : <span style={{ background: `var(--color-${s.colour})` }} className="grid size-14 shrink-0 place-items-center rounded-lg"><Endless size={24} className="text-on-colour" /></span>}
                <span className="grid min-w-0"><b className="truncate text-[15px] font-semibold">{s.name}</b><span className={`truncate text-[13px] ${ns && st?.id === s.id ? "text-(--ns-a)" : "text-muted"}`}>{st?.id === s.id ? "Playing" : dialSays(s.dial)}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
      {found.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">Found on Nonstop</h2><p className="text-[13px] text-muted">New songs you liked on a station land here · {found.length} so far</p></div>
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[760px]:grid-cols-2">
            {found.map((f, i) => (
              <button key={f.t.id} onDoubleClick={() => play(found.map((x) => x.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(f.t))} className={`flex items-center gap-3 rounded-lg p-1.5 text-left ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}>
                <img src={art(f.t.thumb, 96)} alt="" loading="lazy" className="size-10 shrink-0 rounded bg-disc object-cover" />
                <span className="grid min-w-0"><b className="truncate text-[14px] font-semibold">{f.t.title}</b><span className="truncate text-[13px] text-muted">{f.t.artists.map((a) => a.name).join(", ")} · on {stations.find((s) => s.id === f.on)?.name ?? "a station"}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// A mood or station in Modern, as a mix on Home: its cover opens it, the button in the corner plays it, under it what it is.
function NsTile({ id, no, name, colour, sub, from, here, paused, onOpen, onPlay, onMenu }: { id: string; no: number; name: string; colour: string; sub: string; from?: string; here: boolean; paused: boolean; onOpen: () => void; onPlay: () => void; onMenu?: () => void }) {
  return (
    <div onContextMenu={onMenu && ((e) => (e.preventDefault(), onMenu()))} className="group relative grid content-start gap-2.5">
      <button onClick={onOpen} aria-label={`Open ${name}`} className="hit" />
      <div className="pointer-events-none relative aspect-square overflow-hidden rounded-xl [&_.cover-name]:right-[28%] transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
        <NsCover id={id} name={name} colour={colour} from={from} num={<span className="ns-num">{String(no + 1).padStart(2, "0")}</span>} />
        <button onClick={onPlay} aria-label={here && !paused ? `Pause ${name}` : `Play ${name}`} style={{ background: `var(--color-${colour})` }} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full text-on-colour shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) ${here ? "" : "translate-y-1 opacity-0"} group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
          {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
      <span className={`pointer-events-none flex min-w-0 items-center gap-2 text-[15px] leading-snug font-medium tracking-[-0.005em] ${here ? "text-(--ns-a)" : "text-ink/65"}`}>{here && <Eq paused={paused} />}<span className="truncate">{sub}</span></span>
    </div>
  );
}

// One station: its dial, what's up next (new to you marked), and the trail of how it got here.
export function StationPage({ id }: { id: string }) {
  const st = useNonstop((n) => n.stations.find((s) => s.id === id)), found = useNonstop((n) => n.found), key = `nonstop:${id}`, ns = useSettings((s) => s.look) === "nonchalant";
  const here = useStore((s) => s.source === key && s.index >= 0), queue = useStore((s) => s.queue), index = useStore((s) => s.index), { paused } = useAudio(), l = useLibrary();
  const [split, setSplit] = useState(false), [dial, setLocal] = useState<number>(), [over, setOver] = useState(false), [more, setMore] = useState(false), [all, setAll] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), trail = useRef<HTMLElement>(null);
  const recent = useHistory((s) => s.recent);
  // ponytail: reads up to 2000 recent plays for the trail; keep a per-station log if that gets slow
  const played = useAsync(() => { const got: PlayRow[] = []; let n = 0; return plays((p) => (p.from === key && got.push(p), ++n < 2000)).then(() => got.reverse()); }, [key, recent]).data ?? [];
  // Songs from a CSV come without covers: look the ones on screen up (deezer.ts covers).
  useEffect(() => void (st && coversFor([...(here ? queue.slice(index, index + (all ? 200 : 11)) : st.seeds), ...found.filter((f) => f.on === id).map((f) => f.t)], true)), [st, here, queue, index, all, found, id]);
  if (!st) return <div className="px-8 pt-14"><Empty title="This station's gone" text="Start another from Nonstop." action={{ label: "Nonstop", run: () => open({ name: "nonstop" }) }} /></div>;
  const d = dial ?? st.dial, up = here ? queue.slice(index) : st.seeds, at = here ? index : 0;
  const who = [...new Map(st.seeds.flatMap((t) => t.artists.slice(0, 1)).map((a) => [a.name, a])).values()].slice(0, 2);
  const turn = (v: number) => { setLocal(v); clearTimeout(timer.current); timer.current = setTimeout(() => (setDial(id, v), void restation(id), setLocal(undefined)), 400); };
  const keep = (t: Track) => { if (!likedAs(t, l.liked)) toggleLike(t); moreLike(id, t); };
  const steps = [...played.map((p) => ({ at: p.at, t: p.t })), ...st.notes.map((n) => ({ at: n.at, text: n.text }))].sort((a, b) => a.at - b.at).slice(-40);
  const liked = found.filter((f) => f.on === id).map((f) => f.t);
  // The Trail in legs: a change you made starts a new one, unless no song played since the last change.
  const legs: { label: string; at: number; songs: { at: number; t: Track }[] }[] = [];
  for (const s of steps) {
    if ("t" in s) (legs.at(-1) ?? (legs.push({ label: "Started", at: s.at, songs: [] }), legs[0])).songs.push({ at: s.at, t: s.t! });
    else { const label = s.text!.replace("Dial to more new", "More new").replace("Dial to more yours", "More of yours"), last = legs.at(-1); if (last && !last.songs.length) Object.assign(last, { label, at: s.at }); else legs.push({ label, at: s.at, songs: [] }); }
  }
  if (!legs.at(-1)?.songs.length) legs.pop();
  legs.reverse();
  const cap = all ? up.length : 10, clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const row = (t: Track, i: number) => {
    const cur = here && i === 0, k = at + i, fresh = !knownSong(t);
    return (
      <div key={t.id + i} draggable={split && fresh} onDragStart={(e) => (e.dataTransfer.setData("text/plain", t.id), (e.dataTransfer.effectAllowed = "copy"))} onDoubleClick={() => (here ? jump(k) : play(up, i, key))} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))} className={`group grid h-14 grid-cols-[28px_40px_minmax(0,1fr)_auto_48px_32px] items-center gap-3 rounded-lg px-2 ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"} ${cur ? "text-(--ns-a,var(--color-brand-ink))" : ""}`}>
        <span className="text-center text-[13px] text-muted tabular-nums">{cur ? <Eq paused={paused} /> : here ? i : i + 1}</span>
        <Thumb t={t} />
        <span className="grid min-w-0"><b className="truncate text-[15px] font-semibold">{t.title}</b><span className="truncate text-[13px] text-muted"><Artists list={t.artists} /></span></span>
        <span className="flex justify-end">
          {!cur && <button onClick={() => keep(t)} title="Like it and play more like it" className={`press hidden h-8 items-center gap-1.5 text-[13px] font-semibold group-hover:flex ${ns ? "px-2 text-(--ns-a)" : "rounded-lg bg-lime px-3 text-on-colour"}`}><Heart size={14} className="fill-current" />More Like This</button>}
          {fresh && !split && <span className={`${ns ? "ns-kick text-(--ns-a)!" : "rounded-[3px] bg-lime px-1.5 py-px text-[10px] font-bold text-on-colour"} ${cur ? "" : "group-hover:hidden"}`}>New to you</span>}
        </span>
        <span className="text-right text-[13px] text-muted tabular-nums">{t.duration}</span>
        {here && !cur ? <button onClick={() => removeFromQueue(k)} aria-label="Not for Me" title="Not for Me" className="press grid size-8 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 hover:text-ink"><X size={16} /></button> : <span />}
      </div>
    );
  };
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <header style={ns ? undefined : { background: `linear-gradient(to bottom, color-mix(in oklab, var(--color-${st.colour}) 55%, #000), color-mix(in oklab, var(--color-${st.colour}) 30%, #000))` }} className={`grid gap-6 ${ns ? "" : "overflow-hidden rounded-2xl px-8 pt-14 pb-6 text-white"}`}>
        <div className="flex items-end gap-6">
          {ns ? <span className="group relative size-46 shrink-0 overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08),0_12px_24px_-8px_rgb(0_0_0/0.3),0_40px_80px_-24px_rgb(0_0_0/0.55)] @max-[640px]:size-28"><NsCover id={st.id} name={st.name} colour={st.colour} from={key} /></span> : <span style={{ background: `var(--color-${st.colour})` }} className="relative isolate grid size-46 shrink-0 place-items-center overflow-hidden rounded-[23%] shadow-[0_24px_48px_-16px_rgb(0_0_0/0.55)] @max-[640px]:size-28"><Mark size={120} className="fill-on-colour opacity-80" /></span>}
          <div className="grid min-w-0 gap-3 pb-1">
            <span className={`flex items-center gap-1.5 ${ns ? "ns-kick text-(--ns-a)!" : "text-[13px] font-semibold text-white/75"}`}><Endless size={16} />Nonstop</span>
            <h1 className={`truncate font-display leading-[0.9] font-extrabold tracking-[-0.04em] ${ns ? "py-1 text-[clamp(44px,6.4cqw,88px)]" : "text-[clamp(48px,9cqw,96px)] [font-stretch:75%]"}`}>{st.name}</h1>
            <p className={`text-[13px] ${ns ? "text-muted" : "text-white/75"}`}>{who.length > 0 && <>From <b className={`font-semibold ${ns ? "text-ink" : "text-white"}`}>{who.map((a) => a.name).join(" and ")}</b> · </>}{here ? `${plural(index + 1, "song")} so far` : st.about}{ns && <> · {dialSays(d)}</>}{!ns && steps.length > 0 && <> · <button onClick={() => trail.current?.scrollIntoView({ behavior: "smooth" })} className={`font-semibold hover:underline ${ns ? "text-(--ns-a)" : "text-white"}`}>See the Trail</button></>}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {ns ? <button onClick={() => (here ? toggle() : void playStation(id))} className="ns-go">{here && !paused ? <><Pause size={18} className="fill-current" />Pause</> : <><Play size={18} className="fill-current" />Play</>}</button> : <button onClick={() => (here ? toggle() : void playStation(id))} aria-label={here && !paused ? "Pause" : "Play"} className="press grid size-14 place-items-center rounded-full bg-white text-black">{here && !paused ? <Pause size={24} className="fill-current" /> : <Play size={24} className="ml-0.5 fill-current" />}</button>}
          <button onClick={() => popup([{ text: "Remove Station", icon: Trash2, action: () => warn(`Remove ${st.name}?`, "Remove", () => (removeStation(id), back()), "Its dial, seeds and the songs found on it go.") }])} aria-label="More" className={`press grid size-10 place-items-center ${ns ? "text-muted hover:text-ink" : "text-white/70 hover:text-white"}`}><Ellipsis size={24} /></button>
          {ns ? <span className="ml-auto"><Segments label="How much is new" tabs value={dialWord(d)} options={[["familiar", "Familiar"], ["mix", "Mix"], ["new", "New"]]} onPick={(v) => (setDial(id, DIALS[v]), void restation(id))} /></span> : <label className="ml-auto flex items-center gap-3 text-[12px] text-white/75">
            Familiar
            <input type="range" min={0} max={100} value={Math.round(d * 100)} onChange={(e) => turn(+e.target.value / 100)} aria-label="How much is new" style={{ "--p": `${d * 100}%` } as CSSProperties} className="dial w-60 @max-[640px]:w-36" />
            New<b className="min-w-18 text-[13px] font-semibold text-lime">{dialSays(d)}</b>
          </label>}
        </div>
      </header>
      <section className="grid gap-2">
        <div className="flex items-center justify-between px-2">
          {ns ? <ShelfTitle title={here ? "Up next" : "Seeds"} big /> : <h2 className="text-[20px] font-bold">{here ? "Up next" : "Seeds"}</h2>}
          {here && ns && <Segments label="View" tabs value={split ? "split" : "list"} options={[["list", "List"], ["split", "Split"]]} onPick={(v) => setSplit(v === "split")} />}
          {here && !ns && <div className="flex gap-1">{([[false, List, "List"], [true, Split, "Split: yours and new"]] as const).map(([v, Icon, label]) => <button key={label} onClick={() => setSplit(v)} aria-pressed={split === v} aria-label={label} title={label} className="press grid size-8 place-items-center rounded-lg text-muted hover:text-ink aria-pressed:bg-ink/[0.09] aria-pressed:text-ink"><Icon size={16} /></button>)}</div>}
        </div>
        {split && here ? (
          <div className="grid grid-cols-2 gap-4 @max-[760px]:grid-cols-1">
            {([[true, "Yours"], [false, "New to you"]] as const).map(([mine, title]) => {
              const list = up.map((t, i) => [t, i] as const).filter(([t, i]) => i > 0 && knownSong(t) === mine);
              return (
                <div key={title} onDragOver={mine ? (e) => (e.preventDefault(), setOver(true)) : undefined} onDragLeave={() => setOver(false)} onDrop={mine ? (e) => { setOver(false); const t = up.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (t) keep(t); } : undefined} className={`grid content-start gap-1 rounded-xl p-2 transition-colors ${dropZone(mine && over, ns)}`}>
                  <div className="flex items-baseline justify-between px-2 pt-1 pb-1"><b className={ns ? "ns-kick text-ink!" : "text-[15px]"}>{title}</b><span className="text-[12px] text-muted">{mine ? (over ? "Like it and play more like it" : dialSays(1 - d).replace(" new", "")) : dialSays(d)}</span></div>
                  {list.slice(0, cap / 2).map(([t, i]) => row(t, i))}
                </div>
              );
            })}
          </div>
        ) : up.slice(0, cap).map((t, i) => row(t, i))}
        {up.length > 10 && <button onClick={() => setAll(!all)} className={`justify-self-start px-2 ${ns ? "ns-ghost" : "text-[13px] font-semibold text-muted hover:text-ink"}`}>{all ? "Show less" : `Show all ${up.length - (here ? 1 : 0)}`}</button>}
      </section>
      {ns && legs.length > 0 && (
        // Modern: the Trail as legs of a journey, newest on top. Each change you made starts a leg, and changes in a row with no songs between count as one.
        <section className="grid gap-4">
          <div className="flex items-baseline justify-between gap-4 px-2"><ShelfTitle title="How it got here" big /><span className="text-[13px] text-muted">Click a cover to start a station from it</span></div>
          <ol className="grid px-2">
            {(more ? legs : legs.slice(0, 3)).map((g, i, all) => (
              <li key={g.at} className="grid grid-cols-[12px_minmax(0,1fr)] gap-x-5">
                <span className="relative flex justify-center pt-2.5">
                  <span className={`relative z-1 size-2.5 rounded-full ${i === 0 ? "bg-(--ns-a) shadow-[0_0_0_4px_color-mix(in_oklab,var(--ns-a)_25%,transparent)]" : "bg-(--ns-dim)"}`} />
                  {i < all.length - 1 && <span className="absolute top-5 -bottom-2.5 w-px bg-(--ns-ring)" />}
                </span>
                <div className={`grid min-w-0 gap-3 ${i < all.length - 1 ? "pb-8" : ""}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3"><b className={`text-[22px] font-bold tracking-[-0.02em] ${i === 0 ? "text-(--ns-a)" : ""}`}>{g.label}</b><span className="text-[13px] text-muted tabular-nums">{plural(g.songs.length, "song")} · {[...new Set([clock(g.songs[0].at), clock(g.songs.at(-1)!.at)])].join(" to ")}</span></div>
                  <div className="flex flex-wrap gap-2">
                    {g.songs.map((s) => (
                      <button key={s.at} onClick={() => fromSong(s.t)} title={`${s.t.title} · ${s.t.artists.map((a) => a.name).join(", ")}\nNew Station from Here`} className="press relative size-14 shrink-0 rounded-md transition-transform duration-150 ease-(--ease-out) hover:-translate-y-0.5">
                        <img src={art(s.t.thumb, 120)} alt={s.t.title} draggable={false} onError={(e) => s.t.thumb && e.currentTarget.src !== s.t.thumb && (e.currentTarget.src = s.t.thumb)} className="size-full rounded-md bg-disc object-cover" />
                        {!knownSong(s.t) && <span title="New to you" className="absolute -top-1 -right-1 size-2.5 rounded-full bg-(--ns-a) shadow-[0_0_0_2px_var(--color-paper)]" />}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {legs.length > 3 && <button onClick={() => setMore(!more)} className="ns-ghost justify-self-start px-2">{more ? "Show less" : `Show all ${legs.length}`}</button>}
        </section>
      )}
      {!ns && steps.length > 0 && (
        <section ref={trail} className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">Trail</h2><p className="text-[13px] text-muted">How {st.name} got here · click a song to start a new station from it</p></div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {steps.map((s, i) => "t" in s ? (
              <button key={i} onClick={() => fromSong(s.t!)} title="New Station from Here" className="press grid w-28 shrink-0 gap-1.5 text-left">
                <img src={art(s.t!.thumb, 200)} alt="" loading="lazy" className={`aspect-square w-full rounded-lg bg-disc object-cover ${!knownSong(s.t!) ? "shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--ns-a,var(--color-lime))]" : ""}`} />
                <b className="truncate text-[13px] font-semibold">{s.t!.title}</b>
                <span className="text-[12px] text-muted tabular-nums">{new Date(s.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
              </button>
            ) : <span key={i} className="grid w-28 shrink-0 content-center justify-items-center gap-1 text-center text-[12px] font-semibold text-(--ns-a,var(--color-lilac-ink))"><Endless size={16} />{s.text}</span>)}
          </div>
        </section>
      )}
      {liked.length > 0 && <Section title="Liked on this station" run={() => open({ name: "nonstop" })}><TrackList tracks={liked} /></Section>}
    </div>
  );
}
// A station row's cover. Not lazy: WebKit sometimes never loads lazy covers in these rows. No cover, or one that won't load: the full-size original, then YouTube's own frame for the video.
const ytFrame = (t: Track) => (t.file || t.id.length !== 11 ? undefined : `https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`);
const Thumb = ({ t }: { t: Track }) => <img src={art(t.thumb, 96) ?? ytFrame(t)} alt="" draggable={false} onError={(e) => { const i = e.currentTarget, next = [t.thumb, ytFrame(t)].filter((u): u is string => !!u); const at = next.indexOf(i.src); if (next[at + 1]) i.src = next[at + 1]; else if (at < 0 && next[0]) i.src = next[0]; }} className="size-10 rounded bg-disc object-cover" />;
const dropZone = (on: boolean, ns: boolean) => (ns ? `bg-(--ns-raise) ${on ? "shadow-[inset_0_0_0_1px_var(--ns-a)]" : "shadow-[inset_0_0_0_1px_var(--ns-ring)]"}` : on ? "bg-lime/20 shadow-[inset_0_0_0_2px_var(--color-lime)]" : "bg-ink/[0.04]");

// Mixtape's own page, as old Mixtape's: everything it made for you, the mixes, its own playlists and the radios.
export function MixtapePage() {
  const made = useMixes(), t = made?.taste, l = useLibrary(), recents = useRecents();
  const ns = useSettings((s) => s.look) === "nonchalant", ids = new Set(l.playlists.filter((p) => p.made).map((p) => p.id)), kept = libraryItems(l, recents, "recents", undefined, "").filter((i) => i.kind === "playlist" && ids.has(i.id));
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">Your <em>Mixes</em></h1></div> : <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-[23%] bg-brand"><Mark size={44} className="fill-on-colour" /></span>
        <div><span className="text-[13px] font-semibold text-muted">Profile</span><h1 className="text-display">Mixtape</h1></div>
      </div>}
      {!made ? <Skeleton className="h-64 rounded-2xl" /> : !made.mixes.length && !made.smart.length ? <Empty title="Made for you" text="Play a few songs and Mixtape makes mixes for you here." /> : null}
      {made && made.mixes.length > 0 && <Shelf title="Made for you" count={made.mixes.length} big={ns}>{(grid) => <div className={grid}>{made.mixes.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
      {made && made.smart.length > 0 && <Shelf title="Made by Mixtape" count={made.smart.length} big={ns}>{(grid) => <div className={grid}>{made.smart.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
      {t && <Radios t={t} />}
      {kept.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">In your library</h2><p className="text-[13px] text-muted">Mixes and radios you kept. These don't change when the mix does.</p></div>
          <LibraryItems items={kept} view="grid" grid={SIX} />
        </section>
      )}
    </div>
  );
}

// The charts' top artists, as old Mixtape's Popular Artists.
function PopularArtists() {
  const list = useCharts()?.find((s) => s.title === "Top Artists")?.artists;
  if (!list?.length) return null;
  return <Shelf title="Popular Artists" count={list.length} round>{(grid) => <ArtistCards items={list.slice(0, 16)} className={grid} />}</Shelf>;
}

// YouTube Music's own playlist shelves (Today's biggest hits, Throwback, the season's), up to three, from its start page.
function Playlists() {
  const shelves = useAsync(home, [useOnline()]).data ?? lastHome;
  const lists = shelves?.map((s) => ({ title: s.title, items: s.albums.filter((a) => !a.id.startsWith("MPRE")) })).filter((s) => s.items.length >= 4).slice(0, 3);
  return lists?.map((s) => <Shelf key={s.title} title={s.title} count={s.items.length}>{(grid) => <Albums items={s.items} className={grid} />}</Shelf>);
}

// Your month so far, as a card on your top artist's photo (the top song's cover, blurred, until it comes or when
// there's none): minutes in big type, plays, the artist, and the top song beside them. Opens Wrapped.
function Stats() {
  const r = useAsync(() => {
    const from = spanStart("month"), list: PlayRow[] = [];
    return plays((p) => (p.at >= from && list.push(p), p.at >= from)).catch(() => {}).then(() => replay(list));
  }, []).data;
  const who = r?.artists[0]?.v, song = r?.songs[0]?.v, online = useOnline();
  const photo = useAsync(() => (who && online ? (who.id?.startsWith("UC") ? Promise.resolve(who.id) : artistByName(who.name)).then((id) => (id ? loadArtist(id, who.name).page.then((p) => p.banner) : undefined)) : undefined), [who?.name, online]).data;
  const x = useAsync(() => (photo ? subjectX(photo) : undefined), [photo]).data;
  if (!r?.plays || !song) return null;
  return (
    <section className="grid gap-3">
      <ShelfTitle title="Your Month in Music" run={() => open({ name: "wrapped" })} />
      <button onClick={() => open({ name: "wrapped" })} className="press group relative isolate grid min-h-60 grid-cols-[1fr_auto] items-end gap-6 overflow-hidden rounded-2xl bg-disc p-7 text-left text-white">
        {photo ? <img src={art(photo, 1200)} alt="" style={{ objectPosition: `${(x ?? 0.5) * 100}% 30%` }} className="animate-enter absolute inset-0 -z-10 size-full object-cover transition-transform duration-500 ease-(--ease-out) group-hover:scale-[1.02]" />
          : <img src={art(song.thumb, 120)} alt="" className="absolute inset-0 -z-10 size-full scale-125 object-cover blur-3xl brightness-50 saturate-150" />}
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-black/75 via-black/35 to-transparent" />
        <div className="grid min-w-0 gap-5">
          <span className="text-[13px] font-semibold text-white/70">{new Date().toLocaleString(undefined, { month: "long" })} so far</span>
          <span className="grid gap-2">
            <b className="text-[clamp(64px,8cqw,96px)] leading-[0.8] font-extrabold tracking-[-0.04em] tabular-nums [font-stretch:87.5%]">{r.minutes.toLocaleString()}</b>
            <span className="text-[15px] font-semibold text-white/80">minutes · {plural(r.plays, "play")}</span>
          </span>
          {who && <span className="grid gap-0.5"><span className="text-[13px] font-semibold text-white/70">Most played</span><b className="truncate text-[28px] leading-tight font-extrabold tracking-[-0.02em]">{who.name}</b></span>}
        </div>
        <span className="flex max-w-72 items-center gap-3 rounded-xl bg-black/35 p-2 pr-4 backdrop-blur-xl @max-3xl:hidden">
          <img src={art(song.thumb, 120)} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
          <span className="grid min-w-0 gap-0.5"><span className="text-[12px] font-semibold text-white/70">Top song</span><b className="truncate text-[15px] leading-tight">{song.title}</b><span className="truncate text-[13px] text-white/70">{song.artists.map((a) => a.name).join(", ")}</span></span>
        </span>
      </button>
    </section>
  );
}

// What the queue was started from, named as in Spotify's "Next from": a list in your library by its name, an album or artist that isn't by its songs'.
const sourceName = (from: string | undefined, queue: Track[], l: LibraryData) => {
  const id = from?.slice(from.indexOf(":") + 1);
  return !from ? undefined : from.startsWith("nonstop:") ? `Nonstop · ${stationOf(from)?.name ?? "Station"}` : from === "liked" ? "Liked Songs" : from === "recent" ? "Recently Played" : from === "history" ? "Your History" : from === "added" ? "Recently Added" : from === "local" ? "Local Files" : from.startsWith("radio:") || from.startsWith("genre:") ? id : from.startsWith("mix:") ? mixNames[from] ?? from.slice(from.indexOf(":") + 1) : from.startsWith("playlist:") ? l.playlists.find((p) => p.id === id)?.name
    : from.startsWith("folder:") ? l.folders.find((f) => f.id === id)?.name : from.startsWith("album:") ? l.saved.find((a) => a.id === id)?.title ?? queue[0]?.album
    : from.startsWith("artist:") ? l.followed.find((a) => a.id === id)?.name ?? mostCredited(queue) : undefined;
};
// An artist page's songs all credit that artist, but not always first (BLACK is Bantu Nation's, with Jazeek): the name on the most of them.
const mostCredited = (queue: Track[]) => {
  const n = new Map<string, number>();
  for (const t of queue) for (const a of t.artists) n.set(a.name, (n.get(a.name) ?? 0) + 1);
  return [...n].reduce<[string, number] | undefined>((best, x) => (!best || x[1] > best[1] ? x : best), undefined)?.[0];
};

// The queue you were playing, to pick up again, in its artwork's colour: where it's from and how far in you are,
// the song you were on, a bar for the whole queue (the song you're on fills as it plays), and what's next.
// The card opens the whole queue.
// The Jump back in card wears the fun palette's colour nearest the cover's (by hue, then lightness); a grey cover
// falls back to one picked from the song's id.
const FUN_HSL: Record<string, [number, number]> = { tomato: [5, 0.6], bubblegum: [330, 0.77], butter: [47, 0.62], lime: [75, 0.62], sky: [211, 0.8], cobalt: [226, 0.68], lilac: [260, 0.83] };
const nearest = new Map<string, Promise<string>>();
const coverColour = (t: Track) => {
  const src = art(t.thumb, 64);
  if (!src) return Promise.resolve(FUN[funAt(t.id)]);
  if (!nearest.has(src)) nearest.set(src, hueOf(src).then((c) => {
    const [r, g, b] = (c?.match(/[\d.]+/g) ?? []).map(Number).map((x) => x / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (!c || d < 0.12) return FUN[funAt(t.id)];
    const h = ((max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360, l = (max + max - d) / 2;
    const far = ([ph, pl]: [number, number]) => Math.min(Math.abs(h - ph), 360 - Math.abs(h - ph)) + 60 * Math.abs(l - pl);
    return Object.keys(FUN_HSL).reduce((a, k) => (far(FUN_HSL[k]) < far(FUN_HSL[a]) ? k : a));
  }));
  return nearest.get(src)!;
};
const useCoverColour = (t?: Track) => useAsync(() => (t ? coverColour(t) : undefined), [t?.thumb]).data ?? (t ? FUN[funAt(t.id)] : undefined);
// The ✕ a Home card shows on hover: a bare mark, so it never sits as a second filled shape beside Play.
const Unpin = ({ onClick }: { onClick: () => void }) => (
  <button onClick={onClick} aria-label="Hide Card" className="absolute top-3 right-3 grid size-7 place-items-center rounded-full text-on-colour opacity-0 transition-[opacity,background-color] duration-150 group-hover:opacity-60 hover:bg-on-colour/10 hover:opacity-100! focus-visible:opacity-100"><X size={16} strokeWidth={2.4} /></button>
);

function Resume({ items, extra, hide }: { items: Item[]; extra: Entry[]; hide: () => void }) {
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), source = useStore((s) => s.source);
  const { time, paused } = useAudio();
  const t = queue[index], colour = useCoverColour(t), item = items.find((i) => i.key === source), from = item?.title ?? sourceName(source, queue, useLibrary.getState());
  const left = Math.max(0, queue.slice(index).reduce((n, x) => n + secs(x.duration), 0) - time), next = queue[index + 1];
  const done = Math.min(1, (index + Math.min(1, time / (secs(t.duration) || 1))) / queue.length);
  return (
    <div onContextMenu={(e) => (e.preventDefault(), item ? itemMenu(item, extra) : popup(extra))} style={{ background: `var(--color-${colour})` }} className="group relative isolate h-48 min-w-0 overflow-hidden rounded-2xl text-on-colour transition-[background,translate,box-shadow] duration-500 [transition-duration:500ms,300ms,300ms] ease-(--ease-out) hover:-translate-y-1 hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)] @max-xl:col-span-full">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgb(255_255_255/0.18),transparent_60%)] transition-opacity duration-200 group-hover:opacity-0" />
      <button onClick={() => useSettings.setState({ queue: true })} aria-label="Open Queue" className="hit" />
      <Unpin onClick={hide} />
      <div className="pointer-events-none grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] gap-3 p-5">
        <div className="flex items-baseline justify-between gap-3 text-[11px] font-semibold text-on-colour/65">
          <span className="truncate">Jump back in{from && <> · <span className="text-on-colour">{from}</span></>}</span>
          {queue.length > 1 && <span className="shrink-0 tabular-nums transition-opacity group-hover:opacity-0">Song {index + 1} of {queue.length}</span>}
        </div>
        <div className="flex min-w-0 items-center gap-4">
          <img src={art(t.thumb, 200)} alt="" className="size-20 shrink-0 rounded-lg object-cover shadow-[0_10px_24px_-8px_rgb(0_0_0/0.6)] transition-transform duration-300 ease-out group-hover:scale-[1.04] @max-6xl:size-16" />
          <div className="grid min-w-0 flex-1 gap-1">
            <span className="pointer-events-auto flex min-w-0 text-[20px] leading-[1.2] font-extrabold tracking-[-0.02em]"><SongName t={t} /></span>
            <span className="pointer-events-auto truncate text-[13px] text-on-colour/65 [&_[role=link]:hover]:text-on-colour"><Artists list={t.artists} /></span>
          </div>
          <button onClick={toggle} aria-label={paused ? "Play" : "Pause"} className="press pointer-events-auto relative grid size-12 shrink-0 place-items-center rounded-full bg-on-colour text-white shadow-[0_8px_20px_-6px_rgb(0_0_0/0.5)] transition-transform duration-200 hover:scale-110">
            {paused ? <Play size={19} className="ml-0.5 fill-current" /> : <Pause size={19} className="fill-current" />}
          </button>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="h-1 overflow-hidden rounded-full bg-on-colour/15"><div style={{ width: `${done * 100}%` }} className="h-full rounded-full bg-on-colour" /></div>
          <div className="flex items-baseline justify-between gap-3 text-[11px] font-semibold text-on-colour/65">
            <span className="truncate">{next ? <>Next · <span className="text-on-colour">{next.title}</span></> : "Last song in the queue"}</span>
            <span className="shrink-0 tabular-nums">{left >= 3600 ? `${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m left` : `${Math.max(1, Math.ceil(left / 60))}m left`}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Each genre tile's colour, and its picture's backing three along.
const GENRE_FUN = ["bubblegum", "tomato", "lilac", "sky", "cobalt", "butter", "lime", "tomato", "bubblegum", "sky", "lilac", "butter"];

// A big coloured tile with its picture tipped into the corner: Charts, New Releases and each genre (its made cover,
// whose bars kick while hovered).
function Tile({ name, colour, under, thumb, genre, run, className = "aspect-[16/10]" }: { name: string; colour: string; under: string; thumb?: string; genre?: string; run: () => void; className?: string }) {
  const ns = useSettings((s) => s.look) === "nonchalant";
  // Nonchalant: a genre wears its genre mix's cover (the cloud of bars in its colour, its name in wide type), as in the sketch's Browse All;
  // Charts and New Releases are made covers too, their picture as bars.
  if (ns) return <button onClick={run} aria-label={name} className={`group press relative overflow-hidden ${genre ? "rounded-2xl" : "rounded-xl"} ${className}`}><NsCover id={genre ? `genre-${genre}` : name} name={name} colour={colour} src={!genre && thumb ? art(thumb, 600) : undefined} from={genre && `genre:${genre}`} /></button>;
  return (
    <button onClick={run} style={{ background: `var(--color-${colour})` }} className={`group press relative flex items-start overflow-hidden rounded-2xl p-4 text-left text-xl font-extrabold tracking-[-0.01em] text-on-colour hover:brightness-[1.03] ${className}`}>
      <span className="relative z-10">{name}</span>
      {genre ? <span className="absolute inset-0"><GenreCover id={genre} colour={colour} wide /></span> : (
        <span style={{ background: `var(--color-${under})` }} className="absolute -right-[6%] -bottom-[6%] aspect-square w-[44%] rotate-[25deg] overflow-hidden rounded-lg shadow-[0_8px_20px_-6px_rgb(0_0_0/0.4)]">
          {thumb && <img src={art(thumb, 300)} alt="" className="size-full object-cover" />}
        </span>
      )}
    </button>
  );
}

// A country's charts, asked once a visit and shared by Browse's and Home's rows; an offline try is tried again.
const chartsKept: Record<string, Promise<Awaited<ReturnType<typeof charts>>>> = {};
const chartsFor = (country: string) => (chartsKept[country] ??= charts(country).catch((e) => (delete chartsKept[country], Promise.reject(e))));
function useCharts(only?: string) {
  const online = useOnline(), picked = useSettings((s) => s.country), country = only ?? picked;
  return useAsync(() => (online ? chartsFor(country) : undefined), [country, online]).data;
}
// What's trending around the world, numbered, four rows across: on Browse and Home.
function Trending({ title }: { title: string }) {
  const current = useStore((s) => s.queue[s.index]), trending = useCharts("ZZ")?.[0]?.tracks.slice(0, 12);
  if (!trending?.length) return null;
  return (
    <section className="grid gap-3">
      <ShelfTitle title={title} run={() => open({ name: "charts" })} />
      {/* Three columns of four, or two of six when the page is narrow (a small window, the queue open), so titles aren't cut to a word. */}
      <ol className="grid auto-cols-[minmax(0,1fr)] grid-flow-col grid-rows-6 gap-x-4 @3xl:grid-rows-4">
        {trending.map((t, i) => (
          <li key={t.id + i} {...warmSong(t)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))} className="group relative flex h-[68px] min-w-0 items-center gap-3 rounded-lg px-2 transition-colors hover:bg-ink/[0.04]">
            <button onClick={() => play(trending, i)} aria-label={`Play ${t.title}`} className="hit" />
            <span className="pointer-events-none w-6 shrink-0 text-center text-xl font-extrabold text-muted tabular-nums">{i + 1}</span>
            <span className="pointer-events-none relative shrink-0 rounded-lg"><img src={art(t.thumb, 120)} alt="" loading="lazy" className="size-13 rounded-lg bg-disc object-cover" /><CoverPlay /></span>
            <div className="min-w-0">
              <div className={`truncate text-[15px] font-semibold ${current && sameSong(current, t) ? "text-accent" : ""}`}><SongName t={t} /></div>
              <div className="truncate text-[13px] text-muted"><Badges t={t} /><Artists list={t.artists} /></div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
// The genres as tiles, each searching for its hits: Browse's Genres, Home's Browse All.
function Genres({ title }: { title: string }) {
  return (
    <section className="grid gap-3">
      <ShelfTitle title={title} />
      <div className="grid covers c4 gap-4">
        {genres.map(([g], i) => (
          <Tile key={g} name={g} colour={GENRE_FUN[i]} under="" genre={g} run={() => open({ name: "genre", id: g })} />
        ))}
      </div>
    </section>
  );
}

// What's out there: a new release (from an artist you follow, when there is one), the charts, what's trending,
// albums YouTube Music picks for you, and the genres.
export function Browse() {
  const ns = useSettings((s) => s.look) === "nonchalant";
  const online = useOnline(), followed = useLibrary((s) => s.followed);
  const shelves = useAsync(home, [online]).data ?? lastHome;
  const releases = useAsync(newReleases, [online]).data;
  const thumbs = useAsync(tileArt, []).data ?? {};
  const names = followed.map((a) => fold(a.name));
  const mine = releases?.find((a) => fold(a.by).split(/, | & /).some((n) => names.includes(n)));
  const hero = mine ?? releases?.[0];
  const albums = shelves?.find((s) => s.albums.length)?.albums.slice(0, 8);
  return (
    <div className={`animate-enter grid gap-8 px-8 pt-14 pb-8 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">Browse <em>All</em></h1></div> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">Browse</h1>}
      {/* Nonchalant: the new release is a banner on its own cover's blur, with the cover a mix's size in its first column, and Charts and New Releases are made covers beside it. */}
      {ns ? (
        <div className={FOUR_ALL}>
          {hero ? (
            <div onContextMenu={(e) => (e.preventDefault(), albumMenu(hero))} className="lead group relative isolate grid grid-cols-subgrid overflow-hidden rounded-xl bg-disc text-white">
              <button onClick={() => open({ name: "collection", id: hero.id })} aria-label={`Open ${hero.title}`} className="hit" />
              <img src={art(hero.thumb, 200)} alt="" className="pointer-events-none absolute inset-0 -z-10 size-full scale-150 object-cover blur-2xl brightness-[.45] saturate-150" />
              <img src={art(hero.thumb, 600)} alt="" className="pointer-events-none aspect-square w-full object-cover" />
              <div className="pointer-events-none col-[2/-1] flex min-w-0 flex-col py-6 pr-6 @max-[760px]:hidden">
                <span className="font-mono text-[12px] tracking-[0.06em] text-white/70 uppercase">{mine ? "New from an artist you follow" : "New release"}</span>
                <b className="mt-auto line-clamp-2 max-w-[18ch] text-[clamp(22px,3cqw,44px)] leading-[0.95] font-extrabold tracking-[-0.03em] break-words [font-stretch:87.5%]">{hero.title}</b>
                <div className="mt-4 flex items-center gap-4">
                  <span className="min-w-0 truncate text-[16px] font-semibold text-white/85">{hero.by}</span>
                  <button onClick={() => void playCollection(hero.id)} aria-label={`Play ${hero.title}`} className="press pointer-events-auto relative ml-auto grid size-12 shrink-0 place-items-center rounded-full bg-brand text-white shadow-lg shadow-black/30"><Play size={19} className="ml-0.5 fill-current" /></button>
                </div>
              </div>
            </div>
          ) : (
            <Skeleton className="lead rounded-xl" />
          )}
          <Tile name="Charts" colour="cobalt" under="" thumb={thumbs.Charts} run={() => open({ name: "charts" })} className="aspect-square" />
          <Tile name="New Releases" colour="bubblegum" under="" thumb={thumbs["New Releases"]} run={() => open({ name: "releases" })} className="aspect-square" />
        </div>
      ) : (
      <div className="grid h-48 grid-cols-[2fr_1fr_1fr] gap-4">
        {hero ? (
          <div className="relative flex items-center gap-6 overflow-hidden rounded-2xl bg-butter p-6 text-on-colour">
            <button onClick={() => open({ name: "collection", id: hero.id })} aria-label={`Open ${hero.title}`} className="hit" />
            <div className="pointer-events-none grid min-w-0 flex-1 justify-items-start gap-1.5">
              <span className="text-[13px] leading-tight font-semibold opacity-70">{mine ? "New from an artist you follow" : "New Release"}</span>
              <h2 className={`${TITLE} line-clamp-1 text-[clamp(32px,4.5cqw,56px)]`}>{hero.title}</h2>
              <span className="max-w-full truncate text-[13px] leading-tight font-semibold">{hero.by}</span>
              <button onClick={() => void playCollection(hero.id)} aria-label={`Play ${hero.title}`} className="press pointer-events-auto relative mt-1 grid size-11 place-items-center rounded-full bg-on-colour text-white">
                <Play size={18} className="ml-0.5 fill-current" />
              </button>
            </div>
            <img src={art(hero.thumb, 400)} alt="" className="pointer-events-none size-36 shrink-0 rounded-lg object-cover shadow-[0_16px_32px_-12px_rgb(0_0_0/0.45)]" />
          </div>
        ) : (
          <Skeleton className="rounded-2xl" />
        )}
        <Tile name="Charts" colour="cobalt" under="lime" thumb={thumbs.Charts} run={() => open({ name: "charts" })} className="" />
        <Tile name="New Releases" colour="bubblegum" under="butter" thumb={thumbs["New Releases"]} run={() => open({ name: "releases" })} className="" />
      </div>
      )}
      <Trending title="Trending" />
      {albums && (
        <section className="grid gap-3">
          <ShelfTitle title="Albums for You" />
          <Albums items={albums} grid className={ns ? FOUR : SIX} />
        </section>
      )}
      <Genres title="Genres" />
    </div>
  );
}

// Your account brings the library to a new computer, but not the songs saved on it: the welcome's done, so this
// asks once for the folder instead. Gone for good on this computer once a folder's added or it's closed.
function NewComputer() {
  const show = useAccount((s) => !!s.user && !!s.profile?.welcomed), folders = useLocal((s) => s.folders.length);
  const [closed, setClosed] = useState(() => !!localStorage.onboarded);
  if (!canHaveFiles || !show || folders || closed) return null;
  const done = () => ((localStorage.onboarded = 1), setClosed(true));
  return (
    <div className="mt-6 flex items-center gap-4 rounded-2xl bg-ink/[0.05] py-3 pr-3 pl-4">
      <FolderPlus size={22} className="shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">New computer?</p>
        <p className="text-sm text-muted">Your library’s here. Add this computer’s music folder to play the songs on it.</p>
      </div>
      <button onClick={() => void addFolder().then((ok) => ok && done())} className={solid}>Add Folder…</button>
      <button onClick={done} aria-label="Close" className={round2}><X size={16} /></button>
    </div>
  );
}

// What you played on this day a year ago, or that week if the day itself was quiet; five songs or more.
function OnThisDay() {
  const [tracks, setTracks] = useState<Track[]>([]), [day, setDay] = useState(false);
  useEffect(() => {
    const d = new Date(), day = (n: number) => new Date(d.getFullYear() - 1, d.getMonth(), d.getDate() + n).getTime();
    const week: PlayRow[] = [];
    let live = true;
    void plays((p) => (p.at < day(4) && p.at >= day(-3) && week.push(p), p.at >= day(-3))).finally(() => {
      const exact = week.filter((p) => p.at >= day(0) && p.at < day(1));
      const list = [...new Map((exact.length >= 5 ? exact : week).map((p) => [p.t.id, p.t])).values()];
      if (live) setTracks(list.length >= 5 ? list : []), setDay(exact.length >= 5);
    });
    return () => void (live = false);
  }, []); // a year ago doesn't change as you play
  if (!tracks.length) return null;
  return (
    <section className="grid gap-3">
      <ShelfTitle title={day ? "On This Day, One Year Ago" : "This Week, One Year Ago"} />
      <TrackGrid tracks={tracks.slice(0, 12)} wrap />
    </section>
  );
}

// An album or playlist on YouTube Music.
// A downloaded one opens from what was kept with it while offline, or if YouTube Music doesn't answer.
// A playlist's description: three lines, then More to read the rest in place, as Apple Music has it.
function Blurb({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null), [long, setLong] = useState(false), [all, setAll] = useState(false);
  useLayoutEffect(() => setLong(!!ref.current && ref.current.scrollHeight > ref.current.clientHeight + 1), [text]);
  return (
    <div className="text-[13px] leading-[1.45] text-muted">
      <p ref={ref} className={`text-pretty ${all ? "" : "line-clamp-3"}`}>{text}</p>
      {(long || all) && <button onClick={() => setAll(!all)} className="press font-semibold text-ink hover:underline">{all ? "Less" : "More"}</button>}
    </div>
  );
}

// An album's year; resting on it shows the day it came out (Deezer's: YouTube Music only says the year) and
// its artists, each opening their page. It stays open while the pointer moves onto it.
function ReleaseYear({ year, title, by }: { year: string; title: string; by: Track["artists"] }) {
  const [at, setAt] = useState<DOMRect>(), timer = useRef(0);
  const show = (el: HTMLElement) => (clearTimeout(timer.current), (timer.current = window.setTimeout(() => setAt(el.getBoundingClientRect()), 250)));
  const hide = () => (clearTimeout(timer.current), (timer.current = window.setTimeout(() => setAt(undefined), 150)));
  useEffect(() => { if (!at) return; const off = () => setAt(undefined); addEventListener("scroll", off, true); return () => removeEventListener("scroll", off, true); }, [at]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <>
      <span tabIndex={0} onPointerEnter={(e) => show(e.currentTarget)} onPointerLeave={hide} onFocus={(e) => show(e.currentTarget)} onBlur={hide} className="cursor-default rounded-sm transition-colors hover:text-ink">{year}</span>
      {at && createPortal(
        <div onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={hide} style={{ left: Math.min(Math.max(at.left + at.width / 2, 150), innerWidth - 150), top: at.bottom + 8 }} className="fixed z-50 w-[280px] -translate-x-1/2 animate-enter rounded-2xl bg-paper p-1.5 text-left text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10">
          <ReleaseDay year={year} title={title} by={by[0].name} />
          {by.filter((a) => a.id?.startsWith("UC")).slice(0, 3).map((a) => <ArtistRow key={a.id} a={a} onOpen={() => setAt(undefined)} />)}
        </div>,
        document.body,
      )}
    </>
  );
}
const dates = new Map<string, Promise<{ title: string; date: string }[]>>(); // each artist's, once a launch
function ReleaseDay({ year, title, by }: { year: string; title: string; by: string }) {
  const { data: day } = useAsync(() => { if (!dates.has(by)) dates.set(by, releaseDates(by).catch(() => (dates.delete(by), []))); return dates.get(by)!.then((d) => d.find((x) => bare(x.title) === bare(title) && x.date.startsWith(year))?.date); }, [by, title, year]);
  return (
    <div className="px-3 pt-2 pb-2.5">
      <div className="text-[12px] font-semibold text-muted">Released</div>
      <div className="text-[17px] font-bold tracking-tight tabular-nums">{day ? new Date(`${day}T12:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : year}</div>
    </div>
  );
}
function ArtistRow({ a, onOpen }: { a: Track["artists"][number]; onOpen: () => void }) {
  const { data: p } = useAsync(() => loadArtist(a.id!, a.name).page, [a.id]);
  return (
    <button onClick={() => (onOpen(), goToArtist(a))} className="flex w-full items-center gap-3 rounded-xl px-1.5 py-1.5 text-left hover:bg-ink/[0.06]">
      {p?.banner ? <img src={art(p.banner, 96)} alt="" className="size-10 shrink-0 rounded-full object-cover" /> : <span className="size-10 shrink-0 rounded-full ring-1 ring-ink/15 ring-inset" />}
      <span className="min-w-0">
        <span className="block truncate font-semibold">{a.name}</span>
        <span className="block truncate text-[12px] text-muted">{p?.listeners ? `${p.listeners} monthly listeners` : "Artist"}</span>
      </span>
    </button>
  );
}

// The first artist's small round photo before an album's artist line, as Spotify shows it.
function ArtistFace({ a }: { a: Track["artists"][number] }) {
  const { data: p } = useAsync(() => loadArtist(a.id!, a.name).page, [a.id]);
  return p?.banner ? <img src={art(p.banner, 96)} alt="" className="size-6 shrink-0 rounded-full object-cover" /> : <span className="size-6 shrink-0 rounded-full ring-1 ring-ink/15 ring-inset" />;
}

export function CollectionPage({ id }: { id: string }) {
  const online = useOnline();
  const kept = useOffline((s) => s.lists[libraryKey("album", id)]?.collection);
  const { data: asked, error } = useAsync(() => (online || !kept ? collection(id) : undefined), [id, online]);
  const [live, setLive] = useState<Live>();
  useEffect(() => { setLive(undefined); const on = (e: Event) => (e as CustomEvent).detail === id && setLive(liveCache.get(id)); addEventListener("ytlist", on); return () => removeEventListener("ytlist", on); }, [id]);
  const fresh = live ?? asked;
  // A Deezer album's guests; a YouTube Music playlist's videos as their songs, with their albums.
  const { data: guests } = useAsync(() => (!fresh ? undefined : isDeezer(id) ? withGuests(fresh.tracks) : !isAlbum(id) && !ownLists.has(id) ? asSongs(fresh.tracks) : undefined), [fresh]);
  useEffect(() => void (fresh && isAlbum(id) && original(fresh.tracks)), [fresh]); // one artist, so a call or two
  const page = fresh && guests ? { ...fresh, tracks: guests } : (fresh ?? kept);
  const liked = useLibrary((s) => s.liked);
  // Songs you like keep the names you know them by (Spotify's "Она не я", not "Ona ne ya"), and play this copy.
  const tracks = page?.tracks.map((t) => ((m) => (m && m.title !== t.title ? { ...t, title: m.title } : t))(likedAs(t, liked)));
  const data = page && tracks && { ...page, tracks, by: [page.by ?? []].flat() }; // kept before an album's artists were a list
  const saved = useLibrary((s) => s.saved.some((a) => a.id === id));
  // Your own YouTube Music lists are yours: you as the owner (your Mixtape profile when you have one), YouTube Music in the line under.
  const yours = ownLists.has(id), me = useAccount((s) => s.profile), meId = useAccount((s) => s.user?.id);
  const [query, setQuery] = useState(""), [order, setOrder] = useState<TrackSort>("custom");
  if (!data && error) return <Lost why={String(error)} title="Couldn’t open this" text="Check your connection and try again." />;
  if (!data) return <PageLoader say="Sliding the record out of its sleeve…" />;
  const album = isAlbum(id);
  const q = query.trim();
  const shown = sorted(q ? data.tracks.filter((t) => matches(t, q)) : data.tracks, order).map((r) => r.t);

  const from = libraryKey("album", id);
  const save = () => toggleSave({ id, title: data.title, by: data.by.map((a) => a.name).join(", "), thumb: data.thumb });

  return (
    <Record
      cover={id === "VLLM" ? <YtLikedCover /> : <img src={art(data.thumb, 600)} alt="" className="size-full object-cover" />}
      glow={id === "VLLM" ? undefined : data.thumb}
      name={data.title}
      title={<h1 className="rec-title"><Label title={data.title} /></h1>}
      who={data.by.length > 0 ? <span className="flex min-w-0 items-center gap-2">{data.by[0].id?.startsWith("UC") && <ArtistFace a={data.by[0]} />}<span className="min-w-0 truncate"><Artists list={data.by} /></span></span> : yours ? <Owner profile={me ?? { name: "You" }} id={meId} /> : /^(VL)?RDCLAK/.test(id) && <button onClick={() => open({ name: "ytmusic" })} className="flex min-w-0 items-center gap-2 hover:underline"><YTMusicLogo className="size-6" /> <span className="truncate">YouTube Music</span></button>}
      about={!album && data.about && <Blurb text={data.about} />}
      meta={([data.kind, yours && "YouTube Music", ...data.meta.flatMap((m) => m.split(" • "))].filter(Boolean) as string[]).map((m, i) => <Fragment key={i}>{i > 0 && " · "}{album && /^\d{4}$/.test(m) && data.by.length ? <ReleaseYear year={m} title={data.title} by={data.by} /> : m}</Fragment>)}
      tracks={shown}
      from={from}
      actions={
        <>
          <ShuffleButton from={from} icon={24} className={shuffleGhost} />
          <button onClick={save} aria-pressed={saved} aria-label={saved ? "Remove from Library" : "Save to Library"} title={saved ? "Remove from Library" : "Save to Library"} className={ghost}>
            <Ring on={saved}>{saved ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.6} />}</Ring>
          </button>
          <DownloadButton id={from} about={() => (!saved && save(), { title: data.title, thumb: data.thumb, collection: data })} tracks={data.tracks} />
          <MoreButton menu={() => popup([...listItems(shown, from), saved ? { text: "Remove from Library", icon: CircleMinus, action: () => warn(`Remove “${data.title}” from Library?`, "Remove", save, "This will remove it from your Library.") } : { text: "Add to Library", icon: CirclePlus, action: save }, { item: "Separator" }, ...(data.by.length === 1 ? [{ text: `Go to ${data.by[0].name}`, icon: UserRound, action: () => goToArtist(data.by[0]) }] : data.by.length ? [{ text: "Go to Artist", icon: UserRound, items: data.by.map((a) => ({ text: a.name, icon: UserRound, action: () => goToArtist(a) })) }] : []), ...(ytLink(id) ? [{ text: "Copy Link", icon: Link, action: () => copyLink(ytLink(id)!) }] : [])])} />
        </>
      }
      tools={data.tracks.length > 5 && <PlaylistSearch value={query} onChange={setQuery} label={album ? "Search in Album" : "Search in Playlist"} />}
    >
      {shown.length ? <TrackList tracks={shown} numbered plain={album} from={from} order={order} onOrder={setOrder} /> : <Empty className="mx-3" title="No matches" text={`No songs match “${q}”.`} />}
    </Record>
  );
}

// Your library: Liked Songs, your playlists and folders, the albums and playlists you saved, the artists
// you follow. Filter it by kind, search it, order it, see it as a grid or a list; pinned things stay on
// top, and Liked Songs is always first. Songs lists Liked Songs. Once you've played 10 songs, Recently
// Played sits on top as a banner; close it and it's the first tile instead.
export function Library() {
  const library = useLibrary();
  const recents = useRecents();
  const { libraryView: view, librarySort: sort, libraryFilter: chosen, hideRecent } = useSettings();
  const sep = useYtPrefs((s) => s.separate), authed = !!useYtMusic((s) => s.auth), apart = sep && authed; // both hooks every render: && would skip one
  const filter = chosen === "youtube" && !apart && !library.playlists.some((p) => p.from === "YouTube Music") ? undefined : chosen; // the chip goes once nothing's under it
  const played = useHistory((s) => s.recent);
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase();
  const made = played.length >= 10, hero = made && !hideRecent && !filter && !q;
  const local = useLocal((s) => (s.folders.length ? Object.keys(s.files).length : -1));
  const lists = useOffline((s) => s.lists);
  const items = useMemo(() => {
    return libraryItems(library, recents, sort, filter, q, local, lists, undefined, made && !hero ? played.length : 0);
  }, [library, recents, sort, filter, q, hero, made, played.length, local, lists]);
  // Kept separate: the YouTube Music chip is your YouTube library itself, read live, nothing copied in.
  const live = useYtLists(apart && filter === "youtube", q);
  const songs = useMemo(() => (filter === "songs" ? sorted(library.liked, SONG_ORDER[sort]).filter((r) => !q || matches(r.t, q)) : []), [library.liked, filter, sort, q]);
  useEffect(() => void (filter === "songs" && fillIn(library.liked)), [filter, library.liked]);
  const set = useSettings.setState;
  const seg = (on: boolean) => `press grid h-[30px] w-9 place-items-center rounded-full transition-colors ${on ? "bg-ink text-paper" : "text-muted hover:text-ink"}`;
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: "Your Library" big, the kinds as words with their counts (index.css .ns-lib)
  const tabs = useTabLine();
  const tally = (f?: LibraryFilter) => String(f === "songs" ? library.liked.length : libraryItems(library, {}, "added", f, "", local, lists).length).padStart(2, "0");

  return (
    <div className={`animate-enter grid gap-6 px-8 pt-14 pb-8 ${ns ? "ns-libpage" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">Your <em>Library</em></h1></div> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">Library</h1>}
      {hero && <RecentHero tracks={played} />}
      <div className="flex flex-wrap items-center gap-3">
        <div ref={tabs} role="radiogroup" aria-label="Show" className={ns ? "ns-tabs" : TABS_TRACK}>
          {ns && <button role="radio" aria-checked={!filter} onClick={() => set({ libraryFilter: undefined })}>All<span>{tally()}</span></button>}
          {/* Only kinds you have, as Spotify's: Playlists and Songs always, since Liked Songs is always there. */}
          {FILTERS.filter(([f]) => f === "playlists" || f === "songs" || (filter === f && f !== "youtube") || (f === "youtube" && apart) || libraryItems(library, {}, "added", f, "", local, lists).length).map(([f, label]) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => set({ libraryFilter: filter === f && !ns ? undefined : f })} className={ns ? "" : tabButton(filter === f)}>
              {label}{ns && !(f === "youtube" && apart) && <span>{tally(f)}</span>}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <PlaylistSearch value={query} onChange={setQuery} label="Search in Library" />
          <button onClick={(e) => pick(LIBRARY_SORTS.map(([s, label]) => ({ text: filter === "songs" ? SONG_SORT_LABEL[s] : label, checked: sort === s, action: () => set({ librarySort: s }) })), e.currentTarget)} aria-label={`Order: ${filter === "songs" ? SONG_SORT_LABEL[sort] : LIBRARY_SORTS.find(([s]) => s === sort)?.[1]}`} title={`Order: ${filter === "songs" ? SONG_SORT_LABEL[sort] : LIBRARY_SORTS.find(([s]) => s === sort)?.[1]}`} className={round2}>
            <ArrowUpDown size={18} />
          </button>
          <div role="radiogroup" aria-label="View" className="flex gap-0.5 rounded-full bg-ink/[0.09] p-[3px]">
            <button role="radio" aria-checked={view === "grid"} onClick={() => set({ libraryView: "grid" })} aria-label="Grid" title="Grid" className={seg(view === "grid")}><LayoutGrid size={16} /></button>
            <button role="radio" aria-checked={view === "list"} onClick={() => set({ libraryView: "list" })} aria-label="List" title="List" className={seg(view === "list")}><List size={17} /></button>
          </div>
          <button onClick={() => open({ name: "wrapped" })} aria-label="Wrapped" title="Wrapped" className={round2}>
            <Sparkle size={18} />
          </button>
          <button onClick={() => open({ name: "history" })} aria-label="History" title="History" className={round2}>
            <HistoryIcon size={18} />
          </button>
          <button onClick={(e) => pick([{ text: "New Playlist…", icon: Plus, action: newSheet }, { text: "New Folder", icon: FolderPlus, action: () => { const id = newFolder(); if (id) open({ name: "folder", id }); } }, { text: "Import from Link…", icon: Link, action: () => newSheet("") }, ...(canHaveFiles ? [{ text: "Import from Spotify…", icon: Import, action: () => useStore.setState({ dialog: { kind: "spotify" } }) }] : [])], e.currentTarget)} title="New Playlist or Folder" className="press flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-paper hover:opacity-85">
            <Plus size={16} strokeWidth={2.4} /> New
          </button>
        </div>
      </div>
      {filter === "songs" ? (
        songs.length ? <TrackList tracks={songs.map((r) => r.t)} from="liked" added numbered /> : <Empty title={q ? "No matches" : "No liked songs yet"} text={q ? "No liked songs match." : "Tap the heart on any song and it lands here."} action={!q && findSongs} />
      ) : filter === "youtube" && apart ? (
        <LibraryItems items={live} view={view} />
      ) : items.length ? (
        <LibraryItems items={items} view={view} />
      ) : (
        <Empty title={q ? "No matches" : filter === "artists" ? "No artists yet" : filter === "albums" ? "No albums yet" : filter === "downloaded" ? "Nothing downloaded yet" : "Nothing here yet"} text={q ? "Nothing in your library matches." : filter === "artists" ? "Follow an artist and they land here." : filter === "albums" ? "Save an album and it lands here." : filter === "downloaded" ? "Download a playlist or album from its page and it lands here." : "Make a playlist, or save one you find."} action={q || filter === "downloaded" ? undefined : filter === "artists" || filter === "albums" ? findSongs : { label: "New Playlist", icon: Plus, run: () => open({ name: "playlist", id: newPlaylist() }) }} />
      )}
    </div>
  );
}

// A row of tabs in a track, as Library and Search show them; the picked one is filled.
const TABS_TRACK = "flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-ink/[0.09] p-1 [scrollbar-width:none]";
const tabButton = (on: boolean) => `press h-7 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${on ? "bg-ink text-paper" : "text-muted hover:text-ink"}`;
// A quiet pill button: Clear, a sort order.
// An empty page or list: one plain line, then one thing to do about it.
// Empty and error states are the Design Language's brand layer: a palette card with the logo whole on its right, a
// short display title, one plain line and at most one action. The colour follows the title, so each keeps its own.
type Do = { label: string; icon?: LucideIcon; run: () => void };
const findSongs: Do = { label: "Search", icon: SearchIcon, run: () => go("search") }, goBack: Do = { label: "Go Back", run: back };
const Empty = ({ title, text, action, className = "" }: { title: string; text?: ReactNode; action?: Do | false; className?: string }) => useSettings((s) => s.look) === "nonchalant" ? (
  // Nonchalant: no colour card, just the title in the display face, a dim line under it and the way out in the accent.
  <div className={`grid justify-items-start gap-2 py-6 ${className}`}>
    <b className="text-[clamp(28px,4cqw,40px)] leading-[0.95] font-extrabold tracking-[-0.035em] text-balance">{title}</b>
    {text && <p className="max-w-[44ch] text-[15px] font-medium text-pretty text-(--ns-dim)">{text}</p>}
    {action && <button onClick={action.run} className="ns-ghost mt-2 text-(--ns-a)! hover:opacity-80">{action.icon && <action.icon size={17} />}{action.label}</button>}
  </div>
) : (
  <Band colour={FUN[funAt(title)]} className={`min-h-[180px] rounded-2xl p-[22px] ${className}`}>
    <b className="block max-w-[min(14ch,60cqw)] text-[clamp(28px,7cqw,44px)] leading-[0.95] font-extrabold tracking-[-0.03em] text-balance [font-stretch:87.5%]">{title}</b>
    {text && <p className="mt-2 max-w-[min(40ch,60cqw)] text-[14px] font-semibold text-pretty">{text}</p>}
    {action && <button onClick={action.run} className="press mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#111] px-4 text-[13px] font-semibold text-white hover:bg-[#111]/85">{action.icon && <action.icon size={15} />}{action.label}</button>}
  </Band>
);
// A page that couldn't open: the card where its header would be. why: the error, on hover.
const Lost = ({ why, ...e }: Parameters<typeof Empty>[0] & { why?: string }) => <div title={why} className="animate-enter px-8 pt-14"><Empty action={goBack} {...e} /></div>;
const soft = "press flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.09] px-3.5 text-[13px] font-semibold hover:bg-ink/[0.14]";
const round2 = "press flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-ink/[0.07] hover:text-ink";
const FILTERS = [["playlists", "Playlists"], ["albums", "Albums"], ["artists", "Artists"], ["genres", "Genres"], ["songs", "Songs"], ["youtube", "YouTube Music"], ...(canDownload ? ([["downloaded", "Downloaded"]] as const) : [])] as const;
export const LIBRARY_SORTS = [["recents", "Recents"], ["added", "Recently Added"], ["name", "Alphabetical"], ["creator", "Creator"]] as const;
// Songs order by the same setting, read for songs.
const SONG_ORDER: Record<LibrarySort, TrackSort> = { recents: "custom", added: "custom", name: "title", creator: "artist" };
const SONG_SORT_LABEL: Record<LibrarySort, string> = { recents: "Recently Added", added: "Recently Added", name: "Title", creator: "Artist" };
export const recentItem = (n: number): Item => ({ key: "recent", kind: "recent", id: "recent", title: "Recently Played", sub: `Made for you · ${count(n)}`, at: Date.now(), creator: "Mixtape" });
const showRecent = (hideRecent: boolean) => useSettings.setState({ hideRecent });

// Recently Played: the songs you played last, made for you. It opens History; close it and it's a tile.
function RecentHero({ tracks }: { tracks: Track[] }) {
  const name = useAccount((s) => s.profile?.name?.trim().split(/\s+/)[0]);
  const close = () => (showRecent(true), notify({ text: "Recently Played is now a tile in your library", undo: () => showRecent(false) }));
  return (
    <div onContextMenu={(e) => (e.preventDefault(), itemMenu(recentItem(tracks.length)))} className="relative flex items-center gap-6 rounded-2xl bg-butter p-6 text-on-colour">
      <button onClick={() => open({ name: "recent" })} aria-label="Open Recently Played" className="hit" />
      <div className="pointer-events-none size-36 shrink-0 overflow-hidden rounded-lg bg-disc shadow-[0_16px_32px_-12px_rgb(0_0_0/0.45)]"><RecentCover /></div>
      <div className="pointer-events-none grid min-w-0 flex-1 justify-items-start gap-2">
        <span className="flex items-center gap-2 text-[13px] font-semibold">
          <MarkTile />
          Mixtape · Made for {name || "you"}
        </span>
        <h2 className="text-display text-[56px]!">Recently Played</h2>
        <span className="text-[13px] font-semibold opacity-70">Based on what you’ve been listening to · {count(tracks.length)}</span>
        <button onClick={() => playList(tracks, "recent")} aria-label="Play Recently Played" className="press pointer-events-auto relative grid size-11 place-items-center rounded-full bg-on-colour text-white">
          <Play size={18} className="ml-0.5 fill-current" />
        </button>
      </div>
      <button onClick={close} aria-label="Close Banner" title="Close" className="press absolute top-3 right-3 grid size-7 place-items-center rounded-full hover:bg-black/10">
        <X size={16} />
      </button>
    </div>
  );
}

// Recently Played's cover: the last four songs you played.
// Recently Played is made for you, so it gets a made cover like the mixes, in the first palette colour no saved mix or
// radio in your library has (never butter, its banner's).
const RECENT_COLOURS = ["lime", "sky", "cobalt", "lilac", "bubblegum", "tomato"];
function RecentCover() {
  const recent = useHistory((s) => s.recent), taken = useLibrary((l) => l.playlists.map((p) => p.made && madeLook(p).colour).join());
  return <MixCover m={{ id: "recent", name: "Recently Played", colour: RECENT_COLOURS.find((c) => !taken.split(",").includes(c)) ?? "lime", about: "", tracks: [] }} tracks={recent} />;
}

// Mixtape's mark, by what it made for you: the logo's bars on an orange tile.
// Who made a page, as old Mixtape's byline: Mixtape, which opens its page, and under it "Made for <you> · 3 songs,
// 12 min", where only your name opens your profile (when you're signed in).
const ByMixtape = () => <><MarkTile /><button onClick={() => open({ name: "mixtape" })} className="truncate hover:underline">Mixtape</button></>;
function MadeFor({ tracks, meta }: { tracks: Track[]; meta?: string }) {
  const name = useAccount((s) => s.profile?.name?.trim() || s.profile?.handle), me = useAccount((s) => s.user?.id);
  const size = meta ?? (tracks.length ? `${count(tracks.length)}, ${hm(tracks.reduce((n, x) => n + secs(x.duration), 0))}` : count(0));
  return <>Made for {me && name ? <button onClick={() => open({ name: "profile", id: me })} className="font-semibold hover:underline">{name}</button> : name || "you"} · {size}</>;
}
const MarkTile = () => <span className="grid size-5 shrink-0 place-items-center rounded-[23%] bg-brand"><Mark size={16} className="fill-on-colour" /></span>;

// Recently Added: every song you've added, liked, put in a playlist or brought from disk, newest first.
export function addedTracks() {
  const l = useLibrary.getState(), seen = new Set<string>();
  const all = [...l.liked, ...l.playlists.flatMap((p) => p.tracks), ...Object.values(useLocal.getState().files).map((f) => ({ ...fileTrack(f), at: f.mtime }))].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return all.filter((t) => !seen.has(t.id) && !!seen.add(t.id));
}
function useAddedTracks() {
  const liked = useLibrary((s) => s.liked), playlists = useLibrary((s) => s.playlists), files = useLocal((s) => s.files), edits = useLocal((s) => s.edits);
  return useMemo(addedTracks, [liked, playlists, files, edits]); // eslint-disable-line react-hooks/exhaustive-deps
}
const AddedCover = ({ tracks }: { tracks: Track[] }) => <MixCover m={{ id: "added", name: "Recently Added", colour: "cobalt", about: "", tracks: [] }} tracks={tracks} />;

export function AddedPage() {
  const tracks = useAddedTracks();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => (query.trim() ? tracks.filter((t) => matches(t, query.trim())) : tracks), [tracks, query]);
  return (
    <Record
      cover={<AddedCover tracks={tracks} />}
      name="Recently Added"
      title={<h1 className="rec-title"><Label title="Recently Added" /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">Everything you’ve added lately, newest first.</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={tracks} />}
      tracks={shown}
      from="added"
      actions={<><ShuffleButton from="added" icon={24} className={shuffleGhost} /><MoreButton menu={() => popup(listItems(shown, "added"))} /></>}
      tools={tracks.length > 0 && <PlaylistSearch value={query} onChange={setQuery} label="Search in Recently Added" />}
    >
      {shown.length ? <TrackList tracks={shown} from="added" numbered /> : <Empty className="mx-3" title={query.trim() ? "No matches" : "Nothing added yet"} text={query.trim() ? "No songs match." : "Songs you like, put in a playlist or add from disk show up here."} />}
    </Record>
  );
}

// Recently Played: the songs you played last, newest first, on the same page as a playlist.
export function RecentPage() {
  const tracks = useHistory((s) => s.recent);
  const [query, setQuery] = useState("");
  const shown = useMemo(() => (query.trim() ? tracks.filter((t) => matches(t, query.trim())) : tracks), [tracks, query]);
  return (
    <Record
      cover={<RecentCover />}
      name="Recently Played"
      title={<h1 className="rec-title"><Label title="Recently Played" /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">Based on what you’ve been listening to. The songs you played last, newest first.</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={tracks} />}
      tracks={shown}
      from="recent"
      actions={
        <>
          <ShuffleButton from="recent" icon={24} className={shuffleGhost} />
          <DownloadButton id="recent" about={() => ({ title: "Recently Played", thumb: tracks[0]?.thumb })} tracks={tracks} />
          <MoreButton menu={() => popup(listItems(shown, "recent"))} />
        </>
      }
      tools={tracks.length > 0 && <PlaylistSearch value={query} onChange={setQuery} label="Search in Recently Played" />}
    >
      {shown.length ? <TrackList tracks={shown} from="recent" numbered /> : <Empty className="mx-3" title={query.trim() ? "No matches" : "Nothing played yet"} text={query.trim() ? "No songs match." : "Songs you play for 30 seconds show up here."} />}
    </Record>
  );
}

// One thing in the library, as the Library page and a folder's page show it.
export type Item = { key: string; kind: LibraryKind | "recent"; id: string; title: string; sub: string; at: number; creator: string; folder?: string; thumb?: string };
const isAlbum = (id: string) => id.startsWith("MPRE") || id.startsWith("dz:album:");

// What the Library shows for a filter and search, pinned first (Liked Songs is pinned by default), then in order.
// Searching looks inside folders too. at: when it was added; things saved before Mixtape kept the time
// keep their old order.
// local: how many songs Local Files has, or -1 when you've added no folders (and it isn't shown).
// downloaded: the keys of what's downloaded (offline.ts).
export const playlistItem = (p: LibraryData["playlists"][number], i: number): Item => ({ key: libraryKey("playlist", p.id), kind: "playlist", id: p.id, title: p.name, sub: `Playlist · ${p.made ? "Mixtape" : `${p.from ? `${p.from} · ` : ""}${count(p.tracks.length)}`}`, at: p.at ?? i, creator: p.made ? "Mixtape" : "" });
export function libraryItems(l: LibraryData, recents: Record<string, number>, sort: LibrarySort, filter: LibraryFilter | undefined, q: string, local = -1, downloaded: Record<string, unknown> = {}, folder?: string, played = 0): Item[] {
  const folders = new Set(l.folders.map((f) => f.id));
  const all: Item[] = [
    { key: "liked", kind: "liked", id: "liked", title: "Liked Songs", sub: `Playlist · ${count(l.liked.length)}`, at: Infinity, creator: "" },
    ...(played ? [recentItem(played)] : []), // sorted like the rest, as just played
    ...(local >= 0 ? [{ key: "local", kind: "local" as const, id: "local", title: "Local Files", sub: `On this Mac · ${count(local)}`, at: 0, creator: "" }] : []),
    ...l.folders.map((f, i) => ({ key: libraryKey("folder", f.id), kind: "folder" as const, id: f.id, title: f.name, sub: `Folder · ${plural(l.playlists.filter((p) => p.folder === f.id).length, "playlist")}`, at: f.at ?? i, creator: "" })),
    ...l.playlists.map((p, i) => ({ ...playlistItem(p, i), folder: p.folder && folders.has(p.folder) ? p.folder : undefined })),
    ...l.saved.map((a, i) => ({ key: libraryKey("album", a.id), kind: "album" as const, id: a.id, title: a.title, sub: `${isAlbum(a.id) ? "Album" : "Playlist"}${a.by ? ` · ${a.by}` : ""}`, at: a.at ?? -i, creator: a.by ?? "" })),
    ...l.followed.map((a, i) => ({ key: libraryKey("artist", a.id), kind: "artist" as const, id: a.id, title: a.name, sub: "Artist", at: a.at ?? -i, creator: a.name })),
    ...l.genres.map((g, i) => ({ key: libraryKey("genre", g.id), kind: "genre" as const, id: g.id, title: g.id, sub: "Genre", at: g.at ?? -i, creator: "" })),
  ];
  const kinds: Record<LibraryFilter, (i: Item) => boolean> = {
    playlists: (i) => i.kind === "liked" || i.kind === "recent" || i.kind === "local" || i.kind === "folder" || i.kind === "playlist" || (i.kind === "album" && !isAlbum(i.id)),
    albums: (i) => i.kind === "album" && isAlbum(i.id),
    artists: (i) => i.kind === "artist",
    genres: (i) => i.kind === "genre",
    songs: () => false,
    downloaded: (i) => i.key in downloaded,
    youtube: (i) => i.kind === "playlist" && l.playlists.some((p) => p.id === i.id && p.from === "YouTube Music"),
  };
  const order: Record<LibrarySort, (a: Item, b: Item) => number> = {
    recents: (a, b) => Math.max(recents[b.key] ?? 0, b.at) - Math.max(recents[a.key] ?? 0, a.at),
    added: (a, b) => b.at - a.at,
    name: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
    creator: (a, b) => a.creator.localeCompare(b.creator, undefined, { sensitivity: "base" }) || a.title.localeCompare(b.title),
  };
  const pin = (i: Item) => l.pinned.indexOf(i.key) + 1 || Infinity;
  return all
    .filter((i) => (q ? fold(`${i.title} ${i.sub}`).includes(fold(q)) // a folder passed lists the playlists inside it
      : i.folder === folder) && (!filter || kinds[filter](i)))
    .sort((a, b) => pin(a) - pin(b) || order[sort](a, b));
}

// The pinned mark: a filled pin in the brand colour, as Spotify marks pins in its green.
export const PinMark = () => <Pin size={12} aria-label="Pinned" className="pointer-events-none shrink-0 fill-current text-brand-ink" />;
// Downloaded, as Spotify marks it: a filled disc with an arrow, the download button's done look made small.
export const SavedMark = () => <svg viewBox="0 0 12 12" role="img" aria-label="Downloaded" className="pointer-events-none size-3 shrink-0 text-brand-ink"><circle cx="6" cy="6" r="6" fill="currentColor" /><path d="M6 3.1v5.4M3.9 6.6 6 8.6l2.1-2" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>; // drawn at its size, so the arrow sits crisp in the middle

// Each lookup service in a colour of its own, near its brand's; the badge's words say how sure it is.
const SOURCE_COLOUR = { "Apple Music": "bg-bubblegum", "YouTube Music": "bg-tomato", Shazam: "bg-cobalt" } as const;

// Items as a grid of covers or a list of rows. Playlists drag onto folders.
function LibraryItems({ items, view, grid = ALL }: { items: Item[]; view: "grid" | "list"; grid?: string }) {
  const pinned = useLibrary((s) => s.pinned);
  const [over, setOver] = useState<string>();
  return (
    <ul className={view === "grid" ? grid : ""}>
      {items.map((item) => {
        const drop = item.kind === "folder";
        const cover = <div className={`pointer-events-none relative shrink-0 overflow-hidden bg-disc ${item.kind === "artist" ? "rounded-full" : view === "grid" ? "rounded-lg" : "rounded"} ${view === "grid" ? "aspect-square w-full" : "size-12"}`}><ItemCover item={item} /></div>;
        return (
          <li
            key={item.key}
            draggable={item.kind === "playlist"}
            onDragStart={(e) => (e.dataTransfer.setData("mixtape/playlist", item.id), (e.dataTransfer.effectAllowed = "move"))}
            onDragOver={(e) => drop && e.dataTransfer.types.includes("mixtape/playlist") && (e.preventDefault(), setOver(item.key))}
            onDragLeave={() => setOver(undefined)}
            onDrop={(e) => (setOver(undefined), drop && moveToFolder(e.dataTransfer.getData("mixtape/playlist"), item.id))}
            onContextMenu={(e) => (e.preventDefault(), itemMenu(item))}
            className={`group relative rounded-lg transition-[background-color,box-shadow] ${view === "list" ? "flex h-16 items-center gap-3.5 px-3 hover:bg-ink/[0.04]" : "grid content-start gap-2.5"} ${over === item.key ? "bg-accent/15 shadow-[0_0_0_2px_var(--color-accent)]" : ""}`}
          >
            <button onClick={() => open(itemView(item))} aria-label={`Open ${item.title}`} className="hit" />
            {view === "grid" ? (
              <div className="pointer-events-none relative">
                {cover}
                {item.kind !== "folder" && (
                  <button
                    onClick={() => void itemTracks(item).then((t) => (t.length ? playList(t, item.key) : notify({ text: "Nothing to Play", detail: item.title })), report)}
                    aria-label={`Play ${item.title}`}
                    className="pointer-events-auto absolute right-2 bottom-2 grid size-10 translate-y-1.5 place-items-center rounded-full bg-brand text-white opacity-0 shadow-[0_8px_16px_-6px_rgb(0_0_0/0.45)] transition-[opacity,translate,scale] duration-150 ease-(--ease-out) group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 active:scale-95"
                  >
                    <Play size={18} className="ml-0.5 fill-current" />
                  </button>
                )}
              </div>
            ) : cover}
            {/* The Mac's own type for the names, as in Apple Music: Archivo read too wide at this size. */}
            <div className={`sys pointer-events-none grid min-w-0 gap-0.5 ${view === "list" ? "flex-1" : ""}`}>
              <span className="truncate text-[16px] font-semibold tracking-[-0.01em]">{item.title}</span>
              <div className="flex min-w-0 items-center gap-1.5 text-[14px] text-muted">{pinned.includes(item.key) && <PinMark />}<span className="truncate">{item.sub}</span></div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export const itemView = (i: Item): View => (i.kind === "recent" ? { name: "recent" } : i.kind === "liked" ? { name: "playlist", id: "liked" } : i.kind === "album" ? { name: "collection", id: i.id } : i.kind === "local" ? { name: "local" } : { name: i.kind, id: i.id, ...(i.kind === "artist" && { by: i.title }) });

// An item's songs, to play from its card: your own lists at once, the rest from YouTube Music.
async function itemTracks(i: Item): Promise<Track[]> {
  const l = useLibrary.getState();
  if (i.kind === "liked") return l.liked;
  if (i.kind === "recent") return useHistory.getState().recent;
  if (i.kind === "local") return localTracks();
  if (i.kind === "playlist") return l.playlists.find((p) => p.id === i.id)?.tracks ?? [];
  if (i.kind === "folder") return l.playlists.filter((p) => p.folder === i.id).flatMap((p) => p.tracks);
  if (i.kind === "artist") return (await loadArtist(i.id).covered).songs;
  if (i.kind === "genre") return (await (genresKept[i.id] ??= genrePage(i.id))).find((s) => s.tracks.length)?.tracks ?? [];
  return (await collection(i.id)).tracks;
}

// small: the sidebar's, one cover instead of four.
// A picture that starts loading a couple of screens before you reach it. loading="lazy" can't: inside a scrolling pane
// it only starts once the picture is already on screen, so covers fill in while you look.
function Pic({ src, className }: { src?: string; className?: string }) {
  const ref = useRef<HTMLImageElement>(null), [near, setNear] = useState(false);
  useEffect(() => { const el = ref.current!, io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { root: el.parentElement?.closest(".overflow-y-auto, .ns-lib"), rootMargin: "1500px 0px" }); io.observe(el); return () => io.disconnect(); }, []);
  return <img ref={ref} src={near ? src : undefined} alt="" decoding="async" className={className} />;
}
export function ItemCover({ item, small }: { item: Item; small?: boolean }) {
  const l = useLibrary();
  if (item.kind === "liked") return <PlaylistCover id="liked" tracks={[]} small={small} />;
  if (item.kind === "local") return <LocalCover />;
  if (item.kind === "recent") return <RecentCover />;
  if (item.kind === "playlist") {
    const p = l.playlists.find((x) => x.id === item.id);
    return <PlaylistCover id={item.id} tracks={p?.tracks ?? []} cover={p?.cover} small={small} />;
  }
  if (item.kind === "folder") return <FolderCover id={item.id} />;
  if (item.kind === "artist") {
    const thumb = l.followed.find((a) => a.id === item.id)?.thumb;
    return thumb ? <Pic src={artistArt(thumb)} className="size-full object-cover object-[50%_25%]" /> : <div className={`size-full ${tint(item.id)}`} />;
  }
  // A saved genre is its tile's colour with its name, as on Browse.
  if (item.kind === "genre") return <GenreCover id={item.id} small={small} />;
  if (item.id === "VLLM") return <YtLikedCover />;
  return <Pic src={art(item.thumb ?? l.saved.find((a) => a.id === item.id)?.thumb, 400)} className="size-full object-cover" />;
}
// Each genre's bars are its rhythm (heights 0–10, w how much of its slot a bar fills: fewer, wider bars for slower
// genres), and they move its way while hovered or playing (index.css .wave).
const GENRE_WAVES: Record<string, { h: number[]; w: number; move: string }> = {
  Pop: { h: [3, 4, 5, 7, 9, 10, 9, 7, 5, 4, 3], w: 0.6, move: "meet" }, // builds to the chorus and back
  "Hip-Hop": { h: [10, 3, 6, 3, 10, 3, 6, 3, 10], w: 0.62, move: "kick" }, // boom, bap
  Rock: { h: [8, 8, 4, 9, 9, 4, 8, 8], w: 0.78, move: "chug" }, // power chords, two at a time
  Indie: { h: [5, 7, 4, 8, 6, 9, 5, 7, 3], w: 0.58, move: "" }, // a little lopsided
  Electronic: { h: [8, 8, 8, 8, 8, 8, 8, 8], w: 0.7, move: "pulse" }, // four on the floor
  "R&B": { h: [4, 6, 8, 9, 8, 6, 4], w: 0.7, move: "glide" }, // a slow, smooth arch
  Jazz: { h: [6, 2, 8, 3, 1, 9, 4, 2, 7, 5], w: 0.55, move: "spark" }, // off the beat
  Classical: { h: [1, 1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 10, 7, 4], w: 0.5, move: "swell" }, // a crescendo
  "K-Pop": { h: [9, 4, 9, 4, 9, 4, 9, 4, 9], w: 0.55, move: "snap" }, // in formation
  Country: { h: [4, 6, 5, 3, 5, 7, 5, 3, 4, 6], w: 0.62, move: "roll" }, // rolling hills
  Metal: { h: [10, 7, 10, 9, 6, 10, 8, 10, 7, 9, 10, 8, 10, 6, 9, 10], w: 0.5, move: "shred" }, // dense and jagged
  Latin: { h: [10, 2, 2, 10, 2, 2, 10, 2, 2, 2, 10, 2, 10, 2, 2, 2], w: 0.55, move: "sweep" }, // the 3-2 clave
};
// A genre's made cover: its bars on its tile's colour, with its name in the corner (not when small). Wide is a Browse
// tile: bars across the whole tile, under the name. Bare is just the bars as a meter standing on the bottom edge, for
// the genre page's header (the Design Language's header bars: kind A, the cover carried on).
function GenreCover({ id, small, bare, wide, colour }: { id: string; small?: boolean; bare?: boolean; wide?: boolean; colour?: string }) {
  const i = Math.max(0, genres.findIndex(([g]) => g === id)), { h, w, move } = GENRE_WAVES[id] ?? GENRE_WAVES.Indie;
  const ns = useSettings((s) => s.look) === "nonchalant";
  if (ns && !wide && !bare) return <NsCover id={`genre-${id}`} name={small ? "" : id} colour={colour ?? GENRE_FUN[i]} from={`genre:${id}`} />; // Nonchalant: the sketch's genre mixes
  const W = wide || bare ? 160 : 100, pad = bare ? 0 : wide ? 9 : 14, slot = (W - 2 * pad) / h.length, mid = wide ? 62 : 36, tall = bare ? 9 : wide ? 4.6 : 3;
  return (
    <div style={{ background: bare ? undefined : `var(--color-${colour ?? GENRE_FUN[i]})` }} className="@container relative size-full text-on-colour">
      <svg viewBox={`0 0 ${W} 100`} preserveAspectRatio={bare ? "xMaxYMax meet" : "xMidYMid slice"} className="absolute inset-0 size-full" aria-hidden>
        <Wave from={`genre:${id}`} move={move || undefined}>{h.map((v, j) => { const y = 6 + v * tall; return <rect key={j} style={{ "--i": j, "--d": Math.abs(j - (h.length - 1) / 2), "--r": (j * 5 % 9) / 9, "--o": j % 2, transformOrigin: bare ? "bottom" : undefined } as CSSProperties} x={pad + j * slot + slot * (1 - w) / 2} y={bare ? 100 - y : mid - y / 2} width={slot * w} height={bare ? y + slot : y} rx={slot * w / 2} fill="currentColor" />; })}</Wave>
      </svg>
      {!small && !bare && !wide && <span className="absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-3 py-[0.15em] font-display text-[13cqw] leading-[0.9] font-extrabold tracking-[-0.02em] text-balance [font-stretch:75%]">{id}</span>}
    </div>
  );
}
// An artist's picture is their page's banner: asked for wide, so a circle cut from it stays sharp.
const artistArt = (u: string) => art(u, 640, 267);

// Nonchalant's cover for something made here with nothing to show yet: its mark in its colour, glowing on graphite like
// a made cover's light before the bars (index.css .ns-glow).
const Glow = ({ colour, children }: { colour: string; children: ReactNode }) => <div style={{ "--c": `var(--color-${colour})` } as CSSProperties} className="ns-glow grid size-full place-items-center">{children}</div>;
// A folder's cover: its first four playlists' covers, or a folder on its own colour.
function FolderCover({ id }: { id: string }) {
  const inside = useLibrary((s) => s.playlists).filter((p) => p.folder === id).slice(0, 4), ns = useSettings((s) => s.look) === "nonchalant";
  if (inside.length === 4)
    return (
      <div className="grid size-full grid-cols-2">
        {inside.map((p) => <PlaylistCover key={p.id} id={p.id} tracks={p.tracks} cover={p.cover} small />)}
      </div>
    );
  if (ns) return <Glow colour={FUN[funAt(id)]}><FolderIcon className="size-1/3" strokeWidth={1.5} /></Glow>;
  return (
    <div className={`grid size-full place-items-center text-on-colour ${funBg(id)}`}>
      <FolderIcon className="size-1/3" strokeWidth={2} />
    </div>
  );
}

// Right-click on a library item. In the sidebar (side) Recently Played pins like the rest, since Banner and Tile are the Library page's.
export function itemMenu(i: Item, extra: Entry[] = [], side = false) {
  const l = useLibrary.getState();
  const pinned = l.pinned.includes(i.key);
  const folder = l.playlists.find((p) => p.id === i.id)?.folder;
  popup([
    ...(i.kind !== "folder" ? [{ text: "Play", icon: Play, action: () => void itemTracks(i).then((t) => playList(t, i.key), report) }] : []),
    ...(i.kind === "recent" && !side ? [{ text: useSettings.getState().hideRecent ? "Show as Banner" : "Show as Tile", icon: useSettings.getState().hideRecent ? Maximize2 : LayoutGrid, action: () => showRecent(!useSettings.getState().hideRecent) }] : []),
    ...(i.kind !== "recent" || side ? [{ text: pinned ? "Unpin" : "Pin to Top", icon: pinned ? PinOff : Pin, action: () => togglePin(i.key) }] : []),
    { item: "Separator" as const },
    ...(i.kind === "playlist"
      ? [
          {
            text: "Move to Folder",
            icon: FolderInput,
            items: [
              { text: "New Folder", action: () => void newFolder([i.id]) },
              ...(l.folders.length ? [{ item: "Separator" as const }] : []),
              ...l.folders.map((f) => ({ text: f.name, checked: folder === f.id, action: () => moveToFolder(i.id, f.id) })),
              ...(folder ? [{ item: "Separator" as const }, { text: "Remove from Folder", action: () => moveToFolder(i.id) }] : []),
            ],
          },
          { text: "Duplicate", icon: Copy, action: () => void duplicatePlaylist(i.id) },
          i.creator === "Mixtape" ? { text: "Remove from Library", icon: Trash2, action: () => warn(`Remove “${i.title}” from Library?`, "Remove", () => deletePlaylist(i.id), "This will remove it from your Library.", [<ItemCover key="c" item={i} small />]) } : { text: "Delete Playlist", icon: Trash2, action: () => warn(`Delete “${i.title}” from Library?`, "Delete", () => deletePlaylist(i.id), "This will delete it from your Library.", [<ItemCover key="c" item={i} small />]) },
        ]
      : []),
    ...(i.kind === "folder" ? [{ text: "Delete Folder", icon: Trash2, action: () => warn(`Delete “${i.title}”?`, "Delete", () => deleteFolder(i.id), "This will delete the folder. Its playlists stay in your Library.", [<ItemCover key="c" item={i} small />]) }] : []),
    ...(i.kind === "album" && !i.key.startsWith("yt:") ? [{ text: "Remove from Library", icon: CircleMinus, action: () => warn(`Remove “${i.title}” from Library?`, "Remove", () => toggleSave({ id: i.id, title: i.title }), "This will remove it from your Library.", [<ItemCover key="c" item={i} small />]) }] : []),
    ...(i.kind === "genre" ? [{ text: "Remove from Library", icon: CircleMinus, action: () => toggleGenre(i.id) }] : []),
    ...(i.kind === "artist" ? [{ text: "Unfollow", icon: UserMinus, action: () => toggleFollow({ id: i.id, name: i.title }) }] : []),
    ...(extra.length ? [{ item: "Separator" as const }, ...extra] : []),
  ]);
}

// Ones saved before the look was kept get a colour from their name.
const madeLook = (p: Playlist) => p.look ?? { colour: GENRE_FUN[p.name.length % GENRE_FUN.length] };
export function PlaylistCover({ id, tracks, cover, small }: { id: string; tracks: Track[]; cover?: string; small?: boolean }) {
  const ns = useSettings((s) => s.look) === "nonchalant";
  // A saved mix or radio keeps its made cover.
  const made = useLibrary((l) => l.playlists.find((p) => p.id === id && p.made)), look = made && madeLook(made);
  // One of yours made with a made cover (the New Playlist sheet) keeps it until you choose an image.
  const own = useLibrary((l) => l.playlists.find((p) => p.id === id && !p.made && p.look));
  if (own && !cover) return <MixCover m={{ id, name: own.name, colour: own.look!.colour, about: "", tracks: [] }} tracks={tracks} />;
  if (made && look && !cover) return made.made!.startsWith("radio:") ? <RadioCover r={{ name: made.name, colour: look.colour, tracks, by: look.by }} /> : <MixCover m={{ id: made.made!.slice(4), name: made.name, colour: look.colour, about: "", tracks: [] }} tracks={tracks} />;
  if (id === "liked")
    return (
      <div className={`grid size-full place-items-center ${LIKED}`}>
        <Heart data-move="liked" className="size-[36%] fill-white text-white" strokeWidth={0} />
      </div>
    );
  if (cover) return <img src={cover} alt="" className="size-full object-cover" />;
  const thumbs = [...new Set(tracks.map((t) => t.thumb).filter(Boolean))].slice(0, small ? 1 : 4);
  if (thumbs.length === 4)
    return (
      <div className="grid size-full grid-cols-2">
        {thumbs.map((src) => <img key={src} src={art(src, 300)} alt="" className="size-full object-cover" />)}
      </div>
    );
  if (thumbs[0]) return <img src={art(thumbs[0], small ? 300 : 600)} alt="" className="size-full object-cover" />;
  if (ns) return <Glow colour={FUN[funAt(id)]}><svg viewBox="0 0 100 100" className="size-full"><path d={BARS} fill="currentColor" /></svg></Glow>;
  return (
    // Made here with nothing in it yet: tone on tone, the logo's bars in black on its own palette colour.
    <svg viewBox="0 0 100 100" className={`size-full text-on-colour ${funBg(id)}`}><path d={BARS} fill="currentColor" /></svg>
  );
}

// How a list of songs can be ordered. Custom is the list's own order (for Liked Songs, newest first).
const secs = (d?: string) => d?.split(":").reduce((s, n) => s * 60 + +n, 0) ?? 0;
const byText = (f: (t: Track) => string | undefined) => (a: Track, b: Track) => (f(a) ?? "").localeCompare(f(b) ?? "", undefined, { sensitivity: "base" });
const TRACK_SORTS: Record<SortKey, { label: string; cmp?: (a: Track, b: Track) => number }> = {
  custom: { label: "Custom Order" },
  added: { label: "Date Added", cmp: (a, b) => (b.at ?? 0) - (a.at ?? 0) },
  title: { label: "Title", cmp: byText((t) => t.title) },
  artist: { label: "Artist", cmp: byText((t) => t.artists[0]?.name) },
  album: { label: "Album", cmp: byText((t) => t.album) },
  duration: { label: "Duration", cmp: (a, b) => secs(a.duration) - secs(b.duration) },
};
// The songs in the order sort shows them, each with its place in the list it's kept in.
function sorted(tracks: Track[], sort: TrackSort) {
  const rows = tracks.map((t, i) => ({ t, i }));
  const cmp = TRACK_SORTS[keyOf(sort)]?.cmp, way = sort.startsWith("-") ? -1 : 1;
  return cmp ? rows.sort((a, b) => way * cmp(a.t, b.t) || a.i - b.i) : way < 0 ? rows.reverse() : rows;
}

const keyOf = (sort: TrackSort) => sort.replace(/^-/, "") as SortKey;
// A column header clicked, as Spotify's: sorts by it, again the other way, a third time back to the list's own order.
const nextOrder = (now: TrackSort, key: SortKey): TrackSort => (key === "custom" || now === `-${key}` ? "custom" : now === key ? `-${key}` : key);

// The order button, as old Mixtape's: an arrow and the order's name, grey in the list's own order and orange
// once re-sorted. Its menu has the list's own order, then the fields (picking the current one turns it round,
// its arrow shows which way), then a line to turn any of them round, Custom Order included.
// custom: what Custom Order is called where the list's own order means something else (and there's then
// no Date Added to offer): Liked Songs' newest first, Local Files' by artist and album.
function SortSelect({ value, onChange, custom }: { value: TrackSort; onChange: (s: TrackSort) => void; custom?: string }) {
  const key = keyOf(value), down = value.startsWith("-"), name = (k: SortKey) => (custom && k === "custom" ? custom : TRACK_SORTS[k].label);
  const flip = () => onChange(down ? key : `-${key}`), Arrow = value === "custom" ? ArrowUpDown : down ? ArrowDown : ArrowUp;
  const item = (k: SortKey) => ({ text: name(k), checked: k === key, mark: value === "custom" ? undefined : down ? ArrowDown : ArrowUp, action: () => (k === key ? flip() : onChange(k)) });
  const turn = key === "custom" ? (down ? "Original Order" : "Reverse Order") : down ? "Ascending" : "Descending";
  const menu = [item("custom"), { item: "Separator" }, ...(Object.keys(TRACK_SORTS) as SortKey[]).filter((s) => s !== "custom" && !(custom && s === "added")).map(item), { item: "Separator" }, { text: turn, icon: down ? ArrowUp : ArrowDown, action: flip }];
  return (
    <button onClick={(e) => pick(menu, e.currentTarget)} aria-label={`Order: ${name(key)}`} title="Sort this list" aria-haspopup="menu" className={`press flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold hover:bg-ink/[0.07] ${value === "custom" ? "text-muted hover:text-ink" : "text-brand-ink"}`}>
      <Arrow size={14} strokeWidth={2.5} aria-hidden />
      {name(key)}
    </button>
  );
}

// A choice from a list, like a select, but in Mixtape's own menu (pick).
function Picker<T extends string>({ label, value, options, onPick, className }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void; className: string }) {
  return (
    <button onClick={(e) => pick(options.map(([v, text]) => ({ text, checked: v === value, action: () => onPick(v) })), e.currentTarget)} aria-label={label} aria-haspopup="menu" className={`press flex items-center gap-1.5 bg-ink/[0.07] text-sm font-semibold hover:bg-ink/[0.12] ${className}`}>
      {options.find(([v]) => v === value)?.[1]}
      <ChevronDown size={15} aria-hidden className="text-muted" />
    </button>
  );
}

// A search button that opens into a field, as in Spotify's playlists; Escape clears it, then closes it.
function PlaylistSearch({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [shown, setShown] = useState(!!value);
  if (!shown && !value)
    return <button data-find onClick={() => setShown(true)} aria-label={label} title={label} className={round2}><SearchIcon size={16} /></button>;
  return (
    <label className="flex h-8 w-56 animate-enter items-center gap-1.5 rounded-full bg-ink/[0.07] px-2.5">
      <SearchIcon size={14} className="shrink-0 text-muted" />
      <input
        data-find
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), value ? onChange("") : setShown(false))}
        onBlur={() => !value && setShown(false)}
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
      />
    </label>
  );
}

// Liked Songs, or one of your playlists: rename it, describe it, give it your own cover, order it, drag
// its songs about (in Custom Order), duplicate it, file it in a folder.
export function PlaylistPage({ id }: { id: string }) {
  const liked = useLibrary((s) => s.liked);
  const playlist = useLibrary((s) => s.playlists.find((p) => p.id === id));
  const fixed = !!(playlist?.made || playlist?.saved); // a saved mix, or someone's playlist you saved: not yours to change
  const likedSort = useSettings((s) => s.likedSort);
  const pinned = useLibrary((s) => s.pinned.includes(id === "liked" ? "liked" : libraryKey("playlist", id)));
  const folder = useLibrary((s) => s.folders.find((f) => f.id === playlist?.folder));
  const signedIn = useAccount((s) => !!s.user);
  const me = useAccount((s) => s.profile), meId = useAccount((s) => s.user?.id);
  const file = useRef<HTMLInputElement>(null);
  const chooseCover = () => pickImage(file.current, (b) => coverFrom(b).then((c) => setCover(id, c)));
  const [query, setQuery] = useState("");
  const tracks = playlist?.tracks ?? liked;
  useEffect(() => fillIn(tracks), [tracks]); // albums, lengths and artists some songs came without
  const sort = (playlist ? playlist.sort : likedSort) ?? "custom";
  const rows = useMemo(() => {
    const list = sorted(tracks, sort);
    const q = query.trim();
    return q ? list.filter((r) => matches(r.t, q)) : list;
  }, [tracks, sort, query]);
  // Your public playlist's saves, as everyone else sees them on its link.
  // Checked again when you come back to the window and every minute, so a save made elsewhere shows without reopening the page.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!playlist?.public) return;
    const again = () => setTick((n) => n + 1), every = setInterval(again, 60_000);
    addEventListener("focus", again);
    return () => (clearInterval(every), removeEventListener("focus", again));
  }, [playlist?.public]);
  const { data: share } = useAsync(() => (playlist?.public && meId && canSignIn && navigator.onLine ? sharedPlaylist(`${meId}/${id}`) : undefined), [id, playlist?.public, meId, tick]);
  if (id !== "liked" && !playlist) return null; // never shown: a deleted playlist leaves the history (store.ts)
  const from = playlist ? libraryKey("playlist", id) : "liked";
  const shown = rows.map((r) => r.t);
  // Turning a direction on syncs at once; sending asks Spotify for its OK the first time.
  const twin = (c: { pull?: true; push?: true }) => void (c.push && !canWrite() ? connect([WRITE]) : Promise.resolve()).then(() => (setTwin(id, { spotify: { ...playlist!.spotify!, ...c } }), syncLinked(id))).then(() => (c.pull || c.push) && notify({ text: "Synced with Spotify", detail: playlist!.name }), report);
  const more = () =>
    popup(!playlist ? [...listItems(shown, from), { item: "Separator" as const }, { text: pinned ? "Unpin" : "Pin to Top", icon: pinned ? PinOff : Pin, action: () => togglePin(from) }, { text: "Duplicate", icon: Copy, action: () => open({ name: "playlist", id: newPlaylist(sorted(tracks, sort).map((r) => r.t), undefined, "Liked Songs Copy") }) }, { text: "Add to Spotify Likes…", icon: ArrowUpRight, action: () => useStore.setState({ dialog: { kind: "export" } }) }] : [
      ...listItems(shown, from, id),
      { item: "Separator" as const },
      { text: pinned ? "Unpin" : "Pin to Top", icon: pinned ? PinOff : Pin, action: () => togglePin(from) },
      // A saved mix or radio is Mixtape's: its cover and name stay; Duplicate makes one of your own.
      ...(fixed ? [] : [{ text: "Choose Cover Image…", icon: ImagePlus, action: chooseCover }]),
      ...(playlist?.cover && !fixed ? [{ text: "Remove Cover Image", icon: ImageOff, action: () => warn("Remove the cover image?", "Remove", () => setCover(id)) }] : []),
      { item: "Separator" as const },
      {
        text: "Move to Folder",
        icon: FolderInput,
        items: [
          { text: "New Folder", action: () => void newFolder([id]) },
          ...useLibrary.getState().folders.map((f) => ({ text: f.name, checked: playlist?.folder === f.id, action: () => moveToFolder(id, f.id) })),
          ...(playlist?.folder ? [{ item: "Separator" as const }, { text: "Remove from Folder", action: () => moveToFolder(id) }] : []),
        ],
      },
      { text: "Duplicate", icon: Copy, action: () => open({ name: "playlist", id: duplicatePlaylist(id)! }) },
      playlist.spotify ? { text: "Spotify Sync", icon: RefreshCw, items: [
          { text: "Get Changes from Spotify", checked: !!playlist.spotify.pull, action: () => twin({ pull: playlist.spotify!.pull ? undefined : true }) },
          { text: "Send Changes to Spotify", checked: !!playlist.spotify.push, action: () => twin({ push: playlist.spotify!.push ? undefined : true }) },
          { item: "Separator" as const },
          { text: "Unlink from Spotify", action: () => setTwin(id, { spotify: undefined }) },
        ] } : { text: "Send to Spotify…", icon: ArrowUpRight, action: () => useStore.setState({ dialog: { kind: "export", id } }) },
      // Sharing needs an account: the link is to your copy on the server.
      ...(playlist.saved ? [{ item: "Separator" as const }, { text: "Copy Link", icon: Link, action: () => copyLink(sharedLink(playlist.saved!.at)) }] : []),
      ...(playlist && signedIn && !playlist.saved
        ? [
            { item: "Separator" as const },
            { text: "Copy Link", icon: Link, action: () => (playlist.public || setPublic(id, true), copyLink(playlistLink(id), playlist.public ? undefined : "Anyone with it can see this playlist")) },
            playlist.public ? { text: "Make Private", icon: Lock, action: () => setPublic(id, false) } : { text: "Make Public", icon: Globe, action: () => setPublic(id, true) },
          ]
        : []),
      { item: "Separator" as const },
      fixed ? { text: "Remove from Library", icon: Trash2, action: () => warn(`Remove “${playlist.name}” from Library?`, "Remove", () => (back(), deletePlaylist(id)), "This will remove it from your Library.") } : { text: "Delete Playlist", icon: Trash2, action: () => warn(`Delete “${playlist?.name}” from Library?`, "Delete", () => (back(), deletePlaylist(id)), "This will delete it from your Library.") },
    ]);

  return (
    <>
    {playlist?.made?.startsWith("mix:") && <FollowMix id={id} mix={playlist.made.slice(4)} />}
    {playlist?.saved && <FollowSaved id={id} at={playlist.saved.at} />}
    <Record
      cover={
        playlist && !fixed ? (
          <button onClick={chooseCover} aria-label="Choose Cover Image" title="Choose Cover Image" className="group/cover relative block size-full">
            <PlaylistCover id={id} tracks={tracks} cover={playlist.cover} />
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100">
              <ImagePlus size={36} strokeWidth={1.5} />
            </span>
          </button>
        ) : (
          <PlaylistCover id={id} tracks={tracks} />
        )
      }
      name={playlist?.name ?? "Liked Songs"}
      title={playlist && !fixed ? <NameField value={playlist.name} onDone={(v) => v !== playlist.name && renamePlaylist(id, v.trim() ? v : "Untitled Playlist")} label="Playlist name" /> : <h1 className="rec-title"><Label title={playlist?.name ?? "Liked Songs"} /></h1>}
      who={playlist?.made ? <ByMixtape /> : playlist?.saved ? <Owner profile={playlist.saved.by} id={playlist.saved.at.split("/")[0]} /> : me && <Owner profile={me} id={meId} />}
      about={
        playlist?.saved ? playlist.about && <Blurb text={playlist.about} /> : playlist && !playlist.made && (
          // A draft while you type, saved when you leave it or press Return (as the name is).
          <input
            key={`${id}:${playlist.about}`}
            defaultValue={playlist.about ?? ""}
            onBlur={(e) => e.target.value !== (playlist.about ?? "") && describePlaylist(id, e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            placeholder="Add a description"
            aria-label="Description"
            name="playlist-about"
            autoComplete="off"
            className="w-full bg-transparent text-[13px] text-muted [text-align:inherit] outline-none placeholder:text-muted/60"
          />
        )
      }
      meta={playlist?.made ? <MadeFor tracks={tracks} /> : playlist?.saved ? count(tracks.length) : <>{playlist && signedIn && <><Seen on={!!playlist.public} /> · </>}{[folder?.name ?? (playlist ? "" : "Library"), listFrom(tracks), count(tracks.length)].filter(Boolean).join(" · ")}{playlist?.public && !!share?.savers?.length && <> · <Savers who={share.savers} /></>}</>}
      tracks={shown}
      from={from}
      actions={
        <>
          <ShuffleButton from={from} icon={24} className={shuffleGhost} />
          <DownloadButton id={from} about={() => ({ title: playlist?.name ?? "Liked Songs", thumb: playlist?.cover ?? tracks[0]?.thumb })} tracks={tracks} />
          <MoreButton menu={more} />
          {playlist && <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && void coverFrom(e.target.files[0]).then((c) => setCover(id, c), report), (e.target.value = ""))} />}
        </>
      }
      tools={
        tracks.length > 0 && (
          <>
            <PlaylistSearch value={query} onChange={setQuery} label={id === "liked" ? "Search in Liked Songs" : "Search in Playlist"} />
            {tracks.length > 1 && <SortSelect value={sort} custom={playlist ? undefined : "Recently Added"} onChange={(s) => (playlist ? sortPlaylist(id, s) : useSettings.setState({ likedSort: s }))} />}
          </>
        )
      }
    >
      {tracks.length ? (
        shown.length ? (
          <TrackList
            tracks={shown}
            playlist={fixed ? undefined : playlist?.id} // a saved mix is Mixtape's: its songs aren't moved or removed
            origin={rows.map((r) => r.i)}
            from={from}
            added
            numbered
            order={sort}
            onOrder={(s) => (playlist ? sortPlaylist(id, s) : useSettings.setState({ likedSort: s }))}
            onMove={playlist && !fixed && sort === "custom" && !query.trim() ? (a, b) => movePlaylistTrack(id, a, b) : undefined}
          />
        ) : (
          <Empty className="mx-3" title="No matches" text={`No songs match “${query.trim()}”.`} />
        )
      ) : (
        <Empty className="mx-3" title={playlist ? "Nothing in it yet" : "No liked songs yet"} text={playlist ? "Right-click any song and choose Add to Playlist." : "Tap the heart on any song and it lands here."} action={findSongs} />
      )}
    </Record>
    </>
  );
}

// An image you picked, as a playlist cover: cropped square and drawn at 640 px as a JPEG, so the library
// stays small (about 80 KB a cover) and the cover loads at once. Profile pictures are 256 px.
// WebKit's file picker ignores accept="image/*", so in the app the native one, showing only images, picks it.
const pickImage = (input: HTMLInputElement | null, use: (image: Blob) => unknown) =>
  canHaveFiles ? openFile({ filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "gif", "webp", "heic", "avif", "bmp", "tif", "tiff"] }], title: "Choose Image" }).then((p) => p && fetch(convertFileSrc(p)).then((r) => r.blob()).then(use)).catch(report) : input?.click();
// wide: width over height (a profile banner is 3:1, at 960 px).
async function coverFrom(file: Blob, size = 640, wide = 1) {
  const img = await createImageBitmap(file);
  const h = Math.min(img.height, img.width / wide), w = h * wide;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(Math.min(size, w)); canvas.height = Math.round(canvas.width / wide);
  canvas.getContext("2d")!.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}

// Crop a picked image before it's used: drag to move it, scroll or the slider to zoom. Pictures show the circle they'll be
// cut to; banners their 3:1. Saves as coverFrom does: a JPEG at most size px wide.
type Crop = { image: Blob; wide: number; size: number; use: (url: string) => unknown };
function Cropper({ image, wide, size, use, onClose }: Crop & { onClose: () => void }) {
  const W = wide > 1 ? 480 : 300, H = W / wide;
  const [img, setImg] = useState<HTMLImageElement>(), [zoom, setZoom] = useState(1), [at, setAt] = useState({ x: 0, y: 0 });
  useEffect(() => { const url = URL.createObjectURL(image), i = new Image(); i.onload = () => (setImg(i), setAt({ x: (W - i.width * Math.max(W / i.width, H / i.height)) / 2, y: (H - i.height * Math.max(W / i.width, H / i.height)) / 2 })); i.onerror = () => (report(new Error("Couldn’t open that image")), onClose()); i.src = url; return () => URL.revokeObjectURL(url); }, [image]);
  if (!img) return null;
  const fit = Math.max(W / img.width, H / img.height), scale = fit * zoom;
  // Keeps the image covering the frame, whatever the move or zoom.
  const clamp = (x: number, y: number, s = scale) => ({ x: Math.min(0, Math.max(W - img.width * s, x)), y: Math.min(0, Math.max(H - img.height * s, y)) });
  // Zooms round the frame's centre, so what you're looking at stays put.
  const zoomTo = (z: number) => { z = Math.min(4, Math.max(1, z)); const s = fit * z; setZoom(z); setAt(clamp(W / 2 - (W / 2 - at.x) * s / scale, H / 2 - (H / 2 - at.y) * s / scale, s)); };
  const drag = (e: React.PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const { x, y } = at, sx = e.clientX, sy = e.clientY, move = (m: PointerEvent) => setAt(clamp(x + m.clientX - sx, y + m.clientY - sy)); const el = e.currentTarget as HTMLElement; el.addEventListener("pointermove", move); el.addEventListener("pointerup", () => el.removeEventListener("pointermove", move), { once: true }); };
  const save = () => { const c = document.createElement("canvas"), sw = W / scale; c.width = Math.round(Math.min(size, sw)); c.height = Math.round(c.width / wide); c.getContext("2d")!.drawImage(img, -at.x / scale, -at.y / scale, sw, H / scale, 0, 0, c.width, c.height); use(c.toDataURL("image/jpeg", 0.86)); onClose(); };
  return <Modal label={wide > 1 ? "Crop Banner" : "Crop Picture"} onClose={onClose} className="w-[min(540px,100%)]">
    <div className="flex flex-col items-center gap-4 p-5">
      <h2 className="self-start text-[18px] font-display font-extrabold tracking-[-0.02em]">{wide > 1 ? "Crop Banner" : "Crop Picture"}</h2>
      <div onPointerDown={drag} onWheel={(e) => zoomTo(zoom - e.deltaY / 300)} className="crop-frame" data-round={wide > 1 ? undefined : ""} style={{ width: W, height: H }}>
        <img src={img.src} alt="" draggable={false} style={{ width: img.width * scale, height: img.height * scale, translate: `${at.x}px ${at.y}px` }} />
      </div>
      <label className="flex w-full max-w-[300px] items-center gap-3 text-muted"><ZoomOut size={16} /><input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => zoomTo(+e.target.value)} aria-label="Zoom" autoFocus className="flex-1 accent-(--color-accent)" /><ZoomIn size={16} /></label>
      <div className="flex gap-2 self-end">
        <button type="button" onClick={onClose} className="press rounded-full px-5 py-2 text-[13px] font-semibold text-muted hover:text-ink">Cancel</button>
        <button type="button" onClick={save} className="press rounded-full bg-accent px-5 py-2 text-[13px] font-semibold text-paper">Save</button>
      </div>
    </div>
  </Modal>;
}

const copyLink = (link: string, detail = link) => navigator.clipboard.writeText(link).then(() => notify({ text: "Link Copied", detail }), report);

// Someone's public playlist, from its link: play it, or save a copy to your library.
export function SharedPage({ id }: { id: string }) {
  const online = useOnline();
  const { data, error } = useAsync(() => (canSignIn ? sharedPlaylist(id) : Promise.reject(new Error("Accounts aren’t set up"))), [id, online]);
  const at = data?.at ?? id, kept = useLibrary((l) => l.playlists.find((x) => x.saved?.at === at)?.id);
  const meId = useAccount((s) => s.user?.id), profile = useAccount((s) => s.profile), me = meId ? { ...profile, name: profile?.name ?? "", id: meId } : undefined; // picked apart: a new object from the selector would redraw forever
  const [query, setQuery] = useState(""), [order, setOrder] = useState<TrackSort>("custom");
  if (data === null) return <Lost title="No longer shared" text="This playlist isn’t shared any more." />;
  if (!data && error) return <Lost why={error} title="Couldn’t open this playlist" text="Check your connection and try again." />;
  if (!data) return <PageLoader say="Fetching the tracklist…" />;
  const p = data.playlist;
  const owner = (data.at ?? id).split("/")[0], saved = savers(data.savers ?? [], kept, me);
  const q = query.trim();
  const shown = sorted(q ? p.tracks.filter((t) => matches(t, q)) : p.tracks, order).map((r) => r.t);

  return (
    <Record
      cover={<PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} />}
      name={p.name}
      title={<h1 className="rec-title"><Label title={p.name} /></h1>}
      about={p.about && <Blurb text={p.about} />}
      who={<Owner profile={data.owner} id={owner} />}
      meta={<><Seen on /> · {count(p.tracks.length)}{saved.length > 0 && <> · <Savers who={saved} /></>}</>}
      tracks={shown}
      actions={
        <>
          <ShuffleButton icon={24} className={shuffleGhost} />
          <SaveCopy p={p} kept={kept} saved={{ at, by: data.owner }} />
          <MoreButton menu={() => popup([...listItems(shown), { item: "Separator" }, { text: "Copy Link", icon: Link, action: () => copyLink(sharedLink(id)) }])} />
        </>
      }
      tools={p.tracks.length > 0 && <PlaylistSearch value={query} onChange={setQuery} label="Search in Playlist" />}
    >
      {p.tracks.length ? shown.length ? <TrackList tracks={shown} numbered order={order} onOrder={setOrder} /> : <Empty className="mx-3" title="No matches" text={`No songs match “${q}”.`} /> : <Empty className="mx-3" title="Nothing in it yet" text="Find a song and add it from its ⋯ menu." action={findSongs} />}
    </Record>
  );
}

// The save count as you see it: you're in it the moment you save it and gone when you remove it, before the server knows.
const savers = (all: (Profile & { id: string })[], kept: string | undefined, me?: (Profile & { id: string }) | null) => {
  const rest = all.filter((s) => s.id !== me?.id);
  return kept && me ? [me, ...rest] : rest;
};

// Saving someone's playlist puts it in your Library once, as Spotify's ✓: clicking it again removes it (asked first).
function SaveCopy({ p, kept, saved }: { p: Playlist; kept?: string; saved: NonNullable<Playlist["saved"]> }) {
  const label = kept ? "Remove from Your Library" : "Save to Your Library";
  return (
    <button onClick={() => (kept ? warn(`Remove “${p.name}” from Library?`, "Remove", () => deletePlaylist(kept), "This will remove it from your Library.") : copyPlaylist(p, saved))} aria-pressed={!!kept} aria-label={label} title={label} className={ghost}>
      <Ring on={!!kept}>{kept ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.6} />}</Ring>
    </button>
  );
}

// How many saved a playlist, with their faces; clicking lists them, each opening their profile.
function Savers({ who }: { who: (Profile & { id: string })[] }) {
  const menu = () => popup(who.map((s) => ({ item: "Header", node: <span className="flex items-center gap-2.5"><Avatar profile={s} className="size-7 text-xs" /><span className="min-w-0"><span className="block truncate font-semibold">{s.name || "Someone"}</span>{s.handle && <span className="block truncate text-xs text-muted">@{s.handle}</span>}</span></span>, action: () => open({ name: "profile", id: s.handle ? `@${s.handle}` : s.id }) })));
  return (
    <button onClick={menu} title={who.map((s) => s.name || "Someone").join(", ")} className="hover:underline">
      {plural(who.length, "save")}
    </button>
  );
}

// A playlist you saved follows its owner's while you look at it; one they stopped sharing leaves your Library.
function FollowSaved({ id, at }: { id: string; at: string }) {
  useEffect(() => void (navigator.onLine && sharedPlaylist(at).then((d) => (d ? followSaved(id, d.playlist) : (back(), unshared(id))), () => {})), [id, at]);
  return null;
}

// Whose playlist it is, as Spotify shows it under the title: their picture and name, opening their profile.
function Owner({ profile, id }: { profile: Profile; id?: string }) {
  return (
    <button onClick={() => id && open({ name: "profile", id: profile.handle ? `@${profile.handle}` : id })} className="flex min-w-0 items-center gap-2 hover:underline">
      <Avatar profile={profile} className="size-6 text-[11px]" /> <span className="truncate">{profile.name || "Someone"}</span>
    </button>
  );
}

// Who can open a playlist: anyone with the link, or only you.
const Seen = ({ on }: { on: boolean }) => <span className="inline-flex items-center gap-1 align-[-2px]">{on ? <Globe size={13} strokeWidth={2.2} /> : <Lock size={13} strokeWidth={2.2} />}{on ? "Public" : "Private"}</span>;

// A picture, or a deterministic blob avatar made from your @handle (Mixtape §16).
function Avatar({ profile, className }: { profile?: Profile; className: string }) {
  return <img src={avatarSrc(profile)} alt="" className={`shrink-0 rounded-full bg-ink/[0.06] object-cover ${className}`} />;
}

// Someone's profile: their name, picture and bio, and the playlists they've made public. Your own shows all your
// playlists, public ones first, and Edit Profile opens Discord's kind of editor: choices on the left, your page live on the right.
// Before Mixtape 1.0 (22 Dec 2026), everyone here is early.
const ONE_POINT_OH = Date.UTC(2026, 11, 22);
// Theme pairs for the banner and the page's wash, like a Discord profile theme. "Auto" takes the picture's colour.
const THEMES: [string, string][] = [["#ff5a1f", "#ffb020"], ["#ff3d7f", "#7a5cff"], ["#2fb5ff", "#20e3b2"], ["#7a5cff", "#1b1b3a"], ["#20c46b", "#d6f25c"], ["#ffd166", "#ef476f"], ["#111114", "#4a4a52"], ["#f2efe9", "#c9b8a6"]];
// Name styles (Discord's Display Name Style), from the app's own display font stretched and squeezed, plus a serif and a mono.
const FONTS: [string, string][] = [["", "Bold"], ["wide", "Wide"], ["tall", "Tall"], ["serif", "Serif"], ["mono", "Mono"], ["fade", "Gradient"]];
// Name colours: your theme's first, then a few bright ones. The theme one follows your theme as it changes.
const INKS = ["var(--profile-tone)", "#ff5a1f", "#ff3d7f", "#7a5cff", "#2fb5ff", "#20c46b", "#ffd166"];
// Frames around your picture (Discord's avatar decoration): a ring in your theme turning, a soft glow, or a ring of ticks beating like a speaker.
const FRAMES: [string, string][] = [["", "None"], ["halo", "Halo"], ["glow", "Glow"], ["wave", "Beat"]];
// Flair your listening earns, worked out from your plays (snapOf) and shown beside your badges once you pick it.
const FLAIR: Record<string, [string, string, LucideIcon]> = {
  night: ["Night Owl", "A third of your plays are after 10 pm", Moon],
  early: ["Early Bird", "A fifth of your plays are before 9 am", Sunrise],
  fan: ["Superfan", "A quarter of your plays are one artist", Heart],
  explorer: ["Explorer", "50 artists or more in 90 days", Compass],
  marathon: ["Marathoner", "10 hours or more in a week", Flame],
  digger: ["Crate Digger", "You play your own music files", Disc3],
  genre: ["Top Genre", "The genre you play most", Music2],
};
// Flair that names something: the artist you're a superfan of, or your genre.
const flairName = (k: string, snap?: Snap) => k === "fan" && snap?.fan ? `${snap.fan} Superfan` : k === "genre" && snap?.genre ? snap.genre : FLAIR[k][0];
// Widgets: cards made from your listening, off until you switch them on.
const WIDGETS: [string, string, string][] = [["stats", "Listening Clock", "Your hours this week and when in the day you listen"], ["top", "Top Artists", "Your five most played artists lately"], ["repeat", "On Repeat", "Five songs you can't stop playing"], ["recent", "Recently Played", "The last songs you played"]];
// The bio links what it can: web addresses open in the browser, and @someone opens their profile.
const richBio = (text: string) => text.split(/(https?:\/\/[^\s]+|@[a-z0-9_.]{3,30})/gi).map((s, i) =>
  i % 2 === 0 ? s : s.startsWith("@") ? <button key={i} onClick={() => open({ name: "profile", id: s.toLowerCase() })} className="profile-link">{s}</button> : <button key={i} onClick={() => openLink(s)} className="profile-link">{s.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</button>);
const toneOf = (p: Profile, hue?: string) => { const tone = p.colors?.[0] ?? hue ?? "var(--color-accent)"; return { "--profile-tone": tone, "--profile-tone2": p.colors?.[1] ?? tone } as CSSProperties; };
// Your widgets' and flair's numbers, from the plays Home reads (readTaste). Nothing when history is off.
async function snapOf(): Promise<Snap | undefined> {
  if (!useSettings.getState().history) return;
  const t = await readTaste(), genre = (await genreFor(t).catch(() => undefined))?.name, n = Math.max(1, t.total), h = t.hours, peak = Math.max(1, ...h), at = (hs: number[]) => hs.reduce((s, i) => s + h[i], 0) / n, enough = t.total >= 20;
  const earned = Object.keys(FLAIR).filter((k) => ({ night: enough && at([22, 23, 0, 1, 2, 3]) >= 1 / 3, early: enough && at([5, 6, 7, 8]) >= 0.2, fan: enough && (t.top[0]?.n ?? 0) / n >= 0.25, explorer: t.artists >= 50, marathon: t.week >= 36e3, digger: t.local >= 5, genre: !!genre })[k]);
  // The last five different songs, newest first, with when each was played.
  const recent: { t: Track; at: number }[] = [];
  let looked = 0;
  await plays((p) => (!recent.some((r) => r.t.id === p.t.id) && recent.push({ t: slimTrack(p.t), at: p.at }), recent.length < 5 && ++looked < 200)).catch(() => {});
  return { genre, recent, top: t.top.slice(0, 5).map((a) => ({ name: a.name, id: a.id, thumb: a.tracks[0]?.thumb })), repeat: (t.repeat.length ? t.repeat : t.most).slice(0, 5).map(slimTrack), week: Math.round(t.week / 60), songs: t.played.size, artists: t.artists, hours: h.map((x) => Math.round((x / peak) * 100)), earned, ...(earned.includes("fan") && { fan: t.top[0].name }) };
}
type Badge = [string, string, LucideIcon];

export function ProfilePage({ id }: { id: string }) {
  const online = useOnline(), ns = useSettings((s) => s.look) === "nonchalant";
  const me = useAccount((s) => s.user?.id);
  const mine = useAccount((s) => s.user?.id === id || (!!s.profile?.handle && id === `@${s.profile.handle}`));
  const synced = useAccount((s) => (mine ? s.synced : 0)); // your own: as it is after each sync
  const own = useAccount((s) => (mine ? s.profile : undefined)), playlists = useLibrary((s) => s.playlists);
  const followingMap = useFriends((s) => s.following);
  const { data, error } = useAsync(() => (canSignIn ? publicProfile(id) : Promise.reject(new Error("Accounts aren’t set up"))), [id, online, synced]);
  const profile = own ?? data?.profile;
  const pic = profile && avatarSrc(profile), { data: hue } = useAsync(() => (pic ? hueOf(pic) : Promise.resolve(undefined)), [pic]);
  // What they're playing now: yours from the player, a friend's from their shared activity.
  const friendNow = useFriends((s) => s.items.find((f) => f.id === data?.id && f.playing)?.track);
  // On someone else's profile: which of the people you follow follow them too, as Instagram does.
  const friends = useFriends((s) => s.items), other = !mine && data?.id;
  const { data: mutual } = useAsync(() => (other && friends.length ? table<{ follower_id: string }[]>(`follows?select=follower_id&following_id=eq.${other}&follower_id=in.(${friends.map((f) => f.id).join(",")})`).then((rows) => {
    const names = rows.map((r) => friends.find((f) => f.id === r.follower_id)?.name).filter(Boolean);
    return !names.length ? undefined : names.length < 3 ? `Followed by ${names.join(" and ")}` : `Followed by ${names[0]}, ${names[1]} and ${names.length - 2} other${names.length > 3 ? "s" : ""} you follow`;
  }).catch(() => undefined) : undefined), [other, friends.length]);
  const [editing, setEditing] = useState(false), [blockedNow, setBlocked] = useState<boolean>(), [follows, setFollows] = useState<"followers" | "following">();
  // Your widgets and flair keep up with your listening: worked out again each visit, published only when they changed.
  const showing = !!(own?.widgets?.length || own?.flair?.length);
  useEffect(() => void (mine && showing && snapOf().then((snap) => JSON.stringify(snap) !== JSON.stringify(useAccount.getState().profile?.snap) && setProfile({ snap }))), [mine, showing]);
  if (data === null) return <Lost title="No profile here" text="There’s no Mixtape profile here any more." />;
  if (!data && error) return <Lost why={error} title="Couldn’t open this profile" text="Check your connection and try again." />;
  if (!data || !profile) return <PageLoader say="Knocking on their door…" />;
  const name = profile.name || "Mixtape Listener";
  const uid = data.id;
  const isFollowing = uid ? (followingMap[uid] ?? !!data.is_following) : false;
  const followerCount = (data.followers ?? 0) + (uid && followingMap[uid] !== undefined && followingMap[uid] !== !!data.is_following ? (followingMap[uid] ? 1 : -1) : 0);
  const blocked = blockedNow ?? !!data.blocked, failed = (e: unknown) => notify({ text: e instanceof Error ? e.message : "Something went wrong", warn: true });
  // Block asks first; Report picks a reason and sends it, nothing more.
  const reasons = ["Offensive name or picture", "Offensive playlists", "Spam", "Pretending to be someone", "Something else"];
  const more = (e: { currentTarget: HTMLElement }) => uid && pick([
    { text: "Report…", icon: Flag, items: reasons.map((r) => ({ text: r, action: () => void reportUser(uid, r).catch(failed) })) },
    blocked ? { text: `Unblock ${name}`, icon: Ban, action: () => void unblockUser(uid, name).then(() => setBlocked(false), failed) }
      : { text: `Block ${name}`, icon: Ban, action: () => warn(`Block ${name}?`, "Block", () => void blockUser(uid, name).then(() => setBlocked(true), failed), "You’ll stop following each other, and they won’t find you, see your profile or what you play, or ask you to Jam. They aren’t told.") },
  ], e.currentTarget);
  const toggleFollowPerson = () => {
    if (!uid) return;
    void (isFollowing ? unfollowUser(uid, name) : followUser(uid, name)).catch((e) => notify({ text: e instanceof Error ? e.message : "Couldn’t update follow", warn: true }));
  };
  // Yours: every playlist, split into public and private. Theirs: only what they've made public.
  type Tile = { id: string; name: string; cover?: string; count: number; tracks: Track[]; public: boolean };
  const shown: Tile[] = mine ? playlists.map((p) => ({ id: p.id, name: p.name, cover: p.cover, count: p.tracks.length, tracks: p.tracks, public: !!p.public })) : data.playlists.map((p) => ({ ...p, tracks: p.thumbs.map((thumb, i) => ({ id: `${i}`, title: "", artists: [], thumb: thumb ?? undefined })), public: true }));
  const pub = shown.filter((p) => p.public), priv = shown.filter((p) => !p.public);
  // Pinned, like Liner's: up to three public playlists shown big above the rest.
  const pins = (profile.pinned ?? []).map((k) => pub.find((p) => p.id === k)).filter((p): p is Tile => !!p), rest = pub.filter((p) => !pins.includes(p));
  const pin = (p: Tile) => { const now = profile.pinned ?? []; setProfile({ pinned: now.includes(p.id) ? now.filter((k) => k !== p.id) : [...now.filter((k) => pub.some((q) => q.id === k)), p.id].slice(-3) }); };
  const stats: [string, number][] = [[pub.length === 1 ? "Public Playlist" : "Public Playlists", pub.length], [followerCount === 1 ? "Follower" : "Followers", Math.max(0, followerCount)], ["Following", data.following ?? 0]];
  // Badges come from what anyone can see, so they mean the same on every profile.
  const badges = ([
    profile.since && profile.since < ONE_POINT_OH && ["Early Listener", "Here before Mixtape 1.0", Sprout],
    pub.length >= 5 && ["Curator", "Five or more public playlists", ListMusic],
    followerCount >= 10 && ["Crowd Favourite", "Ten or more followers", Sparkles],
  ].filter(Boolean)) as Badge[];
  const go = (p: { id: string }) => open(mine ? { name: "playlist", id: p.id } : { name: "shared", id: `${uid ?? id}/${p.id}` });
  // Like the playlist's own ⋯ menu, cut down: play it, queue it, share it, and for yours, show or hide it here.
  const theirs = (p: Tile, use: (ts: Track[]) => void) => () => void sharedPlaylist(`${uid ?? id}/${p.id}`).then((d) => d && use(d.playlist.tracks), report);
  const menu = (p: Tile) => {
    const from = libraryKey("playlist", p.id), link = mine ? playlistLink(p.id) : sharedLink(`${uid ?? id}/${p.id}`);
    popup([
      { text: "Play", icon: Play, action: mine ? () => playList(p.tracks, from) : theirs(p, (ts) => playList(ts)) },
      ...(mine ? listItems(p.tracks, from, p.id) : [{ text: "Play Next", icon: ListStart, action: theirs(p, (ts) => enqueue(ts, true)) }, { text: "Add to Queue", icon: ListEnd, action: theirs(p, (ts) => enqueue(ts, false)) }]),
      { item: "Separator" as const },
      ...(p.public ? [{ text: "Copy Link", icon: Link, action: () => copyLink(link) }] : []),
      ...(mine && p.public ? [pins.includes(p) ? { text: "Unpin from Profile", icon: PinOff, action: () => pin(p) } : { text: "Pin to Profile", icon: Pin, action: () => pin(p) }] : []),
      ...(mine ? [
        p.public ? { text: "Make Private", icon: Lock, action: () => setPublic(p.id, false) } : { text: "Make Public", icon: Globe, action: () => setPublic(p.id, true) },
        { text: "Duplicate", icon: Copy, action: () => open({ name: "playlist", id: duplicatePlaylist(p.id)! }) },
        { item: "Separator" as const },
        { text: "Delete Playlist", icon: Trash2, action: () => warn(`Delete “${p.name}” from Library?`, "Delete", () => deletePlaylist(p.id), "This will delete it from your Library.") },
      ] : []),
    ]);
  };
  const grid = (list: Tile[]) => (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-6">
      {list.map((p) => (
        <li key={p.id} className="relative" onContextMenu={(e) => (e.preventDefault(), menu(p))}>
          <button onClick={() => go(p)} aria-label={`Open ${p.name}`} className="hit" />
          <div className="pointer-events-none relative aspect-square w-full overflow-hidden rounded-xl bg-ink/[0.06] shadow-sm"><PlaylistCover id={p.id} cover={p.cover} tracks={p.tracks} /></div>
          <div className="sys pointer-events-none mt-2.5 truncate text-[16px] font-semibold tracking-[-0.01em]">{p.name}</div>
          <div className="sys pointer-events-none truncate text-[14px] text-muted">{count(p.count)}</div>
        </li>
      ))}
    </ul>
  );
  return (
    <div className={`profile-page animate-enter ${ns ? "ns-page" : ""}`} style={toneOf(profile, hue)}>
      <ProfileFace profile={profile} stats={stats} badges={badges} mine={mine} mutual={mutual} onCounts={me && uid ? setFollows : undefined} onEdit={() => setEditing(true)} now={mine ? <MyNow /> : friendNow && <NowCard t={friendNow} paused={false} />} pinned={pins.length > 0 && (
        // Pinned playlists like Liner's: big covers with the name on them, a card of their own beside the rest.
        <section key="pins" className="profile-card profile-pinned">
          <h2>Pinned Playlists</h2>
          <ul>{pins.map((p) => (
            <li key={p.id} onContextMenu={(e) => (e.preventDefault(), menu(p))}>
              <button onClick={() => go(p)} aria-label={`Open ${p.name}`}>
                <PlaylistCover id={p.id} cover={p.cover} tracks={p.tracks} />
                <span className="profile-pin" aria-hidden="true"><Pin size={13} className="fill-current" /></span>
                <span className="profile-pin-name"><b>{p.name}</b><small>{count(p.count)}</small></span>
              </button>
            </li>
          ))}</ul>
        </section>
      )} actions={<>
        {mine && <button onClick={() => setEditing(true)}><Pencil size={15} />Edit profile</button>}
        {!mine && me && uid && (blocked ? <button onClick={() => void unblockUser(uid, name).then(() => setBlocked(false), failed)}><Ban size={15} />Unblock</button>
          : <button onClick={toggleFollowPerson} aria-pressed={isFollowing}>{isFollowing ? <UserCheck size={16} /> : <UserPlus size={16} />}{isFollowing ? "Following" : "Follow"}</button>)}
        <button onClick={() => copyLink(profileLink(id, profile.handle))}><Link size={15} />Copy link</button>
        {!mine && me && uid && <button onClick={more} aria-label="More" title="More"><Ellipsis size={16} /></button>}
        {mine && <span className="profile-tip"><GripVertical size={14} aria-hidden /><b>Tip</b> Drag a card to rearrange</span>}
      </>} />
      <div className="profile-collection">
        {(rest.length > 0 || !pins.length) && <Section title="Public Playlists">
          {rest.length ? grid(rest) : (
            <div className="profile-empty">
              <span className="profile-sleeve" aria-hidden="true"><Disc3 size={32} strokeWidth={1.2} /></span>
              <div><p className="font-semibold">{!mine ? "No public playlists yet" : shown.length ? "Nothing public yet" : "Make your first playlist"}</p>
                {mine && <><p className="mt-1 text-sm text-muted">{shown.length ? "Right-click a playlist below and choose Make Public to show it here." : "Playlists you make show here, and you choose which ones everyone can see."}</p>
                {!shown.length && <button onClick={() => showLibrary("playlists")} className="press mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent">Open library <ChevronRight size={14} /></button>}</>}
              </div>
            </div>
          )}
        </Section>}
        {mine && priv.length > 0 && <Section title="Private Playlists">{grid(priv)}</Section>}
      </div>
      {follows && uid && <FollowsDialog id={uid} name={name} start={follows} counts={[stats[1][1], stats[2][1]]} onClose={() => setFollows(undefined)} />}
      {editing && <ProfileSheet profile={profile} lists={pub} hue={hue} stats={stats} badges={badges} ns={ns} onClose={() => setEditing(false)} />}
    </div>
  );
}

// The top of a profile: banner, picture and status, name and badges, then the cards. The page and Edit Profile's
// live preview both draw it; mine adds the edit buttons, which the preview leaves out.
// The Beat frame: 48 bars round the picture, each with its own tempo and start so they never move as one.
const BEAT = Array.from({ length: 48 }, (_, i) => [i * 7.5, .38 + ((i * 37) % 29) / 40, -((i * 53) % 41) / 30]);
function Beat() {
  const id = useId();
  return <svg className="profile-beat" viewBox="0 0 100 100" aria-hidden>
    <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--profile-tone)" /><stop offset="1" stopColor="var(--profile-tone2)" /></linearGradient></defs>
    <g fill={`url(#${id})`}>{BEAT.map(([a, d, w]) => <g key={a} transform={`rotate(${a} 50 50)`}><rect x="49.1" y="1.5" width="1.8" height="10" rx=".9" style={{ "--d": `${d}s`, "--w": `${w}s` } as CSSProperties} /></g>)}</g>
  </svg>;
}
// Their local time, kept current to the minute.
function LocalTime({ tz }: { tz: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 3e4); return () => clearInterval(t); }, []);
  try { return <>{new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz })}</>; } catch { return null; }
}
function ProfileFace({ profile, stats, badges, mine, onEdit, actions, now, pinned, mutual, onCounts }: { profile: Profile; stats: [string, number][]; badges: Badge[]; mine?: boolean; mutual?: string; onEdit?: () => void; onCounts?: (which: "followers" | "following") => void; actions?: ReactNode; now?: ReactNode; pinned?: ReactNode }) {
  const song = profile.song, { data: songHue } = useAsync(() => { const src = song && art(song.thumb, 120); return src ? hueOf(src) : Promise.resolve(undefined); }, [song?.thumb]);
  const [crop, setCrop] = useState<Crop>(), cropPicture = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => setProfile({ avatar }) }), cropBanner = (image: Blob) => setCrop({ image, wide: 3, size: 960, use: (banner) => setProfile({ banner }) });
  const picture = useRef<HTMLInputElement>(null), choosePicture = () => pickImage(picture.current, cropPicture);
  const banner = useRef<HTMLInputElement>(null), chooseBanner = () => pickImage(banner.current, cropBanner);
  const snap = profile.snap, [statusing, setStatusing] = useState(false);
  const hide = (w: string, name: string): ProfileCard[3] => mine && [`Hide ${name}`, () => setProfile({ widgets: profile.widgets?.filter((x) => x !== w) })];
  const flair = (profile.flair ?? []).filter((f) => FLAIR[f] && snap?.earned.includes(f));
  return <>
    {/* The banner: your picture, or your theme's two colours, fading into the page. */}
    <div className="profile-banner group/banner" style={profile.banner ? { backgroundImage: `url(${profile.banner})` } : undefined}>
      {mine && <>
        <button onClick={() => (profile.banner ? popup([{ text: "Choose Banner…", icon: ImagePlus, action: chooseBanner }, { text: "Remove Banner", icon: ImageOff, action: () => setProfile({ banner: undefined }) }]) : chooseBanner())} className="profile-banner-edit"><ImagePlus size={15} />{profile.banner ? "Change Banner" : "Add Banner"}</button>
        <input ref={banner} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && cropBanner(e.target.files[0]), (e.target.value = ""))} />
        {crop && <Cropper {...crop} onClose={() => setCrop(undefined)} />}
      </>}
    </div>
    <header className="profile-mast">
      <div className="profile-avatar" data-frame={profile.frame || undefined}>
        {profile.frame === "wave" && <Beat />}
        {mine ? <>
          {/* Yours: hover shows it's changeable, as in Account. */}
          <button onClick={() => (profile.avatar ? popup([{ text: "Choose Picture…", icon: ImagePlus, action: choosePicture }, { text: "Remove Picture", icon: ImageOff, action: () => warn("Remove your picture?", "Remove", () => setProfile({ avatar: undefined })) }]) : choosePicture())} aria-label="Change Picture" title="Change Picture" className="press group/avatar relative rounded-full">
            <Avatar profile={profile} className="profile-portrait" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100"><ImagePlus size={26} /></span>
          </button>
          <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && cropPicture(e.target.files[0]), (e.target.value = ""))} />
        </> : <Avatar profile={profile} className="profile-portrait" />}
        {/* The status bubble, as Discord's: what's on your mind, or for you an invitation to set one. */}
        {(profile.status || (mine && onEdit)) && (mine
          ? <button onClick={() => setStatusing(true)} className={`profile-status ${profile.status ? "" : "profile-status-empty"}`}>{profile.status || <><Plus size={13} />Song of the day?</>}</button>
          : <p className="profile-status">{profile.status}</p>)}
        {statusing && <StatusSheet profile={profile} onClose={() => setStatusing(false)} />}
      </div>
      <div className="profile-identity">
        <div className="profile-namerow">
          <h1 data-font={profile.font || undefined} style={profile.ink ? { "--name-ink": profile.ink } as CSSProperties : undefined}>{profile.name || "Mixtape Listener"}</h1>
          {/* The profile song, MySpace-style, right by your name: the whole chip plays it (only when asked). */}
          {song && <ProfileTune song={song} hue={songHue} />}
        </div>
        <div className="profile-line">
          {profile.handle && <span className="profile-handle"><i>@</i>{profile.handle}</span>}
          {profile.pronouns && <span className="profile-pronouns">{profile.pronouns}</span>}
          <span>{onCounts ? <button onClick={() => onCounts("followers")} className="profile-count"><b>{stats[1][1].toLocaleString()}</b> {stats[1][0].toLowerCase()}</button> : <><b>{stats[1][1].toLocaleString()}</b> {stats[1][0].toLowerCase()}</>}</span>
          {profile.place && <span className="profile-place"><MapPin size={13} />{profile.place}{profile.tz && <> · <LocalTime tz={profile.tz} /></>}</span>}
          {profile.since && <span>Joined {new Date(profile.since).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span>}
        </div>
        {/* Badges and the flair you chose, on a row of their own under the facts. */}
        {badges.length + flair.length > 0 && <ul className="profile-badges">
            {badges.map(([label, why, Icon]) => <li key={label} title={`${label}: ${why}`}><Icon size={13} strokeWidth={2.25} /><span>{label}</span></li>)}
            {flair.map((f) => { const [, why, Icon] = FLAIR[f]; return <li key={f} className="profile-flair" title={f === "fan" && snap?.fan ? `Superfan of ${snap.fan}` : why}><Icon size={13} strokeWidth={2.25} /><span>{flairName(f, snap)}</span></li>; })}
        </ul>}
        {mutual && <p className="profile-mutual">{mutual}</p>}
        {actions && <div className="profile-actions">{actions}</div>}
      </div>
    </header>
    {/* Two columns, each card dropped into the shorter one by a rough height, so the tops line up and nothing overlaps. */}
    <ProfileCards order={profile.order} onOrder={mine ? (order) => setProfile({ order }) : undefined} list={[
      ["about", <section key="about" className="profile-card profile-about">
        <h2>About me</h2>
        {mine ? <BioField bio={profile.bio} /> : profile.bio ? <p className="profile-bio">{richBio(profile.bio)}</p> : <p className="profile-bio text-muted">No bio yet.</p>}
        <dl className="profile-stats">{stats.map(([label, n], i) => <div key={label} className={i && onCounts ? "profile-count relative" : undefined}>{i > 0 && onCounts && <button onClick={() => onCounts(i === 1 ? "followers" : "following")} aria-label={`${n} ${label}`} className="hit" />}<dt>{label}</dt><dd>{n.toLocaleString()}</dd></div>)}</dl>
        {profile.since && <p className="profile-since"><CalendarDays size={14} />Member since {new Date(profile.since).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</p>}
      </section>, 220],
      !!pinned && ["pinned", pinned, 280, mine && ["Unpin All", () => setProfile({ pinned: [] })]],
      !!now && ["now", now, 140],
      /* Widgets, like Liner's modules: in the order you switched them on. */
      ...(snap ? profile.widgets ?? [] : []).map((w): ProfileCard | false | null => !snap ? null : w === "stats" ? snap.songs > 0 && [w, <ClockCard key={w} snap={snap} />, 260, hide(w, "Listening Clock")]
        : w === "top" && snap.top.length ? [w,
        <section key={w} className="profile-card">
          <h2>Top artists</h2>
          <ol className="profile-top">{snap.top.map((a, i) => <li key={a.name}><button onClick={() => a.id && open({ name: "artist", id: a.id, by: a.name })} title={a.name}><ArtistPic a={a} /><b>{i + 1}</b><span>{a.name}</span></button></li>)}</ol>
        </section>, 250, hide(w, "Top Artists")] : w === "repeat" && snap.repeat.length ? [w,
        <section key={w} className="profile-card">
          <h2>On repeat</h2>
          <ol className="profile-repeat">{snap.repeat.map((t, i) => <li key={t.id}><button onClick={() => play(snap.repeat, i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))}><b>{i + 1}</b><span className="profile-repeat-art"><img src={art(t.thumb, i ? 80 : 160)} alt="" /><Play size={i ? 14 : 18} className="fill-current" /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold"><SongName t={t} /></span><span className="block truncate text-[13px] text-muted"><Artists list={t.artists} /></span></span></button></li>)}</ol>
        </section>, 90 + 52 * snap.repeat.length, hide(w, "On Repeat")] : w === "recent" && snap.recent?.length ? [w,
        <section key={w} className="profile-card">
          <h2>Recently played</h2>
          <ol className="profile-repeat profile-recent">{snap.recent.map(({ t, at }, i, all) => <li key={t.id}><button onClick={() => play(all.map((r) => r.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))}><span className="profile-repeat-art"><img src={art(t.thumb, 80)} alt="" /><Play size={14} className="fill-current" /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold"><SongName t={t} /></span><span className="block truncate text-[13px] text-muted"><Artists list={t.artists} /></span></span><time className="text-[12px] text-muted tabular-nums">{ago(at)}</time></button></li>)}</ol>
        </section>, 70 + 50 * snap.recent.length, hide(w, "Recently Played")] : null),
      /* Yours with no widgets yet: Discord's nudge to show off a bit more. */
      mine && !!onEdit && !profile.widgets?.length && ["nudge",
        <button key="nudge" onClick={onEdit} className="profile-card profile-song-empty profile-nudge">
          <span className="profile-nudge-art" aria-hidden="true"><i /><i /><i /></span>
          <span className="font-semibold text-ink">Show off your listening</span>
          <span className="text-sm text-muted">Add your top artists, what’s on repeat, and your listening clock.</span>
        </button>, 130],
    ]} />
  </>;
}

// A card can carry a way to hide it, offered on right-click (a song or artist inside keeps its own menu).
type ProfileCard = [string, ReactNode, number, ([string, () => void] | false)?];
// Yours can be dragged into a new order: the card lifts and follows the pointer, a dashed outline holds the slot it
// would land in, and the others slide aside (FLIP), as Home's cards do. order: the keys as you last left them.
function ProfileCards({ list, order, onOrder }: { list: (false | null | undefined | 0 | ProfileCard)[]; order?: string[]; onOrder?: (order: string[]) => void }) {
  const cards = list.filter((c): c is ProfileCard => !!c), rank = (k: string, i: number) => { const n = order?.indexOf(k) ?? -1; return n < 0 ? 1e3 + i : n; };
  const [drag, setDrag] = useState<{ k: string; keys: string[]; x: number; y: number; w: number; h: number }>();
  const box = useRef<HTMLDivElement>(null), moved = useRef(false), flipFrom = useRef<Map<string, DOMRect>>(undefined);
  const sorted = drag ? drag.keys.flatMap((k) => cards.filter((c) => c[0] === k)) : cards.map((c, i) => [c, rank(c[0], i)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c);
  // The lifted card's slide home starts from where it hangs, not from its outline.
  const snap = (home?: boolean) => (flipFrom.current = new Map([...box.current!.querySelectorAll("[data-card]")].map((el) => [el.getAttribute("data-card")!, (home && el.querySelector(".profile-slot") && box.current!.querySelector(".profile-lift") || el).getBoundingClientRect()])));
  useLayoutEffect(() => {
    const m = flipFrom.current;
    flipFrom.current = undefined;
    box.current?.querySelectorAll("[data-card]").forEach((el) => { const r = m?.get(el.getAttribute("data-card")!), n = el.getBoundingClientRect(), dx = r ? r.left - n.left : 0, dy = r ? r.top - n.top : 0; if (dx || dy) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { id: "flip", duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }); });
  });
  const grab = (k: string) => (e: React.PointerEvent<HTMLElement>) => {
    moved.current = false;
    if (e.button || (e.target as Element).closest("input, textarea, [contenteditable]")) return;
    const r = e.currentTarget.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, dx = x0 - r.left, dy = y0 - r.top;
    let keys = sorted.map((c) => c[0]), last: string | null | undefined;
    // Placed against the cards' box, which holds absolutely placed things (its container query contains it).
    const go = (ev: PointerEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moved.current = true;
      document.documentElement.classList.add("dragging");
      const b = box.current!.getBoundingClientRect(), still = (n: Element) => !n.getAnimations().some((a) => a.id === "flip"); // a card still sliding aside doesn't count yet
      const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n.hasAttribute("data-card") && still(n))?.getAttribute("data-card");
      // One swap per card you move onto: after it, the pointer has to leave that card first, or the two trade places back and forth.
      if (over !== last && (last = over) && over !== k) { const to = keys.indexOf(over), from = keys.indexOf(k); keys = keys.filter((x) => x !== k); keys.splice(from < to ? keys.indexOf(over) + 1 : keys.indexOf(over), 0, k); snap(); }
      setDrag({ k, keys, x: ev.clientX - b.left - dx, y: ev.clientY - b.top - dy, w: r.width, h: r.height });
    };
    const end = () => {
      removeEventListener("pointermove", go), removeEventListener("pointerup", end), removeEventListener("pointercancel", end);
      if (!moved.current) return;
      document.documentElement.classList.remove("dragging");
      snap(true), setDrag(undefined), onOrder?.(keys);
    };
    addEventListener("pointermove", go), addEventListener("pointerup", end), addEventListener("pointercancel", end);
  };
  const cols: ReactNode[][] = [[], []], h = [0, 0];
  sorted.forEach(([key, node, height, hide], i) => {
    const k = h[1] < h[0] ? 1 : 0, lifted = drag?.k === key;
    h[k] += height + 14;
    cols[k].push(<div key={key} data-card={key} style={{ order: i }} onPointerDown={onOrder && grab(key)} onClickCapture={(e) => moved.current && (e.stopPropagation(), (moved.current = false))} onContextMenu={hide ? (e) => void (!e.defaultPrevented && (e.preventDefault(), popup([{ text: hide[0], icon: EyeOff, action: hide[1] }]))) : undefined}>
      {lifted ? <div className="profile-slot" style={{ height: drag.h }} /> : node}
    </div>);
  });
  // The lifted card sits outside the columns, so the cards sliding aside never carry it or paint over it.
  const held = drag && cards.find((c) => c[0] === drag.k)?.[1];
  return <div ref={box} className="profile-cards"><div className="profile-grid">{cols.map((c, i) => <div key={i} className="profile-col">{c}</div>)}</div>{held && <div className="profile-lift" style={{ left: drag.x, top: drag.y, width: drag.w }}>{held}</div>}</div>;
}

// Listening Clock: a day as 24 bars, the busiest hour lit in your theme, with this week's hours above.
function ClockCard({ snap }: { snap: Snap }) {
  const peak = snap.hours.indexOf(Math.max(...snap.hours)), when = peak >= 22 || peak < 4 ? "after dark" : peak < 9 ? "in the morning" : peak < 17 ? "in the daytime" : "in the evening";
  const hour = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });
  return (
    <section className="profile-card profile-clock">
      <h2>Listening clock</h2>
      <dl className="profile-stats !mt-0 !border-0 !pt-0">
        <div><dt>This week</dt><dd>{snap.week >= 60 ? `${Math.round(snap.week / 6) / 10} h` : `${snap.week} min`}</dd></div>
        <div><dt>Songs · 90 days</dt><dd>{snap.songs.toLocaleString()}</dd></div>
        <div><dt>Artists</dt><dd>{snap.artists.toLocaleString()}</dd></div>
      </dl>
      <div className="profile-bars" role="img" aria-label={`Listens most ${when}, around ${hour(peak)}`}>{snap.hours.map((v, h) => <i key={h} data-peak={h === peak || undefined} style={{ height: `${Math.max(6, v)}%` }} />)}</div>
      <p className="profile-bars-axis" aria-hidden="true"><span>{hour(0)}</span><span>{hour(6)}</span><span>{hour(12)}</span><span>{hour(18)}</span></p>
      <p className="mt-2 text-[13px] text-muted">Mostly {when}, around {hour(peak)}.</p>
    </section>
  );
}
// An artist's photo when YouTube Music has one, else the cover of their song you play most.
function ArtistPic({ a }: { a: Snap["top"][number] }) {
  const { data: p } = useAsync(() => (a.id?.startsWith("UC") ? loadArtist(a.id, a.name).page : Promise.resolve(undefined)), [a.id]);
  const src = p?.banner ? art(p.banner, 160) : a.thumb && art(a.thumb, 160);
  return src ? <img src={src} alt="" /> : <span className="profile-top-none" />;
}

// The profile song in a rounded box as tall as your name: cover, title and artist, tinted by the cover. Click to
// play or pause; the cover shows an EQ while it plays. It reads the player itself, so ticks don't redraw the page.
function ProfileTune({ song, hue }: { song: Track; hue?: string }) {
  const on = useStore((s) => s.queue[s.index]?.id === song.id), { paused } = useAudio(), spin = on && !paused;
  return <button onClick={() => (on ? toggle() : play([song], 0))} onContextMenu={(e) => (e.preventDefault(), trackMenu(song))} aria-label={spin ? `Pause ${song.title}` : `Play ${song.title}`} title="Profile song" data-on={spin || undefined} className="profile-tune" style={hue ? { "--song-tone": hue } as CSSProperties : undefined}>
    {/* A record with the cover as its label, always turning; the label shows Play, or the EQ while it plays. */}
    <span className="profile-disc"><i><img src={art(song.thumb, 160)} alt="" /></i><span>{spin ? <Eq paused={false} /> : <Play size={14} className="fill-current" />}</span></span>
    <span className="min-w-0"><b className="block truncate"><SongName t={song} /></b><span className="block truncate"><Artists list={song.artists} /></span></span>
  </button>;
}

// Listening Now: the song playing, with the EQ moving. Yours reads the player in its own component, so its ticks don't redraw the page.
const NowCard = ({ t, paused }: { t: Track; paused: boolean }) => (
  <section className="profile-card profile-now" onContextMenu={(e) => (e.preventDefault(), trackMenu(t))}>
    <h2>Listening now<Eq paused={paused} /></h2>
    <div className="flex items-center gap-3">
      <img src={art(t.thumb, 120)} alt="" className="size-12 shrink-0 rounded-md bg-disc object-cover" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold"><SongName t={t} /></div>
        <div className="truncate text-sm text-muted"><Artists list={t.artists} /></div>
      </div>
    </div>
  </section>
);
function MyNow() {
  const t = useStore((s) => s.queue[s.index]), { paused } = useAudio();
  return t && !paused ? <NowCard t={t} paused={paused} /> : null;
}

// Set Status, as Discord's: its own little sheet with your picture and the bubble changing as you type, so it
// doesn't send you scrolling through Edit Profile. One tap fills in what's playing.
// Your own bio edits in place: click the prompt (or the pencil once there's a bio) and it becomes a box right there. Enter or clicking away saves, Esc backs out.
function BioField({ bio }: { bio?: string }) {
  const [on, setOn] = useState(false), [text, setText] = useState(""), open = () => (setText(bio ?? ""), setOn(true));
  if (!on) return bio ? <div className="profile-bio-view"><p className="profile-bio">{richBio(bio)}</p><button onClick={open} aria-label="Edit Bio" title="Edit Bio"><Pencil size={14} /></button></div> : <button onClick={open} className="profile-bio text-left text-muted hover:text-ink">Say something about you and your music…</button>;
  const done = (keep: boolean) => (setOn(false), keep && text.trim() !== (bio ?? "") && setProfile({ bio: text.trim() || undefined }));
  return <div className="profile-bio-edit"><textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === "Escape") (e.stopPropagation(), done(false)); else if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), done(true)); }} maxLength={190} rows={3} placeholder={"A few lines about you and your music.\nLinks and @usernames work."} aria-label="Bio" className="profile-bio" /><span>{text.length}/190 · Enter to save</span></div>;
}

function StatusSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [text, setText] = useState(profile.status ?? ""), t = useStore((s) => s.queue[s.index]);
  const save = (status = text.trim()) => (setProfile({ status: status || undefined }), onClose());
  return <Modal label="Set your status" onClose={onClose} className="w-[420px] p-6">
    <h2 className="text-[19px] font-bold tracking-[-0.01em]">Set your status</h2>
    <div className="status-preview"><Avatar profile={profile} className="size-16 rounded-full" /><p className={`profile-status ${text.trim() ? "" : "profile-status-empty"}`}>{text.trim() || "Song of the day?"}</p></div>
    <form onSubmit={(e) => (e.preventDefault(), save())}>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder="🎧 Song of the day? Mood?" aria-label="Status" autoComplete="off" className="h-11 w-full rounded-xl bg-ink/[0.07] px-4 text-[14px] outline-none ring-accent focus:ring-2" />
      {t && <button type="button" onClick={() => setText(`🎧 ${t.title} – ${t.artists.map((a) => a.name).join(", ")}`.slice(0, 60))} className="press mt-2 flex max-w-full items-center gap-2 rounded-full bg-ink/[0.06] py-1 pr-3 pl-1 text-[12px] font-medium text-muted hover:text-ink"><img src={art(t.thumb, 60)} alt="" className="size-5 rounded-full object-cover" /><span className="truncate">Use what's playing: {t.title}</span></button>}
      <div className="mt-6 flex justify-end gap-2">
        {profile.status && <button type="button" onClick={() => save("")} className="press mr-auto rounded-full px-4 py-2 text-[13px] font-semibold text-muted hover:text-ink">Clear Status</button>}
        <button type="button" onClick={onClose} className="press rounded-full bg-ink/[0.07] px-5 py-2 text-[13px] font-semibold hover:bg-ink/[0.12]">Cancel</button>
        <button className="press rounded-full bg-accent px-5 py-2 text-[13px] font-semibold text-paper">Save</button>
      </div>
    </form>
  </Modal>;
}

// Edit Profile, as Discord's: every choice down the left, and on the right your page as everyone will see it,
// changing as you go. Nothing is saved until Save.
function ProfileSheet({ profile, lists, hue, stats, badges, ns, onClose }: { profile: Profile; lists: { id: string; name: string }[]; hue?: string; stats: [string, number][]; badges: Badge[]; ns: boolean; onClose: () => void }) {
  const [edit, setEdit] = useState({ name: profile.name, handle: profile.handle ?? "", pronouns: profile.pronouns ?? "", place: profile.place ?? "", status: profile.status ?? "", bio: profile.bio ?? "", avatar: profile.avatar, banner: profile.banner, colors: profile.colors, song: profile.song, font: profile.font ?? "", ink: profile.ink, frame: profile.frame ?? "", widgets: profile.widgets ?? [], flair: profile.flair ?? [], pinned: (profile.pinned ?? []).filter((k) => lists.some((l) => l.id === k)) });
  const set = (p: Partial<typeof edit>) => setEdit((e) => ({ ...e, ...p }));
  const { data: snap } = useAsync(() => snapOf(), []);
  const picture = useRef<HTMLInputElement>(null), banner = useRef<HTMLInputElement>(null);
  const handleChanged = edit.handle !== (profile.handle ?? ""), free = useFree(handleChanged ? edit.handle : "");
  const bad = handleChanged && (edit.handle.length < 3 || free === false);
  const [busy, setBusy] = useState(false), rudeField = [edit.name, edit.handle, edit.bio, edit.status, edit.pronouns, edit.place].some(rude);
  const [crop, setCrop] = useState<Crop>(), picked = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => set({ avatar }) }), pickedBanner = (image: Blob) => setCrop({ image, wide: 3, size: 960, use: (banner) => set({ banner }) });
  const showing = !!(edit.widgets.length || edit.flair.length);
  const next: Profile = { ...profile, name: edit.name.trim() || profile.name, handle: edit.handle || profile.handle, pronouns: edit.pronouns.trim() || undefined, place: edit.place.trim() || undefined, tz: edit.place.trim() ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined, status: edit.status.trim() || undefined, bio: edit.bio.trim() || undefined, avatar: edit.avatar, banner: edit.banner, colors: edit.colors, song: edit.song, font: edit.font || undefined, ink: edit.ink, frame: edit.frame || undefined, widgets: edit.widgets.length ? edit.widgets : undefined, flair: edit.flair.length ? edit.flair : undefined, pinned: edit.pinned.length ? edit.pinned : undefined, snap: showing ? (snap ?? profile.snap) : undefined };
  const save = () => {
    if (bad || busy) return;
    const { handle: _, ...rest } = next;
    setProfile(rest);
    if (!handleChanged) return onClose();
    setBusy(true);
    void claimHandle(edit.handle).then(onClose, report).finally(() => setBusy(false));
  };
  const tone = edit.colors?.[0] ?? hue ?? "var(--color-accent)", tone2 = edit.colors?.[1] ?? tone;
  const setColor = (i: 0 | 1, c: string) => setEdit((e) => { const pair: [string, string] = [...(e.colors ?? [hue ?? "#ff5a1f", hue ?? "#ff5a1f"])] as [string, string]; pair[i] = c; return { ...e, colors: pair }; });
  const toggle = (k: "widgets" | "flair" | "pinned", v: string) => setEdit((e) => ({ ...e, [k]: e[k].includes(v) ? e[k].filter((x) => x !== v) : [...e[k], v] }));
  const row = "flex items-center gap-3 px-3.5 focus-within:bg-ink/[0.03]", field = "min-w-0 flex-1 bg-transparent py-2.5 outline-none placeholder:text-muted/60", key = "w-[4.5rem] shrink-0 text-[13px] text-muted";
  return (
    <Modal label="Edit Profile" onClose={onClose} className="h-[min(820px,100%)] w-[min(1120px,100%)]">
      <div className="flex min-h-0 flex-1" style={{ "--profile-tone": tone, "--profile-tone2": tone2 } as CSSProperties}>
        <div className="pe-side">
          <header className="flex items-center gap-2 px-5 pt-5 pb-3">
            <h2 className="flex-1 text-[22px] font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Edit Profile</h2>
            <button onClick={onClose} aria-label="Close" className="press grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.08] hover:bg-ink/[0.14]"><X size={16} /></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            <section className="pe-sec">
              <h3>Picture & Banner</h3>
              <div className="grid grid-cols-[96px_1fr] gap-2.5">
                <button onClick={() => (edit.avatar ? popup([{ text: "Choose Picture…", icon: ImagePlus, action: () => pickImage(picture.current, picked) }, { text: "Remove Picture", icon: ImageOff, action: () => set({ avatar: undefined }) }]) : pickImage(picture.current, picked))} className="pe-tile group/t" aria-label={edit.avatar ? "Change Picture" : "Add Picture"}>
                  <Avatar profile={{ ...profile, avatar: edit.avatar }} className="size-16" />
                  <span className="pe-tile-over"><ImagePlus size={18} /></span>
                </button>
                <button onClick={() => (edit.banner ? popup([{ text: "Choose Banner…", icon: ImagePlus, action: () => pickImage(banner.current, pickedBanner) }, { text: "Remove Banner", icon: ImageOff, action: () => set({ banner: undefined }) }]) : pickImage(banner.current, pickedBanner))} className="pe-tile pe-banner group/t" style={edit.banner ? { backgroundImage: `url(${edit.banner})` } : undefined} aria-label={edit.banner ? "Change Banner" : "Add Banner"}>
                  <span className="pe-tile-over"><ImagePlus size={18} />{edit.banner ? "Change Banner" : "Add Banner"}</span>
                </button>
              </div>
              <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && picked(e.target.files[0]), (e.target.value = ""))} />
              <input ref={banner} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && pickedBanner(e.target.files[0]), (e.target.value = ""))} />
              {crop && <Cropper {...crop} onClose={() => setCrop(undefined)} />}
            </section>
            <section className="pe-sec">
              <h3><Palette size={14} />Theme</h3>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => set({ colors: undefined })} aria-pressed={!edit.colors} className="profile-swatch grid place-items-center text-[10px] font-semibold" style={{ background: hue ?? "var(--color-accent)" }}>Auto</button>
                {THEMES.map((pair) => <button key={pair.join()} onClick={() => set({ colors: pair })} aria-pressed={edit.colors?.join() === pair.join()} aria-label={`Theme ${pair.join(" and ")}`} className="profile-swatch" style={{ background: `linear-gradient(135deg, ${pair[0]} 50%, ${pair[1]} 50%)` }} />)}
                <label className="profile-swatch relative overflow-hidden" title="Your own colours" style={{ background: `conic-gradient(from 45deg, ${tone}, ${tone2}, ${tone})` }}>
                  <input type="color" value={edit.colors?.[0] ?? "#ff5a1f"} onChange={(e) => setColor(0, e.target.value)} aria-label="First colour" className="absolute inset-0 h-full w-1/2 cursor-pointer opacity-0" />
                  <input type="color" value={edit.colors?.[1] ?? "#ffb020"} onChange={(e) => setColor(1, e.target.value)} aria-label="Second colour" className="absolute inset-y-0 right-0 h-full w-1/2 cursor-pointer opacity-0" />
                </label>
              </div>
            </section>
            <section className="pe-sec">
              <h3><CaseSensitive size={15} />Name Style</h3>
              <div className="grid grid-cols-3 gap-2">{FONTS.map(([k, label]) => <button key={label} onClick={() => set({ font: k })} aria-pressed={edit.font === k} className="pe-choice"><span className="pe-name" data-font={k || undefined} style={edit.ink ? { "--name-ink": edit.ink } as CSSProperties : undefined}>{(edit.name || profile.name || "Aa").split(" ")[0]}</span><small>{label}</small></button>)}</div>
              {/* The name's colour: plain ink, your theme's, a few bright ones, or your own. */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button onClick={() => set({ ink: undefined })} aria-pressed={!edit.ink} aria-label="Default colour" className="profile-swatch grid place-items-center text-[10px] font-semibold text-paper" style={{ background: "var(--color-ink)" }}>Aa</button>
                {INKS.map((c) => <button key={c} onClick={() => set({ ink: c })} aria-pressed={edit.ink === c} aria-label={c === INKS[0] ? "Theme colour" : `Name colour ${c}`} className="profile-swatch" style={{ background: c }} />)}
                <label className="profile-swatch relative overflow-hidden" title="Your own colour" style={{ background: edit.ink && !INKS.includes(edit.ink) ? edit.ink : "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}>
                  <input type="color" value={edit.ink?.startsWith("#") ? edit.ink : "#ff5a1f"} onChange={(e) => set({ ink: e.target.value })} aria-label="Your own name colour" className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
              </div>
            </section>
            <section className="pe-sec">
              <h3><Sparkle size={14} />Picture Frame</h3>
              <div className="grid grid-cols-4 gap-2">{FRAMES.map(([k, label]) => <button key={label} onClick={() => set({ frame: k })} aria-pressed={edit.frame === k} className="pe-choice"><span className="profile-avatar block" data-frame={k || undefined}><Avatar profile={{ ...profile, avatar: edit.avatar }} className="size-10" />{k === "wave" && <Beat />}</span><small>{label}</small></button>)}</div>
            </section>
            <section className="pe-sec">
              <h3><UserRound size={14} />About You</h3>
              <div className="divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04] text-[14px]">
                <label className={row}><span className={key}>Name</span><input value={edit.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} placeholder="Your name" name="profile-name" autoComplete="off" className={field} /></label>
                <label className={row}>
                  <span className={key}>Username</span>
                  <span className="-mr-2.5 text-muted">@</span>
                  <input value={edit.handle} onChange={(e) => set({ handle: cleanHandle(e.target.value) })} placeholder="username" name="username" autoComplete="off" spellCheck={false} className={field} />
                  {handleChanged && <span className={`shrink-0 text-[12px] ${bad ? "text-tomato-ink" : "text-muted"}`}>{edit.handle.length < 3 ? "Too short" : free === false ? "Taken" : free ? "Available" : "Checking…"}</span>}
                </label>
                <label className={row}><span className={key}>Pronouns</span><input value={edit.pronouns} onChange={(e) => set({ pronouns: e.target.value })} maxLength={24} placeholder="Add your pronouns" name="pronouns" autoComplete="off" className={field} /></label>
                <label className={row}><span className={key}>Location</span><input value={edit.place} onChange={(e) => set({ place: e.target.value })} maxLength={32} placeholder="Your city, with your local time" name="place" autoComplete="address-level2" className={field} /></label>
                <label className={row}><span className={key}>Status</span><input value={edit.status} onChange={(e) => set({ status: e.target.value })} maxLength={60} placeholder="🎧 Song of the day? Mood?" name="status" autoComplete="off" className={field} /></label>
                <label className="flex items-start gap-3 px-3.5 focus-within:bg-ink/[0.03]">
                  <span className={`${key} py-2.5`}>Bio</span>
                  <span className="min-w-0 flex-1">
                    <textarea value={edit.bio} onChange={(e) => set({ bio: e.target.value })} onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && save()} maxLength={190} rows={4} placeholder={"A few lines about you and your music.\nLinks and @usernames work."} name="bio" className={`${field} w-full resize-none`} />
                    <span className="block pb-2 text-right text-[11px] text-muted tabular-nums">{edit.bio.length}/190</span>
                  </span>
                </label>
                <div className={row}>
                  <span className={`${key} py-2.5`}>Song</span>
                  {edit.song ? <>
                    <img src={art(edit.song.thumb, 80)} alt="" className="size-7 shrink-0 rounded bg-disc object-cover" />
                    <span className="min-w-0 flex-1 truncate py-2.5">{edit.song.title}</span>
                    <button onClick={() => set({ song: undefined })} aria-label="Remove Profile Song" className="press shrink-0 text-muted hover:text-ink"><X size={15} /></button>
                  </> : <span className="min-w-0 flex-1 py-2.5 text-[13px] text-muted">Right-click a song → Set as Profile Song</span>}
                </div>
              </div>
            </section>
            <section className="pe-sec">
              <h3><Sparkles size={14} />Flair</h3>
              <p className="pe-hint">Earned from how you listen. Pick up to three to wear.</p>
              <ul className="flex flex-wrap gap-1.5">{Object.entries(FLAIR).map(([k, [, why, Icon]]) => {
                const earned = !!snap?.earned.includes(k), on = edit.flair.includes(k);
                return <li key={k}><button onClick={() => earned && (on || edit.flair.length < 3) && toggle("flair", k)} disabled={!earned} aria-pressed={on} title={earned ? why : `Locked: ${why.charAt(0).toLowerCase()}${why.slice(1)}`} className="pe-flair">{earned ? <Icon size={13} strokeWidth={2.25} /> : <Lock size={12} />}{flairName(k, snap)}</button></li>;
              })}</ul>
            </section>
            <section className="pe-sec">
              <h3><Pin size={14} />Pinned Playlists</h3>
              <p className="pe-hint">{lists.length ? "Up to three public playlists, shown big at the top of your playlists." : "Make a playlist public to pin it here."}</p>
              {lists.length > 0 && <ul className="flex flex-wrap gap-1.5">{lists.map((l) => { const on = edit.pinned.includes(l.id); return <li key={l.id}><button onClick={() => (on || edit.pinned.length < 3) && toggle("pinned", l.id)} aria-pressed={on} className="pe-flair">{on && <Pin size={12} strokeWidth={2.25} />}{l.name}</button></li>; })}</ul>}
            </section>
            <section className="pe-sec">
              <h3><LayoutGrid size={14} />Widgets</h3>
              <p className="pe-hint">{useSettings.getState().history ? "Cards made from your listening, shown in the order you switch them on." : "Turn on listening history in Settings → Privacy to use widgets."}</p>
              <div className="divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]">{WIDGETS.map(([k, label, about]) => <div key={k} className="flex items-center gap-3 px-3.5 py-2.5"><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{label}</span><span className="block text-[12px] text-muted">{about}</span></span><Switch label={label} on={edit.widgets.includes(k)} onChange={() => snap && toggle("widgets", k)} /></div>)}</div>
            </section>
          </div>
          <footer className="flex items-center justify-end gap-2 border-t border-ink/10 px-5 py-3">
            <button onClick={onClose} className="press rounded-full px-5 py-2 font-semibold hover:bg-ink/[0.06]">Cancel</button>
            {rudeField && <p className="mr-auto text-[12.5px] text-red-400">{RUDE}</p>}
            <button onClick={save} disabled={bad || busy || rudeField} className="press rounded-full bg-accent px-6 py-2 font-semibold text-paper disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
          </footer>
        </div>
        {/* The live preview: your page as others see it, at this size. */}
        <div className="pe-stage">
          <p className="pe-stage-label">Preview</p>
          <div className={`profile-page pe-page ${ns ? "ns-page" : ""}`} inert>
            <ProfileFace profile={next} stats={stats} badges={badges} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

// A folder of your playlists: rename it, play them all, add a playlist straight into it.
export function FolderPage({ id }: { id: string }) {
  const folder = useLibrary((s) => s.folders.find((f) => f.id === id));
  const playlists = useLibrary((s) => s.playlists);
  const view = useSettings((s) => s.libraryView);
  const items = useMemo(() => playlists.flatMap((p, i): Item[] => (p.folder === id ? [{ key: libraryKey("playlist", p.id), kind: "playlist", id: p.id, title: p.name, sub: `Playlist · ${count(p.tracks.length)}`, at: p.at ?? i, creator: "" }] : [])), [playlists, id]);
  if (!folder) return null; // never shown: a deleted folder leaves the history (store.ts)
  const tracks = playlists.filter((p) => p.folder === id).flatMap((p) => p.tracks);
  const key = libraryKey("folder", id);
  return (
    <Record
      cover={<FolderCover id={id} />}
      name={folder.name}
      title={<NameField value={folder.name} onDone={(v) => v !== folder.name && renameFolder(id, v.trim() ? v : "Untitled Folder")} label="Folder name" />}
      meta={`Folder · ${plural(items.length, "playlist")}`}
      tracks={tracks}
      from={key}
      actions={
        <>
          <ShuffleButton from={key} icon={24} className={shuffleGhost} />
          <MoreButton menu={() => popup([...listItems(tracks, key), { item: "Separator" }, { text: useLibrary.getState().pinned.includes(key) ? "Unpin" : "Pin to Top", icon: useLibrary.getState().pinned.includes(key) ? PinOff : Pin, action: () => togglePin(key) }, { text: "New Playlist in Folder", icon: Plus, action: () => open({ name: "playlist", id: newPlaylist([], id) }) }, { item: "Separator" }, { text: "Delete Folder", icon: Trash2, action: () => warn(`Delete “${folder.name}”?`, "Delete", () => (back(), deleteFolder(id)), "Its playlists stay in your library.") }])} />
        </>
      }
    >
      {items.length ? <LibraryItems items={items} view={view} /> : <Empty className="mx-3" title="Nothing in it yet" text="Drag a playlist onto this folder in your Library, or right-click one and choose Move to Folder." />}
    </Record>
  );
}

// Songs on this Mac, from the folders you added (local.ts): play them, order them, search them.
export function LocalPage() {
  const tracks = useLocalTracks();
  const folders = useLocal((s) => s.folders);
  const scanning = useLocal((s) => s.scanning);
  const sort = useSettings((s) => s.localSort);
  const [query, setQuery] = useState("");
  const rows = useMemo(() => sorted(tracks, sort).filter((r) => !query.trim() || matches(r.t, query.trim())), [tracks, sort, query]);
  const shown = rows.map((r) => r.t);
  return (
    <Record
      cover={<LocalCover />}
      name="Local Files"
      title={<h1 className="rec-title"><Label title="Local Files" /></h1>}
      meta={`On this Mac · ${count(tracks.length)} · ${plural(folders.length, "folder")}${scanning ? " · Looking for changes…" : ""}`}
      tracks={shown}
      from="local"
      actions={
        <>
          <ShuffleButton from="local" icon={24} className={shuffleGhost} />
          {/* Out in the row, not behind More: the page's everyday jobs. The arrows turn while it looks. */}
          <button onClick={() => void addFolder()} aria-label="Add Folder…" title="Add Folder…" className={ghost}><FolderPlus size={22} /></button>
          {folders.length > 0 && <button onClick={() => void rescan()} disabled={scanning} aria-label="Look for New Songs" title="Look for New Songs" className={ghost}><RefreshCw size={21} className={scanning ? "animate-spin" : ""} /></button>}
          {tracks.length > 0 && <button onClick={() => review(localTracks())} aria-label="Review All Songs…" title="Review All Songs…" className={ghost}><ScanSearch size={22} /></button>}
        </>
      }
      tools={
        folders.length > 0 && (
          <>
            <PlaylistSearch value={query} onChange={setQuery} label="Search in Local Files" />
            <SortSelect value={sort} custom="Artist & Album" onChange={(localSort) => useSettings.setState({ localSort })} />
          </>
        )
      }
    >
      {!folders.length ? (
        <Empty className="mx-3" title={canHaveFiles ? "No folders yet" : "Only in the app"} text={canHaveFiles ? "Add a folder of music on this Mac and it plays here, alongside everything else." : "Local files play in the Mixtape app."} action={canHaveFiles && { label: "Add Folder…", icon: Plus, run: () => void addFolder() }} />
      ) : shown.length ? (
        <TrackList tracks={shown} from="local" numbered order={sort} onOrder={(localSort) => useSettings.setState({ localSort })} />
      ) : (
        <Empty className="mx-3" title={query.trim() ? "No matches" : scanning ? "Reading your music…" : "No songs yet"} text={query.trim() ? "No songs match." : !scanning && "Add music to these folders and it shows up here."} />
      )}
    </Record>
  );
}
// Your YouTube Music likes: Liked Songs' heart on YouTube's red, with YouTube Music's mark in the corner.
export function YtLikedCover() {
  return (
    <div className="relative grid size-full place-items-center bg-linear-to-br from-[#ff2a2a] to-[#a3000b]">
      <Heart className="size-[36%] fill-white text-white" strokeWidth={0} />
      <svg viewBox="0 0 24 24" aria-hidden className="absolute right-[8%] bottom-[8%] size-[18%]"><circle cx="12" cy="12" r="10.5" fill="none" stroke="white" strokeWidth="1.6" /><path d="M10 8.2v7.6l6-3.8z" fill="white" /></svg>
    </div>
  );
}
function LocalCover() {
  if (useSettings((s) => s.look) === "nonchalant") return <Glow colour="sky"><HardDrive className="size-1/3" strokeWidth={1.5} /></Glow>;
  return (
    <div className="grid size-full place-items-center bg-linear-135 from-[#5e5ce6] to-[#30d158] text-white/90">
      <HardDrive className="size-1/3" strokeWidth={1.5} />
    </div>
  );
}

// Everything you've listened to, newest first, by day; read from disk a page at a time.
export function HistoryPage() {
  const ns = useSettings((s) => s.look) === "nonchalant", l = useLibrary();
  const [rows, setRows] = useState<{ p: PlayRow; key: number }[]>([]);
  const [done, setDone] = useState(false), [tab, setTab] = useState<"diary" | "songs">("diary"), [opened, setOpened] = useState<number[]>([]);
  const recent = useHistory((s) => s.recent); // a new play, or the history cleared: read it again
  const more = (from: { p: PlayRow; key: number }[]) => {
    const got: { p: PlayRow; key: number }[] = [];
    void plays((p, key) => (got.push({ p, key }), got.length < 200), from.at(-1)?.key).then(() => (setRows([...from, ...got]), setDone(got.length < 200)));
  };
  useEffect(() => more([]), [recent]);
  const days = useMemo(() => {
    const out: { day: string; rows: typeof rows }[] = [];
    for (const r of rows) {
      const day = dayName(r.p.at);
      if (out.at(-1)?.day !== day) out.push({ day, rows: [] });
      out.at(-1)!.rows.push(r);
    }
    return out;
  }, [rows]);
  // The diary: one entry a sitting, a run of plays from the same queue with no half-hour gap, under the day it ended.
  const sittings = useMemo(() => {
    const out: { day: string; rows: typeof rows }[] = [];
    rows.forEach((r, i) => { const prev = rows[i - 1]; if (!prev || prev.p.at - r.p.at > 30 * 60_000 || prev.p.from !== r.p.from) out.push({ day: dayName(r.p.at), rows: [] }); out.at(-1)!.rows.push(r); });
    return out;
  }, [rows]);
  const whenOf = (i: number) => {
    const { day, rows } = sittings[i], h = new Date(rows.at(-1)!.p.at).getHours();
    return i === 0 && Date.now() - rows[0].p.at < 30 * 60_000 ? "Now" : (day === "Today" ? ["Last night", "This morning", "This afternoon", "This evening", "Tonight"] : ["Late", "Morning", "Afternoon", "Evening", "Late"])[h < 5 ? 0 : h < 12 ? 1 : h < 17 ? 2 : h < 22 ? 3 : 4];
  };
  const source = useStore((s) => s.source), { paused } = useAudio();
  return (
    <div className={`animate-enter grid gap-6 px-8 pt-14 pb-8 [&>section]:mt-0 ${ns ? "ns-page" : ""}`}>
      <div className={ns ? "ns-hero grid" : "flex items-end justify-between gap-6"}>
        {ns ? <h1 className="text-display">Your <em>History</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">History</h1>}
        {rows.length > 0 && <div className={ns ? "ns-acts" : "mb-2 flex items-center gap-3"}><Segments label="View" tabs value={tab} options={[["diary", "Diary"], ["songs", "Songs"]]} onPick={setTab} /><button onClick={() => warn("Clear your listening history?", "Clear History", clearHistory, "Every play goes, and Recently Played on Home with it.")} className={ns ? "ns-ghost" : soft}>Clear…</button></div>}
      </div>
      {!rows.length && done && <Empty title="Nothing played yet" text="Songs you play for 30 seconds show up here." action={findSongs} />}
      {tab === "songs" ? days.map(({ day, rows }) => (
        <Section key={day} title={day}>
          <TrackList tracks={rows.map((r) => r.p.t)} times={rows.map((r) => r.p.at)} from="history" />
        </Section>
      )) : (
        <div className="grid gap-2">
          {sittings.map(({ day, rows }, i) => {
            const tracks = rows.map((r) => r.p.t), from = rows[0].p.from, end = rows[0].p.at, start = rows.at(-1)!.p.at;
            const named = from !== "history" && sourceName(from, tracks, l), key = named ? from : "history"; // a sitting from a list plays as that list, any other as Your History
            const now = i === 0 && Date.now() - end < 30 * 60_000, playing = now && source === key, open = now !== opened.includes(i), fold = () => setOpened((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));
            // Sittings in the same part of the day sit under one label, which only the first of them shows.
            const when = whenOf(i), first = i === 0 || whenOf(i - 1) !== when || sittings[i - 1].day !== day;
            const n = new Map<string, number>(); for (const t of tracks) n.set(t.id, (n.get(t.id) ?? 0) + 1);
            const liked = new Set(tracks.filter((t) => likedAs(t, l.liked)).map((t) => t.id)).size;
            const name = named || "Songs you played";
            const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }), songs = plural(tracks.length, "song");
            // Reads as a sentence: "9 songs from 23:38 to 00:14"; the song played most goes with the notes under it.
            const sub = now ? `${songs} so far, since ${clock(start)}` : tracks.length > 1 ? `${songs} from ${clock(start)} to ${clock(end)}` : `${songs} at ${clock(start)}`;
            // The covers, each song once: one played more than once wears a ×2 badge.
            const strip = [...n].slice(0, 8).map(([id, c]) => [tracks.find((t) => t.id === id)!, c] as const);
            return (
              <Fragment key={rows[0].key}>
                {sittings[i - 1]?.day !== day && <h2 className={`pt-4 pl-32 @max-[640px]:pl-0 ${ns ? "pt-8! pb-1 font-bold" : "text-[15px] font-bold"}`}>{day}</h2>}
                <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-4 @max-[640px]:grid-cols-1 @max-[640px]:gap-1">
                  <span className={`pt-5 text-right @max-[640px]:pt-0 @max-[640px]:text-left ${ns ? `pt-[22px]! text-[17px] font-bold tracking-[-0.02em] ${now ? "ns-now" : "text-muted"}` : "text-[13px] font-semibold"}`}>{first && when}</span>
                  <div style={now ? { background: ns ? "color-mix(in oklab, var(--ns-a) 9%, transparent)" : "color-mix(in oklab, var(--color-lilac) 22%, transparent)" } : undefined} className={`grid rounded-xl px-3 py-2 ${ns ? `bg-(--ns-raise) ${now ? "shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--ns-a)_40%,transparent)]" : "shadow-[inset_0_0_0_1px_var(--ns-ring)]"}` : "bg-ink/[0.05]"}`}>
                    <div className="flex h-14 items-center gap-3">
                      <img src={art(tracks[0].thumb, 120)} alt="" loading="lazy" className="size-11 shrink-0 rounded-md bg-disc object-cover" />
                      <span className="grid min-w-0 flex-1"><b className="truncate text-[15px] font-semibold">{name}</b><span className="truncate text-[13px] text-muted">{sub}</span></span>
                      {open && tracks.length > 1 && <button onClick={fold} className={`flex items-center gap-0.5 hover:underline ${ns ? "ns-kick text-(--ns-a)!" : "text-[13px] font-semibold"}`}>Show less<ChevronUp size={14} /></button>}
                      {playing && <Eq paused={paused} />}
                      <button onClick={() => (playing ? toggle() : play(tracks.slice().reverse(), 0, key))} aria-label={playing && !paused ? "Pause" : `Play ${name} again`} title={playing && !paused ? "Pause" : "Play again"} className={`press grid size-9 shrink-0 place-items-center rounded-full hover:bg-ink/[0.08] ${ns ? "text-(--ns-a)" : "text-ink/80 hover:text-ink"}`}>{playing && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}</button>
                    </div>
                    {open ? <div className="-mx-1 pb-1"><TrackList tracks={tracks} times={rows.map((r) => r.p.at)} from={key} header={false} /></div> : tracks.length > 1 && (
                      <div className="flex items-center gap-1.5 pt-1 pb-2 pl-14">
                        {strip.map(([t, c]) => <span key={t.id} title={c > 1 ? `${t.title}, played ${c === 2 ? "twice" : `${c} times`}` : t.title} className="relative shrink-0"><img src={art(t.thumb, 96)} alt="" loading="lazy" className="size-7 rounded bg-disc object-cover" />{c > 1 && <b className={`absolute -top-1.5 -right-1.5 rounded-full px-1 text-[10px] leading-[14px] font-bold tabular-nums ${ns ? "bg-(--ns-a) text-[#0d0d0f]" : "bg-lilac-ink text-white"}`}>×{c}</b>}</span>)}
                        {liked > 0 && <span className="ml-3 min-w-0 truncate text-[12px] text-muted">{liked} went into Liked Songs</span>}
                        <button onClick={fold} className={`ml-auto flex shrink-0 items-center gap-0.5 whitespace-nowrap hover:underline ${ns ? "ns-kick text-(--ns-a)!" : "text-[13px] font-semibold"}`}>See all<ChevronRight size={14} /></button>
                      </div>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
      {!done && rows.length > 0 && (
        <button onClick={() => more(rows)} className={`${soft} justify-self-start`}>Show More</button>
      )}
    </div>
  );
}
const dayName = (at: number) => {
  const d = new Date(at), today = new Date();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: days < 7 ? "long" : undefined, day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
};

// Your listening over a stretch of time: minutes, top songs, artists and album, busiest day.
type Span = "week" | "month" | "year" | "all";
const SPANS: [Span, string][] = [["week", "This Week"], ["month", "This Month"], ["year", "This Year"], ["all", "All Time"]];
const spanStart = (s: Span, d = new Date()) =>
  s === "all" ? 0 : new Date(d.getFullYear(), s === "year" ? 0 : d.getMonth(), s === "week" ? d.getDate() - ((d.getDay() + 6) % 7) : 1).getTime();
const top = <T,>(m: Map<string, { v: T; n: number }>, k = 10) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, k);
const tally = <T,>(m: Map<string, { v: T; n: number }>, key: string, v: T) => {
  const e = m.get(key) ?? m.set(key, { v, n: 0 }).get(key)!;
  e.n++;
};
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function replay(list: PlayRow[], tags?: ReturnType<typeof useGenres.getState>["artists"]) {
  const songs = new Map<string, { v: Track; n: number }>(), artists = new Map<string, { v: Artist; n: number }>(), albums = new Map<string, { v: Track; n: number }>();
  const days = WEEK.map(() => 0);
  let secs = 0;
  for (const { t, at } of list) {
    secs += parseSecs(t.duration) ?? 0;
    tally(songs, t.id, t);
    for (const a of t.artists) tally(artists, a.name, a);
    if (t.album) tally(albums, t.albumId ?? t.album, t);
    days[(new Date(at).getDay() + 6) % 7]++;
  }
  // Each artist's plays count for their genre.
  const genres = new Map<string, number>();
  for (const [name, { n }] of artists) { const g = genresOf(name, tags)[0]; if (g) genres.set(g, (genres.get(g) ?? 0) + n); }
  return { minutes: Math.round(secs / 60), plays: list.length, songs: top(songs), artists: top(artists, 5), album: top(albums, 1)[0], days, genres: [...genres].sort((a, b) => b[1] - a[1]).slice(0, 5), most: top(artists, 30).map((a) => a.v.name) };
}

export function WrappedPage() {
  const ns = useSettings((s) => s.look) === "nonchalant";
  const [span, setSpan] = useState<Span>("year");
  const [list, setList] = useState<PlayRow[]>();
  const recent = useHistory((s) => s.recent);
  useEffect(() => {
    const since = spanStart(span), got: PlayRow[] = [];
    let live = true;
    // ponytail: reads every play in range on each visit; keep a daily summary if history gets huge
    void plays((p) => p.at >= since && got.push(p) > 0).finally(() => live && setList(got));
    return () => void (live = false);
  }, [span, recent]);
  const tags = useGenres((s) => s.artists), r = useMemo(() => replay(list ?? [], tags), [list, tags]);
  useEffect(() => learn(r.most), [r.most]);
  const label = SPANS.find(([s]) => s === span)![1];
  const busiest = Math.max(...r.days);
  const card = async () => {
    const c = document.createElement("canvas");
    await drawCard(c, r.songs[0].v, [`${r.minutes.toLocaleString()} minutes listened ${label.toLowerCase()}`, `Top artist: ${r.artists[0]?.v.name}`], "Artwork");
    return c;
  };
  const save = () =>
    void card().then((c) =>
      c.toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `Mixtape Wrapped ${label}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        notify({ text: "Card Saved", detail: "Saved to your Downloads folder" });
      }, "image/png"),
    );
  const copy = () =>
    navigator.clipboard
      .write([new ClipboardItem({ "image/png": card().then((c) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail()), "image/png"))) })])
      .then(() => notify({ text: "Card Copied" }), () => notify({ text: "Couldn’t Copy the Card", detail: "Save it instead" }));
  const hero = r.songs[0]?.v;
  return (
    <div className={`animate-enter px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {ns ? <div className="ns-hero grid"><h1 className="text-display">Your <em>Wrapped</em></h1></div> : <h1 className="text-display">Wrapped</h1>}
        <Segments label="Time range" value={span} options={SPANS} onPick={setSpan} tabs />
      </div>
      {list && !hero && <Empty className="mt-6" title={`Nothing played ${label.toLowerCase()} yet`} text="Songs you listen to for 30 seconds or more count." />}
      {hero && (
        <>
          <div className="relative isolate mt-6 flex flex-wrap items-end justify-between gap-6 overflow-hidden rounded-2xl p-8 text-white">
            <img src={art(hero.thumb, 120)} alt="" className="absolute inset-0 -z-10 size-full scale-125 object-cover blur-3xl brightness-50 saturate-150" />
            <div>
              <div className="text-sm font-semibold text-white/70">{label}</div>
              <div className="text-6xl font-black tabular-nums">{r.minutes.toLocaleString()}</div>
              <div className="font-semibold text-white/80">minutes · {plural(r.plays, "play")}</div>
            </div>
            <div className="flex gap-2">
              {ns ? <>
                <button onClick={save} className="ns-go"><ImageDown size={16} />Share Card</button>
                <button onClick={copy} className="ns-ghost"><Copy size={16} />Copy</button>
              </> : <>
                <button onClick={copy} aria-label="Copy Card" title="Copy Card" className={`${pill} bg-white/15 px-3 hover:bg-white/25`}><Copy size={16} /></button>
                <button onClick={save} className={`${pill} bg-white text-black hover:bg-white/85`}><ImageDown size={16} /> Share Card</button>
              </>}
            </div>
          </div>
          <Section title="Top Songs">
            <TrackList tracks={r.songs.map((s) => s.v)} numbered />
          </Section>
          <Section title="Top Artists">
            <ol className="grid grid-cols-5 gap-5 @max-[760px]:gap-3">
              {r.artists.map(({ v, n }, i) => <WrapArtist key={v.name} a={v} n={n} rank={i + 1} />)}
            </ol>
          </Section>
          {r.genres.length > 0 && (
            <Section title="Top Genres">
              {/* Each genre a bar in its own colour, as long as its share of the top genre's plays, its bars moving inside. */}
              <ol className="grid gap-2">
                {r.genres.map(([g, n], i) => {
                  const k = genres.findIndex(([x]) => x === g), colour = GENRE_FUN[k] ?? FUN[funAt(g)];
                  return (
                    <li key={g} className="flex items-center gap-4">
                      <span className="w-5 text-right font-display text-lg font-extrabold text-muted tabular-nums">{i + 1}</span>
                      <button onClick={() => k >= 0 && open({ name: "genre", id: g })} disabled={k < 0} style={{ width: `${Math.max(28, (n / r.genres[0][1]) * 100)}%`, background: `var(--color-${colour})` }} className="press relative flex h-14 items-center overflow-hidden rounded-xl px-4 text-left text-on-colour">
                        <span className="absolute inset-y-0 right-0 w-28 opacity-40"><GenreCover id={g} bare /></span>
                        <span className="relative font-display text-xl font-extrabold [font-stretch:75%]">{g}</span>
                      </button>
                      <span className="shrink-0 text-sm text-muted tabular-nums">{plural(n, "play")}</span>
                    </li>
                  );
                })}
              </ol>
            </Section>
          )}
          <div className="grid gap-6 @2xl:grid-cols-2">
            {r.album && (
              <Section title="Top Album">
                <button onClick={() => r.album.v.albumId && open({ name: "collection", id: r.album.v.albumId })} className="flex items-center gap-4 text-left">
                  <img src={art(r.album.v.thumb, 160)} alt="" className="size-20 rounded-lg object-cover" />
                  <span>
                    <span className="block font-semibold">{r.album.v.album}</span>
                    <span className="block text-sm text-muted">{r.album.v.artists[0]?.name} · {plural(r.album.n, "play")}</span>
                  </span>
                </button>
              </Section>
            )}
            <Section title="By Day">
              <div className="flex h-28 items-end gap-2">
                {r.days.map((n, i) => (
                  <div key={i} className="flex h-full flex-1 flex-col items-center gap-1.5" title={plural(n, "play")}>
                    {/* The bar stands in a box of its own: a % height needs a parent with a height, and the column's has the label in it. */}
                    <div className="flex w-full flex-1 items-end justify-center"><div style={{ height: `${busiest ? (n / busiest) * 100 : 0}%` }} className={`min-h-1 w-full max-w-8 rounded-md ${n === busiest ? "bg-accent" : "bg-ink/15"}`} /></div>
                    <span className="text-xs text-muted">{WEEK[i]}</span>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </>
      )}
    </div>
  );
}

// One of Wrapped's top artists: their photo in a circle (the number one's ringed in the accent), the rank in big type on it, and their plays.
function WrapArtist({ a, n, rank }: { a: Artist; n: number; rank: number }) {
  const online = useOnline();
  const photo = useAsync(() => (online ? (a.id?.startsWith("UC") ? Promise.resolve(a.id) : artistByName(a.name)).then((id) => (id ? loadArtist(id, a.name).page.then((p) => p.banner) : undefined)) : undefined), [a.name, online]).data;
  return (
    <li>
      <button onClick={() => open({ name: "artist", id: a.id ?? "", by: a.name })} className="press group w-full text-center">
        <div className="relative">
          <div className={`aspect-square overflow-hidden rounded-full bg-ink/[0.06] ${rank === 1 ? "ring-3 ring-accent ring-offset-3 ring-offset-paper" : ""}`}>
            {photo && <img src={artistArt(photo)} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />}
          </div>
          <span className="absolute -bottom-1 -left-1 font-display text-[min(3rem,7cqw)] leading-none font-black text-ink tabular-nums [text-shadow:0_2px_12px_rgb(0_0_0/0.35)]">{rank}</span>
        </div>
        <div className="mt-3 truncate font-semibold">{a.name}</div>
        <div className="text-xs text-muted">{plural(n, "play")}</div>
      </button>
    </li>
  );
}

// A song's title as released, once known ("Лампочки", not "Lampochki").
const Title = ({ t }: { t: Track }) => <>{useOriginals((s) => s[t.id]) || t.title}</>;

// Songs in columns of four that scroll sideways, like a record shelf.
function TrackGrid({ tracks, numbered, wrap }: { tracks: Track[]; numbered?: boolean; wrap?: boolean | 2 }) {
  const current = useStore((s) => s.queue[s.index]), on = (t: Track) => !!current && sameSong(current, t);
  return (
    <ol className={wrap ? `-mx-2 grid gap-x-3 ${wrap === 2 ? "grid-cols-[repeat(auto-fill,minmax(300px,1fr))]" : "grid-cols-3 @max-4xl:grid-cols-2"}` : "-mx-8 grid auto-cols-[clamp(260px,31%,360px)] grid-flow-col grid-rows-4 gap-x-3 overflow-x-auto px-6 pb-2 [scrollbar-width:none]"}>
      {tracks.map((t, i) => (
        <li key={t.id + i} {...warmSong(t)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))} className={`group relative flex items-center gap-3 rounded-xl transition-colors hover:bg-ink/[0.04] ${wrap === 2 ? "px-2 py-1" : "p-2"}`}>
          <button onClick={() => play(tracks, i)} aria-label={`Play ${t.title}`} className="hit" />
          {numbered && <span className="w-7 shrink-0 text-center text-xl font-extrabold tracking-tight text-muted tabular-nums">{i + 1}</span>}
          <div className={`pointer-events-none relative shrink-0 overflow-hidden rounded-lg bg-disc ${wrap === 2 ? "size-11" : "size-14"}`}>
            <img src={art(t.thumb, 120)} alt="" loading="lazy" className="size-full object-cover" />
            <div className={`absolute inset-0 grid place-items-center bg-black/35 text-white transition-opacity duration-150 ${on(t) ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
              {on(t) ? <AudioLines size={18} /> : <Play size={16} className="fill-current" />}
            </div>
          </div>
          <div className="min-w-0">
            <div className={`truncate font-semibold ${on(t) ? "text-accent" : ""}`}><SongName t={t} /></div>
            <div className="truncate text-sm text-muted">
              {t.rec && <Sparkle size={14} aria-label="Recommended" className="mr-1.5 inline -translate-y-px fill-accent text-accent drop-shadow-[0_0_4px_var(--color-accent)]" />}
              <Badges t={t} />
              <Artists list={t.artists} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// Artist pages, each fetched once per launch: page is YT Music's own (five songs, no lengths), full adds
// their top ten once that comes too: Deezer's, like Mixtape, or YT Music's if Deezer hasn't five.
type ArtistPage = Awaited<ReturnType<typeof artist>>;
const artistPages = new Map<string, { page: Promise<ArtistPage>; full: Promise<ArtistPage>; covered: Promise<ArtistPage> }>();
// A name already known (the link's, or the page's own) starts Deezer's top ten alongside the page, not after
// it. full has the titles; covered adds their covers once the album lists are read.
function loadArtist(id: string, name?: string) {
  if (!artistPages.has(id)) {
    const page = artist(id);
    const none = { songs: [] as Track[], albums: Promise.resolve([] as Track[]) };
    const early = name ? dzTop(name).catch(() => none) : undefined;
    const dz = page.then((p) => (early && name!.toLowerCase() === p.name.toLowerCase() ? early : dzTop(p.name).catch(() => none)));
    // YT Music's own top only when Deezer hasn't five.
    const full = page.then(async (p) => { const d = await dz; const top = d.songs.length >= 5 ? d.songs : p.more ? await topSongs(p.more).catch(() => []) : []; return top.length ? { ...p, songs: top } : p; });
    const covered = full.then(async (f) => { const d = await dz; return d.songs.length >= 5 ? { ...f, songs: await d.albums.catch(() => d.songs) } : f; });
    artistPages.set(id, { page, full, covered });
    covered.catch(() => artistPages.delete(id));
  }
  return artistPages.get(id)!;
}
// Resting on a link to an artist starts loading their page, so it's mostly there by the click.
let resting: ReturnType<typeof setTimeout> | undefined;
const warm = (a: { id?: string; name: string }) => ({
  onPointerEnter: () => (resting = setTimeout(() => (a.id && !isDeezer(a.id) ? Promise.resolve(a.id) : artistByName(a.name)).then((id) => void (id && loadArtist(id, a.name).covered)).catch(() => {}), 120)),
  onPointerLeave: () => clearTimeout(resting),
});
// Resting on a song starts fetching it, so a click plays at once (Settings → Audio → Fetch While Browsing).
const browsing = (t: Track) => useSettings.getState().browse && fetchAhead(t);
const warmSong = (t: Track) => ({ onPointerEnter: () => (resting = setTimeout(() => browsing(t), 120)), onPointerLeave: () => clearTimeout(resting) });

// The banner runs edge to edge and fades into the page; the about text floats on it.
const LINK = "press text-sm font-semibold text-muted hover:text-ink";
// Where the artist stands in their banner, 0 (left) to 1 (right). The app asks Apple's Vision for the faces (or people) in it;
// the web, and a photo with nobody Vision can find, read it from a tiny copy instead: the middle of whatever differs most from the photo's side edges.
const subjects = new Map<string, Promise<number | undefined>>();
const subjectX = (src: string) => {
  if (!subjects.has(src)) subjects.set(src, (canHaveFiles ? invoke<number | null>("subject_x", { url: art(src, 1080, 450) }).catch(() => null) : Promise.resolve(null)).then((x) => x ?? pixelX(art(src, 240, 100)!)));
  return subjects.get(src)!;
};
const pixelX = (url: string) =>
  new Promise<number | undefined>((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // googleusercontent allows it; a tainted canvas can't be read
    img.onerror = () => ok(undefined);
    img.onload = () => {
      const W = 64, H = 27, ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      ctx.canvas.width = W; ctx.canvas.height = H; ctx.drawImage(img, 0, 0, W, H);
      const px = ctx.getImageData(0, 0, W, H).data, i = (x: number, y: number) => (y * W + x) * 4;
      // Each row's background runs from its left edge to its right one, so a gradient backdrop (lighter on one side) doesn't read as the subject.
      const cols = Array.from({ length: W }, (_, x) => { let d = 0; for (let y = 0; y < H; y++) { const j = i(x, y), l = i(0, y), r = i(W - 1, y), f = x / (W - 1); for (let c = 0; c < 3; c++) d += Math.abs(px[j + c] - (px[l + c] * (1 - f) + px[r + c] * f)); } return d; });
      const low = Math.min(...cols), w = cols.map((d) => (d - low) ** 2), sum = w.reduce((a, b) => a + b, 0); // squared, so the person outweighs a soft haze
      ok(sum ? w.reduce((a, d, x) => a + d * (x + 0.5), 0) / sum / W : undefined);
    };
    img.src = url;
  });

// The banner, slid sideways so the artist stands in the open space between where the name ends and Popular Songs (beside the name when the songs sit below it);
// only as far as the photo allows, since it always fills the header.
function Banner({ src }: { src: string }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current!;
    let s: number | undefined, found = false;
    // It stays hidden until it's placed (index.css), then settles in, so it never shows centred and then slides over to the artist.
    const fit = () => {
      const { clientWidth: w, clientHeight: h, naturalWidth: nw, naturalHeight: nh } = img;
      if (!found || !nw || !w) return;
      img.dataset.placed = "";
      const shown = nw * Math.max(w / nw, h / nh); // the photo's width once it covers the header
      if (s === undefined || shown - w < 1) return;
      const box = img.parentElement!.getBoundingClientRect(), name = img.parentElement!.querySelector(".art-name"), songs = img.parentElement!.querySelector(".art-gl")?.getBoundingClientRect();
      const range = document.createRange();
      if (name) range.selectNodeContents(name);
      const end = name ? range.getBoundingClientRect().right - box.left : 0, side = songs && songs.left - box.left > w / 2 ? songs.left - box.left : w;
      const aim = Math.min((end + side) / 2, side - 0.15 * w); // never so near the songs that the artist slips under them
      img.style.objectPosition = `${Math.min(1, Math.max(0, (aim - s * shown) / (w - shown))) * 100}% 25%`;
    };
    subjectX(src).then((x) => { s = x; found = true; fit(); });
    img.addEventListener("load", fit);
    const ro = new ResizeObserver(fit); // the name rewraps as the window changes, so the space moves too
    ro.observe(img);
    return () => { img.removeEventListener("load", fit); ro.disconnect(); };
  }, [src]);
  return (
    <>
      <div aria-hidden className="art-bleed" style={{ backgroundImage: `url("${art(src, 2160, 900)}")` }} />
      <img ref={ref} src={art(src, 2160, 900)} alt="" className="art-banner absolute inset-0 size-full object-cover object-[50%_25%] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]" />
    </>
  );
}

export function Artist({ id: linked, by }: { id: string; by?: string }) {
  // One YT Music didn't link (on your own files, or from Deezer) opens at once and is found by name meanwhile.
  const yt = isDeezer(linked) ? "" : linked;
  // The last copy of the page draws at once (and offline), and the fresh one replaces it whole.
  const key = `artist:${yt || by?.toLowerCase()}`;
  const { data: kept } = useAsync(() => idbGet<ArtistPage & { id: string }>(key).catch(() => undefined), [key]);
  const { data: found, error: lost } = useAsync(() => (yt ? undefined : artistByName(by ?? "").then((id) => id ?? Promise.reject("none"))), [yt, by]);
  const id = yt || found || kept?.id || "";
  const { data: page, error } = useAsync(() => (id ? loadArtist(id, by ?? kept?.name).page : undefined), [id]);
  const { data: titled } = useAsync(() => (id ? loadArtist(id, by ?? kept?.name).full : undefined), [id]);
  const { data: covered } = useAsync(() => (id ? loadArtist(id, by ?? kept?.name).covered.then((p) => (idbPut(key, { ...p, id }).catch(() => {}), p)) : undefined), [id]);
  // A kept copy has covers, so it stays until the fresh one has them too. Its songs stay for this visit (no swap under you); the fresh ones are saved for the next.
  const full = covered && kept?.songs.length ? { ...covered, songs: kept.songs } : covered ?? (kept ? undefined : titled);
  // The name the artist goes by now, once Apple says so (yt.ts checkNames), even on a page already drawn.
  const shown = full ?? kept ?? page, now = useNames((n) => shown && n[shown.name]);
  const data = shown && now ? { ...shown, name: now } : shown;
  const [all, setAll] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: a mono "Artist" over the name (index.css .ns-kick)
  const hued = usePageHue(art(data?.banner ?? data?.songs[0]?.thumb, 120));
  const head = useRef<HTMLHeadingElement>(null), act = useRef<HTMLDivElement>(null);
  // A name whose longest word won't fit its column shrinks until it does, rather than breaking mid-word.
  useEffect(() => {
    const h = head.current, text = h?.firstChild;
    if (!h || !text) return;
    const fit = () => {
      h.style.fontSize = "";
      const r = document.createRange();
      let widest = 0, at = 0;
      for (const w of h.textContent!.split(" ")) (r.setStart(text, at), r.setEnd(text, at + w.length), (widest = Math.max(widest, r.getBoundingClientRect().width)), (at += w.length + 1));
      if (widest > h.clientWidth) h.style.fontSize = `${(parseFloat(getComputedStyle(h).fontSize) * h.clientWidth) / widest}px`;
    };
    const ro = new ResizeObserver(fit);
    ro.observe(h.parentElement!); // the column, not the name: the name's own size changes as it fits
    return () => ro.disconnect();
  }, [data?.name]);
  // Followed or blocked under either id, or their name.
  const lower = (data?.name ?? by ?? "").toLowerCase();
  const followed = useLibrary((s) => s.followed.find((a) => a.id === id || a.id === linked || a.name.toLowerCase() === lower));
  const blocked = useLibrary((s) => s.blocked.find((b) => (b.id && (b.id === id || b.id === linked)) || b.name.toLowerCase() === lower));
  // Your own files credited to them: edits, remixes, songs that aren't on YouTube.
  const files = useLocalTracks();
  const yours = data ? files.filter((t) => t.artists.some((a) => a.name.toLowerCase() === data.name.toLowerCase())) : [];
  const liked = useLikedBy(data?.name), saved = useSavedBy(data?.name);
  if (lost && !id) return <Lost why={lost} title={`Couldn’t find ${by}`} text="Nothing on YouTube Music matched this name." />;
  if (error && !data) return <Lost why={error} title="Couldn’t load this artist" text="Check your connection and try again." />;
  if (!data) return <PageLoader say="Calling the artist on stage…" />;
  const me = { id: followed?.id ?? id, name: data.name };
  const from = libraryKey("artist", me.id);

  const songs = !(full ?? kept) ? (
    <div role="status" className="flex h-[300px] animate-pulse flex-col gap-3 px-3 pt-2"><span className="sr-only">Loading…</span>{[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex items-center gap-3"><div className="size-11 rounded-md bg-disc" /><div className="flex flex-col gap-2"><div className="h-3 w-40 rounded-full bg-white/8" /><div className="h-3 w-24 rounded-full bg-white/5" /></div></div>)}</div>
  ) : (
    <div className={`art-songs ${all ? "open" : ""}`}>
      <TrackList tracks={data.songs.slice(0, 10)} numbered header={false} onPlay={(i) => play(data.songs, i, from)} />
    </div>
  );

  return (
    // The bar sits outside the page-tall box, or it would stop sticking once that box scrolls away.
    <>
    <GlassBar watch={act} name={data.name} tracks={data.songs} from={from} />
    {/* As tall as the page, so the header can be too; the rest runs on below it. */}
    <div ref={hued} className="relative h-full animate-enter">
      {/* The banner fills the top; the name and buttons sit at its foot, Popular Songs on glass beside them (above them in a narrow window). */}
      <header className="art">
        {data.banner ? <Banner src={data.banner} /> : <div className="rec-glow">{data.songs[0]?.thumb ? <img src={art(data.songs[0].thumb, 120)} alt="" /> : <div className={LIKED} />}</div>}
        <div className="art-l">
          <div className="grid gap-3">
            {data.verified && (
              <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                <BadgeCheck size={20} aria-hidden className="fill-[#3d91ff] text-paper" /> Verified Artist
              </div>
            )}
            {ns && <span className="ns-kick">Artist</span>}
            <h1 ref={head} className="art-name">{data.name}</h1>
            {(data.listeners || data.subscribers) && <p className="sys text-[14px] font-semibold tabular-nums">{[data.listeners && `${data.listeners} monthly listeners`, data.subscribers && `${data.subscribers} subscribers`].filter(Boolean).join(" · ")}</p>}
            {/* Old Mixtape's line under the name: a heart and how many of their songs you've liked, opening them. */}
            <button onClick={() => open({ name: "likedBy", id: data.name, thumb: data.banner, old: true })} disabled={!liked.length} className={`press flex w-fit items-center gap-1.5 text-[14px] font-semibold ${liked.length ? "" : "text-ink/80"}`}>
              <Heart size={14} aria-hidden className="fill-current" /> {liked.length ? `${liked.length} liked song${liked.length === 1 ? "" : "s"}` : "No liked songs yet"}{liked.length > 0 && <ChevronRight size={12} aria-hidden strokeWidth={3} />}
            </button>
            {/* Under it, how many of their songs are in your playlists, opening them the same way. */}
            {saved.length > 0 && (
              <button onClick={() => open({ name: "likedBy", id: data.name, thumb: data.banner, old: true, saved: true })} className="press -mt-2 flex w-fit items-center gap-1.5 text-[14px] font-semibold">
                <ListMusic size={14} aria-hidden /> {saved.length} song{saved.length === 1 ? "" : "s"} in your playlists<ChevronRight size={12} aria-hidden strokeWidth={3} />
              </button>
            )}
          </div>
          <div ref={act} className="flex items-center gap-1">
            <PlayButton tracks={data.songs} from={from} />
            <button onClick={() => toggleFollow(followed ?? { ...me, thumb: data.banner })} aria-pressed={!!followed} className="press flex h-10 items-center gap-2 px-2 text-[13px] font-semibold whitespace-nowrap text-ink/80 transition-colors hover:text-ink">
              {followed ? <UserCheck size={24} /> : <UserPlus size={24} />} {followed ? "Following" : "Follow"}
            </button>
            <ShuffleButton from={from} icon={24} className={`shrink-0 ${shuffleGhost}`} />
            <button onClick={() => tuneIn(data.name, data.songs, me)} disabled={!data.songs.length} aria-label="Artist Radio" title="Artist Radio" className={ghost}>
              <Radio size={24} />
            </button>
            <MoreButton menu={() => popup([...(data.songs.length ? [{ text: "Play Next", icon: ListStart, action: () => enqueue(data.songs, true) }, { text: "Add to Queue", icon: ListEnd, action: () => enqueue(data.songs, false) }, { text: "Go to Artist Radio", icon: Radio, action: () => tuneIn(data.name, data.songs, me) }, { item: "Separator" as const }] : []), { text: followed ? "Unfollow" : "Follow", icon: followed ? UserMinus : UserPlus, action: () => toggleFollow(followed ?? { ...me, thumb: data.banner }) }, ...(followed ? [{ text: useLibrary.getState().pinned.includes(from) ? "Unpin" : "Pin to Top", icon: useLibrary.getState().pinned.includes(from) ? PinOff : Pin, action: () => togglePin(from) }] : []), { text: blocked ? "Allow This Artist" : "Don’t Play This Artist", icon: blocked ? CircleCheck : Ban, action: () => toggleBlock(blocked ?? me) }, ...(ytLink(me.id) ? [{ item: "Separator" as const }, { text: "Copy Link", icon: Link, action: () => copyLink(ytLink(me.id)!) }] : [])])} />
          </div>
          {blocked && <p className="text-sm font-semibold text-muted">You won’t hear {data.name}: their songs are skipped and left out of radio.</p>}
        </div>
        {((full ?? kept) ? data.songs.length > 0 : true) && (
          <section className="art-gl">
            <div className="flex items-baseline justify-between px-3 pt-1 pb-2">
              <h2 className="text-xl font-bold"><Label title="Popular Songs" /></h2>
              {(full ?? kept) && data.songs.length > 5 && <button onClick={() => setAll(!all)} className="press text-[13px] text-muted transition-colors hover:text-ink">{all ? "Show Less" : "Show More"}</button>}
            </div>
            {songs}
          </section>
        )}
      </header>

      <div className="px-8 pb-10">
        {yours.length > 0 && (
          <Section title="In Your Files">
            <TrackList tracks={yours} header={false} from="local" />
          </Section>
        )}
        {([["Albums", data.albums, data.albumsMore], ["Singles & EPs", data.singles, data.singlesMore], ["Featured On", data.featured], ["Appears On", data.appearsOn]] as const).map(
          ([title, items, more]) =>
            !!items?.length && (
              <Section key={title} title={title} action={more && <button onClick={() => open({ name: "discography", id: more.browseId, params: more.params, artist: data.name })} className={LINK}>Show All</button>}>
                <Albums items={items} />
              </Section>
            ),
        )}
        {!!data.videos?.length && (
          <Section title="Videos">
            <TrackGrid tracks={data.videos} />
          </Section>
        )}
        {!!data.fans?.length && (
          <Section title="Fans Also Like">
            <ArtistCards items={data.fans} />
          </Section>
        )}
        {data.about && (
          <Section title="About">
            <button onClick={() => setAboutOpen(true)} className="press relative isolate block w-full max-w-2xl overflow-hidden rounded-2xl p-6 text-left text-white">
              {data.banner && <img src={art(data.banner, 1200, 600)} alt="" className="absolute inset-0 -z-10 size-full object-cover object-[50%_25%]" />}
              <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 to-black/30" />
              <div className="flex min-h-36 flex-col justify-end">
                {data.listeners && <div className="font-bold">{data.listeners} monthly listeners</div>}
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-white/80">{data.about}</p>
              </div>
            </button>
          </Section>
        )}
      </div>
      {aboutOpen && (
        <Modal label={`About ${data.name}`} onClose={() => setAboutOpen(false)} className="max-h-[85vh] w-[min(640px,90vw)] overflow-y-auto p-6">
          <h2 className="text-2xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{data.name}</h2>
          {data.listeners && <p className="mt-1 font-semibold text-muted">{data.listeners} monthly listeners</p>}
          <p className="mt-4 text-sm leading-relaxed whitespace-pre-line text-ink/80 select-text">{data.about}</p>
        </Modal>
      )}
    </div>
    </>
  );
}

// The page behind an artist's Albums or Singles "More": all of them.
// Songs by an artist you've liked, most recently liked first (likes are added to the front).
const useLikedBy = (name = "") => {
  const liked = useLibrary((s) => s.liked), n = name.toLowerCase();
  return useMemo(() => (n ? liked.filter((t) => t.artists.some((a) => a.name.toLowerCase() === n)) : []), [liked, n]);
};
// Songs by an artist in each of your playlists (groups, which can share songs), and all of them each once (songs).
const useSavedIn = (name = "") => {
  const playlists = useLibrary((s) => s.playlists), n = name.toLowerCase();
  return useMemo(() => {
    const groups = n ? playlists.map((p) => ({ p, tracks: p.tracks.filter((t) => t.artists.some((a) => a.name.toLowerCase() === n)) })).filter((g) => g.tracks.length) : [];
    return { groups, songs: [...new Map(groups.flatMap((g) => g.tracks).map((t) => [t.id, t])).values()] };
  }, [playlists, n]);
};
const useSavedBy = (name = "") => useSavedIn(name).songs;
export function LikedByPage({ artist, thumb, old, saved }: { artist: string; thumb?: string; old?: boolean; saved?: boolean }) {
  const liked = useLikedBy(artist), { groups, songs } = useSavedIn(artist);
  // In Your Playlists: each song once, or only the ones in the playlist picked above the list (which then plays as that playlist).
  const [only, setOnly] = useState<string>(), group = saved ? groups.find((g) => g.p.id === only) : undefined;
  const all = saved ? songs : liked, tracks = group?.tracks ?? all, from = saved ? group && libraryKey("playlist", group.p.id) : libraryKey("liked");
  // As old Mixtape's "Liked Songs by <artist>": their photo in a circle with a heart, then the name, count and Play.
  if (old && !saved) return (
    <div className="flex animate-enter flex-col gap-6 px-8 pt-20 pb-10">
      <header className="flex items-center gap-[18px]">
        <span className="relative size-[120px] shrink-0">
          {thumb || tracks[0] ? <img src={thumb ?? art(tracks[0].thumb, 240)} alt="" className="size-full rounded-full object-cover" /> : <span className="grid size-full place-items-center rounded-full bg-disc"><User size={36} className="text-muted" /></span>}
          <span className="absolute right-0 bottom-0 grid place-items-center rounded-full bg-paper p-1.5"><Heart size={18} aria-hidden className="fill-accent text-accent" /></span>
        </span>
        <div className="flex flex-col items-start gap-2">
          <span className="text-[12px] font-semibold text-muted">Liked Songs</span>
          <h1 className="line-clamp-2 text-[28px] leading-tight font-bold">By {artist}</h1>
          <span className="text-[12px] text-muted">{count(tracks.length)}</span>
          {tracks.length > 0 && (
            <button onClick={() => play(tracks, 0, from)} className="press mt-0.5 flex items-center gap-1.5 rounded-full bg-accent px-5 py-[9px] text-[13px] font-bold text-on-colour">
              <Play size={13} aria-hidden className="fill-current" /> Play
            </button>
          )}
        </div>
      </header>
      {tracks.length ? <TrackList tracks={tracks} from={from} header={false} /> : <Empty title="Nothing liked yet" text={`You haven’t liked any songs by ${artist} yet.`} action={findSongs} />}
    </div>
  );
  return (
    <Record
      cover={<img src={thumb ?? art(all[0]?.thumb, 400)} alt="" className="size-full object-cover" />}
      glow={thumb ?? all[0]?.thumb}
      name={saved ? "In Your Playlists" : "You Liked"}
      title={<h1 className="rec-title"><Label title={saved ? "In Your Playlists" : "You Liked"} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">{saved ? `Every song by ${artist} you’ve put in a playlist.` : `Every song by ${artist} you’ve liked.`}</p>}
      who={<button onClick={() => open({ name: "artist", id: "", by: artist })} className="truncate hover:underline">{artist}</button>}
      meta={saved ? `${count(songs.length)} in ${groups.length} playlist${groups.length === 1 ? "" : "s"}` : count(tracks.length)}
      tracks={tracks}
      from={from}
      actions={<><ShuffleButton from={from} icon={24} className={shuffleGhost} /><MoreButton menu={() => popup(listItems(tracks, from))} /></>}
    >
      {/* Spotify's filter pills, as the Library's: All, then a pill per playlist (most songs first); a playlist's name opens it from its own menu. */}
      {saved && groups.length > 1 && (
        <div role="radiogroup" aria-label="Playlist" className={`${TABS_TRACK} mb-4 ml-3`}>
          {[undefined, ...[...groups].sort((a, b) => b.tracks.length - a.tracks.length)].map((g) => (
            <button key={g?.p.id ?? ""} role="radio" aria-checked={only === g?.p.id} onClick={() => setOnly(g?.p.id)} onContextMenu={g && ((e) => (e.preventDefault(), popup([{ text: "Go to Playlist", icon: ListMusic, action: () => open({ name: "playlist", id: g.p.id }) }])))} className={tabButton(only === g?.p.id)}>
              {g ? g.p.name : "All"} <span className="ml-0.5 tabular-nums opacity-60">{g ? g.tracks.length : songs.length}</span>
            </button>
          ))}
        </div>
      )}
      {/* The picked playlist (or the only one): its cover and name, opening it, so you can see where these songs live. */}
      {saved && (group ?? (groups.length === 1 ? groups[0] : undefined)) && ((g) => (
        <button onClick={() => open({ name: "playlist", id: g.p.id })} className="press group mb-3 flex w-full items-center gap-3 rounded-lg p-2 pl-3 text-left transition-colors hover:bg-ink/[0.05]">
          <span className="size-12 shrink-0 overflow-hidden rounded-[5px] shadow-[0_4px_12px_rgb(0_0_0/0.22)]"><PlaylistCover id={g.p.id} tracks={g.p.tracks} cover={g.p.cover} small /></span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <b className="truncate text-[15px] font-semibold">{g.p.name}</b>
            <span className="text-[13px] text-muted tabular-nums">{g.tracks.length} of {count(g.p.tracks.length)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 pr-2 text-[13px] font-semibold text-muted transition-colors group-hover:text-ink">Open Playlist <ChevronRight size={14} aria-hidden strokeWidth={2.5} /></span>
        </button>
      ))(group ?? groups[0])}
      {tracks.length ? <TrackList tracks={tracks} from={from} numbered /> : <Empty className="mx-3" title="Nothing here yet" text={saved ? `Songs by ${artist} in your playlists show up here.` : `Songs by ${artist} you like show up here.`} />}
    </Record>
  );
}

export function DiscographyPage({ id, params, artist }: { id: string; params?: string; artist?: string }) {
  const { data, error } = useAsync(() => discography(id, params), [id, params]), ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`animate-enter px-8 pt-14 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">Disco<em>graphy</em></h1>{artist && <p>{artist}</p>}</div> : <>{artist && <p className="text-sm font-semibold text-muted">{artist}</p>}
      <h1 className="text-display">Discography</h1></>}
      <div className="mt-6">
        {error ? <Empty title="Couldn’t load these" text="Check your connection and try again." action={goBack} /> : data ? <Albums items={data} grid /> : <Skeleton className="h-60 w-full rounded-xl" />}
      </div>
    </div>
  );
}

const COUNTRIES = ["ZZ", "US", "GB", "AU", "BR", "CA", "DE", "ES", "FR", "IN", "IT", "JP", "KR", "MX", "NL", "NZ", "NO", "PL", "SE"];
const region = new Intl.DisplayNames(undefined, { type: "region" });
const countryName = (code: string) => (code === "ZZ" ? "Global" : (region.of(code) ?? code));

export function ChartsPage() {
  const country = useSettings((s) => s.country);
  const { data, error, loading } = useAsync(() => chartsFor(country), [country]), ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`animate-enter px-8 pt-14 ${ns ? "ns-page" : ""}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {ns ? <div className="ns-hero grid"><h1 className="text-display">The <em>Charts</em></h1></div> : <h1 className="text-display">Charts</h1>}
        {/* The last country's charts stay, faded, under a loader until the new ones come. */}
        <div className="flex items-center gap-3">{loading && data && <Loader />}<Picker label="Country" value={country} options={(COUNTRIES.includes(country) ? COUNTRIES : [country, ...COUNTRIES]).map((c) => [c, countryName(c)] as const)} onPick={(country) => useSettings.setState({ country })} className={pill} /></div>
      </div>
      {error ? (
        <div title={error}><Empty className="mt-8" title="Couldn’t load the charts" text="Check your connection and try again." /></div>
      ) : !data ? (
        <Skeleton className="mt-10 h-64 rounded-2xl" />
      ) : (
        <div className={`transition-opacity duration-200 ${loading ? "pointer-events-none opacity-40" : ""}`}>{data.map((shelf) => (
          <Section key={shelf.title} title={shelf.title}>
            {shelf.tracks.length > 0 && <TrackGrid tracks={shelf.tracks} numbered />}
            {shelf.albums.length > 0 && <Albums items={shelf.albums} />}
            {shelf.artists?.length ? <ArtistCards items={shelf.artists} /> : null}
          </Section>
        ))}</div>
      )}
    </div>
  );
}

// A genre's page, from YouTube Music's own one: its songs, playlists and albums under a hero in its tile's colour,
// with its bars beside the name as on its tile, and its popular artists from Deezer's chart (as old Mixtape's).
// Its songs save as a playlist that remembers the genre, like a mix.
const genresKept: Record<string, ReturnType<typeof genrePage>> = {};
export function GenrePage({ id }: { id: string }) {
  const { data, error } = useAsync(() => (genresKept[id] ??= genrePage(id).catch((e) => (delete genresKept[id], Promise.reject(e)))), [id]);
  const artists = useAsync(() => genreArtists(id).catch(() => []), [id]).data ?? [];
  const i = genres.findIndex(([g]) => g === id), colour = GENRE_FUN[i] ?? "sky", from = `genre:${id}`, songs = data?.find((s) => s.tracks.length)?.tracks ?? [];
  const saved = useLibrary((l) => l.genres.some((g) => g.id === id)), ns = useSettings((s) => s.look) === "nonchalant";
  const here = useStore((s) => s.source === from && s.index >= 0), { paused } = useAudio(), playing = here && !paused;
  const hued = usePageHue(undefined, `var(--color-${colour})`); // Nonchalant: the page wears its tile's colour
  const more = () => popup([...listItems(songs, from), saved ? { text: "Remove from Library", icon: CircleMinus, action: () => toggleGenre(id) } : { text: "Save to Library", icon: CirclePlus, action: () => toggleGenre(id) }]);
  return (
    <div ref={hued} className={`animate-enter ${ns ? "ns-page" : ""}`}>
      {ns ? (
        // Nonchalant: Home's and Wrapped's hero, the name in the genre's own colour, its bars rising faintly behind on the right.
        <div className="relative px-8 pb-6">
          <div className="pointer-events-none absolute right-8 -bottom-2 h-[150%] w-[40%] text-(--ns-a) opacity-25 [mask-image:linear-gradient(black_20%,transparent)] @max-[760px]:hidden [&_rect]:fill-current"><GenreCover id={id} bare /></div>
          <div className="ns-hero relative grid">
            <span className="ns-kick">Genre</span>
            <h1 className="text-display"><em>{id}</em></h1>
            <p className="min-h-lh">{artists.length > 2 && <>{artists.slice(0, 3).map((a, k) => <Fragment key={a.name}>{k > 0 && ", "}<button onClick={() => open({ name: "artist", id: "", by: a.name })} className="hover:underline">{a.name}</button></Fragment>)} and more</>}</p>
            {!(data && !songs.length) && (
              <div className="ns-acts">
                <button onClick={() => (here ? toggle() : playList(songs, from))} disabled={!songs.length} className="ns-go">{playing ? <Pause size={16} className="fill-current" /> : <Play size={16} className="fill-current" />}{playing ? "Pause" : "Play"}</button>
                <button onClick={() => toggleListShuffle(from)} className="ns-ghost"><Shuffle size={17} />Shuffle</button>
                <button onClick={() => toggleGenre(id)} aria-pressed={saved} className="ns-ghost">{saved ? <Check size={17} strokeWidth={2.6} /> : <Plus size={17} strokeWidth={2.4} />}{saved ? "Saved" : "Save"}</button>
                <MoreButton menu={more} />
              </div>
            )}
          </div>
        </div>
      ) : (
      <>
      {/* Its tile's colour fading into the page, and its bars standing on the bottom, fading with it, clear of the sides
          and never under the name (they go when the window is too narrow). Hovering anywhere on the header plays them. */}
      <div style={{ background: `linear-gradient(var(--color-${colour}), transparent)` }} className="group relative overflow-hidden px-8 pt-24 pb-8">
        <div className="absolute right-[5%] bottom-0 h-[85%] w-[44%] [mask-image:linear-gradient(black_30%,transparent)] @max-[760px]:hidden"><GenreCover id={id} bare /></div>
        <div className="relative">
          <h1 className="text-[clamp(56px,9cqw,120px)] leading-[0.9] font-extrabold tracking-[-0.045em]">{id}</h1>
          {/* Its line is kept while the artists load, so the header doesn't grow and push the page down. */}
          <p className="mt-4 min-h-lh max-w-[46ch] text-[15px] font-medium text-ink/80">{artists.length > 2 && `${artists.slice(0, 3).map((a) => a.name).join(", ")} and more`}</p>
          {!(data && !songs.length) && (
            <div className="mt-7 flex items-center gap-1">
              <PlayButton tracks={songs} from={from} />
              <ShuffleButton from={from} icon={24} className={shuffleGhost} />
              <button onClick={() => toggleGenre(id)} aria-pressed={saved} aria-label={saved ? "Remove from Library" : "Save to Library"} title={saved ? "Remove from Library" : "Save to Library"} className={ghost}>
                <Ring on={saved}>{saved ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.6} />}</Ring>
              </button>
              <MoreButton menu={more} />
            </div>
          )}
        </div>
      </div>
      </>
      )}
      <div className="px-8">
        {error ? <div title={error}><Empty className="mt-4" title={`Couldn’t load ${id}`} text="Check your connection and try again." /></div>
          : !data ? <Skeleton className="mt-4 h-64 rounded-2xl" />
          : !data.length ? <Empty className="mt-4" title="Nothing here right now" text={`YouTube Music has no page for ${id} right now.`} />
          : data.flatMap((shelf, n) => [
            <Section key={shelf.title} title={shelf.title}>
              {shelf.tracks.length > 0 && <TrackGrid tracks={shelf.tracks} />}
              {shelf.albums.length > 0 && <Albums items={shelf.albums} />}
            </Section>,
            // Popular artists come after the songs, as on an artist's page.
            n === 0 && artists.length >= 4 && <Section key="artists" title="Popular Artists"><ArtistCards items={artists.map((a) => ({ id: "", ...a }))} /></Section>,
          ])}
      </div>
    </div>
  );
}

const YTMusicLogo = ({ className }: { className: string }) => <svg viewBox="0 0 48 48" aria-hidden className={`shrink-0 rounded-full ${className}`}><circle cx="24" cy="24" r="24" fill="#f00" /><circle cx="24" cy="24" r="12.5" fill="none" stroke="#fff" strokeWidth="1.6" /><path d="M20 17.5v13l11-6.5z" fill="#fff" /></svg>;
// YouTube Music as a profile: your own playlists first when you're connected, then its playlists, a row per mood & genre,
// each loaded as it scrolls near.
export function YouTubeMusicPage() {
  const { data, error } = useAsync(moods, []);
  const mine = useMyLists(!!useYtMusic((s) => s.auth)), ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`animate-enter ${ns ? "ns-page" : ""}`}>
      {/* Nonchalant: the big title like every other page, no red wash or logo tile. */}
      {ns ? <div className="ns-hero grid px-8 pt-14 pb-2"><h1 className="text-display">YouTube <em>Music</em></h1><p>Playlists for every mood and genre</p></div> : <div className="flex items-end gap-8 px-8 pt-28 pb-6 text-white" style={{ background: `linear-gradient(to bottom, ${MAST.tomato}, color-mix(in oklab, ${MAST.tomato} 62%, #000))` }}>
        <YTMusicLogo className="size-[clamp(120px,16cqw,184px)] shadow-[0_24px_48px_-16px_rgb(0_0_0/.55)]" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-white/75">Profile</div>
          <h1 className={title("YouTube Music")}>YouTube Music</h1>
          <div className="mt-2 text-white/75">Playlists for every mood and genre</div>
        </div>
      </div>}
      <div className="px-8 pb-8">
        {mine.length > 0 && <Section title="Your Playlists"><Albums items={mine.map((l) => ({ id: l.id, title: l.title, thumb: l.thumb, kind: "Playlist", by: l.count ? plural(l.count, "song") : undefined }))} /></Section>}
        {error ? <div title={error}><Empty className="mt-8" title="Couldn’t load these" text="YouTube Music’s playlists didn’t come through. Check your connection and try again." /></div> : !data ? <Skeleton className="mt-12 h-64 rounded-2xl" /> : data.map((m) => <MoodShelf key={m.browseId + m.params} mood={m} />)}
      </div>
    </div>
  );
}
function MoodShelf({ mood }: { mood: Mood }) {
  const ref = useRef<HTMLDivElement>(null), [near, setNear] = useState(false);
  useEffect(() => { const io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { root: ref.current!.closest(".overflow-y-auto"), rootMargin: "600px 0px" }); io.observe(ref.current!); return () => io.disconnect(); }, []);
  const { data } = useAsync(() => (near ? moodLists(mood) : undefined), [near]);
  if (data && !data.length) return null;
  return <div ref={ref}><Section title={mood.title}>{data ? <Albums items={data} /> : <Skeleton className="h-60 rounded-2xl" />}</Section></div>;
}

const RELEASES = { All: () => true, Albums: (a: Album) => a.kind === "Album", "Singles & EPs": (a: Album) => a.kind === "Single" || a.kind === "EP" };

// Nonchalant: one line under the tabs slides to the picked one (index.css .ns-tabs::after); placed before paint, it only moves after the first.
function useTabLine() {
  const tabs = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = tabs.current, on = el?.querySelector<HTMLElement>('[aria-checked="true"]'); if (!el || !on) return; el.style.setProperty("--x", `${on.offsetLeft}px`); el.style.setProperty("--w", `${on.offsetWidth}`); if (!el.dataset.ready) requestAnimationFrame(() => (el.dataset.ready = "")); });
  return tabs;
}
export function ReleasesPage() {
  const { data, error } = useAsync(newReleases, []);
  const [filter, setFilter] = useState<keyof typeof RELEASES>("All"), ns = useSettings((s) => s.look) === "nonchalant", tabs = useTabLine();
  return (
    <div className={`animate-enter px-8 pt-14 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">New <em>Releases</em></h1></div> : <h1 className="text-display">New Releases</h1>}
      <div ref={tabs} role="radiogroup" aria-label="Show" className={ns ? "ns-tabs mt-6" : "mt-6 flex gap-2"}>
        {Object.keys(RELEASES).map((f) => (
          <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f as keyof typeof RELEASES)} className={ns ? "" : `${pill} ${filter === f ? "bg-ink text-paper" : "bg-ink/[0.07] hover:bg-ink/[0.12]"}`}>{f}</button>
        ))}
      </div>
      <div className="mt-6">
        {error ? <div title={error}><Empty title="Couldn’t load new releases" text="Check your connection and try again." /></div> : !data ? <Skeleton className="h-64 rounded-2xl" /> : <Albums items={data.filter(RELEASES[filter])} grid />}
      </div>
    </div>
  );
}

// A sheet that rises from the player bar: Now Playing (the artwork, with lyrics or Up Next beside it), or
// just the lyrics, big, on the artwork's colour. Always mounted so it can slide both ways; transitions,
// not keyframes, so a quick open-close reverses from wherever it is. Its contents go once it's down,
// so a closed sheet costs nothing.
// The player bar's outline, which the sheet opens out of and folds back into.
function from() {
  const r = document.querySelector("[data-player]")?.getBoundingClientRect();
  return r ? `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 16px)` : "inset(100% 0 0 0)";
}

// Lyrics or Up Next beside the song, or neither: the song alone in the middle. Everything glides to its new place (with Reduce Motion, the room fades from one to the other: index.css).
export function setSide(nowSide: "lyrics" | "queue" | "none") {
  const go = () => flushSync(() => useSettings.setState({ nowSide }));
  document.startViewTransition ? document.startViewTransition(go) : go();
}

export function NowPlaying({ controls }: { controls: ReactNode }) {
  const sheet = useStore((s) => s.sheet);
  // Which one it was stays while it slides away, so it doesn't change on the way down.
  const [last, setLast] = useState(sheet);
  if (sheet && sheet !== last) setLast(sheet);
  const open = !!sheet;
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => setDrawn(false), 420);
    return () => clearTimeout(t);
  }, [open]);
  const big = (sheet ?? last) === "lyrics";
  const queue = useStore((s) => s.queue);
  const index = useStore((s) => s.index);
  const track = queue[index];
  const upNext = queue.slice(index + 1);
  const source = useStore((s) => s.source), radio = useStore((s) => s.radio), fromName = sourceName(source, queue, useLibrary());
  const side = useSettings((s) => s.nowSide ?? "none"), stage = side === "none";
  const lyrics = useLyrics(track, true);
  const extras = useExtras(track, lyrics.value);
  const drift = useSettings((s) => s.lyricsDrift), ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: full-screen lyrics keep Now Playing's room (index.css)
  // Loading the next song isn't a pause: the record keeps turning through the change instead of tucking in and out.
  const loading = useStore((s) => s.loading), paused = useSyncExternalStore(subscribeAudio, () => audio.paused) && !loading;
  const close = useRef<HTMLButtonElement>(null);
  const playingFrom = fromName && <span className="np-from text-sm font-medium text-white/85">Playing from <b className="font-bold text-white">{radio ? `${fromName} Radio` : fromName}</b></span>;

  // Focus moves into the sheet, and back to wherever it was when the sheet closes.
  useEffect(() => {
    if (!open) return;
    const was = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    return () => was?.focus({ preventScroll: true });
  }, [open]);

  // Both views: the controls and the pointer fade out once it rests for a moment, and any move or key brings them back.
  // Resting on the controls keeps them up. Only the pointer really moving wakes them (or a click, or Tab to reach them): coming back to
  // the window sends a move from where the pointer already was, and play/pause keys or scrolling the words leave them resting.
  // The top row rests on its own timer: resting on the controls under the title doesn't keep it up, and resting on it doesn't keep them up.
  const [idle, setIdle] = useState(false), [topIdle, setTopIdle] = useState(false);
  useEffect(() => {
    if (!open) return setIdle(false), setTopIdle(false);
    let t = 0, u = 0, x = NaN, y = NaN;
    const wake = (e?: Event) => {
      if (e instanceof PointerEvent && e.type === "pointermove") { const still = (e.screenX === x && e.screenY === y) || Number.isNaN(x); (x = e.screenX), (y = e.screenY); if (still) return; }
      if (e instanceof KeyboardEvent && e.key !== "Tab") return;
      const at = e?.target as Element | null;
      setIdle(false), clearTimeout(t), !at?.closest?.("[data-awake]") && (t = window.setTimeout(() => setIdle(true), 2500));
      setTopIdle(false), clearTimeout(u), !at?.closest?.("[data-awake-top]") && (u = window.setTimeout(() => setTopIdle(true), 2500));
    };
    const kinds = ["pointermove", "pointerdown", "keydown"];
    wake(), kinds.forEach((k) => addEventListener(k, wake));
    return () => (clearTimeout(t), clearTimeout(u), kinds.forEach((k) => removeEventListener(k, wake)));
  }, [open]);
  const rest = `transition-opacity duration-500 ${idle ? "pointer-events-none opacity-0" : ""}`;
  const topRest = `transition-opacity duration-500 ${topIdle ? "pointer-events-none opacity-0" : ""}`;
  // Beside the lyrics or Up Next, the song's side can be dragged wider or narrower, as the album pages' cover can; double-click puts it back.
  const width = useSettings((s) => s.nowWidth), [sizing, setSizing] = useState(false), grab = useRef({ x: 0, w: 0 });
  const size = (w?: number) => useSettings.setState({ nowWidth: w && Math.round(Math.min(560, Math.max(300, w))) });
  const drag = (on: boolean) => (setSizing(on), (document.documentElement.style.cursor = on ? "col-resize" : ""), document.documentElement.classList.toggle("resizing", on));

  return (
    <div
      inert={!open}
      data-sheet
      role="dialog"
      aria-modal="true"
      aria-label={big ? "Lyrics" : "Now Playing"}
      className={`fixed inset-0 z-30 overflow-clip ${idle ? "cursor-none [&_*]:cursor-none" : ""} ${big && !ns ? "bg-accent-vivid" : "bg-accent-deep"} ${
        open
          ? "visible [clip-path:inset(0_round_0)] [transition:clip-path_550ms_var(--ease-drawer),background-color_300ms]"
          : "invisible [clip-path:var(--from)] [transition:clip-path_400ms_var(--ease-drawer),visibility_0s_400ms]"
      }`}
      style={{ "--from": from() } as CSSProperties}
    >
      {/* The blurred cover is the room's light; on Now Playing it turns slowly while the song plays, and stops with it. */}
      {drawn && track && <div data-paused={paused || (big && !ns) || !open || !drift || undefined} className={`room absolute inset-0 transition-opacity duration-300 ${big && !ns ? "opacity-0" : "opacity-45"}`}><img src={art(track.thumb, 120)} alt="" className="size-full object-cover blur-3xl saturate-150" /></div>}
      {drawn && big && !ns && <Drift moving={open && drift} />}
      <div className={`absolute inset-0 transition-opacity duration-300 ${big ? "bg-linear-to-b from-black/0 to-black/15" : "bg-linear-to-t from-black/45 to-black/5"}`} />
      {/* Everything on the sheet is white: the palette is remapped rather than restyled. */}
      {!drawn ? null : big ? (
        <div key="lyrics" data-tauri-drag-region className="relative flex h-full animate-enter flex-col pb-24 text-white [--color-accent:white] [--color-ink:white] [--color-muted:rgb(255_255_255/0.75)]">
          {/* The song and artist are in the player bar under it, so the words have the page to themselves, from the very top: the lyric tools sit in the top row by the close button (it would cover them in a header of their own). */}
          <LyricLines track={track} lyrics={lyrics} extras={extras} live={open} size="big" />
        </div>
      ) : (
        <div key="playing" data-tauri-drag-region className={`relative flex h-full animate-enter text-white [--color-accent:white] [--color-ink:white] [--color-paper:black] [--color-muted:rgb(255_255_255/0.68)] ${stage ? "items-center justify-center px-16 pt-24 pb-12" : "gap-16 px-16 pt-24 pb-14"}`}>
          {/* The cover stands over the song and its controls, the record spinning out to its right: alone in the middle of the room, or on the left beside the lyrics or Up Next. */}
          <div data-tauri-drag-region style={!stage && width ? { width: `clamp(300px, ${width}px, calc(100vw - 36rem))` } : undefined} className={`np-stack relative flex min-h-0 w-[min(calc(50vw-6rem),520px)] flex-none flex-col ${stage ? "items-center [--w:min(100%,max(160px,calc(100vh-27rem)))]" : "justify-end [--w:min(62%,40vh)]"}`}>
            {/* The grip sits in the middle of the gap, the playlist pages' short pill: faint while the pointer moves, brighter under it. */}
            {!stage && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize"
                title="Drag to resize. Double-click to reset."
                tabIndex={0}
                onPointerDown={(e) => e.button === 0 && (e.preventDefault(), (grab.current = { x: e.clientX, w: e.currentTarget.parentElement!.offsetWidth }), e.currentTarget.setPointerCapture(e.pointerId), drag(true))}
                onPointerMove={(e) => sizing && size(grab.current.w + e.clientX - grab.current.x)}
                onLostPointerCapture={() => drag(false)}
                onDoubleClick={() => size()}
                onKeyDown={(e) => { const by = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (by) size(e.currentTarget.parentElement!.offsetWidth + by), e.preventDefault(); }}
                className={`absolute -inset-y-24 -right-[42px] z-10 w-5 cursor-col-resize outline-none before:absolute before:top-1/2 before:left-[7.5px] before:h-11 before:w-[5px] before:-translate-y-1/2 before:rounded-full before:bg-white before:transition-opacity hover:before:opacity-55 focus-visible:before:opacity-55 ${sizing ? "before:opacity-55" : `before:opacity-20 ${rest}`}`}
              />
            )}
            {track ? <Sleeve track={track} paused={paused} /> : <div className="sleeve rounded-2xl ring-1 ring-white/20 ring-inset" />}
            <div className="mt-8 w-full">
              {track ? (
                <>
                  {/* The song's menu and its saved check (or the plus that saves it) sit apart from the artist, together at its right, so they glide as one
                      between layouts. Alone in the middle, a blank as wide as them on the left keeps the song centred. */}
                  <div className="flex items-center gap-2">
                    {stage && <div aria-hidden className="w-[72px] shrink-0" />}
                    <div className={`min-w-0 flex-1 ${stage ? "text-center" : ""}`}>
                      <h1 key={track.id} style={{ "--w": Math.max(...track.title.split(/\s+/).map((w) => w.length)) } as CSSProperties} className={`np-title w-fit ${stage ? "mx-auto" : ""} [view-transition-name:np-title] leading-[0.95] font-extrabold tracking-[-0.04em] text-balance break-words ${track.title.length <= 28 ? "text-[clamp(36px,4.4vw,64px)]" : "text-[clamp(28px,3vw,44px)]"}`}>{hasAlbum(track) ? <button onClick={() => goToAlbum(track)} className="group/t [text-align:inherit]"><Words text={track.title} /></button> : <Words text={track.title} />}</h1>
                      <div className={`mt-3 w-fit max-w-full truncate text-xl text-white/75 [view-transition-name:np-artist] ${stage ? "mx-auto" : ""}`}><Artists list={track.artists} /></div>
                    </div>
                    <button onClick={() => trackMenu(track)} aria-label="More" title="More" aria-haspopup="menu" className={`press grid size-8 shrink-0 place-items-center rounded-full text-muted [view-transition-name:np-more] hover:text-ink`}><Ellipsis size={22} /></button>
                    <div className="scale-125 [view-transition-name:np-like]"><LikeButton track={track} /></div>
                  </div>
                  <div data-awake className="mt-7 [view-transition-name:np-controls]">{controls}</div>
                </>
              ) : (
                <>
                  <h1 className="text-[clamp(40px,5vw,72px)] leading-[0.95] font-extrabold tracking-[-0.04em]">Nothing playing</h1>
                  <Start />
                </>
              )}
            </div>
          </div>
          {/* Lyrics or Up Next, from the top of the room to the bottom: the lyric tools float over where the lines fade in. The player's buttons switch between them. */}
          {!stage && (
            <div data-bare={topIdle || undefined} className="np-panel relative -mt-24 -mb-14 flex min-h-0 min-w-0 flex-1 flex-col [view-transition-name:np-panel]">
              {side === "lyrics" ? (
                <>
                  <LyricLines track={track} lyrics={lyrics} extras={extras} live={sheet === "playing"} />
                </>
              ) : (
                // Up Next as the Queue pane has it (Next in Queue, Next from its list, Autoplay; drag to reorder), bigger, under a title like the song's.
                <div data-scroller aria-label="Up Next" className="@container/q -mx-3 min-h-0 overflow-y-auto pt-24 pb-14 [mask-image:linear-gradient(to_bottom,transparent_64px,black_96px,black_85%,transparent)]">
                  <div className="flex items-center gap-3 px-3">
                    <h2 className="flex-1 text-[clamp(28px,2.6vw,40px)] leading-none font-extrabold tracking-[-0.035em]">Up Next</h2>
                    {upNext.length > 0 && <button onClick={clearQueue} className={`${round} w-auto px-3 text-sm font-semibold`}>Clear</button>}
                  </div>
                  <QueueSongs room />
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {/* The top row: the lyric tools beside the close button, and where the queue came from, like Spotify's "Playing from", centred across
          the window: over the row when the tools show, in it when they don't. */}
      <div data-tauri-drag-region className="@container/lyr absolute inset-x-6 top-12 z-10 grid h-9 grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-3">
        {drawn && !big && playingFrom && <span data-tauri-drag-region className={`absolute left-1/2 max-w-[40vw] -translate-x-1/2 truncate text-center whitespace-nowrap ${side === "lyrics" ? "bottom-full mb-2.5" : "top-1/2 -translate-y-1/2"} ${topRest}`}>{playingFrom}</span>}
        <span />
        <span />
        <div className="flex justify-end gap-2">
          {drawn && (big || side === "lyrics") && (
            <div data-awake-top className={`flex ${topRest}`}>
              <LyricBar track={track} lyrics={lyrics.value} extras={extras} full={() => useStore.setState({ sheet: big ? "playing" : "lyrics" })} small={big} />
            </div>
          )}
          <button ref={close} onClick={() => useStore.setState({ sheet: undefined })} aria-label="Close" data-awake-top className={`glass press grid size-9 shrink-0 place-items-center rounded-full text-white ${topRest}`}>
            <ChevronDown size={20} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </div>
  );
}

// Now Playing's cover is a record sleeve: while the song plays its record slides out and turns at 33⅓, and on pause it stops and
// tucks back in while the sleeve sinks back a touch. The record's label is the cover, and the cover lights the floor under it.
// A new song's cover fades in over the last one once it has loaded, so the sleeve never flashes empty.
function Sleeve({ track, paused }: { track: Track; paused: boolean }) {
  const [was, setWas] = useState(track.thumb);
  return (
    <div className="sleeve" data-paused={paused || undefined}>
      <img src={art(track.thumb, 120)} alt="" className="sleeve-glow" />
      <div className="record" aria-hidden>
        <i><img src={art(track.thumb, 300)} alt="" /></i>
      </div>
      {was !== track.thumb && <img src={art(was, 1000)} alt="" className="sleeve-art" />}
      <img key={track.thumb} src={art(track.thumb, 1000)} alt="" className="sleeve-art sleeve-new" onLoad={(e) => ((e.currentTarget.dataset.in = ""), setTimeout(() => setWas(track.thumb), 450))} />
    </div>
  );
}

// A new song's title rises in a word at a time.
const Words = ({ text }: { text: string }) => text.split(/\s+/).map((w, i) => <Fragment key={i}>{i ? " " : ""}<span style={{ "--i": Math.min(i, 10) } as CSSProperties} className="group-hover/t:underline">{w}</span></Fragment>);

// The lyrics view's own backdrop, whether lines or words are lit: soft blobs of the artwork's colours drifting
// under the words. Only transforms move, which the GPU does without repainting; it stops while the sheet
// is going away, and stays still with Moving Lyrics Background off.
function Drift({ moving }: { moving: boolean }) {
  return (
    <div aria-hidden data-paused={!moving || undefined} className="drift absolute inset-0 overflow-hidden [contain:strict]">
      <i /><i /><i />
    </div>
  );
}

// Nothing playing: a way to start something, where the song would be.
function Start() {
  const liked = useLibrary((s) => s.liked);
  const pill = "press h-10 rounded-full px-5 text-[15px] font-bold";
  return (
    <>
      <p className="mt-3 text-xl text-white/75">{liked.length ? "Pick a song, or shuffle the ones you love." : "Search for anything to play."}</p>
      <div className="mt-6 flex gap-2">
        {liked.length > 0 && <button onClick={() => shufflePlay(liked, libraryKey("liked"))} className={`${pill} bg-white text-black`}>Shuffle Liked Songs</button>}
        <button onClick={() => (useStore.setState({ sheet: undefined }), go("search"))} className={`${pill} ${liked.length ? "bg-white/15 hover:bg-white/25" : "bg-white text-black"}`}>Search</button>
      </div>
    </>
  );
}
const round = "press grid size-8 shrink-0 place-items-center rounded-full bg-white/15 hover:bg-white/25";

type Extras = ReturnType<typeof useExtras>;

// The lyric tools as one glass pill (the Lyrics boards' toolbar): Romanise, Translate and Genius, then the style, then the
// timing (Earlier and Later are in its panel), then the source, editing, the lyric card and full screen, with a hairline between each group. Romanise and
// Translate are settings, so they carry to the next song. Narrow windows drop the words and keep the icons.
const tb = (pressed?: boolean) => `press flex h-7 min-w-7 shrink-0 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-semibold tabular-nums transition-colors duration-150 ${pressed ? "bg-white text-black" : "hover:bg-white/15"}`;
const icon = "press grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-150 hover:bg-white/15";
const label = "@max-3xl/lyr:hidden";
function LyricBar({ track, lyrics, extras: { can, on, to, loading, failed, retry }, full, small }: { track?: Track; lyrics?: Lyrics | null; extras: Extras; full?: () => void; small?: boolean }) {
  const by = useTiming((s) => (track ? s.songs[songKey(track)] ?? 0 : 0));
  const [timing, setTiming] = useState<DOMRect>(), [from, setFrom] = useState<DOMRect>();
  const words = useSettings((s) => s.lyricsWords), meanings = useSettings((s) => s.lyricsGenius);
  // Genius is looked up either way (once a song), so its button only shows on songs it explains.
  const genius = useGenius(track, lyrics);
  if (!track) return null;
  const groups = [
    [
      failed && (on.translate || on.romanise) && <button key="retry" onClick={retry} title="Translation didn’t come through" className={`${tb()} text-white/75 hover:text-white`}>Try Again</button>,
      can.romanise && <button key="rom" onClick={() => useSettings.setState({ lyricsRomanise: !on.romanise })} aria-pressed={on.romanise} aria-label="Romanise" title="Show the lyrics in Latin letters" className={tb(on.romanise)}>{on.romanise && loading ? <Dots /> : <CaseSensitive size={17} />}<span className={label}>Romanise</span></button>,
      can.translate && <button key="tr" onClick={() => useSettings.setState({ lyricsTranslate: !on.translate })} aria-pressed={on.translate} aria-label="Translate" title={`Translate to ${languageName(to)}`} className={tb(on.translate)}>{on.translate && loading ? <Dots /> : <Languages size={15} />}<span className={label}>Translate</span></button>,
      // Its chip is the lines' own bubble: Genius-yellow while they show, grey while they're hidden.
      (genius.about || genius.notes.some(Boolean)) && <button key="gen" onClick={() => useSettings.setState({ lyricsGenius: !meanings })} aria-pressed={meanings} aria-label="Genius" title="What the lyrics mean" className={`${tb()} pl-1 ${meanings ? "" : "text-white/60"}`}><span className="spark-chip"><Quote aria-hidden /></span><span className={label}>Genius</span></button>,
    ],
    // Settings → Lyrics → Word by Word, here too, as one button that flips and says which is on: Words lights each word, Lines whole lines. Borrowed lyrics without words (a slowed version whose original has none) can only show lines.
    lyrics?.synced && canAlign && (lyrics.borrowed !== BORROWED || lyrics.lines.some((x) => x.words?.length))
      ? [<button key="words" onClick={() => useSettings.setState({ lyricsWords: !words })} aria-label="Word by Word" aria-pressed={words} title={words ? "Word by Word" : "Line by Line"} className={`${tb()} px-2.5`}>{words ? "Words" : "Lines"}</button>]
      : [],
    lyrics?.synced
      ? [<button key="t" onClick={(e) => setTiming(e.currentTarget.getBoundingClientRect())} aria-label="Lyrics Timing" title="Lyrics Timing (double-click to reset)" className={tb()}>{by ? `${by > 0 ? "+" : ""}${by.toFixed(2)}s` : "0s"}</button>]
      : [],
    [
      <button key="src" onClick={(e) => setFrom(e.currentTarget.getBoundingClientRect())} aria-label="Lyrics Source" title="Lyrics Source" className={icon}><BookText size={15} /></button>,
      <button key="edit" onClick={() => editLyrics(track)} aria-label="Edit Lyrics" title="Edit Lyrics" className={icon}><PencilLine size={15} /></button>,
      lyrics?.lines.some((l) => l.text) && <button key="card" onClick={() => makeCard(track)} aria-label="Lyric Card" title="Lyric Card" className={icon}><Share size={15} /></button>,
      // Full screen, the opposite arrows go back to Now Playing.
      full && (small ? <button key="full" onClick={full} aria-label="Now Playing" title="Now Playing" className={icon}><Minimize2 size={15} /></button> : lyrics?.lines.length && <button key="full" onClick={full} aria-label="Full Screen Lyrics" title="Full Screen Lyrics" className={icon}><Maximize2 size={15} /></button>),
    ],
  ].map((g) => g.filter(Boolean)).filter((g) => g.length);
  return (
    <>
      <div role="toolbar" aria-label="Lyric tools" className="flex h-9 max-w-full shrink-0 items-center gap-0.5 rounded-full bg-black/25 px-1 text-white backdrop-blur-xl backdrop-saturate-150">
        {groups.map((g, k) => [k > 0 && <span key={`sep${k}`} aria-hidden className="mx-1 h-4 w-px shrink-0 bg-white/20" />, ...g])}
      </div>
      {timing && <BarPanel label="Lyrics Timing" at={timing} onClose={() => setTiming(undefined)} again={() => nudgeLyrics(track, null)}><TimingPanel track={track} /></BarPanel>}
      {from && <BarPanel label="Lyrics Source" at={from} onClose={() => setFrom(undefined)}><SourcePanel key={songKey(track)} track={track} lyrics={lyrics} /></BarPanel>}
    </>
  );
}

// The editor opens on your own lyrics, or else the song's current ones (as LRC when synced) to fix.
function editLyrics(t: Track) {
  const key = songKey(t);
  const now = lyricsNow(t, true);
  const text = useMine.getState().songs[key]?.text ?? (now ? asText(now) : "");
  useStore.setState({ dialog: { kind: "edit", key, title: titleOf(t), artist: t.artists[0]?.name ?? "", text, track: t } });
}
// A card starts from the line being sung, or the first one with words.
function makeCard(t: Track) {
  const lines = lyricsNow(t)?.lines ?? [];
  const at = lineNow(lyricsNow(t));
  const first = lines[at]?.text ? at : lines.findIndex((l) => l.text);
  useStore.setState({ dialog: { kind: "card", track: t, pick: first >= 0 ? [first] : [] } });
}

const SIZES = {
  big: { ol: "max-w-5xl text-[clamp(30px,3.6vw,58px)] leading-[1.06] font-extrabold tracking-[-0.03em]", note: "text-[clamp(28px,3.2vw,44px)] tracking-tight", bar: "h-10", pad: "px-[max(4rem,7vw)]", top: "pt-[14vh]", fade: "[mask-image:linear-gradient(to_bottom,transparent,black_18%,black_68%,transparent)]" },
  panel: { ol: "text-[clamp(24px,2.3vw,34px)] leading-[1.12] font-extrabold tracking-[-0.025em]", note: "text-2xl", bar: "h-7", pad: "", top: "pt-36", fade: "[mask-image:linear-gradient(to_bottom,transparent_var(--fade-a),black_var(--fade-b),black_78%,transparent)]" },
};
const LEAD = 0.35; // the view moves this early (s), so it lands as the line starts (am-lyrics' look-ahead)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
// How soft a line is, by where it sits from the one in focus (am-lyrics' falloff): the next few barely,
// the rest a little more. Lines farther than twenty away go unblurred: past even a tall window, and blur costs.
const blurAt = (d: number) => (Math.abs(d) > 20 ? undefined : d === -1 ? 0.035 : d === 1 || d === 2 ? 0.028 : d === 3 ? 0.05 : 0.07);
type Words = { words: Word[]; groups: Group[] };

// Lyrics that follow the song, moving the way am-lyrics (and Apple Music) does. The line being sung is
// bright and full size, the rest smaller, dimmer and softer the further they are; as the song moves on,
// the lines glide up on springs, each a beat after the last. Words lift as they're sung, the fill wipes
// across them with a soft edge, held words swell and glow letter by letter, and long instrumental
// breaks breathe with three dots. Clicking a line plays from it; scrolling by hand makes every line
// sharp for five seconds. live: on screen. It re-renders only when the line changes; all motion is
// painted straight to the DOM, and lines move on the GPU. The system's Reduce Motion doesn't stop it (it
// looked broken without its motion); Settings → Lyrics has a switch of its own.
function LyricLines({ track, lyrics, extras, live, size = "panel" }: { track?: Track; lyrics: ReturnType<typeof useLyrics>; extras: Extras; live: boolean; size?: keyof typeof SIZES }) {
  const { value, loading } = lyrics;
  const at = useLine(value);
  const still = useSettings((s) => s.lyricsStill), ns = useSettings((s) => s.look) === "nonchalant";
  // Reduce Lyric Motion: the lines move as one block, as the line lights up rather than before it (it read as two moves).
  const early = useLine(value, LEAD);
  const ahead = still ? at : early;
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(0); // when you last scrolled by hand: the view leaves you there for five seconds
  const [scrolling, setScrolling] = useState(false);
  const motion = useRef<Motion>({ springs: new Map(), tops: new WeakMap(), width: 0 });
  const shown = useRef<string | null>(null); // the song last laid out: a new one jumps, rather than glides
  const whole = useRef(-1); // the line being sung lit whole, before its words came
  const synced = !!value?.synced;
  const lines = value?.lines ?? [];
  const sz = SIZES[size];
  const genius = useGenius(useSettings((s) => s.lyricsGenius) ? track : undefined, value);
  const [open, setOpen] = useState<Note>(); // the explanation showing: the view stays put while it's open
  // Word by Word off lights whole lines, even on songs whose lyrics time each word (Intel Macs, where the
  // switch is hidden, still light those). Not while the song's own word timings are on their way: a guess runs ahead of a pause ("Uh, … Been
  // dreaming"), then jumps back when they land.
  // Turning it on mid-song shows the guess straight away, and the line being sung changes too, rather than waiting for the next song.
  const wordsOn = useSettings((s) => s.lyricsWords);
  const flip = useRef({ on: wordsOn, song: "" });
  if (flip.current.on !== wordsOn) (flip.current = { on: wordsOn, song: wordsOn ? (track?.id ?? "") : "" }), (whole.current = -1);
  const estimate = wordsOn && (!lyrics.timing || flip.current.song === track?.id);
  const byWord = wordsOn;

  // The lines around the one being sung, as words: their own timings when they have them (and show their
  // own words, not a romanisation); otherwise spread by the words' lengths.
  const near = useMemo(() => {
    const out = new Map<number, Words>();
    for (const i of synced ? new Set([at - 1, at, ahead]) : []) {
      const line = lines[i];
      if (!line?.text) continue;
      const roman = extras.romanised?.[i];
      const real = !!line.words && !roman && (byWord || !canAlign);
      const words = real ? line.words! : estimate ? estimateWords(lines, i, roman ?? line.text) : undefined;
      // Words that land partway through a line start on the next one, so the line being sung doesn't dim back to them.
      if (words && !(i === at && whole.current === at)) out.set(i, { words, groups: groups(words, real) });
    }
    if (synced && lines[at]?.text && !out.has(at)) whole.current = at;
    return out;
  }, [value, at, ahead, extras.romanised, estimate, byWord]);

  // The line coming up sits a third of the way down. Opening, or a new song, jumps there (before it's
  // drawn, so it never flashes the top); after that the lines spring there. Any render that moves lines
  // (backing vocals opening, a break's row closing, a translation coming in) springs them from where they
  // were too, so nothing jumps; while you scroll by hand the view stays where you put it.
  useLayoutEffect(() => {
    const root = box.current;
    if (!live || !root || !value) return void (shown.current = null);
    const el = synced && !open && Date.now() - held.current >= 5000 ? root.querySelector<HTMLElement>(`[data-line="${Math.max(0, ahead)}"]`) : null;
    // The same song's lyrics changing (its words found, or moved to fit the song) glide too.
    const glide = shown.current === track?.id;
    shown.current = track?.id ?? null;
    cascade(root, el, Math.max(0, ahead), motion.current, glide, still);
  });

  // The line being sung, every frame while playing and again on a pause or seek: the fill, each word's
  // lift, held words' letters, backing vocals, and an instrumental break's dots. The player's events
  // wake it without a re-render.
  useEffect(() => {
    const root = box.current;
    if (!live || !root) return;
    // After a seek back, lines still to come lose the lift they had.
    root.querySelectorAll<HTMLElement>("[data-line]").forEach((l) => {
      if (+l.dataset.line! <= at) return;
      l.querySelectorAll(".lw[data-on]").forEach((w) => w.removeAttribute("data-on"));
      l.querySelectorAll<HTMLElement>(".lc").forEach((c) => (c.style.transform = ""));
    });
    const el = root.querySelector<HTMLElement>(`[data-line="${at}"]`);
    if (!el) return;
    const set = near.get(at);
    const line = lines[at];
    const all = (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
    const syl = all("[data-s]:not([data-c])"), chars = all("[data-c]"), lifts = all(".lw[data-g]"), letters = all(".lc"), bg = all("[data-b]");
    const prev = lines[at - 1]?.bgWords?.length ? lines[at - 1] : undefined, tailEl = prev && root.querySelector<HTMLElement>(`[data-line="${at - 1}"]`);
    const tail = tailEl ? [...tailEl.querySelectorAll<HTMLElement>("[data-b]")] : [], tailEnd = prev ? Math.max(...prev.bgWords!.map((w) => w.end ?? w.time + 1)) : 0;
    root.querySelectorAll("[data-tail]").forEach((l) => l !== tailEl && l.removeAttribute("data-tail"));
    const gap = el.classList.contains("lyric-gap") && el.firstElementChild ? (el.firstElementChild as HTMLElement) : undefined;
    let frame = 0;
    const paint = () => {
      const now = playhead();
      if (set) {
        const p = wordProgress(set.words, lines, at, now);
        syl.forEach((s) => s.style.setProperty("--p", String(p[+s.dataset.s!])));
        chars.forEach((c) => c.style.setProperty("--p", String(clamp01(p[+c.dataset.s!] * +c.dataset.n! - +c.dataset.k!))));
        lifts.forEach((w) => w.toggleAttribute("data-on", now >= set.groups[+w.dataset.g!].start));
        if (!still) letters.forEach((c) => letter(c, set.groups[+c.dataset.g!], now));
      }
      if (line?.bgWords && bg.length) {
        const p = wordProgress(line.bgWords, lines, at, now);
        bg.forEach((s) => s.style.setProperty("--p", String(p[+s.dataset.b!])));
      }
      // The last line's backing vocals often run on into this one: they stay open and keep lighting till sung.
      if (prev && tailEl) {
        const p = wordProgress(prev.bgWords!, lines, at - 1, now);
        tail.forEach((s) => s.style.setProperty("--p", String(p[+s.dataset.b!])));
        // Closing the tail moves the lines under it, so they spring there rather than jump.
        if (tailEl.hasAttribute("data-tail") !== now < tailEnd) tailEl.toggleAttribute("data-tail", now < tailEnd), cascade(root, null, at, motion.current, true, still);
      }
      if (gap) breathe(gap, line.time, lines[at + 1].time, now, still);
      frame = stopped() ? 0 : requestAnimationFrame(paint);
    };
    const wake = () => (cancelAnimationFrame(frame), paint());
    wake();
    const off = subscribeAudio(wake);
    // Held words left mid-swell (a seek, or the line moving on) come to rest, raised and unlit.
    return () => (off(), cancelAnimationFrame(frame), set && letters.forEach((c) => letter(c, set.groups[+c.dataset.g!], Infinity)));
  }, [live, at, near, still]);

  const quiet = useRef(0);
  const hold = () => {
    held.current = Date.now();
    setScrolling(true);
    clearTimeout(quiet.current);
    quiet.current = setTimeout(() => setScrolling(false), 5000);
  };
  const seekTo = (time: number) => {
    held.current = 0;
    setScrolling(false);
    audio.currentTime = time;
    if (audio.paused) void toggle();
  };
  const note = `font-bold ${sz.note}`;
  const google = extras.translation && extras.romanised && !value?.lines.some((l) => l.roman) ? "Translation and romanisation" : extras.translation ? "Translation" : extras.romanised && !value?.lines.some((l) => l.roman) ? "Romanisation" : "";

  if (!track) return size === "big" ? <div className={`${sz.top} ${sz.pad}`}><p className={note}>Nothing playing.</p><Start /></div> : <p className={`${sz.top} text-white/60 ${sz.pad}`}>Lyrics show here when a song plays.</p>;
  if (loading && !value)
    return (
      <div role="status" className={`flex animate-pulse flex-col gap-4 ${sz.top} ${sz.pad}`}>
        <span className="sr-only">Loading lyrics…</span>
        {[70, 55, 80, 45, 65].map((w) => <div key={w} className={`rounded-full bg-white/15 ${sz.bar}`} style={{ width: `${w}%` }} />)}
      </div>
    );
  // No source had any, or none answered (they're asked again next time): no lyrics either way, no error.
  if (!value)
    return (
      <div className={`flex flex-col items-start gap-4 ${sz.top} ${sz.pad}`}>
        <p className={note}>No lyrics for this one yet.</p>
        <button onClick={() => lookAgain(track)} className={ns ? "ns-ghost" : "press h-8 rounded-full bg-white/15 px-3.5 text-sm font-semibold text-white/80 hover:bg-white/25 hover:text-white"}>
          Look Again
        </button>
      </div>
    );
  if (value.instrumental) return <p className={`${sz.top} ${note} ${sz.pad}`}>♪ Instrumental</p>;

  const focus = Math.max(0, ahead);
  return (
    <div
      ref={box}
      onWheel={hold}
      onTouchMove={hold}
      onKeyDown={hold}
      onPointerDown={(e) => e.target === e.currentTarget && hold()}
      data-plain={!synced || undefined}
      data-blur={(synced && !scrolling && !open) || undefined}
      data-scrolling={scrolling || undefined}
      data-duet={lines.some((l) => l.side) || undefined}
      data-still={still || undefined}
      data-size={size}
      // Full screen, synced lines start where they're read (a little under a third of the way down), so the first line never has to move there.
      className={`lyrics relative min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] ${sz.fade} ${sz.pad} ${size === "big" && synced ? "pt-[26vh]" : sz.top}`}
    >
      {genius.about && <SongAbout key={track.id} text={genius.about} url={genius.url!} />}
      <ol className={`${genius.about ? "pt-10" : size === "big" ? "" : "pt-[8vh]"} ${sz.ol}`}>
        {lines.map((l, i) => {
          if (!l.text) {
            if (!synced) return <li key={i} aria-hidden className="h-[0.8em]" />;
            // A break: three dots when it's an instrumental of 7 s or more, otherwise nothing to see. Its row
            // opens with the view moving to it and closes as the view moves on; the dots show while it plays.
            const long = lines[i + 1] && lines[i + 1].time - l.time >= 7;
            return (
              <li key={i} data-line={i} aria-hidden className="lyric-gap" data-on={(long && i === ahead) || undefined} data-state={i === at ? "now" : undefined}>
                {long && <span className="lyric-dots"><i /><i /><i /></span>}
              </li>
            );
          }
          const text = extras.romanised?.[i] ?? l.text;
          const sub = extras.translation?.[i];
          const d = i - focus;
          const state = !synced ? undefined : i === at ? "now" : i === ahead ? "pre" : undefined;
          const blur = synced && !state ? blurAt(d) : undefined;
          const words = near.get(i);
          // An explained line is tinted; its note's last line ends in a little bubble that pops the explanation open beside it.
          const n = genius.notes[i], last = n && genius.notes[i + 1] !== n;
          const body = (
            <>
              {words ? <LineWords {...words} /> : text}
              {l.bg && (
                <span className="bgv">
                  <span>{(i === at || i === at - 1) && l.bgWords && (byWord || !canAlign) ? l.bgWords.map((w, j) => <span key={j} data-b={j} className="sung">{w.text}</span>) : l.bg}</span>
                </span>
              )}
              {sub && <span dir="auto" className="mt-1 block text-[0.6em] leading-snug font-semibold opacity-80">{sub}</span>}
            </>
          );
          return (
            <li
              key={i}
              data-line={i}
              data-state={state}
              data-past={(synced && i < at) || undefined}
              data-tail={(synced && i === at - 1 && !!l.bgWords?.length && playhead() < Math.max(...l.bgWords.map((w) => w.end ?? w.time + 1))) || undefined} // the last line's backing vocals still running stay open, laid out with the line change so nothing jumps after
              data-dist={synced && d ? Math.min(4, Math.abs(d)) : undefined}
              data-side={l.side}
              dir={isRtl(text) ? "rtl" : undefined}
              data-note={n && open === n ? (genius.notes[i - 1] === n ? (last ? "end" : "mid") : last ? "" : "start") : last ? "" : undefined}
              data-mark={last || undefined}
              data-open={(last && open === n) || undefined}
              className="lyric"
              style={blur ? ({ "--f": `blur(${blur}em)` } as CSSProperties) : undefined}
            >
              {synced ? (
                <button onClick={() => seekTo(l.time)} className="lyric-body">{body}</button>
              ) : (
                <p className="py-1">{body}</p>
              )}
              {last && (
                <button onClick={() => (open === n ? (setOpen(undefined), hold()) : setOpen(n))} aria-expanded={open === n} aria-label="What it means" title="What it means" className="lyric-spark">
                  <Quote aria-hidden />
                </button>
              )}
              {last && open === n && <NotePop note={n} close={() => (setOpen(undefined), hold())} />}
            </li>
          );
        })}
      </ol>
      {/* The padding under it lets the last line scroll up to where the others are read. */}
      <p className="mt-8 pb-[45vh] text-sm font-semibold text-white/70">
        {synced ? "" : "These lyrics aren’t synced to the song yet. "}
        {value.source === "you" ? "Your own lyrics." : `Lyrics from ${value.source}${value.slid ? `, moved ${Math.abs(value.slid).toFixed(1)} s ${value.slid > 0 ? "later" : "earlier"} to fit this song` : ""}.`}
        {value.writers && ` Written by ${value.writers}.`}
        {google && ` ${google} by Google.`}
        {genius.url && " Explanations from Genius."}
      </p>
    </div>
  );
}

// The gist of a Genius text: its first paragraph's opening sentences, about 180 characters; More shows the rest.
function brief(text: string, max = 180) {
  let out = "";
  for (const x of text.split(/\n\s*\n/)[0].match(/[^]+?(?:[.!?]+["”’)]*(?:\s+|$)|$)/g) ?? [text]) {
    if (out && (out + x).length > max) break;
    out += x;
  }
  out = out.trim();
  return out.length > max * 1.5 ? out.slice(0, max).replace(/[\s,;:]+\S*$/, "") + "…" : out;
}

// The short text (whole sentences) with "more" after its full stop, like a caption; the whole text ends in "less".
function Gist({ text, short, more, setMore }: { text: string; short: string; more: boolean; setMore: (m: boolean) => void }) {
  const long = short !== text.trim();
  return (
    <p className="whitespace-pre-line">
      {more ? text.trim() : short}
      {long && <>{" "}<button onClick={() => setMore(!more)} className="font-bold text-white/60 hover:text-white">{more ? "less" : "more"}</button></>}
    </p>
  );
}

// An explanation pops out beside its line, on the side the line leaves free, with a tail pointing at it.
function NotePop({ note, close }: { note: Note; close: () => void }) {
  const [more, setMore] = useState(false);
  const short = brief(note.text);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), close());
    addEventListener("keydown", esc, true);
    return () => removeEventListener("keydown", esc, true);
  }, []);
  return (
    <div role="dialog" aria-label="What it means" className="lyric-pop">
      <p className="lyric-pop-head">
        {note.artist ? <><BadgeCheck size={14} aria-hidden /> From the artist</> : "What it means"}
        <button onClick={close} aria-label="Close" className="press -my-1 ml-auto grid size-6 place-items-center rounded-full text-white/60 hover:bg-white/15 hover:text-white"><X size={14} /></button>
      </p>
      <Gist text={note.text} short={short} more={more} setMore={setMore} />
      <p className="lyric-pop-foot">
        {note.votes > 0 && <span>♥ {note.votes.toLocaleString()}</span>}
        <button onClick={() => openLink(note.url)} className="ml-auto flex items-center gap-0.5 hover:text-white">Genius <ArrowUpRight size={14} aria-hidden /></button>
      </p>
    </div>
  );
}

// What the song is about, from Genius, above its lyrics: a Genius bubble, a sentence or two in big type, the rest a click away.
function SongAbout({ text, url }: { text: string; url: string }) {
  const [more, setMore] = useState(false);
  const short = brief(text, 220);
  return (
    <section className="song-about">
      <p className="song-about-head">
        <span aria-hidden className="lyric-spark"><Quote /></span>
        About this song
        <button onClick={() => openLink(url)} className="ml-auto flex items-center gap-0.5 normal-case tracking-normal hover:text-white">Genius <ArrowUpRight size={14} aria-hidden /></button>
      </p>
      <Gist text={text} short={short} more={more} setMore={setMore} />
    </section>
  );
}

// A line as words. A word wraps its syllables, filled one by one, and lifts as it's sung; a word that
// moves letter by letter (held, or Chinese and Japanese) wraps each letter instead, filled in turn.
function LineWords({ words, groups }: Words) {
  return groups.map((g, gi) => {
    const syl = words.slice(g.first, g.first + g.count).map((w, j) => (j === g.count - 1 ? w.text.trimEnd() : w.text));
    let n = 0;
    const size = syl.reduce((a, t) => a + [...t].length, 0);
    return (
      <Fragment key={gi}>
        <span className="lw" data-g={g.motion === "none" ? gi : undefined}>
          {g.motion === "none"
            ? syl.map((t, j) => <span key={j} data-s={g.first + j} className="sung">{t}</span>)
            : syl.flatMap((t, j) =>
                [...t].map((c, k, cs) => (
                  <span key={`${j}.${k}`} className="lc" data-g={gi} data-i={n++} data-w={size}>
                    <span className="sung" data-c data-s={g.first + j} data-k={k} data-n={cs.length} data-glyph={c}>{c}</span>
                  </span>
                )),
              )}
        </span>
        {g.space}
      </Fragment>
    );
  });
}

// A held word's letter (am-lyrics' character motion): one after another, each swells, lifts and fans out
// from the word's middle, glowing, then settles a little raised. The longer the hold, the more (full at
// 2 s). Chinese and Japanese characters instead rise in on a bouncier spring, without the glow.
function letter(el: HTMLElement, g: Group, now: number) {
  const i = +el.dataset.i!, n = +el.dataset.w!;
  const d = Math.max(0.001, g.end - g.start);
  const rise = g.motion === "rise";
  const stagger = (d / n) * (rise ? 0.4 : 0.35);
  const delay = rise ? Math.min(stagger, 0.05, 0.2 / n) : Math.min(stagger, 0.35);
  const hold = (2 * d) / n, response = Math.min(3, d);
  const strength = rise ? 0 : clamp01(d - 1);
  const glow = rise ? 0 : 0.45 * clamp01((d - 1) / 0.5);
  const span = Math.max(hold + response * 2, rise ? 3 : 0);
  const t = now - g.start - (i + 1) * delay;
  const glyph = el.firstElementChild as HTMLElement;
  if (t <= 0 || t >= span) {
    el.style.transform = t <= 0 ? "" : "translateY(-3px)";
    return glyph.style.removeProperty("--glow");
  }
  const up = rise ? 1 - sampleSpring(1, 0, t, Math.sqrt(14), 3.5).position : springProgress(t, response);
  const swell = springProgress(t, response) * (1 - springProgress(t - hold, response));
  el.style.transform = `translate(${(i - (n - 1) / 2) * 0.05 * strength * swell}em, ${-3 * up - 2.5 * strength * swell}px) scale(${1 + 0.1 * strength * swell})`;
  if (glow) {
    const x = t / span; // the glow's curve: up fast, peak at 30 %, gone by the end
    const k = x < 0.15 ? (x / 0.15) * 0.8 : x < 0.3 ? 0.8 + ((x - 0.15) / 0.15) * 0.2 : x < 0.6 ? 1 - ((x - 0.3) / 0.3) * 0.7 : 0.3 * (1 - (x - 0.6) / 0.4);
    glyph.style.setProperty("--glow", String(glow * k));
  }
}

// An instrumental break (am-lyrics' gap): three dots grow in, breathe, fill one by one across the break,
// then pop and vanish just before the singing comes back.
function breathe(el: HTMLElement, start: number, end: number, now: number, still: boolean) {
  const t = now - start, out = end - start - 0.6; // the pop takes the last 0.6 s
  let scale: number, opacity: number;
  if (t >= out) {
    const x = clamp01((t - out) / 0.6), pop = x <= 0.35, y = pop ? x / 0.35 : (x - 0.35) / 0.65, ease = y * y * (3 - 2 * y);
    scale = pop ? 0.85 + 0.35 * ease : 1.2 * (1 - ease);
    opacity = pop ? 1 : 1 - ease;
  } else {
    // Breathing between 1.12 and 0.85 every 4 s, timed to be at its smallest as the pop starts.
    const phase = (((t + 4 - (out % 8)) % 8) + 8) % 8;
    const mix = (1 - Math.cos((Math.PI * phase) / 4)) / 2;
    const grow = Math.min(1, t / 0.4);
    scale = still ? 1 : (1.12 - 0.27 * mix) * (grow === 1 ? 1 : 1 - 2 ** (-10 * grow));
    opacity = clamp01(t / 0.16);
  }
  el.style.setProperty("--gs", String(scale));
  el.style.setProperty("--go", String(opacity));
  [...el.children].forEach((dot, k) => (dot as HTMLElement).style.setProperty("--d", String(0.25 + 0.75 * clamp01((t - (k * out) / 3) / (out / 3)))));
}

// am-lyrics' scroll: the view jumps to the line (el; none while you scroll by hand), then every line near
// it springs from where it was on screen to where it now is, each a beat (50 ms) after the one before.
// Where it was counts its spring so far and any change of layout since the last render: as in am-lyrics,
// heights change at once and the springs carry the move. Only translate is animated, which the GPU runs
// on its own. glide false: just jump. together: every line at once, no beat between them (Spotify's scroll).
type Spring = { anim: Animation; pos: number; vel: number; delay: number };
type Motion = { springs: Map<Element, Spring>; tops: WeakMap<Element, number>; width: number };
let unit: { offset: number; p: number; v: number }[] | undefined;
const springFrames = (pos: number, vel: number) =>
  (unit ??= Array.from({ length: 97 }, (_, f) => ({ offset: f / 96, p: f === 96 ? 0 : sampleSpring(1, 0, (1.2 * f) / 96, 10).position, v: f === 96 ? 0 : sampleSpring(0, 1, (1.2 * f) / 96, 10).position }))).map(({ offset, p, v }) => ({ offset, translate: `0 ${pos * p + vel * v}px` }));
function cascade(root: HTMLElement, el: HTMLElement | null, ref: number, m: Motion, glide: boolean, together = false) {
  const { springs } = m;
  const items = [...root.querySelectorAll<HTMLElement>("[data-line]")];
  const known = glide && root.clientWidth === m.width; // no resize since, so the old places still hold
  const moved = items.map((item) => (known ? (m.tops.get(item) ?? item.offsetTop) - item.offsetTop : 0));
  const from = root.scrollTop;
  if (el) root.scrollTop = el.offsetTop - root.clientHeight * 0.3;
  const delta = root.scrollTop - from;
  m.width = root.clientWidth;
  items.forEach((item) => m.tops.set(item, item.offsetTop));
  if (!glide || (Math.abs(delta) < 1 && moved.every((d) => Math.abs(d) < 0.5))) {
    if (!glide) springs.forEach((s) => s.anim.cancel()), springs.clear();
    return;
  }
  const retarget = springs.size > 0;
  const poses = items.map((item) => {
    const s = springs.get(item);
    const ran = s ? Number(s.anim.currentTime ?? 0) / 1000 : 0;
    return s && { ...sampleSpring(s.pos, s.vel, Math.max(0, ran - s.delay), 10), delay: Math.max(0, s.delay - ran) };
  });
  springs.forEach((s) => s.anim.cancel());
  springs.clear();
  const lo = Math.min(from, root.scrollTop) - 200, hi = Math.max(from, root.scrollTop) + root.clientHeight + 200;
  items.forEach((item, i) => {
    const pose = poses[i] || { position: 0, velocity: 0, delay: 0 };
    const pos = pose.position + delta + moved[i];
    const top = item.offsetTop;
    if (Math.abs(i - ref) > 20 || (!poses[i] && (top + item.offsetHeight < lo || top > hi)) || (Math.abs(pos) < 0.1 && Math.abs(pose.velocity) < 0.1)) return;
    const wait = retarget ? pose.delay : together ? 0 : Math.max(0, Math.min(4, delta >= 0 ? i - ref : ref - i)) * 0.05;
    const anim = item.animate(springFrames(pos, pose.velocity), { duration: 1200, delay: wait * 1000, fill: "both", easing: "linear" });
    const s = { anim, pos, vel: pose.velocity, delay: wait };
    springs.set(item, s);
    anim.onfinish = () => springs.get(item) === s && (anim.cancel(), springs.delete(item));
  });
}

// One style for every modal: a card over a dimmed window. A click outside or Esc closes it, and it keeps
// the keyboard to itself, so app shortcuts (⌘S is Shuffle) don't fire while you type in it.
export function Modal({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: ReactNode }) {
  // Esc closes it even when focus sits outside it (the page behind keeps focus after a click opens it), and marks
  // the press as used, so the app's Esc (close the lyrics) skips it even when it runs after this one has closed.
  useEffect(() => { const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && (e.preventDefault(), onClose()); addEventListener("keydown", esc); return () => removeEventListener("keydown", esc); }, [onClose]);
  return createPortal(
    <div onPointerDown={(e) => e.target === e.currentTarget && onClose()} className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-6 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        data-panel
        onKeyDown={(e) => (e.stopPropagation(), e.key === "Escape" && onClose())}
        className={`flex max-h-full animate-enter flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10 ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

// The owner's Sign-in Log, loaded only when opened.
const SignIns = lazy(() => import("./signins")), Reports = lazy(() => import("./signins").then((m) => ({ default: m.Reports })));
export function Dialogs() {
  const dialog = useStore((s) => s.dialog), guest = useAccount((s) => canSignIn && !inApp && !s.user);
  // Importing needs an account, so on the website without one these ask you to sign up instead.
  return dialog?.kind === "join" || (guest && /^(songs|link|new|spotify|export|people)$/.test(dialog?.kind ?? "")) ? <Join track={dialog?.kind === "join" ? dialog.track : undefined} /> : dialog?.kind === "edit" ? <LyricsEditor d={dialog} /> : dialog?.kind === "card" ? <LyricCard d={dialog} /> : dialog?.kind === "songs" ? <SongImport key={dialog.paths[0]} d={dialog} /> : dialog?.kind === "info" ? <SongInfo t={dialog.track} /> : dialog?.kind === "notice" ? <Notice d={dialog} /> : dialog?.kind === "signins" ? <Suspense><SignIns /></Suspense> : dialog?.kind === "reports" ? <Suspense><Reports /></Suspense> : dialog?.kind === "warn" ? <Warning d={dialog} /> : dialog?.kind === "link" ? <LinkImport youtube={dialog.youtube} /> : dialog?.kind === "new" ? <NewPlaylist d={dialog} /> : dialog?.kind === "spotify" ? <SpotifyImport /> : dialog?.kind === "youtube" ? <YtConnect /> : dialog?.kind === "export" ? <SpotifyExport id={dialog.id} /> : dialog?.kind === "saved" ? <SavedIn key={dialog.track.id} d={dialog} /> : dialog?.kind === "update" ? <UpdateNotes /> : dialog?.kind === "passed" ? <Passed /> : dialog?.kind === "delete" ? <DeleteAccount /> : dialog?.kind === "jam" ? <JamDialog initialCode={dialog.code} /> : dialog?.kind === "people" ? <FindPeopleDialog /> : null;
}
export const closeDialog = () => useStore.setState({ dialog: undefined });

// A shortcut follows the word, the pair centred by the key's even padding.
const hint = "flex items-center font-sans";
// A notice from resolver.json: news everyone should read once, in a box rather than a toast that slips by.
function Notice({ d }: { d: Extract<Dialog, { kind: "notice" }> }) {
  return (
    <Modal label={d.title} onClose={closeDialog} className="w-full max-w-[420px] p-6">
      <span className="grid size-11 place-items-center rounded-full bg-accent/15 text-accent"><Megaphone size={20} /></span>
      <p className="mt-4 text-[19px] leading-snug font-bold tracking-[-0.015em]">{d.title}</p>
      <p className="mt-1.5 text-[14px] leading-relaxed text-pretty whitespace-pre-line text-muted">{d.text}</p>
      <button autoFocus onClick={closeDialog} className="press mt-6 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[14px] font-semibold text-on-colour transition-[filter] hover:brightness-110">Got it<kbd aria-hidden className={`${hint} opacity-70`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd></button>
    </Modal>
  );
}
function Warning({ d }: { d: Extract<Dialog, { kind: "warn" }> }) {
  return (
    // The question and its keys on the left, the cover of what's going on its own on the right. The question and
    // the keys set its width (240 to 460), and the explanation wraps to it, filling each line, rather than widening it.
    <Modal label={d.title} onClose={closeDialog} className="max-w-[460px] !flex-row items-center gap-5 p-5">
      <div className="flex min-w-[240px] flex-1 flex-col self-stretch">
        <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em]">{d.title}</p>
        {d.text && <p className="mt-1 w-0 min-w-full text-[13px] leading-normal text-muted">{d.text}</p>}
        <div className="mt-auto flex gap-2 pt-5">
          <button onClick={closeDialog} className="press flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold bg-ink/[0.07] transition-colors hover:bg-ink/[0.12]">Cancel<kbd className={`${hint} text-[11px] font-semibold text-muted`}>esc</kbd></button>
          {d.or && <button autoFocus onClick={() => (closeDialog(), d.or!.then())} className="press flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold bg-ink/[0.07] transition-colors hover:bg-ink/[0.12]">{d.or.label}<kbd aria-hidden className={`${hint} text-muted`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd></button>}
          <button autoFocus={!d.or} onClick={() => (meantIt(), closeDialog(), d.then())} className="press flex h-9 items-center gap-2 rounded-lg bg-tomato px-4 text-[13px] font-semibold text-white outline-offset-2 transition-[filter] hover:brightness-110">{d.yes}{!d.or && <kbd aria-hidden className={`${hint} opacity-70`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd>}</button>
        </div>
      </div>
      {!!d.art?.length && <div aria-hidden className="size-28 shrink-0 overflow-hidden rounded-lg bg-ink/[0.06] shadow-lg ring-1 shadow-black/30 ring-ink/10">{d.art[0]}</div>}
    </Modal>
  );
}

// The website without an account, as Spotify's: whatever needs one (playing, liking, playlists, imports) asks here.
const join = (out: true | "up") => (closeDialog(), useAccount.setState({ out }));
// The covers on the sign-in wall (the shipped ones before it's ever loaded), for a cover when there's no song's own.
const wallCovers = (): string[] => { try { const c = JSON.parse(localStorage.wall ?? "null")?.covers; if (c?.length) return c; } catch {} return Array.from({ length: 19 }, (_, i) => `${import.meta.env.BASE_URL}wall/${i + 1}.jpg`); };
function Join({ track }: { track?: Track }) {
  // Settings → Account's card made tall: who and why up top, the song itself waiting in the middle (its cover locked,
  // a player stopped at the start, its colours tinting the card), and what to do at the bottom.
  const hero = useMemo(() => art(track?.thumb, 400) || wallCovers()[3], [track]);
  return (
    <Modal label="Sign up to start listening" onClose={closeDialog} className="w-full max-w-[380px] !bg-transparent !ring-0">
      <div className={`${card} !mb-0 flex h-[540px] max-h-full flex-col`}>
        <img src={hero} alt="" aria-hidden className="absolute inset-0 size-full scale-125 object-cover opacity-30 blur-3xl" />
        <div className="relative p-7 pb-0">
          <span className="flex items-center gap-1.5 text-[17px] font-extrabold tracking-[-0.02em] [font-stretch:87.5%]"><Mark size={20} className="fill-brand" />Mixtape</span>
          <h2 className="mt-7 font-sans text-[40px] leading-[0.9] font-black tracking-[-0.04em] text-balance">{track ? `Sign up to play ${track.title}.` : "All your music, free."}</h2>
          <p className="mt-3 text-[13px] text-white/60">Free, with no ads. Bring your library from anywhere.</p>
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center">
          <div className="relative size-[170px] overflow-hidden rounded-[14px] shadow-[0_24px_48px_-16px_rgb(0_0_0/0.9)] outline-1 -outline-offset-1 outline-white/10">
            <img src={hero} alt="" className="size-full object-cover" />
            <span className="absolute inset-0 grid place-items-center bg-black/30"><Lock size={28} strokeWidth={2.25} /></span>
          </div>
          {track?.duration && <div className="mt-4 flex w-[170px] items-center gap-2 text-[11px] text-white/40 tabular-nums">0:00<i className="h-1 flex-1 rounded-full bg-white/15" />{track.duration}</div>}
        </div>
        <div className="relative p-7 pt-0 text-center">
          <button autoFocus onClick={() => join("up")} className="press h-11 w-full rounded-full bg-white text-[14px] font-bold text-black">Sign Up Free</button>
          <p className="mt-4 text-[13px] text-white/60">Have an account? <button onClick={() => join(true)} className="press font-semibold text-white hover:underline">Log In</button></p>
        </div>
      </div>
    </Modal>
  );
}

// Connecting YouTube Music and choosing what comes over, one sheet that changes in place. Connect is plain graphite
// paper in sections: the YouTube Music tile, a QR for your phone, the code for Google's page with a copy button,
// and Continue in Browser, which copies the code and opens the page in your own browser (passkeys work there).
// A code that runs out is swapped for a new one by itself. Once Google says yes it turns into Choose, quiet like
// Spotify Import: Liked Songs and each playlist, ticked, and a button that names what you picked. Nothing imports
// until you click it.
function YtConnect() {
  const auth = useYtMusic((s) => s.auth);
  return <Modal label="Import from YouTube Music" onClose={closeDialog} className="flex max-h-[86vh] w-[460px] flex-col">{auth ? <YtChoose key="choose" /> : <YtCode key="code" />}</Modal>;
}
// Google's page as a QR: square dots with soft corners, square-ish eyes, and the Mixtape mark in the middle (level H
// still reads with the middle cleared).
const qrOf = (url: string) => {
  const q = qrcode(0, "H");
  q.addData(url), q.make();
  const n = q.getModuleCount(), c = (n - 1) / 2, eye = (x: number, y: number) => ((x < 7 || x >= n - 7) && y < 7) || (x < 7 && y >= n - 7), dots: ReactNode[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x) && !eye(x, y) && !(Math.abs(x - c) <= 4 && Math.abs(y - c) <= 4)) dots.push(<rect key={`${x}.${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} rx={0.2} />);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} fill="#121212" role="img" aria-label="QR code for Google’s sign-in page" className="size-full">
      {dots}
      {[[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => <Fragment key={`${x}-${y}`}><rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.1} fill="none" stroke="#121212" /><rect x={x + 2} y={y + 2} width={3} height={3} rx={0.5} /></Fragment>)}
      <svg x={c - 3} y={c - 3} width={7} height={7} viewBox="0 0 100 100"><rect width={100} height={100} rx={23} />{bars(60).map((b, i) => <rect key={i} x={20 + b.x} y={(100 - b.h) / 2} width={b.w} height={b.h} rx={b.w / 2} fill="#fbf9f5" />)}</svg>
    </svg>
  );
};
function YtCode() {
  const [got, setGot] = useState<{ code: string; url: string }>(), [opened, setOpened] = useState<"" | "here" | "phone">(""), [copied, setCopied] = useState(false), [no, setNo] = useState(""), [round, setRound] = useState(0);
  useEffect(() => {
    let quit = false;
    setGot(undefined), setOpened(""), setNo("");
    // Ran out: a new code fades in. Said no, or Google didn't answer: say so, with Try Again.
    ytSignIn((code, url) => !quit && setGot({ code, url }), () => quit).then((ok) => !quit && (ok === "denied" ? setNo("You didn’t allow Mixtape on Google.") : !ok && setRound((r) => r + 1)), (e) => !quit && setNo(say(e)));
    return () => void (quit = true);
  }, [round]);
  // The QR goes through the website (worker/index.ts), which tells the sheet a phone opened it, then on to Google.
  // Google's ?user_code= only shows the code to confirm and then asks for it again, so you type it either way.
  const qr = useMemo(() => got && qrOf(canSignIn ? `https://mixtaped.tech/connect/${got.code.toLowerCase()}` : got.url), [got?.code]);
  useEffect(() => { if (got && canSignIn) return onBroadcast(`qr:${got.code}`, () => setOpened("phone")); }, [got?.code]);
  const copy = () => got && navigator.clipboard.writeText(got.code).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)), report);
  const open = () => got && void (inApp ? import("@tauri-apps/plugin-opener").then((o) => o.openUrl(got.url)) : window.open(got.url, "_blank"));
  const text = `${btn} text-muted transition-colors hover:text-ink`, line = "border-t border-ink/[0.08]";
  return (
    <>
      <div className="flex items-center gap-3 p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-ink/[0.08] ring-inset"><YTMusicLogo className="size-[26px]" /></span>
        <div><b className="block text-[24px] leading-none font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Connect YouTube Music</b><p className="mt-[5px] text-[13px] text-muted">Bring your playlists and liked songs into Mixtape.</p></div>
      </div>
      {no ? <p className={`${line} px-5 py-6 text-[14px] text-muted`}>{no}</p> : <>
        <div className={`${line} grid justify-items-center gap-4 bg-ink/[0.02] px-5 pt-6 pb-5`}>
          <div className="grid size-[200px] place-items-center rounded-xl bg-[#fbf9f5] p-3 ring-1 ring-ink/[0.08]">{qr ?? <Loader size={22} className="text-[#6e6e73]" />}</div>
          <p className="text-[13px] text-muted"><b className="font-semibold text-ink">Scan with your phone</b> · pick your account, then Allow</p>
        </div>
        <div className={`${line} grid justify-items-center gap-4 px-5 py-6 text-center`}>
          <p className="text-[13px] text-muted">Or enter the code at<button disabled={!got} onClick={open} className="mx-auto block text-[15px] font-semibold text-ink underline-offset-2 hover:underline">{got ? got.url.replace(/^https?:\/\/(www\.)?/, "") : "google.com/device"}</button></p>
          {/* The box hugs the code and stays centred; the copy button sits beside it, outside. Either one copies. */}
          <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
            <button disabled={!got} onClick={copy} title="Copy" className="press col-start-2 flex h-[52px] min-w-[120px] items-center justify-center rounded-xl bg-ink/[0.07] pr-[18px] pl-5 transition-colors hover:bg-ink/[0.12]">
              {got ? <span key={got.code} className="animate-enter text-[28px] leading-none font-bold tracking-[0.07em] tabular-nums">{got.code.split("-").map((p, i) => <Fragment key={i}>{i ? <i className="text-muted not-italic">–</i> : null}{p}</Fragment>)}</span> : <Loader size={18} className="text-muted" />}
            </button>
            <button disabled={!got} onClick={copy} aria-label="Copy code" title="Copy" className="press grid size-10 place-items-center justify-self-start rounded-full text-muted transition-colors hover:bg-ink/[0.07] hover:text-ink">{copied ? <Check size={16} strokeWidth={2.4} className="text-ink" /> : <Copy size={16} />}</button>
          </div>
        </div>
      </>}
      <div className={`${line} flex items-center justify-end gap-2 px-5 py-4`}>
        {no ? <>
          <button onClick={closeDialog} className={text}>Cancel</button>
          <button autoFocus onClick={() => setRound((r) => r + 1)} className={solid}>Try Again</button>
        </> : opened ? <>
          <span className="mr-auto flex items-center gap-2 whitespace-nowrap text-[13px] text-muted"><Loader size={14} />{opened === "phone" ? "Opened on your phone" : "Waiting for sign-in…"}</span>
          <button onClick={closeDialog} className={text}>Cancel</button>
        </> : <>
          <button onClick={closeDialog} className={text}>Cancel</button>
          <button autoFocus disabled={!got} onClick={() => (copy(), open(), setOpened("here"))} className={solid}>Continue in Browser<ArrowUpRight size={14} /></button>
        </>}
      </div>
    </>
  );
}
function YtChoose() {
  const [lists, setLists] = useState<MyList[]>(), [error, setError] = useState(""), [round, setRound] = useState(0);
  const [off, setOff] = useState(() => new Set<string>()); // unticked: playlist ids, or liked
  useEffect(() => void (setError(""), myPlaylists().then(setLists, (e) => setError(say(e)))), [round]);
  const mine = new Set(useLibrary((l) => l.playlists).map((p) => p.name)); // a playlist of the same name: only its missing songs come
  const tick = (id: string) => setOff((o) => (o.has(id) ? new Set([...o].filter((x) => x !== id)) : new Set([...o, id])));
  const all = !!lists && lists.every((l) => !off.has(l.id)), liked = !off.has("liked"), picked = lists?.filter((l) => !off.has(l.id)) ?? [];
  const what = [liked && "Liked Songs", picked.length > 0 && plural(picked.length, "Playlist")].filter(Boolean).join(" and ");
  const row = (id: string, cover: ReactNode, title: string, detail: string) => (
    <li key={id}>
      <label className="flex h-14 items-center gap-3 rounded-xl px-2 hover:bg-ink/[0.05]">
        {cover}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{title}</div>
          <div className="truncate text-sm text-muted">{detail}</div>
        </div>
        <input type="checkbox" checked={!off.has(id)} onChange={() => tick(id)} className="size-4 shrink-0 accent-accent" />
      </label>
    </li>
  );
  return (
    <div className="flex min-h-0 animate-enter flex-col">
      <header className="px-6 pt-5">
        <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Import from YouTube Music</h2>
        <p className="text-sm text-muted">Connected. Untick anything you’d rather leave behind.</p>
      </header>
      {error ? <p className="px-6 pt-3 text-sm text-muted">{error}</p> : !lists ? <Loader size={20} className="mx-auto my-8 text-muted" /> : (
        <ul className="mt-3 min-h-0 flex-1 overflow-y-auto px-4">
          {row("liked", <div className={`grid size-10 shrink-0 place-items-center rounded-md text-white ${LIKED}`}><Heart size={16} className="fill-white" /></div>, "Liked Songs", "Your thumbs-up songs")}
          {lists.length > 0 && (
            <li className="flex items-baseline px-2 pt-4 pb-1">
              <span className="text-sm font-semibold text-muted">Playlists · {lists.length}</span>
              <button onClick={() => setOff((o) => new Set(all ? [...o, ...lists.map((l) => l.id)] : [...o].filter((id) => !lists.some((l) => l.id === id))))} className="ml-auto text-sm font-semibold text-accent">{all ? "Select None" : "Select All"}</button>
            </li>
          )}
          {lists.map((l) => row(l.id, l.thumb ? <img src={l.thumb} alt="" loading="lazy" className="size-10 shrink-0 rounded-md object-cover" /> : <span className="size-10 shrink-0 rounded-md ring-1 ring-ink/15 ring-inset" />, l.title, [l.count !== undefined && plural(l.count, "song"), mine.has(l.title) && "Already here"].filter(Boolean).join(" · ") || "Playlist"))}
        </ul>
      )}
      <footer className="flex items-center gap-3 px-6 py-4">
        <span className="mr-auto min-w-0 text-[13px] leading-snug text-muted">Nothing changes on YouTube Music.</span>
        {error ? <>
          <button onClick={() => useYtMusic.setState({ auth: undefined })} className={`${btn} text-muted hover:text-ink`}>Connect Again</button>
          <button autoFocus onClick={() => setRound((r) => r + 1)} className={solid}>Try Again</button>
        </> : <button autoFocus disabled={!lists || !what} onClick={() => (closeDialog(), void importYouTubeMusic({ liked, lists: picked }))} className={`${solid} shrink-0 whitespace-nowrap`}>{what ? `Import ${what}` : "Import"}</button>}
      </footer>
    </div>
  );
}

// Deleting your account, like GitHub and Apple ask for it, one screen at a time: what goes (and a copy first if
// you want one), then proof it's you (your password, or a code sent to your email), then DELETE typed out.
function DeleteAccount() {
  const email = useAccount((s) => s.user?.email) ?? "";
  const { data: user } = useAsync(() => me(), []);
  const hasPassword = !!user?.app_metadata.providers?.includes("email");
  const [step, setStep] = useState(0), [byCode, setByCode] = useState(false), [sent, setSent] = useState(false);
  const [secret, setSecret] = useState(""), [typed, setTyped] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const code = byCode || (user && !hasPassword);
  const run = (work: () => Promise<unknown>) => (setBusy(true), setError(""), work().catch((e) => setError(say(e))).finally(() => setBusy(false)));
  const send = () => run(() => sendCode(email).then(() => (setByCode(true), setSent(true), setSecret(""))));
  const move = (to: number) => (setError(""), setStep(to));
  const ready = !busy && [true, code ? sent && secret.length >= 6 : secret.length > 0, typed.trim().toUpperCase() === "DELETE"][step];
  // Proof is checked as you leave its screen, so a wrong password shows there, not after you've typed DELETE.
  const next = () => step === 0 ? move(1) : step === 1 ? run(() => (code ? enterCode(email, secret) : signInWithPassword(email, secret)).then(() => move(2))) : run(() => deleteAccount().then(closeDialog));
  const Icon = step === 0 ? UserX : step === 1 ? (code ? Mail : KeyRound) : Trash2;
  return (
    <Modal label="Delete Account" onClose={() => !busy && closeDialog()} className="w-[440px]">
      <form onSubmit={(e) => (e.preventDefault(), ready && next())} className="p-6">
        <div className="flex items-start justify-between">
          <span className="grid size-10 place-items-center rounded-full bg-tomato/15 text-tomato-ink"><Icon size={19} /></span>
          <span className="text-xs font-semibold text-muted tabular-nums">{step + 1} of 3</span>
        </div>
        <div key={step} className="animate-[fade_200ms_var(--ease-out)_both]">
          {step === 0 ? (<>
            <p className="mt-4 text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Delete your Mixtape account?</p>
            <p className="mt-1.5 text-sm text-muted"><b className="font-semibold text-ink">This can’t be undone.</b> Everything synced with <b className="font-semibold text-ink">{email}</b> is deleted for good: your profile, your @ and your public playlists. Your library stays on this computer.</p>
            <div className="mt-5 flex items-center gap-3 rounded-[10px] bg-ink/[0.04] px-3.5 py-2.5 shadow-[0_0_0_0.5px_rgb(128_128_128/0.3)]">
              <Download size={16} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 text-[13px]">Want a copy first?</span>
              <button type="button" onClick={() => void exportAll()} className={inline}>Download Your Data</button>
            </div>
          </>) : step === 1 ? (<>
            <p className="mt-4 text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Confirm it’s you</p>
            <p className="mt-1.5 text-sm text-muted">{code ? (sent ? <>Enter the code we sent to <b className="font-semibold text-ink">{email}</b>.</> : <>We’ll email a code to <b className="font-semibold text-ink">{email}</b>.</>) : <>Enter the password for <b className="font-semibold text-ink">{email}</b>.</>}</p>
            <div className="mt-5 flex gap-2">
              {code ? (<>
                <input autoFocus={sent} inputMode="numeric" disabled={!sent} value={secret} onChange={(e) => setSecret(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder={sent ? "6-digit code" : "Send a code first"} aria-label="Code from your email" name="one-time-code" autoComplete="one-time-code" className={`${field} h-9! min-w-0 flex-1 tracking-[0.2em] disabled:opacity-50`} />
                <button type="button" onClick={send} disabled={busy} className={`${inline} h-9!`}>{sent ? "Send Again" : "Email Me a Code"}</button>
              </>) : (
                <input autoFocus type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Password" aria-label="Your password" name="current-password" autoComplete="current-password" className={`${field} h-9! min-w-0 flex-1`} />
              )}
            </div>
            {!code && <button type="button" onClick={send} disabled={busy} className="mt-2 text-xs font-semibold text-muted hover:text-ink hover:underline">Email me a code instead</button>}
          </>) : (<>
            <p className="mt-4 text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">One last check</p>
            <p className="mt-1.5 text-sm text-muted">Type <b className="font-mono font-semibold text-ink">DELETE</b> to delete <b className="font-semibold text-ink">{email}</b> for good.</p>
            <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type DELETE to confirm" name="confirm-delete" autoComplete="off" spellCheck={false} className={`${field} mt-5 h-9! w-full font-mono uppercase`} />
          </>)}
        </div>
        {error && <p className="mt-3 text-xs text-tomato-ink">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => (step ? move(step - 1) : closeDialog())} disabled={busy} className={quiet}>{step ? "Back" : "Cancel"}</button>
          {step < 2 ? <button disabled={!ready} className={`${btn} bg-ink text-paper`}>{busy ? "Checking…" : "Continue"}</button> : <button disabled={!ready} className={`${btn} bg-[#ff375f] text-white`}>{busy ? "Deleting…" : "Delete Account"}</button>}
        </div>
      </form>
    </Modal>
  );
}

// The songs the queue skipped because they aren't available (store.ts pass). Double-click tries one again.
function Passed() {
  const passed = useStore((s) => s.passed) ?? [];
  return (
    <Modal label="Skipped Songs" onClose={closeDialog} className="flex max-h-[86vh] w-[min(560px,94vw)] flex-col p-5">
      <p className="text-lg font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Skipped {passed.length === 1 ? "1 song" : `${passed.length} songs`}</p>
      <p className="mt-0.5 mb-3 text-sm text-muted">{passed.length === 1 ? "It" : "They"} couldn’t be found or played, so the queue moved on. Double-click one to try again.</p>
      <div data-scroller className="-mx-3 min-h-0 overflow-y-auto">
        <TrackList tracks={passed} header={false} />
      </div>
      <div className="mt-4 flex justify-end">
        <button autoFocus onClick={closeDialog} className={quiet}>Done</button>
      </div>
    </Modal>
  );
}

// What's in a new version (its release notes, from the tag's message in release.yml), as the Design Language's
// sheet: a lilac band with the logo whole on its right, then the changes. Later keeps the note at the top of
// the window till the next launch.
const bullet = /^[-*•]\s+/, section = /^\[\s*(.+?)\s*\]$/;
function UpdateNotes() {
  const update = useStore((s) => s.update);
  if (!update?.run && !update?.done) return null;
  const run = update.run, lines = (update.notes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  // Grouped under the tag's [ SECTION ] lines, as in Steam's patch notes. Other lines (the "Mixtape vX Update" title) repeat the heading.
  const groups: { title?: string; items: string[] }[] = [];
  if (!lines.some((l) => bullet.test(l))) groups.push({ items: lines });
  else for (const l of lines) section.test(l) ? groups.push({ title: l.replace(section, "$1"), items: [] }) : bullet.test(l) && (groups.at(-1) ?? groups[groups.push({ items: [] }) - 1]).items.push(l.replace(bullet, ""));
  const done = () => useStore.setState({ dialog: undefined, update: undefined }), ns = useSettings((s) => s.look) === "nonchalant", v = update.version.split(".").slice(0, 2).join(".");
  const title = "block max-w-[9ch] text-[34px] leading-[0.95] font-display font-extrabold tracking-[-0.03em] [font-stretch:87.5%]";
  return (
    <Modal label={`Mixtape ${update.version}`} onClose={closeDialog} className="w-[420px]">
      {/* Nonchalant: the big title on the dialog itself, the version in the accent, no colour band. */}
      {ns ? <b className={`${title} max-w-none! px-5 pt-6`}>What’s new in <em className="ns-em">{v}</em></b> : <Band colour="lilac" className="h-[132px] px-5 py-[18px]">
        <b className={title}>What’s new in {v}</b>
      </Band>}
      <div className="grid min-h-0 gap-5 px-5 pt-[18px] pb-5 text-[14px]">
        <div className="grid min-h-0 gap-4 overflow-y-auto">
          {groups.filter((g) => g.items.length).map((g, i) => (
            <section key={i} className="grid gap-1.5">
              {g.title && <h3 className="text-[11px] font-semibold tracking-[0.08em] text-ink uppercase">{g.title}</h3>}
              <ul className="grid list-disc gap-1.5 pl-[18px] text-muted">{g.items.map((c, j) => <li key={j}>{c}</li>)}</ul>
            </section>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          {run ? <>
          <button onClick={done} className={`${btn} text-muted hover:text-ink`}>Later</button>
          <button autoFocus onClick={() => (closeDialog(), run())} className={solid}>Restart to Update</button>
          </> : <button autoFocus onClick={done} className={solid}>Done</button>}
        </div>
      </div>
    </Modal>
  );
}

// The Design Language's inverted waveform: a palette colour with the logo whole on its right, no bar touching an
// edge, and the words at the bottom left. The logo goes when it's too narrow to fit beside them.
export const Band = ({ colour, className = "", children }: { colour: string; className?: string; children: ReactNode }) => (
  <div style={{ background: `var(--color-${colour})` }} className={`@container relative grid shrink-0 content-end overflow-hidden text-on-colour ${className}`}>
    <svg viewBox="0 0 100 100" aria-hidden className="absolute top-1/2 right-0 aspect-square h-[110%] -translate-y-1/2 fill-current @max-[300px]:hidden"><path d={BARS} /></svg>
    <div className="relative">{children}</div>
  </div>
);

// The New Playlist sheet, like Liner's: an empty playlist with a cover, name and description, or one from a link,
// read before it comes in and named as you like. Each side keeps its own draft, so a copied link never ends up
// in a playlist you started from scratch. link: open on the link side ("" for none yet).
export const newSheet = (link?: string) => useStore.setState({ dialog: { kind: "new", link: typeof link === "string" ? link : undefined } });
const SERVICES: [RegExp, string][] = [[/spotify/, "Spotify"], [/apple/, "Apple Music"], [/deezer/, "Deezer"], [/music\.youtube/, "YouTube Music"], [/youtube/, "YouTube"], [/soundcloud/, "SoundCloud"]];
const SWATCHES = ["tomato", "bubblegum", "lilac", "sky", "cobalt", "butter", "lime"];
type Got = { name: string; cover?: string; tracks?: Track[]; rows?: Parameters<typeof importRows>[1]; view?: View; cut?: boolean };
// One side's playlist: its name, description and cover (an image, or a made one in tint). typed: you named it.
function useDraft(tint: string) {
  const [name, setName] = useState(""), [about, setAbout] = useState(""), [image, setImage] = useState<string>(), [colour, setColour] = useState(tint);
  return { name, setName, about, setAbout, image, setImage, colour, setColour, typed: useRef(false) };
}
function NewPlaylist({ d }: { d: Extract<Dialog, { kind: "new" }> }) {
  const count = useLibrary((l) => l.playlists.length);
  const [tab, setTab] = useState<"new" | "link">(d.link === undefined ? "new" : "link");
  const fresh = useDraft(SWATCHES[count % SWATCHES.length]), linked = useDraft(SWATCHES[(count + 3) % SWATCHES.length]);
  const cur = tab === "new" ? fresh : linked;
  const [link, setLink] = useState(d.link ?? ""), [got, setGot] = useState<Got>(), [state, setState] = useState<"" | "reading" | "failed">("");
  const [copied, setCopied] = useState(false); // the link came off the clipboard: the link tab gets a dot
  const file = useRef<HTMLInputElement>(null);
  const fallback = tab === "link" && got?.name ? got.name : `Playlist ${count + 1}`, service = SERVICES.find(([r]) => r.test(link))?.[1];
  const choose = () => pickImage(file.current, (b) => coverFrom(b).then(cur.setImage, report));
  // A copied playlist link waits on the link side (desktop only: the web asks before every read).
  useEffect(() => void (d.link === undefined && canHaveFiles && invoke<string>("clipboard_link").then((t) => isLink(t) && (setLink(t), setCopied(true)), () => {})), []);
  // Read the link a moment after you stop typing; what it holds names the playlist unless you already have.
  useEffect(() => {
    setGot(undefined);
    if (!isLink(link)) return setState("");
    let live = true;
    setState("reading");
    const t = setTimeout(async () => {
      try {
        const r = await readLink(link);
        const v = r && "view" in r ? r.view : undefined;
        // YouTube playlists come with their songs; a Deezer album just opens.
        const c = v?.name === "collection" && !v.id.startsWith("dz:") ? await ytCollection(v.id) : undefined;
        const g: Got | undefined = !r ? undefined : c ? { name: c.title, cover: c.thumb, tracks: c.tracks } : "view" in r ? { name: "", view: r.view } : "song" in r ? { name: "", tracks: [r.song] } : r; // a song's link starts the playlist with it
        if (!live) return;
        setGot(g), setState(g ? "" : "failed");
        if (g?.name && !linked.typed.current) linked.setName(g.name);
        linked.setImage(g?.cover);
      } catch { live && setState("failed"); }
    }, 300);
    return () => (live = false, clearTimeout(t));
  }, [link]);
  const songs = got?.tracks?.length ?? got?.rows?.length ?? 0;
  const ready = tab === "new" || !!got, wanted = useRef(false);
  const go = () => {
    // Enter while the link is still being read creates it as soon as it's in.
    if (tab === "link" && state === "reading") return void (wanted.current = true);
    if (!ready) return;
    closeDialog();
    if (tab === "link" && got?.view) return open(got.view);
    const n = cur.name.trim() || fallback, from = tab === "link" ? got : undefined;
    const run = from && begin(service ?? "Link"), id = from?.rows ? importRows(n, from.rows, cur.image)! : newPlaylist(from?.tracks ?? [], undefined, n, cur.image, undefined, cur.image ? undefined : { colour: cur.colour });
    run?.done(n);
    if (cur.about.trim()) describePlaylist(id, cur.about.trim());
    open({ name: "playlist", id });
  };
  useEffect(() => void (got && wanted.current && ((wanted.current = false), go())), [got]);
  useEffect(() => void (state === "failed" && (wanted.current = false)), [state]);
  const tabBtn = (t: typeof tab, label: string, dot = false) => (
    <button role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`press relative flex h-9 items-center gap-1.5 text-[13px] font-semibold transition-colors ${tab === t ? "text-ink" : "text-muted hover:text-ink"}`}>
      {label}
      {dot && <span aria-label="(a copied link)" className="size-1.5 rounded-full bg-accent" />}
      {tab === t && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-ink" />}
    </button>
  );
  const input = "w-full rounded-lg bg-ink/[0.06] px-3 outline-none placeholder:text-muted focus:ring-2 focus:ring-accent disabled:opacity-50";
  // ⌘↩ makes it from the description too, where ↩ is a new line.
  const fields = (
    <>
      <input autoFocus={tab === "new"} value={cur.name} onChange={(e) => ((cur.typed.current = true), cur.setName(e.target.value))} onKeyDown={(e) => e.key === "Enter" && go()} placeholder={fallback} aria-label="Name" maxLength={100} className={`${input} h-11 text-[17px] font-semibold`} />
      <textarea value={cur.about} onChange={(e) => cur.setAbout(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.metaKey && go()} placeholder="Add a description" aria-label="Description" maxLength={300} className={`${input} mt-2 min-h-0 flex-1 resize-none py-2.5 text-[13px] leading-normal`} />
    </>
  );
  return (
    <Modal label="New Playlist" onClose={closeDialog} className="w-[560px]">
      <div role="tablist" className="flex gap-5 border-b border-ink/10 px-5 pt-2">{tabBtn("new", "New Playlist")}{tabBtn("link", "From a Link", copied && tab !== "link")}</div>
      <div className="flex gap-5 p-5">
        {/* The cover: your image, the link's, or a made one in the colour you pick, with the name on it. */}
        <div className="flex shrink-0 flex-col gap-3">
          <button onClick={choose} aria-label="Choose Cover Image" title="Choose Cover Image" className="press group relative size-44 overflow-hidden rounded-lg bg-ink/[0.06] shadow-lg ring-1 shadow-black/25 ring-ink/10">
            {cur.image ? <img src={cur.image} alt="" className="size-full object-cover" /> : <MixCover m={{ id: "new", name: cur.name.trim() || fallback, colour: cur.colour, about: "", tracks: [] }} tracks={tab === "link" ? (got?.tracks ?? []) : []} />}
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100"><ImagePlus size={28} strokeWidth={1.75} /></span>
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && void coverFrom(e.target.files[0]).then(cur.setImage, report), (e.target.value = ""))} />
          {/* The link's own cover first, then the made cover's colours; a picked image rings none. */}
          <div className="flex h-7 items-center justify-between px-1">
            {tab === "link" && got?.cover && <button onClick={() => linked.setImage(got.cover)} aria-label="Playlist’s Cover" title="Playlist’s Cover" aria-pressed={cur.image === got.cover} className={`press size-4 shrink-0 overflow-hidden rounded-full ring-ink ring-offset-2 ring-offset-paper ${cur.image === got.cover ? "ring-2" : ""}`}><img src={got.cover} alt="" className="size-full object-cover" /></button>}
            {SWATCHES.map((c) => <button key={c} onClick={() => (cur.setColour(c), cur.setImage(undefined))} aria-label={c} aria-pressed={!cur.image && cur.colour === c} style={{ background: `var(--color-${c})` }} className={`press size-4 shrink-0 rounded-full ring-ink ring-offset-2 ring-offset-paper ${!cur.image && cur.colour === c ? "ring-2" : ""}`} />)}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {tab === "new" ? fields : (
            <>
              <input autoFocus value={link} onChange={(e) => setLink(e.target.value.trim())} onKeyDown={(e) => e.key === "Enter" && go()} placeholder="Paste a Spotify, Apple Music, Deezer, YouTube or SoundCloud link" aria-label="Link" autoComplete="off" spellCheck={false} className={`${input} h-10 text-ellipsis text-[13px]`} />
              {/* What the link holds, before anything comes in: then name it as you like. */}
              {got && !got.view ? (
                <div key={link} className="mt-3 flex min-h-0 flex-1 animate-enter flex-col">
                  {fields}
                  <p className="mt-2 truncate text-[12px] text-muted">{plural(songs, "song")} from {service}{got.cut && (useSpotify.getState().refresh ? " · Spotify shows only the first 100 of someone else’s playlist: copy its songs in Spotify and paste them here for all" : " · Sign in to Spotify in Settings for all of your own")}</p>
                </div>
              ) : (
                <div aria-live="polite" className="mt-3 flex-1 text-[13px] leading-normal">
                  {state === "reading" ? <p className="animate-pulse font-semibold text-muted">Reading {service ?? "link"}…</p>
                    : state === "failed" ? <p className="font-semibold text-tomato-ink">Couldn’t read that link. Is it public?</p>
                    : got?.view ? <p className="text-muted">A {service} album. It opens on its own page.</p>
                    : <p className="text-muted text-pretty">A playlist or album. You’ll see what’s in it before it comes in, and can rename it or change its cover.</p>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <button onClick={closeDialog} className="press flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold bg-ink/[0.07] transition-colors hover:bg-ink/[0.12]">Cancel<kbd className={`${hint} text-[11px] font-semibold text-muted`}>esc</kbd></button>
        <button disabled={!ready && state !== "reading"} onClick={go} className="press flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-[13px] font-semibold text-paper transition-[opacity,filter] hover:brightness-125 disabled:opacity-40">{tab === "new" ? "Create" : got?.view ? "Open" : songs ? `Import ${plural(songs, "Song")}` : "Import"}<kbd aria-hidden className={`${hint} opacity-60`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd></button>
      </div>
    </Modal>
  );
}

// A playlist or album from another app, by its link (import.ts importLink). Pasting one anywhere does the same.
// youtube: Settings' YouTube import, which saves the playlist to your Library instead of opening it.
function LinkImport({ youtube }: { youtube?: true }) {
  const [text, setText] = useState("");
  const ok = youtube ? /^https:\/\/((music|www|m)\.)?youtube\.com\/.*[?&]list=/.test(text.trim()) : isLink(text);
  const go = () => ok && (closeDialog(), void (youtube ? importYouTube : importLink)(text));
  const title = youtube ? "Import a YouTube Playlist" : "Import from a Link";
  return (
    <Modal label={title} onClose={closeDialog} className="w-[440px] p-6">
      <p className="text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{title}</p>
      <p className="mt-1.5 text-sm text-muted">{youtube ? "A playlist link from YouTube or YouTube Music. It's added to your Library as a playlist." : "A playlist or album from Spotify, Apple Music, YouTube Music or SoundCloud, or a Deezer or SoundCloud profile for its whole library. Pasting a link anywhere in the app works too."}</p>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder={youtube ? "https://www.youtube.com/playlist?list=…" : "https://open.spotify.com/playlist/…"} aria-label="Link" autoComplete="off" spellCheck={false} className="mt-4 h-10 w-full rounded-lg bg-ink/[0.06] px-3 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />
      <div className="mt-6 flex justify-end gap-2">
        <button onClick={closeDialog} className={quiet}>Cancel</button>
        <button disabled={!ok} onClick={go} className={solid}>Import</button>
      </div>
    </Modal>
  );
}

// Your Spotify library, once you're signed in (spotify.ts): everything is ticked, untick what stays behind.
// inline: shown as a page of the welcome screen instead of a dialog; told whether anything was imported.
export function SpotifyImport({ inline }: { inline?: (job?: ReturnType<typeof importSpotify>) => void }) {
  const close = () => (inline ? inline() : closeDialog());
  const name = useSpotify((s) => s.name);
  const history = useSettings((s) => s.history);
  const [lib, setLib] = useState<Awaited<ReturnType<typeof contents>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(() => new Set<string>()); // unticked: playlist ids, or liked, albums, artists, recent
  const say = (e: unknown) => setError(String(e instanceof Error ? e.message : e));
  // Artists and recent plays need Spotify's OK first, so they start unticked until it's given.
  useEffect(() => void (name && contents().then((l) => (setLib(l), setOff((o) => new Set([...o, ...(holds(FOLLOW) ? [] : ["artists"]), ...(holds(HISTORY) ? [] : ["recent"])]))), say)), [name]);
  const mine = new Set(useLibrary((l) => l.playlists).map((p) => p.name)); // a playlist of the same name: imported before
  const [choose, setChoose] = useState(false); // the welcome: every playlist comes unless you open the list
  const allLists = () => lib && setOff((o) => new Set(lib.playlists.every((p) => !o.has(p.id)) ? [...o, ...lib.playlists.map((p) => p.id)] : [...o].filter((id) => !lib.playlists.some((p) => p.id === id))));
  const tick = (id: string) => setOff((o) => (o.has(id) ? new Set([...o].filter((x) => x !== id)) : new Set([...o, id])));
  const signIn = () => (setBusy(true), setError(""), connect().catch(say).finally(() => setBusy(false)));
  const on = (id: string) => !off.has(id) && (id !== "recent" || history);
  const picked = lib ? lib.playlists.filter((p) => on(p.id)) : [];
  const any = !!lib && (picked.length > 0 || ["liked", "albums", "artists", "recent"].some(on));
  const go = async () => {
    if (!lib) return;
    const ask = [on("artists") && !holds(FOLLOW) && FOLLOW, on("recent") && !holds(HISTORY) && HISTORY].filter((x): x is string => !!x);
    if (ask.length && !(await (setBusy(true), setError(""), connect(ask)).then(() => true, (e) => (say(e), false)).finally(() => setBusy(false)))) return;
    const job = importSpotify({ playlists: picked, liked: on("liked"), albums: on("albums"), artists: on("artists"), recent: on("recent") }); inline ? inline(job) : closeDialog(); };
  // A plain function, not a component, so ticking one keeps its focus.
  const row = (id: string, cover: ReactNode, title: string, detail: string) => (
    <li key={id}>
      <label className={`flex h-14 items-center gap-3 rounded-xl px-2 hover:bg-ink/[0.05] ${id === "recent" && !history ? "opacity-50" : ""}`}>
        {cover}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{title}</div>
          <div className="truncate text-sm text-muted">{detail}</div>
        </div>
        <input type="checkbox" checked={on(id)} disabled={id === "recent" && !history} onChange={() => tick(id)} className="size-4 shrink-0 accent-accent" />
      </label>
    </li>
  );
  // The welcome's big tiles: a picture of what comes over before you sign in, then the switches for it.
  const big = (bg: string, glyph: ReactNode, label: string, i: number, pick?: { id: string; detail: string; sel?: boolean; flip?: () => void }) => {
    const Tag = pick ? "button" : "div", sel = pick ? (pick.sel ?? on(pick.id)) : true, dead = pick?.id === "recent" && !history;
    return (
      <li key={label} style={{ animationDelay: `${i * 50}ms` }} className="w-24 animate-enter">
        <Tag {...(pick && { onClick: pick.flip ?? (() => tick(pick.id)), disabled: dead, "aria-pressed": sel })} className={`flex w-full flex-col items-center gap-2 ${pick ? "press disabled:opacity-40" : ""}`}>
          <span className={`relative grid size-20 place-items-center rounded-xl text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] transition-[opacity,filter] duration-200 ${bg} ${sel ? "" : "opacity-35 grayscale"}`}>
            <svg viewBox="0 0 24 24" className="size-9 fill-current drop-shadow-[0_2px_4px_rgb(0_0_0/0.18)]">{glyph}</svg>
            {pick && sel && <span className="absolute -top-1.5 -right-1.5 grid size-6 animate-done place-items-center rounded-full bg-accent text-paper ring-2 ring-paper"><Check size={14} strokeWidth={3} className="tick" /></span>}
          </span>
          <span className="text-[13px] font-semibold">{label}</span>
          {pick && <span className="-mt-1.5 text-xs text-muted">{pick.detail}</span>}
        </Tag>
      </li>
    );
  };
  const tile = (bg: string, icon: ReactNode) => <div className={`grid size-10 shrink-0 place-items-center rounded-md text-white ${bg}`}>{icon}</div>;
  const body = (
    <>
      <header className="px-6 pt-5">
        {!inline && <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Import from Spotify</h2>}
        {!(inline && choose) && <p className="text-sm text-muted">{name ? inline ? `Signed in as ${name}. Click anything you’d rather leave behind.` : `Signed in as ${name}. Untick anything you’d rather leave behind.` : "Sign in to bring over your playlists, Liked Songs, albums and artists. Your recent plays join your History, and keep coming in while you’re signed in."}</p>}
      </header>
      {inline && choose && <button onClick={() => setChoose(false)} className="mx-auto -mt-1 flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink">Done Choosing<ChevronDown size={15} className="rotate-180" /></button>}
      {lib ? (
        <ul className={`mt-3 overflow-y-auto px-4 ${inline ? (choose ? "max-h-[52vh] [mask-image:linear-gradient(transparent,black_20px,black_calc(100%-56px),transparent)] pb-10" : "") : "min-h-0 flex-1"}`}>
          {inline ? (
            !choose && <li className="pb-2">
              <ul className="flex justify-center gap-3 pt-2">
                {big(LIKED, GLYPHS.liked, "Liked Songs", 0, { id: "liked", detail: plural(lib.liked, "song") })}
                {lib.playlists.length > 0 && big(tint("d"), GLYPHS.playlists, "Playlists", 1, { id: "playlists", detail: picked.length === lib.playlists.length ? plural(picked.length, "playlist") : `${picked.length} of ${lib.playlists.length}`, sel: picked.length > 0, flip: allLists })}
                {big(tint("b"), GLYPHS.albums, "Albums", 2, { id: "albums", detail: plural(lib.albums, "album") })}
                {big(tint("c"), GLYPHS.artists, "Artists", 3, { id: "artists", detail: lib.artists === undefined ? "Spotify asks first" : plural(lib.artists, "artist") })}
                {big(tint("a"), GLYPHS.recent, "Recent Plays", 4, { id: "recent", detail: history ? "Last 50" : "History is off" })}
              </ul>
              {lib.playlists.length > 0 && <button onClick={() => setChoose(!choose)} className="mx-auto mt-4 flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink">{choose ? "Done Choosing" : "Choose Playlists"}<ChevronDown size={15} className={`transition-transform duration-200 ${choose ? "rotate-180" : ""}`} /></button>}
            </li>
          ) : (
            <>
              {row("liked", tile(LIKED, <Heart size={16} className="fill-white" />), "Liked Songs", plural(lib.liked, "song"))}
              {row("albums", tile(tint("b"), <Disc3 size={18} />), "Albums", plural(lib.albums, "album"))}
              {row("artists", tile(tint("c"), <UserCheck size={18} />), "Artists", lib.artists === undefined ? "Spotify asks first" : plural(lib.artists, "artist"))}
              {row("recent", tile(tint("a"), <HistoryIcon size={18} />), "Recent Plays", history ? "Your last 50 plays, into History" : "History is off in Settings")}
            </>
          )}
          {lib.playlists.length > 0 && (!inline || choose) && (
            <li className="flex items-baseline px-2 pt-4 pb-1">
              <span className="text-sm font-semibold text-muted">Playlists</span>
              <button onClick={allLists} className="ml-auto text-sm font-semibold text-accent">
                {lib.playlists.every((p) => !off.has(p.id)) ? "Select None" : "Select All"}
              </button>
            </li>
          )}
          {(!inline || choose) && lib.playlists.map((p) => {
            const n = (p.items ?? p.tracks)?.total;
            return row(p.id, <img src={p.images?.[0]?.url} alt="" loading="lazy" className="size-10 shrink-0 rounded-md object-cover" />, p.name, [n !== undefined && plural(n, "song"), p.owner?.display_name !== name && p.owner?.display_name && `by ${p.owner.display_name}`, mine.has(p.name) && "Already imported"].filter(Boolean).join(" · "));
          })}
        </ul>
      ) : (
        name && !error && <Loader size={20} className="mx-auto my-8 text-muted" />
      )}
      {error && <p className="px-6 pt-3 text-sm text-[#ff375f]">{error}</p>}
      <footer className="flex items-center gap-2 px-6 py-4">
        {name && <button onClick={() => (disconnect(), setLib(undefined))} className={quiet}>Sign Out</button>}
        <div className="ml-auto flex gap-2">
          <button onClick={close} className={quiet}>Cancel</button>
          {name ? <button disabled={!any || busy} onClick={() => void go()} className={solid}>{busy ? "Waiting for Spotify…" : "Import"}</button> : <button disabled={busy} onClick={signIn} className={`${btn} bg-[#1ed760] text-black`}>{busy ? "Waiting for Spotify…" : "Sign In with Spotify"}</button>}
        </div>
      </footer>
    </>
  );
  // In the welcome, signed out: its title already says what happens, so just the button (back is up top).
  if (inline && !name)
    return (
      <div className="flex flex-col items-center gap-3">
        {/* What comes over, as the tiles it'll arrive as. */}
        <ul className="mb-8 grid grid-cols-5 gap-3">
          {([[LIKED, GLYPHS.liked, "Liked Songs"], [tint("d"), GLYPHS.playlists, "Playlists"], [tint("b"), GLYPHS.albums, "Albums"], [tint("c"), GLYPHS.artists, "Artists"], [tint("a"), GLYPHS.recent, "Recent Plays"]] as const).map(([bg, glyph, label], i) => big(bg, glyph, label, i))}
        </ul>
        <button disabled={busy} onClick={signIn} className="press flex h-12 items-center rounded-full bg-[#1ed760] px-7 font-semibold text-black disabled:opacity-50">{busy ? "Waiting for Spotify…" : "Sign In with Spotify"}</button>
        {error ? <p className="text-sm text-[#ff375f]">{error}</p> : <p className="text-sm text-muted">Nothing changes on Spotify.</p>}
      </div>
    );
  return inline ? <div className="flex w-full max-w-xl flex-col rounded-2xl bg-ink/[0.05] text-left">{body}</div> : <Modal label="Import from Spotify" onClose={closeDialog} className="flex max-h-[86vh] w-[min(520px,94vw)] flex-col">{body}</Modal>;
}

// Sending a playlist, or your likes, to Spotify (Mixtape §15): every song is looked up and you review the plan
// first. Sure matches come ticked; unsure ones unticked, with the other results a click away; songs Spotify
// doesn't have are listed at the end. A playlist becomes one new private playlist there.
function SpotifyExport({ id }: { id?: string }) {
  const playlist = useLibrary((l) => l.playlists.find((p) => p.id === id));
  const signedIn = useSpotify((s) => !!s.refresh);
  const [name, setName] = useState(playlist?.name ?? "");
  const [list, setList] = useState<Match[]>();
  const [off, setOff] = useState(() => new Set<number>()); // unticked rows, by position
  const [chose, setChose] = useState<Record<number, number>>({}); // a runner-up picked instead
  const [done, setDone] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const say = (e: unknown) => setError(String(e instanceof Error ? e.message : e));
  const songs = playlist?.tracks ?? useLibrary.getState().liked;
  const look = () => (setError(""), setList(undefined), (playlist ? plan(songs, setDone) : missingLikes(songs, setDone)).then((l) => (setList(l), setOff(new Set(l.flatMap((m, i) => (m.sure ? [] : [i])))), setChose({})), say));
  const allow = () => (setBusy(true), setError(""), connect([WRITE]).then(look, say).finally(() => setBusy(false)));
  useEffect(() => void (signedIn && canWrite() && look()), []);
  const found = list?.flatMap((m, i) => (m.hits.length ? [{ m, i }] : [])) ?? [], gone = list?.filter((m) => !m.hits.length) ?? [];
  const sent = found.filter(({ i }) => !off.has(i)).map(({ m, i }) => m.hits[chose[i] ?? 0]);
  const tick = (i: number) => setOff((o) => (o.has(i) ? new Set([...o].filter((x) => x !== i)) : new Set([...o, i])));
  const go = async () => {
    setBusy(true), setError("");
    try {
      const link = playlist ? await sendPlaylist(playlist.id, name.trim() || playlist.name, sent) : (await sendLikes(sent.map(uri)), "https://open.spotify.com/collection/tracks");
      closeDialog();
      notify({ text: playlist ? `Sent “${name.trim() || playlist.name}” to Spotify` : "Added to Your Spotify Likes", detail: plural(sent.length, "song"), thumb: sent[0]?.thumb, action: link ? { label: "Open in Spotify", run: () => openLink(link) } : undefined });
    } catch (e) { say(e) } finally { setBusy(false) }
  };
  const artistsOf = (t: Track) => t.artists.map((a) => a.name).join(", ");
  const row = (m: Match, i: number) => {
    const hit = m.hits[chose[i] ?? 0], other = songOf(hit) !== songOf(m.t);
    return (
      <li key={i}>
        <label className="flex h-14 items-center gap-3 rounded-xl px-2 hover:bg-ink/[0.05]">
          <img src={art(m.t.thumb, 80)} alt="" loading="lazy" className="size-10 shrink-0 rounded-md bg-disc object-cover" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{m.t.title}</div>
            <div className="truncate text-sm text-muted">{other ? `→ ${hit.title} · ${artistsOf(hit)}` : artistsOf(m.t)}{!m.sure && chose[i] === undefined && " · Check this one"}</div>
          </div>
          {m.hits.length > 1 && <button type="button" aria-label="Other Matches" onClick={(e) => (e.preventDefault(), pick(m.hits.map((h, n) => ({ text: `${h.title} · ${artistsOf(h)} · ${h.duration}`, checked: (chose[i] ?? 0) === n, action: () => (setChose((c) => ({ ...c, [i]: n })), setOff((o) => new Set([...o].filter((x) => x !== i)))) })), e.currentTarget, true))} className="press grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/[0.07] hover:text-ink"><Ellipsis size={16} /></button>}
          <input type="checkbox" checked={!off.has(i)} onChange={() => tick(i)} className="size-4 shrink-0 accent-accent" />
        </label>
      </li>
    );
  };
  const ready = signedIn && canWrite();
  return (
    <Modal label="Send to Spotify" onClose={closeDialog} className="flex max-h-[86vh] w-[min(520px,94vw)] flex-col">
      <header className="px-6 pt-5">
        <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{playlist ? "Send to Spotify" : "Add Your Likes to Spotify"}</h2>
        <p className="text-sm text-muted">{!ready ? "Spotify asks you once to let Mixtape make playlists and save songs. It still can’t change or delete anything you have there." : !list ? `Looking every song up on Spotify… ${done} of ${songs.length}` : found.length ? "Untick anything you don’t want sent." : ""}</p>
      </header>
      {list && playlist && found.length > 0 && <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Playlist Name" placeholder={playlist.name} className="mx-6 mt-3 h-10 rounded-xl bg-ink/[0.06] px-3 font-semibold outline-none focus:ring-2 focus:ring-accent" />}
      {list && (found.length || gone.length ? (
        <ul className="mt-3 min-h-0 flex-1 overflow-y-auto px-4">
          {found.map(({ m, i }) => row(m, i))}
          {gone.length > 0 && <li className="px-2 pt-4 pb-1 text-sm font-semibold text-muted">Not on Spotify</li>}
          {gone.map((m, i) => (
            <li key={`gone${i}`} className="flex h-14 items-center gap-3 px-2 opacity-55">
              <img src={art(m.t.thumb, 80)} alt="" loading="lazy" className="size-10 shrink-0 rounded-md bg-disc object-cover" />
              <div className="min-w-0 flex-1"><div className="truncate font-semibold">{m.t.title}</div><div className="truncate text-sm text-muted">{artistsOf(m.t)}</div></div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-6 pt-6 pb-2 text-center"><div className="font-semibold">Nothing to add</div><p className="text-sm text-muted">{playlist ? "This playlist has no songs." : "Everything you like here is already in your Spotify Liked Songs."}</p></div>
      ))}
      {error && <p className="px-6 pt-3 text-sm text-[#ff375f]">{error}</p>}
      <footer className="flex items-center justify-end gap-2 px-6 py-4">
        <button onClick={closeDialog} className={quiet}>{list && !found.length ? "Done" : "Cancel"}</button>
        {!ready ? <button disabled={busy} onClick={allow} className={`${btn} bg-[#1ed760] text-black`}>{busy ? "Waiting for Spotify…" : signedIn ? "Allow on Spotify" : "Sign In with Spotify"}</button>
          : found.length > 0 && <button disabled={busy || !sent.length} onClick={() => void go()} className={solid}>{busy ? "Sending…" : playlist ? "Create Playlist" : `Add ${plural(sent.length, "Song")}`}</button>}
      </footer>
    </Modal>
  );
}

// Solid, rounded glyphs for the welcome's Spotify tiles, in the spirit of SF Symbols' filled set.
const GLYPHS = {
  liked: <path d="M12 21.2c-.3 0-.6-.1-.8-.3C6.4 16.8 2.5 13.5 2.5 9.1 2.5 6 4.9 3.6 7.9 3.6c1.7 0 3.2.8 4.1 2.1.9-1.3 2.4-2.1 4.1-2.1 3 0 5.4 2.4 5.4 5.5 0 4.4-3.9 7.7-8.7 11.8-.2.2-.5.3-.8.3Z" />,
  playlists: <><rect x="2.5" y="4.5" width="12" height="2.6" rx="1.3" /><rect x="2.5" y="10" width="12" height="2.6" rx="1.3" /><rect x="2.5" y="15.5" width="7" height="2.6" rx="1.3" /><path d="M17 3.8c0-.6.6-1 1.2-.8l2.6.9c.4.1.7.5.7.9v1.6c0 .6-.6 1-1.2.8l-1.3-.4v9.6a3.2 3.2 0 1 1-2-3V3.8Z" /></>,
  albums: <path fillRule="evenodd" d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Zm0 6.7a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Zm0 1.9a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Z" />,
  artists: <><circle cx="12" cy="7.8" r="4.3" /><path d="M3.8 19.6c0-3.4 3.7-6 8.2-6s8.2 2.6 8.2 6c0 .8-.6 1.4-1.4 1.4H5.2c-.8 0-1.4-.6-1.4-1.4Z" /></>,
  recent: <path fillRule="evenodd" d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Zm0 4.3c-.6 0-1 .4-1 1V12c0 .3.1.5.3.7l3 3a1 1 0 0 0 1.4-1.4L13 11.6V7.8c0-.6-.4-1-1-1Z" />,
};

// Songs dropped on the window, one at a time before they go into Local Files: what the file says, read
// sensibly (local.ts guessTags), then the original song looked up (lookUp) for its artist, album, year,
// genre and cover. Everything stays editable; Skip keeps the file's own tags. editing: opened again from a
// song's menu, starting from what you saved, with no lookup.
// Local songs looked up afresh in the review sheet, as when they came in; Skip keeps what they have.
const review = (ts: Track[]) => ts.length && useStore.setState({ dialog: { kind: "songs", paths: ts.map((t) => t.file!), again: true } });
function SongImport({ d }: { d: Extract<Dialog, { kind: "songs" }> }) {
  const files = useLocal((s) => s.files);
  const [at, setAt] = useState(0);
  const pickCover = useRef<HTMLInputElement>(null);
  const coverPicked = (f: Blob) => {
    const r = new FileReader();
    r.onload = () => (touched.current.add("cover"), setEdit((x) => ({ ...x, cover: String(r.result) })));
    r.readAsDataURL(f);
  };
  const touched = useRef(new Set<keyof SongEdit>()); // what you've changed; the lookup leaves those alone
  const path = d.paths[at];
  const file = files[path];
  const saved = d.editing ? useLocal.getState().edits[path] : undefined;
  const [edit, setEdit] = useState<SongEdit>(() => saved ?? guessTags(file));
  const [found, setFound] = useState<Awaited<ReturnType<typeof lookUp>> | null>(null);
  // Lookups by file, so the next song's is already under way (or done) by the time you get to it.
  const asked = useRef(new Map<string, ReturnType<typeof lookUp>>());
  const ask = (p: string) => asked.current.get(p) ?? asked.current.set(p, identify(p, guessTags(files[p]))).get(p)!;
  // What was found fills in everything you haven't changed here; a song moved on from drops its answer.
  const stop = useRef<() => void>(undefined);
  const look = () => {
    let live = true;
    setFound(null), stop.current?.(), (stop.current = () => void (live = false));
    ask(path).then(
      (f) =>
        live &&
        (setFound(f),
        f &&
          setEdit((e) => {
            const mine = Object.fromEntries([...touched.current].map((k) => [k, e[k]]));
            return { ...f.edit, cover: files[path].cover ? undefined : f.edit.cover, ...mine };
          })),
    );
  };
  useEffect(() => {
    const own = saved ?? guessTags(files[path]);
    setEdit(own), touched.current.clear();
    if (saved) return setFound(undefined);
    if (d.paths[at + 1]) ask(d.paths[at + 1]);
    look();
    return () => stop.current?.();
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every song is looked up as the sheet opens, three at a time, so each is ready by the time you get to it.
  useEffect(() => {
    if (d.editing) return;
    let i = 0;
    const run = (): unknown => d.paths[i] && ask(d.paths[i++]).then(run, run);
    for (let k = 0; k < 3; k++) run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Edit Song Info shows what you saved; this looks the file up afresh, from its own tags and sound.
  const again = () => (asked.current.delete(path), look());
  const next = (save: boolean) => {
    // The ISRC is of the song as heard; retitled, it may be another.
    const from = found?.edit ?? saved, same = from && edit.title === from.title && edit.artist === from.artist;
    if (save) useLocal.setState((s) => ({ edits: { ...s.edits, [path]: { ...edit, ...(!same && { isrc: undefined, albumId: undefined }) } } }));
    // Now another song: its YouTube match (for radio) and lyrics are found again as that.
    if (save && saved && (edit.title !== saved.title || edit.artist !== saved.artist || edit.feat !== saved.feat || edit.speed !== saved.speed)) findAgain([`file:${path}`]), lookAgain(fileTrack(file));
    // Your playlists, likes, the queue and the player keep their own copy of the song, so it changes there too.
    if (save) patch(`file:${path}`, { isrc: undefined, albumId: undefined, ...fileTrack(file) });
    if (at < d.paths.length - 1) return setAt(at + 1);
    if (!d.editing && !d.again) addedFiles(d.paths);
    else notify({ text: "Changes Saved", detail: d.paths.length > 1 ? `${d.paths.length} songs` : edit.title });
    closeDialog();
  };
  const cover = edit.cover ?? (file.cover && convertFileSrc(file.cover));
  const looking = found === null;
  const rows: [keyof SongEdit, string, string?][] = [["title", "Title"], ["artist", "Artist"], ["feat", "Featuring", "Other artists"], ["album", "Album"], ["year", "Year"], ["genre", "Genre"]];
  return (
    <Modal label={d.editing ? "Edit Song Info" : "Review Song"} onClose={closeDialog} className="w-[min(600px,94vw)]">
      <header className="flex items-start gap-4 px-6 pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{d.editing ? "Edit Song Info" : "Review Song"}</h2>
          <p className="mt-0.5 text-[14px] text-muted">{d.paths.length > 1 ? `Song ${at + 1} of ${d.paths.length} · ` : ""}{d.editing ? "Fix anything that’s off. Only Mixtape changes, not the file." : d.again ? "Check what we found. Skip keeps the song as it is." : "Check what we found before it’s added to your library."}</p>
        </div>
        <button onClick={closeDialog} aria-label="Close" className="press grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.08] hover:bg-ink/[0.14]">
          <X size={16} />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto px-6 pt-5 pb-2">
        <div key={path} className="flex animate-enter items-center gap-5">
          <div className="relative size-40 shrink-0 overflow-hidden rounded-xl bg-ink/[0.06] shadow-xl shadow-black/25">
            {cover ? <img key={cover} src={art(cover, 400)} alt="" className="size-full animate-[fade_0.4s] object-cover" /> : <Music size={44} className={`absolute inset-0 m-auto text-muted ${looking ? "animate-pulse" : ""}`} />}
            {/* "" is no cover at all, the file's own included. */}
            {cover && (
              <button onClick={() => (touched.current.add("cover"), setEdit({ ...edit, cover: "" }))} aria-label="Remove Cover" title="Remove Cover" className="press absolute bottom-2 left-2 grid size-9 place-items-center rounded-full bg-red-500 text-white shadow-lg">
                <Trash2 size={16} />
              </button>
            )}
            <button onClick={() => pickImage(pickCover.current, coverPicked)} aria-label="Change Cover" title="Change Cover" className="press absolute right-2 bottom-2 grid size-9 place-items-center rounded-full bg-black/60 text-white shadow-lg backdrop-blur">
              <PencilLine size={16} />
            </button>
            <input
              ref={pickCover}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) coverPicked(f);
              }}
            />
          </div>
          {/* Two blocks as tall as the cover: the song at the top, where its info came from at the bottom, on one left edge and one type scale. */}
          <div className="flex h-40 min-w-0 flex-1 flex-col justify-between py-1">
            <div className="min-w-0">
              <div className="line-clamp-2 text-[22px] leading-tight font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{edit.title || "Untitled"}</div>
              <div className="mt-1 truncate text-[15px] font-semibold text-accent">{[edit.artist, edit.feat].filter(Boolean).join(", ") || "Unknown Artist"}</div>
              {(edit.album || edit.year) && <div className="mt-0.5 truncate text-[14px] text-muted">{[edit.album, edit.year].filter(Boolean).join(" · ")}</div>}
            </div>
            <div className="grid gap-1 text-[13px] text-muted">
              <span className="flex min-w-0 items-center gap-2">
                {looking ? <Loader size={14} /> : <span className={`mx-[3px] size-2 shrink-0 rounded-full ${found ? SOURCE_COLOUR[found.source] : "bg-ink/25"}`} />}
                <span className="truncate">{looking ? "Looking it up…" : found ? <><span className="font-semibold text-ink">{found.source}</span> · {found.sure ? "Good Match" : found.note ? (found.edit.speed ? "Edit of the Original" : "Different Length") : "Best Guess"}</> : saved ? "Your saved info" : "Not found online, so it’s from the file"}</span>
              </span>
              {!looking && found?.note && <span className="flex min-w-0 items-center gap-2"><Clock3 size={14} className="shrink-0" /><span className="truncate">{found.note}</span></span>}
              {d.editing && !looking && <button onClick={again} className="press flex w-fit items-center gap-2 hover:text-ink"><RefreshCw size={14} className="shrink-0" /> Look Up Again</button>}
            </div>
          </div>
        </div>
        <div className="mt-4 divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]">
          {rows.map(([key, label, hint]) => (
            <label key={key} className="flex items-center gap-4 px-4 focus-within:bg-ink/[0.03]">
              <span className="w-24 shrink-0 text-muted">{label}</span>
              <input value={edit[key] ?? ""} onChange={(e) => (touched.current.add(key), setEdit({ ...edit, [key]: e.target.value }))} placeholder={hint ?? "—"} spellCheck={false} inputMode={key === "year" ? "numeric" : undefined} className="min-w-0 flex-1 bg-transparent py-3 outline-none placeholder:text-muted/60" />
            </label>
          ))}
          <div className="flex items-center gap-4 px-4 py-3"><span className="w-24 shrink-0 text-muted">File</span><span className="min-w-0 flex-1 truncate text-muted" title={path}>{path.split(/[\\/]/).pop()}</span></div>
        </div>
      </div>
      <footer className="flex items-center justify-end gap-2 px-6 pt-3 pb-5">
        <button onClick={() => (d.editing ? closeDialog() : next(false))} className="press rounded-full px-5 py-2.5 font-semibold hover:bg-ink/[0.06]">{d.editing ? "Cancel" : "Skip"}</button>
        <button onClick={() => next(true)} className={`press rounded-full px-6 py-2.5 font-semibold transition-colors duration-300 ${looking ? "bg-ink/[0.07] text-ink" : "bg-accent text-paper"}`}>{d.editing ? "Save" : at < d.paths.length - 1 ? "Apply & Next" : "Apply Changes"}</button>
      </footer>
    </Modal>
  );
}

// Edit Song Info for a streamed song: its name and artists everywhere it's kept, and a nameless video's name for
// when it's fetched again (yours, "Untitled" included, is never looked up again). It still plays the same video.
function SongInfo({ t }: { t: Track }) {
  const was = t.artists.map((a) => a.name).join(", ");
  const [edit, setEdit] = useState({ title: t.title, artist: was, thumb: t.thumb });
  // The name where the song comes from: YouTube's for the video exactly, invisible characters and all; SoundCloud's read as an import reads it (title and artists).
  const [asking, setAsking] = useState(false), sc = isSoundCloud(t.id), from = sc ? "SoundCloud" : "YouTube";
  const theirs = () => (setAsking(true), (sc ? scFresh(t.id).then((f) => setEdit((e) => ({ ...e, title: f.title || e.title, artist: f.artists.map((a) => a.name).join(", ") || e.artist }))) : aboutVideo(t.id).then((a) => setEdit((e) => ({ ...e, title: a.title || e.title })))).catch(() => notify({ warn: true, text: `Couldn’t Reach ${from}` })).finally(() => setAsking(false)));
  const pick = useRef<HTMLInputElement>(null), picked = (b: Blob) => coverFrom(b).then((thumb) => setEdit((e) => ({ ...e, thumb })), report);
  const save = () => {
    const title = visible(edit.title) ? edit.title.trim() : edit.title || "Untitled", names = edit.artist.split(",").map((n) => n.trim()).filter(Boolean);
    const artists = edit.artist === was || !names.length ? t.artists : names.map((n) => t.artists.find((a) => a.name === n) ?? { name: n });
    patch(t.id, { title, artists, ...(edit.thumb !== t.thumb && { thumb: edit.thumb }) }), sc || nameVideo(t.id, title), lookAgain({ ...t, title, artists }), closeDialog(), notify({ text: "Changes Saved", detail: title });
  };
  return (
    <Modal label="Edit Song Info" onClose={closeDialog} className="w-[min(520px,94vw)]">
      <header className="flex items-start gap-4 px-6 pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Edit Song Info</h2>
          <p className="mt-0.5 text-muted">Only Mixtape changes, not {sc ? "SoundCloud" : "the video"}.</p>
        </div>
        <button onClick={closeDialog} aria-label="Close" className="press grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.08] hover:bg-ink/[0.14]">
          <X size={16} />
        </button>
      </header>
      <form onSubmit={(e) => (e.preventDefault(), save())} className="px-6 pt-5">
        <div className="flex items-center gap-4">
          {/* Click the cover to choose your own. */}
          <button type="button" onClick={() => pickImage(pick.current, picked)} aria-label="Change Cover" title="Change Cover" className="press group relative size-20 shrink-0 overflow-hidden rounded-lg bg-ink/[0.06] shadow-lg shadow-black/25">
            {edit.thumb && <img src={art(edit.thumb, 200)} alt="" className="size-full object-cover" />}
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100"><PencilLine size={18} /></span>
            <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) picked(f); }} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-xl leading-tight font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{edit.title || "Untitled"}</div>
            <div className="mt-1 truncate text-lg font-semibold text-accent">{edit.artist || "Unknown Artist"}</div>
          </div>
        </div>
        <div className="mt-4 divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]">
          {([["title", "Title"], ["artist", "Artist", "Separate artists with commas"]] as const).map(([key, label, hint]) => (
            <label key={key} className="flex items-center gap-4 px-4 focus-within:bg-ink/[0.03]">
              <span className="w-24 shrink-0 text-muted">{label}</span>
              <input value={edit[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} placeholder={hint ?? "Untitled"} autoFocus={key === "title"} spellCheck={false} className="min-w-0 flex-1 bg-transparent py-3 outline-none placeholder:text-muted/60" />
            </label>
          ))}
        </div>
        <footer className="flex items-center justify-end gap-2 pt-4 pb-5">
          <button type="button" onClick={theirs} disabled={asking} className="press mr-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink disabled:opacity-60">
            {asking ? <Loader size={14} /> : <RotateCcw size={14} />} Use {from}’s Name
          </button>
          <button type="button" onClick={closeDialog} className="press rounded-full px-5 py-2.5 font-semibold hover:bg-ink/[0.06]">Cancel</button>
          <button className="press rounded-full bg-accent px-6 py-2.5 font-semibold text-paper">Save</button>
        </footer>
      </form>
    </Modal>
  );
}

// Right-click → Wrong Version? Re-resolve: other copies of the song on YouTube (play one to check it). Picking one keeps
// it for this song from then on.
// Your own lyrics for a song: plain text, or LRC ("[01:02.50] line") to sync them. While the song plays,
// Stamp Line (⌘↩) puts its time on the line the cursor is in and moves to the next, so a song can be synced
// by tapping along.
function LyricsEditor({ d }: { d: Extract<Dialog, { kind: "edit" }> }) {
  const [text, setText] = useState(d.text);
  const area = useRef<HTMLTextAreaElement>(null);
  const mine = useMine((s) => s.songs[d.key]);
  // Lyrics not fetched yet (a song you haven't opened) come in here when they land, unless you've started typing.
  const found = useLyrics(d.text ? undefined : d.track);
  useEffect(() => void (found.value && setText((was) => was || asText(lyricsNow(d.track!, true)!))), [found.value]);
  const playing = useStore((s) => !!d.track && !!s.queue[s.index] && sameSong(s.queue[s.index], d.track));
  const save = () => (saveMine(d.key, d, text), closeDialog(), notify({ text: "Lyrics Saved" }));
  const stampLine = () => {
    const el = area.current!;
    const start = text.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const end = text.indexOf("\n", el.selectionStart) < 0 ? text.length : text.indexOf("\n", el.selectionStart);
    const line = `[${lrcTime(audio.currentTime)}] ${text.slice(start, end).replace(/^\s*(\[\d+:\d+(?:[.:]\d+)?\]\s*)+/, "")}`;
    const next = text.slice(0, start) + line + text.slice(end);
    const caret = Math.min(next.length, start + line.length + 1);
    setText(next);
    requestAnimationFrame(() => el.setSelectionRange(caret, caret));
  };
  return (
    <Modal label="Edit Lyrics" onClose={closeDialog} className="h-[min(640px,86vh)] w-[min(620px,92vw)]">
      <header className="flex items-start gap-3 px-6 pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Edit Lyrics</h2>
          <p className="truncate text-sm text-muted">{d.title} · {d.artist}</p>
        </div>
        {found.loading && <span className="mt-0.5 inline-flex shrink-0 animate-enter items-center gap-1.5 rounded-full bg-accent-vivid [animation-delay:0.8s] px-3 py-1 text-sm font-semibold text-white shadow-sm"><Loader size={14} className="" /> Finding lyrics…</span>}
      </header>
      <textarea
        ref={area}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          const mod = e.metaKey || e.ctrlKey;
          if (mod && e.key === "Enter" && playing) e.preventDefault(), stampLine();
          else if (mod && e.key.toLowerCase() === "s") e.preventDefault(), save();
        }}
        aria-label="Lyrics"
        spellCheck={false}
        placeholder={found.loading ? "" : "Type or paste the lyrics. To sync them, put a time before each line, like [01:02.50], or play the song and use Stamp Line."}
        className="mx-6 mt-4 min-h-0 flex-1 resize-none rounded-xl bg-ink/[0.05] p-4 font-mono text-[13px] leading-relaxed outline-none select-text placeholder:font-sans placeholder:text-sm placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent"
      />
      <footer className="flex flex-wrap items-center gap-2 px-6 py-4">
        {playing && (
          <button onClick={stampLine} title="Put the song’s time on this line (⌘↩)" className={quiet}>
            Stamp Line <kbd className="font-sans text-xs text-muted">{mod}↩</kbd>
          </button>
        )}
        {mine && <button onClick={() => (removeMine(d.key), closeDialog())} className={quiet}>Remove My Lyrics</button>}
        <div className="ml-auto flex gap-2">
          <button onClick={closeDialog} className={quiet}>Cancel</button>
          <button onClick={save} className={solid}>Save</button>
        </div>
      </footer>
    </Modal>
  );
}

// A lyric card: up to four lines over one of four backdrops, as an image to save or copy.
const BACKDROPS = ["Artwork", "Colour", "Dark", "Light"] as const;
type Backdrop = (typeof BACKDROPS)[number];
function LyricCard({ d }: { d: Extract<Dialog, { kind: "card" }> }) {
  const lyrics = useMemo(() => lyricsNow(d.track), [d.track]);
  const lines = lyrics?.lines ?? [];
  const [pick, setPick] = useState(d.pick);
  const [backdrop, setBackdrop] = useState<Backdrop>("Artwork");
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => void drawCard(canvas.current!, d.track, pick.map((i) => lines[i].text), backdrop), [pick, backdrop]);
  const choose = (i: number) => setPick((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < 4 ? [...p, i].sort((a, b) => a - b) : p));
  const name = `${d.track.title} - ${d.track.artists[0]?.name ?? ""}`.replace(/[\\/:*?"<>|]/g, "");
  const save = () =>
    canvas.current!.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      notify({ text: "Lyric Card Saved", detail: "Saved to your Downloads folder" });
    }, "image/png");
  // The blob as a promise keeps the click's permission to write to the clipboard (Safari needs that).
  const copy = () =>
    navigator.clipboard
      .write([new ClipboardItem({ "image/png": new Promise<Blob>((ok, fail) => canvas.current!.toBlob((b) => (b ? ok(b) : fail()), "image/png")) })])
      .then(() => notify({ text: "Lyric Card Copied", detail: name }), () => notify({ text: "Couldn’t Copy the Card", detail: "Save it instead" }));
  return (
    <Modal label="Lyric Card" onClose={closeDialog} className="h-[min(700px,90vh)] w-[min(940px,94vw)]">
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_min(360px,38vw)] gap-6 overflow-y-auto p-6">
        <div className="flex min-h-0 flex-col">
          <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Lyric Card</h2>
          <p className="text-sm text-muted">Pick up to four lines.</p>
          <ol className="-mx-2 mt-4 min-h-0 flex-1 overflow-y-auto">
            {lines.map((l, i) =>
              l.text ? (
                <li key={i}>
                  <button onClick={() => choose(i)} aria-pressed={pick.includes(i)} disabled={!pick.includes(i) && pick.length >= 4} className={`w-full rounded-lg px-2 py-1.5 text-left font-semibold transition-colors disabled:opacity-40 ${pick.includes(i) ? "bg-accent text-paper" : "hover:bg-ink/[0.05]"}`}>
                    {l.text}
                  </button>
                </li>
              ) : null,
            )}
          </ol>
        </div>
        <div className="flex flex-col items-center gap-4">
          {/* Drawn at 1080 × 1350, shown at the column's width. */}
          <canvas ref={canvas} aria-label="Card preview" className="aspect-[4/5] w-full rounded-xl shadow-xl shadow-black/25" />
          <div role="radiogroup" aria-label="Backdrop" className="flex flex-wrap justify-center gap-2">
            {BACKDROPS.map((b) => (
              <button key={b} role="radio" aria-checked={backdrop === b} onClick={() => setBackdrop(b)} className={`press h-8 rounded-full px-3.5 text-sm font-semibold transition-colors ${backdrop === b ? "bg-ink text-paper" : "bg-ink/[0.07] hover:bg-ink/[0.12]"}`}>
                {b}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={copy} disabled={!pick.length} className={quiet}><Copy size={15} /> Copy Image</button>
            <button onClick={save} disabled={!pick.length} className={solid}><ImageDown size={16} /> Save Image</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// Blurs an image's pixels in place: three box blurs of radius r make a Gaussian. WebKit's canvas has no filter, so this stands in.
export function boxBlur(img: ImageData, r: number) {
  const { width: w, height: h, data: px } = img, tmp = new Float32Array(px.length);
  const pass = (from: ArrayLike<number>, to: Float32Array | Uint8ClampedArray, along: number, across: number, step: number, stride: number) => {
    for (let a = 0; a < across; a++) for (let c = 0; c < 4; c++) for (let i = 0; i < along; i++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += from[a * stride + Math.min(along - 1, Math.max(0, i + k)) * step + c];
      to[a * stride + i * step + c] = sum / (2 * r + 1);
    }
  };
  for (let n = 0; n < 3; n++) pass(px, tmp, w, h, 4, w * 4), pass(tmp, px, h, w, w * 4, 4);
}

// The card, 1080 × 1350: the backdrop, the song at the top, the lines big in the middle, Mixtape at the foot.
// The artwork backdrop is the cover drawn tiny and stretched, which blurs it the same in every WebView.
const cardArt = (t: Track) =>
  new Promise<HTMLImageElement | undefined>((ok) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(undefined);
    img.src = art(t.thumb, 600) ?? "";
  });
const covers = new Map<string, ReturnType<typeof cardArt>>();
async function drawCard(c: HTMLCanvasElement, t: Track, texts: string[], backdrop: Backdrop) {
  const W = 1080, H = 1350, pad = 96;
  const run = (c.dataset.run = String(+(c.dataset.run ?? 0) + 1)); // a newer draw wins
  if (!covers.has(t.id)) covers.set(t.id, cardArt(t));
  const cover = await covers.get(t.id);
  if (c.dataset.run !== run) return;
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const probe = document.createElement("i");
  document.body.append(probe);
  probe.style.color = "var(--color-accent-vivid)";
  const vivid = getComputedStyle(probe).color;
  probe.remove();
  const light = backdrop === "Light";
  ctx.fillStyle = light ? "#f5f5f7" : backdrop === "Dark" ? "#121214" : vivid;
  ctx.fillRect(0, 0, W, H);
  if (backdrop === "Artwork" && cover) {
    // The cover shrunk to 64×80 and blurred there (three box blurs make a Gaussian), then grown to fill the card.
    // Blurring before growing keeps it smooth; growing a tiny cover alone leaves blotches, and WebKit's canvas has no filter.
    const small = document.createElement("canvas"), g = small.getContext("2d")!, w = (small.width = 64), h = (small.height = 80);
    g.imageSmoothingQuality = "high";
    g.drawImage(cover, -8, -10, w + 16, h + 20);
    const img = g.getImageData(0, 0, w, h);
    boxBlur(img, 6);
    g.putImageData(img, 0, 0);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, W, H);
    ctx.fillStyle = "rgb(0 0 0 / 0.38)";
    ctx.fillRect(0, 0, W, H);
  }
  const ink = light ? "#121212" : "#fff";
  const font = (weight: number, px: number) => `${weight} ${px}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI Variable Display", system-ui, sans-serif`;
  // The song: cover and name at the top.
  if (cover) {
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pad, pad, 132, 132, 18);
    else ctx.rect(pad, pad, 132, 132);
    ctx.clip();
    ctx.drawImage(cover, pad, pad, 132, 132);
    ctx.restore();
  }
  const x = cover ? pad + 132 + 32 : pad;
  ctx.fillStyle = ink;
  ctx.font = font(700, 42);
  ctx.fillText(fit(ctx, t.title, W - pad - x), x, pad + 58);
  ctx.globalAlpha = 0.7;
  ctx.font = font(500, 36);
  ctx.fillText(fit(ctx, t.artists.map((a) => a.name).join(", "), W - pad - x), x, pad + 108);
  ctx.globalAlpha = 1;
  // The lines, wrapped, smaller the more there are, centred in the space left.
  const px = texts.length > 2 ? 64 : 76;
  ctx.font = font(800, px);
  const rows = texts.flatMap((s) => wrap(ctx, s, W - pad * 2).concat(""));
  rows.pop();
  const lead = px * 1.18;
  let y = (pad + 132 + H - pad - 60) / 2 - (rows.length * lead) / 2 + px * 0.8;
  for (const row of rows) {
    if (row) ctx.fillText(row, pad, y);
    y += row ? lead : lead * 0.45;
  }
  ctx.globalAlpha = 0.7;
  ctx.font = font(800, 34);
  ctx.fillText("Mixtape", pad, H - pad + 10);
  ctx.globalAlpha = 1;
}
function fit(ctx: CanvasRenderingContext2D, s: string, w: number) {
  if (ctx.measureText(s).width <= w) return s;
  while (s && ctx.measureText(`${s}…`).width > w) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}
function wrap(ctx: CanvasRenderingContext2D, s: string, w: number) {
  const rows: string[] = [];
  for (const word of s.split(/\s+/)) {
    const row = rows.length ? `${rows[rows.length - 1]} ${word}` : word;
    if (rows.length && ctx.measureText(row).width <= w) rows[rows.length - 1] = row;
    else rows.push(fit(ctx, word, w));
  }
  return rows;
}

const isMac = /Mac/.test(navigator.userAgent);
// Local songs' files, selected in Finder (Explorer on Windows).
const showFiles = (paths: string[]) => ({ text: `Show in ${isMac ? "Finder" : "Explorer"}`, icon: FolderOpen, action: () => void import("@tauri-apps/plugin-opener").then((o) => o.revealItemInDir(paths)).catch((e) => notify({ text: "Couldn’t Show That File", detail: String(e) })) });
const mod = isMac ? "⌘" : "Ctrl+";

// The file comes from anywhere, so check its shape before it replaces the library. Exports from before
// follows, folders, pins and hiding have none of them.
// The app's own picker shows only .json files; the web's file input lets anything through.
export const pickExport = (input: HTMLInputElement | null) =>
  canHaveFiles ? openFile({ filters: [{ name: "Mixtape Export", extensions: ["json"] }], title: "Restore an Export" }).then((p) => (p ? invoke<string>("read_text", { path: p }).then((t) => restore(new File([t], p.split(/[\\/]/).pop()!))) : false)).catch(() => (notify({ text: "Couldn’t Restore", detail: "That isn’t a Mixtape library export" }), false)) : (input?.click(), Promise.resolve(false));

export async function restore(file: File) {
  const ids = (x: unknown) => Array.isArray(x) && x.every((y) => typeof y?.id === "string");
  const maybe = (x: unknown) => x === undefined || ids(x);
  try {
    // Only ever read as data (JSON.parse runs nothing, React escapes text), so the risk is size: a huge file
    // would hang the app. Real exports are a few MB even for big libraries.
    if (!/\.json$/i.test(file.name) || file.size > 50e6) throw 0;
    const { liked, saved, playlists, followed, folders, pinned, hidden, blocked, lyrics } = JSON.parse(await file.text());
    const names = (x: unknown) => x === undefined || (Array.isArray(x) && x.every((y) => typeof y?.name === "string"));
    const keys = pinned === undefined || (Array.isArray(pinned) && pinned.every((k: unknown) => typeof k === "string"));
    if (!ids(liked) || !ids(saved) || !ids(playlists) || !playlists.every((p: { tracks: unknown }) => ids(p.tracks)) || !maybe(followed) || !maybe(folders) || !maybe(hidden) || !names(blocked) || !keys) throw 0;
    restoreLibrary({ liked, saved, playlists, ...(followed && { followed }), ...(folders && { folders }), ...(pinned && { pinned }), ...(hidden && { hidden }), ...(blocked && { blocked }) });
    // A full export (Settings → Account) has your lyrics too: added to what's here.
    if (lyrics && typeof lyrics === "object" && Object.values(lyrics).every((m) => typeof (m as { text?: unknown })?.text === "string")) useMine.setState((s) => ({ songs: { ...s.songs, ...lyrics } }));
    return true;
  } catch {
    notify({ text: "Couldn’t Restore", detail: `${file.name} isn’t a Mixtape library export` });
    return false;
  }
}

// In the Design Language's order. tint is the palette colour of the icon's chip (About's is grey); find: extra words the search matches.
const PANES: { id: string; tint: string; label: string; icon: LucideIcon; about: string; find: string; view: () => ReactNode }[] = [
  { id: "account", tint: "lilac", label: "Account", icon: UserRound, about: "Your profile, sync and public playlists.", find: "sign in sync profile public delete export", view: AccountPane },
  { id: "appearance", tint: "butter", label: "Appearance", icon: Sun, about: "Theme, colour, size and the menu bar player.", find: "theme dark light colour color accent artwork motion zoom size reset menu bar player lyrics icon", view: Appearance },
  { id: "playback", tint: "lime", label: "Playback", icon: Play, about: "What plays next, and when.", find: "autoplay queue resume startup crossfade headphones device speed", view: Playback },
  { id: "audio", tint: "bubblegum", label: "Audio", icon: SlidersHorizontal, about: "Streaming quality, volume and the equalizer.", find: "quality data saver fetch ahead prefetch preload browsing hover normalise normalize loudness eq equalizer bass treble", view: AudioPane },
  { id: "lyrics", tint: "lilac", label: "Lyrics", icon: MicVocal, about: "Where lyrics come from and how they move.", find: "translate romanise word by word sources player bar", view: LyricsPane },
  { id: "library", tint: "sky", label: "Library", icon: ListMusic, about: "Importing, exporting and what you’ve hidden.", find: "import export restore spotify csv local files folders hidden blocked artists", view: LibraryPane },
  { id: "storage", tint: "cobalt", label: "Storage", icon: HardDrive, about: "What’s kept on this computer, and the room it takes.", find: "cache downloads offline space clear lyrics size disk", view: Storage },
  { id: "privacy", tint: "bubblegum", label: "Privacy", icon: Shield, about: "Your listening history, and what’s kept.", find: "private session history wrapped clear crash reports", view: Privacy },
  { id: "linked", tint: "lime", label: "Linked Accounts", icon: Link2, about: "Spotify, YouTube Music, scrobbling and your Discord status.", find: "spotify youtube music google sync plays history last.fm lastfm listenbrainz discord scrobble", view: LinkedAccountsPane },
  ...(canHaveFiles ? [{ id: "startup", tint: "butter", label: "Startup", icon: Power, about: "Opening at login, and the menu bar or tray.", find: "login tray menu bar background close window size position remember reopen", view: Startup }] : []),
  { id: "shortcuts", tint: "tomato", label: "Shortcuts", icon: Command, about: "Keyboard shortcuts, and changing them.", find: "keys keyboard hotkeys", view: Shortcuts },
  { id: "about", tint: "", label: "About", icon: Info, about: "The version, and what it’s built on.", find: "version licences licenses welcome github updates", view: About },
  { id: "danger", tint: "tomato", label: "Danger Zone", icon: TriangleAlert, about: "Starting over, in part or in full. Everything asks first.", find: "reset defaults delete playlists clear library history wipe", view: DangerZone },
];
const matching = (q: string) => PANES.filter((p) => !q || `${p.label} ${p.about} ${p.find}`.toLowerCase().includes(q));

const btn = "press flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold disabled:opacity-50";
export const solid = `${btn} bg-ink text-paper`;
export const quiet = `${btn} bg-ink/[0.07] hover:bg-ink/[0.12]`;

// What the settings search is looking for, so a row it names lights up.
const Looking = createContext("");

// Mixtape's layout: the categories down a column of their own under the search, and one pane at a time
// beside them. Searching swaps the categories for the panes that match; picking one opens it with the
// matching rows lit for a few seconds. Opened at a pane (Edit Profile opens Account), it starts there.
export function Settings() {
  const pane = useStore((s) => s.pane);
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: one page under "Your Settings", the sections as words beside it (index.css .ns-sets)
  const [now, setNow] = useState(pane ?? "appearance");
  const [q, setQ] = useState("");
  const [lit, setLit] = useState(""); // what a search opened the pane for
  const page = useRef<HTMLDivElement>(null);
  const fade = useRef(0);
  const find = q.trim().toLowerCase();
  const shown = matching(find);
  const go = (id: string, light = "") => {
    setNow(id);
    setLit(light);
    clearTimeout(fade.current);
    if (light) fade.current = window.setTimeout(() => setLit(""), 3000);
    page.current?.scrollTo({ top: 0 });
  };
  const pick = (id: string) => (go(id, find), setQ(""));
  useEffect(() => void (pane && (go(pane), useStore.setState({ pane: undefined }))), [pane]);
  const { id, label, about, view: View } = PANES.find((p) => p.id === now) ?? PANES[0];
  // Solid palette colour with a black glyph; About's is grey with an ink one.
  const chip = (p: (typeof PANES)[number]) => (
    <span aria-hidden className={`grid size-[22px] shrink-0 place-items-center rounded-[6px] ${p.tint ? "text-on-colour" : "bg-ink/[0.12] text-ink"}`} style={p.tint ? { background: `var(--color-${p.tint})` } : undefined}><p.icon size={13} strokeWidth={2.25} /></span>
  );
  const nav = (
      <nav aria-label="Settings" className={ns ? "ns-setnav" : "flex w-[220px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-ink/[0.08] p-3 pt-16 @max-2xl:w-48"}>
        <label className={ns ? "ns-setfind" : "mb-2 flex h-8 shrink-0 items-center gap-2 rounded-full bg-ink/[0.07] px-2.5 text-muted transition-colors hover:bg-ink/[0.1] focus-within:bg-ink/[0.1]"}>
          <SearchIcon size={14} aria-hidden />
          <input
            data-find
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => (e.key === "Escape" && q ? (e.stopPropagation(), setQ("")) : e.key === "Enter" && shown[0] && find && pick(shown[0].id))}
            placeholder="Search Settings" autoComplete="off"
            aria-label="Search Settings"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted"
          />
          {q && <button onClick={() => setQ("")} aria-label="Clear Search" className="press -mr-1 grid size-5 place-items-center rounded-full hover:bg-ink/[0.1] hover:text-ink"><X size={12} /></button>}
        </label>
        {!find ? (
          PANES.map((p, i) => ns ? (
            <button key={p.id} onClick={() => go(p.id)} aria-current={now === p.id ? "page" : undefined} className={now === p.id ? "on" : p.id === "danger" ? "dz" : ""}><i aria-hidden>{String(i + 1).padStart(2, "0")}</i>{p.label}</button>
          ) : (
            <button key={p.id} onClick={() => go(p.id)} aria-current={now === p.id ? "page" : undefined} className={`flex h-8 w-full shrink-0 items-center gap-2.5 rounded-lg px-2 text-left text-[14px] transition-colors duration-100 ${now === p.id ? "bg-ink/[0.07] font-semibold" : "hover:bg-ink/[0.04]"}`}>
              {chip(p)} <span className="truncate">{p.label}</span>
            </button>
          ))
        ) : shown.length ? (
          shown.map((p) => (
            <button key={p.id} onClick={() => pick(p.id)} className="flex w-full shrink-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors duration-100 hover:bg-ink/[0.04]">
              {!ns && chip(p)}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px]">{p.label}</span>
                <span className="block truncate text-[11px] text-muted">{p.about}</span>
              </span>
              <ChevronRight size={14} aria-hidden className="shrink-0 text-muted" />
            </button>
          ))
        ) : (
          <p className="px-2 pt-2 text-[13px] text-muted">Nothing found for “{q.trim()}”.</p>
        )}
      </nav>
  );
  const body = (
        <Looking value={find || lit}>
          <section key={id} aria-labelledby="settings-pane" className={`sys animate-enter ${ns ? "ns-pane" : "max-w-2xl px-8 pt-8 pb-24 @max-2xl:px-6"}`}>
            <h2 id="settings-pane" className={ns ? "text-display" : "font-sans text-[28px] font-extrabold tracking-[-0.02em]"}>{label}{ns && <sup className="ns-count">{String(PANES.findIndex((p) => p.id === id) + 1).padStart(2, "0")}</sup>}</h2>
            <p className="mt-0.5 mb-6 text-[13px] text-muted">{about}</p>
            <View />
          </section>
        </Looking>
  );
  return ns ? (
    <div ref={page} className="ns-sets absolute inset-0 overflow-y-auto animate-enter">
      <h1 className="text-display">Your <em>Settings</em></h1>
      <div>{nav}{body}</div>
    </div>
  ) : (
    <div className="absolute inset-0 flex animate-enter">
      {nav}
      <div ref={page} className="min-w-0 flex-1 overflow-y-auto">{body}</div>
    </div>
  );
}

// The account card: your name and picture over a drifting wall of your own covers, like the welcome (hello.tsx).
const card = "dark relative mb-[22px] overflow-hidden rounded-[18px] bg-[#0b0b0c] text-white [color-scheme:dark] [--color-ink:#fff] [--color-muted:rgb(255_255_255/0.55)] [--color-paper:#0b0b0c] shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)]";
const cardFade = <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-r from-[#0b0b0c] from-30% via-[#0b0b0c]/80 via-55% to-[#0b0b0c]/10" />;

// Your account: who you are, sync, what's public. Without one, signing in.
// Signing out always asks first, and says so when changes haven't synced yet, since signing out clears them.
const leave = (everywhere = false) => {
  const label = everywhere ? "Sign Out Everywhere" : "Sign Out", go = () => void signOut(everywhere).catch(report), all = everywhere ? " Every other computer, phone and browser signed in to it is signed out too." : "";
  void unsynced().then((left) => (left ? warn("Sign out before your changes sync?", label, go, `Your latest changes haven’t reached your account${navigator.onLine ? "" : " because you’re offline"}. They’re kept here and sync when you sign in again.${all}`) : warn(everywhere ? "Sign out everywhere?" : "Sign out of Mixtape?", label, go, `Your library stays in your account and on ${inApp ? "this computer" : "this browser"}, and comes back when you sign in again.${all}`))).catch(report);
};
const toAccount = () => (go("settings", true), useStore.setState({ pane: "account" }));
// Your picture at the top right of every page, as Spotify's: your profile, account, Settings and signing out.
export function ProfileButton() {
  const profile = useAccount((s) => s.profile), me = useAccount((s) => s.user?.id);
  const email = useAccount((s) => s.user?.email), priv = usePrivate((s) => s.on);
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: a flat disc tinted by the song, not a black blob (index.css .face)
  // Who you are on top, opening your profile (your @, or your email until you pick one), then your pages, then Sign Out on its own, each group set apart by a line.
  const who = (
    <div className="flex max-w-56 items-center gap-3">
      <Avatar profile={profile} className="size-10 text-[15px]" />
      <div className="min-w-0">
        <div className="truncate font-semibold">{profile?.name || "Your Account"}</div>
        {(profile?.handle || email) && <div className="truncate text-[13px] text-muted">{profile?.handle ? `@${profile.handle}` : email}</div>}
      </div>
    </div>
  );
  const line = { item: "Separator" as const };
  // As Spotify's: your History, a Private Session (ticked while on), help, and updates in the app, between Account and Settings.
  const more = () => [
    { text: "History", icon: HistoryIcon, action: () => open({ name: "history" }) },
    { text: "Private Session", icon: EyeOff, checked: usePrivate.getState().on, action: () => (usePrivate.setState((s) => ({ on: !s.on })), notify(usePrivate.getState().on ? { text: "Private Session On", detail: "Nothing you play is kept, for 6 hours or until Mixtape quits" } : { text: "Private Session Off" })) },
    { text: "Settings", icon: SettingsIcon, action: () => go("settings") },
    { text: "Support", icon: LifeBuoy, items: [{ text: "Report a Problem", icon: LifeBuoy, action: () => openLink("https://github.com/mikec-1/mixtape-desktop/issues") }, { text: "Send Feedback…", icon: MessageSquare, action: () => void import("./crash").then((c) => c.feedback()) }] },
    ...(canHaveFiles ? [{ text: "Check for Updates", icon: CloudDownload, action: () => void import("./update").then((u) => u.checkForUpdate()).then((text) => notify({ text }), () => notify({ text: "Couldn't check for updates. Try again later." })) }] : []),
  ];
  const menu = (e: React.MouseEvent<HTMLElement>) => pick(me ? [{ item: "Header", node: who, action: () => open({ name: "profile", id: me }) }, line, { text: "Friend Activity", icon: Users, checked: useSettings.getState().friends, action: () => useSettings.setState((s) => ({ friends: !s.friends, queue: false })) }, { text: "Find People…", icon: UserPlus, action: () => useStore.setState({ dialog: { kind: "people" } }) }, { text: useJam.getState().code ? "Open Jam" : "Start or Join a Jam…", icon: Radio, action: () => useStore.setState({ dialog: { kind: "jam" } }) }, line, { text: "Account", icon: UserCog, action: toAccount }, ...more(), line, { text: "Sign Out", icon: LogOut, action: leave }] : [{ text: "Sign In…", icon: LogIn, action: toAccount }, line, ...more()], e.currentTarget, true);
  // The website without an account: a Sign In pill where your picture goes, as Spotify's.
  if (!me && canSignIn && !inApp) return <button onClick={() => useAccount.setState({ out: true })} className={`press h-10 rounded-full bg-black/60 px-4 text-[14px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/75 ${ns ? "face" : ""}`}>Sign In</button>;
  return (
    <button onClick={menu} aria-label={profile?.name ? `${profile.name}: Profile and Account` : "Profile and Account"} title={profile?.name || "Account"} className={`press relative grid size-10 place-items-center rounded-full ${ns ? (me ? "" : "face") : "bg-black/60 backdrop-blur-md transition-colors hover:bg-black/75"}`}>
      {me ? <Avatar profile={profile} className={ns ? "size-10 text-[16px]" : "size-[34px] text-[14px]"} /> : <UserRound size={ns ? 19 : 20} className={ns ? "" : "text-white"} />}
      {/* While a Private Session is on, as Spotify's: a badge on your picture, there on every page. */}
      {priv && <span className="absolute -right-0.5 -bottom-0.5 grid size-[18px] place-items-center rounded-full bg-[#0b0b0c] text-white ring-2 ring-paper"><EyeOff size={11} strokeWidth={2.5} /></span>}
    </button>
  );
}
function AccountPane() {
  const { user, profile, state: now, synced, error } = useAccount();
  // A quick sync on its own (most are, and coming back to the app starts one) shows nothing: "Syncing…" only once one runs past 400ms.
  // Sync Now shows it at once. Either way it stays 800ms after, so it never flashes up for a split second.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (now === "syncing" && !slow) { const t = setTimeout(() => setSlow(true), 400); return () => clearTimeout(t); }
    if (now !== "syncing" && slow) { const t = setTimeout(() => setSlow(false), 800); return () => clearTimeout(t); }
  }, [now, slow]);
  const state = slow ? "syncing" : now === "syncing" ? "idle" : now;
  const online = useOnline();
  const playlists = useLibrary((s) => s.playlists), liked = useLibrary((s) => s.liked);
  const mine = useMemo(() => [...new Set([...playlists.flatMap((p) => p.tracks), ...liked].map((t) => t.thumb).filter(Boolean))].slice(0, 60).map((u) => art(u, 200)!), [playlists, liked]);
  const picture = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState<Crop>(), cropPicture = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => setProfile({ avatar }) });
  const choosePicture = () => pickImage(picture.current, cropPicture);
  const [naming, setNaming] = useState<string>(); // the name while you change it: Enter or clicking away saves it, Esc puts it back
  const keepName = useRef(false); // Esc: the blur that follows doesn't save
  const saveName = () => (!keepName.current && naming?.trim() && naming.trim() !== profile?.name && setProfile({ name: naming.trim() }), (keepName.current = false), setNaming(undefined));
  if (!canSignIn) return <Group footer="Accounts aren’t set up in this copy of Mixtape, so your library stays on this computer. Everything works without one. Download Your Data is in Privacy." />;
  if (!user)
    return (
      <>
        <div className={`${card} h-[220px]`}>
          <Wall mine={mine} />
          {cardFade}
          <div className="relative flex h-full max-w-[340px] flex-col justify-end p-7">
            <h2 className="font-sans text-[40px] leading-[0.9] font-black tracking-[-0.05em]">Your music, everywhere.</h2>
            <p className="mt-3 text-[13px] text-white/60">Your library, playlists and lyrics, the same on every computer. Everything works without an account too.</p>
          </div>
        </div>
        <SignIn />
      </>
    );
  const status = !online ? "You’re offline. Changes sync when you’re back." : state === "syncing" ? "Syncing…" : state === "error" ? `Couldn’t sync: ${error}` : synced ? `Up to date. Last synced ${ago(synced).toLowerCase()}` : "Not synced yet";
  const dot = !online ? "bg-muted" : state === "syncing" ? "animate-pulse bg-accent" : state === "error" ? "bg-tomato-ink" : "bg-[#30d158]";
  const shared = playlists.filter((p) => p.public).length;
  return (
    <>
      <div className={card}>
        <Wall mine={mine} />
        {cardFade}
        <button onClick={() => leave()} className="press absolute top-4 right-4 z-10 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white/70 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white"><LogOut size={13} />Sign Out</button>
        <div className="relative max-w-[400px] p-7">
          <div className="flex items-center gap-5">
            <button
              onClick={() => (profile?.avatar ? popup([{ text: "Choose Picture…", icon: ImagePlus, action: choosePicture }, { text: "Remove Picture", icon: ImageOff, action: () => warn("Remove your picture?", "Remove", () => setProfile({ avatar: undefined })) }]) : choosePicture())}
              aria-label="Change Picture"
              title="Change Picture"
              className="press group/avatar relative shrink-0 rounded-full shadow-[0_10px_30px_-8px_rgb(0_0_0/0.8)]"
            >
              <Avatar profile={profile} className="size-[84px] text-4xl" />
              <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100"><ImagePlus size={22} /></span>
            </button>
            <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && cropPicture(e.target.files[0]), (e.target.value = ""))} />
            {crop && <Cropper {...crop} onClose={() => setCrop(undefined)} />}
            <div className="min-w-0 flex-1">
              {/* Your name, with a pencil beside it that says it can change. Clicking either makes it a field. */}
              {naming === undefined ? (
                <button onClick={() => setNaming(profile?.name ?? "")} title="Change Name" className="group/name -ml-1.5 flex max-w-full items-center gap-2 rounded-lg px-1.5 text-left">
                  <span className={`truncate font-sans text-[34px] leading-[1.1] font-black tracking-[-0.05em] ${profile?.name ? "" : "text-white/40"}`}>{profile?.name || "Add Your Name"}</span>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-white/70 transition-colors group-hover/name:bg-white/20 group-hover/name:text-white"><Pencil size={13} strokeWidth={2.25} /></span>
                </button>
              ) : (
                <input autoFocus onFocus={(e) => e.target.select()} value={naming} onChange={(e) => setNaming(e.target.value)} onBlur={saveName} onKeyDown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && (e.stopPropagation(), (keepName.current = true), e.currentTarget.blur()))} maxLength={40} placeholder="Your name" aria-label="Your name" name="profile-name" autoComplete="off" className="-ml-1.5 w-full rounded-lg bg-white/[0.08] px-1.5 font-sans text-[34px] leading-[1.1] font-black tracking-[-0.05em] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25)] outline-none placeholder:text-white/40" />
              )}
              {/* A long email goes onto its own line rather than being cut off, and the dot between them, hanging off its left edge, is clipped away there. */}
              <p className="flex flex-wrap overflow-hidden text-[13px] text-white/60">{profile?.handle && <span className="mr-4">@{profile.handle}</span>}<span className={`min-w-0 [overflow-wrap:anywhere] ${profile?.handle ? "relative -ml-4 pl-4 before:absolute before:left-0 before:w-4 before:text-center before:content-['·']" : ""}`}>{user.email}</span></p>
            </div>
          </div>
          <p className="mt-5 flex gap-4 text-[13px] text-white/60 tabular-nums">
            <span><b className="font-bold text-white">{liked.length.toLocaleString()}</b> liked</span>
            <span><b className="font-bold text-white">{playlists.length}</b> {playlists.length === 1 ? "playlist" : "playlists"}</span>
            <span><b className="font-bold text-white">{shared}</b> public</span>
          </p>
          <div className="mt-4 flex items-center gap-4">
            <button onClick={() => open({ name: "profile", id: user.id })} className="press h-9 rounded-full bg-white px-5 text-[13px] font-bold text-black">View Profile</button>
            <button onClick={() => copyLink(profileLink())} className="press flex items-center gap-1.5 text-[13px] font-semibold text-white/70 hover:text-white"><Link size={14} />Copy Link</button>
          </div>
        </div>
      </div>
      <Group>
        <HandleRow />
        <Row icon={Cloud} label="Library Sync" detail={<span className="flex items-center gap-1.5"><span className={`size-1.5 shrink-0 rounded-full ${dot}`} />{status}</span>}><button onClick={() => (setSlow(true), void syncNow())} disabled={slow || !online} className={inline}>Sync Now</button></Row>
      </Group>
      <SignInGroup />
      <PublicPlaylists />
      <Group footer="Each account keeps its own library on this computer, so switching between them is instant. Download Your Data is in Privacy.">
        <Action kind="plain" icon={LogOut} label="Sign Out" detail={`Signed in as ${profile?.handle ? `@${profile.handle}` : user.email}`} onClick={() => leave()} />
        <Action kind="plain" icon={LogOut} label="Sign Out Everywhere" detail="Every computer, phone and browser signed in to this account" onClick={() => leave(true)} />
        <Action kind="danger" icon={UserX} label="Delete Account…" onClick={askDeleteAccount} />
      </Group>
    </>
  );
}

// How you sign in: your email and password, changed here, and the services you sign in with. A new email
// takes once you open the link sent to it; a new password may need a code from your inbox first.
function SignInGroup() {
  const email = useAccount((s) => s.user?.email);
  const [edit, setEdit] = useState<"email" | "password">();
  const [value, setValue] = useState(""), [code, setCode] = useState<string>(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [asked, setAsked] = useState(0); // looks again after an email change, for the one waiting to be confirmed
  const { data: user } = useAsync(() => me(), [email, asked]);
  const providers = user?.app_metadata.providers ?? [];
  const password = providers.includes("email");
  const others = providers.filter((p) => p !== "email").map((p) => p[0].toUpperCase() + p.slice(1));
  const start = (what: typeof edit) => (setEdit(what), setValue(""), setCode(undefined), setError(""));
  const run = (work: () => Promise<unknown>) => (setBusy(true), setError(""), work().catch((e) => setError(say(e))).finally(() => setBusy(false)));
  const save = () =>
    edit === "email"
      ? run(() => changeEmail(value.trim()).then(() => (start(undefined), setAsked((a) => a + 1), notify({ text: "Check Your Email", detail: `Open the link sent to ${value.trim()} to finish` }))))
      : run(() => changePassword(value, code).then((r) => (r === "code" ? setCode("") : (start(undefined), notify({ text: password ? "Password Changed" : "Password Added", detail: "Use it next time you sign in" })))));
  const ok = !busy && (edit === "email" ? /\S+@\S+\.\S+/.test(value) && value.trim() !== email : value.length >= 8 && (code === undefined || code.length >= 6));
  const editor = edit && (
    <form key="edit" onSubmit={(e) => (e.preventDefault(), ok && save())} className="animate-enter py-3">
      <div className="flex items-center gap-2">
        {code === undefined ? (
          edit === "email"
            ? <input autoFocus type="email" value={value} onChange={(e) => setValue(e.target.value)} placeholder="New email" aria-label="New email" name="new-email" autoComplete="email" className={`${field} min-w-0 flex-1`} />
            : <input autoFocus type="password" value={value} onChange={(e) => setValue(e.target.value)} placeholder="New password, 8 characters or more" aria-label="New password" name="new-password" autoComplete="new-password" className={`${field} min-w-0 flex-1`} />
        ) : (
          <input autoFocus inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="Code from your email" aria-label="Code from your email" name="one-time-code" autoComplete="one-time-code" className={`${field} min-w-0 flex-1 tracking-[0.2em]`} />
        )}
        <button type="button" onClick={() => start(undefined)} className={inline}>Cancel</button>
        <button disabled={!ok} className={commit}>{busy ? "Saving…" : edit === "email" ? "Send Link" : code === undefined ? "Save" : "Confirm"}</button>
      </div>
      <p className={`mt-1.5 pl-0.5 text-xs ${error ? "text-tomato-ink" : "text-muted"}`}>{error || (code !== undefined ? `For your security, enter the code we just sent to ${email}.` : edit === "email" ? "We’ll send a link to the new address. Your email changes once you open it." : "You’ll stay signed in here.")}</p>
    </form>
  );
  return (
    <Group title="Sign-in & Security">
      <Row icon={Mail} label="Email" detail={user?.new_email ? `Waiting for you to confirm ${user.new_email}` : email}>{edit !== "email" && <button onClick={() => start("email")} className={inline}>Change</button>}</Row>
      {edit === "email" && editor}
      <Row icon={KeyRound} label="Password" detail={password ? "For signing in with your email" : `You sign in with ${others.join(" or ") || "a link"}. Add one to sign in with your email too`}>{edit !== "password" && <button onClick={() => start("password")} className={inline}>{password ? "Change" : "Add"}</button>}</Row>
      {edit === "password" && editor}
      {others.length > 0 && <Row icon={ShieldCheck} label="Signed In With" detail="The accounts you can sign in to Mixtape with"><span className={shown}>{[...others, ...(password ? ["Email"] : [])].join(", ")}</span></Row>}
    </Group>
  );
}

const askDeleteAccount = () => useStore.setState({ dialog: { kind: "delete" } });

// Which playlists are public, as covers: click one to share it or make it private again. Right-click a public one for its link.
function PublicPlaylists() {
  const playlists = useLibrary((s) => s.playlists);
  const [open, setOpen] = useState(false);
  const shared = playlists.filter((p) => p.public);
  if (!playlists.length) return <Group title="Public Playlists" footer="Playlists you make show here, to share when you like." />;
  return (
    <Group title="Public Playlists" footer="Anyone with a public playlist’s link can play it, and it shows on your profile. A playlist’s ••• menu does this too.">
      <Row
        lead={
          <span className="flex shrink-0 -space-x-4">
            {shared.length ? shared.slice(0, 3).map((p) => <span key={p.id} className="block size-8 overflow-hidden rounded-md shadow-[0_0_0_2px_var(--color-paper)]"><PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} small /></span>) : <span className="grid size-8 place-items-center rounded-md bg-ink/[0.07] text-muted"><Globe size={15} /></span>}
          </span>
        }
        label={shared.length ? `${shared.length} of ${playlists.length} public` : "All private"}
        detail={shared.length ? shared.map((p) => p.name).join(", ") : "Only you can see your playlists"}
      >
        <button onClick={() => setOpen(!open)} aria-expanded={open} className={inline}>{open ? "Done" : "Choose"}</button>
      </Row>
      {open && (
        <div className="grid animate-enter grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-x-3 gap-y-4 py-4">
          {playlists.map((p) => (
            <button key={p.id} onClick={() => setPublic(p.id, !p.public)} onContextMenu={(e) => p.public && (e.preventDefault(), popup([{ text: "Copy Link", icon: Link, action: () => copyLink(playlistLink(p.id)) }]))} aria-pressed={!!p.public} title={p.public ? "Public. Click to make private" : "Private. Click to make public"} className="press group/pl min-w-0 text-left">
              <span className={`relative block aspect-square overflow-hidden rounded-lg transition-[opacity,box-shadow] duration-200 ${p.public ? "shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-accent)]" : "opacity-55 group-hover/pl:opacity-90"}`}>
                <PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} small />
                {p.public && <span className="absolute right-1.5 bottom-1.5 grid size-5 animate-enter place-items-center rounded-full bg-accent text-on-colour"><Globe size={12} strokeWidth={2.5} /></span>}
              </span>
              <span className="mt-1.5 block truncate text-xs font-medium">{p.name}</span>
              <span className="block text-[11px] text-muted">{p.public ? "Public" : "Private"}</span>
            </button>
          ))}
        </div>
      )}
    </Group>
  );
}

// Your @, changed here once you have an account (the website asks for it when you make one). Saved with
// the button, not as you type: each one you try is checked, and the last one you saved stays yours till then.
function HandleRow() {
  const mine = useAccount((s) => s.profile?.handle ?? "");
  const [handle, setHandle] = useState(mine);
  useEffect(() => setHandle(mine), [mine]);
  const changed = handle !== mine;
  const free = useFree(changed ? handle : "");
  const [busy, setBusy] = useState(false);
  const ok = changed && handle.length >= 3 && free !== false && !busy;
  const save = () => (setBusy(true), claimHandle(handle).then(() => notify({ text: "Username Saved", detail: `You’re @${handle}` }), report).finally(() => setBusy(false)));
  const detail = !changed ? (mine ? "Shows on your profile, next to your name" : "Pick one to show on your profile") : handle.length < 3 ? "At least 3 letters or numbers" : free === false ? <span className="text-tomato-ink">Someone already has that one</span> : free ? "It’s yours" : "Checking…";
  return (
    <Row icon={AtSign} label="Username" detail={detail}>
      <span className="relative">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[13px] text-muted">@</span>
        <input value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} onKeyDown={(e) => e.key === "Enter" && ok && save()} placeholder="username" aria-label="Username" name="username" autoComplete="off" spellCheck={false} className={`${field} w-40 pl-6`} />
      </span>
      {changed && <button onClick={save} disabled={!ok} className={commit}>{busy ? "Saving…" : "Save"}</button>}
    </Row>
  );
}

// Each service's own mark in currentColor (simple-icons; YouTube Music's ring and play drawn here), so it can sit on
// its tile or fade into the card behind it. ListenBrainz has none there, so it gets lucide's ear.
const SPOTIFY = "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z";
const YTM = "M12 5.4a6.6 6.6 0 1 1 0 13.2 6.6 6.6 0 0 1 0-13.2Zm0 1.2a5.4 5.4 0 1 0 0 10.8 5.4 5.4 0 0 0 0-10.8ZM10.1 8.9v6.2l5.3-3.1Z";
const LASTFM = "M10.584 17.21l-.88-2.392s-1.43 1.594-3.573 1.594c-1.897 0-3.244-1.649-3.244-4.288 0-3.382 1.704-4.591 3.381-4.591 2.42 0 3.189 1.567 3.849 3.574l.88 2.749c.88 2.666 2.529 4.81 7.285 4.81 3.409 0 5.718-1.044 5.718-3.793 0-2.227-1.265-3.381-3.63-3.931l-1.758-.385c-1.21-.275-1.567-.77-1.567-1.595 0-.934.742-1.484 1.952-1.484 1.32 0 2.034.495 2.144 1.677l2.749-.33c-.22-2.474-1.924-3.492-4.729-3.492-2.474 0-4.893.935-4.893 3.932 0 1.87.907 3.051 3.189 3.601l1.87.44c1.402.33 1.869.907 1.869 1.704 0 1.017-.99 1.43-2.86 1.43-2.776 0-3.93-1.457-4.59-3.464l-.907-2.75c-1.155-3.573-2.997-4.893-6.653-4.893C2.144 5.333 0 7.89 0 12.233c0 4.18 2.144 6.434 5.993 6.434 3.106 0 4.591-1.457 4.591-1.457z";
const DISCORD = "M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z";
const Glyph = ({ d, className }: { d: string; className?: string }) => <svg viewBox="0 0 24 24" aria-hidden className={className}><path d={d} fill="currentColor" fillRule="evenodd" /></svg>;
// A service's app-icon tile: its mark on its own colour, like the icon on your dock.
const BrandTile = ({ bg, fg = "#fff", size, children }: { bg: string; fg?: string; size: number; children: ReactNode }) => <span aria-hidden style={{ background: bg, color: fg, width: size, height: size }} className="grid shrink-0 place-items-center rounded-[26%]">{children}</span>;
const big = "press inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold transition-opacity hover:opacity-85 disabled:opacity-50";
const offKey = "press inline-flex h-9 shrink-0 items-center rounded-full px-3 text-[14px] font-semibold text-muted transition-colors hover:text-ink";
// A quick fade when a card swaps what it shows; none with Reduce Motion on.
const fadeIn = "swap animate-[fade_200ms_var(--ease-out)_both]";
// The scrobbling cards' controls, as round as the big buttons above them.
const toPill = (s: string) => s.replace("rounded-[7px]", "rounded-full");

// What comes over, each with the icon it has in the sidebar, so you can see where it lands.
const LANDS: Record<string, LucideIcon> = { "Liked Songs": Heart, Playlists: ListMusic, Albums: Disc3, Artists: MicVocal, "Your Plays": Clock, "Recent Plays": Clock };

// A service that brings your library in gets a whole card: tinted in its colour with its mark cropped large in the
// corner, its name in display type, whether you're in, what comes over, and one big button in its colour.
// who: the account you're signed in as, its picture (or initial) with the green connected dot, name and handle, in place of the status line.
type Who = { name: string; sub?: string; photo?: string };
function Service({ brand, tile, mark, name, live, status, who, brings, footer, children, more }: { brand: string; tile: ReactNode; mark: ReactNode; name: string; live: boolean; status: ReactNode; who?: Who; brings: string[]; footer: ReactNode; children: ReactNode; more?: ReactNode }) {
  return (
    <section style={{ "--b": brand } as CSSProperties} className="relative mb-3 overflow-hidden rounded-[18px] bg-[color-mix(in_oklab,var(--b)_10%,var(--color-paper))] [--color-muted:light-dark(#636368,#98989d)] px-6 pt-6 pb-5 shadow-[inset_0_0_0_0.5px_rgb(128_128_128/0.3)]">
      <span aria-hidden className="pointer-events-none absolute -top-14 -right-14 size-64 text-(--b) opacity-[0.13] [&>svg]:size-full">{mark}</span>
      <div className="relative">
        {tile}
        <h4 className="mt-5 font-display text-[44px] leading-[0.9] font-extrabold tracking-[-0.03em] [font-stretch:87.5%]">{name}</h4>
        {live && who ? (
          <div key="who" className={`mt-4 flex items-center gap-3 ${fadeIn}`}>
            <span className="relative shrink-0">
              {who.photo ? <img src={who.photo} alt="" referrerPolicy="no-referrer" className="size-11 rounded-full object-cover shadow-[inset_0_0_0_0.5px_rgb(128_128_128/0.3)]" /> : <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--b)/20 text-[17px] font-semibold">{[...who.name][0]?.toUpperCase()}</span>}
              <span title="Connected" className="absolute right-0 bottom-0 size-3 rounded-full bg-[#30d158] ring-2 ring-[color-mix(in_oklab,var(--b)_10%,var(--color-paper))]" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight">{who.name}</div>
              <div className="truncate text-[13px] text-muted">{who.sub ?? status}</div>
            </div>
          </div>
        ) : <p key={`s${live}`} className={`mt-2.5 flex items-center gap-1.5 text-[13px] text-muted ${fadeIn}`}>{live && <span className="size-1.5 rounded-full bg-[#30d158]" />}{status}</p>}
        <ul aria-label="What comes over" className="mt-4 flex flex-wrap gap-x-4 gap-y-2">{brings.map((b) => { const I = LANDS[b]; return <li key={b} className="flex items-center gap-1.5 text-[13px] font-semibold text-ink/80"><I size={15} aria-hidden className="text-(--b)" />{b}</li>; })}</ul>
        <div key={`c${live}`} className={`mt-5 flex flex-wrap items-center gap-1 ${fadeIn}`}>{children}</div>
        <p key={`f${live}`} className={`mt-2.5 max-w-md text-xs leading-relaxed text-pretty text-muted ${fadeIn}`}>{footer}</p>
      </div>
      {more && <div className={`relative mt-4 -mb-1 border-t border-ink/[0.08] ${fadeIn}`}>{more}</div>}
    </section>
  );
}

// Scrobbling and your Discord status: a smaller card each, its tile, name and status, and its control at the end.
// Signing in or out swaps the status and buttons with a quick fade (step names the state, so typing doesn't refade).
function Hookup({ brand, tile, name, status, step, children, below }: { brand: string; tile: ReactNode; name: string; status: ReactNode; step?: string; children: ReactNode; below?: ReactNode }) {
  return (
    <section style={{ "--b": brand } as CSSProperties} className="mb-2.5 rounded-[14px] bg-[color-mix(in_oklab,var(--b)_6%,var(--color-paper))] [--color-muted:light-dark(#636368,#98989d)] p-4 shadow-[inset_0_0_0_0.5px_rgb(128_128_128/0.3)]">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        {tile}
        <div className="min-w-40 flex-1">
          <h4 className="text-[16px] font-semibold tracking-tight">{name}</h4>
          <p key={step} className={`mt-0.5 text-xs leading-snug text-muted ${step ? fadeIn : ""}`}>{status}</p>
        </div>
        <div key={step} className={`flex items-center gap-1.5 ${step ? fadeIn : ""}`}>{children}</div>
      </div>
      {below}
    </section>
  );
}

// Every service you sign in to: Spotify (import and plays into History), YouTube Music (import, on the desktop app),
// scrobbling to Last.fm (sign in on its site, then come back) or ListenBrainz (paste a token), and Discord. Apple
// Music and Deezer import from a link or a file, with no sign-in, so they stay in Settings → Library.
function LinkedAccountsPane() {
  const { listenBrainzToken, lastfmSessionKey, lastfmUsername, discordRpc, history } = useSettings();
  const sp = useSpotify(), [spBusy, setSpBusy] = useState(false), ytm = useYtMusic((s) => !!(s.cookie || s.auth));
  const now = useStore((s) => s.queue[s.index]);
  const spSignIn = () => (setSpBusy(true), connect().catch(report).finally(() => setSpBusy(false)));
  const set = useSettings.setState;
  const [token, setToken] = useState("");
  const [lastfm, setLastfm] = useState<{ token?: string; busy?: boolean; error?: string }>({});
  const step = (run: () => Promise<string | undefined>) => {
    setLastfm((s) => ({ ...s, busy: true, error: undefined }));
    run().then((t) => setLastfm({ token: t }), (e) => setLastfm((s) => ({ token: s.token, error: e instanceof Error ? e.message : "Couldn’t reach Last.fm" })));
  };
  // While you're on Last.fm's page, ask every 3 s whether you've allowed Mixtape; it connects the moment you do.
  useEffect(() => {
    if (!lastfm.token || lastfmSessionKey) return;
    const t = lastfm.token, id = setInterval(() => lastfmAuthFinish(t).then((ok) => ok && setLastfm({}), (e) => (clearInterval(id), setLastfm({ error: e instanceof Error ? e.message : "Couldn’t reach Last.fm" }))), 3000);
    return () => clearInterval(id);
  }, [lastfm.token, lastfmSessionKey]);
  const linkBrainz = () => token && (set({ listenBrainzToken: token }), setToken(""), notify({ text: "Connected to ListenBrainz" }));
  // Who you're signed in as: Spotify's picture once for a sign-in from before it was kept, YouTube's each time.
  const [yt, setYt] = useState<YtWho>();
  useEffect(() => void (sp.name && sp.photo === undefined && whoAmI().catch(() => {})), [sp.name, sp.photo]);
  useEffect(() => { setYt(undefined); if (ytm) void ytWho().then(setYt, (e) => console.warn("ytWho:", e)); }, [ytm]);
  return (
    <>
      <h3 className="mb-2 pl-1 text-[15px] font-semibold tracking-tight">Bring Your Library</h3>
      <Service brand="#1ed760" name="Spotify" live={!!sp.name} status={sp.name ? `Signed in as ${sp.name}` : "Not connected"} who={sp.name ? { name: sp.name, sub: sp.id && sp.id.length < 20 && sp.id !== sp.name ? `@${sp.id}` : "Signed in to Spotify", photo: sp.photo || undefined } : undefined} brings={["Liked Songs", "Playlists", "Albums", "Artists", "Your Plays"]}
        tile={<BrandTile bg="#000" fg="#1ed760" size={56}><Glyph d={SPOTIFY} className="size-9" /></BrandTile>} mark={<Glyph d={SPOTIFY} />}
        footer={sp.name ? "Signing out stops your plays coming in on every device. Nothing changes on Spotify." : "Sign in to import your library and bring your Spotify plays into History."}
        more={sp.name && <Toggle icon={HistoryIcon} label="Bring Plays Into History" detail={history ? "What you play on Spotify shows up in History" : "History is off in Settings"} on={!sp.paused && holds(HISTORY, sp.scope)} onChange={(on) => void syncPlays(on).catch(report)} />}>
        {sp.name ? (
          <>
            <button onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} className={`${big} bg-[#1ed760] text-black`}><Import size={16} aria-hidden />Import Library…</button>
            <button onClick={disconnect} className={offKey}>Sign Out</button>
          </>
        ) : (
          <button onClick={spSignIn} disabled={spBusy} className={`${big} bg-[#1ed760] text-black`}>{spBusy ? "Waiting for Spotify…" : "Connect Spotify"}</button>
        )}
      </Service>
      <Service brand="#ff0000" name="YouTube Music" live={ytm} status={ytm ? "Signed in with Google" : "Not connected"} who={yt && { name: yt.name, sub: yt.email ?? yt.handle, photo: yt.photo }} brings={["Liked Songs", "Playlists", "Recent Plays"]}
        tile={<BrandTile bg="#f00" size={56}><Glyph d={YTM} className="size-14" /></BrandTile>} mark={<Glyph d={YTM} className="scale-[1.7]" />} more={<YtSwitches on={ytm} />}
        footer={ytm ? `Your sign-in stays ${inApp ? "on this computer" : "in this browser, and only passes through Mixtape on its way to YouTube"}. Disconnecting changes nothing on YouTube Music.` : "Sign in with Google to import your liked songs, playlists and recent plays."}>
        {ytm ? <button onClick={() => void importYouTubeMusic()} className={`${big} bg-[#f00] text-white`}><Import size={16} aria-hidden />Import Library…</button> : <button onClick={() => useStore.setState({ dialog: { kind: "youtube" } })} className={`${big} bg-[#f00] text-white`}>Connect YouTube Music</button>}
        {ytm && <button onClick={() => { const out = () => useYtMusic.setState({ cookie: undefined, auth: undefined }); warn("Disconnect YouTube Music?", "Remove Music", () => (out(), dropImports("YouTube Music")), "Mixtape forgets your sign-in on this computer. Keep what you imported, or remove the playlists and liked songs it brought.", undefined, { label: "Keep Music", then: out }); }} className={offKey}>Disconnect</button>}
      </Service>
      <h3 className="mt-8 mb-2 pl-1 text-[15px] font-semibold tracking-tight">Scrobbling and Status</h3>
      <Hookup brand="#d51007" name="Last.fm" tile={<BrandTile bg="#d51007" size={40}><Glyph d={LASTFM} className="size-6" /></BrandTile>} step={lastfmSessionKey ? "in" : lastfm.token ? "allow" : "out"}
        status={lastfmSessionKey ? `Scrobbling as ${lastfmUsername}` : lastfm.error ?? (lastfm.token ? "Waiting for you to allow Mixtape on Last.fm…" : "Scrobble everything you play to your Last.fm profile")}>
        {lastfmSessionKey ? (
          <button onClick={lastfmSignOut} className={toPill(inline)}>Disconnect</button>
        ) : lastfm.token ? (
          <button onClick={() => setLastfm({})} className="press h-7 px-2 text-[13px] font-semibold text-muted transition-colors hover:text-ink">Cancel</button>
        ) : (
          <button onClick={() => step(lastfmAuthStart)} disabled={lastfm.busy} className={toPill(inline)}>Connect…</button>
        )}
      </Hookup>
      <Hookup brand="#353070" name="ListenBrainz" tile={<BrandTile bg="#353070" size={40}><Ear size={21} /></BrandTile>} step={listenBrainzToken ? "in" : "out"}
        status={listenBrainzToken ? "Scrobbling to ListenBrainz" : <>Paste your user token from <a href="https://listenbrainz.org/settings/" onClick={(e) => (e.preventDefault(), openLink("https://listenbrainz.org/settings/"))} className="font-semibold text-ink underline decoration-ink/30 underline-offset-2 transition-colors hover:decoration-ink">listenbrainz.org/settings</a></>}>
        {listenBrainzToken ? (
          <button onClick={() => warn("Disconnect ListenBrainz?", "Disconnect", () => set({ listenBrainzToken: "" }), "Mixtape stops scrobbling there. To come back, paste your token again.")} className={toPill(inline)}>Disconnect</button>
        ) : (
          <>
            <input type="text" autoComplete="off" data-1p-ignore data-lpignore="true" value={token} onChange={(e) => setToken(e.target.value.trim())} onKeyDown={(e) => e.key === "Enter" && linkBrainz()} placeholder="User token" aria-label="ListenBrainz user token" className={`${toPill(field)} w-40 [-webkit-text-security:disc]`} />
            <button onClick={linkBrainz} disabled={!token} className={toPill(commit)}>Connect</button>
          </>
        )}
      </Hookup>
      {canHaveFiles && (
        <Hookup brand="#5865f2" name="Discord" tile={<BrandTile bg="#5865f2" size={40}><Glyph d={DISCORD} className="size-[22px]" /></BrandTile>}
          status={discordRpc ? "The song you’re playing shows as your status" : "Show what you’re listening to as your Discord status"}
          below={discordRpc && now && (
            // What your friends see, as Discord shows it on your profile.
            <div className={`mt-3.5 flex items-center gap-3 rounded-[8px] bg-[#5865f2]/[0.08] p-2.5 ${fadeIn}`}>
              {now.thumb ? <img src={art(now.thumb, 96)} alt="" className="size-12 shrink-0 rounded-[5px] object-cover" /> : <span className="size-12 shrink-0 rounded-[5px] shadow-[inset_0_0_0_1px_rgb(128_128_128/0.3)]" />}
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-muted">Listening to Mixtape</div>
                <div className="truncate text-[13px] font-semibold">{now.title}</div>
                <div className="truncate text-xs text-muted">{now.artists.map((a) => a.name).join(", ")}</div>
              </div>
            </div>
          )}>
          <Switch label="Show What I’m Listening To" on={discordRpc} onChange={(on) => (set({ discordRpc: on }), on || clearDiscordRpc())} />
        </Hookup>
      )}
    </>
  );
}

function Appearance() {
  const { theme, artworkAccent, reduceMotion, glass, zoom, look = "classic" } = useSettings();
  const set = useSettings.setState;
  return (
    <>
      <Group title="Look" footer="Modern is Mixtape’s new look, still being built. Switch back any time.">
        <Looks label="Look" cols="grid-cols-2">
          <Look label="Classic" on={look !== "nonchalant"} onPick={() => set({ look: "classic" })} shape="aspect-[2/1]"><Specimen /></Look>
          <Look label="Modern" on={look === "nonchalant"} onPick={() => set({ look: "nonchalant" })} shape="aspect-[2/1]"><Specimen ns /></Look>
        </Looks>
      </Group>
      <Group title="Theme">
        <Looks label="Theme" cols="grid-cols-3">
          <Look label="System" on={theme === "system"} onPick={() => set({ theme: "system" })}><Mini scheme="light" /><div className="absolute inset-0 [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]"><Mini scheme="dark" /></div></Look>
          <Look label="Light" on={theme === "light"} onPick={() => set({ theme: "light" })}><Mini scheme="light" /></Look>
          <Look label="Dark" on={theme === "dark"} onPick={() => set({ theme: "dark" })}><Mini scheme="dark" /></Look>
        </Looks>
      </Group>
      <Group title="Accent Colour" footer="The accent colours Play, the playing song, and Shuffle and Repeat when they’re on. The logo stays orange either way.">
        <Looks label="Accent Colour" cols="grid-cols-2">
          <Look label="Mixtape Orange" on={!artworkAccent} onPick={() => set({ artworkAccent: false })}><Mini /></Look>
          <Look label="From Artwork" on={artworkAccent} onPick={() => set({ artworkAccent: true })}><Mini tint="var(--color-cobalt)" cover="linear-gradient(135deg, var(--color-sky), var(--color-cobalt))" /></Look>
        </Looks>
      </Group>
      {document.documentElement.classList.contains("mac") && look !== "nonchalant" && <Group title="Window" footer={`Solid keeps the whole window opaque. Glass lets your desktop show through the sidebar, queue and player bar, frosted.${canLiquid ? " Liquid Glass turns them into floating panes of macOS’s own glass." : ""}`}>
        <Looks label="Window" cols={canLiquid ? "grid-cols-3" : "grid-cols-2"}>
          <Look label="Solid" on={glass === false} onPick={() => set({ glass: false })}><Mini /></Look>
          <Look label="Glass" on={glass === true || glass === undefined} onPick={() => set({ glass: true })}><Mini glass /></Look>
          {canLiquid && <Look label="Liquid Glass" on={glass === "liquid"} onPick={() => set({ glass: "liquid" })}><Mini glass="liquid" /></Look>}
        </Looks>
      </Group>}
      <Group title="Interface">
        <Pick icon={WandSparkles} label="Reduce Motion" detail="Things fade instead of sliding. System follows your computer" value={reduceMotion} options={[["system", "System"], ["on", "On"], ["off", "Off"]]} onPick={(reduceMotion) => set({ reduceMotion })} />
        {canHaveFiles && <Choose icon={ZoomIn} label="Size" detail="Makes everything in the window bigger or smaller" value={String(zoomStep(zoom))} options={ZOOMS.map((z) => [String(z), `${Math.round(z * 100)}%`] as const)} onPick={(z) => set({ zoom: Number(z) })} />}
      </Group>
      {canHaveFiles && /Mac/.test(navigator.userAgent) && <MenuBarPlayer />}
    </>
  );
}

const fill = (v: number, min: number, max: number) => ({ "--p": `${((v - min) / (max - min)) * 100}%` }) as CSSProperties;

// Old Mixtape's settings, made for here: a small grey title, a card of rows, and a note under it.
function Group({ title, footer, children }: { title?: string; footer?: ReactNode; children?: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <section className="ns-grp mb-[22px]">
      {title && <h3 className="mb-2 pl-1 text-[15px] font-semibold tracking-tight">{title}</h3>}
      {rows.length > 0 && <div className="divide-y divide-ink/[0.08] rounded-[10px] bg-ink/[0.04] px-3.5 shadow-[0_0_0_0.5px_rgb(128_128_128/0.3)]">{rows}</div>}
      {footer && <p className="mt-1.5 max-w-xl pl-1 text-xs leading-relaxed text-muted">{footer}</p>}
    </section>
  );
}

type RowProps = { icon?: LucideIcon; lead?: ReactNode; label: string; detail?: ReactNode; tone?: string };
const shown = "text-[13px] text-muted tabular-nums"; // a value at the end of a row
// Settings' buttons and fields: small raised keys, white with a hairline edge and a faint shadow, sitting on the
// grey card like System Settings' and Linear's. Never an orange-tinted pill (the Design Language bans those, as
// it did on toasts). The one that commits is solid ink.
const raised = "bg-[color:light-dark(#fff,rgb(255_255_255/0.08))] shadow-[0_0_0_0.5px_rgb(128_128_128/0.4),0_1px_2px_rgb(0_0_0/0.08)]";
const inline = `press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-semibold text-ink ${raised} transition-colors hover:bg-[color:light-dark(#f5f5f5,rgb(255_255_255/0.13))] disabled:opacity-40`;
const commit = "press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] bg-ink px-2.5 text-[13px] font-semibold text-paper transition-opacity hover:opacity-85 disabled:opacity-30";
const field = "h-7 rounded-[7px] bg-[color:light-dark(#fff,rgb(0_0_0/0.25))] px-2.5 text-[13px] shadow-[inset_0_0_0_0.5px_rgb(128_128_128/0.5)] outline-none transition-shadow placeholder:text-muted focus:shadow-[inset_0_0_0_1px_var(--color-ink),0_0_0_3px_rgb(128_128_128/0.18)]";

// A grey glyph, the name with a line under it, and its control at the end. When the pane is too narrow
// for both, the control drops below the name instead of squeezing it to a word a line.
function Row({ icon: Icon, lead, label, detail, tone = "", children }: RowProps & { children?: ReactNode }) {
  const looking = useContext(Looking);
  return (
    <div className="ns-set flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
      {(Icon || lead) && <span aria-hidden className={`grid min-w-6 shrink-0 place-items-center ${tone || "text-muted"} ${lead ? "" : "ns-ic"}`}>{lead ?? (Icon && <Icon size={16} />)}</span>}
      <div className="ns-t min-w-32 flex-1">
        <div className={`truncate text-[14px] font-[500] transition-colors ${looking && label.toLowerCase().includes(looking) ? "text-brand-ink" : tone}`}>{label}</div>
        {detail && <div className="mt-px text-xs leading-snug text-muted">{detail}</div>}
      </div>
      {children}
    </div>
  );
}

// A row you click. As in old Mixtape, orange does something, red can't be taken back, and grey goes
// somewhere: a chevron to a page, an arrow to the web.
function Action({ kind = "action", go, onClick, disabled, children, ...row }: RowProps & { kind?: "action" | "plain" | "danger"; go?: "page" | "web"; onClick: () => void; disabled?: boolean; children?: ReactNode }) {
  const Go = go === "web" ? ArrowUpRight : ChevronRight;
  return (
    <button onClick={onClick} disabled={disabled} className="block w-full text-left transition-opacity duration-100 active:opacity-60 disabled:opacity-50">
      <Row {...row} tone={kind === "action" ? "text-brand-ink" : kind === "danger" ? "text-tomato-ink" : ""}>
        {children}
        {go && <Go size={15} aria-hidden className="text-muted" />}
      </Row>
    </button>
  );
}

// The YouTube Music card's switches: what your account does in Mixtape once connected, and before that, whether a
// song YouTube won't play without it asks you to connect.
function YtSwitches({ on }: { on: boolean }) {
  const p = useYtPrefs(), flip = (k: keyof typeof p) => (v: boolean) => useYtPrefs.setState({ [k]: v });
  // Going separate offers to take back what earlier imports brought; nothing goes without asking.
  const apart = (v: boolean) => {
    flip("separate")(v);
    const runs = useImports.getState().runs.filter((r) => r.from === "YouTube Music"), lists = useLibrary.getState().playlists.filter((x) => x.from === "YouTube Music").length, liked = new Set(runs.flatMap((r) => r.liked)).size;
    if (v && (lists || liked))
      warn("Keep Copies in Your Library Too?", "Remove Copies", () => dropImports("YouTube Music"), `Your YouTube Music library now shows on its own, under YouTube Music in Library. Earlier imports also copied ${[lists && plural(lists, "playlist"), liked && plural(liked, "liked song")].filter(Boolean).join(" and ")} into your Mixtape library. Keep them in both places, or remove the copies so they’re only under YouTube Music.`, undefined, { label: "Keep in Both", then: () => {} });
  };
  if (!on) return <Toggle icon={LogIn} label="Ask to Sign In" detail="A song YouTube won’t play without an account asks you to connect, instead of being skipped" on={p.ask} onChange={flip("ask")} />;
  return <>
    <Toggle icon={AudioLines} label="Play Through Your Account" detail="Age-restricted songs play, and Premium plays at 256 kbps" on={p.play} onChange={flip("play")} />
    <Toggle icon={Split} label="Keep Library Separate" detail="Your YouTube Music playlists show live under YouTube Music in Library, and nothing is copied into Mixtape’s" on={p.separate} onChange={apart} />
    {!p.separate && <Toggle icon={RefreshCw} label="Sync Library" detail="New songs in your YouTube Music playlists come over every half hour" on={p.sync} onChange={flip("sync")} />}
    <Toggle icon={Heart} label="Likes Both Ways" detail="Liking a song here likes it on YouTube Music, and the other way round" on={p.likes} onChange={flip("likes")} />
    <Toggle icon={HistoryIcon} label="Send Plays to YouTube" detail="What you play here shows up in your YouTube Music history" on={p.plays} onChange={flip("plays")} />
    <Toggle icon={Radio} label="Personal Radio and Home" detail="Radio and Home come from your account, not everyone’s" on={p.personal} onChange={flip("personal")} />
  </>;
}
function Toggle({ on, onChange, ...row }: RowProps & { on: boolean; onChange: (on: boolean) => void }) {
  return <Row {...row}><Switch label={row.label} on={on} onChange={onChange} /></Row>;
}

// A pop-up menu at the end of the row.
function Choose<T extends string>({ value, options, onPick, ...row }: RowProps & { value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: the value in words with a chevron, as the sketch
  return <Row {...row}><Picker label={row.label} value={value} options={options} onPick={onPick} className={ns ? "ns-val" : "h-7 rounded-[7px] bg-[color:light-dark(#fff,rgb(255_255_255/0.08))]! pr-1.5 pl-2.5 text-[13px]! shadow-[0_0_0_0.5px_rgb(128_128_128/0.4),0_1px_2px_rgb(0_0_0/0.08)] hover:bg-[color:light-dark(#f5f5f5,rgb(255_255_255/0.13))]!"} /></Row>;
}

// Two to four short choices: all of them in view, the picked one under a sliding thumb.
function Pick<T extends string | number>({ value, options, onPick, ...row }: RowProps & { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return <Row {...row}><Segments label={row.label} value={value} options={options} onPick={onPick} square /></Row>;
}

// Choices shown as pictures of what they look like, the picked one ringed and ticked.
const Looks = ({ label, cols, children }: { label: string; cols: string; children: ReactNode }) => <div role="radiogroup" aria-label={label} className={`grid gap-3 py-3.5 ${cols}`}>{children}</div>;
function Look({ label, on, onPick, shape = "aspect-[16/10]", children }: { label: string; on: boolean; onPick: () => void; shape?: string; children: ReactNode }) {
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: squarer, ringed and ticked in the accent, the name in mono caps, as its settings
  return (
    <button role="radio" aria-checked={on} onClick={onPick} className="press group min-w-0">
      <div className={`relative overflow-hidden transition-shadow duration-150 ${ns ? "rounded-[6px]" : "rounded-[9px]"} ${shape} ${on ? (ns ? "shadow-[0_0_0_2px_var(--ns-a),0_8px_24px_-10px_var(--ns-a)]" : "shadow-[0_0_0_2px_var(--color-ink)]") : "shadow-[0_0_0_1px_rgb(128_128_128/0.25)] group-hover:shadow-[0_0_0_1px_rgb(128_128_128/0.6)]"}`}>
        {children}
        <span className={`absolute right-1.5 bottom-1.5 grid size-[18px] place-items-center rounded-full shadow-sm transition-[opacity,scale] duration-150 ease-out ${ns ? "bg-(--ns-a) text-[#0d0d0f]" : "bg-ink text-paper"} ${on ? "" : "scale-50 opacity-0"}`}><Check size={11} strokeWidth={3.5} /></span>
      </div>
      <div className={`mt-2 truncate ${ns ? `font-mono text-[11px] tracking-[0.04em] uppercase ${on ? "text-(--ns-a)" : "text-(--ns-dim)"}` : `text-[13px] ${on ? "font-semibold" : "text-muted"}`}`}>{label}</div>
    </button>
  );
}

// A look by its type, not a picture of the window: Classic's tall narrow titles on the page's paper with the round Play,
// Nonchalant's wide ones on its near-black with the song's colour pooling from the corner and the gradient Play.
function Specimen({ ns }: { ns?: boolean }) {
  const a = "var(--color-accent)", b = "oklch(from var(--color-accent) calc(l + 0.08) c calc(h + 40))";
  return (
    <div className={`@container absolute inset-0 flex items-end justify-between p-[7%] ${ns ? "text-[light-dark(#161616,#f2f2f2)]" : "bg-paper text-ink"}`} style={ns ? { background: `radial-gradient(90% 110% at 0% 100%, color-mix(in oklab, ${a} 30%, transparent), transparent 75%), light-dark(#f3f2ef, #08080a)` } : { backgroundImage: `linear-gradient(color-mix(in oklab, ${a} 22%, transparent), transparent 70%)` }}>
      <span className="font-display leading-[0.8] font-extrabold" style={ns ? { fontSize: "clamp(32px, 5.2cqi, 58px)", fontStretch: "125%", letterSpacing: "-0.04em" } : { fontSize: "clamp(40px, 6.4cqi, 72px)", fontStretch: "87.5%", letterSpacing: "-0.035em" }}>
        A<span style={{ color: ns ? a : undefined }}>a</span>
      </span>
      <span className="grid aspect-square w-[16%] self-start place-items-center rounded-full" style={{ background: ns ? `linear-gradient(135deg, ${a}, ${b})` : a, color: ns ? "#0d0d0f" : "var(--color-paper)" }}><Play className="ml-[6%] size-[42%] fill-current" /></span>
    </div>
  );
}

// Mixtape in miniature: the rail, a playlist with its cover, bold title and Play, and the player bar.
// Its greys are light-dark(), so a color-scheme here repaints it; tint stands in for the accent.
function Mini({ scheme, tint = "var(--color-brand)", cover = "linear-gradient(135deg, var(--color-lilac), var(--color-bubblegum))", glass }: { scheme?: "light" | "dark"; tint?: string; cover?: string; glass?: boolean | "liquid" }) {
  // Drawn the way the app draws each window (index.css html.mac.glass). Glass: the whole window frosts the desktop, the
  // sidebar and player a shade darker, the page solid. Liquid Glass: solid gaps, and the sidebar, page and player are each
  // a clear pane over the desktop, rimmed with light, the page under a veil so it stays readable.
  const liquid = glass === "liquid", rail = glass === true ? "bg-[light-dark(rgb(255_255_255/0.6),rgb(22_22_24/0.55))]" : "";
  const lens = liquid ? "relative isolate [clip-path:inset(0_round_4px)] shadow-[inset_0_0.5px_0_rgb(255_255_255/0.75),inset_0_0_0_0.5px_rgb(255_255_255/0.2)]" : "";
  const see = liquid && <Desktop className="blur-[1.5px] saturate-[1.8] brightness-105" />;
  const dim = "rounded-full bg-[light-dark(#dcdedd,#2a2c2b)]", ink = "bg-[light-dark(#161616,#f2f2f2)]";
  return (
    <div className={`${scheme === "dark" ? "scheme-dark" : scheme ? "scheme-light" : ""} absolute inset-0 isolate flex [transform:translateZ(0)] flex-col gap-[5px] p-[6px] pt-[5px] ${liquid ? "bg-[light-dark(#e8e8ec,#121214)]" : glass ? "" : "bg-[light-dark(#e3e5e4,#060707)]"}`}>
      {glass === true && <><Desktop /><i aria-hidden className="absolute inset-0 -z-10 bg-[light-dark(rgb(255_255_255/0.3),rgb(20_20_22/0.35))] backdrop-blur-[6px] backdrop-saturate-150" /></>}
      <div className="flex gap-[3px] pl-[1px]">{["#ff5f57", "#febc2e", "#28c840"].map((c) => <i key={c} className="size-[4px] rounded-full" style={{ background: c }} />)}</div>
      <div className="flex min-h-0 flex-1 gap-[5px]">
        <div className={`flex w-[7%] flex-col items-center gap-[4px] pt-[2px] ${rail} ${glass ? "w-[9%] rounded-[4px] p-[2px]" : ""} ${lens}`}>{see}{[0, 1, 2].map((i) => <i key={i} className={`aspect-square w-full rounded-[2px] ${i ? "bg-[light-dark(#d0d2d1,#262827)]" : ink}`} />)}</div>
        <div className={`flex min-w-0 flex-1 flex-col gap-[5px] overflow-hidden rounded-[5px] p-[7px] ${liquid ? lens : "bg-[light-dark(#fff,#131514)]"}`}>
          {see}{liquid && <i aria-hidden className="absolute inset-0 -z-[5] bg-[light-dark(rgb(255_255_255/0.4),rgb(0_0_0/0.35))]" />}
          <div className="flex items-end gap-[6px]">
            <i className="aspect-square w-[28%] shrink-0 rounded-[3px] shadow-[0_2px_6px_rgb(0_0_0/0.15)]" style={{ background: cover }} />
            <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <i className={`h-[3px] w-1/3 ${dim}`} />
              <i className={`h-[7px] w-4/5 rounded-[2px] ${ink}`} />
              <i className="mt-[2px] size-[9px] rounded-full" style={{ background: tint }} />
            </div>
          </div>
          {[68, 50, 60].map((w) => <div key={w} className="flex items-center gap-[4px]"><i className={`size-[6px] shrink-0 rounded-[1.5px] ${dim}`} /><i className={`h-[3px] ${dim}`} style={{ width: `${w}%` }} /></div>)}
        </div>
      </div>
      <div className={`flex h-[14%] items-center gap-[5px] ${glass ? `${rail} ${lens} rounded-[4px] p-[2px]` : ""}`}>
        {see}
        <i className="aspect-square h-full rounded-[2px]" style={{ background: cover }} />
        <div className="flex w-[22%] flex-col gap-[3px]"><i className="h-[3px] rounded-full bg-[light-dark(#9a9c9b,#8a8c8b)]" /><i className={`h-[3px] w-2/3 ${dim}`} /></div>
        <div className="flex flex-1 flex-col items-center gap-[3px]"><i className={`size-[7px] rounded-full ${ink}`} /><i className={`h-[2px] w-4/5 ${dim}`} style={{ backgroundImage: `linear-gradient(90deg, ${tint} 40%, transparent 40%)` }} /></div>
        <div className="w-[22%]" />
      </div>
    </div>
  );
}

// The desktop behind the glass previews: a wallpaper, a Finder window and a sun. Fixed, so a copy inside any pane lines up
// with the rest (Mini's transform makes it the frame).
const Desktop = ({ className = "" }: { className?: string }) => (
  <div aria-hidden className={`fixed inset-0 -z-20 bg-[radial-gradient(60%_70%_at_0%_100%,#ff8a3d,transparent),radial-gradient(70%_80%_at_100%_0%,#7b61ff,transparent),linear-gradient(160deg,#1d3a8a,#4a1f6b)] ${className}`}>
    <div className="absolute top-[22%] left-[4%] h-[46%] w-[52%] rounded-[4px] bg-[#f4f4f2] p-[6px] shadow-[0_4px_10px_rgb(0_0_0/0.3)]">{[80, 55, 70, 40, 62].map((w) => <i key={w} className="mb-[4px] block h-[3px] rounded-full bg-[#2a2a2a]" style={{ width: `${w}%` }} />)}</div>
    <i className="absolute right-[16%] -bottom-[14%] size-[34%] rounded-full bg-[#ffd23d]" />
  </div>
);

// A Mac's menu bar over a wallpaper, with Mixtape's item drawn the way each choice draws it, and the
// player hanging open under it. Off leaves the bar without it.
const MENU_BAR = { off: "", icon: "", song: "Neon Rain · Kaia Bloom", lyrics: "We kept on dancing in the rain" };
function MenuBarMock({ mode }: { mode: keyof typeof MENU_BAR }) {
  const text = MENU_BAR[mode];
  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(110%_90%_at_15%_115%,#ff8a3d_0%,transparent_55%),radial-gradient(90%_80%_at_95%_0%,#7b61ff_0%,transparent_60%),linear-gradient(160deg,#16245e,#3b1d5a)] text-left text-white">
      <div className="flex h-6 items-center gap-4 bg-black/20 px-3 text-[12px] font-medium whitespace-nowrap backdrop-blur-md">
        <span className="font-bold">Finder</span>
        {["File", "Edit", "View"].map((m) => <span key={m} className="opacity-90 @max-md:hidden">{m}</span>)}
        <span className="ml-auto flex items-center gap-3.5">
          {mode !== "off" && (
            <span key={mode} className="relative flex animate-enter items-center gap-1.5 rounded-[5px] bg-white/20 px-1.5 py-0.5">
              <Mark size={14} className="shrink-0 fill-white" />
              {text}
              <span className="absolute top-[calc(100%+7px)] left-1/2 flex w-[208px] -translate-x-1/2 flex-col gap-2.5 rounded-[12px] border border-white/20 bg-white/[0.14] p-2.5 font-normal shadow-[0_12px_32px_rgb(0_0_0/0.4)] backdrop-blur-xl">
                <span className="flex items-center gap-2.5">
                  <i className="size-10 shrink-0 rounded-[6px] bg-[linear-gradient(135deg,#ffb36b,#ff5e8a)] shadow-[0_2px_8px_rgb(0_0_0/0.25)]" />
                  <span className="flex min-w-0 flex-col leading-tight"><b className="truncate text-[13px] font-semibold">Neon Rain</b><span className="truncate text-[12px] opacity-70">Kaia Bloom</span></span>
                </span>
                <span className="flex items-center gap-2 text-[10px] tabular-nums opacity-75">1:12<i className="h-[3px] flex-1 rounded-full bg-white/25 [background-image:linear-gradient(90deg,#fff_35%,transparent_35%)]" />3:24</span>
                <span className="flex items-center justify-center gap-6"><SkipBack size={14} fill="currentColor" /><Pause size={20} fill="currentColor" /><SkipForward size={14} fill="currentColor" /></span>
                <span className="flex h-7 items-center gap-1.5 rounded-full bg-white/15 px-2.5 text-[11px] opacity-80"><SearchIcon size={12} />Play anything</span>
              </span>
            </span>
          )}
          <Wifi size={14} strokeWidth={2.5} className="shrink-0" />
          <BatteryFull size={18} className="shrink-0" />
          <span>Tue 9:41</span>
        </span>
      </div>
    </div>
  );
}

// Two lines: the name and its value, then the slider across the row under the name.
function Slide({ icon: Icon, label, value, min, max, show, onChange }: { icon: LucideIcon; label: string; value: number; min: number; max: number; show: string; onChange: (v: number) => void }) {
  return (
    <div className="py-2.5">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid w-6 shrink-0 place-items-center text-muted"><Icon size={16} /></span>
        <span className="flex-1 text-[14px]">{label}</span>
        <span className={shown}>{show}</span>
      </div>
      <input type="range" aria-label={label} min={min} max={max} step={1} value={value} onChange={(e) => onChange(+e.target.value)} style={fill(value, min, max)} className="mt-2 ml-9 w-[calc(100%-2.25rem)]" />
    </div>
  );
}

const SPEEDS = ["0.5", "0.75", "1", "1.25", "1.5", "1.75", "2"];

function Playback() {
  const { crossfade, autoplay, resumeQueue, pauseOnDevice, dropQueued, speed, explicit, releaseAlerts } = useSettings();
  const set = useSettings.setState;
  return (
    <>
      <Group title="Transitions">
        <Toggle icon={AudioWaveform} label="Crossfade" detail="Each song fades into the next" on={!!crossfade} onChange={(on) => set({ crossfade: on ? 6 : 0 })} />
        {crossfade > 0 && <Slide icon={Timer} label="Crossfade Length" value={crossfade} min={1} max={12} show={`${crossfade} s`} onChange={(crossfade) => set({ crossfade })} />}
      </Group>
      <Group title="Queue">
        <Toggle icon={Endless} label="Autoplay" detail="When the queue runs out, keep going with songs like the ones you were playing" on={autoplay} onChange={(autoplay) => set({ autoplay })} />
        <Toggle icon={ListRestart} label="Resume Your Queue" detail="Mixtape opens with your last queue, paused where you left it" on={resumeQueue} onChange={(resumeQueue) => set({ resumeQueue })} />
        <Toggle icon={ListX} label="Remove Queued Songs Once Played" detail="Songs you queue leave the queue after they play, so Back skips them" on={dropQueued} onChange={(dropQueued) => set({ dropQueued })} />
      </Group>
      <Group title="Explicit Songs" footer="Prefer Clean plays the clean version where YouTube Music has one. Skip passes explicit songs over when a list plays on, but one you pick still plays.">
        <Choose icon={ShieldCheck} label="Explicit Songs" value={explicit} options={[["play", "Play"], ["clean", "Prefer Clean"], ["skip", "Skip"]] as const} onPick={(explicit) => set({ explicit })} />
      </Group>
      <Group title="Devices">
        <Toggle icon={Headphones} label="Pause When Headphones Disconnect" detail="Pauses when an audio device is plugged in or out" on={pauseOnDevice} onChange={(pauseOnDevice) => set({ pauseOnDevice })} />
      </Group>
      <Group title="New Releases" footer="Checked about once a day, with three alerts at most. The first check only notes what’s already out.">
        <Toggle icon={Bell} label="New Release Alerts" detail="A notification when an artist you follow puts out something new" on={releaseAlerts} onChange={(on) => void (on ? allowAlerts() : Promise.resolve(true)).then((ok) => (ok ? (set({ releaseAlerts: on }), on && void watchReleases()) : notify({ text: `Notifications are off for Mixtape. Turn them on in your ${canHaveFiles ? "system" : "browser’s"} settings.` })))} />
      </Group>
      <Group title="Speed" footer="Faster or slower, at the same pitch. The player bar shows the speed beside the time.">
        <Choose icon={Gauge} label="Playback Speed" value={String(speed)} options={SPEEDS.map((s) => [s, s === "1" ? "Normal" : `${s}×`] as const)} onPick={(s) => set({ speed: +s })} />
      </Group>
    </>
  );
}

function AudioPane() {
  const { quality, ahead, browse, normalize, eq, eqOn } = useSettings();
  const set = useSettings.setState;
  const preset = Object.entries(EQ_PRESETS).find(([, g]) => g.every((v, i) => v === eq[i]))?.[0] ?? "";
  return (
    <>
      <Group title="Streaming">
        <Pick icon={Radio} label="Streaming Quality" detail="Data Saver plays smaller streams, for slow or metered connections" value={quality} options={[["high", "High"], ["low", "Data Saver"]]} onPick={(quality) => set({ quality })} />
      </Group>
      <Group title="Smooth Playback" footer="Songs are fetched before you reach them, so the queue plays without a pause between tracks.">
        <Pick icon={CloudDownload} label="Fetch Ahead" detail="How many upcoming songs load while this one plays" value={ahead} options={[[0, "Off"], [1, "1"], [3, "3"], [5, "5"], [25, "All"]]} onPick={(ahead) => set({ ahead })} />
        <Toggle icon={MousePointer2} label="Fetch While Browsing" detail="Start fetching a song when you point at it or open the page it’s on, so playing it is instant. Off saves data" on={browse} onChange={(browse) => set({ browse })} />
      </Group>
      <Group title="Sound">
        <Toggle icon={AudioLines} label="Normalise Volume" detail="Even out the level between songs, so one loud rip doesn’t jump out of the queue" on={normalize} onChange={(normalize) => set({ normalize })} />
      </Group>
      <Group title="Equalizer" footer="Changes are heard as you make them, and kept for next time. Double-click a band to set it back to 0.">
        <Toggle icon={SlidersVertical} label="Equalizer" detail="Shape every song with a preset or your own bands" on={eqOn} onChange={(eqOn) => set({ eqOn })} />
        <Choose icon={AudioWaveform} label="Preset" value={preset} options={[...Object.keys(EQ_PRESETS).map((n) => [n, n] as const), ...(preset ? [] : [["", "Custom"] as const])]} onPick={(n) => n && set({ eq: EQ_PRESETS[n as keyof typeof EQ_PRESETS], eqOn: true })} />
        <Bands eq={eq} on={eqOn} onChange={(eq) => set({ eq, eqOn: true })} />
      </Group>
    </>
  );
}

// Old Mixtape's ten bands: each fills up or down from the 0 dB line across the middle.
function Bands({ eq, on, onChange }: { eq: number[]; on: boolean; onChange: (eq: number[]) => void }) {
  const hz = (f: number) => (f < 1000 ? `${f}` : `${f / 1000}K`), db = (g: number) => (g > 0 ? `+${g}` : g < 0 ? `−${-g}` : "0");
  return (
    <div className={`grid grid-cols-[auto_repeat(10,minmax(0,1fr))] items-center gap-x-1 py-4 transition-opacity duration-200 ${on ? "" : "opacity-45"}`}>
      <span />
      {eq.map((g, i) => <span key={i} className={`text-center text-[11px] tabular-nums ${g ? "font-semibold" : "text-muted"}`}>{db(g)}</span>)}
      <span className="flex h-40 flex-col justify-between py-1 pr-1 text-right text-[10px] text-muted tabular-nums"><span>+12</span><span>0</span><span>−12</span></span>
      <Curve eq={eq} />
      {EQ_BANDS.map((f, i) => {
        const p = ((eq[i] + 12) / 24) * 100;
        return (
          <div key={f} style={{ gridRow: 2, gridColumn: i + 2 }} className="relative h-40">
            <i aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-ink/[0.12]" />
            {/* A rotated range, so its left-to-right track reads bottom to top. */}
            <input type="range" aria-label={`${hz(f)} Hz`} aria-valuetext={`${db(eq[i])} dB`} min={-12} max={12} step={1} value={eq[i]} onChange={(e) => onChange(eq.map((v, j) => (j === i ? +e.target.value : v)))} onDoubleClick={() => onChange(eq.map((v, j) => (j === i ? 0 : v)))} style={{ "--a": `${Math.min(p, 50)}%`, "--b": `${Math.max(p, 50)}%` } as CSSProperties} className="band knob absolute top-1/2 left-1/2 w-40 -translate-x-1/2 -translate-y-1/2 -rotate-90" />
          </div>
        );
      })}
      <span />
      {EQ_BANDS.map((f) => <span key={f} className="mt-1 text-center text-[11px] font-semibold tabular-nums">{hz(f)}</span>)}
    </div>
  );
}

// The sound the bands make, as a smooth line through their knobs (whose centres run 7 px in from each end of
// the 160 px track), shaded down to 0 dB. Placed over the band cells, which draw on top of it.
function Curve({ eq }: { eq: number[] }) {
  const id = useId(), at = eq.map((g, i) => [(i + 0.5) * 10, (7 + ((12 - g) / 24) * 146) / 1.6]);
  let d = `M0 ${at[0][1]} L${at[0][0]} ${at[0][1]}`;
  for (let i = 0; i < at.length - 1; i++) {
    const [a, b, c, e] = [at[i - 1] ?? at[i], at[i], at[i + 1], at[i + 2] ?? at[i + 1]]; // Catmull-Rom, as Béziers
    d += ` C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c[0]} ${c[1]}`;
  }
  d += ` L100 ${at[9][1]}`;
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" style={{ gridRow: 2, gridColumn: "2 / -1" }} className="pointer-events-none h-40 w-full overflow-visible text-accent">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="currentColor" stopOpacity="0.32" /><stop offset="0.5" stopColor="currentColor" stopOpacity="0.04" /><stop offset="1" stopColor="currentColor" stopOpacity="0.32" /></linearGradient></defs>
      <path d={`${d} L100 50 L0 50 Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.8" />
    </svg>
  );
}

// A small row of choices, one picked, like the system's segmented controls. The thumb slides to it. With tabs, in Nonchalant
// it's Library's words with one line under the picked one (index.css .ns-tabs), sliding after the first paint.
function Segments<T extends string | number>({ label, value, options, onPick, square, tabs }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void; square?: boolean; tabs?: boolean }) {
  const r = square ? "rounded-[7px]" : "rounded-full", ri = square ? "rounded-[5px]" : "rounded-full";
  const box = useRef<HTMLDivElement>(null), line = useSettings((s) => s.look) === "nonchalant" && tabs;
  const [thumb, setThumb] = useState<{ x: number; w: number }>();
  useLayoutEffect(() => {
    const b = box.current?.querySelector<HTMLElement>("[aria-checked=true]");
    setThumb(b ? { x: b.offsetLeft, w: b.offsetWidth } : undefined);
    if (line && box.current && !box.current.dataset.ready) requestAnimationFrame(() => box.current && (box.current.dataset.ready = ""));
  }, [value, line]);
  if (line)
    return (
      <div ref={box} role="radiogroup" aria-label={label} style={{ "--x": `${thumb?.x ?? 0}px`, "--w": thumb?.w ?? 0 } as CSSProperties} className="ns-tabs">
        {options.map(([v, text]) => <button key={v} role="radio" aria-checked={value === v} onClick={() => onPick(v)}>{text}</button>)}
      </div>
    );
  return (
    <div ref={box} role="radiogroup" aria-label={label} className={`relative flex shrink-0 ${r} bg-ink/[0.07] p-0.5`}>
      {thumb && <span aria-hidden className={`absolute inset-y-0.5 left-0 ${ri} bg-raised shadow-[0_1px_3px_rgb(0_0_0/0.15)] transition-[translate,width] duration-200 ease-out`} style={{ translate: `${thumb.x}px`, width: thumb.w }} />}
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onPick(v)} className={`relative h-6 ${ri} px-3 text-[13px] font-semibold transition-colors ${value === v ? "" : "text-muted hover:text-ink"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`ns-sw relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? "bg-ink" : "bg-ink/[0.12]"}`}>
      <span className={`absolute top-0.5 left-0.5 size-4 rounded-full shadow-[0_1px_3px_rgb(0_0_0/0.3)] transition-[translate,background-color] duration-150 ease-out ${on ? "translate-x-4 bg-paper" : "bg-white"}`} />
    </button>
  );
}

// A panel that opens from a button (Sound, Speed, lyrics timing), centred on it as far as the window allows,
// and never over the player bar. A click outside or Esc closes it.
// again: a second click on its button straight after opening it (a double-click), which closes it again.
export function BarPanel({ label, at, onClose, again, children }: { label: string; at: DOMRect; onClose: () => void; again?: () => void; children: ReactNode }) {
  const opened = useRef(performance.now());
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && (e.preventDefault(), onClose());
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);
  // Above the button, or below it when it sits near the top of the window (the lyrics tools).
  const top = Math.min(at.top, document.querySelector("[data-player]")?.getBoundingClientRect().top ?? at.top), place = top > 360 ? { bottom: innerHeight - top + 8 } : { top: at.bottom + 8 };
  return createPortal(
    <div onPointerDown={(e) => e.target === e.currentTarget && (e.timeStamp - opened.current < 400 && e.clientX >= at.left && e.clientX <= at.right && e.clientY >= at.top && e.clientY <= at.bottom && again?.(), onClose())} className="fixed inset-0 z-50">
      <div role="dialog" aria-label={label} data-panel onKeyDown={(e) => e.stopPropagation()} style={{ left: Math.min(innerWidth - 348, Math.max(8, at.left + at.width / 2 - 170)), ...place }} className="fixed w-[340px] animate-enter overflow-hidden rounded-2xl bg-paper p-4 text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10">
        {children}
      </div>
    </div>,
    document.body,
  );
}
const PanelHead = ({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) => (
  <header className="mb-3 flex items-start gap-3">
    <div className="min-w-0 flex-1">
      <h2 className="font-bold tracking-tight">{title}</h2>
      {detail && <p className="text-sm text-muted">{detail}</p>}
    </div>
    {children}
  </header>
);
// A switch with its label, for a panel's last rows.
const PanelSwitch = ({ label, detail, on, onChange }: { label: string; detail: string; on: boolean; onChange: (on: boolean) => void }) => (
  <div className="mt-4 flex items-center gap-3">
    <div className="min-w-0 flex-1">
      <div className="text-sm font-semibold">{label}</div>
      <div className="text-xs text-muted">{detail}</div>
    </div>
    <Switch label={label} on={on} onChange={onChange} />
  </div>
);

// A ruler that scrolls under a fixed needle: drag it, scroll it, or use the arrow keys. Ticks swell near the
// needle and labels sit on every major tick. It glides between values and snaps to a step on release.
function Dial({ label, value, min, max, step, major, gap = 10, text, reset, lazy, onChange }: { label: string; value: number; min: number; max: number; step: number; major: number; gap?: number; text: (v: number) => string; reset?: number; lazy?: boolean; onChange: (v: number) => void }) {
  const box = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; at: number; moved: boolean }>(undefined), idle = useRef(0), pos = useRef(0);
  const [w, setW] = useState(308), [drag, setDrag] = useState<number>();
  useLayoutEffect(() => { if (box.current) setW(box.current.clientWidth); }, []);
  const n = Math.round((max - min) / step), at = drag ?? (value - min) / step, clamp = (s: number) => Math.min(n, Math.max(0, s));
  const put = (s: number) => { const v = +(min + Math.round(clamp(s)) * step).toFixed(4); if (v !== value) onChange(v); };
  const glide = (s: number) => ((pos.current = clamp(s)), setDrag(pos.current), lazy || put(s)); // lazy: only on letting go
  const ticks = [];
  for (let i = Math.max(0, Math.floor(at - w / 2 / gap) - 1); i <= Math.min(n, Math.ceil(at + w / 2 / gap) + 1); i++) {
    const x = w / 2 + (i - at) * gap, near = Math.max(0, 1 - Math.abs(x - w / 2) / (w / 2)) ** 2, big = i % major === 0;
    ticks.push(
      <span key={i} aria-hidden style={{ transform: `translateX(${x}px)`, transition: drag === undefined ? "transform 200ms var(--ease-out, ease-out)" : "none" }} className="absolute top-0 left-0 flex w-0 flex-col items-center">
        <i style={{ height: (big ? 18 : 9) + 16 * near, opacity: 0.25 + 0.75 * near }} className={`w-0.5 shrink-0 rounded-full bg-ink transition-[height] duration-150 ${big ? "" : "opacity-50"}`} />
        {big && <b style={{ opacity: 0.35 + 0.65 * near }} className="absolute top-[38px] text-[11px] font-semibold whitespace-nowrap tabular-nums">{text(+(min + i * step).toFixed(4))}</b>}
      </span>,
    );
  }
  return (
    <div
      ref={box} role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text(value)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, at, moved: false }; }}
      onPointerMove={(e) => { const g = grab.current; if (!g) return; if (Math.abs(e.clientX - g.x) > 3) g.moved = true; if (g.moved) glide(g.at - (e.clientX - g.x) / gap); }}
      onPointerUp={(e) => { const g = grab.current; grab.current = undefined; if (g && !g.moved && box.current) put(at + (e.clientX - box.current.getBoundingClientRect().left - w / 2) / gap); else if (lazy && g) put(pos.current); setDrag(undefined); }}
      onWheel={(e) => { glide(at + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / gap); clearTimeout(idle.current); idle.current = setTimeout(() => (lazy && put(pos.current), setDrag(undefined)), 160); }}
      onDoubleClick={() => reset !== undefined && onChange(reset)}
      onKeyDown={(e) => {
        const s = (value - min) / step, to = { ArrowLeft: s - 1, ArrowDown: s - 1, ArrowRight: s + 1, ArrowUp: s + 1, PageDown: s - major, PageUp: s + major, Home: 0, End: n }[e.key];
        if (to !== undefined) (e.preventDefault(), put(to));
      }}
      style={{ maskImage: "linear-gradient(90deg, transparent, black 22%, black 78%, transparent)" }}
      className="relative h-16 cursor-grab touch-none overflow-hidden rounded-lg outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:cursor-grabbing"
    >
      {ticks}
      <i aria-hidden className="absolute top-0 left-1/2 h-9 w-[3px] -translate-x-1/2 rounded-full bg-accent shadow-[0_0_12px] shadow-accent/60" />
    </div>
  );
}

// The equalizer as one curve you draw: drag across it and each band follows the pointer, filling in any it
// skips. The song's live sound glows behind it. Each dot is a slider for the keyboard too.
function DrawEq({ eq, on, onChange }: { eq: number[]; on: boolean; onChange: (eq: number[]) => void }) {
  const box = useRef<HTMLDivElement>(null), glow = useRef<(HTMLElement | null)[]>([]), last = useRef<number>(undefined), [held, setHeld] = useState<number>();
  const hz = (f: number) => (f < 1000 ? `${f}` : `${f / 1000}K`), db = (g: number) => (g > 0 ? `+${g}` : g < 0 ? `−${-g}` : "0"), y = (g: number) => 7 + ((12 - g) / 24) * 146;
  useEffect(() => {
    let raf = 0;
    const tick = () => { const s = spectrum(); glow.current.forEach((b, i) => b && (b.style.transform = `scaleY(${0.08 + (s[i] ?? 0) * 0.92})`)); raf = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  const paint = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect(), i = Math.min(9, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 10))), g = Math.min(12, Math.max(-12, Math.round(12 - ((e.clientY - r.top - 7) / 146) * 24)));
    const from = last.current ?? i, next = [...eq];
    for (let j = Math.min(from, i); j <= Math.max(from, i); j++) next[j] = from === i ? g : Math.round(eq[from] + ((g - eq[from]) * (j - from)) / (i - from));
    last.current = i, setHeld(i);
    if (next.some((v, j) => v !== eq[j])) onChange(next);
  };
  return (
    <div className={`mt-3 transition-opacity duration-200 ${on ? "" : "opacity-45"}`}>
      <div
        ref={box}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (last.current = undefined), paint(e))}
        onPointerMove={(e) => last.current !== undefined && paint(e)}
        onPointerUp={() => ((last.current = undefined), setHeld(undefined))}
        className="relative h-40 cursor-crosshair touch-none overflow-hidden rounded-xl bg-ink/[0.04] select-none"
      >
        <div aria-hidden className="absolute inset-0 flex items-end gap-1.5 px-1.5">
          {Array.from({ length: 6 }, (_, i) => <i key={i} ref={(el) => { glow.current[i] = el; }} className="h-full flex-1 origin-bottom rounded-t-md bg-linear-to-t from-accent/30 to-accent/[0.04] transition-transform duration-75" style={{ transform: "scaleY(0.08)" }} />)}
        </div>
        {[-6, 0, 6].map((g) => <i key={g} aria-hidden style={{ top: y(g) }} className={`absolute inset-x-0 h-px ${g ? "bg-ink/[0.05]" : "bg-ink/[0.14]"}`} />)}
        <Curve eq={eq} />
        {eq.map((g, i) => (
          <span
            key={i} role="slider" tabIndex={0} aria-label={`${hz(EQ_BANDS[i])} Hz`} aria-valuemin={-12} aria-valuemax={12} aria-valuenow={g} aria-valuetext={`${db(g)} dB`}
            onKeyDown={(e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) (e.preventDefault(), onChange(eq.map((v, j) => (j === i ? Math.min(12, Math.max(-12, v + d)) : v)))); }}
            onDoubleClick={() => onChange(eq.map((v, j) => (j === i ? 0 : v)))}
            style={{ left: `${(i + 0.5) * 10}%`, top: y(g) }}
            className={`absolute size-3 -translate-1/2 rounded-full bg-paper ring-2 ring-accent outline-none transition-[scale] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${held === i ? "scale-150" : ""}`}
          />
        ))}
        {held !== undefined && (
          <b style={{ left: `${Math.min(80, Math.max(20, (held + 0.5) * 10))}%`, top: Math.max(4, y(eq[held]) - 34) }} className="pointer-events-none absolute -translate-x-1/2 rounded-md bg-ink px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-paper tabular-nums">{db(eq[held])} dB · {hz(EQ_BANDS[held])} Hz</b>
        )}
      </div>
      <div className="mt-1.5 grid grid-cols-10 text-center text-[10px] font-semibold text-muted tabular-nums">{EQ_BANDS.map((f) => <span key={f}>{hz(f)}</span>)}</div>
    </div>
  );
}

// Two songs' volume over time, the next one fading up as this one fades out, overlapping by the crossfade.
function Fades({ s }: { s: number }) {
  const o = 40 + s * 12, a = 154 + o / 2, b = 154 - o / 2; // the overlap, centred in a 308-wide picture
  return (
    <svg aria-hidden viewBox="0 0 308 56" className="mt-3 h-14 w-full">
      <path d={`M0 6 H${b} L${a} 50 H0 Z`} className="fill-ink/15" />
      <path d={`M308 6 H${a} L${b} 50 H308 Z`} className="fill-accent/45" />
      <path d={`M${b} 6 L${a} 50 M${b} 50 L${a} 6`} className="stroke-ink/40" strokeWidth="1.5" strokeDasharray="3 3" fill="none" />
    </svg>
  );
}

// The player bar's Sound panel: an equalizer you draw, its presets in a row, and how songs meet.
export function SoundPanel() {
  const { eq, eqOn, crossfade, normalize } = useSettings(), set = useSettings.setState;
  const preset = eqOn && Object.entries(EQ_PRESETS).find(([, g]) => g.every((v, i) => v === eq[i]))?.[0];
  return (
    <>
      <PanelHead title="Equalizer" detail="Draw the sound you want"><Switch label="Equalizer" on={eqOn} onChange={(eqOn) => set({ eqOn })} /></PanelHead>
      <div style={{ maskImage: "linear-gradient(90deg, black 85%, transparent)" }} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pr-8 [scrollbar-width:none]">
        {Object.keys(EQ_PRESETS).map((n) => (
          <button key={n} onClick={() => set({ eq: EQ_PRESETS[n], eqOn: true })} aria-pressed={preset === n} className={`press h-7 shrink-0 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap transition-colors ${preset === n ? "bg-ink text-paper" : "bg-ink/[0.06] hover:bg-ink/[0.1]"}`}>{n}</button>
        ))}
      </div>
      <DrawEq eq={eq} on={eqOn} onChange={(eq) => set({ eq, eqOn: true })} />
      <div className="mt-4 border-t border-ink/10" />
      <PanelSwitch label="Crossfade" detail="Each song fades into the next" on={!!crossfade} onChange={(on) => set({ crossfade: on ? 6 : 0 })} />
      {crossfade > 0 && (<><Fades s={crossfade} /><Dial label="Crossfade Length" value={crossfade} min={1} max={12} step={1} major={1} gap={30} reset={6} text={(v) => `${v}s`} onChange={(crossfade) => set({ crossfade })} /></>)}
      <PanelSwitch label="Normalise Volume" detail="Even out the level between songs" on={normalize} onChange={(normalize) => set({ normalize })} />
    </>
  );
}

// A song's lyrics timing on a ruler, five seconds either way, and back to 0. Kept for this song only.
function TimingPanel({ track }: { track: Track }) {
  const by = useTiming((s) => s.songs[songKey(track)] ?? 0), sec = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x)}s`;
  return (
    <>
      <PanelHead title="Lyrics Timing"><button onClick={() => nudgeLyrics(track, null)} disabled={!by} className="press h-7 rounded-full px-3 text-[13px] font-semibold text-muted enabled:hover:bg-ink/[0.06] enabled:hover:text-ink disabled:opacity-35">Reset</button></PanelHead>
      <p aria-live="polite" className="mb-2 text-center text-4xl font-bold tracking-tight tabular-nums">{by ? `${by > 0 ? "+" : "−"}${Math.abs(by).toFixed(2)}s` : "0.00s"}</p>
      <Dial label="Lyrics Timing" value={by} min={-5} max={5} step={0.05} major={20} gap={8} reset={0} text={sec} onChange={(v) => nudgeLyrics(track, v - by)} />
      <div className="mt-1 flex justify-between text-xs font-semibold text-muted">
        <button onClick={() => nudgeLyrics(track, -0.25)} className="press -mx-1.5 rounded-full px-1.5 py-0.5 hover:bg-ink/[0.06] hover:text-ink">← Earlier</button>
        <button onClick={() => nudgeLyrics(track, 0.25)} className="press -mx-1.5 rounded-full px-1.5 py-0.5 hover:bg-ink/[0.06] hover:text-ink">Later →</button>
      </div>
    </>
  );
}

// The player bar's Speed panel: a record that spins at the song's speed over a ruler from 0.5× to 2×, and Vinyl.
// The switch goes back to normal speed, and on again to the speed you last picked.
let lastSpeed = 1.25;
export function SpeedPanel() {
  const { speed, vinyl } = useSettings(), { paused } = useAudio(), set = (x: number) => useSettings.setState({ speed: Math.round(Math.min(2, Math.max(0.5, x)) * 100) / 100 });
  if (speed !== 1) lastSpeed = speed;
  return (
    <>
      <PanelHead title="Speed"><Switch label="Speed" on={speed !== 1} onChange={(on) => set(on ? lastSpeed : 1)} /></PanelHead>
      <div className="mb-2 flex items-center justify-center gap-5">
        <span aria-hidden style={{ animationDuration: `${1.8 / speed}s`, animationPlayState: paused ? "paused" : "running", background: "conic-gradient(from 0deg, transparent 0 40deg, rgb(255 255 255/0.18) 60deg, transparent 80deg 220deg, rgb(255 255 255/0.12) 240deg, transparent 260deg), repeating-radial-gradient(circle, #111 0 2px, #1d1d1d 2px 3px)" }} className="grid size-16 animate-spin place-items-center rounded-full shadow-lg ring-1 ring-black/40">
          <i className="grid size-6 place-items-center rounded-full bg-accent"><i className="size-1.5 rounded-full bg-paper" /></i>
        </span>
        <p aria-live="polite" className="w-28 text-4xl font-bold tracking-tight tabular-nums">{speed.toFixed(2)}×</p>
      </div>
      <Dial label="Playback Speed" value={speed} min={0.5} max={2} step={0.05} major={5} gap={14} reset={1} lazy text={(v) => `${v}×`} onChange={set} />
      <PanelSwitch label="Link speed to pitch" detail="Vinyl and tape style" on={vinyl} onChange={(vinyl) => useSettings.setState({ vinyl })} />
    </>
  );
}

// Where this song's lyrics come from: the best one found (Automatic), or one source picked for it alone.
// Each source as a card playing this moment's line from its own lyrics, word by word where it times words,
// so you can see which fits before you pick it. Automatic goes back to the best one found.
// It starts over for each song (keyed by it), so a skip never shows the last song's cards or answers.
function SourcePanel({ track, lyrics }: { track: Track; lyrics?: Lyrics | null }) {
  const pin = useSource((s) => s.songs[songKey(track)]), [found, setFound] = useState<Partial<Record<LyricsSource, Lyrics | null>>>({}), [, tick] = useState(0);
  // A file's own lyrics (tags or a .lrc beside it) are the This File card, in Automatic's place.
  const [own, setOwn] = useState<Lyrics | null>();
  // Look Again asks every source afresh for its card only, the one showing too; the lyrics on screen stay put.
  // Each card looks for at least a second, so a quick "none" doesn't flash past.
  const [asking, setAsking] = useState(false);
  const look = (again?: boolean) => {
    const until = again ? Date.now() + 1000 : 0;
    if (again) setFound({}), setAsking(true);
    for (const [id] of LYRIC_SOURCES) void peek(track, id, again).then((l) => setTimeout(() => setFound((f) => ({ ...f, [id]: l })), Math.max(0, until - Date.now())));
    if (track.file) void fromFile(track.file).then((l) => setOwn(l ?? null));
  };
  useEffect(() => look(), [track]);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(t); }, []); // the previews follow the song ten times a second, not every frame
  const pick = (id?: LyricsSource) => pin !== id && pickSource(track, id), now = audio.currentTime;
  const card = (on: boolean) => `press block w-full rounded-xl p-3 text-left transition-[background-color,box-shadow] duration-200 ${on ? "bg-accent/15 ring-1 ring-accent/60" : "bg-ink/[0.04] hover:bg-ink/[0.07]"}`;
  return (
    <>
      <PanelHead title="Lyrics Source" detail={lyrics === undefined ? "Looking…" : lyrics ? `Showing ${lyrics.source === "you" ? "yours" : lyrics.source.replace(" Cloud Music", "")}` : "None found"}><button onClick={() => look(true)} className="press h-7 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink">Look Again</button></PanelHead>
      <div role="radiogroup" aria-label="Lyrics Source" className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {!own && (
          <button role="radio" aria-checked={!pin} onClick={() => pick()} className={`${card(!pin)} flex items-center gap-3 py-2.5`}>
            <Sparkles size={16} className={`shrink-0 ${pin ? "text-muted" : "text-accent"}`} />
            <span className="min-w-0 flex-1 text-sm font-semibold">Automatic</span>
          </button>
        )}
        {([...(own ? [[undefined, "This File"]] : []), ...LYRIC_SOURCES] as [LyricsSource | undefined, string][]).map(([id, label]) => {
          // The one showing is the real thing (fitted to this song); the others as their source has them.
          const l = !id ? (pin ? own : lyrics ?? own) : lyrics?.source.startsWith(label) && !(asking && found[id] === undefined) ? lyrics : found[id], at = l?.synced ? lineNow(l) : -1, line = l?.lines[Math.max(0, at)], next = l?.synced ? l.lines.slice(at + 1).find((x) => x.text.trim()) : l?.lines.find((x, i) => i > 0 && x.text.trim());
          // Its badge says how the source times them, not the words the app found in the song for the one showing.
          const k = (id && found[id]) || l, kind = l === undefined ? "Looking…" : !l ? "None found" : l.instrumental ? "Instrumental" : k?.lines.some((x) => x.words?.length) ? "Word by word" : l.synced ? "Line by line" : "Not timed";
          return (
            <button key={label} role="radio" aria-checked={pin === id} disabled={l === null} onClick={() => pick(id)} className={`${card(pin === id)} disabled:pointer-events-none disabled:opacity-45`}>
              <span className="flex items-center gap-2 text-xs">
                <span className="font-semibold">{label}</span>
                {(id ? lyrics?.source.startsWith(label) : !pin) && <span className="size-1.5 rounded-full bg-accent" title="Showing now" />}
                <span className={`ml-auto rounded-full px-2 py-0.5 font-medium ${kind === "Word by word" ? "bg-accent/20 text-accent" : "bg-ink/[0.06] text-muted"}`}>{kind}</span>
              </span>
              <span className="mt-2 block h-[46px] overflow-hidden">
                {l?.lines.length ? (
                  <span key={at} className="block animate-[rise_.35s_cubic-bezier(.2,.8,.2,1)]">
                    <span className="block truncate text-[15px] leading-snug font-semibold">
                      {line?.words?.length && at >= 0 ? line.words.map((w, i) => <span key={i} className={`transition-colors duration-150 ${w.time <= now ? "text-ink" : "text-ink/35"}`}>{w.text}</span>) : <span className={at < 0 && l.synced ? "text-ink/35" : ""}>{line?.text.trim() || "♪"}</span>}
                    </span>
                    <span className="block truncate text-xs text-muted">{next?.text ?? ""}</span>
                  </span>
                ) : <span className="block text-[15px] leading-snug font-semibold text-ink/25">{l === undefined ? "…" : "—"}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

// The player bar's Sleep Timer: a kitchen timer. Wind the knob round the ring up to two hours, and the ring
// runs down as the time goes. Or stop at the end of the song.
export function SleepPanel() {
  const sleep = useStore((s) => s.sleep), [now, setNow] = useState(Date.now()), [wind, setWind] = useState<number>(), ring = useRef<SVGSVGElement>(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = typeof sleep === "number" ? Math.max(0, Math.ceil((sleep - now) / 1000)) : 0, m = wind ?? left / 60, R = 70, C = 2 * Math.PI * R, a = (m / 120) * 2 * Math.PI;
  const clock = `${Math.floor(left / 3600) ? `${Math.floor(left / 3600)}:` : ""}${String(Math.floor(left / 60) % 60).padStart(Math.floor(left / 3600) ? 2 : 1, "0")}:${String(left % 60).padStart(2, "0")}`;
  const at = (e: { clientX: number; clientY: number }) => {
    const r = ring.current!.getBoundingClientRect(), t = (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) / (2 * Math.PI) + 1) % 1, next = Math.round(t * 24) * 5;
    setWind((w) => (w !== undefined && Math.abs(next - w) > 60 ? (w > 60 ? 120 : 0) : next)); // no jumping from 2 hours to none across the top
  };
  const done = () => { if (wind !== undefined) sleepIn(wind || undefined, true); setWind(undefined); };
  return (
    <>
      <PanelHead title="Sleep Timer"><button onClick={() => sleepIn()} disabled={!sleep} className="press h-7 rounded-full px-3 text-[13px] font-semibold text-muted enabled:hover:bg-ink/[0.06] enabled:hover:text-ink disabled:opacity-35">Turn Off</button></PanelHead>
      <div className="relative mx-auto size-[220px]">
        <svg
          ref={ring} viewBox="-20 -20 220 220" role="slider" tabIndex={0} aria-label="Sleep Timer" aria-valuemin={0} aria-valuemax={120} aria-valuenow={Math.round(m)} aria-valuetext={sleep === "track" ? "End of song" : sleep ? `${Math.ceil(m)} minutes` : "Off"}
          onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), setWind(Math.round(m / 5) * 5), at(e))}
          onPointerMove={(e) => wind !== undefined && at(e)} onPointerUp={done}
          onKeyDown={(e) => { const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]; if (d) { e.preventDefault(); const v = Math.min(120, Math.max(0, Math.round(m / 5) * 5 + d)); sleepIn(v || undefined, true); } }}
          className="size-full cursor-grab touch-none rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:cursor-grabbing"
        >
          {Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * 2 * Math.PI, big = i % 6 === 0, r1 = big ? 50 : 54; return <line key={i} x1={90 + Math.sin(t) * r1} y1={90 - Math.cos(t) * r1} x2={90 + Math.sin(t) * 58} y2={90 - Math.cos(t) * 58} className={big ? "stroke-ink/50" : "stroke-ink/20"} strokeWidth={big ? 2 : 1.5} strokeLinecap="round" />; })}
          {[0, 15, 30, 45, 60, 75, 90, 105].map((v) => { const t = (v / 120) * 2 * Math.PI; return <text key={v} x={90 + Math.sin(t) * 94} y={90 - Math.cos(t) * 94} textAnchor="middle" dominantBaseline="central" className={`text-[11px] font-semibold tabular-nums ${m >= (v || 120) ? "fill-ink" : "fill-muted"}`}>{v ? v : "2h"}</text>; })}
          <circle cx="90" cy="90" r={R} fill="none" className="stroke-ink/[0.08]" strokeWidth="12" />
          <circle cx="90" cy="90" r={R} fill="none" className={`stroke-accent ${wind === undefined ? "transition-[stroke-dasharray] duration-700" : ""}`} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(m / 120) * C} ${C}`} transform="rotate(-90 90 90)" />
          {m > 0 && <circle cx={90 + Math.sin(a) * R} cy={90 - Math.cos(a) * R} r="9" className="fill-paper stroke-accent" strokeWidth="3" />}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <p aria-live="polite" className="text-3xl font-bold tracking-tight tabular-nums">{wind !== undefined ? (wind ? `${wind} min` : "Off") : sleep === "track" ? "Song end" : sleep ? clock : "Off"}</p>
          <p className="text-xs text-muted">{wind !== undefined ? "Let go to set" : sleep ? "until it pauses" : "Wind the ring"}</p>
        </div>
      </div>
      <button onClick={() => sleepIn(sleep === "track" ? undefined : "track", true)} aria-pressed={sleep === "track"} className={`press mt-3 h-8 w-full rounded-lg text-[13px] font-semibold transition-colors ${sleep === "track" ? "bg-ink text-paper" : "bg-ink/[0.06] hover:bg-ink/[0.1]"}`}>At the end of this song</button>
    </>
  );
}

// Languages lyrics translate into, named in your own. Chinese is the two scripts Google offers.
const LANGUAGES = ["en", "es", "fr", "de", "it", "pt", "nl", "sv", "pl", "tr", "ru", "uk", "el", "ar", "he", "hi", "id", "vi", "th", "ja", "ko", "zh-CN", "zh-TW"];
const names = new Intl.DisplayNames([navigator.language], { type: "language" });
const languageName = (code: string) => names.of({ "zh-CN": "zh-Hans", "zh-TW": "zh-Hant" }[code] ?? code) ?? code;

const LYRIC_SOURCES: [LyricsSource, string, string][] = [
  ["apple", "Apple Music", "Timed word by word"],
  ["lrclib", "LRCLIB", "A free library anyone can add to"],
  ["netease", "NetEase", "Strong on Chinese, Japanese and Korean songs"],
];

function LyricsPane() {
  const { lyricsPeek, lyricsWords, lyricsStill, lyricsDrift, lyricsGenius, translateTo, lyricsOff } = useSettings();
  const set = useSettings.setState;
  const mine = Object.entries(useMine((s) => s.songs)).sort((a, b) => b[1].at - a[1].at);
  return (
    <>
      <Group title="Display">
        <Toggle icon={PanelBottom} label="Lyrics on the Player Bar" detail="The line being sung, under the song’s name" on={lyricsPeek} onChange={(lyricsPeek) => set({ lyricsPeek })} />
        {canAlign && <Toggle icon={Sparkle} label="Word by Word" detail={lyricsWords ? "Each word lights up as it’s sung, timed from the song itself when the lyrics only time lines" : "Whole lines light up as they’re sung"} on={lyricsWords} onChange={(lyricsWords) => set({ lyricsWords })} />}
        <Toggle icon={Wind} label="Reduce Lyric Motion" detail="Lines scroll together to the one being sung, and words stay put" on={lyricsStill} onChange={(lyricsStill) => set({ lyricsStill })} />
        <Toggle icon={Sparkles} label="Moving Lyrics Background" detail="The artwork’s colours drift slowly behind the lyrics" on={lyricsDrift} onChange={(lyricsDrift) => set({ lyricsDrift })} />
        <Toggle icon={Quote} label="Explanations from Genius" detail={lyricsGenius ? "What the song is about, and a bubble on the lines people explained" : "Just the lyrics"} on={lyricsGenius} onChange={(lyricsGenius) => set({ lyricsGenius })} />
      </Group>
      <Group title="Translation">
        <Choose icon={Languages} label="Translate To" detail="What Translate turns lyrics in other languages into" value={translateTo} options={[["", `System (${languageName(translateTarget(""))})`], ...LANGUAGES.map((code) => [code, languageName(code)] as const)]} onPick={(translateTo) => set({ translateTo })} />
      </Group>
      <Group title="Sources" footer="Your own lyrics come first, then the first of these that has the song, in this order. Translation and romanisation are by Google, and only happen when you switch them on.">
        {LYRIC_SOURCES.map(([id, label, detail]) => <Toggle key={id} label={label} detail={detail} on={!lyricsOff.includes(id)} onChange={(on) => set({ lyricsOff: on ? lyricsOff.filter((k) => k !== id) : [...lyricsOff, id] })} />)}
      </Group>
      <Group title="Your Lyrics" footer={mine.length ? undefined : "Lyrics you write or fix land here. Right-click any song and choose Edit Lyrics."}>
        {mine.map(([key, m]) => (
          <Row key={key} icon={Quote} label={m.title} detail={m.artist}>
            <button onClick={() => useStore.setState({ dialog: { kind: "edit", key, title: m.title, artist: m.artist, text: m.text } })} className={inline}>Edit</button>
            <button onClick={() => warn(`Remove your lyrics for “${m.title}”?`, "Remove", () => removeMine(key), "The song goes back to the lyrics it finds online.")} className={inline}>Remove</button>
          </Row>
        ))}
      </Group>
    </>
  );
}

function exportLibrary() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(useLibrary.getState())], { type: "application/json" }));
  a.download = `Mixtape Library ${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  notify({ text: "Library Backed Up", detail: "Saved to your Downloads folder" });
}

// What each import added, newest first, with Undo for a week (store.ts begin).
function PastImports() {
  const runs = useImports((s) => s.runs);
  if (!runs.length) return null;
  return (
    <Group title="Past Imports" footer="Undo takes out the playlists, likes, albums and artists an import added, for 7 days after it.">
      {runs.map((r) => (
        <Row key={r.id} icon={ArrowDownToLine} label={r.name} detail={[r.from, new Date(r.at).toLocaleDateString([], { day: "numeric", month: "short" }), r.songs ? plural(r.songs, "song") : plural(r.playlists.length + r.saved.length + r.followed.length, "item")].join(" · ")}>
          {Date.now() - r.at < 7 * 86_400_000 && <button onClick={() => warn(`Undo importing “${r.name}”?`, "Undo Import", () => undoRun(r), "What it added comes out of your library.")} className={inline}>Undo</button>}
        </Row>
      ))}
    </Group>
  );
}

function LibraryPane() {
  const { hidden, blocked } = useLibrary();
  const file = useRef<HTMLInputElement>(null);
  const csvFile = useRef<HTMLInputElement>(null);
  return (
    <>
      <Group title="Import">
        <Action icon={ArrowDownToLine} label="Import from Spotify…" detail="Your playlists, liked songs, albums and artists, all at once" onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} />
        <Action icon={ListVideo} label="Import from YouTube Music…" detail="Sign in with Google to bring over your liked songs, playlists and recent plays" onClick={() => void importYouTubeMusic()} />
        <Action icon={FileSpreadsheet} label="Import a Playlist File…" detail="A CSV file, or Apple Music’s exported Library.xml" onClick={() => (canHaveFiles ? void pickPlaylists() : csvFile.current?.click())} />
        {canHaveFiles && <Action icon={FileSpreadsheet} label="Import Spotify Data…" detail="Your whole library and every play, from Spotify’s Privacy settings → Download your data" onClick={() => void pickSpotifyData()} />}
        <Action icon={Link2} label="Import from a Link…" detail="A link to a playlist on another service" onClick={() => newSheet("")} />
        <Action icon={ListVideo} label="Import a YouTube Playlist…" detail="A playlist from YouTube or YouTube Music, added to your Library" onClick={() => useStore.setState({ dialog: { kind: "link", youtube: true } })} />
      </Group>
      <PastImports />
      <Group title="Send to Spotify" footer="Every song is looked up first, and you check the matches before anything is sent. Nothing on Spotify is changed or deleted. To send a playlist, choose Send to Spotify in its ⋯ menu.">
        <Action icon={ArrowUpRight} label="Add Your Likes to Spotify…" detail="Only the songs your Spotify Liked Songs don’t have yet" onClick={() => useStore.setState({ dialog: { kind: "export" } })} />
      </Group>
      <Group title="Back Up" footer="Everything in Your Library as one file, to keep or to move to another computer.">
        <Action icon={Download} label="Back Up Library…" onClick={exportLibrary} />
        <Action icon={Upload} label="Restore from a File…" onClick={() => pickExport(file.current)} />
      </Group>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => (e.target.files?.[0] && restore(e.target.files[0]), (e.target.value = ""))} />
      <input ref={csvFile} type="file" accept=".csv,text/csv,.xml" hidden onChange={(e) => (e.target.files?.[0] && void importPlaylistFile(e.target.files[0]), (e.target.value = ""))} />
      {canHaveFiles && <LocalFolders />}
      <Group title="Hidden Songs" footer={hidden.length ? "Skipped when a playlist or radio plays on by itself. They still play when you pick them." : "None. Right-click a song and choose Hide Song to skip it when a playlist or radio plays on by itself."}>
        {hidden.map((t) => (
          <Row key={t.id} lead={<img src={art(t.thumb, 96)} alt="" loading="lazy" className="size-8 rounded-md bg-disc object-cover" />} label={t.title} detail={t.artists.map((a) => a.name).join(", ")}>
            <button onClick={() => toggleHide(t)} className={inline}>Unhide</button>
          </Row>
        ))}
      </Group>
      <Group title="Artists You Don’t Play" footer={blocked.length ? "Their songs are skipped and left out of radio." : "None. On an artist’s page, choose ••• then Don’t Play This Artist."}>
        {blocked.map((a) => (
          <Row key={a.id ?? a.name} icon={Ban} label={a.name}>
            <button onClick={() => toggleBlock(a)} className={inline}>Allow</button>
          </Row>
        ))}
      </Group>
    </>
  );
}

// What's kept on this computer, by kind, each with its own Clear.
// What's kept here, as a ring by kind with the total in the middle. Untick what to keep, then clear the rest.
function Storage() {
  const songs = useOffline((s) => s.songs);
  const searches = useRecentSearches((s) => s.items);
  const [m, setM] = useState<number[]>();
  const [off, setOff] = useState<string[]>([]);
  const kept = (prefix: string) => idbBytes(prefix).then((n) => Math.max(0, n - 2), () => 0); // an empty list is "[]"
  const measure = () => void Promise.all([downloadedSize().catch(() => [0, 0]), kept("lyrics:"), kept("artist:")]).then(([[songs, art], lyrics, artists]) => setM([art, songs, lyrics, artists]));
  useEffect(measure, [songs]);
  const kinds = [
    { label: "Cover Artwork", colour: "var(--color-sky)", size: m?.[0], clear: forgetArt },
    { label: "Downloaded Songs", colour: "var(--color-cobalt)", size: m?.[1], clear: removeAllDownloads },
    { label: "Lyrics", colour: "var(--color-bubblegum)", size: m?.[2], clear: forgetLyrics },
    { label: "Catalog & Search", colour: "var(--color-butter)", size: m && m[3] + (searches.length && new Blob([JSON.stringify(searches)]).size), clear: () => (useRecentSearches.setState({ items: [] }), idbDelete("artist:")) },
  ].slice(canDownload ? 0 : 2).map((k) => ({ ...k, size: k.size ?? 0, on: !!k.size && !off.includes(k.label) }));
  const total = kinds.reduce((n, k) => n + k.size, 0);
  const picked = kinds.filter((k) => k.on);
  const gap = kinds.filter((k) => k.size).length > 1 ? 1.4 : 0;
  const [num, unit] = bytes(total).split(" ");
  let at = 0;
  const clear = () => warn(`Clear ${new Intl.ListFormat("en").format(picked.map((k) => k.label.toLowerCase()))}?`, "Clear", () => void Promise.all(picked.map((k) => k.clear())).then(() => (measure(), notify({ text: "Cleared" })), report), picked.some((k) => k.clear === removeAllDownloads) ? "Downloaded songs will stream again, so they need the internet." : "It’s fetched again when it’s needed.");
  return (
    <>
      <Group footer="Kept so things open quickly. Clearing is safe: what’s cleared is fetched again when it’s needed.">
        <div className="flex flex-wrap items-center gap-x-10 gap-y-5 py-5 pl-1">
          <figure className="relative size-[136px] shrink-0">
            <svg viewBox="0 0 36 36" aria-hidden className="size-full -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.6" className="stroke-ink/[0.07]" />
              {kinds.map((k) => {
                const len = total ? (k.size / total) * 100 : 0;
                const seg = <circle key={k.label} cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.6" pathLength={100} stroke={k.colour} strokeOpacity={k.on ? 1 : 0.25} strokeDasharray={`${Math.max(0, len - gap)} 100`} strokeDashoffset={-at} className="transition-[stroke-dasharray,stroke-dashoffset,stroke-opacity] duration-500 ease-out" />;
                at += len;
                return seg;
              })}
            </svg>
            <figcaption className="absolute inset-0 grid place-content-center text-center leading-none">
              <span className="text-[26px] font-[800] tracking-[-0.03em] tabular-nums">{m ? num : "…"}</span>
              <span className="mt-1 text-[11px] text-muted">{m ? `${unit} used` : ""}</span>
            </figcaption>
          </figure>
          <div className="min-w-52 flex-1">
            {kinds.map((k) => (
              <label key={k.label} className={`flex h-9 items-center gap-2.5 transition-opacity duration-150 ${k.on ? "" : "opacity-50"} ${k.size ? "cursor-pointer" : ""}`}>
                <input type="checkbox" checked={k.on} disabled={!k.size} onChange={() => setOff((o) => (o.includes(k.label) ? o.filter((l) => l !== k.label) : [...o, k.label]))} className="peer sr-only" />
                <span className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-ink/[0.1] text-paper transition-colors duration-150 peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent">{k.on && <Check size={11} strokeWidth={3.5} />}</span>
                <i className="size-2 shrink-0 rounded-full" style={{ background: k.colour }} />
                <span className="truncate text-[14px] font-[500]">{k.label}</span>
                <span className="ml-auto pl-3 text-[13px] text-muted tabular-nums">{m ? bytes(k.size) : ""}</span>
                <span className="w-9 text-right text-[11px] text-muted tabular-nums">{total ? `${Math.round((k.size / total) * 100)}%` : ""}</span>
              </label>
            ))}
          </div>
        </div>
        <Action icon={Trash2} label="Clear Selected…" disabled={!picked.length} onClick={clear} />
      </Group>
      {canDownload && <Downloads />}
    </>
  );
}

// What's downloaded, in Settings → Storage, and the room it takes.
function Downloads() {
  const { songs, lists, waiting } = useOffline();
  const [size, setSize] = useState<number>();
  useEffect(() => void downloadedSize().then(([s, a]) => setSize(s + a), () => {}), [songs]);
  const entries = Object.entries(lists).sort((a, b) => b[1].at - a[1].at);
  const n = Object.keys(songs).length;
  return (
    <Group title="Your Downloads" footer={entries.length ? "They play without a connection, and only in Mixtape." : "Download a playlist or album with its arrow button and it plays without a connection."}>
      <Row icon={CircleArrowDown} label="Offline Downloads" detail={n ? `${count(n)} to play with no network${waiting.length ? `, ${waiting.length} still to come` : ""}` : "Nothing downloaded yet"}>
        <span className={shown}>{n && size !== undefined ? bytes(size) : ""}</span>
      </Row>
      {entries.map(([key, l]) => (
        <Row key={key} icon={ListMusic} label={l.title} detail={count(listTracks(key).length)}>
          <button onClick={() => unsave(key)} className={inline}>Remove</button>
        </Row>
      ))}
      {entries.length > 0 && <Action kind="danger" icon={Trash2} label="Remove All Downloads" onClick={() => warn("Remove all downloads?", "Remove All", () => (removeAllDownloads(), notify({ text: "Downloads Removed" })), "Their songs will stream again, so they need the internet.")} />}
    </Group>
  );
}

// The folders Local Files reads, in Settings → Library.
function LocalFolders() {
  const folders = useLocal((s) => s.folders);
  const scanning = useLocal((s) => s.scanning);
  const songs = useLocal((s) => Object.keys(s.files).length);
  const name = (f: string) => f.split(/[\\/]/).filter(Boolean).at(-1) ?? f;
  return (
    <Group title="Local Files" footer="Mixtape reads these folders and never writes to them. The songs it finds play from where they are, and the folders are read again each time Mixtape opens.">
      {folders.map((f) => (
        <Row key={f} icon={FolderIcon} label={name(f)} detail={<span title={f} className="block truncate">{f}</span>}>
          <button onClick={() => void import("@tauri-apps/plugin-opener").then((o) => o.revealItemInDir(f)).catch((e) => notify({ text: "Couldn’t Show That Folder", detail: String(e) }))} aria-label={`Show ${name(f)} in ${isMac ? "Finder" : "Explorer"}`} title={`Show in ${isMac ? "Finder" : "Explorer"}`} className="press grid size-7 place-items-center rounded-full text-muted transition-colors hover:text-ink"><FolderOpen size={16} /></button>
          <button onClick={() => warn(`Remove the “${name(f)}” folder?`, "Remove", () => removeFolder(f), "Its songs leave your library. The files stay on your disk.")} aria-label={`Remove ${name(f)}`} title="Remove" className="press grid size-7 place-items-center rounded-full text-muted transition-colors hover:text-tomato-ink"><CircleMinus size={16} /></button>
        </Row>
      ))}
      <Action icon={CirclePlus} label="Add Folder…" onClick={() => void addFolder()} />
      {folders.length > 0 && (
        <>
          <Row icon={Music} label="Songs Found"><span className={shown}>{scanning ? "Scanning…" : songs.toLocaleString()}</span></Row>
          <Action icon={RotateCw} label="Rescan Now" disabled={scanning} onClick={() => void rescanAll()} />
        </>
      )}
    </Group>
  );
}

// Click a shortcut, then press the new one: Esc keeps what it was, Delete takes it off. One already
// in use moves here.
function Shortcuts() {
  const keymap = useSettings((s) => s.keymap);
  const [editing, setEditing] = useState<string>();
  useEffect(() => {
    if (!editing) return;
    setRecording(true);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      const combo = comboFrom(e);
      if (!combo || ["meta", "control", "mod+meta", "mod+control"].includes(combo)) return; // a modifier on its own: wait for the key
      if (combo === "backspace" || combo === "delete") bind(editing, "");
      else if (combo !== "escape") {
        const took = bind(editing, combo);
        if (took) notify({ text: `${showCombo(combo)} Moved Here`, detail: `${took} has no shortcut now` });
      }
      setEditing(undefined);
    };
    addEventListener("keydown", onKey, true);
    return () => (setRecording(false), removeEventListener("keydown", onKey, true));
  }, [editing]);
  return (
    <>
      {/* One group per heading in keys.ts, each key its own keycap. */}
      <div className="keys">
        {["Playback", "Navigation", "Library", "Window"].map((g, i, all) => (
          <Group key={g} title={g} footer={i === all.length - 1 && "Click a shortcut, then press the keys you want. Esc keeps it, Delete removes it."}>
            {KEYS.filter((k) => k.group === g).map(({ id, label }) => {
              const combo = comboOf(id), on = editing === id;
              return (
                <Row key={id} label={label}>
                  <button onClick={() => setEditing(on ? undefined : id)} aria-label={`Change shortcut for ${label}`} aria-pressed={on} className="press flex gap-1">
                    {on ? <kbd className="keycap">Press keys…</kbd> : combo ? capsOf(combo).map((c) => <kbd key={c} className="keycap">{c}</kbd>) : <kbd className="keycap none">None</kbd>}
                  </button>
                </Row>
              );
            })}
          </Group>
        ))}
      </div>
      {Object.keys(keymap).length > 0 && (
        <Group>
          <Action icon={RotateCcw} label="Restore Defaults" onClick={resetKeys} />
        </Group>
      )}
    </>
  );
}

const bytes = (n: number) => (n < 1e3 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1e3)} KB` : n < 1e9 ? `${n < 1e7 ? (n / 1e6).toFixed(1) : Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);

// The big resets in one place, each asking first.
// Everything you've put in Mixtape, in one go: what's playing, the library, local music, recents and history.
const eraseAll = () => (resetPlayer(), useRecents.setState({}, true), useLocal.setState({ folders: [], files: {}, edits: {}, skip: [] }), clearHistory(), clearLibrary());
function DangerZone() {
  const user = useAccount((s) => s.user);
  const lyrics = useMine((s) => Object.keys(s.songs).length);
  return (
    <>
      <Group title="This Device" footer="Only this computer. Your account and synced library aren’t touched.">
        <Action kind="danger" icon={RotateCcw} label="Reset All Settings" detail="Appearance, playback, lyrics and shortcuts go back to their defaults." onClick={() => warn("Reset all settings?", "Reset", resetSettings, "Appearance, playback, lyrics and shortcuts go back to their defaults.")} />
        {lyrics > 0 && <Action kind="danger" icon={MicVocal} label="Remove All Your Lyrics" detail={`Lyrics you added for ${count(lyrics)}.`} onClick={() => warn("Remove all your lyrics?", "Remove All", () => Object.keys(useMine.getState().songs).forEach(removeMine), "Those songs go back to the lyrics they find online.")} />}
      </Group>
      <Group title="Your Library">
        <Action kind="danger" icon={Trash2} label="Erase Everything" detail="Your library, playlists, liked songs, local music, queue and listening history. Settings and your account stay." onClick={() => warn("Erase everything?", "Erase", eraseAll, "Playlists, liked songs, local music, the queue and every play go. This can’t be undone. Files stay on your disk.")} />
        <Action kind="danger" icon={HistoryIcon} label="Clear Listening History" detail="Every play, Wrapped and Recently Played on Home. Your music stays." onClick={() => warn("Clear your listening history?", "Clear History", clearHistory, "Every play goes, and Recently Played on Home with it.")} />
        <Action kind="danger" icon={ListX} label="Delete All Playlists" detail="Playlists and folders you made. Liked Songs and albums stay." onClick={() => warn("Delete all your playlists?", "Delete All", deleteAllPlaylists, "Every playlist and folder goes. You can undo it from the message that follows.")} />
        <Action kind="danger" icon={Trash2} label="Clear Your Library" detail="Liked songs, playlists, albums, artists, pins and what you’ve hidden." onClick={() => warn("Clear your whole library?", "Clear Library", clearLibrary, "Everything in Your Library goes. Local folders and downloads stay on this computer.")} />
      </Group>
      {canSignIn && user && (
        <Group title="Your Account">
          <Action kind="danger" icon={UserX} label="Delete Account…" detail="Everything synced with it, your public playlists and your profile. Your library stays on this computer." onClick={askDeleteAccount} />
        </Group>
      )}
    </>
  );
}

function Privacy() {
  const history = useSettings((s) => s.history), crashes = useSettings((s) => s.crashReports), shareActivity = useSettings((s) => s.shareActivity);
  const priv = usePrivate((s) => s.on);
  return (
    <>
      <Group title="Listening" footer="A private session ends on its own after six hours.">
        <Toggle icon={EyeOff} label="Private Session" detail="Nothing you play is kept, for 6 hours or until Mixtape quits" on={priv} onChange={(on) => usePrivate.setState({ on })} />
        <Toggle icon={Users} label="Share Listening Activity" detail="Let people who follow you see what you’re playing in Friend Activity" on={shareActivity} onChange={(shareActivity) => useSettings.setState({ shareActivity })} />
        <Toggle icon={HistoryIcon} label="Listening History" detail="Songs you play for 30 s are kept, on this computer only" on={history} onChange={(history) => useSettings.setState({ history })} />
        <Action kind="plain" icon={Sparkles} label="Your Wrapped" detail="Your top songs, artists and minutes, from your history" go="page" onClick={() => open({ name: "wrapped" })} />
      </Group>
      <Group title="Diagnostics">
        <Toggle icon={Bug} label="Send Crash Reports" detail="When something breaks, what went wrong is sent to help fix it, without your email, files or songs" on={crashes} onChange={(on) => (on ? void import("./crash").then((c) => c.turnOn()) : useSettings.setState({ crashReports: false }))} />
      </Group>
      <Group title="Your Data">
        <Action icon={Download} label="Download Your Data" detail="Your library, lyrics, history and settings, as one file" onClick={() => void exportAll()} />
      </Group>
      <Group footer="Mixtape has no ads or tracking. Your history and settings stay on this computer, and your library syncs with your account. Searches and songs go to the services that have them, like YouTube Music, and plays go to Last.fm or ListenBrainz once you connect them.">
        <Action kind="plain" icon={Shield} label="Privacy Policy" go="web" onClick={() => openLink(legal("privacy"))} />
      </Group>
    </>
  );
}

// The menu bar (or tray) player's setting. Signed out, it's kept for this computer ("local"), so it works before you have an account.
// On for this account only: picking a mode turns it on for whoever is signed in, Off turns it off for them.
function useMenuBar() {
  const { menuBar: mode, menuBarFor } = useSettings(), id = useAccount((a) => a.user?.id) ?? "local";
  const menuBar = menuBarFor.includes(id) ? mode : "off";
  const setMenuBar = (m: typeof menuBar) => useSettings.setState({ menuBar: m === "off" ? mode : m, menuBarFor: m === "off" ? menuBarFor.filter((u) => u !== id) : [...new Set([...menuBarFor, id])] });
  return [menuBar, setMenuBar] as const;
}

// In Appearance on a Mac: how the menu bar player looks, with a preview.
function MenuBarPlayer() {
  const [menuBar, setMenuBar] = useMenuBar();
  return (
    <Group title="Menu Bar Player" footer="Click the icon for the player and a search that plays anything. The song or its lyrics show beside the icon only while something’s playing.">
      <Pick icon={PanelTopClose} label="Show in the Menu Bar" value={menuBar} options={[["off", "Off"], ["icon", "Icon"], ["song", "Song"], ["lyrics", "Lyrics"]]} onPick={setMenuBar} />
      <div className="py-3.5"><div className="relative aspect-[16/7] overflow-hidden rounded-[9px] shadow-[0_0_0_1px_rgb(128_128_128/0.25)]"><MenuBarMock mode={menuBar} /></div></div>
    </Group>
  );
}

function Startup() {
  const { loginHidden, closeToTray } = useSettings(), [menuBar, setMenuBar] = useMenuBar();
  const set = useSettings.setState;
  const [login, setLogin] = useState<boolean>(), [where, setWhere] = useState<boolean>();
  useEffect(() => void invoke<boolean>("remember_window").then(setWhere, () => setWhere(false)), []);
  useEffect(() => void import("@tauri-apps/plugin-autostart").then((a) => a.isEnabled()).then(setLogin, () => setLogin(false)), []);
  const toggleLogin = (on: boolean) =>
    void import("@tauri-apps/plugin-autostart").then((a) => (on ? a.enable() : a.disable())).then(() => setLogin(on), report);
  const isMac = /Mac/.test(navigator.userAgent);
  return (
    <>
      <Group title="Startup">
        <Toggle icon={Power} label="Open at Login" detail="Mixtape starts when you log in" on={!!login} onChange={toggleLogin} />
        <Toggle icon={PanelTopClose} label="Open in the Background" detail="At login, the window stays hidden until you click Mixtape. Works with Open at Login" on={loginHidden} onChange={(loginHidden) => set({ loginHidden })} />
        <Toggle icon={Maximize2} label="Reopen Where You Left It" detail="The window opens at the size and place it was when you quit. Off, it opens at its usual size" on={!!where} onChange={(on) => void invoke<boolean>("remember_window", { on }).then(setWhere, report)} />
      </Group>
      <Group title={isMac ? "Menu Bar" : "Tray"}>
        {isMac ? null : (
          <Toggle icon={PanelBottom} label="Tray Player" detail="Click the tray icon for the player and a search that plays anything" on={menuBar !== "off"} onChange={(on) => setMenuBar(on ? (useSettings.getState().menuBar === "off" ? "icon" : useSettings.getState().menuBar) : "off")} />
        )}
        <Toggle icon={AppWindow} label={isMac ? "Keep in the Menu Bar" : "Close to Tray"} detail={`Closing the window keeps Mixtape playing, with its icon in the ${isMac ? "menu bar" : "tray"}. Off, closing it quits`} on={closeToTray} onChange={(closeToTray) => set({ closeToTray })} />
      </Group>
    </>
  );
}

// The open-source parts Mixtape is built on, and their licences.
const LICENCES: [string, string][] = [
  ["Tauri and its plugins", "MIT or Apache-2.0"],
  ["React", "MIT"],
  ["YouTube.js (youtubei.js)", "MIT"],
  ["Supabase Auth", "MIT"],
  ["Zustand", "MIT"],
  ["Lucide icons", "ISC"],
  ["yaml", "ISC"],
  ["Lofty (song tags)", "MIT or Apache-2.0"],
  ["Tailwind CSS", "MIT"],
];

export const openLink = (url: string) => void (canHaveFiles ? import("@tauri-apps/plugin-opener").then((o) => o.openUrl(url)) : window.open(url, "_blank", "noopener"));

function About() {
  const owner = useOwner();
  const autoUpdate = useSettings((s) => s.autoUpdate), ns = useSettings((s) => s.look) === "nonchalant";
  const [update, setUpdate] = useState<string>();
  const look = () => (setUpdate("Checking…"), import("./update").then((u) => u.checkForUpdate()).then(setUpdate, () => setUpdate("Couldn't check. Try again later.")));
  const platform = inApp ? (/Mac/.test(navigator.userAgent) ? "Mac" : /Win/.test(navigator.userAgent) ? "Windows" : "Linux") : "Web";
  return (
    <>
      {/* Nonchalant: the name and version on the page itself, no colour card. */}
      {ns ? <div className="mb-[22px]">
        <b className="block text-[30px] leading-none font-extrabold tracking-[-0.03em]">Mixtape</b>
        <span className="mt-1.5 block text-[13px] font-semibold text-muted tabular-nums">v{version} Beta · {platform} · {__BUILD__}</span>
      </div> : <Band colour="sky" className="mb-[22px] min-h-[150px] rounded-2xl p-5">
        <b className="block text-[30px] leading-none font-extrabold tracking-[-0.03em] [font-stretch:87.5%]">Mixtape</b>
        <span className="mt-1.5 block text-[13px] font-semibold tabular-nums">v{version} Beta <span className="opacity-60">· {platform} · {__BUILD__}</span></span>
      </Band>}
      {canHaveFiles && (
        <Group title="Updates">
          <Toggle icon={RefreshCw} label="Update Automatically" detail="Small updates install as you quit Mixtape. New features still ask first" on={autoUpdate} onChange={(autoUpdate) => useSettings.setState({ autoUpdate })} />
          <Action icon={CloudDownload} label="Check for Updates" detail={update} disabled={update === "Checking…"} onClick={look} />
        </Group>
      )}
      <Group>
        <Action kind="plain" icon={CodeXml} label="GitHub" go="web" onClick={() => openLink("https://github.com/mikec-1/mixtape-desktop")} />
        <Action kind="plain" icon={LifeBuoy} label="Report a Problem" go="web" onClick={() => openLink("https://github.com/mikec-1/mixtape-desktop/issues")} />
        <Action icon={MessageSquare} label="Send Feedback…" onClick={() => void import("./crash").then((c) => c.feedback())} />
        <Action kind="plain" icon={Shield} label="Privacy Policy" go="web" onClick={() => openLink(legal("privacy"))} />
        <Action kind="plain" icon={FileText} label="Terms of Use" go="web" onClick={() => openLink(legal("terms"))} />
        {owner && <Action icon={LogIn} label="Sign-in Log…" onClick={() => useStore.setState({ dialog: { kind: "signins" } })} />}
        {owner && <Action icon={Flag} label="Reports…" onClick={() => useStore.setState({ dialog: { kind: "reports" } })} />}
        {owner && <Action icon={Sparkle} label="Show the Welcome Again" onClick={() => ((sessionStorage.welcome = 1), location.reload())} />}
      </Group>
      <Group title="Licences" footer="Mixtape is built on these open-source projects. Thank you.">
        {LICENCES.map(([name, licence]) => <Row key={name} label={name}><span className={shown}>{licence}</span></Row>)}
      </Group>
    </>
  );
}

function Section({ title, action, run, children }: { title: string; action?: ReactNode; run?: () => void; children: ReactNode }) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <ShelfTitle title={title} run={run} />
        {action}
      </div>
      {children}
    </section>
  );
}

// A song that can't be found or played (store.ts gone), in red beside it.
// A narrow title column (an 800px window) gets the icon so the badge doesn't crush the title
const Unavailable = () => <><CircleAlert role="img" aria-label="Unavailable" className="size-4 shrink-0 text-tomato-ink @[17rem]:hidden"><title>Unavailable</title></CircleAlert><span className="hidden shrink-0 rounded-full bg-tomato-ink/12 px-2 py-0.5 text-[11px] font-semibold text-tomato-ink @[17rem]:inline">Unavailable</span></>;

// The "E" Spotify and Apple Music put on explicit songs, before the artists.
export const Explicit = () => (
  <span aria-label="Explicit" title="Explicit" className="mr-1.5 inline-grid size-[15px] -translate-y-px place-items-center rounded-[3px] bg-current/20 align-middle text-[10px] leading-none font-bold">
    <span className="text-ink/75">E</span>
  </span>
);

// A song's small grey marks before its artists, as the Design Language's: E, the drive for a file on this computer,
// a ring while it downloads and a filled accent dot with an arrow once it has (as Spotify marks them). Where a song came from is said once, in its menu and its list's header.
const mark = "mr-1.5 inline size-[13px] -translate-y-px";
export function Badges({ t }: { t: Track }) {
  const got = useOffline((s) => (s.songs[t.id] ? 2 : s.waiting.includes(t.id) ? 1 : 0));
  return (
    <>
      {t.explicit && <Explicit />}
      {t.file && <HardDrive aria-label="On this computer" className={mark}><title>On this computer</title></HardDrive>}
      {got === 1 && <span role="img" aria-label="Downloading" title="Downloading" className="ring mr-1.5 inline-block size-[13px] -translate-y-px animate-spin align-middle" />}
      {got === 2 && <span role="img" aria-label="Downloaded" title="Downloaded" className="mr-1.5 inline-grid size-[14px] -translate-y-px place-items-center rounded-full bg-accent align-middle text-paper"><ArrowDown size={10} strokeWidth={3.25} /></span>}
    </>
  );
}

// Each artist their own link, with commas between. One YT Music didn't link finds its page by search.
// tab: -1 inside a song list, which is one Tab stop (its rows' menus reach the same places).
// Spans, not buttons: a button can't be cut short, so a name that didn't fit vanished whole behind the "…".
export function Artists({ list, tab }: { list: Track["artists"]; tab?: number }) {
  return list.map((a, i) => (
    <Fragment key={i}>
      {i > 0 && ", "}
      <span role="link" onClick={(e) => (e.stopPropagation(), goToArtist(a))} onKeyDown={(e) => e.key === "Enter" && (e.stopPropagation(), goToArtist(a))} {...warm(a)} tabIndex={tab ?? 0} className="relative cursor-default hover:text-ink hover:underline">
        {a.name}
      </span>
    </Fragment>
  ));
}
// A song's name opens its album, single or EP, as the artists' names open theirs.
export const SongName = ({ t, tab }: { t: Track; tab?: number }) => (hasAlbum(t) ? <button onClick={(e) => (e.stopPropagation(), goToAlbum(t))} tabIndex={tab} title={t.title} className="relative max-w-full truncate text-left align-top hover:underline"><Title t={t} /></button> : <Title t={t} />);
const goToArtist = (a: Artist) => open({ name: "artist", id: a.id ?? "", by: a.name });

// The queue beside the page, opened from the player bar (like Spotify's). Drag a row, or use its menu, to reorder.
const QUEUE_MIN = 260, QUEUE_MAX = 560;
const resizeQueue = (w: number) => useSettings.setState({ queueWidth: Math.round(Math.min(QUEUE_MAX, Math.max(QUEUE_MIN, w))) });

// The queue's songs: Next in Queue, Next from its list and Autoplay, each row dragged to reorder. The Queue pane shows
// the songs already played and the one playing above them; Now Playing (room) has the song beside it, and draws the rows bigger.
function QueueSongs({ room }: { room?: boolean }) {
  // A Jam guest sees the Jam's queue (who added each song too), and jumping, moving and removing go to the host.
  const jam = useJam((s) => (s.role === "guest" ? s.state : undefined)), members = useJam((s) => (s.role ? s.members : undefined));
  const mineQ = useStore((s) => s.queue), mineI = useStore((s) => s.index), mineAdded = useStore((s) => s.added);
  const queue: JamTrack[] = jam?.queue ?? mineQ, index = jam ? jam.index : mineI, added = jam ? 0 : mineAdded;
  const toSong = jam ? jamJump : jump, moveTo = jam ? jamMove : moveInQueue, removeAt = jam ? jamRemove : removeFromQueue;
  const more = useStore((s) => s.more), repeat = useStore((s) => (jam ? "off" : s.repeat)), autoplay = useSettings((s) => s.autoplay) && !jam;
  const ends = jam ? "Add songs to keep the Jam going." : more === "finding" ? "Finding similar songs…" : more === "none" ? "Nothing similar found. Music stops after this." : repeat === "one" ? "This song repeats." : repeat === "all" ? "The queue starts over when it ends." : autoplay ? "When the queue ends, similar songs play." : "Music stops when the queue ends.";
  const [drag, setDrag] = useState<number>();
  const [over, setOver] = useState<number>();
  const mine = queue.slice(index + 1, index + 1 + added);
  const rest = queue.slice(index + 1 + added);
  // Only songs this queue really played (a queue from before heard was kept shows them all), the last 100.
  const heard = useStore((s) => (jam ? undefined : s.heard));
  const played = queue.slice(0, index).flatMap((t, i) => (!heard || heard.includes(t.id) ? [[t, i] as const] : [])).slice(-100);
  const source = useStore((s) => (jam ? undefined : s.source)), lib = useLibrary(), fromName = jam ? "the Jam" : sourceName(source, queue, lib);
  const isRadio = useStore((s) => !jam && s.radio), title = isRadio ? `${fromName ?? queue[0]?.title} Radio` : fromName; // as Spotify says "Next from: … Radio"
  // Songs from a CSV come without covers; the next few are looked up like a list's on screen.
  useEffect(() => coversFor(queue.slice(index, index + 30), true), [queue, index]);
  const cut = isRadio ? -1 : rest.findIndex((t) => t.auto), next = cut < 0 ? rest : rest.slice(0, cut), auto = cut < 0 ? [] : rest.slice(cut); // what Autoplay added goes under its own heading, as in Spotify
  // Now Playing's room gives the next song a card of its own, tinted with its cover, and the lists carry on after it.
  const lead = room ? queue[index + 1] : undefined, { data: hue } = useAsync(() => { const src = lead && art(lead.thumb, 120); return src ? hueOf(src) : undefined; }, [lead?.thumb]);
  const [m, n, a] = !lead ? [mine, next, auto] : added ? [mine.slice(1), next, auto] : next.length ? [mine, next.slice(1), auto] : [mine, next, auto.slice(1)];

  // Rows out of sight skip layout and paint, so a long queue opens and drags its edge without lag.
  const row = (t: JamTrack, i: number) => (
    <li
      key={t.id + i}
      draggable={i !== index}
      onDragStart={(e) => ((e.dataTransfer.effectAllowed = "move"), setDrag(i))}
      onDragOver={(e) => drag !== undefined && i > index && (e.preventDefault(), setOver(i))}
      // Clear here too: the move re-keys the rows, so dragend never reaches the moved one.
      onDrop={() => (drag !== undefined && moveTo(drag, i), setDrag(undefined), setOver(undefined))}
      onDragEnd={() => (setDrag(undefined), setOver(undefined))}
      onContextMenu={(e) => (e.preventDefault(), trackMenu(t, i === index || jam ? undefined : { queue: i }))}
      aria-current={i === index || undefined}
      className={`group relative flex items-center gap-3 [contain-intrinsic-size:auto_56px] [content-visibility:auto] ${room ? "rounded-xl px-3 py-2 hover:bg-white/10" : "rounded-lg px-3 py-1.5 hover:bg-ink/[0.04]"} ${drag === i ? "opacity-40" : ""} ${
        over === i && drag !== undefined && drag !== i ? (drag > i ? "shadow-[inset_0_2px_var(--color-accent)]" : "shadow-[inset_0_-2px_var(--color-accent)]") : ""
      }`}
    >
      <button onClick={() => toSong(i)} aria-label={`Play ${t.title}`} className="hit" />
      <div className="pointer-events-none relative shrink-0 rounded-md">
        <img src={art(t.thumb, room ? 120 : 96)} alt="" loading="lazy" className={`${room ? "size-14 rounded-lg" : "size-12 rounded-md"} bg-disc object-cover`} />
        <CoverPlay />
        {t.rec && (
          <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-accent text-paper ring-2 ring-paper">
            <Sparkle size={11} aria-label="Recommended" className="fill-current" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className={`truncate font-semibold ${room ? "text-[16px]" : "text-sm"} ${i === index ? "text-accent" : ""}`}><SongName t={t} /></div>
        {/* Artists come first; "Recommended" gives way when the row is narrow. */}
        <div className="flex text-sm whitespace-nowrap text-muted">
          <span className="min-w-0 truncate"><Badges t={t} /><Artists list={t.artists} /></span>
          {t.rec && !jam && <span className="min-w-0 shrink-[999] truncate font-semibold text-accent">&nbsp;· Recommended</span>}
        </div>
      </div>
      {/* In a Jam, who added the song: their picture, named on hover. */}
      {members && t.by && <img src={avatarSrc(members.find((p) => p.user_id === t.by!.id) ?? t.by)} alt={`Added by ${t.by.name}`} title={`Added by ${t.by.name}`} className={`jam-by relative shrink-0 rounded-full bg-ink/[0.06] object-cover ${room ? "size-7" : "size-6"}`} />}
      {/* The room is wide: album and length get columns, as in a playlist. */}
      {room && <div className="hidden w-[32%] shrink-0 truncate text-sm text-muted @2xl/q:block">{t.album}</div>}
      {room && <div className="hidden w-12 shrink-0 text-right text-sm text-muted tabular-nums @lg/q:block">{t.duration}</div>}
      {/* Only laid out on hover or focus, so at rest the title runs to the row's end. */}
      {i !== index && (
        <div className="hidden shrink-0 items-center gap-3 group-focus-within:flex group-hover:flex">
          <button onClick={() => removeAt(i)} aria-label={`Remove ${t.title} from queue`} className="press relative grid size-7 place-items-center rounded-full text-muted hover:text-ink">
            <X size={16} />
          </button>
          <GripVertical size={16} aria-hidden className="relative -mr-1.5 shrink-0 cursor-grab text-muted" />
        </div>
      )}
    </li>
  );
  const heading = room ? "px-3 pt-7 pb-2 text-lg font-bold tracking-tight" : "px-3 pt-5 pb-1.5 text-sm font-bold";
  return (
    <>
      {/* The songs already played sit above, and the panel opens scrolled past them to Now Playing. */}
      {!room && played.length > 0 && (
        <>
          <h3 className={heading}>Played</h3>
          <ol className="opacity-60 hover:opacity-100">{played.map(([t, i]) => row(t, i))}</ol>
        </>
      )}
      {!room && <h3 ref={(h) => void (h && !h.dataset.seen && ((h.dataset.seen = "1"), h.parentElement!.scrollTop = h.offsetTop - h.parentElement!.offsetTop - 8))} className={heading}>Now Playing</h3>}
      {!room && (queue[index] ? <ol>{row(queue[index], index)}</ol> : <p className="px-3 text-sm text-muted">Nothing playing.</p>)}
      {lead && (
        <div onContextMenu={(e) => (e.preventDefault(), trackMenu(lead, jam ? undefined : { queue: index + 1 }))} style={hue ? { backgroundImage: `linear-gradient(110deg, color-mix(in oklab, ${hue} 75%, transparent), transparent 90%)` } : undefined} className="np-next group relative mt-6 flex items-center gap-5 rounded-[24px] bg-white/10 p-3 pr-5 transition-colors duration-150 hover:bg-white/15">
          <button onClick={() => toSong(index + 1)} aria-label={`Play ${lead.title}`} className="hit" />
          <div className="pointer-events-none relative shrink-0 rounded-xl">
            <img src={art(lead.thumb, 240)} alt="" className="size-24 rounded-xl bg-disc object-cover shadow-[0_14px_28px_-14px_rgb(0_0_0/0.7)]" />
            <CoverPlay />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold tracking-[0.08em] text-white/70 uppercase">Next</div>
            <div className="mt-1 truncate text-[clamp(20px,1.8vw,26px)] leading-tight font-extrabold tracking-[-0.025em]"><SongName t={lead} /></div>
            <div className="mt-0.5 truncate text-[15px] text-muted"><Badges t={lead} /><Artists list={lead.artists} /></div>
          </div>
        </div>
      )}
      {m.length > 0 && (
        <>
          <h3 className={heading}>Next in Queue</h3>
          <ol>{m.map((t, i) => row(t, index + 1 + mine.length - m.length + i))}</ol>
        </>
      )}
      {(n.length > 0 || (!a.length && !lead && !room)) && <h3 className={`${heading} text-pretty`}>{title && n.length ? (source?.startsWith("radio:") ? <button onClick={() => open({ name: "radio", id: source })} className="hover:underline">Next from: {title}</button> : `Next from: ${title}`) : "Next Up"}</h3>}
      {/* The next hundred, so a queue of thousands opens at once. */}
      {n.length ? <ol>{n.slice(0, 100).map((t, i) => row(t, index + 1 + added + next.length - n.length + i))}</ol> : !a.length && !room && <p className={`px-3 text-muted ${room ? "" : "text-sm"}`}>{ends}</p>}
      {next.length > 100 && <p className="px-3 pt-2 text-sm text-muted">{plural(next.length - 100, "more song")}</p>}
      {/* In the room, Autoplay is a card with its switch, saying what happens when the queue ends. */}
      {room && !isRadio && !jam && (
        <div className="np-auto mt-8 flex items-center gap-4 rounded-2xl bg-white/10 px-4 py-3.5">
          <Endless size={20} aria-hidden className="shrink-0 text-white/80" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Keep playing similar songs</div>
            <div className="truncate text-sm text-muted">{repeat !== "off" ? "Off while Repeat is on" : a.length ? "Similar songs, after your queue" : ends}</div>
          </div>
          <Switch label="Autoplay" on={autoplay} onChange={(autoplay) => useSettings.setState({ autoplay })} />
        </div>
      )}
      {a.length > 0 && next.length <= 100 && (
        <>
          {!room && <h3 className={`${heading} flex items-baseline gap-2`}>Autoplay<span className="text-xs font-medium text-muted">Similar songs, after your queue</span></h3>}
          <ol className={room ? "mt-2" : ""}>{a.slice(0, 100 - next.length).map((t, i) => row(t, index + 1 + added + next.length + auto.length - a.length + i))}</ol>
        </>
      )}
      {/* Repeat All: where the list goes round, and the songs it starts over with. */}
      {repeat === "all" && index > 0 && next.length + auto.length < 100 && (
        <>
          <h3 className={`${heading} flex items-center gap-2 text-muted`}><RotateCw size={14} aria-hidden />Playing Again</h3>
          <ol className="opacity-60 hover:opacity-100">{queue.slice(0, Math.min(index, 100 - next.length - auto.length)).map((t, i) => row(t, i))}</ol>
        </>
      )}
    </>
  );
}

export function QueuePanel() {
  const jam = useJam((s) => (s.role === "guest" ? s.state : undefined)); // a guest's queue is the Jam's (QueueSongs)
  const mineQ = useStore((s) => s.queue), mineI = useStore((s) => s.index);
  const queue = jam?.queue ?? mineQ, index = jam ? jam.index : mineI;
  const width = useSettings((s) => s.queueWidth), ns = useSettings((s) => s.look) === "nonchalant";

  const [resizing, setResizing] = useState(false), live = useRef(0);
  const sizing = (on: boolean) => (setResizing(on), (document.documentElement.style.cursor = on ? "col-resize" : ""), document.documentElement.classList.toggle("resizing", on));

  return (
    <aside aria-label="Queue" data-liquid="1" style={{ width }} className={`relative flex shrink-0 flex-col rounded-(--frame) bg-(--rail) ${ns ? "ns-queue" : ""}`}>{/* Nonchalant: the sidebar's look (index.css .ns-queue) */}
      {/* Drag its left edge to resize, like the sidebar (App.tsx); arrows work too. */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize Queue"
        aria-valuenow={width}
        aria-valuemin={QUEUE_MIN}
        aria-valuemax={QUEUE_MAX}
        tabIndex={0}
        onPointerDown={(e) => e.button === 0 && (e.currentTarget.setPointerCapture(e.pointerId), sizing(true))}
        onPointerMove={(e) => { if (!resizing) return; const el = e.currentTarget.parentElement!, w = el.getBoundingClientRect().right - e.clientX; if (w < 200) return (live.current = 0), sizing(false), useSettings.setState({ queue: false }); live.current = Math.round(Math.min(QUEUE_MAX, Math.max(QUEUE_MIN, w))); el.style.width = `${live.current}px`; }} // dragged to the far right, it shuts, like the sidebar to the far left
        onLostPointerCapture={() => (sizing(false), live.current && resizeQueue(live.current), (live.current = 0))} // moved by hand while dragging, kept once let go
        onKeyDown={(e) => {
          const by = { ArrowLeft: 16, ArrowRight: -16 }[e.key];
          if (by) resizeQueue(width + by), e.preventDefault();
        }}
        className={`absolute inset-y-0 -left-2 z-10 w-2 cursor-col-resize outline-none before:absolute before:inset-y-6 before:left-[3px] before:w-0.5 before:rounded-full before:bg-accent before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100 ${resizing ? "before:opacity-100" : "before:opacity-0"}`}
      />
      <div className="flex items-center gap-2 px-5 pt-4">
        <h2 className="flex-1 text-xl font-bold tracking-tight">Queue{ns && index + 1 < queue.length && <span>{String(queue.length - index - 1).padStart(2, "0")}</span>}</h2>
        {index + 1 < queue.length && !jam && (
          <button onClick={clearQueue} className="press h-8 rounded-full px-3 text-sm font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink">
            Clear
          </button>
        )}
        <button onClick={() => useSettings.setState({ queue: false })} aria-label="Close Queue" className="press -mr-2 grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
          <X size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-b-2xl px-2 pb-4">
        <QueueSongs />
      </div>
    </aside>
  );
}

// A list of songs, under a header of its columns: #, Title, Album, Date Added (added: your own lists) and
// length. The dividers between Title, Album and Date Added drag to share out the width (kept for every
// list; a double-click puts it back). from: the library key it's from (play() records it); origin: each
// row's place in the list it's kept in, when shown in another order (for its menu); onMove: rows drag to
// reorder; times: when each was played (History), shown in place of its length; header false: without
// the header (an artist's few top songs). plain: an album's own songs, numbered, without covers or album.
// Hidden songs and blocked artists' are dimmed.
type TrackListProps = { tracks: Track[]; numbered?: boolean; plain?: boolean; playlist?: string; from?: string; origin?: number[]; onMove?: (from: number[], to: number) => void; times?: number[]; added?: boolean; header?: boolean; noAlbum?: boolean; onPlay?: (i: number) => void; order?: TrackSort; onOrder?: (o: TrackSort) => void }; // order, onOrder: the headers sort the list
// Every list with a header is numbered and sorts from it, as Spotify's. A page that keeps its order (a
// playlist's) passes order and onOrder; any other list sorts here while it's open, and plays in that order.
function TrackList(p: TrackListProps) {
  const swaps = useSwaps(), shown = useMemo(() => p.tracks.map((t) => shownAs(t, swaps[t.id])), [p.tracks, swaps]);
  p = { ...p, tracks: shown }; // a video shows as its song, as the player does
  const [own, setOwn] = useState<TrackSort>("custom");
  const header = p.header ?? true, order = p.onOrder ? (p.order ?? "custom") : own, onOrder = p.onOrder ?? (header ? setOwn : undefined);
  if (p.onOrder || order === "custom") return <TrackRows {...p} numbered={p.numbered ?? header} order={order} onOrder={onOrder} />;
  const rows = sorted(p.tracks, order), tracks = rows.map((r) => r.t);
  return <TrackRows {...p} numbered={p.numbered ?? header} tracks={tracks} origin={rows.map((r) => p.origin?.[r.i] ?? r.i)} times={p.times && rows.map((r) => p.times![r.i])} onMove={undefined} onPlay={(i) => play(tracks, i, p.from)} order={order} onOrder={onOrder} />;
}

function TrackRows({ tracks, numbered, plain, playlist, from, origin, onMove, times, added, header = true, noAlbum, order, onOrder, onPlay = (i) => play(tracks, i, from) }: TrackListProps) {
  const current = useStore((s) => s.queue[s.index]), on = (t: Track) => !!current && sameSong(current, t);
  useLibrary((s) => s.hidden), useLibrary((s) => s.blocked), useOnline(), useMissing((s) => s.songs), useLocal((s) => s.files); // re-dim as they change
  useOffline((s) => s.art); // a cover just kept is drawn from disk
  const cols = useSettings((s) => s.trackCols);
  useEffect(() => void (tracks[0] && browsing(tracks[0])), [tracks[0]?.id]); // the song a page opens on is the one most likely played
  const [drag, setDrag] = useState<number>();
  const [over, setOver] = useState<number>();
  // Picked rows, as in Finder: click one, ⌘-click to add or take away, shift-click or drag for a run, or
  // drag a box from empty space. ↑ and ↓ move (shift: stretch the run), ⌥↑ ⌥↓ Home End go to the ends,
  // typing a title goes to it, ⌘⌫ removes them from here (asking first). Double-click plays. anchor: where a
  // run starts; lead: its moving end; sweeping: a drag-select under way from a row; held: a picked row
  // pressed again in a list that reorders, picked alone if let go without a drag; boxing: a box being drawn.
  const [sel, setSel] = useState<Set<number>>(new Set());
  const anchor = useRef(0);
  const lead = useRef(0);
  // follow: a key moved the pick from a focused row, so focus goes along even once that row is no longer drawn.
  const follow = useRef(false);
  const [boxing, setBoxing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [sweeping, setSweeping] = useState(false);
  const held = useRef<number>(undefined);
  const list = useRef<HTMLOListElement>(null);
  const run = (a: number, b: number) => new Set(Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => Math.min(a, b) + k));
  // Only the rows in view (of the page, or a data-scroller such as Up Next) and a screenful either side are drawn (start–stop, moved ten rows at a time), so a
  // list of thousands scrolls smoothly; the rest is empty space as tall as they'd be. rowH: a row's height,
  // measured. Songs on screen without a cover get theirs first.
  const [[start, stop], setShown] = useState([0, 60]);
  // slim: the list is under 680 wide (a narrow page, or songs beside the cover with the queue open), so the Album
  // column gives its room to the title (as Spotify's does).
  const [slim, setSlim] = useState(false);
  const rowH = useRef(48);
  const now = useRef(tracks);
  now.current = tracks;
  useLayoutEffect(() => {
    const page = list.current?.closest<HTMLElement>("[data-pages] > div, [data-scroller]");
    if (!page) return setShown([0, Infinity]);
    const update = () => {
      if (!list.current?.offsetParent) return; // hidden background tabs keep their last layout
      rowH.current = list.current.querySelector("li")?.getBoundingClientRect().height || rowH.current;
      setSlim(list.current.clientWidth < 680);
      const top = list.current.getBoundingClientRect().top - page.getBoundingClientRect().top;
      const first = Math.max(0, Math.floor(-top / rowH.current)), last = Math.max(0, Math.ceil((page.clientHeight - top) / rowH.current));
      coversFor(now.current.slice(first, last), true);
      const a = Math.max(0, Math.floor((first - 20) / 10) * 10), b = Math.ceil((last + 20) / 10) * 10;
      setShown((s) => (s[0] === a && s[1] === b ? s : [a, b]));
    };
    update();
    const sizes = new ResizeObserver(update);
    sizes.observe(page), sizes.observe(list.current!);
    page.addEventListener("scroll", update, { passive: true });
    return () => (sizes.disconnect(), page.removeEventListener("scroll", update));
  }, []);
  // Row i brought into view, drawn or not.
  const reveal = (i: number) => {
    const page = list.current?.closest<HTMLElement>("[data-pages] > div, [data-scroller]"), o = list.current?.getBoundingClientRect();
    if (!page || !o) return;
    const p = page.getBoundingClientRect(), top = o.top + i * rowH.current - p.top;
    page.scrollTop += top < 0 ? top : Math.max(0, top + rowH.current - p.height);
  };
  // A new list, not the same one made again on a render, starts with nothing picked.
  const ids = useMemo(() => tracks.map((t) => t.id).join("\n"), [tracks]);
  useEffect(() => setSel(new Set()), [ids]);
  // ⌘A picks the list the pointer is over, or the one already picked in.
  const hot = useRef(false);
  const typed = useRef({ text: "", at: 0 });
  useEffect(() => {
    const up = () => { if (sweeping) setSweeping(false); };
    // Rows are found under the pointer: WebKit keeps sending a press's moves to the row it began on.
    const sweep = (e: PointerEvent) => {
      if (!list.current?.offsetParent || !sweeping || !(e.buttons & 1)) return;
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("li[data-i]");
      if (row && list.current.contains(row)) setSel(run(anchor.current, (lead.current = +row.dataset.i!)));
    };
    const away = (e: PointerEvent) => {
      if (!list.current?.offsetParent) return;
      const t = e.target as Element, page = list.current.closest<HTMLElement>("[data-pages] > div, [data-scroller]");
      if (list.current.contains(t) || t.closest?.("[role=menu]")) return;
      // Empty space on this list's page, level with it or below it (and below no later list): a box.
      const empty = e.button === 0 && page?.contains(t) && !t.closest("button, a, input, textarea, select, li, [role=separator]") && [...page.querySelectorAll("ol[data-rows]")].filter((o) => o.getBoundingClientRect().top <= e.clientY).pop() === list.current;
      if (empty && page) draw(e, page, e.metaKey || e.ctrlKey || e.shiftKey ? sel : new Set());
      else if (sel.size) setSel(new Set());
    };
    const keys = (e: KeyboardEvent) => {
      if (!list.current?.offsetParent) return;
      // inside: focus is on a row (Tab got there), so the keys work without the pointer over the list.
      const row = list.current.contains(document.activeElement) ? document.activeElement!.closest<HTMLElement>("li[data-i]") : null, inside = !!row;
      if (e.defaultPrevented || (e.target as Element).closest?.("input, textarea, [role=dialog]") || !(sel.size || hot.current || inside)) return;
      const mod = e.metaKey || e.ctrlKey, end = tracks.length - 1, cur = sel.size || !row ? lead.current : +row.dataset.i!; // the picked row, not a stand-in focused while it's drawn
      const by = (e.altKey ? { ArrowDown: end, ArrowUp: -end } : { ArrowDown: 1, ArrowUp: -1 })[e.key] ?? { Home: -end, End: end }[e.key];
      const land = (i: number) => {
        e.preventDefault(), (lead.current = i), (follow.current = inside);
        if (e.shiftKey) setSel(run(anchor.current, i));
        else (anchor.current = i), setSel(new Set([i]));
        reveal(i);
      };
      if (e.key === "Escape") setSel(new Set());
      else if (e.key === "a" && mod) e.preventDefault(), setSel(run(0, end));
      // On a row's play button, Enter is its click, which plays already.
      else if (e.key === "Enter" && sel.size && !(e.target as Element).closest?.("button")) onPlay(Math.min(...sel));
      // The menu key or shift-F10 opens the row's menu, under it.
      else if ((e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) && (sel.size || inside)) {
        e.preventDefault();
        const r = list.current?.querySelector(`li[data-i="${cur}"]`)?.getBoundingClientRect();
        if (r) pointer = [r.left + 48, r.bottom];
        menu(cur);
      }
      else if ((e.key === "Backspace" || e.key === "Delete") && mod && sel.size) {
        e.preventDefault();
        const at = [...sel].sort((a, b) => a - b), ts = at.map((k) => tracks[k]);
        if (playlist) unlist(playlist, at.map((k) => origin?.[k] ?? k), ts);
        else if (from === "liked") unlike(ts);
        else if (from === "local") unfile(ts);
      } else if (by && (sel.size || inside || e.key === "Home" || e.key === "End")) land(Math.max(0, Math.min(end, cur + by)));
      // Typing a title goes to the first that starts with it, as in Finder; a pause starts a new word.
      else if (e.key.length === 1 && e.key !== " " && !mod && !e.altKey) {
        const t = typed.current, q = (t.text = (e.timeStamp - t.at < 1000 ? t.text : "") + e.key.toLowerCase());
        t.at = e.timeStamp;
        const i = tracks.findIndex((x) => x.title.toLowerCase().startsWith(q));
        if (i >= 0) land(i);
      }
    };
    addEventListener("pointerup", up), addEventListener("pointermove", sweep), addEventListener("pointerdown", away), document.addEventListener("keydown", keys); // before App's shortcuts (on window), so ↑ ↓ move a selection
    return () => (removeEventListener("pointerup", up), removeEventListener("pointermove", sweep), removeEventListener("pointerdown", away), document.removeEventListener("keydown", keys));
  }, [sel, sweeping, tracks, onPlay]);
  // The box, kept to the page and redrawn as the pointer moves and every frame (so it follows the scroll).
  // Held past the page's top or bottom, the page scrolls, faster the further out. The rows it touches are
  // worked out from their height, as most aren't drawn. add: the rows picked already, kept with ⌘ or shift.
  const draw = (e: PointerEvent, page: HTMLElement, add: Set<number>) => {
    const x0 = e.clientX, y0 = e.clientY + page.scrollTop;
    let x = x0, y = e.clientY, was = "", frame = 0;
    const paint = () => {
      const p = page.getBoundingClientRect(), o = list.current?.getBoundingClientRect();
      const [left, right] = [Math.max(p.left, Math.min(x0, x)), Math.min(p.right, Math.max(x0, x))];
      const [top, bottom] = [Math.max(p.top, Math.min(y0 - page.scrollTop, y)), Math.min(p.bottom, Math.max(y0 - page.scrollTop, y))];
      if (box.current) Object.assign(box.current.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      const row = (y: number) => Math.max(0, Math.min(tracks.length - 1, Math.floor((y - o!.top) / rowH.current)));
      const [a, b] = o && right > o.left && left < o.right && bottom > o.top && top < o.bottom ? [row(top), row(bottom)] : [0, -1];
      if (`${a} ${b}` !== was) (was = `${a} ${b}`), setSel(new Set([...add, ...(b >= a ? run(a, b) : [])])), b >= a && (anchor.current = lead.current = a);
    };
    const move = (e: PointerEvent) => ((x = e.clientX), (y = e.clientY), paint());
    const step = () => {
      const p = page.getBoundingClientRect();
      page.scrollTop += Math.max(-40, Math.min(40, y < p.top + 16 ? (y - p.top - 16) / 2 : y > p.bottom - 16 ? (y - p.bottom + 16) / 2 : 0));
      paint(), (frame = requestAnimationFrame(step));
    };
    const done = (e: PointerEvent) => (cancelAnimationFrame(frame), move(e), removeEventListener("pointermove", move), removeEventListener("pointerup", done), document.documentElement.classList.remove("select-none"), setBoxing(false));
    addEventListener("pointermove", move), addEventListener("pointerup", done);
    document.documentElement.classList.add("select-none");
    setBoxing(true), setSel(new Set(add)), (frame = requestAnimationFrame(step));
  };
  const pick = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0) return;
    held.current = undefined;
    lead.current = i;
    if (e.shiftKey) return setSel(run(anchor.current, i));
    anchor.current = i;
    if (e.metaKey || e.ctrlKey) return setSel((s) => (s.has(i) ? (s.delete(i), new Set(s)) : new Set(s).add(i)));
    // A row already picked stays with the others, so they can be dragged to a new place together.
    if (onMove && sel.has(i)) return void (held.current = i);
    setSweeping(true);
    setSel(new Set([i]));
  };
  const menu = (i: number) => {
    if (sel.has(i) && sel.size > 1) {
      const at = [...sel].sort((a, b) => a - b);
      return tracksMenu(at.map((k) => tracks[k]), playlist ? { id: playlist, at: at.map((k) => origin?.[k] ?? k) } : undefined);
    }
    anchor.current = lead.current = i;
    setSel(new Set([i]));
    trackMenu(tracks[i], playlist ? { playlist, index: origin?.[i] ?? i } : undefined);
  };
  const num = numbered || plain;
  // The list's one Tab stop: the row picked last, else the first, kept to the rows drawn.
  const tab = Math.min(stop - 1, Math.max(start, sel.size ? lead.current : 0));
  // Focus in the list follows the picked row, once it's drawn (a far jump draws the rows near it a moment later).
  useEffect(() => {
    if (!follow.current && !list.current?.contains(document.activeElement)) return;
    list.current?.querySelector<HTMLElement>(`li[data-i="${tab}"] .hit`)?.focus({ preventScroll: true });
    if (tab === (sel.size ? lead.current : 0)) follow.current = false;
  }, [tab]);
  // Which of Title, Album and Date Added show (by their place in trackCols), and the grid they make.
  const album = !plain && !noAlbum && !slim;
  const flex = [0, ...(album ? [1] : []), ...(added ? [2] : [])];
  const grid = { gridTemplateColumns: `${num ? "28px " : ""}${flex.map((c) => `minmax(0,${cols[c]}fr)`).join(" ")} 32px 56px` };
  return (
    <>
      {header && <TrackHeader grid={grid} num={!!num} flex={flex} played={!!times} order={order} onOrder={onOrder} />}
      {boxing && createPortal(<div ref={box} className="pointer-events-none fixed z-50 rounded-[3px] border border-ink/25 bg-ink/[0.08]" />, document.body)}
      <ol ref={list} data-rows role="listbox" aria-multiselectable aria-label="Songs" onPointerEnter={() => (hot.current = true)} onPointerLeave={() => (hot.current = false)} style={{ paddingTop: start * rowH.current, paddingBottom: Math.max(0, tracks.length - stop) * rowH.current }} className="select-none">
        {tracks.slice(start, stop).map((t, k) => {
          const i = start + k, off = skipped(t);
          const dim = off || unavailable(t);
          return (
            <li
              key={t.id + i}
              // Not mid-sweep: the row a press just picked would start a move in place of the sweep.
              draggable={!!onMove && sel.has(i) && !sweeping}
              onPointerDown={(e) => pick(e, i)}
              {...warmSong(t)}
              onClick={(e) => e.detail === 1 && held.current === i && setSel(new Set([i]))}
              data-i={i}
              onDragStart={(e) => ((e.dataTransfer.effectAllowed = "move"), setDrag(i))}
              onDragOver={(e) => drag !== undefined && (e.preventDefault(), setOver(i))}
              // Cleared here too: the move re-keys the rows, so dragend never reaches the moved one.
              onDrop={() => (drag !== undefined && !sel.has(i) && onMove?.(sel.has(drag) ? [...sel].sort((a, b) => a - b) : [drag], i), setDrag(undefined), setOver(undefined))}
              onDragEnd={() => (setDrag(undefined), setOver(undefined))}
              onContextMenu={(e) => (e.preventDefault(), menu(i))}
              role="option"
              aria-selected={sel.has(i)}
              style={grid}
              className={`group relative grid min-h-12 items-center gap-4 rounded-lg px-3 py-1 transition-colors ${sel.has(i) ? "bg-ink/[0.12]" : "hover:bg-ink/[0.06]"} ${drag === i ? "opacity-40" : ""} ${
                over === i && drag !== undefined && drag !== i ? (drag > i ? "shadow-[inset_0_2px_var(--color-accent)]" : "shadow-[inset_0_-2px_var(--color-accent)]") : ""
              }`}
            >
              <button onClick={(e) => e.detail === 0 && onPlay(i)} onDoubleClick={() => onPlay(i)} aria-label={`Play ${t.title}`} tabIndex={i === tab ? 0 : -1} className="hit" />
              {num && <span className="track-num">{on(t) ? <RowEq /> : i + 1}</span>}
              <div className="@container flex min-w-0 items-center gap-3">
                {!plain && (
                  <button onPointerDown={(e) => e.stopPropagation()} onClick={() => onPlay(i)} tabIndex={-1} aria-label={`Play ${t.title}`} className="relative shrink-0 rounded">
                    <img src={art(t.thumb, 96)} alt="" loading="lazy" draggable={false} className={`size-10 rounded bg-disc object-cover ${dim ? "opacity-40" : ""}`} />
                    <CoverPlay />
                  </button>
                )}
                <div className={`min-w-0 ${dim ? "opacity-45" : ""}`}>
                  <div className={`truncate font-semibold ${on(t) ? "text-accent" : ""}`}>
                    {off && <EyeOff size={14} aria-label="Hidden" className="mr-1.5 inline -translate-y-px text-muted" />}
                    <SongName t={t} tab={-1} />
                  </div>
                  <div className="sys truncate text-[13px] font-medium text-ink/70">
                    {t.rec && <Sparkle size={14} aria-label="Recommended" className="mr-1.5 inline -translate-y-px fill-accent text-accent drop-shadow-[0_0_4px_var(--color-accent)]" />}
                    <Badges t={t} />
                    <Artists list={t.artists} tab={-1} />
                  </div>
                </div>
                {gone(t) && <Unavailable />}
              </div>
              {album && (
                <div className={`min-w-0 truncate text-[13px] text-muted ${dim ? "opacity-45" : ""}`}>
                  {t.album && <button onClick={() => goToAlbum(t)} tabIndex={-1} title={t.album} className="relative max-w-full truncate text-left hover:text-ink hover:underline">{t.album}</button>}
                </div>
              )}
              {added && <div className="min-w-0 truncate text-[13px] text-muted">{t.at && t.at > 1e11 ? ago(t.at) : ""}</div>}
              <LikeButton track={t} mine={!!playlist || from === "liked" || from === "local"} tab={-1} />
              <div className="flex justify-end text-[13px] text-muted tabular-nums">{on(t) && !num ? <RowEq /> : times ? new Date(times[i]).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : t.duration}</div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

const COLUMN_NAMES = ["Title", "Album", "Date Added"];
const COLUMN_KEYS: SortKey[] = ["title", "album", "added"];
// The header over a list's columns, the same grid as its rows. Dragging a divider moves width between the
// two columns beside it; arrows do it from the keyboard.
function TrackHeader({ grid, num, flex, played, order = "custom", onOrder }: { grid: CSSProperties; num: boolean; flex: number[]; played: boolean; order?: TrackSort; onOrder?: (o: TrackSort) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const shares = useSettings((s) => s.trackCols);
  const resizing = useRef<{ x: number; cols: [number, number, number]; per: number }>(undefined);
  const move = (left: number, right: number, by: number) => {
    const cols = [...(resizing.current?.cols ?? useSettings.getState().trackCols)] as [number, number, number];
    const total = flex.reduce((n, c) => n + cols[c], 0);
    const least = total * 0.12; // no column narrower than an eighth or so
    const d = Math.max(least - cols[left], Math.min(cols[right] - least, by));
    cols[left] += d, cols[right] -= d;
    useSettings.setState({ trackCols: cols });
  };
  const divider = (k: number) => {
    const [left, right] = [flex[k - 1], flex[k]];
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={`Resize ${COLUMN_NAMES[left]} and ${COLUMN_NAMES[right]}`}
        // The left column's share of the two, in percent.
        aria-valuenow={Math.round((shares[left] / (shares[left] + shares[right])) * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0 || !row.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const cols = useSettings.getState().trackCols;
          // How wide one share is: the row less its fixed columns, padding and gaps, over the shares shown.
          const fixed = (num ? 28 : 0) + 32 + 56 + 24 + 16 * (flex.length + (num ? 2 : 1));
          resizing.current = { x: e.clientX, cols, per: (row.current.clientWidth - fixed) / flex.reduce((n, c) => n + cols[c], 0) };
          document.documentElement.style.cursor = "col-resize";
        }}
        onPointerMove={(e) => resizing.current && move(left, right, (e.clientX - resizing.current.x) / resizing.current.per)}
        onLostPointerCapture={() => ((resizing.current = undefined), (document.documentElement.style.cursor = ""))}
        onDoubleClick={() => useSettings.setState({ trackCols: TRACK_COLS })}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key];
          if (by) move(left, right, by), e.preventDefault();
        }}
        // Centred in the 16 px gap before its column.
        className="absolute -inset-y-1.5 -left-[14px] z-10 w-3 cursor-col-resize outline-none before:absolute before:inset-y-1.5 before:left-[5px] before:w-0.5 before:rounded-full before:bg-ink/15 before:transition-colors hover:before:bg-accent focus-visible:before:bg-accent"
      />
    );
  };
  // A header that sorts by its column, with ▲ or ▼ beside the one in use; # goes back to the list's own order.
  const head = (key: SortKey, label: ReactNode, align = "") => {
    if (!onOrder) return <span className={`flex min-w-0 truncate ${align}`}>{label}</span>;
    const on = keyOf(order) === key && key !== "custom", Arrow = order.startsWith("-") ? ChevronDown : ChevronUp;
    return (
      <button onClick={() => onOrder(nextOrder(order, key))} aria-label={`Sort by ${typeof label === "string" && label !== "#" ? label : key === "custom" ? "Custom Order" : "Length"}`} className={`flex min-w-0 items-center gap-1 hover:text-ink ${align} ${on ? "text-ink" : ""}`}>
        <span className="truncate">{label}</span>
        {on && <Arrow size={14} strokeWidth={2.6} className="shrink-0 text-accent" />}
      </button>
    );
  };
  return (
    <div ref={row} style={grid} className="mb-2 grid h-9 items-center gap-4 px-3 text-xs font-semibold text-muted select-none">
      {num && head("custom", "#", "justify-end")}
      {flex.map((c, k) => (
        <div key={c} className="relative min-w-0">
          {k > 0 && divider(k)}
          {head(COLUMN_KEYS[c], COLUMN_NAMES[c])}
        </div>
      ))}
      <span />
      {played ? <span className="text-right">Played</span> : head("duration", <Clock3 size={15} aria-label="Length" />, "justify-end")}
    </div>
  );
}

// When a song was added: how long ago this week, the date before that.
function ago(at: number) {
  const s = (Date.now() - at) / 1000;
  const n = (x: number, unit: Intl.RelativeTimeFormatUnit) => new Intl.RelativeTimeFormat(undefined, { numeric: "always" }).format(-Math.floor(x), unit);
  if (s < 60) return "Just now";
  if (s < 3600) return n(s / 60, "minute");
  if (s < 86_400) return n(s / 3600, "hour");
  if (s < 7 * 86_400) return n(s / 86_400, "day");
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// Whether a song's title can lead to an album: a local file only with an album tag.
export const hasAlbum = (t: Track) => !!(t.album || t.albumId || !t.file);
// An album's page. A song kept without the link to it looks it up by name and artist, then keeps the link.
function goToAlbum(t: Track) {
  const here = useStore.getState().stack.at(-1);
  if (t.albumId) return here?.name === "collection" && here.id === t.albumId && !useStore.getState().sheet ? undefined : open({ name: "collection", id: t.albumId }); // already on it
  if (!hasAlbum(t)) return;
  const artist = t.artists[0]?.name ?? "";
  // Failing that (or with no album named, as on a song from a video), the album of the same song (a file's tag may name a slowed version's own "album").
  (t.album ? albumByName(t.album, artist) : Promise.resolve(undefined)).then((id) => id ?? albumBySong(t.title, artist, parseSecs(t.duration))).then(
    (id) => (id ? (keepAlbum(t, id), open({ name: "collection", id })) : notify({ text: "No Page for This Album", detail: t.album ?? t.title })),
    () => notify({ text: "Couldn’t Find This Album", detail: t.album ?? t.title }),
  );
}

// A file keeps the link in its edit, since its row is made afresh from that.
function keepAlbum(t: Track, albumId: string) {
  patch(t.id, { albumId });
  const e = t.file && useLocal.getState().edits[t.file];
  if (e) useLocal.setState((s) => ({ edits: { ...s.edits, [t.file!]: { ...e, albumId } } }));
}

// Mixtape's rule: inside your library (Liked Songs, your playlists, your files) a row has a heart; anywhere
// else a plus, which turns to a filled check once the song is in your library in any way.
const inPlaylists = new WeakMap<LibraryData["playlists"], Set<string>>();
function held(t: Track, s: LibraryData) {
  let keys = inPlaylists.get(s.playlists);
  if (!keys) inPlaylists.set(s.playlists, (keys = new Set(s.playlists.flatMap((p) => p.tracks.flatMap((x) => [x.id, songOf(x)])))));
  return !!t.file || keys.has(t.id) || keys.has(songOf(t));
}
export function LikeButton({ track, mine, tab }: { track: Track; mine?: boolean; tab?: number }) {
  const liked = useLibrary((s) => !!likedAs(track, s.liked));
  const saved = useLibrary((s) => liked || held(track, s));
  // The plus saves to Liked Songs and its toast's View opens Liked Songs; the check opens Saved In.
  const press = () => {
    if (!mine && saved) return savedIn(track);
    toggleLike(track);
    if (!mine) useStore.setState((s) => ({ toast: s.toast && { ...s.toast, undo: undefined } }));
  };
  return (
    <button
      onClick={press}
      tabIndex={tab}
      aria-label={mine ? (liked ? `Unlike ${track.title}` : `Like ${track.title}`) : saved ? `Where ${track.title} is saved` : `Add ${track.title} to Liked Songs`}
      aria-pressed={mine ? liked : saved}
      className={`press relative grid size-8 place-items-center rounded-full text-muted hover:text-ink ${!mine || liked ? "" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"}`}
    >
      {mine ? <Heart size={18} className={liked ? "fill-accent text-accent" : ""} /> : saved ? <Tick /> : <CirclePlus size={18} strokeWidth={1.75} />}
    </button>
  );
}
// Spotify's saved mark: a small accent disc with a check.
const Tick = () => <span className="grid size-[18px] place-items-center rounded-full bg-accent text-paper"><Check size={12} strokeWidth={3.5} /></span>;
const savedIn = (track: Track) => useStore.setState({ dialog: { kind: "saved", track }, toast: undefined });

// Where a song is saved (Mixtape's Saved In, Spotify's Add to Playlist): what holds it, ticked, then every
// other playlist. Ticks wait for Done; Cancel, Escape or a click outside drop them. Rows stay where they
// opened, so they don't jump. Docks bottom-left over the sidebar, above the player bar, at one height.
function SavedIn({ d: { track: t } }: { d: Extract<Dialog, { kind: "saved" }> }) {
  const liked = useLibrary((s) => !!likedAs(t, s.liked));
  const playlists = useLibrary((s) => s.playlists);
  const ns = useSettings((s) => s.look) === "nonchalant"; // in the queue's language (index.css .ns-saved)
  const holds = (p: { tracks: Track[] }) => p.tracks.some((x) => sameSong(x, t));
  const [first, setFirst] = useState(() => new Set([...(liked ? ["liked"] : []), ...playlists.filter(holds).map((p) => p.id)]));
  const [picked, setPicked] = useState(first);
  const pick = (id: string) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const done = () => { if (picked.has("liked") !== liked) toggleLike(t); playlists.forEach((p) => picked.has(p.id) !== holds(p) && flip(p)); closeDialog(); };
  const [q, setQ] = useState("");
  const [name, setName] = useState<string>(); // set while naming a new playlist
  const create = () => { const id = newPlaylist([t], undefined, name!.trim()); if (!id) return; setFirst((f) => new Set([...f, id])); setPicked((f) => new Set([...f, id])); setName(undefined); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), name === undefined ? closeDialog() : setName(undefined));
    addEventListener("keydown", key, true);
    return () => removeEventListener("keydown", key, true);
  }, [name]);
  const found = (name: string) => name.toLowerCase().includes(q.trim().toLowerCase());
  // Most recently changed first (the last song added, or when it was made), fixed at open like the sections.
  const [order] = useState(() => playlists.map((p) => [p.id, p.tracks.reduce((n, x) => Math.max(n, x.at ?? 0), p.at ?? 0)] as const).sort((a, b) => b[1] - a[1]).map(([id]) => id));
  const shown = playlists.filter((p) => !p.made && !p.saved && found(p.name)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const flip = (p: (typeof playlists)[number]) => (holds(p) ? removeFromPlaylist(p.id, p.tracks.flatMap((x, i) => (sameSong(x, t) ? [i] : []))) : addToPlaylist(p.id, [t]));
  const row = (key: string, cover: ReactNode, name: string, detail: string, on: boolean, press?: () => void) => (
    <li key={key}>
      <button onClick={press} disabled={!press} aria-pressed={on} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left enabled:hover:bg-ink/[0.05]">
        <div className="size-10 shrink-0 overflow-hidden rounded-md">{cover}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{name}</div>
          <div className="truncate text-xs text-muted">{detail}</div>
        </div>
        <span className="mr-1 grid size-[18px] shrink-0 place-items-center">{on ? <Tick /> : <span className="size-[17px] rounded-full ring-[1.5px] ring-ink/30 ring-inset" />}</span>
      </button>
    </li>
  );
  const likedRow = found("Liked Songs") && row("liked", <PlaylistCover id="liked" tracks={[]} />, "Liked Songs", plural(useLibrary.getState().liked.length, "song"), picked.has("liked"), () => pick("liked"));
  const list = (ps: typeof playlists) => ps.map((p) => row(p.id, <PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} />, p.name, plural(p.tracks.length, "song"), picked.has(p.id), () => pick(p.id)));
  const head = (text: string) => <li className="hd px-2 pt-3 pb-1 text-xs font-semibold text-muted">{text}</li>;
  const mine = shown.filter((p) => first.has(p.id)), rest = shown.filter((p) => !first.has(p.id));
  const bar = document.querySelector("[data-player]")?.getBoundingClientRect() ?? { left: 8, top: innerHeight - 84 };
  const place: CSSProperties = { left: bar.left, bottom: innerHeight - bar.top + 8, height: Math.min(520, bar.top - 16) };
  return createPortal(
    <div onPointerDown={(e) => e.target === e.currentTarget && closeDialog()} className="fixed inset-0 z-50">
      <div role="dialog" aria-label="Saved In" onKeyDown={(e) => e.stopPropagation()} style={place} className={`${ns ? "ns-saved" : ""} fixed flex w-[340px] animate-enter flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10`}>
        <header className="flex items-start gap-2 px-4 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-bold tracking-tight"><Label title="Saved In" /></h2>
            <p className="truncate text-sm text-muted">{t.title} / {t.artists.map((a) => a.name).join(", ")}</p>
          </div>
        </header>
        <div className="relative mx-4 mt-3">
          <SearchIcon size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a playlist" aria-label="Find a playlist" autoComplete="off" spellCheck={false} className="h-9 w-full rounded-lg bg-ink/[0.06] pr-3 pl-9 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />
        </div>
        <ul className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          <li>
            {name === undefined ? (
              <button onClick={() => setName("")} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm font-semibold hover:bg-ink/[0.05]">
                <span className="grid size-10 place-items-center rounded-md bg-ink/[0.06]"><Plus size={18} /></span> New Playlist
              </button>
            ) : (
              <form onSubmit={(e) => (e.preventDefault(), name.trim() && create())} className="flex items-center gap-3 px-2 py-1.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-ink/[0.06]"><Plus size={18} /></span>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={() => !name.trim() && setName(undefined)} placeholder="Playlist name" aria-label="New playlist name" autoComplete="off" spellCheck={false} className="h-10 min-w-0 flex-1 bg-transparent text-sm font-semibold caret-accent outline-none placeholder:font-normal placeholder:text-muted" />
                <button disabled={!name.trim()} className="press px-1 text-sm font-semibold text-accent transition-colors disabled:text-muted/50">Create</button>
              </form>
            )}
          </li>
          {(t.file || (first.has("liked") && likedRow) || mine.length > 0) && head("Saved in")}
          {t.file && row("local", <span className="grid size-full place-items-center bg-ink/[0.06]"><HardDrive size={18} /></span>, "Local Files", "On this computer", true)}
          {first.has("liked") && likedRow}
          {list(mine)}
          {((!first.has("liked") && likedRow) || rest.length > 0) && head("Recently updated")}
          {!first.has("liked") && likedRow}
          {list(rest)}
        </ul>
        <footer className="flex justify-end gap-2 border-t border-ink/10 px-4 py-3">
          <button onClick={closeDialog} className={quiet}>Cancel</button>
          <button onClick={done} className={`${btn} bg-accent text-paper`}>Done</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

// A row of album (or playlist) cards that scrolls sideways, or a grid of them. remember: opening one
// from search adds it to Recent Searches.
const ROW = "-mx-8 -mt-1 flex gap-5 overflow-x-auto px-8 pt-1 pb-2 [scrollbar-width:none]";
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-5 gap-y-6";
function Albums({ items, grid, remember, className }: { items: Album[]; grid?: boolean; remember?: boolean; className?: string }) {
  const pick = (a: Album) => remember && addRecentSearch({ id: a.id, kind: "album", title: a.title, subtitle: a.by, thumb: a.thumb });
  return (
    <div className={className ?? (grid ? GRID : ROW)}>
      {items.map((a) => (
        <div key={a.id} onContextMenu={(e) => (e.preventDefault(), albumMenu(a))} className={`group relative ${grid || className ? "" : "w-44 shrink-0"}`}>
          <button onClick={() => (pick(a), open({ name: "collection", id: a.id }))} className="press block w-full rounded-xl text-left">
            <div className="overflow-hidden rounded-xl bg-ink/[0.06]">
              <img src={art(a.thumb, 400)} alt="" decoding="async" className="aspect-square w-full object-cover" />
            </div>
            <div className="sys mt-2.5 truncate text-[16px] font-semibold tracking-[-0.01em]">{a.title}</div>
            <div className="sys truncate text-[14px] text-muted">{[a.kind, a.year ?? a.by].filter(Boolean).join(" · ")}</div>
          </button>
          {/* Sits on the cover's bottom-right corner. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
            <button
              onClick={() => (pick(a), playCollection(a.id))}
              aria-label={`Play ${a.title}`}
              className="pointer-events-auto absolute right-2 bottom-2 grid size-11 translate-y-1 place-items-center rounded-full bg-white text-black opacity-0 shadow-lg shadow-black/25 transition-[opacity,translate,scale] duration-200 ease-(--ease-out) group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 active:scale-95"
            >
              <Play size={18} className="ml-0.5 fill-current" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ArtistCards({ items, grid, remember, className }: { items: SearchArtist[]; grid?: boolean; remember?: boolean; className?: string }) {
  return (
    <div className={className ?? (grid ? GRID : ROW)}>
      {items.map((a) => (
        <button
          key={a.id || a.name}
          onClick={() => (remember && addRecentSearch({ id: a.id, kind: "artist", title: a.name, thumb: a.thumb }), open({ name: "artist", id: a.id, by: a.name }))}
          {...warm(a)}
          className={`press group text-center ${grid || className ? "" : "w-36 shrink-0"}`}
        >
          <div className="aspect-square w-full overflow-hidden rounded-full bg-ink/[0.06]">
            {a.thumb && <img src={art(a.thumb, 300)} alt="" decoding="async" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />}
          </div>
          <div className="mt-2.5 truncate font-semibold">{a.name}</div>
          <div className="text-xs text-muted">Artist</div>
        </button>
      ))}
    </div>
  );
}

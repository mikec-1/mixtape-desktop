import { safeLsGet, safeLsSet } from "../storage";
import { steerDiscover, blendDiscover, discoverReels, type Direction, type Prompt } from "../discover";
import { DiscoverVisual } from "./discoverVisual";
import { isDeezer, foundWhenPlayed, album as deezerAlbum, original, tryAnother, genreOf, youtubeId, known, releaseDates, withGuests, useOriginals, topSongs as dzTop, featuringSongs as dzFeaturing, genreArtists, covers as coversFor } from "../deezer";
import { useYtMusic, collection as ytCollection, myCollection, myPlaylists, asSongs, type MyList, type Track, charts, trendingQuick, lastTrending, topArtists, lastTopArtists, newReleases, type Hit, search, type Album, type SearchArtist, searchSongs, searchKind, searchYouTube, isAlternateVersion, suggestions, art, shownAs, useSwaps, radio, artistByName, type Artist, home, lastHome, useYtPrefs, genre as genrePage, artist, topSongs, useNames, nameOf, discography, moods, type Mood, moodLists, albumByName, albumBySong, parseSecs } from "../yt";
import { idbGet, idbPut, report, addRecentSearch, startRadio, stationFromSong, stationFromTracks, stationDisplayName, uniqueCoverThumbs, open, useStore, useRecentSearches, useOnline, useHistory, useSettings, play, likeAll, removeFromPlaylist, useLibrary, newPlaylist, addToPlaylist, enqueue, moveInQueue, removeFromQueue, locate, patch, likedAs, toggleLike, toggleHide, notify, toggleSave, hueOf, easeAccent, radioFrom, shufflePlay, firstPlayable, usePaused, toggle, toggleListShuffle, toggleShuffle, follower, calm, onSysCalm, sysCalm, useRecents, showLibrary, NONSTOP, go, plays, type Library as LibraryData, skipped, subscribeAudio, audio, audioSnapshot, type Playlist, keepUp, useRooms, radioList, type Play as PlayRow, stationOf, useAudio, libraryKey, type TrackSort, fill as fillIn, type LibraryFilter, newFolder, back, type LibrarySort, type LibraryKind, moveToFolder, type View, togglePin, duplicatePlaylist, deletePlaylist, deleteFolder, toggleGenre, toggleFollow, type SortKey, setCover, setTwin, setPublic, renamePlaylist, describePlaylist, sortPlaylist, movePlaylistTrack, copyPlaylist, followSaved, unshared, renameFolder, warm as fetchAhead, toggleBlock, jump, clearQueue, useMissing, unavailable, gone, TRACK_COLS, type Dialog, preview, showDiscoverReel, useDiscoverMode, setDiscoverAuto, startDiscover, stepDiscover, toggleDiscover, stopPreview, warmPreview, usePreview, PREVIEW } from "../store";
import { t as tx, tLang, useT, useLang, getLang, tc, tcWord, fmtNumber, fmtDate, type Lang, type PlainKey } from "../i18n";
import { useState, useEffect, useMemo, Fragment, useRef, useLayoutEffect, type ReactNode, type CSSProperties, type RefObject, createContext, useContext, useSyncExternalStore, Children, lazy, Suspense } from "react";
import { isLink, readLink, importLink, songOf, sameSong, spotifyMonthlyListeners } from "../import";
import { fromLink, jamFromLink, useAccount, setProfile, canSignIn, sharedPlaylist, sharedLink, playlistLink, itemLink, shorter, viewLink, syncSoon, inApp, type Profile } from "../account";
import { itemOf } from "../routes";
import { Repeat1, AudioWaveform, Search as SearchIcon, X, Play, SkipForward, type LucideIcon, Check, Trash2, ChevronRight, Plus, ListPlus, ListMusic, ListStart, ListEnd, Radio, ArrowUp, ArrowDown, ListX, FileSearch, CirclePlay, RefreshCw, PencilLine, MicVocal, HeartOff, Heart, ListMinus, Eye, EyeOff, UserRound, Disc3, ScanSearch, CircleMinus, CirclePlus, Ellipsis, Pause, Shuffle, Sparkle, ChevronDown, HardDrive, History as HistoryIcon, Infinity as Endless, Import, FolderPlus, Link, ArrowUpDown, LayoutGrid, List, Pin, Folder as FolderIcon, Maximize2, PinOff, FolderInput, Copy, UserMinus, ArrowUpRight, ImagePlus, ImageOff, Lock, Globe, ZoomOut, ZoomIn, AudioLines, BadgeCheck, UserCheck, UserPlus, CircleCheck, Ban, User, FolderOpen, CircleAlert, GripVertical, RotateCw, ChevronUp, Clock3, Compass, BarChart3 } from "lucide-react";
import { useOffline, removeDownload, download, canDownload, progress } from "../offline";
import { removeFiles, useLocal, fileTrack, canHaveFiles, addFolder, localTracks, useLocalTracks, rescan } from "../local";
import { useJam, jamAdd, slimTrack, type JamTrack, jamJump, jamMove, jamRemove } from "../jam";
import { createPortal } from "react-dom";
import { bars, eqBars, Mark } from "../mark";
import { genresOf, useGenres, learn } from "../genres";
import { shuffled, useWeekly, weeklyReady, weekOf, keepWeek, keepWeekCover } from "../weekly";
import { Bars, stillOf } from "../bars";
import type { Card } from "../alert";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { emitTo, listen } from "@tauri-apps/api/event";
import { safeImageUrl, avatarSrc } from "../avatar";
import { canWrite, connect, WRITE, syncLinked, useSpotify } from "../spotify";
import { open as openFile } from "@tauri-apps/plugin-dialog";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { editLyrics } from "./nowPlaying";
import { dropRemixes } from "../remix";
import { boostLibraryMatches, looksLikeLyricQuery, mergeLyricMatches, searchByLyrics, type LyricHit } from "../lyricSearch";
import { artistInGenre, isLiveSet, isSpamTrack, loadExplore, peekExplore, prefetchExplore, profileFor, type Depth } from "../explore";
import { isSoundCloud } from "../soundcloud";
import { review, Band, newSheet, Modal, closeDialog } from "./dialogs";
import { spanStart, replay } from "./history";
import { solid, Switch, quiet, btn, SoundSide } from "./settings";
import { Avatar } from "./profile";

export { Mark };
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
  const mine = useMyLists(on), tr = useT(), lang = useLang();
  return useMemo(() => (on ? [{ id: "VLLM", title: tr("core.likedMusic") } as MyList, ...mine] : []).map((l, i): Item => ({ key: `yt:${l.id}`, kind: "album", id: l.id, title: l.title, sub: tr("core.ytPlaylistSub"), at: -i, creator: "", thumb: l.thumb })).filter((i) => !q || fold(i.title).includes(fold(q))), [on, mine, q, lang]);
}
const listFmtCache: Partial<Record<Lang, Intl.ListFormat>> = {};
const listFmt = (lang: Lang = getLang()) => (listFmtCache[lang] ??= new Intl.ListFormat(lang, { style: "long", type: "conjunction" }));
const fmtList = (items: string[], lang: Lang = getLang()) => listFmt(lang).format(items);
const GENRE_KEYS: Record<string, PlainKey> = {
  Pop: "core.genre.Pop",
  "Hip-Hop": "core.genre.HipHop",
  Rock: "core.genre.Rock",
  Indie: "core.genre.Indie",
  Electronic: "core.genre.Electronic",
  House: "core.genre.House",
  "R&B": "core.genre.RnB",
  Jazz: "core.genre.Jazz",
  Classical: "core.genre.Classical",
  "K-Pop": "core.genre.KPop",
  Country: "core.genre.Country",
  Metal: "core.genre.Metal",
  Latin: "core.genre.Latin",
};
export const genreLabel = (id: string, lang: Lang = getLang()) => (GENRE_KEYS[id] ? tLang(lang, GENRE_KEYS[id]) : id);
const KIND_KEYS: Record<string, PlainKey> = {
  Album: "core.kind.Album",
  Single: "core.kind.Single",
  EP: "core.kind.EP",
  Playlist: "core.kind.Playlist",
  Song: "core.kind.Song",
  Artist: "core.kind.Artist",
  Video: "core.kind.Video",
};
const kindLabel = (k?: string, lang: Lang = getLang()) => (k && KIND_KEYS[k] ? tLang(lang, KIND_KEYS[k]) : k);
// Runs fn whenever deps change; responses for superseded deps are dropped. Keeps old data while reloading.
export function useAsync<T>(fn: () => Promise<T> | undefined, deps: unknown[]) {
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
export const genres = [
  ["Pop", "#dc148c"],
  ["Hip-Hop", "#ba5d07"],
  ["Rock", "#e91429"],
  ["Indie", "#608108"],
  ["Electronic", "#0d73ec"],
  ["House", "#00a86b"],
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
export const isEditQuery = (q: string) =>
  /\b(remix|rmx|tiktok|tik\s*tok|edit|slowed|sped\s*up|speed\s*up|nightcore|mashup|bootleg|flip|rework|unreleased|leak|bass\s*boosted|reverb|hardstyle|jersey\s*club|phonk|acoustic|live|cover|karaoke|instrumental|8d|extended|version)\b/i.test(q);
const OFFICIAL_VIDEO = /\b(?:official(?:\s+music|\s+lyric)?\s*(?:video|audio|visuali[sz]er)|music\s*video|visuali[sz]er)\b/i;
export function filterYouTubeEdits(ytTracks: Track[], officialSongs: Track[]): Track[] {
  const ids = new Set(officialSongs.map((t) => t.id));
  return ytTracks.filter((t) => {
    if (ids.has(t.id)) return false;
    if (OFFICIAL_VIDEO.test(t.title) && !isAlternateVersion(t.title)) return false;
    return true;
  });
}
const TABS: Record<"all" | "songs" | "albums" | "artists" | "playlists" | "youtube", PlainKey> = { all: "core.all", songs: "common.songs", albums: "app.albums", artists: "app.artists", playlists: "app.playlists", youtube: "core.youtube" };
const EMPTY_TAB: Record<"songs" | "albums" | "artists" | "playlists" | "youtube", PlainKey> = { songs: "core.noSongsFound", albums: "core.noAlbumsFound", artists: "core.noArtistsFound", playlists: "core.noPlaylistsFound", youtube: "core.noYouTubeFound" };
const RECENT_KIND_KEYS: Record<"query" | "artist" | "album" | "track", PlainKey> = { query: "app.search", artist: "core.kind.Artist", album: "core.kind.Album", track: "core.kind.Song" };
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
async function searchOrLink(q: string): Promise<{ found: Found; songs: Track[]; skipCache?: boolean }> {
  const empty: Found = { top: undefined, songs: [], albums: [], artists: [], playlists: [] };
  const r = await readLink(q).catch((e: Error) => e);
  if (r instanceof Error || (r && "name" in r)) return void importLink(q, r), { found: empty, songs: [], skipCache: true };
  if (r && "view" in r) return open(r.view), { found: empty, songs: [], skipCache: true };
  if (r && "song" in r) {
    const found: Found = { top: { id: r.song.id, title: r.song.title, sub: ["Song", r.song.artists.map((a) => a.name).join(", ")].join(" • "), thumb: r.song.thumb, track: r.song }, songs: [r.song], albums: [], artists: [], playlists: [] };
    return { found, songs: [r.song] };
  }
  const found = await search(q);
  return { found, songs: found.songs };
}
type Items = (Track & Album & SearchArtist)[];
export function Search() {
  const tr = useT();
  const lang = useLang();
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
  const linkHit = isLink(term);
  const key = `${tab}:${term}`;
  // Tagged with its pill: the last pill's results stay up while the next one's load, and aren't its kind.
  const { data, error, loading } = useAsync(
    () =>
      ok && (linkHit || !kept.has(key))
        ? (linkHit
            ? searchOrLink(term).then((r) => {
                if (r.songs.length && tab !== "all" && tab !== "songs") setTab("all");
                const val = tab === "songs" ? r.songs : r.found;
                return { tab: tab === "songs" || tab === "all" ? tab : ("all" as const), v: r.skipCache ? val : keep(key, val) };
              })
            : (tab === "all" ? search(term) : tab === "songs" ? searchSongs(term) : tab === "youtube" ? searchYouTube(term) : searchKind(term, KINDS[tab])).then((v) => ({ tab, v: keep(key, v) })))
        : undefined,
    [key, online],
  );
  const shown = kept.get(key) ?? (data?.tab === tab ? data.v : undefined);
  const all = tab === "all" ? (shown as Found | undefined) : undefined;
  const list = tab !== "all" ? (shown as Items | undefined) : undefined;
  const editSearch = tab === "all" && !!ok && !linkHit && isEditQuery(term);
  const ytEdits = useAsync(() => (editSearch ? searchYouTube(term).catch(() => [] as Track[]) : undefined), [editSearch && term, online]).data;
  const lyricSearch = (tab === "all" || tab === "songs") && !!ok && !linkHit && looksLikeLyricQuery(term);
  const lyricHits = useAsync(() => (lyricSearch ? searchByLyrics(term).catch(() => [] as LyricHit[]) : undefined), [lyricSearch && term, online]).data;
  const rawTop = picked.get(term) ?? all?.top;
  const rawSongs = useMemo(() => all?.songs ?? (tab === "songs" ? ((list as Track[] | undefined) ?? []) : []), [all?.songs, tab, list]);
  const liked = useLibrary((s) => s.liked);
  const playlists = useLibrary((s) => s.playlists);
  const played = useHistory((s) => s.recent);
  const libraryPool = useMemo(() => [...liked, ...playlists.flatMap((p) => p.tracks), ...played], [liked, playlists, played]);
  const { top: mergedTop, songs: shownSongs, badges: lyricBadges } = useMemo(() => {
    const boosted = term ? boostLibraryMatches(term, rawTop, rawSongs, libraryPool) : { top: rawTop, songs: rawSongs };
    return lyricSearch && lyricHits?.length ? mergeLyricMatches(term, boosted.top, boosted.songs, lyricHits) : { ...boosted, badges: new Map<string, string>() };
  }, [lyricSearch, lyricHits, term, rawTop, rawSongs, libraryPool]);
  const top = picked.get(term) ?? mergedTop;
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
  const ytEditsShown = useMemo(
    () => (ytEdits ? filterYouTubeEdits(ytEdits, [top?.track, ...shownSongs].filter((x): x is Track => !!x)) : []),
    [ytEdits, top?.track, shownSongs],
  );
  // The top 3 songs start fetching, one after another so the queue's own fetches still get through: almost every pick.
  const first = (all ? [top?.track, ...shownSongs] : tab === "songs" ? shownSongs : tab === "youtube" ? (list as Track[] | undefined) ?? [] : []).filter((t): t is Track => !!t).slice(0, 3);
  useEffect(() => {
    let gone = false;
    void (async () => { for (const t of first) if (!gone) await browsing(t); })();
    return () => void (gone = true);
  }, [first.map((t) => t.id).join()]);
  // An artist on top fills the rows from their page, as on Spotify: their albums, and their "Fans might also like"
  // rather than strangers who share the name (and it warms the page for the click).
  const byArtist = !!top && !top.track && top.id.startsWith("UC");
  const pageHit = useAsync(() => (byArtist ? loadArtist(top!.id, top!.title).page.then((p) => ({ id: top!.id, p })) : undefined), [byArtist && top!.id]).data;
  const page = byArtist && pageHit?.id === top!.id ? pageHit.p : undefined;
  const artists = !all ? [] : !byArtist ? all.artists : page?.fans.length ? page.fans : page ? all.artists.filter((a) => a.id !== top!.id) : [];
  const albums = !all ? [] : [...all.albums, ...(byArtist && page ? page.albums.filter((a) => !all.albums.some((b) => b.id === a.id)) : [])];
  // The first songs found get their titles as released (deezer.ts original).
  useEffect(() => void original(((all || tab === "songs" ? shownSongs : undefined) ?? []).slice(0, 10)), [all, shownSongs, tab]);
  // A song's Mixtape link shows as the song's title once it's found, not as the address.
  const shownQuery = itemOf(query)?.kind !== "song" ? query : (term === query.trim() && !loading && top?.track?.title) || (query.startsWith("mixtape:") ? "" : query);
  const typed = query.toLowerCase();
  // A typed search that led to a card you opened (typed "drake", opened Drake) shows only as the card.
  const things = recents.filter((r) => r.kind !== "query"), queries = recents.filter((r) => r.kind === "query" && !things.some((x) => x.title.toLowerCase() === r.id));
  const forget = (id: string) => useRecentSearches.setState((s) => ({ items: s.items.filter((x) => x.id !== id) }));
  // A searched link is remembered as the song it found, not as the link.
  useEffect(() => void (isLink(term) && top?.track && recents.some((r) => r.id === term.toLowerCase()) && (forget(term.toLowerCase()), rememberTrack(top.track))), [top]);
  // The albums of the songs you played last, one card each.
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
          value={shownQuery}
          onChange={(e) => (useStore.setState({ query: e.target.value }), setTyping(true), setPick(-1))}
          onKeyDown={(e) => {
            const n = options.length;
            if (n && (e.key === "ArrowDown" || e.key === "ArrowUp")) e.preventDefault(), setPick((i) => (i + (e.key === "ArrowDown" ? 1 : n - 1 + (i < 0 ? 1 : 0))) % n);
            else if (n && e.key === "Escape") e.stopPropagation(), setTyping(false);
            else if (e.key === "Enter" && query.trim()) options[pick] !== undefined ? choose(options[pick]) : go(query.trim());
          }}
          placeholder={tr("app.search")}
          aria-label={tr("app.search")}
          name="q"
          autoComplete="off"
          spellCheck={false}
          className={ns ? "ns-q w-full bg-transparent outline-none" : "w-full bg-transparent text-display text-[clamp(56px,8cqw,80px)]! caret-brand outline-none placeholder:text-muted"}
        />
        {ns && <p className="ns-kick mt-3.5">{tr("core.searchKick")}</p>}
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
          {Object.entries(TABS).map(([id, key]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id as keyof typeof TABS)} className={tabButton(tab === id)}>
              {tr(key)}
            </button>
          ))}
        </div>
      ) : (
        <>
          {recents.length > 0 && (
            <Section title={tr("core.recentSearches")} big action={<button onClick={() => useRecentSearches.setState({ items: [] })} className={soft}>{tr("common.clear")}</button>}>
              {/* What you typed is a pill; what you opened from the results is a card. */}
              {queries.length > 0 && (
                <div className={`flex flex-wrap gap-2 ${things.length ? "mb-6" : ""}`}>
                  {queries.map((r) => (
                    <span key={r.id} className="flex h-9 items-center rounded-full bg-ink/[0.09] transition-colors hover:bg-ink/[0.14]">
                      <button onClick={() => go(r.title)} className="press h-full max-w-64 truncate pr-1 pl-3.5 text-[13px] font-semibold">{r.title}</button>
                      <button onClick={() => forget(r.id)} aria-label={tr("core.removeName", { name: r.title })} className="press mr-1.5 grid size-6 place-items-center rounded-full text-muted hover:bg-ink/10 hover:text-ink"><X size={13} /></button>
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
                        <div className="truncate text-[13px] text-muted">{r.subtitle ?? tr(RECENT_KIND_KEYS[r.kind])}</div>
                      </button>
                      <button
                        onClick={() => forget(r.id)}
                        aria-label={tr("core.removeName", { name: r.title })}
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
              <ShelfTitle id="Recently Played" title={tr("core.recentlyPlayed")} big open={opened.includes("played")} run={playedAlbums.length > 6 ? flip("played") : undefined} />
              <Albums items={opened.includes("played") ? playedAlbums : playedAlbums.slice(0, 8)} grid className={opened.includes("played") ? ALL : SIX} />
            </section>
          )}
          <section className="mt-12 grid gap-3">
            <ShelfTitle id={ns ? "Browse All" : "Browse"} title={ns ? tr("core.browseAll") : tr("app.browse")} big open={opened.includes("browse")} run={flip("browse")} />
            <div className={`grid covers c4 gap-4 ${opened.includes("browse") ? "" : "one"}`}>
              {genres.slice(0, opened.includes("browse") ? undefined : 10).map(([g], i) => (
                <Tile key={g} name={genreLabel(g, lang)} colour={GENRE_FUN[i]} under="" genre={g} run={() => open({ name: "genre", id: g })} />
              ))}
            </div>
          </section>
        </>
      )}
      {error && <div title={error}><Empty className="mt-6" title={tr("core.searchFailedTitle")} text={tr("profile.loadErrText")} /></div>}

      {term && (all || list) && (
        <div aria-busy={loading} className={`transition-opacity duration-200 ${loading ? "opacity-40" : ""}`}>
          {all ? (
            <>
              {/* Old Mixtape's order: Top Result + Songs, Featuring <Artist>, Albums, Playlists, Fans Also Like / Artists. */}
              <div className={`grid gap-x-6 ${top ? "@3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}>
                {top && <Section title={tr("core.topResult")} big><TopResult hit={top} lyricMatch={top.track ? lyricBadges.get(top.track.id) : undefined} /></Section>}
                {shownSongs.length > 0 && (
                  <Section title={tr("common.songs")} run={more("songs")} big>
                    <TrackList tracks={shownSongs.slice(0, 4)} header={false} noAlbum={!!top} lyricMatches={lyricBadges.size ? lyricBadges : undefined} onPlay={playFrom(shownSongs)} />
                  </Section>
                )}
              </div>
              {ytEditsShown.length > 0 && (
                <Section title={tr("core.youtubeEdits")} run={more("youtube")} big>
                  <TrackList tracks={ytEditsShown.slice(0, 5)} header={false} noAlbum exact onPlay={playFrom(ytEditsShown)} />
                </Section>
              )}
              {(() => {
                const feat = byArtist
                  ? { id: top!.id, name: top!.title, tracks: page?.songs.length ? page.songs : all.songs.filter((s) => s.artists.some((a) => sameArtistName(a.name, top!.title))) }
                  : top?.track?.artists[0]
                    ? { id: top.track.artists[0].id, name: top.track.artists[0].name, tracks: all.songs.filter((s) => s.artists.some((a) => sameArtistName(a.name, top.track!.artists[0].name))) }
                    : all.artists[0]?.name.toLowerCase() === term.trim().toLowerCase()
                      ? { id: all.artists[0].id, name: all.artists[0].name, tracks: all.songs.filter((s) => s.artists.some((a) => sameArtistName(a.name, all.artists[0].name))) }
                      : undefined;
                if (!feat) return null;
                return <ArtistStationsRow key={feat.id || feat.name} artist={{ id: feat.id, name: feat.name }} seedTracks={feat.tracks} title={tr("core.featuringArtist", { name: feat.name })} />;
              })()}
              {albums.length > 0 && <Section title={tr("app.albums")} run={more("albums")} big><Albums items={albums} remember /></Section>}
              {all.playlists.length > 0 && <Section title={tr("app.playlists")} run={more("playlists")} big><Albums items={all.playlists} remember /></Section>}
              {artists.length > 0 && <Section title={byArtist && page?.fans.length ? tr("core.fansAlsoLike") : tr("app.artists")} run={more("artists")} big><ArtistCards items={artists} remember /></Section>}
            </>
          ) : tab === "songs" ? (
            !shownSongs.length ? (
              <Empty className="mt-8" title={tr(EMPTY_TAB.songs)} text={tr("core.nothingMatches", { term })} />
            ) : (
              <div className="mt-6">
                <TrackList tracks={shownSongs} onPlay={playFrom(shownSongs)} lyricMatches={lyricBadges.size ? lyricBadges : undefined} />
              </div>
            )
          ) : !list?.length ? (
            <Empty className="mt-8" title={tr(EMPTY_TAB[tab as Exclude<keyof typeof TABS, "all">])} text={tr("core.nothingMatches", { term })} />
          ) : (
            <div className="mt-6">
              {tab === "youtube" ? <TrackList tracks={list} onPlay={playFrom(list)} noAlbum exact /> : tab === "artists" ? <ArtistCards items={list} grid remember /> : <Albums items={list} grid remember />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// The big card for the best match: round art for an artist, square for the rest, and a play button for what plays.
function TopResult({ hit, lyricMatch }: { hit: Hit; lyricMatch?: string }) {
  const tr = useT(), lang = useLang();
  const artist = hit.id.startsWith("UC"), [kind, ...rest] = hit.sub.split(" • ");
  const playable = hit.track || !artist, ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`group relative ${ns ? "ns-top" : ""} rounded-2xl bg-ink/[0.05] p-5 transition-colors duration-200 hover:bg-ink/[0.09]`}>
      <button onClick={() => openHit(hit)} {...(hit.track ? warmSong(hit.track) : artist ? warm({ id: hit.id, name: hit.title }) : {})} className="press block w-full text-left">
        <img src={art(hit.thumb, 400)} alt="" className={`size-24 bg-disc object-cover shadow-lg shadow-black/20 ${artist ? "rounded-full" : "rounded-lg"}`} />
        <div className="mt-5 line-clamp-2 text-[32px] leading-tight font-extrabold tracking-[-0.03em] text-balance">{hit.title}</div>
        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted">
          <span className="shrink-0 rounded-full bg-ink/[0.09] px-2.5 py-0.5 text-[13px] font-semibold text-ink">{kindLabel(kind, lang) ?? kind}</span>
          {lyricMatch !== undefined && <span className="shrink-0 rounded-full bg-ink/[0.09] px-2.5 py-0.5 text-[12px] font-semibold text-ink/85">{tr("core.lyricsMatch")}</span>}
          <span className="truncate">{rest.join(" • ")}</span>
        </div>
        {lyricMatch && <div className="mt-2 truncate text-[13px] italic text-muted">“{lyricMatch}”</div>}
      </button>
      {playable && (
        <button
          onClick={() => (hit.track ? openHit(hit) : playCollection(hit.id))}
          aria-label={tr("np.playSong", { title: hit.title })}
          className="absolute right-5 bottom-5 grid size-12 translate-y-1 place-items-center rounded-full bg-brand text-white opacity-0 shadow-[0_8px_16px_-6px_rgb(0_0_0/0.45)] transition-[opacity,translate,scale] duration-200 ease-(--ease-out) group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 active:scale-95"
        >
          <Play size={20} className="ml-0.5 fill-current" />
        </button>
      )}
    </div>
  );
}
const playCollection = (id: string) => collection(id).then((c) => play(c.tracks, 0), report);
export const count = (n: number, lang: Lang = getLang()) => tc("song", n, lang);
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
addEventListener("contextmenu", (e) => { if (e.clientX || e.clientY) pointer = [e.clientX, e.clientY]; }, true);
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
      const rows = [...document.querySelectorAll<HTMLElement>("[data-menu] > div > [role=menuitem]:enabled, [data-menu] > [data-strip] > [role=menuitem]:enabled")], i = rows.indexOf(document.activeElement as HTMLElement), down = e.key === "ArrowDown";
      rows.at(i < 0 ? (down ? 0 : -1) : (i + (down ? 1 : -1)) % rows.length)?.focus();
    };
    addEventListener("keydown", keys, true);
    return () => removeEventListener("keydown", keys, true);
  }, [menu]);
  if (!menu) return null;
  return (
    // Scrolling outside leaves it open and scrolls whatever's under the pointer, every tick of the gesture.
    <div className="fixed inset-0 z-[140]" onPointerDown={(e) => e.target === e.currentTarget && close()} onContextMenu={(e) => e.target === e.currentTarget && close()} onWheel={(e) => {
      if (e.target !== e.currentTarget) return;
      for (let el = document.elementsFromPoint(e.clientX, e.clientY)[1] as HTMLElement | null; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el.scrollBy({ top: e.deltaY, left: e.deltaX });
    }}>
      <MenuList items={menu.items} close={close} at={menu.at} />
    </div>
  );
}
export type MenuRect = { left: number; right: number; top: number; bottom: number };

// Places a root menu or picker inside [pad, viewport - pad] on all sides, flipping above/left when near edges.
export function placeMenu(at: number[], size: { w: number; h: number }, viewport: { w: number; h: number }, pad = 8) {
  const maxW = Math.max(0, viewport.w - 2 * pad), maxH = Math.max(0, viewport.h - 2 * pad);
  const w = Math.min(size.w, maxW), h = Math.min(size.h, maxH);
  const isPicker = at[2] !== undefined, up = at[1] + h > viewport.h - pad;
  const rawTop = isPicker ? (up ? at[2] - h : at[1]) : up ? (at[1] - h >= pad ? at[1] - h : viewport.h - pad - h) : at[1];
  const top = Math.max(pad, Math.min(rawTop, Math.max(pad, viewport.h - pad - h)));
  const endAligned = !!at[4], flipLeft = !endAligned && !isPicker && at[0] + w > viewport.w - pad && at[0] - w >= pad;
  const rawLeft = endAligned ? at[4] - w : flipLeft ? at[0] - w : at[0];
  const left = Math.max(pad, Math.min(rawLeft, Math.max(pad, viewport.w - pad - w)));
  const alignRight = endAligned || flipLeft;
  return { left, top, maxW, maxH, scrollY: size.h > maxH, origin: `${up ? "bottom" : "top"} ${alignRight ? "right" : "left"}` };
}

// Places a submenu beside its parent menu, flipping left when near the right edge and shifting vertically into [pad, viewport - pad].
export function placeSubmenu(trigger: MenuRect, parentMenu: MenuRect, size: { w: number; h: number }, viewport: { w: number; h: number }, pad = 8, gap = 4, padY = 6) {
  const maxW = Math.max(0, viewport.w - 2 * pad), maxH = Math.max(0, viewport.h - 2 * pad);
  const w = Math.min(size.w, maxW), h = Math.min(size.h, maxH);
  const rightX = parentMenu.right + gap, leftX = parentMenu.left - gap - w;
  const side: "left" | "right" = rightX + w <= viewport.w - pad ? "right" : leftX >= pad ? "left" : viewport.w - pad - rightX >= parentMenu.left - gap - pad ? "right" : "left";
  const x = Math.max(pad, Math.min(side === "right" ? rightX : leftX, Math.max(pad, viewport.w - pad - w)));
  const y = Math.max(pad, Math.min(trigger.top - padY, Math.max(pad, viewport.h - pad - h)));
  return { left: x - trigger.left, top: y - trigger.top, x, y, maxW, maxH, scrollY: size.h > maxH, side };
}

// Kept inside the window: opens up or left of the pointer, and submenus flip/clamp into the viewport on all edges.
function MenuList({ items: all, close, at }: { items: Entry[]; close: () => void; at?: number[] }) {
  // A divider only between rows: menus built from parts (itemMenu) can leave one at an end, or two together.
  const items = all.filter((e, i) => e.item !== "Separator" || (i > 0 && i < all.length - 1 && all[i + 1].item !== "Separator" && all.slice(0, i).some((x) => x.item !== "Separator")));
  const [open, setOpen] = useState<number>(), box = useRef<HTMLDivElement>(null);
  const hasSub = items.some((e) => e.items), long = at && !hasSub, picker = at?.[3] !== undefined, fit = at?.[3], hasStrip = items.some((e) => e.item === "Strip"); // a submenu would be cut off by scrolling; only pickers cap at 26rem
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => {
      if (typeof matchMedia === "function" && matchMedia("(max-width: 767px)").matches) return;
      if (!at) {
        if (getComputedStyle(el).position === "static") return;
        el.style.left = "", el.style.right = "", el.style.top = "", el.style.bottom = "", el.style.margin = "";
        el.style.maxWidth = "", el.style.maxHeight = "", el.style.overflowY = "", el.style.overscrollBehavior = "";
        const trigger = el.parentElement!.getBoundingClientRect();
        const parentMenu = el.parentElement!.closest('[role="menu"]')?.getBoundingClientRect() ?? trigger;
        const p = placeSubmenu(trigger, parentMenu, { w: el.offsetWidth, h: el.offsetHeight }, { w: innerWidth, h: innerHeight });
        el.style.left = `${p.left}px`, el.style.right = "auto", el.style.top = `${p.top}px`, el.style.bottom = "auto";
        el.style.margin = "0", el.style.maxWidth = `${p.maxW}px`;
        if (p.scrollY && !hasSub) el.style.maxHeight = `${p.maxH}px`, el.style.overflowY = "auto", el.style.overscrollBehavior = "contain";
        return;
      }
      el.style.maxWidth = "";
      const p = placeMenu(at, { w: el.offsetWidth, h: el.offsetHeight }, { w: innerWidth, h: innerHeight });
      el.style.left = `${p.left}px`, el.style.top = `${p.top}px`, el.style.maxWidth = `${p.maxW}px`;
      el.style.transformOrigin = p.origin;
    };
    place();
    if (at) {
      const on = el.querySelector<HTMLElement>("[aria-checked=true]"); // a long list opens on your choice
      on?.scrollIntoView({ block: "nearest" }), on?.focus({ preventScroll: true });
    }
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [at, items.length, hasSub]);
  return (
    <div ref={box} role="menu" data-menu={at ? "" : undefined} style={fit ? { minWidth: fit } : undefined} className={`${at ? "fixed animate-menu" : "absolute -top-1.5 left-full ml-1.5"} ${long ? (picker ? "max-h-[min(26rem,calc(100vh-8px))] overflow-y-auto" : "max-h-[calc(100vh-16px)] overflow-y-auto") : ""} ${fit ? "" : hasStrip ? "min-w-[256px]" : "min-w-40"} rounded-[11px] bg-paper p-1.5 text-sm text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10`}>
      {items.map((e, i) => {
        if (e.item === "Separator") return <div key={i} className="mx-2.5 my-1 h-px bg-ink/10" />;
        // Compact quick-action strip (Next / Queue / Like / Playlist) at the top of song menus.
        if (e.item === "Strip") {
          const btns = (e.buttons ?? []) as StripButton[];
          return (
            <div key={i} data-strip="" onMouseEnter={() => setOpen(undefined)} style={{ gridTemplateColumns: `repeat(${btns.length}, minmax(0, 1fr))` }} className="grid gap-1 px-0.5 py-0.5">
              {btns.map((b, k) => {
                const Icon = b.icon;
                return (
                  <button key={k} role="menuitem" title={b.title} aria-label={b.title} aria-pressed={b.active} onClick={() => (close(), b.action())} className="press flex min-h-[56px] flex-col items-center justify-center gap-1.5 rounded-[8px] px-1.5 py-2 text-[12px] font-semibold text-ink [font-stretch:100%] transition-colors outline-none hover:bg-ink/[0.08] focus-visible:bg-ink/[0.08]">
                    <Icon size={18} className={`shrink-0 ${b.active ? (b.fill ? "fill-accent text-accent" : "text-accent") : "text-ink"}`} />
                    <span className={`max-w-full truncate ${b.active ? "text-accent" : "text-ink"}`}>{b.label}</span>
                  </button>
                );
              })}
            </div>
          );
        }
        // A header can be a row too (who you are, opening your profile).
        if (e.item === "Header") return e.action ? <div key={i}><button role="menuitem" onClick={() => (close(), (e.action as () => void)())} className="w-full rounded-[5px] px-2.5 py-2 text-left outline-none hover:bg-ink/[0.07] focus-visible:bg-ink/[0.07]">{e.node as ReactNode}</button></div> : <div key={i} className="px-2.5 pt-2 pb-1.5">{e.node as ReactNode}</div>;
        if (e.item === "Name") return <NameRow key={i} make={e.make as (n: string) => void} close={close} />;
        const Icon = e.checked ? ((e.mark as LucideIcon | undefined) ?? Check) : e.icon, off = e.enabled === false, bad = e.icon === Trash2; // a delete reads red
        return (
          <div key={i} className="relative" onMouseEnter={() => setOpen(i)}>
            <button role="menuitem" aria-checked={e.checked as boolean | undefined} disabled={off} onClick={() => (e.items ? setOpen(i) : (close(), (e.action as (() => void) | undefined)?.()))} className={`flex h-8 w-full items-center gap-3 rounded-[5px] px-2.5 text-left outline-none focus-visible:bg-ink/[0.07] enabled:hover:bg-ink/[0.07] disabled:opacity-40 ${bad ? "text-tomato-ink" : ""}`}>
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
type StripButton = { label: string; title: string; icon: LucideIcon; active?: boolean; fill?: boolean; action: () => void };
type Entry = { icon?: LucideIcon; items?: Entry[]; buttons?: StripButton[]; [k: string]: unknown };
// Add to Playlist's New Playlist: the row turns into a name box (like Saved In's), and Return or Create makes it.
function NameRow({ make, close }: { make: (n: string) => void; close: () => void }) {
  const tr = useT();
  const [name, setName] = useState<string>();
  if (name === undefined) return <div><button role="menuitem" onClick={() => setName("")} className="flex h-8 w-full items-center gap-3 rounded-[5px] px-2.5 text-left outline-none focus-visible:bg-ink/[0.07] hover:bg-ink/[0.07]"><Plus size={16} className="shrink-0 text-muted" /><span className="flex-1 truncate">{tr("app.newPlaylist")}</span></button></div>;
  return (
    <form onSubmit={(e) => (e.preventDefault(), name.trim() && (close(), make(name.trim())))} onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()} className="flex h-8 items-center gap-3 rounded-[5px] pr-1.5 pl-2.5">
      <Plus size={16} className="shrink-0 text-muted" />
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("dialogs.spPlaylistNameAria")} aria-label={tr("core.newPlaylistNameAria")} autoComplete="off" spellCheck={false} className="w-24 min-w-0 flex-1 bg-transparent caret-accent outline-none placeholder:text-muted" />
      <button disabled={!name.trim()} className="press text-xs font-semibold text-accent transition-colors disabled:text-muted/50">{tr("dialogs.create")}</button>
    </form>
  );
}
// Anything that deletes asks first (Warning): what goes, and a red button that Return presses.
// art: the cover of what's going, shown beside the question. Asked like Spotify: "Delete X from Library?", then "This will…".
export const warn = (title: string, yes: string, then: () => void, text = "", art?: ReactNode[], or?: { label: string; then: () => void }) => useStore.setState({ dialog: { kind: "warn", title, text, yes, then, art, or } });
const goneArt = (ts: Track[]) => ts.slice(0, 1).map((t) => <img key={t.id} src={art(t.thumb, 200)} alt="" className="size-full object-cover" />);
// The removals songs' menus and ⌘⌫ share.
const unlike = (ts: Track[]) => warn(ts.length === 1 ? tx("core.unlikeOneAsk", { title: ts[0].title }) : tx("core.unlikeManyAsk", { count: count(ts.length) }), tx("profile.remove"), () => likeAll(ts, false), ts.length === 1 ? tx("core.unlikeOneDetail") : tx("core.unlikeManyDetail"), goneArt(ts));
const unlist = (id: string, at: number[], ts: Track[]) => { const name = useLibrary.getState().playlists.find((p) => p.id === id)?.name ?? ""; warn(ts.length === 1 ? tx("core.unlistOneAsk", { title: ts[0].title }) : tx("core.unlistManyAsk", { count: count(ts.length) }), tx("profile.remove"), () => removeFromPlaylist(id, at), ts.length === 1 ? tx("core.unlistOneDetail", { name }) : tx("core.unlistManyDetail", { name }), goneArt(ts)); };
export const unsave = (key: string) => warn(tx("core.unsaveAsk", { title: useOffline.getState().lists[key]?.title ?? "" }), tx("profile.remove"), () => removeDownload(key), tx("core.unsaveDetail"));
const unfile = (ts: Track[]) => warn(ts.length === 1 ? tx("core.unfileOneAsk", { title: ts[0].title }) : tx("core.unfileManyAsk", { count: count(ts.length) }), tx("profile.remove"), () => (dropRemixes(ts.map((t) => t.file!)), removeFiles(ts.map((t) => t.file!))), ts.length === 1 ? tx("core.unfileOneDetail") : tx("core.unfileManyDetail"), goneArt(ts));
// Add to Playlist: a new one, or one of yours (not a saved mix or someone's playlist), but the one they're from.
function toPlaylist(ts: Track[], but?: string): Entry {
  const playlists = useLibrary.getState().playlists.filter((p) => !p.made && !p.saved && p.id !== but);
  return { text: tx("core.addToPlaylist"), icon: ListPlus, items: [{ item: "Name", make: (n: string) => newPlaylist(ts, undefined, n) }, ...(playlists.length ? [{ item: "Separator" as const }] : []), ...playlists.map((p) => ({ text: p.name, icon: ListMusic, action: () => addToPlaylist(p.id, ts) }))] };
}
// from: the row is in one of your playlists, or in the queue (an index into the whole queue).
export function trackMenu(t: Track, from?: { playlist: string; index: number } | { queue: number }, extra: Entry[] = []) {
  const { liked, hidden } = useLibrary.getState();
  const by = t.artists;
  const q = from && "queue" in from ? from.queue : -1;
  const { index, queue } = useStore.getState();
  const isLiked = !!likedAs(t, liked);
  const likeBtn: StripButton = { label: tx(isLiked ? "core.quickLiked" : "core.quickLike"), title: tx(isLiked ? "common.removeFromLiked" : "common.addToLiked"), icon: Heart, active: isLiked, fill: isLiked, action: () => (isLiked ? unlike([t]) : toggleLike(t)) };
  const saveBtn: StripButton = { label: tx("core.quickSave"), title: tx("core.addToPlaylist"), icon: ListPlus, action: () => savedIn(t) };
  const strip: StripButton[] = q < 0
    ? [
        { label: tx("core.quickNext"), title: tx("profile.playNext"), icon: ListStart, action: () => enqueue([t], true) },
        { label: tx("core.quickQueue"), title: tx("profile.addToQueue"), icon: ListEnd, action: () => enqueue([t], false) },
        likeBtn,
        saveBtn,
      ]
    : [likeBtn, saveBtn];
  const moreItems: Entry[] = [
    ...(!t.file && !t.local && NONSTOP ? [{ text: tx("core.startRadio"), icon: Radio, action: () => startRadio(t, tuneIn(t.title, [t], t.artists[0])) }] : []),
    ...(!t.file && !t.local ? [{ text: tx("core.wrongVersion"), icon: RefreshCw, action: () => void tryAnother(t) }] : []),
    ...(t.file
      ? [
          { text: tx("core.editSongInfoEllipsis"), icon: PencilLine, action: () => useStore.setState({ dialog: { kind: "songs", paths: [t.file!], editing: true } }) },
          showFiles([t.file!]),
          { text: tx("core.removeFromMixtape"), icon: Trash2, action: () => unfile([t]) },
        ]
      : [{ text: tx("core.editSongInfoEllipsis"), icon: PencilLine, action: () => useStore.setState({ dialog: { kind: "info", track: t } }) }]),
    ...(canHaveFiles && (t.file || !t.local) ? [{ text: tx("core.editSongEllipsis"), icon: AudioWaveform, action: () => open({ name: "remix", id: t.id, track: t }) }] : []),
    { text: tx("core.editLyricsEllipsis"), icon: MicVocal, action: () => editLyrics(t) },
    { item: "Separator" as const },
    ...(useAccount.getState().user && !t.file && !t.local ? [{ text: tx("core.setAsProfileSong"), icon: UserRound, action: () => (setProfile({ song: slimTrack(t) }), notify({ text: tx("core.profileSongSet"), detail: t.title })) }] : []),
    { text: hidden.some((x) => x.id === t.id) ? tx("core.unhideSong") : tx("core.hideSong"), icon: hidden.some((x) => x.id === t.id) ? Eye : EyeOff, action: () => toggleHide(t) },
  ];
  popup([
    { item: "Strip", buttons: strip },
    { item: "Separator" as const },
    ...(q >= 0
      ? [
          ...(q > index + 1 ? [{ text: tx("social.moveUp"), icon: ArrowUp, action: () => moveInQueue(q, q - 1) }] : []),
          ...(q < queue.length - 1 ? [{ text: tx("social.moveDown"), icon: ArrowDown, action: () => moveInQueue(q, q + 1) }] : []),
          { text: tx("core.removeFromQueue"), icon: ListX, action: () => removeFromQueue(q) },
        ]
      : useJam.getState().code ? [{ text: tx("core.addToJam"), icon: Radio, action: () => void jamAdd(t) }] : []),
    // Your own file on Spotify, not found here: find it, or settle for YouTube's recording (store.ts notHere).
    ...(t.local && !t.file ? [...(locate.file ? [{ text: tx("core.locateFile"), icon: FileSearch, action: () => locate.file!(t) }] : []), { text: tx("core.playFromYtInstead"), icon: CirclePlay, action: () => patch(t.id, { local: undefined }) }] : []),
    ...(!t.file && !t.local ? [NONSTOP ? { text: tx("nonstop.startFromSong"), icon: Endless, action: () => void stationFromSong(t, true) } : { text: tx("core.startRadio"), icon: Radio, action: () => startRadio(t, tuneIn(t.title, [t], t.artists[0])) }] : []),
    ...(by.length === 1 ? [{ text: tx("core.goToName", { name: by[0].name }), icon: UserRound, action: () => goToArtist(by[0]) }] : by.length ? [{ text: tx("core.goToArtist"), icon: UserRound, items: by.map((a) => ({ text: a.name, icon: UserRound, action: () => goToArtist(a) })) }] : []),
    ...(hasAlbum(t) ? [{ text: tx("core.goToAlbum"), icon: Disc3, action: () => goToAlbum(t) }] : []),
    ...linkItem(songLink(t)),
    { item: "Separator" as const },
    { text: tx("core.more"), icon: Ellipsis, items: moreItems },
    ...(from && "playlist" in from ? [{ text: tx("core.removeFromThisPlaylist"), icon: ListMinus, action: () => unlist(from.playlist, [from.index], [t]) }] : []),
    ...(extra.length ? [{ item: "Separator" as const }, ...extra] : []),
  ]);
}
// Several songs picked in a list at once: what applies to all of them. at: their places in a playlist.
function tracksMenu(ts: Track[], playlist?: { id: string; at: number[] }) {
  const { liked } = useLibrary.getState();
  const allLiked = ts.every((t) => likedAs(t, liked));
  const files = ts.every((t) => t.file);
  popup([
    { text: tx("profile.playNext"), icon: ListStart, action: () => enqueue(ts, true) },
    { text: tx("profile.addToQueue"), icon: ListEnd, action: () => enqueue(ts, false) },
    ...(files ? [{ text: tx("core.editSongInfoEllipsis"), icon: PencilLine, action: () => useStore.setState({ dialog: { kind: "songs", paths: ts.map((t) => t.file!), editing: true } }) }, { text: tx("core.reviewSongs", { songs: count(ts.length) }), icon: ScanSearch, action: () => review(ts) }, showFiles(ts.map((t) => t.file!))] : []),
    { item: "Separator" as const },
    allLiked ? { text: tx("common.removeFromLiked"), icon: HeartOff, action: () => unlike(ts) } : { text: tx("common.addToLiked"), icon: Heart, action: () => likeAll(ts, true) },
    toPlaylist(ts),
    ...(playlist ? [{ text: tx("core.removeFromThisPlaylist"), icon: ListMinus, action: () => unlist(playlist.id, playlist.at, ts) }] : []),
    ...(files ? [{ text: tx("core.removeFromMixtape"), icon: Trash2, action: () => unfile(ts) }] : []),
  ]);
}
const albumMenu = (a: Album) =>
  popup([
    { text: tx("common.play"), icon: Play, action: () => playCollection(a.id) },
    { text: tx("profile.playNext"), icon: ListStart, action: () => collection(a.id).then((c) => enqueue(c.tracks, true), report) },
    { text: tx("profile.addToQueue"), icon: ListEnd, action: () => collection(a.id).then((c) => enqueue(c.tracks, false), report) },
    useLibrary.getState().saved.some((x) => x.id === a.id) ? { text: tx("core.removeFromLibrary"), icon: CircleMinus, action: () => warn(tx("core.removeFromLibraryAsk", { title: a.title }), tx("profile.remove"), () => toggleSave(a), tx("core.removeFromLibraryDetail")) } : { text: tx("core.addToLibrary"), icon: CirclePlus, action: () => toggleSave(a) },
    ...linkItem(viewLink({ name: "collection", id: a.id })),
  ]);
export const LIKED = "ns-liked bg-linear-to-br from-[#ff375f] to-[#b80f3c]";
// A playlist with no artwork yet still gets its own colour, picked from its id.
const tints = ["from-[#ff375f] to-[#ff9f0a]", "from-[#0a84ff] to-[#30d158]", "from-[#bf5af2] to-[#ff375f]", "from-[#ff9f0a] to-[#ffd60a]", "from-[#5e5ce6] to-[#64d2ff]", "from-[#30d158] to-[#0a84ff]"];
export const tint = (id: string) => `bg-linear-135 ${tints[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % tints.length]}`;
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
export function usePageHue(src?: string, colour?: string) {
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
function Record({ cover, glow, hue, name, title, who, about, meta, tracks, from, also, actions, tools, children }: { cover: ReactNode; glow?: string; hue?: string; name: string; title: ReactNode; who?: ReactNode; about?: ReactNode; meta: ReactNode; tracks: Track[]; from?: string; also?: string; actions: ReactNode; tools?: ReactNode; children: ReactNode }) {
  const tr = useT();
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
      <GlassBar watch={head} name={name} tracks={tracks} from={from} also={also} />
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
            <PlayButton tracks={tracks} from={from} also={also} />
            {actions}
          </div>
          {/* Drag beside the cover to resize it, on every page; double-click puts it back, arrows work too. */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={tr("core.coverSize")}
            title={tr("np.resizeTitle")}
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
export function GlassBar({ watch, name, tracks, from, also, right }: { watch: RefObject<HTMLElement | null>; name: string; tracks: Track[]; from?: string; also?: string; right?: ReactNode }) {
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
      <PlayButton tracks={tracks} from={from} also={also} small />
      <b className="min-w-0 truncate text-[17px] font-bold tracking-[-0.015em]">{name}</b>
      {right && <span className="ml-auto shrink-0">{right}</span>}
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
export const pill = "press flex h-10 items-center gap-2 rounded-full px-5 font-semibold";
// The record's quiet icon buttons beside Play (Play is the one filled control in the row).
const ghost = "press grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:text-ink disabled:opacity-50";
// Save and Download: a ring, then once done the app's orange disc with a white mark, the same size so nothing jumps.
const Ring = ({ on, children }: { on: boolean; children: ReactNode }) => <span className={`grid size-[26px] place-items-center rounded-full ${on ? "bg-brand text-white" : "border-2 border-current"}`}>{children}</span>;
const MoreButton = ({ menu }: { menu: () => void }) => {
  const tr = useT();
  return <button onClick={menu} aria-label={tr("mini.more")} title={tr("mini.more")} aria-haspopup="menu" className={ghost}><Ellipsis size={24} /></button>;
};
// It opens the radio's page, "<list> Radio", as Spotify does.
const radioItem = (tracks: Track[], from?: string) => ({ text: tx("core.startRadio"), icon: Radio, action: () => void radioFrom(tracks, tuneIn(sourceName(from, tracks, useLibrary.getState()) ?? tracks[0]?.title ?? tx("core.kind.Song"), tracks)) });
const nonstopItem = (tracks: Track[], from?: string) => ({ text: tx("nonstop.startNonstop"), icon: Endless, action: () => void stationFromTracks(sourceName(from, tracks, useLibrary.getState()) ?? tracks[0]?.title ?? tx("app.nonstop"), tracks, true) });
// What every list's ⋯ menu starts with, as in Spotify and Apple Music. but: a playlist of yours, left out of Add to Playlist.
export const listItems = (tracks: Track[], from?: string, but?: string): Entry[] => (tracks.length ? [{ text: tx("profile.playNext"), icon: ListStart, action: () => enqueue(tracks, true) }, { text: tx("profile.addToQueue"), icon: ListEnd, action: () => enqueue(tracks, false) }, radioItem(tracks, from), ...(NONSTOP ? [nonstopItem(tracks, from)] : []), { item: "Separator" }, toPlaylist(tracks, but)] : []);
// Copy Link for a song, album, artist or YouTube playlist: its own Mixtape address (routes.ts), left out when it has none.
const linkItem = (link?: string): Entry[] => (link ? [{ text: tx("profile.copyLink"), icon: Link, action: () => copySoon(shorter(link)) }] : []);
const songLink = (t: Track) => (t.file || t.local ? undefined : (itemLink("song", t.id) ?? itemLink("song", known(t.id) ?? "")));
// Play turns to Pause only on the list that started the queue, not on every list holding the song.
// Shuffle is a switch, as in Spotify (Off, On, Smart), and each list has its own; with it on, Play starts on a random song.
export const playList = (tracks: Track[], from?: string) => ((from ? useStore.getState().shuffles[from] : useStore.getState().shuffle) ? shufflePlay(tracks, from) : play(tracks, firstPlayable(tracks), from));
function PlayButton({ tracks, from, also, small }: { tracks: Track[]; from?: string; also?: string; small?: boolean }) {
  const tr = useT();
  const here = useStore((s) => {
    if (s.index < 0) return false;
    const match = (k?: string) => !!k && s.source === k && (!s.radio || k.startsWith("radio:"));
    return match(from) || match(also);
  });
  const paused = usePaused();
  const pausing = here && !paused;
  const Icon = pausing ? Pause : Play, ns = useSettings((s) => s.look) === "nonchalant";
  // Nonchalant: the accent pill with its word, like Home's Keep Going; the glass bar's a smaller one.
  if (ns) return <button onClick={() => (here ? toggle() : playList(tracks, from))} disabled={!here && !tracks.length} className={`ns-go disabled:opacity-50 ${small ? "h-9! gap-2! pr-4! pl-3.5! text-[14px]!" : "mr-2"}`}><Icon size={16} className="fill-current" /><span className="grid">{/* as wide as "Pause" either way, so the hero doesn't resize */}{[tr("common.play"), tr("common.pause")].map((w, idx) => <span key={idx} className={`[grid-area:1/1] ${(idx === 1) === pausing ? "" : "invisible"}`}>{w}</span>)}</span></button>;
  return (
    <button onClick={() => (here ? toggle() : playList(tracks, from))} disabled={!here && !tracks.length} aria-label={pausing ? tr("common.pause") : tr("common.play")} title={pausing ? tr("common.pause") : tr("common.play")} className={`press grid shrink-0 place-items-center rounded-full bg-brand text-white disabled:opacity-50 ${small ? "size-9" : "rec-play mr-3 size-14"}`}>
      <Icon size={small ? 16 : 24} className={`fill-current ${pausing ? "" : "ml-0.5"}`} />
    </button>
  );
}
function ShuffleButton({ from, className, icon = 17 }: { from?: string; className: string; icon?: number }) {
  const tr = useT();
  const shuffle = useStore((s) => (from ? s.shuffles[from] : s.shuffle));
  const label = shuffle === "smart" ? tr("common.smartShuffle") : shuffle ? tr("core.shuffleOn") : tr("common.shuffle");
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
  const tr = useT();
  const state = useOffline();
  useLibrary((l) => l.playlists), useLibrary((l) => l.liked); // a playlist growing moves the ring back
  if (!canDownload) return null;
  const streamed = tracks.filter((t) => !t.file), p = progress(id, state) ?? (streamed.length && streamed.every((t) => state.songs[t.id]) ? { done: false, saved: 0, total: 0, have: true } : undefined);
  const done = p && ("have" in p || p.done), label = !p ? tr("core.download") : done ? tr("settings.downloaded") : tr("core.downloadingProgress", { saved: p.saved, total: p.total });
  return (
    <button onClick={() => (p && "have" in p ? download(id, about()) : p?.done ? unsave(id) : p ? removeDownload(id) : download(id, about()))} aria-label={p && !("have" in p) ? (p.done ? tr("core.removeDownload") : tr("core.stopDownload")) : label} title={label} className={ghost}>
      {p && !done ? (
        // The ring runs round the button's own 40px edge, the stop square in the middle.
        <svg viewBox="0 0 40 40" aria-hidden className="size-10 -rotate-90">
          <circle cx="20" cy="20" r="19" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
          <circle cx="20" cy="20" r="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${(p.total ? p.saved / p.total : 0) * 119.4} 119.4`} className="transition-[stroke-dasharray] duration-300" />
          <rect x="15" y="15" width="10" height="10" rx="2" fill="currentColor" />
        </svg>
      ) : (
        <svg viewBox="0 0 26 26" aria-hidden className={`size-[26px] ${p ? "text-brand" : ""}`}>
          <circle cx="13" cy="13" r={p ? 13 : 12} fill={p ? "currentColor" : "none"} stroke={p ? "none" : "currentColor"} strokeWidth={p ? 0 : 2} />
          <path d="M13 7.6v9.6M8.8 13 13 17.2l4.2-4.2" fill="none" stroke={p ? "#fff" : "currentColor"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}
// A page still loading: the logo's bars breathing in the middle (after 300ms, so a quick one never flashes).
export const PageLoader = ({ say }: { say?: string }) => <div className="grid h-[min(70vh,600px)] place-items-center"><Waiting size={40} say={say ? [say] : []} /></div>;
// After a page's own lines, a few of these in a new order each time, so a long wait doesn't read the same twice.
const WAIT_LINE_KEYS: readonly PlainKey[] = ["core.wait.1", "core.wait.2", "core.wait.3", "core.wait.4", "core.wait.5", "core.wait.6", "core.wait.7", "core.wait.8"];
// The loader with a line under it saying what's going on, fading in with it, then stepping on every few seconds and
// staying on the last, so a slow load never looks stuck.
function Waiting({ size, say }: { size: number; say: string[] }) {
  const tr = useT();
  const [middle] = useState(() => WAIT_LINE_KEYS.map((l) => [Math.random(), l] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, l]) => l));
  const lines = [...say, ...middle.map((k) => tr(k)), tr("core.wait.almostThere"), tr("core.wait.ytmSlow")];
  const [n, setN] = useState(0);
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
const Skeleton = ({ className }: { className: string }) => {
  const tr = useT();
  return (
    <div role="status" className={`animate-pulse bg-ink/[0.07] ${className}`}>
      <span className="sr-only">{tr("common.loadingEllipsis")}</span>
    </div>
  );
};
// The fun palette, for something with no colour of its own: picked from its id, so it keeps the same one.
export const FUN = ["tomato", "bubblegum", "butter", "lime", "sky", "cobalt", "lilac"];
// The same colour as a class, for a made playlist or folder's cover and the glow behind its page.
export const funAt = (id: string) => [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % FUN.length;
const funBg = (id: string) => ["bg-tomato", "bg-bubblegum", "bg-butter", "bg-lime", "bg-sky", "bg-cobalt", "bg-lilac"][funAt(id)];
// Each palette colour deepened for a masthead that white text sits on (the boards' tints).
const MAST: Record<string, string> = { tomato: "#6d1f14", bubblegum: "#6a2c4e", butter: "#6b5410", lime: "#3f5a12", sky: "#1f3f70", cobalt: "#1c2f73", lilac: "#3d2f66" };
const greeting = (h = new Date().getHours()): { full: PlainKey; before: PlainKey; em: PlainKey } =>
  h < 5 ? { full: "core.greetNight", before: "core.greetNightBefore", em: "core.greetNightEm" }
  : h < 12 ? { full: "core.greetMorning", before: "core.greetMorningBefore", em: "core.greetMorningEm" }
  : h < 18 ? { full: "core.greetAfternoon", before: "core.greetAfternoonBefore", em: "core.greetAfternoonEm" }
  : { full: "core.greetEvening", before: "core.greetEveningBefore", em: "core.greetEveningEm" };
// A shelf's heading; with run, it opens the whole list (›), or with open, shows the rest in place (›, ⌄ once open).
// more: classes that hide the ⌄ where the row already shows everything.
// A shelf heading; big: display type (all shelves on Home share this size).
const BIG_TITLE = "text-[clamp(26px,3.2cqw,36px)] leading-[1.05] font-extrabold tracking-[-0.03em] [word-spacing:0.06em]";
type TitleProps = { id?: string; title: string; run?: () => void; open?: boolean; more?: string; big?: boolean; count?: number };
// Nonchalant: the last word in the accent, as in the sketch's "Heavy Rotation" (index.css .ns-em).
const Label = ({ title }: TitleProps) => { const ns = useSettings((s) => s.look) === "nonchalant", i = title.lastIndexOf(" "); return <>{ns && i > 0 ? <>{title.slice(0, i + 1)}<em className="ns-em">{title.slice(i + 1)}</em></> : title}</>; };
const HeadTitle = ({ title, run, open, more = "", big, count }: TitleProps) => {
  const tr = useT();
  return !run ? <h2 className={big ? BIG_TITLE : "text-xl font-bold"}><Label title={title} count={count} /></h2>
    : open === undefined ? <button onClick={run} className={`press flex items-center gap-1 justify-self-start ${big ? BIG_TITLE : "text-xl font-bold"}`}><Label title={title} count={count} /><ChevronRight size={big ? 26 : 20} className="text-muted" /></button>
    : <button onClick={run} aria-expanded={open} title={open ? tr("core.showLessTitle") : tr("history.showMore")} className={`press flex items-center gap-1 justify-self-start ${big ? BIG_TITLE : "text-xl font-bold"}`}><Label title={title} count={count} /><ChevronRight size={big ? 26 : 20} className={`text-muted transition-transform duration-200 ${open ? "rotate-90" : ""} ${more}`} /></button>;
};
// On Home a shelf's one chevron shows or hides the whole shelf (an open one shows everything), and it stays as you left it
// (settings homeFolded, by id or title). The title itself opens the full list, where there is one.
const Foldable = createContext(false);
const foldShelf = (k: string) => useSettings.setState((s) => ({ homeFolded: s.homeFolded?.includes(k) ? s.homeFolded.filter((x) => x !== k) : [...(s.homeFolded ?? []), k] }));
export function ShelfTitle(p: TitleProps) {
  const tr = useT();
  const foldKey = p.id ?? p.title;
  const on = useContext(Foldable), closed = useSettings((s) => on && !!s.homeFolded?.includes(foldKey)), ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => void ref.current?.closest("section")?.toggleAttribute("data-folded", closed), [closed]); // index.css hides the rest of the section
  const type = p.big || on ? BIG_TITLE : "text-xl font-bold";
  const link = p.run && p.open === undefined;
  return !on ? <HeadTitle {...p} /> : (
    <div ref={ref} data-fold className="flex w-full items-center gap-1.5">
      {link ? <button onClick={p.run} className={`press hover:underline ${type}`}><Label {...p} /></button> : <h2 className={type}><Label {...p} /></h2>}
      <button onClick={() => foldShelf(foldKey)} aria-expanded={!closed} aria-label={tr(closed ? "core.showShelf" : "core.hideShelf", { title: p.title })} title={tr(closed ? "core.show" : "core.hide")} className="fold press grid size-8 place-items-center rounded-full text-muted transition-[opacity,background-color] duration-150 hover:bg-ink/[0.07] hover:text-ink"><ChevronDown size={18} className={`transition-transform duration-200 ease-(--ease-out) ${closed ? "-rotate-90" : ""}`} /></button>
      {!closed && p.run && p.open !== undefined && (
        <button onClick={p.run} aria-expanded={p.open} className={`press ml-auto shrink-0 text-[13.5px] font-bold text-muted transition-colors hover:text-ink hover:underline ${p.more ?? ""}`}>
          {tr(p.open ? "nonstop.showLess" : "core.showAll")}
        </button>
      )}
    </div>
  );
}
// Taking a mix or radio off Home (settings homeHidden, by its queue key), with Undo.
const hideFromHome = (key: string, name: string) => (useSettings.setState((s) => ({ homeHidden: [...(s.homeHidden ?? []), key] })), notify({ text: tx("core.removedFromHome"), detail: name, undo: () => (useSettings.setState((s) => ({ homeHidden: s.homeHidden?.filter((x) => x !== key) })), useStore.setState({ toast: undefined })) }));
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
  const tr = useT();
  const ref = useRef<HTMLSpanElement>(null), still = useSettings(calm), sys = useSyncExternalStore(onSysCalm, () => sysCalm.matches);
  useLayoutEffect(() => { const el = ref.current!; eqs.add(el); return () => void eqs.delete(el); }, []);
  useEffect(() => void ((eqMoving = !paused && !still), eqTimer ?? (eqTimer = setInterval(eqTick, 1000 / 30))), [paused, still, sys]);
  return <span ref={ref} role="img" aria-label={tr(paused ? "core.paused" : "core.playing")} className="eq">{eqBars(16)}</span>;
}
// The same, for the playing song's row: only this re-renders as the song plays, not the whole list.
const RowEq = () => <Eq paused={usePaused()} />;
// A white play triangle over a song's cover while its row is hovered.
// Always on its own layer: WebKit makes one only while it fades, and the row's buttons after it shift half a pixel.
export const CoverPlay = () => <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-[inherit] bg-black/40 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100"><Play size={16} className="fill-current" /></span>;
export const Loader = ({ size = 16, className = "text-muted" }: { size?: number; className?: string }) => {
  const tr = useT();
  return <span role="status" aria-label={tr("common.loading")} style={{ width: size, height: size }} className={`eq loader ${className}`}>{eqBars(size)}</span>;
};
// A button that's working shows these in place of its label.
export const Dots = () => {
  const tr = useT();
  return <span aria-label={tr("core.working")} className="dots"><i /><i /><i /></span>;
};
export const BARS = "M21.32 45.57a3.05 3.05 0 0 1 6.1 0v8.85a3.05 3.05 0 0 1 -6.1 0ZM31.57 36.94a3.05 3.05 0 0 1 6.1 0v26.11a3.05 3.05 0 0 1 -6.1 0ZM41.82 25.09a3.05 3.05 0 0 1 6.1 0v49.83a3.05 3.05 0 0 1 -6.1 0ZM52.07 41.55a3.05 3.05 0 0 1 6.1 0v16.89a3.05 3.05 0 0 1 -6.1 0ZM62.32 32.12a3.05 3.05 0 0 1 6.1 0v35.76a3.05 3.05 0 0 1 -6.1 0ZM72.57 43.54a3.05 3.05 0 0 1 6.1 0v12.92a3.05 3.05 0 0 1 -6.1 0Z";
const ALL = "grid covers c6 gap-x-4 gap-y-6";
 // SIX, every card showing (columns per page width: index.css .covers)
const SIX = "grid covers c6 one gap-4";
export const FOUR_ALL = "grid covers c4 gap-x-5 gap-y-7";
 // FOUR, every card showing
const FOUR = "grid covers c4 one gap-5";
 // SIX's bigger cards
// Each width step of .covers, for hiding a shelf's Show all / › where everything already fits in the row.
const STEPS = ["@max-[560px]:hidden", "@min-[560px]:@max-[760px]:hidden", "@min-[760px]:@max-[980px]:hidden", "@min-[980px]:@max-[1200px]:hidden", "@min-[1200px]:@max-[1420px]:hidden", "@min-[1420px]:@max-[1640px]:hidden", "@min-[1640px]:@max-[1860px]:hidden", "@min-[1860px]:@max-[2080px]:hidden", "@min-[2080px]:hidden"];
// Your way in, on one screen: a greeting in the playing song's colour with your week in a line, a song you've
// never played, where you left off and your lists as tiles, mixes made from your plays, moods, and new music around yours.
// Your own parts are read from this computer, so they're there at once and offline; the rest fills in after.
export function Home() {
  const tr = useT(), lang = useLang();
  const l = useLibrary(), recents = useRecents();
  const local = useLocal((s) => (s.folders.length ? Object.keys(s.files).length : -1));
  const hidden = useSettings((s) => s.homeHidden);
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: Keep Going in the greeting stands in for Jump back in (index.css .ns-home)
  const now = useStore((s) => s.queue[s.index]?.id), from = useStore((s) => s.source), jump = !!now && !ns && !hidden?.includes("tile:resume"), recent = useHistory((s) => s.recent);
  const made = useMixes(), t = made?.taste, handle = useAccount((s) => s.profile?.name?.trim());
  const items = libraryItems(l, recents, "recents", undefined, "", local);
  // One row of four: Jump back in, then your last playlists and albums, then songs you played if there are too few.
  // What Jump back in already shows isn't shown twice.
  // Hide from Home takes a tile off for good (homeHidden as tile:…); the next one moves up.
  const kept = (k: string) => !hidden?.includes(`tile:${k}`), offShelf = (k: string, name: string) => ({ text: tr("core.hideFromHome"), icon: EyeOff, action: () => hideFromHome(`tile:${k}`, name) });
  const quick = items.filter((i) => i.kind !== "liked" && i.kind !== "local" && i.kind !== "recent" && kept(i.key) && !(jump && i.key === from)).slice(0, jump ? 3 : 4);
  const songs = recent.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i && kept(x.id) && !(jump && x.id === now)).slice(0, (jump ? 3 : 4) - quick.length);
  const added = items.filter((i) => i.kind === "album" || i.kind === "playlist").sort((a, b) => b.at - a.at).slice(0, 8);
  const mixes = made?.mixes.filter((m) => !hidden?.includes(mixFrom(m.id))) ?? [];
  // First listen draws on Discover Weekly, hidden from Home or not. A Jam's song is everyone's, so there's no pausing it to try one.
  const finds = made?.mixes.find((m) => m.id === "discover"), inJam = useJam((s) => !!s.role);
  // Nothing played or made yet: the Made for you invite comes straight under the tiles, so it's seen first, then what
  // everyone's playing, so a first Home isn't empty.
  const fresh = !quick.length && !recent.length && !mixes.length;
  const discover = [<Trending key="t" id="Trending Now" title={tr("core.trendingNow")} />, <Playlists key="p" />, <PopularArtists key="a" />, <Genres key="g" id="Browse All" title={tr("core.browseAll")} />];
  const bring = () => (go("settings", true), useStore.setState({ pane: "linked" }));
  const greet = greeting();
  return (
    <div className={`animate-enter relative ${ns ? "ns-home" : ""}`}>
      <div aria-hidden className="home-glow" />
      <Foldable.Provider value>
      <div className="@container/home relative grid gap-14 px-8 pt-[72px] pb-8 max-md:gap-8 max-md:px-4 max-md:pt-14">
        <div className={`grid gap-3 ${ns ? "ns-hero" : "-mb-6 max-md:mb-0"}`}>
          {ns ? <h1 className="text-display">{tr(greet.before)}<em>{tr(greet.em)}</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]! text-balance max-md:text-[40px]!">{tr(greet.full)}{handle && <>, <span className="whitespace-nowrap">{handle}</span></>}</h1>}
          {/* A short week (under five plays) says only how it began; a real one counts it up. */}
          {t?.first && t.weekPlays < 5 && (
            <p className="text-[clamp(17px,1.8cqw,21px)] font-semibold tracking-[-0.01em] text-muted">
              {tr("core.weekStartedBefore")}<button onClick={() => open({ name: "history" })} className="text-ink hover:underline">{t.first.title}</button>
              {t.first.artists[0] && <>{tr("core.weekStartedBy")}<button onClick={() => goToArtist(t.first!.artists[0])} {...warm(t.first.artists[0])} className="text-ink hover:underline">{t.first.artists[0].name}</button></>}
            </p>
          )}
          {t && t.weekPlays >= 5 && (
            <p className="text-[clamp(17px,1.8cqw,21px)] font-semibold tracking-[-0.01em] text-muted">
              <button onClick={() => open({ name: "history" })} className="text-ink hover:underline">{hm(t.week, lang)}</button>{tr("core.weekMusicAfter")}
              {t.weekBy.length > 0 && <>{tr("core.weekMostlyPrefix")}{listFmt(lang).formatToParts(t.weekBy.map((_, i) => String(i))).map((p, k) => (p.type === "element" ? (() => { const a = t.weekBy[+p.value]; return <button key={k} onClick={() => goToArtist(a)} {...warm(a)} className="text-ink hover:underline">{a.name}</button>; })() : <Fragment key={k}>{p.value}</Fragment>))}</>}
            </p>
          )}
          {ns && <HomeActs />}
        </div>
        <NewComputer />
        <div className="grid gap-4 empty:hidden">
          {finds && !inJam && !hidden?.includes("first") && <FirstListen m={finds} t={t!} />}
          {(jump || quick.length + songs.length > 0) && (
            <ul className={`grid max-w-[1500px] grid-cols-4 gap-2 @max-4xl:grid-cols-2 ${ns ? "ns-recents" : ""}`}>
              {jump && <JumpBackIn items={items} />}
              {quick.map((item) => (
                <li key={item.key} onContextMenu={(e) => (e.preventDefault(), itemMenu(item, [offShelf(item.key, item.title)]))} className="group relative flex h-[52px] items-center gap-3 overflow-hidden rounded-md bg-ink/[0.08] text-[14px] font-semibold transition-colors hover:bg-ink/[0.15]">
                  <button onClick={() => open(itemView(item))} aria-label={tr("profile.openName", { name: item.title })} className="hit" />
                  <div className={`pointer-events-none shrink-0 overflow-hidden bg-disc ${item.kind === "artist" ? "ml-1.5 size-10 rounded-full" : "size-[52px]"}`}><ItemCover item={item} /></div>
                  <span className="pointer-events-none line-clamp-2 min-w-0 flex-1 leading-[1.15]">{ns ? <><b>{item.title}</b><small>{item.sub}</small></> : item.title}</span>
                  {l.pinned.includes(item.key) && <PinMark />}
                  {item.kind !== "folder" && (
                    <button onClick={() => void itemTracks(item).then((t) => playList(t, item.key), report)} aria-label={tr("np.playSong", { title: item.title })} className="rp press relative mr-2.5 grid size-[30px] shrink-0 scale-90 place-items-center rounded-full bg-accent text-paper opacity-0 shadow-[0_2px_8px_rgb(0_0_0/0.25)] transition-[opacity,scale] duration-150 group-hover:scale-100 group-hover:opacity-100 focus-visible:opacity-100">
                      <Play size={12} className="ml-px fill-current" />
                    </button>
                  )}
                </li>
              ))}
              {songs.map((x) => (
                <li key={x.id} onContextMenu={(e) => (e.preventDefault(), trackMenu(x, undefined, [offShelf(x.id, x.title)]))} className="group relative flex h-[52px] items-center gap-3 overflow-hidden rounded-md bg-ink/[0.08] text-[14px] font-semibold transition-colors hover:bg-ink/[0.15]">
                  <button onClick={() => play([x], 0)} aria-label={tr("np.playSong", { title: x.title })} className="hit" />
                  <img src={art(x.thumb, 104)} alt="" className="pointer-events-none size-[52px] shrink-0 bg-disc object-cover" />
                  <span className="line-clamp-2 min-w-0 flex-1 leading-[1.15]">{ns ? <><b className="*:line-clamp-2 *:whitespace-normal"><SongName t={x} /></b><small><Artists list={x.artists} /></small></> : <span className="*:line-clamp-2 *:whitespace-normal"><SongName t={x} /></span>}</span>
                  <span aria-hidden className="rp pointer-events-none mr-2.5 grid size-[30px] shrink-0 scale-90 place-items-center rounded-full bg-accent text-paper opacity-0 shadow-[0_2px_8px_rgb(0_0_0/0.25)] transition-[opacity,scale] duration-150 group-hover:scale-100 group-hover:opacity-100">
                    <Play size={12} className="ml-px fill-current" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {fresh && (ns ? ( // Modern: nothing made yet, so a quiet card rather than a coloured band
          <div className="relative min-h-[180px] max-w-[1500px] overflow-hidden rounded-2xl bg-(--ns-raise) p-[22px] shadow-[inset_0_0_0_1px_var(--ns-ring)] sm:pr-46"> {/* pr: the text wraps before the waveform rather than running over it; a phone has no room for both, so it goes */}
            <Mark size={120} className="absolute top-1/2 right-10 -translate-y-1/2 fill-(--ns-a) opacity-30 max-sm:hidden" />
            <b className="block font-display text-[clamp(28px,7cqw,44px)] leading-[0.95] font-extrabold tracking-[-0.03em]">{tr("core.madeForBefore")}<em className="text-(--ns-a)">{tr("core.madeForEm")}</em></b>
            <p className="mt-2 max-w-[min(34ch,60cqw)] text-[14px] text-(--ns-dim)">{tr("core.freshMixesBody")}</p>
            <div className="relative mt-4 flex flex-wrap gap-2.5">
              <button onClick={bring} className="press inline-flex h-9 items-center gap-2 rounded-full bg-(--ns-a) px-4 text-[13px] font-semibold text-paper"><Import size={15} aria-hidden />{tr("settings.bringYourLibrary")}</button>
              <button onClick={() => go("browse")} className="press inline-flex h-9 items-center gap-2 rounded-full bg-ink/[0.08] px-4 text-[13px] font-semibold text-ink ring-1 ring-(--ns-ring) hover:bg-ink/[0.14]"><Compass size={15} aria-hidden />{tr("core.browseMusic")}</button>
            </div>
          </div>
        ) : (
          <div className="relative max-w-[1500px] overflow-hidden rounded-2xl bg-ink/[0.045] p-6 ring-1 ring-ink/[0.08] sm:pr-44"> {/* pr: the text wraps before the waveform rather than running over it */}
            <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-64 rounded-full bg-brand/18 blur-3xl" />
            <Mark size={112} className="pointer-events-none absolute top-1/2 right-8 -translate-y-1/2 fill-brand opacity-20 max-sm:hidden" />
            <b className="relative block text-[clamp(26px,3.2cqw,36px)] leading-tight font-extrabold tracking-[-0.03em]">{tr("core.madeForYou")}</b>
            <p className="relative mt-1.5 max-w-[44ch] text-[14px] leading-relaxed text-muted">{tr("core.freshMixesBody")}</p>
            <div className="relative mt-5 flex flex-wrap gap-2.5">
              <button onClick={bring} className="press inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-paper hover:opacity-90"><Import size={15} aria-hidden />{tr("settings.bringYourLibrary")}</button>
              <button onClick={() => go("browse")} className="press inline-flex h-9 items-center gap-2 rounded-full bg-ink/[0.08] px-4 text-[13px] font-semibold text-ink ring-1 ring-ink/[0.1] hover:bg-ink/[0.14]"><Compass size={15} aria-hidden />{tr("core.browseMusic")}</button>
            </div>
          </div>
        ))}
        {fresh && discover}
        {mixes.length > 0 && <Shelf id="Made for you" title={tr("core.madeForYou")} count={mixes.length} big>{(grid) => <div className={grid}>{mixes.map((m, i) => <MixCard key={m.id} m={m} t={made!.taste} no={i} />)}</div>}</Shelf>}
        {made && made.genres.length > 0 && <Shelf id="Your Genres" title={tr("core.yourGenres")} count={made.genres.length} big>{(grid) => <div className={grid}>{made.genres.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
        {made && made.smart.length > 0 && <Shelf id="Made by Mixtape" title={tr("core.madeByMixtape")} count={made.smart.length} big>{(grid) => <div className={grid}>{made.smart.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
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
            <ShelfTitle id="Recently Added" title={tr("app.recentlyAdded")} run={() => open({ name: "added" })} />
            <LibraryItems items={[...items.filter((i) => i.kind === "liked"), ...added].slice(0, 8)} view="grid" grid={ns ? FOUR_ALL : SIX} />
          </section>
        )}
        <OnThisDay />
        <Stats />
        {!fresh && discover[3]}
      </div>
      </Foldable.Provider>
    </div>
  );
}
// First listen: one song you've never played, from Discover Weekly. Play pauses yours, plays the best 15 seconds and
// hands back; Keep likes it; Skip brings the next, playing on if one was. Hovering only gets it ready.
const passed = new Set<string>(); // skipped since the app opened
const TASTE_BARS = 76, LIT = 26, BEST = 16; // the middle bars are the best part
function FirstListen({ m, t }: { m: Mix; t: Taste }) {
  const tr = useT(), lang = useLang();
  const { tracks, done } = useMixFill(m, t), pv = usePreview(), shown = useRef<string>(undefined), [, again] = useState(0);
  useLibrary((s) => s.liked);
  useEffect(() => () => { if (!usePreview.getState().feed) stopPreview(); }, []);
  const free = tracks.filter((y) => !t.played.has(y.id) && !skipped(y) && !unavailable(y) && !likedAs(y));
  const next = free.find((y) => y.id !== shown.current && !passed.has(y.id)) ?? free.find((y) => y.id !== shown.current); // all skipped: round again
  const x = tracks.find((y) => y.id === shown.current && !skipped(y)) ?? next; // kept, it stays until you skip
  shown.current = x?.id;
  const colour = useAsync(() => (x ? hueOf(art(x.thumb, 64)!) : undefined), [x?.thumb]).data;
  useEffect(() => { if (next?.thumb) new Image().src = art(next.thumb, 616)!; }, [next?.thumb]); // so Skip shows it at once
  if (!x) return done ? null : <div aria-hidden className="first-listen" />;
  const on = !pv.feed && pv.id === x.id, lit = on ? ((PREVIEW - pv.left) / PREVIEW) * BEST : 0, liked = !!likedAs(x), seed = funAt(x.id) * 7 + x.id.charCodeAt(0);
  const skip = () => { passed.add(x.id); shown.current = next?.id; again((n) => n + 1); if (on) next ? void preview(next) : stopPreview(); };
  return (
    <section aria-label={tr("core.first.title")} onPointerEnter={() => warmPreview(x)} onContextMenu={(e) => (e.preventDefault(), trackMenu(x, undefined, [{ text: tr("core.hideFromHome"), icon: EyeOff, action: () => hideFromHome("first", tr("core.first.title")) }]))} style={{ "--raw": colour ?? "#777" } as CSSProperties} className="first-listen">
      <img src={art(x.thumb, 104)} alt="" className="first-bg" />
      <div className="first-text">
        <span>{tr("core.first.title")}</span>
        <strong style={{ "--n": Math.max(8, x.title.length) } as CSSProperties} className="*:whitespace-normal"><SongName t={x} /></strong>
        <span className="truncate"><Artists list={x.artists} /></span>
        <div aria-hidden className="first-wave">{Array.from({ length: TASTE_BARS }, (_, i) => <i key={i} style={{ height: `${22 + Math.abs(((i * 53 + seed * 17) % 67) - 33) * 2.3}%`, opacity: i < LIT || i >= LIT + BEST ? 0.28 : i - LIT < lit ? 1 : 0.6 }} />)}</div>
        <div className="flex flex-wrap items-center gap-x-1">
          <button onClick={() => (on ? stopPreview() : void preview(x))} aria-label={tr(on ? "core.first.stop" : "core.first.play")} aria-busy={(on && pv.loading) || undefined} className={`press mr-2 grid size-14 place-items-center rounded-full bg-white text-[#111] ${on && pv.loading ? "animate-pulse" : ""}`}>
            {on ? <Pause size={22} className="fill-current" /> : <Play size={22} className="ml-0.5 fill-current" />}
          </button>
          <button onClick={() => toggleLike(x)} aria-pressed={liked} className="first-act press"><Heart size={20} className={liked ? "fill-current" : ""} />{tr(liked ? "core.first.kept" : "core.first.keep")}</button>
          {free.some((y) => y.id !== x.id) && <button onClick={skip} className="first-act press"><SkipForward size={20} />{tr("dialogs.skip")}</button>}
          <button className="first-act press" onClick={() => open({ name: "discover" })}><AudioWaveform size={20} />{tr("core.first.discover")}</button>
          <small className="ml-auto text-[14px] font-medium tabular-nums opacity-85">{on ? tr("core.first.left", { time: `${fmtNumber(0, undefined, lang)}:${fmtNumber(Math.ceil(pv.left), { minimumIntegerDigits: 2 }, lang)}` }) : tr("core.first.best")}</small>
        </div>
      </div>
      <img src={art(x.thumb, 616)} alt="" className="first-cover" />
    </section>
  );
}
// Discover has its own page so it works even before there's a weekly mix.
export function Discover({ sidebar }: { sidebar: ReactNode }) {
  const tr = useT(), jam = useJam(s => !!s.role);
  const [run, retry] = useState(0);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !useStore.getState().dialog && !e.defaultPrevented && !document.querySelector('[role="menu"]')) {
        e.preventDefault();
        e.stopPropagation();
        back();
      }
    };
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  }, []);
  return <section className="discover-page" aria-label={tr("core.first.discover")}>
    <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-10 h-6" />
    <header><h1><AudioLines size={21} />{tr("core.first.discover")}</h1>
      <button className="press" aria-label={tr("common.close")} onClick={back}><X size={22} /></button>
    </header>
    {sidebar}
    {jam ? <p>{tr("social.leaveCurrentJamFirst")}</p> : <DiscoverSession key={run} retry={() => retry(n => n + 1)} />}
  </section>;
}

function DiscoverSession({ retry }: { retry: () => void }) {
  const tr = useT(), made = useMixes(), weekly = made?.mixes.find(m => m.id === "discover");
  const { tracks, done } = useMixFill(weekly, made?.taste);
  const { feed } = usePreview();
  const started = useRef(false);
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    if (started.current || !made || (weekly && !tracks.length && !done)) return;
    let cancelled = false;
    const usable = (t: Track) => !t.file && !skipped(t) && !unavailable(t);
    const fresh = tracks.filter(t => usable(t) && !made.taste.played.has(t.id) && !likedAs(t));
    const begin = (songs: Track[]) => {
      if (cancelled) return;
      if (!songs.length) return setEmpty(true);
      started.current = true;
      startDiscover(songs);
    };
    if (fresh.length >= 2) begin(fresh);
    else void trendingQuick().catch(() => lastTrending ?? []).then(ts => begin([...fresh, ...ts.filter(usable), ...tracks.filter(usable)]));
    return () => { cancelled = true; };
  }, [made, weekly, tracks, done]);
  useEffect(() => () => {
    started.current = false;
    if (usePreview.getState().feed) stopPreview();
  }, []);
  if (feed) return <DiscoverDeck feed={feed} />;
  if (!started.current && !empty) return <p role="status"><Loader size={24} />{tr("common.loadingEllipsis")}</p>;
  return <p><button className="press inline-flex items-center gap-2" onClick={retry}><RefreshCw size={18} />{tr(empty ? "common.tryAgain" : "discover.restart")}</button></p>;
}

function DiscoverMode() {
  const tr = useT(), auto = useDiscoverMode(s => s.auto);
  return <div className="discover-mode" role="group" aria-label={tr("discover.subtitle")} onKeyDown={e => { if (e.key === " ") e.stopPropagation(); }}>
    <button aria-pressed={!auto} onClick={() => setDiscoverAuto(false)}><Repeat1 size={16} />{tr("discover.loop")}</button>
    <button aria-pressed={auto} onClick={() => setDiscoverAuto(true)}><ArrowDown size={16} />{tr("discover.auto")}</button>
  </div>;
}

function DiscoverChoice({ kind, active }: { kind: Prompt; active: boolean }) {
  const tr = useT(), auto = useDiscoverMode(s => s.auto);
  const [amount, setAmount] = useState(2), [busy, setBusy] = useState(false);
  const [picked, pick] = useState<Direction | number>();
  const quick = kind === "quick";
  const heading = tr(quick ? "discover.next" : "discover.variety");

  useEffect(() => {
    if (!active) { pick(undefined); setBusy(false); return; }
    if (picked === undefined && (!auto || busy)) return;
    const timer = setTimeout(() => {
      if (usePreview.getState().prompt === kind) stepDiscover(1);
    }, picked !== undefined ? 460 : quick ? 5500 : 8000);
    return () => clearTimeout(timer);
  }, [active, auto, busy, picked, quick, kind]);

  const choose = (answer: Direction | number) => {
    const { feed, at, prompt } = usePreview.getState();
    if (!active || picked !== undefined || !feed || at === undefined || prompt !== kind) return;
    pick(answer);
    const anchor = feed[at];
    const next = typeof answer === "number" ? blendDiscover(feed, at, answer, genresOf)
      : steerDiscover(feed, at, answer, genresOf, [], songOf);
    usePreview.setState({ feed: next });
    next.slice(at + 1, at + 3).forEach(warmPreview);
    if (answer !== "similar") return;
    // A slower radio response can improve the following slots, never replace
    // the song that has already started or affect another session.
    void radioList([anchor]).then(songs => {
      const state = usePreview.getState();
      if (state.feed !== next || state.at === undefined || state.at < at || state.at > at + 1) return;
      const playable = songs.filter(t => !t.file && !skipped(t) && !unavailable(t));
      if (!playable.length) return;
      const updated = steerDiscover(next, state.at, "similar", genresOf, playable, songOf);
      usePreview.setState({ feed: updated });
      updated.slice(state.at + 1, state.at + 3).forEach(warmPreview);
    }).catch(() => {}); // Keep the local ranking.
  };
  return <section className="discover-choice" aria-label={heading}>
    <div className="discover-ribbon" aria-hidden>
      {Array.from({ length: 49 }, (_, i) => {
        const x = (i - 24) / 24;
        const wave = 1 - Math.abs(x);
        const shape = Math.cos(x * (quick ? 7 : 3 + amount * 2.5));
        return <i key={i} style={{ height: (6 + 92 * wave * (.58 + .42 * shape)) + "%", animationDelay: -i * .09 + "s" }} />;
      })}
    </div>
    <h2>{heading}</h2>
    {quick ? <div className="discover-options">
      {(["similar", "different"] as const).map(dir => {
        const Icon = picked === dir ? Check : dir === "similar" ? Radio : Shuffle;
        return <button key={dir} className="press" aria-pressed={picked === dir} onClick={() => choose(dir)}>
          <Icon size={20} />{tr(dir === "similar" ? "discover.similar" : "discover.different")}
        </button>;
      })}
    </div> : <div className="discover-range">
      <input type="range" min={0} max={4} step={1} value={amount} aria-label={heading}
        style={{ "--mix": amount * 25 + "%" } as CSSProperties}
        onChange={e => setAmount(e.currentTarget.valueAsNumber)}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setBusy(true); }}
        onPointerCancel={() => setBusy(false)}
        onPointerUp={e => { setBusy(false); choose(e.currentTarget.valueAsNumber); }}
        onBlur={() => setBusy(false)}
        onKeyDown={e => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); choose(amount); }
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) { setBusy(true); e.stopPropagation(); }
        }} />
      <div><button onClick={() => { setAmount(0); choose(0); }}>{tr("discover.closeMatch")}</button>
        <button onClick={() => { setAmount(4); choose(4); }}>{tr("discover.adventure")}</button></div>
    </div>}
    <button className="discover-pass press" onClick={() => stepDiscover(1)}><ChevronDown size={17} />{tr("dialogs.skip")}</button>
  </section>;
}

function DiscoverDeck({ feed }: { feed: Track[] }) {
  const tr = useT(), { at: song = 0, prompt } = usePreview();
  const reels = useMemo(() => discoverReels(feed.length), [feed.length]);
  const at = reels.findIndex(r => r.at === song && r.prompt === prompt);
  // Append without changing the indices of already-heard tracks.
  const nearEnd = feed.length - song <= 5;
  useEffect(() => {
    if (!nearEnd) return;
    let cancelled = false;
    const seen = new Set(feed.flatMap(t => [t.id, songOf(t)]));
    const append = (songs: Track[]) => {
      if (cancelled || usePreview.getState().feed !== feed) return;
      const more = songs.filter(t => {
        const key = songOf(t);
        if (t.file || seen.has(t.id) || seen.has(key) || skipped(t) || unavailable(t)) return false;
        seen.add(t.id); seen.add(key);
        return true;
      }).slice(0, 24);
      if (more.length) usePreview.setState({ feed: [...feed, ...more] });
      return more.length;
    };
    void radioList(feed.slice(-5)).catch(() => []).then(async songs => {
      if (!append(songs) && !cancelled) append(await trendingQuick().catch(() => []));
    });
    return () => { cancelled = true; };
  }, [nearEnd, feed]);
  const rail = useRef<HTMLDivElement>(null), manual = useRef(0), target = useRef<number | null>(null);
  const [hint] = useState(() => feed.length > 1 && !safeLsGet("discoverScrollHint"));
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    rail.current?.focus({ preventScroll: true });
    if (hint) safeLsSet("discoverScrollHint", "1");
  }, [hint]);
  // A wheel tick and a trackpad flick should each move one song. Follow the
  // first part of the gesture, then let the card coast to its resting place.
  useEffect(() => {
    const el = rail.current!;
    let last = -Infinity, delta = 0, locked = false, settle = 0;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      if (e.timeStamp - last > 160 || e.deltaY * delta < 0) delta = 0, locked = false;
      last = e.timeStamp;
      if (locked || target.current !== null) return;
      const by = e.deltaY > 0 ? 1 : -1;
      if (!reels[manual.current + by]) return;
      delta += e.deltaY * (e.deltaMode ? 40 : 1);
      clearTimeout(settle);
      if (Math.abs(delta) >= 40) {
        locked = true;
        setDismissed(true);
        stepDiscover(by);
      } else if (!calm()) {
        el.style.scrollSnapType = "none";
        el.scrollTop = (manual.current + delta / 320) * el.children[0].getBoundingClientRect().height;
        settle = window.setTimeout(() => { el.style.scrollSnapType = ""; }, 110);
      }
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { clearTimeout(settle); el.removeEventListener("wheel", wheel); };
  }, [reels]);
  // Touch uses native snap points. For buttons, wheel and automatic advances,
  // ease from the actual scroll position so interrupted turns stay continuous.
  useLayoutEffect(() => {
    const el = rail.current!;
    if (manual.current === at) return;
    if (el.contains(document.activeElement)) el.focus({ preventScroll: true });
    manual.current = at;
    const start = el.scrollTop, end = at * el.children[0].getBoundingClientRect().height;
    const from = performance.now(), duration = calm() ? 0 : Math.min(540, 360 + Math.abs(end - start) * 0.28);
    let frame = 0;
    target.current = at;
    el.style.scrollSnapType = "none";
    const tick = (now: number) => {
      if (target.current !== at) return;
      const t = duration ? Math.min(1, (now - from) / duration) : 1;
      el.scrollTop = start + (end - start) * (1 - (1 - t) ** 3 * (1 + 3 * t));
      if (t < 1) frame = requestAnimationFrame(tick);
      else target.current = null, el.style.scrollSnapType = "";
    };
    tick(from);
    return () => { cancelAnimationFrame(frame); target.current = null; el.style.scrollSnapType = ""; };
  }, [at]);
  const move = (dir: 1 | -1) => {
    if (!reels[at + dir]) return;
    setDismissed(true);
    stepDiscover(dir);
  };
  return <div className="discover-deck" data-prompt={prompt} onKeyDown={e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") move(e.key === "ArrowDown" ? 1 : -1);
    else if (e.key === "Escape") back();
    else if (e.key === " " && e.target === rail.current) toggleDiscover();
    else if (e.key === " ") return e.stopPropagation();
    else return;
    e.preventDefault(), e.stopPropagation();
  }}>
    <div className="discover-ambient" aria-hidden>
      {feed.slice(Math.max(0, song - 1), song + 2).map(t => t.thumb &&
        <div key={t.id} className="discover-backdrop" data-current={t === feed[song] && !prompt}>
          <img alt="" className="discover-wash" src={art(t.thumb, 320)} />
          <img alt="" className="discover-imprint" src={art(t.thumb, 1440)} />
        </div>)}
    </div>
    <div className="discover-scroll" ref={rail} tabIndex={0} aria-label={tr("core.first.discover")}
      onTouchStart={e => { target.current = null; e.currentTarget.style.scrollSnapType = ""; }}
      onScroll={e => {
        const el = e.currentTarget;
        if (!el.clientHeight) return;
        const offset = el.scrollTop / el.children[0].getBoundingClientRect().height;
        if (target.current !== null) return;
        if (offset > 0.08) setDismissed(true);
        const index = Math.round(offset);
        if (index === manual.current || !reels[index]) return;
        manual.current = index;
        if (el.contains(document.activeElement)) el.focus({ preventScroll: true });
        showDiscoverReel(index);
      }}>
      {reels.map((reel, i) => <div className="discover-slot" key={reel.prompt ?? feed[reel.at].id} inert={i !== at}>
        {Math.abs(i - at) <= 1 && (reel.prompt
          ? <DiscoverChoice kind={reel.prompt} active={i === at} />
          : <DiscoverCard track={feed[reel.at]} active={i === at} />)}
      </div>)}
    </div>
    <DiscoverMode />
    <div className="discover-controls">
      <button className="first-act press" disabled={!at} aria-label={tr("common.previous")} onClick={() => move(-1)}><ArrowUp size={21} /></button>
      <button className="first-act press" disabled={!reels[at + 1]} aria-label={tr("common.next")} onClick={() => move(1)}><ArrowDown size={21} /></button>

    </div>
    {hint && <div aria-hidden className={`discover-hint${dismissed ? " dismissed" : ""}`}><ChevronDown size={19} />{tr("discover.scroll")}</div>}
  </div>;
}

function DiscoverCard({ track: x, active }: { track: Track; active: boolean }) {
  const tr = useT(), pv = usePreview();
  useLibrary(s => s.liked);
  const liked = !!likedAs(x);
  const full = () => { stopPreview(false); back(); void play([x], 0); };
  return <article className="discover-card"
      onContextMenu={e => { e.preventDefault(); trackMenu(x); }}>
    <div className="discover-film">
      {active && <DiscoverVisual track={x} />}
      <button className="discover-toggle" disabled={pv.loading} onClick={toggleDiscover} aria-label={tr(pv.paused ? "common.play" : "common.pause")}>
        {active && (pv.loading ? <Loader size={28} /> : pv.paused && <Play size={34} fill="currentColor" />)}
      </button>
      <div className="discover-info">
        <div className="discover-details">
          <h2 dir="auto" title={x.title}>{x.title}</h2>
          <div className="truncate"><Artists list={x.artists} /></div>
        </div>
        <div className="discover-actions">
          <button className="press discover-play" onClick={full}><Play size={14} fill="currentColor" />{tr("discover.full")}</button>
          <button className="press discover-save" disabled={pv.loading} aria-label={tr("core.addToPlaylist")} title={tr("core.addToPlaylist")} onClick={() => { if (!pv.paused) toggleDiscover(); savedIn(x); }}>
            <ListPlus size={20} /><span>{tr("core.addToPlaylist")}</span>
          </button>
          <button className="press" onClick={() => toggleLike(x)} aria-pressed={liked} aria-label={tr("core.quickLike")} title={tr(liked ? "common.removeFromLiked" : "common.addToLiked")}>
            <Heart size={22} className={liked ? "fill-current" : ""} />
          </button>
          <button className="press" aria-label={tr("mini.more")} aria-haspopup="menu" title={tr("mini.more")} onClick={() => trackMenu(x)}>
            <Ellipsis size={23} />
          </button>
        </div>
      </div>
    </div>
  </article>;
}

// Where you left off, first in the tiles: the list you were playing from (else the song), and how far through it you are.
function JumpBackIn({ items }: { items: Item[] }) {
  const tr = useT(), lang = useLang(), paused = usePaused();
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), source = useStore((s) => s.source), live = useStore((s) => !s.sheet && s.stack.at(-1)?.name === "home");
  const t = queue[index], item = items.find((i) => i.key === source), name = item?.title ?? sourceName(source, queue, useLibrary.getState(), lang);
  const colour = useAsync(() => { const src = art(t.thumb, 64); return src ? hueOf(src) : undefined; }, [t.thumb]).data;
  const hide = { text: tr("core.hideFromHome"), icon: EyeOff, action: () => hideFromHome("tile:resume", tr("core.jumpBackIn")) };
  return (
    <li onContextMenu={(e) => (e.preventDefault(), item ? itemMenu(item, [hide]) : trackMenu(t, undefined, [hide]))} style={{ "--raw": colour ?? "#777" } as CSSProperties} className="jump group relative flex h-[52px] items-center gap-3 overflow-hidden rounded-md">
      <button onClick={toggle} aria-label={`${tr(paused ? "core.jumpBackIn" : "common.pause")}: ${name ?? t.title}`} className="hit" />
      <img src={art(t.thumb, 104)} alt="" className="pointer-events-none size-[52px] shrink-0 bg-disc object-cover" />
      <span className="pointer-events-none grid min-w-0 flex-1"><small className="truncate text-[12px] leading-[1.25] font-semibold">{tr("core.jumpBackIn")}</small><span className="truncate text-[14px] leading-[1.25] font-semibold">{name ?? <Title t={t} />}</span></span>
      <span aria-hidden className="rp pointer-events-none mr-2.5 grid max-md:hidden size-[30px] shrink-0 scale-90 place-items-center rounded-full bg-white text-[#111] opacity-0 shadow-[0_2px_8px_rgb(0_0_0/0.25)] transition-[opacity,scale] duration-150 group-hover:scale-100 group-hover:opacity-100">{paused ? <Play size={12} className="ml-px fill-current" /> : <Pause size={12} className="fill-current" />}</span>
      {live ? <LiveLine queue={queue} index={index} /> : <ProgressLine queue={queue} index={index} time={audioSnapshot().time} />}
    </li>
  );
}
const ProgressLine = ({ queue, index, time }: { queue: Track[]; index: number; time: number }) => <i aria-hidden style={{ scale: `${Math.min(1, (index + Math.min(1, time / (secs(queue[index].duration) || 1))) / queue.length)} 1` }} className="pointer-events-none absolute right-0 bottom-0 left-[52px] h-[3px] origin-left bg-white" />;
const LiveLine = (p: { queue: Track[]; index: number }) => <ProgressLine {...p} time={useAudio().time} />;
// Nonchalant's greeting buttons: Keep Going (the queue, where it stopped) and Shuffle Liked Songs.
function HomeActs() {
  const tr = useT();
  const queued = useStore((s) => !!s.queue[s.index]), paused = usePaused(), liked = useLibrary((s) => s.liked);
  return (
    <div className="ns-acts">
      {queued && <button onClick={toggle} className="ns-go">{paused ? <Play size={16} className="fill-current" /> : <Pause size={16} className="fill-current" />}{tr(paused ? "core.keepGoing" : "common.pause")}</button>}
      {liked.length > 0 && <button onClick={() => shufflePlay(liked, "liked")} className="ns-ghost"><Shuffle size={17} />{tr("np.shuffleLiked")}</button>}
    </div>
  );
}
const hm = (s: number, lang: Lang = getLang()) => (s >= 3600 ? tLang(lang, "core.hmHoursMinutes", { h: fmtNumber(Math.floor(s / 3600), undefined, lang), m: fmtNumber(Math.floor((s % 3600) / 60), undefined, lang) }) : tLang(lang, "core.hmMinutes", { m: fmtNumber(Math.max(1, Math.round(s / 60)), undefined, lang) }));
// What Home makes from your last 90 days of plays: your week, what's on repeat, every song you played, and
// your artists, most played first. Read once and kept ten minutes, so going back to Home is instant.
type Taste = { week: number; weekPlays: number; first?: Track; weekBy: { name: string; id?: string }[]; repeat: Track[]; played: Set<string>; albums: Set<string>; rotation: [Track, number][]; most: Track[]; recent: Set<string>; weekMost: Track[]; top: { name: string; id?: string; n: number; tracks: Track[] }[]; hours: number[]; total: number; local: number; artists: number };
let taste: { at: number; p: Promise<Taste> } | undefined;
// A song as it is now, not as it was when played or kept for the week: a file with your edits and cover since,
// else the library's copy (renamed artists, versions picked). ponytail: the library map is made each call.
const libById = () => { const l = useLibrary.getState(); return new Map([...l.liked, ...l.playlists.flatMap((p) => p.tracks)].map((x) => [x.id, x])); };
const asNow = (t: Track, lib: Map<string, Track>) => { const f = t.file && useLocal.getState().files[t.file]; return f ? fileTrack(f) : shownAs(lib.get(t.id) ?? t, useSwaps.getState()[t.id]); };
export function readTaste() {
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
function madeMixes(t: Taste, l: LibraryData, lang: Lang): Mix[] {
  const yours = yourArtists(t, l), liked = l.liked.filter((x) => !skipped(x)), year = Date.now() - 365 * 864e5;
  // Each Daily Mix is one of your artists and up to four more in their genre, as Spotify's are.
  const used = new Set<Yours>(), daily: Mix[] = [];
  for (const a of yours) {
    if (daily.length === 6 || used.has(a) || a.tracks.length < 3) continue;
    const g = genresOf(a.name)[0], group = [a, ...(g ? yours.filter((b) => b !== a && !used.has(b) && genresOf(b.name)[0] === g).slice(0, 4) : [])];
    group.forEach((b) => used.add(b));
    const tracks = shuffled(group.flatMap((b) => b.tracks.slice(0, 12)), `daily-${fold(a.name)}`).slice(0, 30), i = daily.length;
    daily.push({ id: `daily-${i + 1}`, name: tLang(lang, "core.mix.dailyName", { n: i + 1 }), colour: ["lilac", "lime", "sky", "bubblegum", "butter", "cobalt"][i], about: tLang(lang, "core.mix.dailyAbout", { artists: group.slice(0, 3).map((b) => b.name).join(", ") }), tracks, seeds: group.slice(0, 2).map((b) => b.tracks[0]) });
  }
  const old = liked.filter((x) => (x.at ?? 0) < year), capsule = (old.length >= 10 ? old : liked.slice(-Math.ceil(liked.length / 3))).filter((x) => !t.played.has(x.id));
  const mixes: Mix[] = [
    ...daily,
    { id: "discover", name: tLang(lang, "core.mix.discoverName"), colour: "butter", about: tLang(lang, "core.mix.discoverAbout"), tracks: [], seeds: (t.repeat.length ? t.repeat : yours.map((a) => a.tracks[0])).slice(0, 3) },
    // Like old Mixtape's: a few songs off each of their newest records, newest first.
    { id: "radar", name: tLang(lang, "core.mix.radarName"), colour: "tomato", about: tLang(lang, "core.mix.radarAbout"), tracks: [], fill: () => releasesFor(t).then((rs) => Promise.all(rs.slice(0, 8).map((r) => collection(r.id).then((c) => c.tracks.slice(0, 3), () => [] as Track[])))).then((l) => l.flat()) },
    // Your newest likes top it up, so it's there before you've played much.
    { id: "repeat", name: tLang(lang, "core.mix.repeatName"), colour: "bubblegum", about: tLang(lang, "core.mix.repeatAbout"), tracks: [...new Map([...t.repeat.filter((x) => !skipped(x)), ...liked].map((x) => [x.id, x])).values()].slice(0, 30) },
    // Liked over a year ago (or the oldest third of your likes) and not played in three months.
    { id: "capsule", name: tLang(lang, "core.mix.capsuleName"), colour: "cobalt", about: tLang(lang, "core.mix.capsuleAbout"), tracks: shuffled(capsule, "capsule").slice(0, 30) },
  ];
  // A mix needs ten songs, like old Mixtape's made lists, or something to fill it with.
  return yours.length ? mixes.filter((m) => m.tracks.length >= 10 || m.seeds?.length || m.fill) : [];
}
// Old Mixtape's "Made by Mixtape" smart playlists, kept up as you play. Each needs ten songs to show.
// ponytail: this device's plays only, until plays sync (1.2).
function smartMixes(t: Taste, liked: Track[], lang: Lang): Mix[] {
  const yours = new Set(t.top.map((a) => fold(a.name)));
  return [
    { id: "most", name: tLang(lang, "core.mix.mostName"), colour: "lime", about: tLang(lang, "core.mix.mostAbout"), tracks: t.most },
    { id: "gems", name: tLang(lang, "core.mix.gemsName"), colour: "lilac", about: tLang(lang, "core.mix.gemsAbout"), tracks: liked.filter((x) => !t.played.has(x.id) && !yours.has(fold(x.artists[0]?.name))).slice(0, 50) },
    { id: "forgotten", name: tLang(lang, "core.mix.forgottenName"), colour: "butter", about: tLang(lang, "core.mix.forgottenAbout"), tracks: shuffled(liked.filter((x) => !t.recent.has(x.id)), "forgotten").slice(0, 50) },
    { id: "deal", name: tLang(lang, "core.mix.dealName"), colour: "tomato", about: tLang(lang, "core.mix.dealAbout"), tracks: t.weekMost },
  ].filter((m) => m.tracks.length >= 10);
}
const GENRE_EXPLORE_MAP: Record<string, { genreId: string; subgenreId?: string }> = {
  "Dance/House": { genreId: "House" },
  "UK Garage": { genreId: "House", subgenreId: "uk-garage" },
  "Drum & Bass": { genreId: "Electronic", subgenreId: "dnb" },
  "Hip Hop": { genreId: "Hip-Hop" },
  Drill: { genreId: "Hip-Hop", subgenreId: "uk-rap" },
  Grime: { genreId: "Hip-Hop", subgenreId: "uk-rap" },
  "UK Rap": { genreId: "Hip-Hop", subgenreId: "uk-rap" },
  "German Rap": { genreId: "Hip-Hop", subgenreId: "deutschrap" },
  Soul: { genreId: "R&B", subgenreId: "neo-soul" },
};
export const genreExploreTarget = (bucket: string): { genreId: string; subgenreId?: string } => GENRE_EXPLORE_MAP[bucket] ?? { genreId: bucket };

export function pickGenreSeeds(tracks: Track[], max = 2): Track[] {
  const out: Track[] = [], seen = new Set<string>();
  for (const t of tracks) {
    if (out.length >= max) break;
    const k = fold(t.artists[0]?.name);
    if (k && !seen.has(k)) seen.add(k), out.push(t);
  }
  for (const t of tracks) {
    if (out.length >= max) break;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

export function blendGenreMix(own: Track[], similar: Track[], essentials: Track[], isKnown: (t: Track) => boolean, key: string, target = 40, week?: number): Track[] {
  const uniqueOwn: Track[] = [], ownSeen = new Set<string>();
  for (const t of shuffled(own, key, week)) {
    const k = songOf(t);
    if (!ownSeen.has(k)) ownSeen.add(k), uniqueOwn.push(t);
  }
  const ownCap = Math.min(14, uniqueOwn.length), mine: Track[] = [], mineUsed = new Set<string>(), ownArtist = new Map<string, number>();
  for (const t of uniqueOwn) {
    if (mine.length >= ownCap) break;
    const a = fold(t.artists[0]?.name), n = a ? (ownArtist.get(a) ?? 0) : 0;
    if (a && n >= 3) continue;
    if (a) ownArtist.set(a, n + 1);
    mine.push(t), mineUsed.add(songOf(t));
  }
  for (const t of uniqueOwn) {
    if (mine.length >= ownCap) break;
    const k = songOf(t);
    if (!mineUsed.has(k)) mine.push(t), mineUsed.add(k);
  }

  const ess = shuffled(essentials, `${key}:ess`, week), sim = shuffled(similar, `${key}:sim`, week);
  const interleaved: Track[] = [];
  for (let i = 0, max = Math.max(ess.length, sim.length); i < max; i++) {
    if (ess[i]) interleaved.push(ess[i]);
    if (sim[i]) interleaved.push(sim[i]);
  }
  const discSeen = new Set<string>(mine.map(songOf)), uniqueDisc: Track[] = [];
  for (const t of interleaved) {
    const k = songOf(t);
    if (!discSeen.has(k)) discSeen.add(k), uniqueDisc.push(t);
  }
  const ordered = [...uniqueDisc.filter((t) => !isKnown(t)), ...uniqueDisc.filter((t) => isKnown(t))];
  const disc: Track[] = [], discArtist = new Map<string, number>(), discCap = Math.max(0, target - mine.length);
  for (const t of ordered) {
    if (disc.length >= discCap) break;
    const a = fold(t.artists[0]?.name), n = a ? (discArtist.get(a) ?? 0) : 0;
    if (a && n >= 2) continue;
    if (a) discArtist.set(a, n + 1);
    disc.push(t);
  }
  if (!disc.length) return uniqueOwn.slice(0, target);

  const out: Track[] = [];
  let mi = 0, di = 0;
  while (out.length < target && (mi < mine.length || di < disc.length)) {
    if (mi < mine.length && out.length < target) out.push(mine[mi++]);
    for (let k = 0; k < 2 && di < disc.length && out.length < target; k++) out.push(disc[di++]);
  }
  return out;
}

const within4s = <T,>(p: Promise<T>, fb: T) => Promise.race([p, new Promise<T>((ok) => setTimeout(() => ok(fb), 4000))]);

async function fillGenreMix(bucket: string, own: Track[], t: Taste): Promise<Track[]> {
  const seeds = pickGenreSeeds(own, 2), target = genreExploreTarget(bucket);
  const prof = profileFor(target.genreId), src = prof?.subgenres.find((s) => s.id === target.subgenreId) ?? prof;
  const cachedAnthems = peekExplore(target.genreId, target.subgenreId, "anthems")?.tracks;
  const cachedScene = peekExplore(target.genreId, target.subgenreId, "scene")?.tracks;
  const plQuery = src?.playlistQuery.anthems ?? `${bucket} essentials`;
  const songQuery = src?.playlistQuery.scene ?? `${bucket} hits`;

  const [radioLists, anthems, scene] = await Promise.all([
    Promise.all(seeds.map((s) => within4s(youtubeId(s).then(radio).catch(() => [] as Track[]), []))),
    cachedAnthems
      ? Promise.resolve(cachedAnthems)
      : within4s(searchKind(plQuery, "playlist").then((ps) => (ps[0] ? collection(ps[0].id).then((c) => c.tracks, () => [] as Track[]) : [])).catch(() => [] as Track[]), []),
    cachedScene
      ? Promise.resolve(cachedScene)
      : within4s(searchKind(songQuery, "song").catch(() => [] as Track[]), []),
  ]);
  const clean = (x: Track) => !skipped(x) && !upload(x) && !isSpamTrack(x) && !isLiveSet(x) && !x.id.startsWith("sc:");
  const similar: Track[] = [];
  for (let i = 0, max = Math.max(0, ...radioLists.map((l) => l.length)); i < max; i++) {
    for (let k = 0; k < radioLists.length; k++) {
      const x = radioLists[k][i];
      if (x && clean(x)) similar.push({ ...x, via: { title: seeds[k].title, by: seeds[k].artists[0]?.name ?? "" } });
    }
  }
  const essentials: Track[] = [];
  for (let i = 0, max = Math.max(anthems.length, scene.length); i < max; i++) {
    if (anthems[i] && clean(anthems[i])) essentials.push(anthems[i]);
    if (scene[i] && clean(scene[i])) essentials.push(scene[i]);
  }
  if (!similar.length && !essentials.length) return [];
  const l = useLibrary.getState(), knownSongs = new Set([...l.liked.map(songOf), ...l.playlists.flatMap((p) => p.tracks.map(songOf))]);
  const isKnown = (x: Track) => knownSongs.has(songOf(x)) || t.played.has(x.id) || t.played.has(known(x.id) ?? x.id);
  return blendGenreMix(own, similar, essentials, isKnown, `genre-${bucket}`, 40);
}

// Home's genre shelf: mixes introducing each of your genres (5+ of your songs), blending your favourites with essentials and similar finds.
function genreMixes(t: Taste, l: LibraryData, lang: Lang): Mix[] {
  const by = new Map<string, Track[]>();
  for (const a of yourArtists(t, l)) { const g = genresOf(a.name)[0]; if (g) by.set(g, [...(by.get(g) ?? []), ...a.tracks]); }
  return [...by].filter(([, x]) => x.length >= 5).sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([g, x], i): Mix => ({ id: `genre-${fold(g).replace(/\W+/g, "-")}`, name: genreLabel(g, lang), colour: ["sky", "bubblegum", "lime", "butter", "lilac", "tomato"][i], about: tLang(lang, "core.mix.genreAbout", { genre: genreLabel(g, lang) }), tracks: shuffled(x, `genre-${g}`).slice(0, 40), seeds: pickGenreSeeds(x, 2), fill: () => fillGenreMix(g, x, t) }));
}
// The genre you play most, by your top artists' genres, and the songs of yours in it (Radios uses it).
type Genre = { name: string; tracks: Track[] };
export const genreFor = (t: Taste) => Promise.all(t.top.slice(0, 8).map((a) => genreOf(a.name))).then((gs): Genre | undefined => {
  const by = new Map<string, Taste["top"]>();
  gs.forEach((g, i) => g && by.set(g, [...(by.get(g) ?? []), t.top[i]]));
  const [name, artists] = [...by].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  if (!name || artists.length < 2) return undefined;
  const tracks = artists.flatMap((a) => a.tracks.slice(0, 8).map((x, i) => [i, x] as const)).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  return { name: name.replace("Hip-Hop/Rap", "Hip-Hop"), tracks: tracks.slice(0, 20) };
});
let genre: Promise<Genre | undefined> | undefined;
function useMixes() {
  const lang = useLang();
  const l = useLibrary(), swapped = useAccount((s) => s.swapped), cleared = useHistory((s) => !s.recent.length), t = useAsync(readTaste, [swapped, cleared]).data, tags = useGenres((s) => s.artists);
  // Your artists' genres are looked up in the background, and the mixes are made again as they come in.
  useEffect(() => void (t && learn(yourArtists(t, l).slice(0, 60).map((a) => a.name))), [t, l.liked, l.playlists]);
  return useMemo(() => t && { taste: t, mixes: madeMixes(t, l, lang), smart: smartMixes(t, l.liked, lang), genres: genreMixes(t, l, lang) }, [t, l.liked, l.playlists, l.hidden, l.blocked, tags, lang]);
}
// A mix as made this week: the copy kept for the week if there is one, else made now (with its radio songs, once
// online) and kept. Discover is only radio songs; the others take turns with yours. A song you hide or an artist you
// block mid-week drops out at once.
const filled = new Map<string, Promise<Track[]>>();
// Another account (or none): nothing Home made from the last one's plays, or its searches, carries over. Again once its
// library is swapped in (swapped), since a Home drawn mid-swap read the last one's plays.
useAccount.subscribe((s, p) => void ((s.user?.id !== p.user?.id || s.swapped !== p.swapped) && ((taste = genre = radar = undefined), filled.clear(), kept.clear(), passed.clear())));
// History cleared (Settings → Danger Zone): the mixes, radios and "This week" made from those plays go at once, not
// when the ten-minute copy runs out.
useHistory.subscribe((s, p) => void (!s.recent.length && p.recent.length && ((taste = genre = radar = undefined), filled.clear(), kept.clear())));
// A mix that came in from another computer replaces this one's (ignoring cover-only saves).
useWeekly.subscribe((s, p) => Object.keys(s.mixes).forEach((id) => (s.mixes[id]?.week !== p.mixes[id]?.week || s.mixes[id]?.tracks !== p.mixes[id]?.tracks) && filled.delete(id)));
// Someone's upload, not a released song: no album, and titled like a video ("Drake - Hotline Bling (Official Audio)" from a
// fan channel that plays another song). Radio finds like that stay out of mixes.
const upload = (x: Track) => !x.albumId && /\s[-–]\s|[([]\s*(?:official|lyrics?|audio|video|visuali[sz]er|hd|hq|mv)\b/i.test(x.title);
const withRadio = (m: Mix, t: Taste) => Promise.all(m.seeds!.map((s) => youtubeId(s).then(radio).catch(() => [] as Track[]))).then((lists) => {
  if (!lists.some((l) => l.length)) return []; // offline or failed: try again next time
  const seen = new Set([...m.tracks.map((x) => x.id), ...(m.id === "discover" ? [...t.played, ...useLibrary.getState().liked.map((x) => x.id)].flatMap((id) => [id, known(id) ?? id]) : [])]); // an imported song's YouTube one too
  const fresh = lists.flatMap((l, k) => l.map((x, i) => [i, { ...x, via: { title: m.seeds![k].title, by: m.seeds![k].artists[0]?.name ?? "" } }] as const)).sort((a, b) => a[0] - b[0]).flatMap(([, x]) => (seen.has(x.id) || skipped(x) || upload(x) ? [] : (seen.add(x.id), [x])));
  return m.id === "discover" ? fresh.slice(0, 30) : [...m.tracks.flatMap((x, i) => (fresh[i] ? [x, fresh[i]] : [x])), ...fresh.slice(m.tracks.length)].slice(0, 40);
});
function fillMix(m: Mix, t: Taste) {
  let p = WEEKLY_CACHE.test(m.id) ? filled.get(m.id) : Promise.resolve(m.tracks); // the others are kept up as you play
  if (!p) filled.set(m.id, (p = weeklyReady.then(() => {
    const week = weekOf(m.id), had = useWeekly.getState().mixes[m.id];
    if (had?.week === week) return had.tracks;
    return (m.fill ? m.fill() : m.seeds?.length ? withRadio(m, t) : Promise.resolve(m.tracks)).then((l) => (l.length ? keepWeek(m.id, week, l) : filled.delete(m.id), l.length ? l : m.tracks));
  })));
  // One song once: a radio find can be the same song as one of yours under another id (Spotify's and YouTube's).
  // An upload kept before that rule goes too; your own songs stay, album or not.
  // A radio find with no album is a video, even one titled plainly ("Hotline Bling", with its video still and no E):
  // it shows as the song it is, or stays out. Kept weeks get the same, so an old find is fixed too.
  return p.then(async (l) => {
    const lib = libById(), own = new Set(m.tracks.map((x) => x.id)), mine = (x: Track) => own.has(x.id) || lib.has(x.id), seen = new Set<string>();
    if (m.seeds?.length) { const odd = l.filter((x) => !x.albumId && !mine(x)), as = new Map((await asSongs(odd)).map((s, i) => [odd[i].id, { ...s, via: odd[i].via }])); l = l.map((x) => as.get(x.id) ?? x).filter((x) => x.albumId || mine(x)); }
    return l.filter((x) => !skipped(x) && (!upload(x) || mine(x)) && !seen.has(songOf(x)) && !!seen.add(songOf(x))).map((x) => asNow(x, lib));
  });
}
// done: the fill came back (empty, if YouTube Music didn't answer). again: bump it to try again.
function useMixFill(m?: Mix, t?: Taste, again = 0, lazy = false) {
  const online = useOnline(), had = useWeekly((s) => m && s.mixes[m.id]), files = useLocal((s) => s.files), edits = useLocal((s) => s.edits);
  const isWeekly = !!m && WEEKLY_CACHE.test(m.id);
  const week = m ? weekOf(m.id) : 0;
  const savedTracks = isWeekly && had?.week === week ? had.tracks : undefined;
  const mRef = useRef(m);
  mRef.current = m;
  const r = useAsync(
    () => (mRef.current && t && !(lazy && !savedTracks) ? fillMix(mRef.current, t) : undefined),
    [m?.id, isWeekly ? (savedTracks ?? m?.tracks.length) : m, t, online, again, lazy, files, edits],
  ); // an edited song shows at once; background genre updates don't reset saved weekly mixes
  return { tracks: r.data ?? savedTracks ?? m?.tracks ?? [], done: !r.loading && (!!r.data || !!r.error) };
}
const useMixTracks = (m?: Mix, t?: Taste, lazy = false) => useMixFill(m, t, 0, lazy).tracks;
// What a mix's page says while it's filling, past the first few seconds.
const MIX_SAY_KEYS: Record<string, PlainKey[]> = {
  radar: ["core.mix.sayRadar1", "core.mix.sayRadar2"],
  discover: ["core.mix.sayDiscover1", "core.mix.sayDiscover2"],
};
const mixFrom = (id: string) => `mix:${id}`;
const mixNames: Record<string, string> = {};
const mixNameById = (id: string, lang: Lang = getLang()): string | undefined => {
  const m = id.match(/^daily-(\d+)$/);
  if (m) return tLang(lang, "core.mix.dailyName", { n: +m[1] });
  const keys: Record<string, PlainKey> = {
    discover: "core.mix.discoverName",
    radar: "core.mix.radarName",
    repeat: "core.mix.repeatName",
    capsule: "core.mix.capsuleName",
    most: "core.mix.mostName",
    gems: "core.mix.gemsName",
    forgotten: "core.mix.forgottenName",
    deal: "core.mix.dealName",
  };
  return keys[id] ? tLang(lang, keys[id]) : undefined;
};
 // for "Pick up where you left off"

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
const WEEKLY = /^(daily-\d|discover|radar|repeat|capsule)$/, WEEKLY_CACHE = /^(daily-\d|discover|radar|repeat|capsule|genre-)/, SMART = /^(most|gems|forgotten|deal)$/;
export function MixCover({ m, tracks, shape = SHAPE, from = mixFrom(m.id), no: _no }: { m: Mix; tracks: Track[]; shape?: number[]; from?: string; no?: number }) {
  const tr = useT();
  const isWeekly = WEEKLY.test(m.id);
  const week = isWeekly ? weekOf(m.id) : 0;
  const savedMix = useWeekly((s) => (isWeekly ? s.mixes[m.id] : undefined));
  const saved = savedMix?.week === week ? savedMix : undefined;
  const [hydrated, setHydrated] = useState(() => useWeekly.persist.hasHydrated());
  useEffect(() => (hydrated ? undefined : useWeekly.persist.onFinishHydration(() => setHydrated(true))), [hydrated]);

  const top = isWeekly && tracks.find((x) => x.thumb)?.thumb;
  // The mix's lead artist's photo (its first song's artist), cached once per week so covers never flicker on launch.
  const lead = top ? tracks.find((x) => x.artists[0])?.artists[0] : undefined, online = useOnline();
  const needResolve = hydrated && !!top && (!saved?.cover);
  const photoReq = useAsync(
    () =>
      needResolve && lead && online
        ? (lead.id?.startsWith("UC") ? Promise.resolve(lead.id) : artistByName(lead.name))
            .then((id) => (id ? loadArtist(id, lead.name).page.then((p) => ({ url: p.banner })) : { url: undefined }))
            .catch(() => ({ url: undefined }))
        : undefined,
    [needResolve, lead?.name, online],
  ).data;
  const xReq = useAsync(() => (needResolve && photoReq?.url ? subjectX(photoReq.url) : undefined), [needResolve, photoReq?.url]).data;

  const settled = !needResolve || !online || !lead || !!photoReq;
  const waiting = isWeekly && (!hydrated || (!saved?.cover && needResolve && (!settled || (photoReq?.url ? xReq === undefined : false))));
  const chosenCover = saved?.cover ?? (waiting ? undefined : (photoReq?.url || top || undefined));
  const chosenX = saved?.cover ? (saved.coverX ?? 0.5) : (photoReq?.url ? (xReq ?? 0.5) : 0.5);

  useEffect(() => {
    if (isWeekly && hydrated && !saved?.cover && chosenCover && !waiting) {
      keepWeekCover(m.id, week, chosenCover, chosenX);
    }
  }, [isWeekly, hydrated, saved?.cover, m.id, week, chosenCover, chosenX, waiting]);

  if (useSettings((s) => s.look) === "nonchalant") return <NsCover id={m.id} name={m.name} colour={m.colour} src={chosenCover ? art(chosenCover, 600) : undefined} at={chosenCover ? chosenX : undefined} from={from} />;
  if (waiting) return (
    <div style={{ "--c": `var(--color-${m.colour})` } as CSSProperties} className="@container relative size-full overflow-hidden bg-disc text-white">
      <div className="absolute inset-0 bg-linear-to-t from-black/55 to-transparent to-55%" />
      <span className="cover-name absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-2 py-[0.15em] font-display text-[13cqw] @max-[80px]:text-[17cqw] leading-[0.9] font-extrabold tracking-[-0.02em] [font-stretch:75%]">{m.name}</span>
    </div>
  );
  // Lens (the mix covers sketch's B): the face sharp in the middle, melting into blur at the edges.
  const src = chosenCover && art(chosenCover, 600), pos = `${chosenX * 100}% 30%`;
  if (src) return (
    <div style={{ "--c": `var(--color-${m.colour})` } as CSSProperties} className="@container relative size-full overflow-hidden bg-disc text-white">
      <img src={src} alt="" style={{ objectPosition: pos }} className="absolute inset-0 size-full scale-125 object-cover blur-[14px] saturate-[1.6] brightness-90" />
      <img src={src} alt="" style={{ objectPosition: pos }} className="lens absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-linear-to-t from-black/65 to-transparent to-50%" />
      <span className="cover-name absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-2 py-[0.15em] font-display text-[13cqw] @max-[80px]:text-[17cqw] leading-[0.9] font-extrabold tracking-[-0.02em] [font-stretch:75%]">{m.name}</span>
    </div>
  );
  const list = tracks.slice(0, 9).map((x) => secs(x.duration)), lo = Math.min(...list), hi = Math.max(...list);
  const h = list.length >= 5 ? list.map((s) => 12 + 28 * ((s - lo) / (hi - lo || 1))) : shape, x0 = 50 - (h.length * 8.2 - 3.2) / 2;
  const maxWord = Math.max(1, ...m.name.split(/\s+/).map((w) => w.length));
  return (
    <div style={{ background: `var(--color-${m.colour})`, "--cw": `min(13cqw, ${Math.round(115 / Math.max(8, maxWord))}cqw)` } as CSSProperties} className="@container relative size-full text-on-colour">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full @max-[80px]:translate-y-[3%] @max-[80px]:scale-[1.2]" aria-hidden>
        <Wave from={from} move={m.id.startsWith("artist-") ? ARTIST_MOVES[m.colour] : MOVES[m.id.replace(/-.*/, "")]}>{h.map((y, i) => <rect key={i} style={{ "--i": i, "--d": Math.abs(i - (h.length - 1) / 2), "--r": (i * 5 % 9) / 9 } as CSSProperties} x={x0 + i * 8.2} y={36 - y / 2} width={5} height={y} rx={2.5} fill="currentColor" />)}</Wave>
      </svg>
      {/* In the sidebar's small cover the name and the wave grow, so they still read. */}
      {SMART.test(m.id) && <Sparkle aria-label={tr("core.smartPlaylist")} className="ns-spark absolute top-[8%] left-[9%] size-[9cqw] fill-current @max-[80px]:hidden" />}
      <span className="cover-name absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-3 py-[0.15em] font-display [font-size:var(--cw)] @max-[80px]:text-[20cqw] leading-[0.9] font-extrabold tracking-[-0.02em] text-balance [font-stretch:75%]">{m.name}</span>
    </div>
  );
}
// Nonchalant's made cover (the sketch's E+ and T2): fine bars from the picture (or the name's cloud of light) in its colour,
// its name in wide type fading from white into its colour (index.css .ns-cover).
export function NsCover({ id, name, colour, src, at, from }: { id: string; name: string; colour: string; src?: string; at?: number; from?: string }) {
  return (
    <div style={{ "--c": `var(--color-${colour})`, "--n": Math.max(1, ...name.split(" ").map((w) => w.length)) } as CSSProperties} className="ns-cover @container relative size-full">
      <Bars src={src} name={id} colour={colour} from={from} at={at} />
      {name && <span className="cover-name">{name}</span>}
    </div>
  );
}
// A mix on Home: its cover opens it, the orange button plays it (Pause, once it's playing), and under it, who's in it.
function MixCard({ m, t, no }: { m: Mix; t: Taste; no?: number }) {
  const tr = useT();
  const tracks = useMixTracks(m, t, m.id.startsWith("genre-")), from = mixFrom(m.id), ns = useSettings((s) => s.look) === "nonchalant";
  const kept = useMade(from), keptFrom = kept ? libraryKey("playlist", kept) : undefined;
  const here = useStore((s) => (s.source === from || (!!keptFrom && s.source === keptFrom)) && s.index >= 0), paused = useSyncExternalStore(subscribeAudio, () => audio.paused);
  const who = [...new Set(tracks.map((x) => x.artists[0]?.name).filter(Boolean))];
  mixNames[from] = m.name;
  const start = () => (here ? toggle() : void fillMix(m, t).then((l) => (l.length ? playList(l, from) : notify({ warn: true, text: tr("core.goOnlineMix") }))));
  return (
    <div onContextMenu={(e) => (e.preventDefault(), popup([{ text: tr("common.play"), icon: Play, action: start }, radioItem(tracks, from), { item: "Separator" }, { text: tr("core.removeFromHome"), icon: EyeOff, action: () => hideFromHome(from, m.name) }]))} className="group relative grid content-start gap-2.5">
      <button onClick={() => open({ name: "mix", id: m.id })} aria-label={tr("profile.openName", { name: m.name })} className="hit" />
      <div className="pointer-events-none relative aspect-square overflow-hidden rounded-xl [&_.cover-name]:right-[28%] transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
        <MixCover m={m} tracks={tracks} no={no} />
        <button onClick={start} aria-label={tr(here && !paused ? "nonstop.pauseName" : "nonstop.playName", { name: m.name })} style={ns ? { background: `var(--color-${m.colour})` } : undefined} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full ${ns ? "bg-brand text-on-colour" : "bg-accent text-paper"} shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
        {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
      <span className="pointer-events-none line-clamp-2 text-[15px] leading-snug font-medium tracking-[-0.005em] text-pretty text-ink/65">{who.length ? (who.length > 3 ? tr("core.artistsAndMore", { artists: who.slice(0, 3).join(", ") }) : who.join(", ")) : tr("np.newToYou")}</span>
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
  const tr = useT();
  const kept = !!useMade(from), label = tr(kept ? "core.openSavedPlaylist" : "core.saveAsPlaylist");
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
  const tr = useT();
  const made = useMixes(), m = [...(made?.mixes ?? []), ...(made?.smart ?? []), ...(made?.genres ?? [])].find((x) => x.id === id);
  const [again, setAgain] = useState(0), { tracks, done } = useMixFill(m, made?.taste, again), from = mixFrom(id);
  const plain = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: a mix's page is a playlist's, with who's in it under the name
  const hidden = useSettings((s) => s.homeHidden), no = m && [made!.mixes.filter((x) => !hidden?.includes(mixFrom(x.id))), made!.smart, made!.genres].find((l) => l.includes(m))?.indexOf(m); // its number on Home
  const kept = useMade(from), keptFrom = kept ? libraryKey("playlist", kept) : undefined;
  useFollow(m, tracks, kept);
  // Nonchalant: the room behind the page (App.tsx Room) is the mix's own cover, blown up and blurred, as the sketch has it.
  const top = m && WEEKLY.test(m.id) ? tracks.find((x) => x.thumb)?.thumb : undefined;
  useEffect(() => void (plain && m && stillOf(top && art(top, 600), m.id, m.colour).then((u) => useRooms.setState({ [id]: u }))), [plain, id, m?.id, m?.colour, top]);
  if (!made) return null;
  if (!m) return <Lost title={tr("core.nothingHereYet")} text={tr("core.mixEmptyText")} action={findSongs} />;
  const who = [...new Set(tracks.map((x) => x.artists[0]?.name).filter(Boolean))], kind = tr(made.genres.includes(m) ? "core.genreMix" : id.startsWith("daily-") ? "core.dailyMix" : "core.mix");
  return (
    <Record
      cover={<MixCover m={m} tracks={tracks} no={no} />}
      hue={`var(--color-${m.colour})`}
      name={m.name}
      title={<h1 className="rec-title"><Label title={m.name} /></h1>}
      about={plain ? who.length > 0 && <p className="text-balance text-brand-ink">{who.length > 3 ? tr("core.artistsAndMore", { artists: who.slice(0, 3).join(", ") }) : who.join(", ")}</p> : <p className="text-[13px] leading-[1.45] text-pretty text-muted">{m.about}</p>}
      who={<ByMixtape />}
      meta={plain ? <>{kind} · <MadeFor tracks={tracks} /></> : <MadeFor tracks={tracks} />}
      tracks={tracks}
      from={from}
      also={keptFrom}
      actions={<><ShuffleButton from={from} icon={24} className={shuffleGhost} /><SaveMade from={from} name={m.name} tracks={tracks} look={{ colour: m.colour }} />{plain && <DownloadButton id={from} about={() => ({ title: m.name, thumb: tracks.find((x) => x.thumb)?.thumb, collection: { title: m.name, by: [], meta: [], tracks } })} tracks={tracks} />}<MoreButton menu={() => popup(listItems(tracks, from))} /></>}
    >
      {tracks.length ? (
        <TrackList tracks={tracks} from={from} numbered />
      ) : done ? (
        <Empty className="mx-3" title={tr("core.didntComeThrough")} text={tr("core.mixLoadError", { name: m.name })} action={{ label: tr("common.tryAgain"), run: () => setAgain((n) => n + 1) }} />
      ) : (
        <div className="grid place-items-center py-16"><Waiting size={32} say={(MIX_SAY_KEYS[id] ?? ["core.mix.sayDefault"]).map((k) => tr(k))} /></div>
      )}
    </Record>
  );
}
// A shelf that fills one row and shows the rest in place with its heading's ›, only where there's more than a row.
// big: FOUR's bigger cards; lead: a display heading too.
export function Shelf({ id, title, count, big, lead, round, children }: { id?: string; title: string; count: number; big?: boolean; lead?: boolean; round?: boolean; children: (grid: string) => ReactNode }) {
  const [more, setMore] = useState(false), home = useContext(Foldable), ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: every cover on Home is a mix's size, artists (round) stay smaller
  const bigGrid = !!(big || (home && ns && !round));
  const cols = bigGrid ? [2, 3, 4, 4, 5, 6, 7, 8, 9] : [3, 4, 5, 6, 7, 8, 9, 10, 11];
  return (
    <section className={`grid ${home || big ? "gap-4" : "gap-3"}`}>
      <ShelfTitle id={id} title={title} count={count} big={lead} {...(count > cols[0] && { run: () => setMore(!more), open: more, more: cols.map((n, i) => (count <= n ? STEPS[i] : "")).join(" ") })} />
      {children(more ? (bigGrid ? FOUR_ALL : ALL) : (bigGrid ? FOUR : SIX))}
    </section>
  );
}
// Back in Rotation: songs you've played more than once, last played first. From Your Shelves: four saved
// albums you haven't played in three months, a different four each day.
function Rotation({ t }: { t: Taste }) {
  const tr = useT(), lang = useLang();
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
          <ShelfTitle id="Back in Rotation" title={tr("core.backInRotation")} run={() => open({ name: "history" })} />
          <ol className={`-mx-2 grid gap-x-6 gap-y-1 ${shelves.length && !ns ? "grid-cols-2 @max-6xl:grid-cols-1" : "grid-cols-[repeat(auto-fill,minmax(300px,1fr))]"}`}>
            {t.rotation.map(([x, at], i) => (
              <li key={x.id} {...warmSong(x)} onContextMenu={(e) => (e.preventDefault(), trackMenu(x))} className="group relative flex items-center gap-3.5 rounded-xl px-2 py-2 transition-colors hover:bg-ink/[0.04]">
                <button onClick={() => play(songs, i)} aria-label={tr("np.playSong", { title: x.title })} className="hit" />
                <div className="pointer-events-none relative size-13 shrink-0 overflow-hidden rounded-lg bg-disc"><img src={art(x.thumb, 120)} alt="" loading="lazy" className="size-full object-cover" /><CoverPlay /></div>
                <div className="min-w-0 flex-1">
                  <div className={`truncate font-semibold ${current && sameSong(current, x) ? "text-accent" : ""}`}><SongName t={x} /></div>
                  <div className="truncate text-sm text-muted"><Badges t={x} /><Artists list={x.artists} /></div>
                </div>
                <span className="sys shrink-0 text-[13px] text-muted">{ago(at, lang)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {shelves.length > 0 && (
        <section className="grid content-start gap-4">
          <ShelfTitle id="From Your Shelves" title={tr("core.fromYourShelves")} run={() => showLibrary("albums")} />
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
export const allowAlerts = async () => canHaveFiles || ("Notification" in window && (await Notification.requestPermission()) === "granted");
async function tell(rs: Release[]) {
  if (!canHaveFiles) return void (Notification.permission === "granted" && rs.forEach((r) => (new Notification(tx("core.newFromArtist", { name: r.by ?? "" }), { body: r.title, icon: art(r.thumb, 300) }).onclick = () => (focus(), open({ name: "collection", id: r.id })))));
  const cards: Card[] = await Promise.all(rs.map(async (r) => ({ id: r.id, title: r.title, by: r.by, kind: r.kind, out: r.out, thumb: art(r.thumb, 300), wash: await hueOf(art(r.thumb, 64) ?? ""), calm: calm() })));
  if (await WebviewWindow.getByLabel("alert")) return void emitTo("alert", "cards", cards);
  new WebviewWindow("alert", { url: `/#${encodeURIComponent(JSON.stringify(cards))}`, title: "Mixtape", width: 384, height: 116, resizable: false, decorations: false, transparent: true, shadow: true, alwaysOnTop: true, skipTaskbar: true, visibleOnAllWorkspaces: true, acceptFirstMouse: true, visible: false, focus: false }); // alert.tsx shows it once it's a panel
}
if (canHaveFiles) void listen<string>("play-record", (e) => void playCollection(e.payload));
 // the card's Play

// Old Mixtape's "New release from": the newest record by an artist you play, bigger than a card, with its day.
function NewRelease({ t }: { t?: Taste }) {
  const tr = useT(), lang = useLang();
  const online = useOnline(), r = useAsync(() => (online && t ? releasesFor(t) : undefined), [t, online]).data?.[0];
  if (!r) return null;
  return (
    <section className="grid content-start gap-3">
      <ShelfTitle id="New Release From" title={tr("core.newReleaseFrom")} />
      <div className="grid gap-3">
        <button onClick={() => r.artist && open({ name: "artist", id: r.artist, by: r.by })} className="press flex items-center gap-3 justify-self-start text-[17px] font-semibold">
          <img src={art(r.face, 96)} alt="" className="size-10 rounded-full bg-disc object-cover" />{r.by}
        </button>
        <div className="group relative flex items-center gap-3.5 rounded-2xl bg-ink/[0.05] p-3 transition-colors hover:bg-ink/[0.08]">
          <button onClick={() => open({ name: "collection", id: r.id })} aria-label={tr("alert.openTitle", { title: r.title })} className="hit" />
          <img src={art(r.thumb, 300)} alt="" className="pointer-events-none size-[112px] shrink-0 rounded-[10px] bg-disc object-cover shadow-[0_3px_14px_rgb(0_0_0/0.18)] transition-shadow group-hover:shadow-[0_7px_28px_rgb(0_0_0/0.32)]" />
          <div className="pointer-events-none grid min-w-0 flex-1 gap-1">
            {r.kind && <span className="text-[11.5px] font-semibold tracking-[0.04em] text-muted uppercase">{kindLabel(r.kind, lang)}</span>}
            <b className="line-clamp-2 text-xl leading-tight font-bold tracking-[-0.01em]">{r.title}</b>
            <span className="text-[12px] text-muted">{fmtDate(new Date(`${r.out}T12:00`), { day: "numeric", month: "short", year: "numeric" }, lang)}</span>
          </div>
          <button onClick={() => void playCollection(r.id)} aria-label={tr("alert.playTitle", { title: r.title })} className="press relative grid size-[42px] shrink-0 place-items-center rounded-full bg-brand text-white shadow-[0_3px_14px_rgb(0_0_0/0.3)]"><Play size={15} className="ml-0.5 fill-current" /></button>
        </div>
      </div>
    </section>
  );
}
// Recently Released, like old Mixtape's: your artists' newest records first, then this week's new ones by
// anyone you play or follow; with none of yours, this week's new releases.
function Released({ t }: { t?: Taste }) {
  const tr = useT();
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
  return <Shelf id={list.length ? "Recently Released" : "New Releases"} title={tr(list.length ? "core.recentlyReleased" : "core.newReleases")} count={shown.length}>{(grid) => <>{r && <Newest r={r} />}{albums(grid)}</>}</Shelf>;
}
// Nonchalant's New Release From: a banner the width of the row above Recently Released's covers, on the artist's photo,
// with the record's cover in its first column (a mix's size, in line with the covers under it), then its day, name and artist.
function Newest({ r }: { r: Release }) {
  const tr = useT(), lang = useLang();
  const kindTitle = r.kind === "Album" ? tr("alert.newAlbum") : r.kind === "Single" ? tr("alert.newSingle") : r.kind === "EP" ? tr("alert.newEp") : r.kind ? tr("alert.newKind", { kind: kindLabel(r.kind, lang) ?? r.kind }) : tr("alert.newRelease");
  return (
    <div onContextMenu={(e) => (e.preventDefault(), albumMenu(r))} className={`group relative isolate mb-4 overflow-hidden rounded-xl bg-disc text-white ${FOUR_ALL} wide`}>
      <button onClick={() => open({ name: "collection", id: r.id })} aria-label={tr("alert.openTitle", { title: r.title })} className="hit" />
      {r.face && <img src={art(r.face, 1200)} alt="" className="pointer-events-none absolute inset-0 -z-10 size-full object-cover object-[50%_30%] transition-transform duration-500 ease-(--ease-out) group-hover:scale-[1.03]" />}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-black/90 via-black/60 to-black/15" />
      <img src={art(r.thumb, 600)} alt="" className="pointer-events-none aspect-square w-full object-cover" />
      <div className="pointer-events-none col-[2/-1] flex min-w-0 flex-col py-6 pr-6">
        <span className="font-mono text-[12px] tracking-[0.06em] text-white/70 uppercase">{kindTitle} · {fmtDate(new Date(`${r.out}T12:00`), { day: "numeric", month: "short" }, lang)}</span>
        <b className="mt-auto line-clamp-2 max-w-[18ch] text-[clamp(28px,3.6cqw,52px)] leading-[0.95] font-extrabold tracking-[-0.03em] [font-stretch:87.5%]">{r.title}</b>
        <div className="mt-4 flex items-center gap-4">
          <button onClick={() => r.artist && open({ name: "artist", id: r.artist, by: r.by })} className="press pointer-events-auto relative min-w-0 truncate text-[16px] font-semibold text-white/85 hover:text-white hover:underline">{r.by}</button>
          <button onClick={() => void playCollection(r.id)} aria-label={tr("alert.playTitle", { title: r.title })} className="press pointer-events-auto relative ml-auto grid size-12 shrink-0 place-items-center rounded-full bg-brand text-white shadow-lg shadow-black/30"><Play size={19} className="ml-0.5 fill-current" /></button>
        </div>
      </div>
    </div>
  );
}
// Artists like one you play most, from their YouTube Music page's "Fans also like", as old Mixtape's "Because you listened to".
function Fans({ name, id }: { name: string; id?: string }) {
  const tr = useT();
  const online = useOnline();
  const fans = useAsync(() => (online ? (id?.startsWith("UC") ? Promise.resolve(id) : artistByName(name)).then((x) => (x ? loadArtist(x, name).page.then((a) => a.fans) : [])) : undefined), [name, id, online]).data;
  if (!fans?.length) return null;
  return <Shelf id={`Because You Listened to ${name}`} title={tr("core.becauseYouListened", { name })} count={fans.length} round>{(grid) => <ArtistCards items={fans.slice(0, 16)} className={grid} />}</Shelf>;
}
// Old Mixtape's Recommended Songs: your two top artists' radio, minus what you've played, twelve at a time.
// Refresh rolls the next twelve. Kept for the visit; an offline try is tried again.
const recs = new Map<string, Promise<Track[]>>();
function Recommended({ t }: { t: Taste }) {
  const tr = useT(), lang = useLang();
  const online = useOnline(), by = t.top.slice(0, 2), key = by.map((a) => a.name).join();
  const list = useAsync(() => {
    if (!online || !by.length) return undefined;
    if (!recs.has(key)) recs.set(key, Promise.all(by.flatMap((a) => a.tracks.slice(0, 2)).map((x) => youtubeId(x).then(radio).catch(() => [] as Track[]))).then((ls) => {
      const seen = new Set(t.played), out = ls.flatMap((l) => l.map((x, i) => [i, x] as const)).sort((a, b) => a[0] - b[0]).flatMap(([, x]) => (seen.has(x.id) || skipped(x) || upload(x) ? [] : (seen.add(x.id), [x])));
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
        <div className="grid gap-0.5"><ShelfTitle id="Recommended Songs" title={tr("core.recommendedSongs")} /><span className="text-[13px] text-muted">{tr("core.fromAround", { artists: fmtList(by.map((a) => a.name), lang) })}</span></div>
        {pages > 1 && <button onClick={() => setPage(page + 1)} aria-label={tr("common.refresh")} title={tr("social.showOthers")} className={round2}><RefreshCw size={16} /></button>}
      </div>
      <TrackGrid tracks={shown} wrap={2} />
    </section>
  );
}
// Radios, like old Mixtape's: one from what's trending, your genre's, and each of your top three artists'.
function Radios({ t }: { t: Taste }) {
  const tr = useT(), lang = useLang();
  const trending = useCharts("ZZ")?.[0]?.tracks, g = useAsync(() => (genre ??= genreFor(t)), [t]).data;
  const list: [string, string, Track[], { name: string; id?: string }?][] = [
    ...(trending?.length ? [["Trending", tr("np.radioOf", { name: tr("core.trending") }), trending] as [string, string, Track[]]] : []),
    ...(g ? [[g.name, tr("np.radioOf", { name: genreLabel(g.name, lang) }), g.tracks] as [string, string, Track[]]] : []),
    ...t.top.filter((a) => a.tracks.length).slice(0, 3).map((a): [string, string, Track[], { name: string; id?: string }] => [a.name, tr("np.radioOf", { name: a.name }), a.tracks, a]),
  ];
  const hidden = useSettings((s) => s.homeHidden), shown = list.filter(([key]) => !hidden?.includes(`radio:${key}`));
  if (!useOnline() || list.length < 2 || !shown.length) return null;
  return <Shelf id="Radios" title={tr("core.radios")} count={shown.length} big>{(grid) => <div className={grid}>{shown.map(([key, name, tracks, by], i) => <RadioCard key={key} radioKey={key} no={i} name={name} colour={GENRE_FUN[i + 2]} tracks={tracks} by={by} />)}</div>}</Shelf>;
}
// The radios Home showed, by their queue key, for their pages. ponytail: kept for this run only, like the history that opens them.
type RadioInfo = { key: string; name: string; colour: string; tracks: Track[]; by?: { name: string; id?: string }; ready?: boolean };
const radios: Record<string, RadioInfo> = {};
// Opens a radio's page (Home's own, if it showed one by that name).
function tuneIn(name: string, tracks: Track[], by?: { name: string; id?: string }) {
  const id = `radio:${name}`;
  radios[id] ??= { key: name, name: tx("np.radioOf", { name }), colour: GENRE_FUN[name.length % GENRE_FUN.length], tracks, by };
  open({ name: "radio", id });
  return id;
}
// A radio's cover, as the Design Language's: an artist's is their photo, placed on them, with "<name> Radio" over a dark
// fade at the bottom (on Home its name stops short of the corner Play comes up in); one with no photo (trending, a genre, an artist without one) is a made cover in its colour. Bare (its own page, its name under it): the cover alone.
function RadioCover({ r: { key, name, colour, tracks, by }, bare, no: _no, room }: { r: RadioInfo; bare?: boolean; no?: number; room?: string }) {
  const photo = useAsync(() => (by ? (by.id?.startsWith("UC") ? Promise.resolve(by.id) : artistByName(by.name)).then((id) => (id ? loadArtist(id, by.name).page.then((p) => p.banner) : undefined)) : undefined), [by?.name]).data;
  const x = useAsync(() => (photo ? subjectX(photo) : undefined), [photo]).data;
  const ns = useSettings((s) => s.look) === "nonchalant";
  // On the radio's own page, its cover is the room behind it (App.tsx Room), as a mix's is.
  useEffect(() => void (ns && room && !(photo && x === undefined) && stillOf(photo && art(photo, 600), `radio-${key}`, colour, x).then((u) => useRooms.setState({ [room]: u }))), [ns, room, photo, x, key, colour]);
  if (photo && ns) return <NsCover id={`radio-${key}`} name={bare ? "" : name} colour={colour} src={art(photo, 600)} at={x ?? 0.5} from={`radio:${key}`} />; // Nonchalant: the photo as bars, like the sketch's Daily Mixes
  return photo ? (
    <div className="@container relative size-full bg-disc text-left text-white">
      <img src={art(photo, 600)} alt="" style={{ objectPosition: `${(x ?? 0.5) * 100}% 30%` }} className="absolute inset-0 size-full object-cover" />
      {!bare && <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/20 via-45% to-transparent" />}
      {!bare && <span className="cover-name absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-3 py-[0.15em] font-display text-[13cqw] leading-[0.9] font-extrabold tracking-[-0.02em] text-balance [font-stretch:75%]">{name}</span>}
    </div>
  ) : <MixCover m={{ id: `radio-${key}`, name: bare ? "" : name, colour, about: "", tracks: [] }} tracks={tracks} />;
}
// A radio on Home or Artist/Search: the cover opens its page, the orange button starts it (Pause, once it's playing).
function RadioCard({ no, radioKey, caption, ...rest }: Omit<RadioInfo, "key"> & { radioKey: string; no?: number; caption?: string }) {
  const tr = useT();
  const r: RadioInfo = { key: radioKey, ...rest };
  const from = `radio:${r.key}`; // the queue says "Next from: <name> Radio"
  radios[from] = r;
  const kept = useMade(from), keptFrom = kept ? libraryKey("playlist", kept) : undefined, look = { colour: r.colour, by: r.by };
  const here = useStore((s) => (s.source === from || (!!keptFrom && s.source === keptFrom)) && s.index >= 0), paused = useSyncExternalStore(subscribeAudio, () => audio.paused), ns = useSettings((s) => s.look) === "nonchalant";
  const seeds = async () => {
    if (r.tracks.length) return r.tracks;
    if (!r.by) return [];
    const ytId = r.by.id?.startsWith("UC") ? r.by.id : await artistByName(r.by.name);
    return ytId ? loadArtist(ytId, r.by.name).full.then((p) => p.songs) : [];
  };
  const start = () => (here ? toggle() : void seeds().then((ts) => radioFrom(ts, from)));
  const menu = () => popup([
    { text: tr(here && !paused ? "common.pause" : "common.play"), icon: here && !paused ? Pause : Play, action: start },
    ...(r.by ? [{ text: tr("core.goToArtist"), icon: UserRound, action: () => goToArtist(r.by as Artist) }] : []),
    { text: tr(kept ? "core.openSavedPlaylist" : "core.saveAsPlaylist"), icon: kept ? ListMusic : Plus, action: () => (kept ? keepMade(from, r.name, [], look) : void seeds().then((ts) => radioList(ts)).then((l) => l.length && keepMade(from, r.name, l, look))) },
    ...(!caption ? [{ item: "Separator" as const }, { text: tr("core.removeFromHome"), icon: EyeOff, action: () => hideFromHome(from, r.name) }] : []),
  ]);
  return (
    <div onContextMenu={(e) => (e.preventDefault(), menu())} className={`group relative ${caption ? "grid content-start gap-2.5" : "aspect-square"}`}>
      <button onClick={() => open({ name: "radio", id: from })} aria-label={tr("profile.openName", { name: r.name })} className="hit" />
      <div className={`pointer-events-none relative overflow-hidden rounded-xl [&_.cover-name]:right-[28%] transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)] ${caption ? "aspect-square" : "size-full"}`}>
        <RadioCover r={r} no={no} />
        <button onClick={start} aria-label={tr(here && !paused ? "nonstop.pauseName" : "nonstop.playName", { name: r.name })} style={ns ? { background: `var(--color-${r.colour})` } : undefined} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full ${ns ? "bg-brand text-on-colour" : "bg-accent text-paper"} shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
          {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
      {caption && (
        <div className="pointer-events-none min-w-0">
          <div className="truncate font-semibold">{r.name}</div>
          <div className="line-clamp-2 text-[13px] leading-snug text-muted">{caption}</div>
        </div>
      )}
    </div>
  );
}
// A radio's own page. It never stays the same: while it plays, it's the live queue (what's on and what's next,
// refilled as it goes) with what it already played under Played; otherwise a fresh set each time you open it.
export function RadioPage({ id }: { id: string }) {
  const tr = useT(), lang = useLang();
  const here = useStore((s) => s.source === id && s.index >= 0), queue = useStore((s) => s.queue), index = useStore((s) => s.index);
  // After a relaunch only the queue knows the radio that's playing.
  const base = id.slice(6), displayBase = base === "Trending" ? tr("core.trending") : base in GENRE_KEYS ? genreLabel(base, lang) : base;
  const r = radios[id] ?? (here ? (radios[id] = { key: base, name: tr("np.radioOf", { name: displayBase }), colour: GENRE_FUN[id.length % GENRE_FUN.length], tracks: queue }) : { key: base, name: tr("np.radioOf", { name: displayBase }), colour: GENRE_FUN[id.length % GENRE_FUN.length], tracks: [], by: { name: base } });
  const fresh = useAsync(async () => {
    if (here) return [];
    if (r.ready && r.tracks.length) return r.tracks;
    let seed = r.tracks;
    if (!seed.length && r.by) {
      const fromStation = await loadArtistStations(r.by).catch(() => undefined);
      if (fromStation?.radio.length) return fromStation.radio;
      const ytId = r.by.id?.startsWith("UC") ? r.by.id : await artistByName(r.by.name);
      if (ytId) seed = await loadArtist(ytId, r.by.name).full.then((p) => p.songs).catch(() => []);
    }
    return radioList(seed);
  }, [id, here]).data;
  const [query, setQuery] = useState(""), q = query.trim(), kept = useMade(id), keptFrom = kept ? libraryKey("playlist", kept) : undefined;
  if (!r) return null;
  const displayName = r.key === "Trending" ? tr("np.radioOf", { name: tr("core.trending") }) : r.key in GENRE_KEYS ? tr("np.radioOf", { name: genreLabel(r.key, lang) }) : r.by ? tr("np.radioOf", { name: r.by.name }) : tr("np.radioOf", { name: r.key });
  const info = { ...r, name: displayName };
  const tracks = here ? queue.slice(index) : fresh ?? [], trail = here ? queue.slice(0, index).reverse() : [], all = [...trail.slice().reverse(), ...tracks];
  const find = (list: Track[]) => (q ? list.filter((t) => matches(t, q)) : list), shown = find(tracks), played = find(trail);
  const who = [...new Map((all.length ? all : r.tracks).flatMap((x) => x.artists.slice(0, 1)).filter((a) => !r.by || !sameArtistName(a.name, r.by.name)).map((a) => [a.name, a])).values()].slice(0, 3);
  return (
    <Record
      cover={r.by ? <MixMosaicCover id={id} title={displayName} tracks={all.length ? all : r.tracks} preferOtherThan={r.by.name} bare room={id} /> : <RadioCover r={info} bare room={id} />}
      name={displayName}
      title={<h1 className="rec-title"><Label title={displayName} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">{who.length ? <>{tr("core.radioAboutBefore")}<span className="font-semibold text-ink/90 [&_[role=link]]:underline [&_[role=link]]:decoration-ink/30 [&_[role=link]]:underline-offset-2 [&_[role=link]:hover]:decoration-current"><Artists list={who} /></span>{tr("core.radioAboutAfter")}</> : tr("core.radioAboutGeneric")}</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={all} meta={here ? tr("core.playingNow") : tracks.length ? undefined : tr("nonstop.tuningIn")} />}
      tracks={tracks}
      from={id}
      also={keptFrom}
      actions={
        <>
          <ShuffleButton from={id} icon={24} className={shuffleGhost} />
          <SaveMade from={id} name={displayName} tracks={all} look={{ colour: r.colour, by: r.by }} />
          <DownloadButton id={id} about={() => ({ title: displayName, thumb: all[0]?.thumb, collection: { title: displayName, by: [], meta: [], tracks: all } })} tracks={all} />
          <MoreButton menu={() => popup([{ text: tr("profile.playNext"), icon: ListStart, action: () => enqueue(tracks, true) }, { text: tr("profile.addToQueue"), icon: ListEnd, action: () => enqueue(tracks, false) }, { item: "Separator" }, toPlaylist(all), { text: tr(kept ? "core.openSavedPlaylist" : "core.saveAsPlaylist"), icon: kept ? ListMusic : Plus, action: () => keepMade(id, displayName, all, { colour: r.colour, by: r.by }) }])} />
        </>
      }
      tools={all.length > 5 && <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInRadio")} />}
    >
      {tracks.length ? (shown.length || played.length ? shown.length > 0 && <TrackList tracks={shown} from={id} /> : <Empty className="mx-3" title={tr("core.noMatches")} text={tr("core.noSongsMatch", { query: q })} />) : fresh ? <Empty className="mx-3" title={tr("core.noRadioTitle")} text={tr("core.noRadioText")} /> : <div className="grid place-items-center py-16"><Waiting size={32} say={[tr("core.tuningInTo", { name: displayName }), tr("core.pickingEnergy")]} /></div>}
      {played.length > 0 && <><h3 className="mt-8 mb-2 px-2 text-[20px] font-bold">{tr("core.played")}</h3><TrackList tracks={played} from={id} onPlay={(i) => play(played, i, id)} header={false} /></>}
    </Record>
  );
}
// Old Mixtape's MixCoverStyle palette & MixMosaicCard / MixCoverBand: deterministic 8-colour FNV-1a band + 2x2 cover grid.
const MIX_BAND_COLORS = ["#e84054", "#f27a24", "#339970", "#2970c7", "#8c47bf", "#e35c99", "#1a8c99", "#bf941f"] as const;
export function mixBandColor(id: string): string {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(id)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return MIX_BAND_COLORS[h % MIX_BAND_COLORS.length];
}
const sameArtistName = (a = "", b = "") => fold(a).trim() === fold(b).trim() && !!fold(a).trim();
export function pickFeaturingTracks(artistName: string, candidates: Track[], cap = 60): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of candidates) {
    if (!t.artists.some((a) => sameArtistName(a.name, artistName))) continue;
    if (sameArtistName(t.artists[0]?.name, artistName)) continue;
    const k = songOf(t);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= cap) break;
  }
  return out;
}
export function radioOtherArtists(tracks: Track[], excludeName: string, limit = 2): string[] {
  const counts = new Map<string, { name: string; n: number }>();
  for (const t of tracks) {
    const primary = t.artists[0]?.name;
    if (!primary || sameArtistName(primary, excludeName)) continue;
    const k = fold(primary).trim();
    const prev = counts.get(k);
    counts.set(k, { name: prev?.name ?? primary, n: (prev?.n ?? 0) + 1 });
  }
  return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, limit).map((x) => x.name);
}
export function pickThisIsTracks(artistName: string, primaryPool: Track[], fallbackPool: Track[] = [], cap = 50): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  const add = (t: Track) => {
    if (skipped(t)) return;
    const k = songOf(t);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(t);
  };
  for (const t of primaryPool) {
    if (!sameArtistName(t.artists[0]?.name, artistName)) continue;
    add(t);
    if (out.length >= cap) return out;
  }
  if (out.length < 15) {
    for (const t of fallbackPool) {
      if (!sameArtistName(t.artists[0]?.name, artistName)) continue;
      add(t);
      if (out.length >= cap) return out;
    }
    for (const t of fallbackPool) {
      add(t);
      if (out.length >= cap) return out;
    }
  }
  return out;
}
export function orderRadioCoverTracks(tracks: Track[], artistName?: string): Track[] {
  if (!artistName) return tracks;
  return [
    ...tracks.filter((t) => !sameArtistName(t.artists[0]?.name, artistName)),
    ...tracks.filter((t) => sameArtistName(t.artists[0]?.name, artistName)),
  ];
}
export function filterArtistSeeds(by: { id?: string; name: string }, tracks: Track[]): Track[] {
  const ytId = by.id?.startsWith("UC") ? by.id : undefined;
  return tracks.filter((t) =>
    t.artists.some((a) => (ytId && a.id === ytId) || sameArtistName(a.name, by.name)),
  );
}
function MixMosaicCover({ id, title, tracks, bare, room, preferOtherThan }: { id: string; title: string; tracks: Track[]; bare?: boolean; room?: string; preferOtherThan?: string }) {
  const ns = useSettings((s) => s.look) === "nonchalant";
  const band = mixBandColor(id);
  const thumbs = uniqueCoverThumbs(orderRadioCoverTracks(tracks, preferOtherThan), 4);
  useEffect(() => void (ns && room && thumbs[0] && useRooms.setState({ [room]: art(thumbs[0], 600) })), [ns, room, thumbs[0]]);
  return (
    <div style={{ "--band": band } as CSSProperties} className="@container relative size-full overflow-hidden bg-disc text-left">
      {thumbs.length >= 4 ? (
        <div className="grid size-full grid-cols-2 grid-rows-2 gap-[2px]">
          {thumbs.map((src) => <img key={src} src={art(src, 300)} alt="" className="size-full object-cover" />)}
        </div>
      ) : thumbs[0] ? (
        <img src={art(thumbs[0], 600)} alt="" className="size-full object-cover" />
      ) : (
        <div className="size-full opacity-25" style={{ background: band }} />
      )}
      {!bare && title && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-end px-[6%] pt-[16%] pb-[5.5%]"
          style={{ background: `linear-gradient(to bottom, transparent 0%, color-mix(in srgb, ${band} 92%, transparent) 55%, ${band} 100%)` }}
        >
          <span className="line-clamp-2 font-sans text-[10.5cqw] leading-[1.08] font-extrabold tracking-[-0.02em] text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.25)]">
            {title}
          </span>
        </div>
      )}
    </div>
  );
}
function ThisIsCover({ id, name, banner, by, tracks, bare, room }: { id: string; name: string; banner?: string; by?: { id?: string; name: string }; tracks: Track[]; bare?: boolean; room?: string }) {
  const tr = useT();
  const ns = useSettings((s) => s.look) === "nonchalant";
  const fetched = useAsync(() => (banner || !(by?.id || by?.name || name) ? undefined : (by?.id?.startsWith("UC") ? Promise.resolve(by.id) : artistByName(by?.name ?? name)).then((ytId) => (ytId ? loadArtist(ytId, by?.name ?? name).page.then((p) => p.banner) : undefined))), [banner, by?.id, by?.name, name]).data;
  const photo = banner ?? fetched;
  const x = useAsync(() => (photo ? subjectX(photo) : undefined), [photo]).data;
  const band = mixBandColor(id);
  useEffect(() => void (ns && room && photo && useRooms.setState({ [room]: art(photo, 600) })), [ns, room, photo]);
  if (!photo) return <MixMosaicCover id={id} title={tr("core.thisIsOf", { name })} tracks={tracks} bare={bare} room={room} />;
  return (
    <div className="@container relative size-full overflow-hidden bg-disc text-left text-white">
      <img src={art(photo, 600)} alt="" style={{ objectPosition: `${(x ?? 0.5) * 100}% 30%` }} className="absolute inset-0 size-full object-cover" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[4px]" style={{ background: band }} />
      {!bare && <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/85 via-black/30 via-48% to-transparent" />}
      {!bare && (
        <div className="pointer-events-none absolute inset-x-[8%] bottom-[8%] flex flex-col gap-[2cqw]">
          <span className="font-sans text-[6.5cqw] leading-none font-bold tracking-[0.14em] uppercase text-white/80">{tr("core.thisIsKicker")}</span>
          <span className="line-clamp-2 font-display text-[13.5cqw] leading-[0.92] font-extrabold tracking-[-0.02em] text-balance [font-stretch:75%] text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.35)]">{name}</span>
        </div>
      )}
    </div>
  );
}
type ArtistStations = {
  artist: { id: string; name: string; banner?: string };
  thisIs: Track[];
  radio: Track[];
  others: string[];
  featuring: Track[];
};
const artistStationsCache = new Map<string, Promise<ArtistStations>>();
async function fastRadio(seeds: Track[]): Promise<Track[]> {
  const needsLookup = (t: Track) => foundWhenPlayed(t.id) || !!t.file;
  const picked = [
    ...seeds.filter((t) => !needsLookup(t) && !skipped(t)),
    ...seeds.filter((t) => needsLookup(t) && !skipped(t)),
  ].slice(0, 2);
  if (!picked.length) return [];
  const mixes = await Promise.all(
    picked.map(async (t) => {
      const ytId = needsLookup(t) ? await youtubeId(t).catch(() => undefined) : t.id;
      return ytId ? radio(ytId).catch(() => [] as Track[]) : [];
    }),
  );
  const skip = new Set<string>();
  return mixes
    .flatMap((m) => m.map((t, i) => [i, t] as const))
    .sort((a, b) => a[0] - b[0])
    .flatMap(([, t]) => (skip.has(t.id) || skip.has(songOf(t)) || skipped(t) ? [] : (skip.add(t.id), skip.add(songOf(t)), [t])))
    .slice(0, 50);
}
async function loadArtistStations(by: { id?: string; name: string }, seedTracks: Track[] = []): Promise<ArtistStations> {
  const idKey = by.id?.startsWith("UC") ? by.id : undefined;
  const nameKey = `name:${fold(by.name).trim()}`;
  const hit = (idKey && artistStationsCache.get(idKey)) || artistStationsCache.get(nameKey);
  if (hit) return hit;
  let resolvedIdKey: string | undefined;
  const p = (async () => {
    const ytIdP = idKey ? Promise.resolve(idKey) : artistByName(by.name).catch(() => undefined);
    void ytIdP.then((id) => {
      if (id && id !== idKey) {
        resolvedIdKey = id;
        artistStationsCache.set(id, p);
      }
    });
    const pageP = ytIdP.then((id) => (id ? loadArtist(id, by.name).page.catch(() => undefined) : undefined));
    const dzP = dzTop(by.name).catch(() => ({ songs: [] as Track[], all: [] as Track[], albums: Promise.resolve([] as Track[]) }));
    const featP = Promise.all([
      dzFeaturing(by.name).catch(() => [] as Track[]),
      searchKind(`feat. ${by.name}`, "song").catch(() => [] as Track[]),
    ]);
    const ownSeeds = filterArtistSeeds(by, seedTracks);
    const immediateYtSeeds = ownSeeds.filter((t) => !(foundWhenPlayed(t.id) || t.file) && !skipped(t));
    const radioP = immediateYtSeeds.length >= 2
      ? fastRadio(immediateYtSeeds)
      : pageP.then((page) => fastRadio(page?.songs.length ? page.songs : ownSeeds));
    const [ytId, page, dz, [dzFeat, ytFeat], radioTracks] = await Promise.all([ytIdP, pageP, dzP, featP, radioP]);
    const artistName = page?.name || by.name;
    let thisIs = pickThisIsTracks(artistName, dz.all, page?.songs ?? [], 50);
    if (thisIs.length < 15 && page?.more) {
      const moreTop = await topSongs(page.more, 50).catch(() => [] as Track[]);
      thisIs = pickThisIsTracks(artistName, dz.all, [...moreTop, ...(page.songs ?? [])], 50);
    }
    const featuring = pickFeaturingTracks(
      artistName,
      [...dz.all, ...dzFeat, ...ytFeat, ...(page?.songs ?? []), ...seedTracks],
      60,
    ).filter((x) => !skipped(x));
    const othersRaw = radioOtherArtists(radioTracks, artistName, 2);
    const others = othersRaw.length ? othersRaw : (page?.fans ?? []).slice(0, 2).map((f) => f.name);
    return { artist: { id: ytId ?? by.id ?? "", name: artistName, banner: page?.banner }, thisIs, radio: radioTracks, others, featuring };
  })();
  artistStationsCache.set(nameKey, p);
  if (idKey) artistStationsCache.set(idKey, p);
  p.catch(() => {
    artistStationsCache.delete(nameKey);
    if (idKey) artistStationsCache.delete(idKey);
    if (resolvedIdKey) artistStationsCache.delete(resolvedIdKey);
  });
  return p;
}
function MosaicStationCard({ id, title, subtitle, view, artist: by, tracks, colour, preferOtherThan, cover }: { id: string; title: string; subtitle: string; view: View; artist: { id?: string; name: string }; tracks: Track[]; colour: string; preferOtherThan?: string; cover?: ReactNode }) {
  const tr = useT();
  const kept = useMade(id), keptFrom = kept ? libraryKey("playlist", kept) : undefined, look = { colour, by };
  const here = useStore((s) => (s.source === id || (!!keptFrom && s.source === keptFrom)) && s.index >= 0), paused = useSyncExternalStore(subscribeAudio, () => audio.paused), ns = useSettings((s) => s.look) === "nonchalant";
  const start = () => (here ? toggle() : void (tracks.length ? playList(tracks, id) : notify({ warn: true, text: tr("core.goOnlineMix") })));
  const menu = () => popup([
    { text: tr(here && !paused ? "common.pause" : "common.play"), icon: here && !paused ? Pause : Play, action: start },
    { text: tr("core.goToArtist"), icon: UserRound, action: () => goToArtist(by as Artist) },
    { text: tr(kept ? "core.openSavedPlaylist" : "core.saveAsPlaylist"), icon: kept ? ListMusic : Plus, action: () => keepMade(id, title, tracks, look) },
  ]);
  return (
    <div onContextMenu={(e) => (e.preventDefault(), menu())} className="group relative grid content-start gap-2.5">
      <button onClick={() => open(view)} aria-label={tr("profile.openName", { name: title })} className="hit" />
      <div className="pointer-events-none relative aspect-square overflow-hidden rounded-xl transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
        {cover ?? <MixMosaicCover id={id} title={title} tracks={tracks} preferOtherThan={preferOtherThan} />}
        <button onClick={start} aria-label={tr(here && !paused ? "nonstop.pauseName" : "nonstop.playName", { name: title })} style={ns ? { background: mixBandColor(id) } : undefined} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full bg-brand ${ns ? "text-white" : "text-white"} shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
          {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
      <div className="pointer-events-none min-w-0">
        <div className="truncate font-semibold">{title}</div>
        <div className="line-clamp-2 text-[13px] leading-snug text-muted">{subtitle}</div>
      </div>
    </div>
  );
}
function ArtistStationsRow({ artist: by, seedTracks = [], title }: { artist: { id?: string; name: string }; seedTracks?: Track[]; title: string }) {
  const tr = useT();
  const reqKey = by.id?.startsWith("UC") ? by.id : fold(by.name).trim();
  const hit = useAsync(() => loadArtistStations(by, seedTracks).then((d) => ({ key: reqKey, d })), [reqKey]).data;
  const data = hit?.key === reqKey ? hit.d : undefined;
  if (!data) {
    return (
      <Section title={title} big>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {[0, 1, 2].map((i) => <div key={i} className="grid gap-2.5"><Skeleton className="aspect-square w-full rounded-xl" /><Skeleton className="h-4 w-3/4 rounded" /><Skeleton className="h-3 w-full rounded" /></div>)}
        </div>
      </Section>
    );
  }
  const ref = { id: data.artist.id || by.id, name: data.artist.name || by.name };
  const colour = GENRE_FUN[ref.name.length % GENRE_FUN.length];
  const thisIsId = thisIsKey(ref.id, ref.name);
  const thisIsTitle = tr("core.thisIsOf", { name: ref.name });
  thisIsNames[thisIsId] = ref.name;
  thisIsInfo[thisIsId] = { id: ref.id, name: ref.name, colour, banner: data.artist.banner };

  const radioId = `radio:${ref.name}`;
  const radioTitle = tr("np.radioOf", { name: ref.name });
  const radioColour = GENRE_FUN[(ref.name.length + 2) % GENRE_FUN.length];
  radios[radioId] = { key: ref.name, name: radioTitle, colour: radioColour, tracks: data.radio.length ? data.radio : seedTracks, by: ref, ready: data.radio.length > 0 };

  const featId = featuringKey(ref.id, ref.name);
  const featTitle = tr("core.featuringArtist", { name: ref.name });
  const featColour = GENRE_FUN[(ref.name.length + 4) % GENRE_FUN.length];
  featuringNames[featId] = ref.name;
  featuringInfo[featId] = { id: ref.id, name: ref.name, colour: featColour, banner: data.artist.banner };

  if (data.thisIs.length < 4 && data.radio.length < 3 && data.featuring.length < 3) return null;
  return (
    <Section title={title} big>
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {data.thisIs.length >= 4 && (
          <MosaicStationCard
            id={thisIsId}
            title={thisIsTitle}
            subtitle={tr("core.thisIsAbout", { name: ref.name })}
            view={{ name: "thisis", id: thisIsId, by: ref.name }}
            artist={ref}
            tracks={data.thisIs}
            colour={colour}
            cover={<ThisIsCover id={thisIsId} name={ref.name} banner={data.artist.banner} by={ref} tracks={data.thisIs} />}
          />
        )}
        {data.radio.length >= 3 && (
          <MosaicStationCard
            id={radioId}
            title={radioTitle}
            subtitle={data.others.length ? tr("core.radioOfAround", { name: ref.name, others: data.others.join(", ") }) : tr("core.radioOfSub", { name: ref.name })}
            view={{ name: "radio", id: radioId }}
            artist={ref}
            tracks={data.radio}
            colour={radioColour}
            preferOtherThan={ref.name}
          />
        )}
        {data.featuring.length >= 3 && (
          <MosaicStationCard
            id={featId}
            title={featTitle}
            subtitle={tr("core.appearsOnAbout", { name: ref.name })}
            view={{ name: "featuring", id: featId, by: ref.name }}
            artist={ref}
            tracks={data.featuring}
            colour={featColour}
          />
        )}
      </div>
    </Section>
  );
}
// "This Is <Artist>": essentials playlist built from the artist's top songs, shown on Artist pages and Search.
const thisIsNames: Record<string, string> = {};
const thisIsInfo: Record<string, { id?: string; name: string; colour: string; banner?: string }> = {};
const thisIsKey = (artistId: string | undefined, name: string) => `thisis:${artistId || name}`;
const featuringNames: Record<string, string> = {};
const featuringInfo: Record<string, { id?: string; name: string; colour: string; banner?: string }> = {};
const featuringKey = (artistId: string | undefined, name: string) => `featuring:${artistId || name}`;
export function ThisIsPage({ id, by }: { id: string; by?: string }) {
  const tr = useT();
  const base = id.slice(7), info = thisIsInfo[id];
  const [query, setQuery] = useState(""), q = query.trim();
  const res = useAsync(async () => {
    const artistName = by ?? info?.name ?? (base.startsWith("UC") ? (await artist(base)).name : base);
    return loadArtistStations({ id: base.startsWith("UC") ? base : info?.id, name: artistName });
  }, [id, by]).data;
  const artistName = res?.artist.name || by || info?.name || (base.startsWith("UC") ? "" : base);
  if (artistName) thisIsNames[id] = artistName;
  const colour = info?.colour ?? GENRE_FUN[(artistName || base).length % GENRE_FUN.length];
  const artistRef = { id: res?.artist.id || (base.startsWith("UC") ? base : info?.id), name: artistName || base };
  const displayName = tr("core.thisIsOf", { name: artistName || base });
  const kept = useMade(id), keptFrom = kept ? libraryKey("playlist", kept) : undefined;
  const tracks = res?.thisIs ?? [];
  const shown = q ? tracks.filter((t) => matches(t, q)) : tracks;
  return (
    <Record
      cover={<ThisIsCover id={id} name={artistName || base} banner={res?.artist.banner ?? info?.banner} by={artistRef} tracks={tracks} bare room={id} />}
      hue={mixBandColor(id)}
      name={displayName}
      title={<h1 className="rec-title"><Label title={displayName} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">{tr("core.thisIsAbout", { name: artistName || base })}</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={tracks} />}
      tracks={tracks}
      from={id}
      also={keptFrom}
      actions={
        <>
          <ShuffleButton from={id} icon={24} className={shuffleGhost} />
          <SaveMade from={id} name={displayName} tracks={tracks} look={{ colour, by: artistRef }} />
          <DownloadButton id={id} about={() => ({ title: displayName, thumb: tracks[0]?.thumb, collection: { title: displayName, by: [], meta: [], tracks } })} tracks={tracks} />
          <MoreButton menu={() => popup([{ text: tr("profile.playNext"), icon: ListStart, action: () => enqueue(tracks, true) }, { text: tr("profile.addToQueue"), icon: ListEnd, action: () => enqueue(tracks, false) }, { item: "Separator" }, toPlaylist(tracks), { text: tr(kept ? "core.openSavedPlaylist" : "core.saveAsPlaylist"), icon: kept ? ListMusic : Plus, action: () => keepMade(id, displayName, tracks, { colour, by: artistRef }) }])} />
        </>
      }
      tools={tracks.length > 5 && <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInPlaylist")} />}
    >
      {tracks.length ? (shown.length > 0 ? <TrackList tracks={shown} from={id} /> : <Empty className="mx-3" title={tr("core.noMatches")} text={tr("core.noSongsMatch", { query: q })} />) : <div className="grid place-items-center py-16"><Waiting size={32} say={[displayName, tr("core.pickingEnergy")]} /></div>}
    </Record>
  );
}
export function FeaturingPage({ id, by }: { id: string; by?: string }) {
  const tr = useT();
  const base = id.slice(10), info = featuringInfo[id];
  const [query, setQuery] = useState(""), q = query.trim();
  const res = useAsync(async () => {
    const artistName = by ?? info?.name ?? (base.startsWith("UC") ? (await artist(base)).name : base);
    return loadArtistStations({ id: base.startsWith("UC") ? base : info?.id, name: artistName });
  }, [id, by]).data;
  const artistName = res?.artist.name || by || info?.name || (base.startsWith("UC") ? "" : base);
  if (artistName) featuringNames[id] = artistName;
  const colour = info?.colour ?? GENRE_FUN[(artistName || base).length % GENRE_FUN.length];
  const artistRef = { id: res?.artist.id || (base.startsWith("UC") ? base : info?.id), name: artistName || base };
  const displayName = tr("core.featuringArtist", { name: artistName || base });
  const kept = useMade(id), keptFrom = kept ? libraryKey("playlist", kept) : undefined;
  const tracks = res?.featuring ?? [];
  const shown = q ? tracks.filter((t) => matches(t, q)) : tracks;
  return (
    <Record
      cover={<MixMosaicCover id={id} title={displayName} tracks={tracks} bare room={id} />}
      hue={mixBandColor(id)}
      name={displayName}
      title={<h1 className="rec-title"><Label title={displayName} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">{tr("core.appearsOnAbout", { name: artistName || base })}</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={tracks} />}
      tracks={tracks}
      from={id}
      also={keptFrom}
      actions={
        <>
          <ShuffleButton from={id} icon={24} className={shuffleGhost} />
          <SaveMade from={id} name={displayName} tracks={tracks} look={{ colour, by: artistRef }} />
          <DownloadButton id={id} about={() => ({ title: displayName, thumb: tracks[0]?.thumb, collection: { title: displayName, by: [], meta: [], tracks } })} tracks={tracks} />
          <MoreButton menu={() => popup([{ text: tr("profile.playNext"), icon: ListStart, action: () => enqueue(tracks, true) }, { text: tr("profile.addToQueue"), icon: ListEnd, action: () => enqueue(tracks, false) }, { item: "Separator" }, toPlaylist(tracks), { text: tr(kept ? "core.openSavedPlaylist" : "core.saveAsPlaylist"), icon: kept ? ListMusic : Plus, action: () => keepMade(id, displayName, tracks, { colour, by: artistRef }) }])} />
        </>
      }
      tools={tracks.length > 5 && <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInPlaylist")} />}
    >
      {tracks.length ? (shown.length > 0 ? <TrackList tracks={shown} from={id} /> : <Empty className="mx-3" title={tr("core.noMatches")} text={tr("core.noSongsMatch", { query: q })} />) : <div className="grid place-items-center py-16"><Waiting size={32} say={[displayName, tr("core.pickingEnergy")]} /></div>}
    </Record>
  );
}
// A station row's cover. Not lazy: WebKit sometimes never loads lazy covers in these rows. No cover, or one that won't load: the full-size original, then YouTube's own frame for the video.
const ytFrame = (t: Track) => (t.file || t.id.length !== 11 ? undefined : `https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`);
export const Thumb = ({ t }: { t: Track }) => <img src={art(t.thumb, 96) ?? ytFrame(t)} alt="" draggable={false} onError={(e) => { const i = e.currentTarget, next = [t.thumb, ytFrame(t)].filter((u): u is string => !!u); const at = next.indexOf(i.src); if (next[at + 1]) i.src = next[at + 1]; else if (at < 0 && next[0]) i.src = next[0]; }} className="size-10 rounded bg-disc object-cover" />;
export const dropZone = (on: boolean, ns: boolean) => (ns ? `bg-(--ns-raise) ${on ? "shadow-[inset_0_0_0_1px_var(--ns-a)]" : "shadow-[inset_0_0_0_1px_var(--ns-ring)]"}` : on ? "bg-accent/15 shadow-[inset_0_0_0_2px_var(--color-accent)]" : "bg-ink/[0.04]");
// Mixtape's own page, as old Mixtape's: everything it made for you, the mixes, its own playlists and the radios.
export function MixtapePage() {
  const tr = useT();
  const made = useMixes(), t = made?.taste, l = useLibrary(), recents = useRecents();
  const ns = useSettings((s) => s.look) === "nonchalant", ids = new Set(l.playlists.filter((p) => p.made).map((p) => p.id)), kept = libraryItems(l, recents, "recents", undefined, "").filter((i) => i.kind === "playlist" && ids.has(i.id));
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">{tr("core.yourMixesBefore")}<em>{tr("core.yourMixesEm")}</em></h1></div> : <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-[23%] bg-brand"><Mark size={44} className="fill-on-colour" /></span>
        <div><span className="text-[13px] font-semibold text-muted">{tr("core.profile")}</span><h1 className="text-display">Mixtape</h1></div>
      </div>}
      {!made ? <Skeleton className="h-64 rounded-2xl" /> : !made.mixes.length && !made.smart.length ? <Empty title={tr("core.madeForYou")} text={tr("core.mixtapeEmptyText")} /> : null}
      {made && made.mixes.length > 0 && <Shelf id="Made for you" title={tr("core.madeForYou")} count={made.mixes.length} big={ns}>{(grid) => <div className={grid}>{made.mixes.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
      {made && made.smart.length > 0 && <Shelf id="Made by Mixtape" title={tr("core.madeByMixtape")} count={made.smart.length} big={ns}>{(grid) => <div className={grid}>{made.smart.map((m, i) => <MixCard key={m.id} m={m} t={made.taste} no={i} />)}</div>}</Shelf>}
      {t && <Radios t={t} />}
      {kept.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">{tr("core.inYourLibrary")}</h2><p className="text-[13px] text-muted">{tr("core.inYourLibrarySub")}</p></div>
          <LibraryItems items={kept} view="grid" grid={SIX} />
        </section>
      )}
    </div>
  );
}
// The charts' top artists, as old Mixtape's Popular Artists.
function PopularArtists() {
  const tr = useT();
  const online = useOnline(), country = useSettings((s) => s.country);
  const list = useAsync(() => (online ? topArtists(country) : undefined), [country, online]).data ?? lastTopArtists;
  if (!list?.length) {
    if (!online) return null;
    return (
      <section className="grid gap-4">
        <ShelfTitle id="Popular Artists" title={tr("core.popularArtists")} />
        <div className={SIX}>{Array.from({ length: 12 }, (_, i) => <div key={i} className="grid gap-2"><Skeleton className="aspect-square w-full rounded-full" /><Skeleton className="mx-auto h-3.5 w-2/3 rounded" /></div>)}</div>
      </section>
    );
  }
  return <Shelf id="Popular Artists" title={tr("core.popularArtists")} count={list.length} round>{(grid) => <ArtistCards items={list.slice(0, 16)} className={grid} />}</Shelf>;
}
// YouTube Music's own playlist shelves (Today's biggest hits, Throwback, the season's), up to three, from its start page.
function Playlists() {
  const online = useOnline();
  const shelves = useAsync(home, [online]).data ?? lastHome;
  if (!shelves && online) {
    return (
      <section className="grid gap-4">
        <Skeleton className="h-7 w-44 rounded-lg" />
        <div className={SIX}>{Array.from({ length: 12 }, (_, i) => <div key={i} className="grid gap-2"><Skeleton className="aspect-square w-full rounded-xl" /><Skeleton className="h-3.5 w-3/4 rounded" /></div>)}</div>
      </section>
    );
  }
  const lists = shelves?.map((s) => ({ title: s.title, items: s.albums.filter((a) => !a.id.startsWith("MPRE")) })).filter((s) => s.items.length >= 4).slice(0, 3);
  return lists?.map((s) => <Shelf key={s.title} title={s.title} count={s.items.length}>{(grid) => <Albums items={s.items} className={grid} />}</Shelf>);
}
// Your month so far, as a card on your top artist's photo (the top song's cover, blurred, until it comes or when
// there's none): minutes in big type, plays, the artist, and the top song beside them. Opens Wrapped.
function Stats() {
  const tr = useT(), lang = useLang();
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
      <ShelfTitle id="Your Month in Music" title={tr("core.yourMonthInMusic")} run={() => open({ name: "wrapped" })} />
      <div className="press group relative isolate grid min-h-60 grid-cols-[1fr_auto] items-end gap-6 overflow-hidden rounded-2xl bg-disc p-7 text-left text-white">
        <button onClick={() => open({ name: "wrapped" })} aria-label={tr("core.openYourMonth")} className="hit" />
        {photo ? <img src={art(photo, 1200)} alt="" style={{ objectPosition: `${(x ?? 0.5) * 100}% 30%` }} className="pointer-events-none animate-enter absolute inset-0 -z-10 size-full object-cover transition-transform duration-500 ease-(--ease-out) group-hover:scale-[1.02]" />
          : <img src={art(song.thumb, 120)} alt="" className="pointer-events-none absolute inset-0 -z-10 size-full scale-125 object-cover blur-3xl brightness-50 saturate-150" />}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-black/75 via-black/35 to-transparent" />
        <div className="grid min-w-0 gap-5">
          <span className="pointer-events-none text-[13px] font-semibold text-white/70">{tr("core.monthSoFar", { month: fmtDate(new Date(), { month: "long" }, lang) })}</span>
          <span className="pointer-events-none grid gap-2">
            <b className="text-[clamp(64px,8cqw,96px)] leading-[0.8] font-extrabold tracking-[-0.04em] tabular-nums [font-stretch:87.5%]">{fmtNumber(r.minutes, undefined, lang)}</b>
            <span className="text-[15px] font-semibold text-white/80">{tcWord("minute", r.minutes, lang)} · {tc("play", r.plays, lang)}</span>
          </span>
          {who && <span className="grid gap-0.5"><span className="pointer-events-none text-[13px] font-semibold text-white/70">{tr("core.mostPlayed")}</span><button onClick={(e) => (e.stopPropagation(), goToArtist(who))} className="relative w-fit max-w-full truncate text-left text-[28px] leading-tight font-extrabold tracking-[-0.02em] hover:underline">{who.name}</button></span>}
        </div>
        <span className="flex max-w-72 items-center gap-3 rounded-xl bg-black/35 p-2 pr-4 backdrop-blur-xl @max-3xl:hidden">
          <img src={art(song.thumb, 120)} alt="" className="pointer-events-none size-14 shrink-0 rounded-lg object-cover" />
          <span className="grid min-w-0 gap-0.5"><span className="pointer-events-none text-[12px] font-semibold text-white/70">{tr("core.topSong")}</span><b className="relative truncate text-[15px] leading-tight"><SongName t={song} /></b><span className="truncate text-[13px] text-white/70"><Artists list={song.artists} /></span></span>
        </span>
      </div>
    </section>
  );
}
// What the queue was started from, named as in Spotify's "Next from": a list in your library by its name, an album or artist that isn't by its songs'.
export const sourceName = (from: string | undefined, queue: Track[], l: LibraryData, lang: Lang = getLang()) => {
  const id = from?.slice(from.indexOf(":") + 1);
  if (!from) return undefined;
  if (from.startsWith("nonstop:")) return tLang(lang, "core.nonstopWithName", { name: stationDisplayName(stationOf(from)?.name ?? tLang(lang, "core.station"), lang) });
  if (from === "liked") return tLang(lang, "welcome.likedSongs");
  if (from === "recent") return tLang(lang, "core.recentlyPlayed");
  if (from === "history") return tLang(lang, "core.yourHistory");
  if (from === "added") return tLang(lang, "app.recentlyAdded");
  if (from === "local") return tLang(lang, "welcome.localFiles");
  if (from.startsWith("radio:")) return id === "Trending" ? tLang(lang, "core.trending") : id && id in GENRE_KEYS ? genreLabel(id, lang) : id;
  if (from.startsWith("thisis:")) return tLang(lang, "core.thisIsOf", { name: thisIsNames[from] ?? (id?.startsWith("UC") ? mostCredited(queue) ?? id : id) ?? "" });
  if (from.startsWith("featuring:")) return tLang(lang, "core.featuringArtist", { name: featuringNames[from] ?? (id?.startsWith("UC") ? id : id) ?? "" });
  if (from.startsWith("genre:")) return id ? genreLabel(id.split(":")[0], lang) : undefined; // genre:house:uk-garage:scene is House
  if (from.startsWith("mix:")) return (id && mixNameById(id, lang)) ?? mixNames[from] ?? id;
  if (from.startsWith("playlist:")) return l.playlists.find((p) => p.id === id)?.name;
  if (from.startsWith("folder:")) return l.folders.find((f) => f.id === id)?.name;
  if (from.startsWith("album:")) return l.saved.find((a) => a.id === id)?.title ?? queue[0]?.album;
  if (from.startsWith("artist:")) return l.followed.find((a) => a.id === id)?.name ?? mostCredited(queue);
  return undefined;
};
export const sourceView = (from: string | undefined): View | undefined => {
  if (!from) return undefined;
  const i = from.indexOf(":");
  const kind = i < 0 ? from : from.slice(0, i);
  const id = i < 0 ? "" : from.slice(i + 1);
  if (from === "liked") return { name: "playlist", id: "liked" };
  if (from === "recent" || from === "history" || from === "added" || from === "local") return { name: from };
  if (!id) return undefined;
  if (kind === "nonstop") return { name: "station", id };
  if (kind === "radio") return { name: "radio", id: from };
  if (kind === "thisis") return { name: "thisis", id: from, by: thisIsNames[from] };
  if (kind === "featuring") return { name: "featuring", id: from, by: featuringNames[from] };
  if (kind === "genre") return { name: kind, id: id.split(":")[0] }; // the style and tab after it are the page's own state
  if (kind === "mix" || kind === "playlist" || kind === "folder" || kind === "artist" || kind === "shared") return { name: kind, id };
  if (kind === "album") return { name: "collection", id };
  return undefined;
};
// An artist page's songs all credit that artist, but not always first (BLACK is Bantu Nation's, with Jazeek): the name on the most of them.
const mostCredited = (queue: Track[]) => {
  const n = new Map<string, number>();
  for (const t of queue) for (const a of t.artists) n.set(a.name, (n.get(a.name) ?? 0) + 1);
  return [...n].reduce<[string, number] | undefined>((best, x) => (!best || x[1] > best[1] ? x : best), undefined)?.[0];
};
// Each genre tile's colour, and its picture's backing three along.
export const GENRE_FUN = ["bubblegum", "tomato", "lilac", "sky", "cobalt", "lime", "butter", "lime", "tomato", "bubblegum", "sky", "lilac", "butter"];
// A big coloured tile with its picture tipped into the corner: Charts, New Releases and each genre (its made cover,
// whose bars kick while hovered).
function Tile({ id, name, colour, under, thumb, genre, run, className = "aspect-[16/10]" }: { id?: string; name: string; colour: string; under: string; thumb?: string; genre?: string; run: () => void; className?: string }) {
  const ns = useSettings((s) => s.look) === "nonchalant";
  // Nonchalant: a genre wears its genre mix's cover (the cloud of bars in its colour, its name in wide type), as in the sketch's Browse All;
  // Charts and New Releases are made covers too, their picture as bars.
  if (ns) return <button onClick={run} aria-label={name} className={`group press relative overflow-hidden ${genre ? "rounded-2xl" : "rounded-xl"} ${className}`}><NsCover id={genre ? `genre-${genre}` : (id ?? name)} name={name} colour={colour} src={!genre && thumb ? art(thumb, 600) : undefined} from={genre && `genre:${genre}`} /></button>;
  return (
    <button onClick={run} style={{ background: `var(--color-${colour})` }} className={`group press relative flex items-start overflow-hidden rounded-2xl p-3 text-left text-[17px] leading-tight font-extrabold tracking-[-0.01em] text-on-colour hover:brightness-[1.03] sm:p-4 sm:text-xl ${className}`}>
      <span className="relative z-10 max-w-[66%] sm:max-w-[70%]">{name}</span>
      {genre ? <span className="absolute inset-0"><GenreCover id={genre} colour={colour} wide /></span> : (
        <span style={{ background: `var(--color-${under})` }} className="absolute -right-[6%] -bottom-[8%] aspect-square w-[38%] rotate-[25deg] overflow-hidden rounded-lg shadow-[0_8px_20px_-6px_rgb(0_0_0/0.4)] sm:-bottom-[6%] sm:w-[44%]">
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
// On a phone it's Spotify's swipeable pages of four, each most of the screen wide, so the next one peeks in and no title is cut to a word.
const CHART = "grid auto-cols-[minmax(0,1fr)] grid-flow-col grid-rows-6 gap-x-4 @3xl:grid-rows-4 max-md:-mx-4 max-md:auto-cols-[84%] max-md:grid-rows-4! max-md:gap-x-2 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:scroll-px-4 max-md:px-4 max-md:snap-x max-md:snap-mandatory max-md:[scrollbar-width:none] max-md:[&>li]:snap-start";
function Trending({ id, title }: { id?: string; title: string }) {
  const tr = useT();
  const online = useOnline(), current = useStore((s) => s.queue[s.index]);
  const trending = (useAsync(() => (online ? trendingQuick() : undefined), [online]).data ?? lastTrending)?.slice(0, 12);
  if (!trending?.length) {
    if (!online) return null;
    return (
      <section className="grid gap-4">
        <ShelfTitle id={id} title={title} run={() => open({ name: "charts" })} />
        <ol className={CHART}>
          {Array.from({ length: 12 }, (_, i) => (
            <li key={i} className="flex h-[68px] min-w-0 items-center gap-3 px-2">
              <span className="w-6 shrink-0 text-center text-xl font-extrabold text-muted/40 tabular-nums">{i + 1}</span>
              <Skeleton className="size-13 shrink-0 rounded-lg" />
              <div className="grid min-w-0 flex-1 gap-1.5">
                <Skeleton className="h-3.5 w-3/4 rounded" />
                <Skeleton className="h-3 w-1/2 rounded" />
              </div>
            </li>
          ))}
        </ol>
      </section>
    );
  }
  return (
    <section className="grid gap-4">
      <ShelfTitle id={id} title={title} run={() => open({ name: "charts" })} />
      {/* Three columns of four, or two of six when the page is narrow (a small window, the queue open), so titles aren't cut to a word. */}
      <ol className={CHART}>
        {trending.map((t, i) => (
          <li key={t.id + i} {...warmSong(t)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))} className="group relative flex h-[68px] min-w-0 items-center gap-3 rounded-lg px-2 transition-colors hover:bg-ink/[0.04]">
            <button onClick={() => play(trending, i)} aria-label={tr("np.playSong", { title: t.title })} className="hit" />
            <span className="pointer-events-none w-6 shrink-0 text-center text-xl font-extrabold text-muted tabular-nums">{i + 1}</span>
            <span className="pointer-events-none relative shrink-0 rounded-lg"><img src={art(t.thumb, 120)} alt="" loading="lazy" className="size-13 rounded-lg bg-disc object-cover" /><CoverPlay /></span>
            <div className="min-w-0 flex-1">
              <div className={`flex items-center gap-1.5 text-[15px] font-semibold ${current && sameSong(current, t) ? "text-accent" : ""}`}>
                <span className="min-w-0 truncate"><SongName t={t} /></span>
                {t.mixtape && (
                  <span title={tr("core.trendingOnMixtape")} aria-label={tr("core.trendingOnMixtape")} className="inline-flex shrink-0 items-center text-brand">
                    <Mark size={13} className="fill-current" />
                  </span>
                )}
              </div>
              <div className="truncate text-[13px] text-muted"><Badges t={t} /><Artists list={t.artists} /></div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
// The genres as tiles, each searching for its hits: Browse's Genres, Home's Browse All.
function Genres({ id, title }: { id?: string; title: string }) {
  const lang = useLang();
  return (
    <section className="grid gap-3">
      <ShelfTitle id={id} title={title} />
      <div className="grid covers c4 gap-4">
        {genres.map(([g], i) => (
          <Tile key={g} name={genreLabel(g, lang)} colour={GENRE_FUN[i]} under="" genre={g} run={() => open({ name: "genre", id: g })} />
        ))}
      </div>
    </section>
  );
}
// What's out there: a new release (from an artist you follow, when there is one), the charts, what's trending,
// albums YouTube Music picks for you, and the genres.
export function Browse() {
  const tr = useT();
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
    <div className={`animate-enter grid gap-8 px-8 pt-14 pb-8 max-md:px-4 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">{tr("core.browseAllBefore")}<em>{tr("core.browseAllEm")}</em></h1></div> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">{tr("app.browse")}</h1>}
      {/* Nonchalant: the new release is a banner on its own cover's blur, with the cover a mix's size in its first column, and Charts and New Releases are made covers beside it. */}
      {ns ? (
        <div className={FOUR_ALL}>
          {hero ? (
            <div onContextMenu={(e) => (e.preventDefault(), albumMenu(hero))} className="lead group relative isolate grid grid-cols-subgrid overflow-hidden rounded-xl bg-disc text-white">
              <button onClick={() => open({ name: "collection", id: hero.id })} aria-label={tr("alert.openTitle", { title: hero.title })} className="hit" />
              <img src={art(hero.thumb, 200)} alt="" className="pointer-events-none absolute inset-0 -z-10 size-full scale-150 object-cover blur-2xl brightness-[.45] saturate-150" />
              <img src={art(hero.thumb, 600)} alt="" className="pointer-events-none aspect-square w-full object-cover" />
              <div className="pointer-events-none col-[2/-1] flex min-w-0 flex-col py-6 pr-6 @max-[760px]:hidden">
                <span className="font-mono text-[12px] tracking-[0.06em] text-white/70 uppercase">{tr(mine ? "core.newFromFollowed" : "alert.newRelease")}</span>
                <b className="mt-auto line-clamp-2 max-w-[18ch] text-[clamp(22px,3cqw,44px)] leading-[0.95] font-extrabold tracking-[-0.03em] break-words [font-stretch:87.5%]">{hero.title}</b>
                <div className="mt-4 flex items-center gap-4">
                  <button onClick={() => open({ name: "artist", id: "", by: hero.by })} className="press pointer-events-auto relative min-w-0 truncate text-[16px] font-semibold text-white/85 hover:text-white hover:underline">{hero.by}</button>
                  <button onClick={() => void playCollection(hero.id)} aria-label={tr("alert.playTitle", { title: hero.title })} className="press pointer-events-auto relative ml-auto grid size-12 shrink-0 place-items-center rounded-full bg-brand text-white shadow-lg shadow-black/30"><Play size={19} className="ml-0.5 fill-current" /></button>
                </div>
              </div>
            </div>
          ) : (
            <Skeleton className="lead rounded-xl" />
          )}
          <Tile id="Charts" name={tr("core.charts")} colour="cobalt" under="" thumb={thumbs.Charts} run={() => open({ name: "charts" })} className="aspect-square" />
          <Tile id="New Releases" name={tr("core.newReleases")} colour="bubblegum" under="" thumb={thumbs["New Releases"]} run={() => open({ name: "releases" })} className="aspect-square" />
        </div>
      ) : (
      <div className="grid grid-cols-2 gap-3 md:h-48 md:grid-cols-[2fr_1fr_1fr] md:gap-4">
        {hero ? (
          <div className="relative flex items-center gap-6 overflow-hidden rounded-2xl bg-butter p-6 text-on-colour max-md:col-span-2 max-md:gap-4 max-md:p-4">
            <button onClick={() => open({ name: "collection", id: hero.id })} aria-label={tr("alert.openTitle", { title: hero.title })} className="hit" />
            <div className="pointer-events-none grid min-w-0 flex-1 justify-items-start gap-1.5">
              <span className="text-[13px] leading-tight font-semibold opacity-70">{tr(mine ? "core.newFromFollowed" : "alert.newRelease")}</span>
              <h2 className={`${TITLE} line-clamp-1 text-[clamp(26px,4.5cqw,56px)]`}>{hero.title}</h2>
              <span className="max-w-full truncate text-[13px] leading-tight font-semibold">{hero.by}</span>
              <button onClick={() => void playCollection(hero.id)} aria-label={tr("alert.playTitle", { title: hero.title })} className="press pointer-events-auto relative mt-1 grid size-11 place-items-center rounded-full bg-on-colour text-white">
                <Play size={18} className="ml-0.5 fill-current" />
              </button>
            </div>
            <img src={art(hero.thumb, 400)} alt="" className="pointer-events-none size-24 shrink-0 rounded-lg object-cover shadow-[0_16px_32px_-12px_rgb(0_0_0/0.45)] md:size-36" />
          </div>
        ) : (
          <Skeleton className="rounded-2xl max-md:col-span-2 max-md:h-36" />
        )}
        <Tile id="Charts" name={tr("core.charts")} colour="cobalt" under="lime" thumb={thumbs.Charts} run={() => open({ name: "charts" })} className="md:aspect-auto" />
        <Tile id="New Releases" name={tr("core.newReleases")} colour="bubblegum" under="butter" thumb={thumbs["New Releases"]} run={() => open({ name: "releases" })} className="md:aspect-auto" />
      </div>
      )}
      <Trending id="Trending" title={tr("core.trending")} />
      {albums && (
        <section className="grid gap-3">
          <ShelfTitle id="Albums for You" title={tr("core.albumsForYou")} />
          <Albums items={albums} grid className={ns ? FOUR : SIX} />
        </section>
      )}
      <Genres id="Genres" title={tr("welcome.genresAria")} />
    </div>
  );
}
// Your account brings the library to a new computer, but not the songs saved on it: the welcome's done, so this
// asks once for the folder instead. Gone for good on this computer once a folder's added or it's closed.
function NewComputer() {
  const tr = useT();
  const show = useAccount((s) => !!s.user && !!s.profile?.welcomed), folders = useLocal((s) => s.folders.length);
  const [closed, setClosed] = useState(() => !!localStorage.onboarded);
  if (!canHaveFiles || !show || folders || closed) return null;
  const done = () => ((localStorage.onboarded = 1), setClosed(true));
  return (
    <div className="mt-6 flex items-center gap-4 rounded-2xl bg-ink/[0.05] py-3 pr-3 pl-4">
      <FolderPlus size={22} className="shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{tr("core.newComputerTitle")}</p>
        <p className="text-sm text-muted">{tr("core.newComputerBody")}</p>
      </div>
      <button onClick={() => void addFolder().then((ok) => ok && done())} className={solid}>{tr("settings.addFolderEllipsis")}</button>
      <button onClick={done} aria-label={tr("common.close")} className={round2}><X size={16} /></button>
    </div>
  );
}
// What you played on this day a year ago, or that week if the day itself was quiet; five songs or more.
function OnThisDay() {
  const tr = useT();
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
      <ShelfTitle id={day ? "On This Day, One Year Ago" : "This Week, One Year Ago"} title={tr(day ? "core.onThisDay" : "core.thisWeekYearAgo")} />
      <TrackGrid tracks={tracks.slice(0, 12)} wrap />
    </section>
  );
}
// An album or playlist on YouTube Music.
// A downloaded one opens from what was kept with it while offline, or if YouTube Music doesn't answer.
// A playlist's description: three lines, then More to read the rest in place, as Apple Music has it.
function Blurb({ text }: { text: string }) {
  const tr = useT();
  const ref = useRef<HTMLParagraphElement>(null), [long, setLong] = useState(false), [all, setAll] = useState(false);
  useLayoutEffect(() => setLong(!!ref.current && ref.current.scrollHeight > ref.current.clientHeight + 1), [text]);
  return (
    <div className="text-[13px] leading-[1.45] text-muted">
      <p ref={ref} className={`text-pretty ${all ? "" : "line-clamp-3"}`}>{text}</p>
      {(long || all) && <button onClick={() => setAll(!all)} className="press font-semibold text-ink hover:underline">{tr(all ? "core.less" : "core.more")}</button>}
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
const dates = new Map<string, Promise<{ title: string; date: string }[]>>();
 // each artist's, once a launch
function ReleaseDay({ year, title, by }: { year: string; title: string; by: string }) {
  const tr = useT(), lang = useLang();
  const { data: day } = useAsync(() => { if (!dates.has(by)) dates.set(by, releaseDates(by).catch(() => (dates.delete(by), []))); return dates.get(by)!.then((d) => d.find((x) => bare(x.title) === bare(title) && x.date.startsWith(year))?.date); }, [by, title, year]);
  return (
    <div className="px-3 pt-2 pb-2.5">
      <div className="text-[12px] font-semibold text-muted">{tr("core.released")}</div>
      <div className="text-[17px] font-bold tracking-tight tabular-nums">{day ? fmtDate(new Date(`${day}T12:00`), { day: "numeric", month: "long", year: "numeric" }, lang) : year}</div>
    </div>
  );
}
function ArtistRow({ a, onOpen }: { a: Track["artists"][number]; onOpen: () => void }) {
  const tr = useT();
  const { data: page } = useAsync(() => loadArtist(a.id!, a.name).page, [a.id]);
  const { data: full } = useAsync(() => loadArtist(a.id!, a.name).full, [a.id]);
  const p = full ?? page;
  return (
    <button onClick={() => (onOpen(), goToArtist(a))} className="flex w-full items-center gap-3 rounded-xl px-1.5 py-1.5 text-left hover:bg-ink/[0.06]">
      {p?.banner ? <img src={art(p.banner, 96)} alt="" className="size-10 shrink-0 rounded-full object-cover" /> : <span className="size-10 shrink-0 rounded-full ring-1 ring-ink/15 ring-inset" />}
      <span className="min-w-0">
        <span className="block truncate font-semibold">{a.name}</span>
        <span className="block truncate text-[12px] text-muted">{p?.listeners ? tr("core.monthlyListeners", { count: p.listeners }) : tr("core.kind.Artist")}</span>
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
  const tr = useT(), lang = useLang();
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
  if (!data && error) return <Lost why={String(error)} title={tr("core.couldntOpenThis")} text={tr("profile.loadErrText")} />;
  if (!data) return <PageLoader say={tr("core.loadingRecord")} />;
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
      who={data.by.length > 0 ? <span className="flex min-w-0 items-center gap-2">{data.by[0].id?.startsWith("UC") && <ArtistFace a={data.by[0]} />}<span className="min-w-0 truncate"><Artists list={data.by} /></span></span> : yours ? <Owner profile={me ?? { name: tr("social.you") }} id={meId} /> : /^(VL)?RDCLAK/.test(id) && <button onClick={() => open({ name: "ytmusic" })} className="flex min-w-0 items-center gap-2 hover:underline"><YTMusicLogo className="size-6" /> <span className="truncate">{tr("core.youtubeMusic")}</span></button>}
      about={!album && data.about && <Blurb text={data.about} />}
      meta={([kindLabel(data.kind, lang), yours && tr("core.youtubeMusic"), ...data.meta.flatMap((m) => m.split(" • "))].filter(Boolean) as string[]).map((m, i) => <Fragment key={i}>{i > 0 && " · "}{album && /^\d{4}$/.test(m) && data.by.length ? <ReleaseYear year={m} title={data.title} by={data.by} /> : m}</Fragment>)}
      tracks={shown}
      from={from}
      actions={
        <>
          <ShuffleButton from={from} icon={24} className={shuffleGhost} />
          <button onClick={save} aria-pressed={saved} aria-label={tr(saved ? "core.removeFromLibrary" : "core.saveToLibrary")} title={tr(saved ? "core.removeFromLibrary" : "core.saveToLibrary")} className={ghost}>
            <Ring on={saved}>{saved ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.6} />}</Ring>
          </button>
          <DownloadButton id={from} about={() => (!saved && save(), { title: data.title, thumb: data.thumb, collection: data })} tracks={data.tracks} />
          <MoreButton menu={() => popup([...listItems(shown, from), saved ? { text: tr("core.removeFromLibrary"), icon: CircleMinus, action: () => warn(tr("core.removeFromLibraryAsk", { title: data.title }), tr("profile.remove"), save, tr("core.removeFromLibraryDetail")) } : { text: tr("core.addToLibrary"), icon: CirclePlus, action: save }, { item: "Separator" }, ...(data.by.length === 1 ? [{ text: tr("core.goToName", { name: data.by[0].name }), icon: UserRound, action: () => goToArtist(data.by[0]) }] : data.by.length ? [{ text: tr("core.goToArtist"), icon: UserRound, items: data.by.map((a) => ({ text: a.name, icon: UserRound, action: () => goToArtist(a) })) }] : []), ...linkItem(viewLink({ name: "collection", id }))])} />
        </>
      }
      tools={data.tracks.length > 5 && <PlaylistSearch value={query} onChange={setQuery} label={tr(album ? "core.searchInAlbum" : "core.searchInPlaylist")} />}
    >
      {shown.length ? <TrackList tracks={shown} numbered plain={album} from={from} order={order} onOrder={setOrder} /> : <Empty className="mx-3" title={tr("core.noMatches")} text={tr("core.noSongsMatch", { query: q })} />}
    </Record>
  );
}
// Your library: Liked Songs, your playlists and folders, the albums and playlists you saved, the artists
// you follow. Filter it by kind, search it, order it, see it as a grid or a list; pinned things stay on
// top, and Liked Songs is always first. Songs lists Liked Songs. Once you've played 10 songs, Recently
// Played sits on top as a banner; close it and it's the first tile instead.
export function Library() {
  const tr = useT(), lang = useLang();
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
    return libraryItems(library, recents, sort, filter, q, local, lists, undefined, made && !hero ? played.length : 0, lang);
  }, [library, recents, sort, filter, q, hero, made, played.length, local, lists, lang]);
  // Kept separate: the YouTube Music chip is your YouTube library itself, read live, nothing copied in.
  const live = useYtLists(apart && filter === "youtube", q);
  const songs = useMemo(() => (filter === "songs" ? sorted(library.liked, SONG_ORDER[sort]).filter((r) => !q || matches(r.t, q)) : []), [library.liked, filter, sort, q]);
  useEffect(() => void (filter === "songs" && fillIn(library.liked)), [filter, library.liked]);
  const set = useSettings.setState;
  const seg = (on: boolean) => `press grid h-[30px] w-9 place-items-center rounded-full transition-colors ${on ? "bg-ink text-paper" : "text-muted hover:text-ink"}`;
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: "Your Library" big, the kinds as words with their counts (index.css .ns-lib)
  const tabs = useTabLine();
  const tally = (f?: LibraryFilter) => String(f === "songs" ? library.liked.length : libraryItems(library, {}, "added", f, "", local, lists, undefined, 0, lang).length);
  const orderLabel = tr(filter === "songs" ? SONG_SORT_LABEL[sort] : LIBRARY_SORTS.find(([s]) => s === sort)?.[1] ?? "core.sortRecents");

  return (
    <div className={`animate-enter grid gap-6 px-8 pt-14 pb-8 ${ns ? "ns-libpage" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">{tr("core.yourLibraryBefore")}<em>{tr("core.yourLibraryEm")}</em></h1></div> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">{tr("app.library")}</h1>}
      {hero && <RecentHero tracks={played} />}
      <div className="flex flex-wrap items-center gap-3">
        <div ref={tabs} role="radiogroup" aria-label={tr("app.showFilterAria")} className={ns ? "ns-tabs" : TABS_TRACK}>
          {ns && <button role="radio" aria-checked={!filter} onClick={() => set({ libraryFilter: undefined })}>{tr("core.all")}<span>{tally()}</span></button>}
          {/* Only kinds you have, as Spotify's: Playlists and Songs always, since Liked Songs is always there. */}
          {FILTERS.filter(([f]) => f === "playlists" || f === "songs" || (filter === f && f !== "youtube") || (f === "youtube" && apart) || libraryItems(library, {}, "added", f, "", local, lists, undefined, 0, lang).length).map(([f, key]) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => set({ libraryFilter: filter === f && !ns ? undefined : f })} className={ns ? "" : tabButton(filter === f)}>
              {tr(key)}{ns && !(f === "youtube" && apart) && <span>{tally(f)}</span>}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInLibrary")} />
          <button onClick={(e) => pick(LIBRARY_SORTS.map(([s, key]) => ({ text: tr(filter === "songs" ? SONG_SORT_LABEL[s] : key), checked: sort === s, action: () => set({ librarySort: s }) })), e.currentTarget)} aria-label={tr("app.orderBy", { sort: orderLabel })} title={tr("app.orderBy", { sort: orderLabel })} className={round2}>
            <ArrowUpDown size={18} />
          </button>
          <div role="radiogroup" data-view-toggle aria-label={tr("nonstop.view")} className="flex gap-0.5 rounded-full bg-ink/[0.09] p-[3px]">
            <button role="radio" aria-checked={view === "grid"} onClick={() => set({ libraryView: "grid" })} aria-label={tr("core.grid")} title={tr("core.grid")} className={seg(view === "grid")}><LayoutGrid size={16} /></button>
            <button role="radio" aria-checked={view === "list"} onClick={() => set({ libraryView: "list" })} aria-label={tr("nonstop.list")} title={tr("nonstop.list")} className={seg(view === "list")}><List size={17} /></button>
          </div>
          <button onClick={() => open({ name: "wrapped" })} aria-label={tr("wrapped.title")} title={tr("wrapped.title")} className={round2}>
            <BarChart3 size={18} />
          </button>
          <button onClick={() => open({ name: "history" })} aria-label={tr("app.history")} title={tr("app.history")} className={round2}>
            <HistoryIcon size={18} />
          </button>
          <button data-new-lib onClick={(e) => pick([{ text: tr("app.newPlaylistEllipsis"), icon: Plus, action: newSheet }, { text: tr("app.newFolder"), icon: FolderPlus, action: () => { const id = newFolder(); if (id) open({ name: "folder", id }); } }, { text: tr("settings.importLinkEllipsis"), icon: Link, action: () => newSheet("") }, ...(canHaveFiles ? [{ text: tr("settings.importSpotifyEllipsis"), icon: Import, action: () => useStore.setState({ dialog: { kind: "spotify" } }) }] : [])], e.currentTarget)} title={tr("core.newPlaylistOrFolder")} className="press flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-paper hover:opacity-85">
            <Plus size={16} strokeWidth={2.4} /> {tr("core.new")}
          </button>
        </div>
      </div>
      {filter === "songs" ? (
        songs.length ? <TrackList tracks={songs.map((r) => r.t)} from="liked" added numbered /> : <Empty title={tr(q ? "core.noMatches" : "core.noLikedSongsYet")} text={tr(q ? "core.noLikedMatch" : "core.likedEmptyHint")} action={!q && findSongs} />
      ) : filter === "youtube" && apart ? (
        <LibraryItems items={live} view={view} />
      ) : items.length ? (
        <LibraryItems items={items} view={view} />
      ) : (
        <Empty title={tr(q ? "core.noMatches" : filter === "artists" ? "core.noArtistsYet" : filter === "albums" ? "core.noAlbumsYet" : filter === "downloaded" ? "settings.nothingDownloaded" : "core.nothingHereYet")} text={tr(q ? "core.noLibraryMatch" : filter === "artists" ? "core.artistsEmptyHint" : filter === "albums" ? "core.albumsEmptyHint" : filter === "downloaded" ? "core.downloadedEmptyHint" : "core.libraryEmptyHint")} action={q || filter === "downloaded" ? undefined : filter === "artists" || filter === "albums" ? findSongs : { label: tr("app.newPlaylist"), icon: Plus, run: () => open({ name: "playlist", id: newPlaylist() }) }} />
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
type Do = { label?: string; labelKey?: PlainKey; icon?: LucideIcon; run: () => void };
export const findSongs: Do = { labelKey: "app.search", icon: SearchIcon, run: () => go("search") }, goBack: Do = { labelKey: "core.goBack", run: back };
export const Empty = ({ title, text, action, className = "" }: { title: string; text?: ReactNode; action?: Do | false; className?: string }) => {
  const tr = useT();
  const actLabel = action ? (action.labelKey ? tr(action.labelKey) : action.label) : "";
  return useSettings((s) => s.look) === "nonchalant" ? (
    // Nonchalant: no colour card, just the title in the display face, a dim line under it and the way out in the accent.
    <div className={`grid justify-items-start gap-2 py-6 ${className}`}>
      <b className="text-[clamp(28px,4cqw,40px)] leading-[0.95] font-extrabold tracking-[-0.035em] text-balance">{title}</b>
      {text && <p className="max-w-[44ch] text-[15px] font-medium text-pretty text-(--ns-dim)">{text}</p>}
      {action && <button onClick={action.run} className="ns-ghost mt-2 text-(--ns-a)! hover:opacity-80">{action.icon && <action.icon size={17} />}{actLabel}</button>}
    </div>
  ) : (
    <Band colour={FUN[funAt(title)]} className={`min-h-[180px] rounded-2xl p-[22px] ${className}`}>
      <b className="block max-w-[min(14ch,60cqw)] text-[clamp(28px,7cqw,44px)] leading-[0.95] font-extrabold tracking-[-0.03em] text-balance [font-stretch:87.5%]">{title}</b>
      {text && <p className="mt-2 max-w-[min(40ch,60cqw)] text-[14px] font-semibold text-pretty">{text}</p>}
      {action && <button onClick={action.run} className="press mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#111] px-4 text-[13px] font-semibold text-white hover:bg-[#111]/85">{action.icon && <action.icon size={15} />}{actLabel}</button>}
    </Band>
  );
};
// A page that couldn't open: the card where its header would be. why: the error, on hover.
export const Lost = ({ why, ...e }: Parameters<typeof Empty>[0] & { why?: string }) => <div title={why} className="animate-enter px-8 pt-14"><Empty action={goBack} {...e} /></div>;
export const soft = "press flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.09] px-3.5 text-[13px] font-semibold hover:bg-ink/[0.14]";
const round2 = "press flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-ink/[0.07] hover:text-ink";
const FILTERS: readonly (readonly [LibraryFilter, PlainKey])[] = [["playlists", "app.playlists"], ["albums", "app.albums"], ["artists", "app.artists"], ["genres", "welcome.genresAria"], ["songs", "common.songs"], ["youtube", "core.youtubeMusic"], ...(canDownload ? ([["downloaded", "settings.downloaded"]] as const) : [])];
export const LIBRARY_SORTS: readonly (readonly [LibrarySort, PlainKey])[] = [["recents", "core.sortRecents"], ["added", "core.sortRecentlyAdded"], ["name", "core.sortAlphabetical"], ["creator", "core.sortCreator"]];
// Songs order by the same setting, read for songs.
const SONG_ORDER: Record<LibrarySort, TrackSort> = { recents: "custom", added: "custom", name: "title", creator: "artist" };
const SONG_SORT_LABEL: Record<LibrarySort, PlainKey> = { recents: "app.recentlyAdded", added: "app.recentlyAdded", name: "dialogs.fieldTitle", creator: "dialogs.fieldArtist" };
export const recentItem = (n: number, lang: Lang = getLang()): Item => ({ key: "recent", kind: "recent", id: "recent", title: tLang(lang, "core.recentlyPlayed"), sub: tLang(lang, "core.recentSub", { songs: count(n, lang) }), at: Date.now(), creator: "Mixtape" });
const showRecent = (hideRecent: boolean) => useSettings.setState({ hideRecent });
// Recently Played: the songs you played last, made for you. It opens History; close it and it's a tile.
function RecentHero({ tracks }: { tracks: Track[] }) {
  const tr = useT(), lang = useLang();
  const name = useAccount((s) => s.profile?.name?.trim().split(/\s+/)[0]);
  const close = () => (showRecent(true), notify({ text: tr("core.recentTileToast"), undo: () => showRecent(false) }));
  return (
    <div onContextMenu={(e) => (e.preventDefault(), itemMenu(recentItem(tracks.length, lang)))} className="relative flex items-center gap-6 rounded-2xl bg-butter p-6 text-on-colour">
      <button onClick={() => open({ name: "recent" })} aria-label={tr("core.openRecentlyPlayed")} className="hit" />
      <div className="pointer-events-none size-36 shrink-0 overflow-hidden rounded-lg bg-disc shadow-[0_16px_32px_-12px_rgb(0_0_0/0.45)]"><RecentCover /></div>
      <div className="pointer-events-none grid min-w-0 flex-1 justify-items-start gap-2">
        <span className="flex items-center gap-2 text-[13px] font-semibold">
          <MarkTile />
          Mixtape · {tr("core.madeForPrefix")}{name || tr("core.madeForYouPronoun")}
        </span>
        <h2 className="text-display text-[56px]!">{tr("core.recentlyPlayed")}</h2>
        <span className="text-[13px] font-semibold opacity-70">{tr("core.recentHeroSub", { songs: count(tracks.length, lang) })}</span>
        <button onClick={() => playList(tracks, "recent")} aria-label={tr("core.playRecentlyPlayed")} className="press pointer-events-auto relative grid size-11 place-items-center rounded-full bg-on-colour text-white">
          <Play size={18} className="ml-0.5 fill-current" />
        </button>
      </div>
      <button onClick={close} aria-label={tr("core.closeBanner")} title={tr("common.close")} className="press absolute top-3 right-3 grid size-7 place-items-center rounded-full hover:bg-black/10">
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
  const tr = useT();
  const recent = useHistory((s) => s.recent), taken = useLibrary((l) => l.playlists.map((p) => p.made && madeLook(p).colour).join());
  return <MixCover m={{ id: "recent", name: tr("core.recentlyPlayed"), colour: RECENT_COLOURS.find((c) => !taken.split(",").includes(c)) ?? "lime", about: "", tracks: [] }} tracks={recent} />;
}
// Mixtape's mark, by what it made for you: the logo's bars on an orange tile.
// Who made a page, as old Mixtape's byline: Mixtape, which opens its page, and under it "Made for <you> · 3 songs,
// 12 min", where only your name opens your profile (when you're signed in).
const ByMixtape = () => <><MarkTile /><button onClick={() => open({ name: "mixtape" })} className="truncate hover:underline">Mixtape</button></>;
function MadeFor({ tracks, meta }: { tracks: Track[]; meta?: string }) {
  const tr = useT(), lang = useLang();
  const name = useAccount((s) => s.profile?.name?.trim() || s.profile?.handle), me = useAccount((s) => s.user?.id);
  const size = meta ?? (tracks.length ? `${count(tracks.length, lang)}, ${hm(tracks.reduce((n, x) => n + secs(x.duration), 0), lang)}` : count(0, lang));
  return <>{tr("core.madeForPrefix")}{me && name ? <button onClick={() => open({ name: "profile", id: me })} className="font-semibold hover:underline">{name}</button> : name || tr("core.madeForYouPronoun")} · {size}</>;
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
const AddedCover = ({ tracks }: { tracks: Track[] }) => {
  const tr = useT();
  return <MixCover m={{ id: "added", name: tr("app.recentlyAdded"), colour: "cobalt", about: "", tracks: [] }} tracks={tracks} />;
};
export function AddedPage() {
  const tr = useT();
  const tracks = useAddedTracks();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => (query.trim() ? tracks.filter((t) => matches(t, query.trim())) : tracks), [tracks, query]);
  return (
    <Record
      cover={<AddedCover tracks={tracks} />}
      name={tr("app.recentlyAdded")}
      title={<h1 className="rec-title"><Label title={tr("app.recentlyAdded")} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">{tr("core.addedAbout")}</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={tracks} />}
      tracks={shown}
      from="added"
      actions={<><ShuffleButton from="added" icon={24} className={shuffleGhost} /><MoreButton menu={() => popup(listItems(shown, "added"))} /></>}
      tools={tracks.length > 0 && <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInAdded")} />}
    >
      {shown.length ? <TrackList tracks={shown} from="added" numbered /> : <Empty className="mx-3" title={tr(query.trim() ? "core.noMatches" : "core.nothingAddedYet")} text={tr(query.trim() ? "core.noSongsMatchSimple" : "core.addedEmptyHint")} />}
    </Record>
  );
}
// Recently Played: the songs you played last, newest first, on the same page as a playlist.
export function RecentPage() {
  const tr = useT();
  const tracks = useHistory((s) => s.recent);
  const [query, setQuery] = useState("");
  const shown = useMemo(() => (query.trim() ? tracks.filter((t) => matches(t, query.trim())) : tracks), [tracks, query]);
  return (
    <Record
      cover={<RecentCover />}
      name={tr("core.recentlyPlayed")}
      title={<h1 className="rec-title"><Label title={tr("core.recentlyPlayed")} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">{tr("core.recentAbout")}</p>}
      who={<ByMixtape />}
      meta={<MadeFor tracks={tracks} />}
      tracks={shown}
      from="recent"
      actions={
        <>
          <ShuffleButton from="recent" icon={24} className={shuffleGhost} />
          <DownloadButton id="recent" about={() => ({ title: tr("core.recentlyPlayed"), thumb: tracks[0]?.thumb })} tracks={tracks} />
          <MoreButton menu={() => popup(listItems(shown, "recent"))} />
        </>
      }
      tools={tracks.length > 0 && <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInRecent")} />}
    >
      {shown.length ? <TrackList tracks={shown} from="recent" numbered /> : <Empty className="mx-3" title={tr(query.trim() ? "core.noMatches" : "history.emptyTitle")} text={tr(query.trim() ? "core.noSongsMatchSimple" : "history.emptyText")} />}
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
export const playlistItem = (p: LibraryData["playlists"][number], i: number, lang: Lang = getLang()): Item => ({ key: libraryKey("playlist", p.id), kind: "playlist", id: p.id, title: p.name, sub: tLang(lang, "core.playlistSub", { detail: p.made ? "Mixtape" : `${p.from ? `${p.from} · ` : ""}${count(p.tracks.length, lang)}` }), at: p.at ?? i, creator: p.made ? "Mixtape" : "" });
export function libraryItems(l: LibraryData, recents: Record<string, number>, sort: LibrarySort, filter: LibraryFilter | undefined, q: string, local = -1, downloaded: Record<string, unknown> = {}, folder?: string, played = 0, lang: Lang = getLang()): Item[] {
  const folders = new Set(l.folders.map((f) => f.id));
  const all: Item[] = [
    { key: "liked", kind: "liked", id: "liked", title: tLang(lang, "welcome.likedSongs"), sub: tLang(lang, "core.playlistSub", { detail: count(l.liked.length, lang) }), at: Infinity, creator: "" },
    ...(played ? [recentItem(played, lang)] : []), // sorted like the rest, as just played
    ...(local >= 0 ? [{ key: "local", kind: "local" as const, id: "local", title: tLang(lang, "welcome.localFiles"), sub: `${tLang(lang, isMac ? "app.onThisMac" : "app.onThisPc")} · ${count(local, lang)}`, at: 0, creator: "" }] : []),
    ...l.folders.map((f, i) => ({ key: libraryKey("folder", f.id), kind: "folder" as const, id: f.id, title: f.name, sub: tLang(lang, "core.folderSub", { count: tc("playlist", l.playlists.filter((p) => p.folder === f.id).length, lang) }), at: f.at ?? i, creator: "" })),
    ...l.playlists.map((p, i) => ({ ...playlistItem(p, i, lang), folder: p.folder && folders.has(p.folder) ? p.folder : undefined })),
    ...l.saved.map((a, i) => ({ key: libraryKey("album", a.id), kind: "album" as const, id: a.id, title: a.title, sub: `${tLang(lang, isAlbum(a.id) ? "core.kind.Album" : "core.kind.Playlist")}${a.by ? ` · ${a.by}` : ""}`, at: a.at ?? -i, creator: a.by ?? "" })),
    ...l.followed.map((a, i) => ({ key: libraryKey("artist", a.id), kind: "artist" as const, id: a.id, title: a.name, sub: tLang(lang, "core.kind.Artist"), at: a.at ?? -i, creator: a.name })),
    ...l.genres.map((g, i) => ({ key: libraryKey("genre", g.id), kind: "genre" as const, id: g.id, title: genreLabel(g.id, lang), sub: tLang(lang, "core.genre"), at: g.at ?? -i, creator: "" })),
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
    name: (a, b) => a.title.localeCompare(b.title, lang, { sensitivity: "base" }),
    creator: (a, b) => a.creator.localeCompare(b.creator, lang, { sensitivity: "base" }) || a.title.localeCompare(b.title, lang),
  };
  const pin = (i: Item) => l.pinned.indexOf(i.key) + 1 || Infinity;
  return all
    .filter((i) => (q ? fold(`${i.title} ${i.sub}`).includes(fold(q)) // a folder passed lists the playlists inside it
      : i.folder === folder) && (!filter || kinds[filter](i)))
    .sort((a, b) => pin(a) - pin(b) || order[sort](a, b));
}
// The pinned mark: a filled pin in the brand colour, as Spotify marks pins in its green.
export const PinMark = () => {
  const tr = useT();
  return <Pin size={12} aria-label={tr("core.pinned")} className="pointer-events-none shrink-0 fill-current text-brand-ink" />;
};
// Downloaded, as Spotify marks it: a filled disc with an arrow, the download button's done look made small.
export const SavedMark = () => {
  const tr = useT();
  return <svg viewBox="0 0 12 12" role="img" aria-label={tr("settings.downloaded")} className="pointer-events-none size-3 shrink-0 text-brand-ink"><circle cx="6" cy="6" r="6" fill="currentColor" /><path d="M6 2.9v5.4M3.9 6.3 6 8.3l2.1-2" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
};
 // drawn at its size, so the arrow sits crisp in the middle

// Each lookup service in a colour of its own, near its brand's; the badge's words say how sure it is.
export const SOURCE_COLOUR = { "Apple Music": "bg-bubblegum", "YouTube Music": "bg-tomato", Shazam: "bg-cobalt" } as const;
// Items as a grid of covers or a list of rows. Playlists drag onto folders.
function LibraryItems({ items, view, grid = ALL }: { items: Item[]; view: "grid" | "list"; grid?: string }) {
  const tr = useT();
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
            <button onClick={() => open(itemView(item))} aria-label={tr("profile.openName", { name: item.title })} className="hit" />
            {view === "grid" ? (
              <div className="pointer-events-none relative">
                {cover}
                {item.kind !== "folder" && (
                  <button
                    onClick={() => void itemTracks(item).then((t) => (t.length ? playList(t, item.key) : notify({ text: tr("core.nothingToPlay"), detail: item.title })), report)}
                    aria-label={tr("np.playSong", { title: item.title })}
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
  House: { h: [10, 4, 7, 4, 10, 4, 7, 4], w: 0.68, move: "pulse" }, // kick-hat groove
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
export function GenreCover({ id, small, bare, wide, colour }: { id: string; small?: boolean; bare?: boolean; wide?: boolean; colour?: string }) {
  const lang = useLang();
  const i = Math.max(0, genres.findIndex(([g]) => g === id)), { h, w, move } = GENRE_WAVES[id] ?? GENRE_WAVES.Indie;
  const ns = useSettings((s) => s.look) === "nonchalant";
  const label = genreLabel(id, lang);
  if (ns && !wide && !bare) return <NsCover id={`genre-${id}`} name={small ? "" : label} colour={colour ?? GENRE_FUN[i]} from={`genre:${id}`} />; // Nonchalant: the sketch's genre mixes
  const W = wide || bare ? 160 : 100, pad = bare ? 0 : wide ? 9 : 14, slot = (W - 2 * pad) / h.length, mid = wide ? 74 : 36, tall = bare ? 9 : wide ? 3.2 : 3;
  return (
    <div style={{ background: bare ? undefined : `var(--color-${colour ?? GENRE_FUN[i]})` }} className="@container relative size-full text-on-colour">
      <svg viewBox={`0 0 ${W} 100`} preserveAspectRatio={bare ? "xMaxYMax meet" : "xMidYMid slice"} className="absolute inset-0 size-full" aria-hidden>
        <Wave from={`genre:${id}`} move={move || undefined}>{h.map((v, j) => { const y = 6 + v * tall; return <rect key={j} style={{ "--i": j, "--d": Math.abs(j - (h.length - 1) / 2), "--r": (j * 5 % 9) / 9, "--o": j % 2, transformOrigin: bare ? "bottom" : undefined } as CSSProperties} x={pad + j * slot + slot * (1 - w) / 2} y={bare ? 100 - y : mid - y / 2} width={slot * w} height={bare ? y + slot : y} rx={slot * w / 2} fill="currentColor" />; })}</Wave>
      </svg>
      {!small && !bare && !wide && <span className="absolute inset-x-[9%] bottom-[calc(8%_-_0.15em)] line-clamp-3 py-[0.15em] font-display text-[13cqw] leading-[0.9] font-extrabold tracking-[-0.02em] text-balance [font-stretch:75%]">{label}</span>}
    </div>
  );
}
// An artist's picture is their page's banner: asked for wide, so a circle cut from it stays sharp.
export const artistArt = (u: string) => art(u, 640, 267);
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
    ...(i.kind !== "folder" ? [{ text: tx("common.play"), icon: Play, action: () => void itemTracks(i).then((t) => playList(t, i.key), report) }] : []),
    ...(i.kind === "recent" && !side ? [{ text: tx(useSettings.getState().hideRecent ? "core.showAsBanner" : "core.showAsTile"), icon: useSettings.getState().hideRecent ? Maximize2 : LayoutGrid, action: () => showRecent(!useSettings.getState().hideRecent) }] : []),
    ...(i.kind !== "recent" || side ? [{ text: tx(pinned ? "core.unpin" : "core.pinToTop"), icon: pinned ? PinOff : Pin, action: () => togglePin(i.key) }] : []),
    { item: "Separator" as const },
    ...(i.kind === "playlist"
      ? [
          {
            text: tx("core.moveToFolder"),
            icon: FolderInput,
            items: [
              { text: tx("app.newFolder"), action: () => void newFolder([i.id]) },
              ...(l.folders.length ? [{ item: "Separator" as const }] : []),
              ...l.folders.map((f) => ({ text: f.name, checked: folder === f.id, action: () => moveToFolder(i.id, f.id) })),
              ...(folder ? [{ item: "Separator" as const }, { text: tx("core.removeFromFolder"), action: () => moveToFolder(i.id) }] : []),
            ],
          },
          { text: tx("profile.duplicate"), icon: Copy, action: () => void duplicatePlaylist(i.id) },
          i.creator === "Mixtape" ? { text: tx("core.removeFromLibrary"), icon: Trash2, action: () => warn(tx("core.removeFromLibraryAsk", { title: i.title }), tx("profile.remove"), () => deletePlaylist(i.id), tx("core.removeFromLibraryDetail"), [<ItemCover key="c" item={i} small />]) } : { text: tx("profile.deletePlaylist"), icon: Trash2, action: () => warn(tx("profile.deleteAsk", { name: i.title }), tx("profile.delete"), () => deletePlaylist(i.id), tx("profile.deleteDetail"), [<ItemCover key="c" item={i} small />]) },
        ]
      : []),
    ...(i.kind === "folder" ? [{ text: tx("core.deleteFolder"), icon: Trash2, action: () => warn(tx("core.deleteFolderAsk", { name: i.title }), tx("profile.delete"), () => deleteFolder(i.id), tx("core.deleteFolderDetail"), [<ItemCover key="c" item={i} small />]) }] : []),
    ...linkItem(i.kind === "artist" ? viewLink({ name: "artist", id: i.id }) : i.kind === "album" ? viewLink({ name: "collection", id: i.id }) : undefined),
    ...(i.kind === "album" && !i.key.startsWith("yt:") ? [{ text: tx("core.removeFromLibrary"), icon: CircleMinus, action: () => warn(tx("core.removeFromLibraryAsk", { title: i.title }), tx("profile.remove"), () => toggleSave({ id: i.id, title: i.title }), tx("core.removeFromLibraryDetail"), [<ItemCover key="c" item={i} small />]) }] : []),
    ...(i.kind === "genre" ? [{ text: tx("core.removeFromLibrary"), icon: CircleMinus, action: () => toggleGenre(i.id) }] : []),
    ...(i.kind === "artist" ? [{ text: tx("core.unfollow"), icon: UserMinus, action: () => toggleFollow({ id: i.id, name: i.title }) }] : []),
    ...(extra.length ? [{ item: "Separator" as const }, ...extra] : []),
  ]);
}
// Ones saved before the look was kept get a colour from their name.
const madeLook = (p: Playlist) => p.look ?? { colour: GENRE_FUN[p.name.length % GENRE_FUN.length] };
// Default playlist artwork in Mixtape's palette: glowing waveform over dark graphite, with smart
// non-redundant typography ("Playlist" kicker only when the title doesn't already say Playlist).
export function WaveformCover({ id, colour, name, small, bare }: { id?: string; colour?: string; name?: string; small?: boolean; bare?: boolean }) {
  const tr = useT();
  const c = colour ?? FUN[funAt(id ?? name ?? "mixtape")];
  const title = name?.trim();
  const showLabel = !small && !bare && !!title;
  const showKicker = showLabel && !/^(playlist|плейлист)\b/i.test(title);
  return (
    <div style={{ "--c": `var(--color-${c})` } as CSSProperties} className="mix-wave-cover @container relative grid size-full place-items-center overflow-hidden">
      <svg viewBox="0 0 100 100" aria-hidden className={`mix-wave-svg size-[78%] ${showLabel ? "@min-[121px]:-translate-y-[6%] @min-[121px]:scale-[0.84]" : ""}`}>
        <path d={BARS} fill="currentColor" />
      </svg>
      {showLabel && (
        <div className="mix-wave-label pointer-events-none absolute inset-x-[9%] bottom-[8%] hidden flex-col items-start text-left @min-[121px]:flex">
          {showKicker && <span className="mix-wave-kicker">{tr("core.kind.Playlist")}</span>}
          <span className="mix-wave-title">{title}</span>
        </div>
      )}
    </div>
  );
}
export function PlaylistCover({ id, tracks, cover, small, name, bare }: { id: string; tracks: Track[]; cover?: string; small?: boolean; name?: string; bare?: boolean }) {
  const pl = useLibrary((l) => l.playlists.find((p) => p.id === id));
  const made = pl?.made ? pl : undefined, look = made && madeLook(made);
  // A saved mix or radio keeps its made cover unless a custom image is set.
  if (made && look && !cover) return made.made!.startsWith("radio:") ? (look.by && tracks.length >= 4 ? <MixMosaicCover id={made.made!} title={made.name} tracks={tracks} preferOtherThan={look.by.name} bare={bare || small} /> : <RadioCover r={{ key: made.made!.slice(6), name: made.name, colour: look.colour, tracks, by: look.by }} />) : made.made!.startsWith("thisis:") ? <ThisIsCover id={made.made!} name={look.by?.name ?? made.name} banner={thisIsInfo[made.made!]?.banner} by={look.by} tracks={tracks} bare={bare || small} /> : made.made!.startsWith("featuring:") ? <MixMosaicCover id={made.made!} title={made.name} tracks={tracks} bare={bare || small} /> : <MixCover m={{ id: made.made!.slice(4), name: made.name, colour: look.colour, about: "", tracks: [] }} tracks={tracks} />;
  if (id === "liked")
    return (
      <div className={`grid size-full place-items-center ${LIKED}`}>
        <Heart data-move="liked" className="size-[36%] fill-white text-white" strokeWidth={0} />
      </div>
    );
  const safeCover = safeImageUrl(cover, { maxData: 1_000_000 });
  if (safeCover) return <img src={safeCover} alt="" className="size-full object-cover" />;
  const thumbs = uniqueCoverThumbs(tracks, 4);
  if (thumbs.length === 4)
    return (
      <div className="grid size-full grid-cols-2 grid-rows-2">
        {thumbs.map((src) => <img key={src} src={art(src, small ? 160 : 300)} alt="" className="size-full object-cover" />)}
      </div>
    );
  if (tracks.length >= 4 && thumbs[0]) return <img src={art(thumbs[0], small ? 300 : 600)} alt="" className="size-full object-cover" />;
  return <WaveformCover id={id} colour={pl?.look?.colour} name={name ?? pl?.name} small={small} bare={bare} />;
}
// How a list of songs can be ordered. Custom is the list's own order (for Liked Songs, newest first).
const secs = (d?: string) => d?.split(":").reduce((s, n) => s * 60 + +n, 0) ?? 0;
const byText = (f: (t: Track) => string | undefined) => (a: Track, b: Track) => (f(a) ?? "").localeCompare(f(b) ?? "", getLang(), { sensitivity: "base" });
const TRACK_SORTS: Record<SortKey, { labelKey: PlainKey; cmp?: (a: Track, b: Track) => number }> = {
  custom: { labelKey: "core.customOrder" },
  added: { labelKey: "core.dateAdded", cmp: (a, b) => (b.at ?? 0) - (a.at ?? 0) },
  title: { labelKey: "dialogs.fieldTitle", cmp: byText((t) => t.title) },
  artist: { labelKey: "dialogs.fieldArtist", cmp: byText((t) => t.artists[0]?.name) },
  album: { labelKey: "dialogs.fieldAlbum", cmp: byText((t) => t.album) },
  duration: { labelKey: "core.duration", cmp: (a, b) => secs(a.duration) - secs(b.duration) },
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
  const tr = useT();
  const key = keyOf(value), down = value.startsWith("-"), name = (k: SortKey) => (custom && k === "custom" ? custom : tr(TRACK_SORTS[k].labelKey));
  const flip = () => onChange(down ? key : `-${key}`), Arrow = value === "custom" ? ArrowUpDown : down ? ArrowDown : ArrowUp;
  const item = (k: SortKey) => ({ text: name(k), checked: k === key, mark: value === "custom" ? undefined : down ? ArrowDown : ArrowUp, action: () => (k === key ? flip() : onChange(k)) });
  const turn = tr(key === "custom" ? (down ? "core.originalOrder" : "core.reverseOrder") : down ? "core.ascending" : "core.descending");
  const menu = [item("custom"), { item: "Separator" }, ...(Object.keys(TRACK_SORTS) as SortKey[]).filter((s) => s !== "custom" && !(custom && s === "added")).map(item), { item: "Separator" }, { text: turn, icon: down ? ArrowUp : ArrowDown, action: flip }];
  return (
    <button onClick={(e) => pick(menu, e.currentTarget)} aria-label={tr("app.orderBy", { sort: name(key) })} title={tr("core.sortThisList")} aria-haspopup="menu" className={`press flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold hover:bg-ink/[0.07] ${value === "custom" ? "text-muted hover:text-ink" : "text-brand-ink"}`}>
      <Arrow size={14} strokeWidth={2.5} aria-hidden />
      {name(key)}
    </button>
  );
}
// A choice from a list, like a select, but in Mixtape's own menu (pick).
export function Picker<T extends string>({ label, value, options, onPick, className }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void; className: string }) {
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
  const tr = useT(), lang = useLang();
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
  const spOAuth = !!useSpotify.getState().refresh;
  const twin = (c: { pull?: true; push?: true }) => void (c.push && !canWrite() ? connect([WRITE]) : Promise.resolve()).then(() => (setTwin(id, { spotify: { ...playlist!.spotify!, ...c } }), syncLinked(id))).then(() => (c.pull || c.push) && notify({ text: tr("core.syncedWithSpotify"), detail: playlist!.name }), report);
  const more = () =>
    popup(!playlist ? [...listItems(shown, from), { item: "Separator" as const }, { text: tr(pinned ? "core.unpin" : "core.pinToTop"), icon: pinned ? PinOff : Pin, action: () => togglePin(from) }, { text: tr("profile.duplicate"), icon: Copy, action: () => open({ name: "playlist", id: newPlaylist(sorted(tracks, sort).map((r) => r.t), undefined, tr("core.likedSongsCopy")) }) }, ...(spOAuth ? [{ text: tr("core.addToSpotifyLikesEllipsis"), icon: ArrowUpRight, action: () => useStore.setState({ dialog: { kind: "export" } }) }] : [])] : [
      ...listItems(shown, from, id),
      { item: "Separator" as const },
      { text: tr(pinned ? "core.unpin" : "core.pinToTop"), icon: pinned ? PinOff : Pin, action: () => togglePin(from) },
      // A saved mix or radio is Mixtape's: its cover and name stay; Duplicate makes one of your own.
      ...(fixed ? [] : [{ text: `${tr("dialogs.chooseCoverImage")}…`, icon: ImagePlus, action: chooseCover }]),
      ...(playlist?.cover && !fixed ? [{ text: tr("core.removeCoverImage"), icon: ImageOff, action: () => warn(tr("core.removeCoverAsk"), tr("profile.remove"), () => setCover(id)) }] : []),
      { item: "Separator" as const },
      {
        text: tr("core.moveToFolder"),
        icon: FolderInput,
        items: [
          { text: tr("app.newFolder"), action: () => void newFolder([id]) },
          ...useLibrary.getState().folders.map((f) => ({ text: f.name, checked: playlist?.folder === f.id, action: () => moveToFolder(id, f.id) })),
          ...(playlist?.folder ? [{ item: "Separator" as const }, { text: tr("core.removeFromFolder"), action: () => moveToFolder(id) }] : []),
        ],
      },
      { text: tr("profile.duplicate"), icon: Copy, action: () => open({ name: "playlist", id: duplicatePlaylist(id)! }) },
      ...(playlist.spotify ? [{ text: tr("core.spotifySync"), icon: RefreshCw, items: [
          { text: tr("core.getChangesSpotify"), checked: !!playlist.spotify.pull, action: () => twin({ pull: playlist.spotify!.pull ? undefined : true }) },
          ...(spOAuth ? [{ text: tr("core.sendChangesSpotify"), checked: !!playlist.spotify.push, action: () => twin({ push: playlist.spotify!.push ? undefined : true }) }] : []),
          { item: "Separator" as const },
          { text: tr("core.unlinkSpotify"), action: () => setTwin(id, { spotify: undefined }) },
        ] }] : spOAuth ? [{ text: tr("core.sendToSpotifyEllipsis"), icon: ArrowUpRight, action: () => useStore.setState({ dialog: { kind: "export", id } }) }] : []),
      // Sharing needs an account: the link is to your copy on the server.
      ...(playlist.saved ? [{ item: "Separator" as const }, { text: tr("profile.copyLink"), icon: Link, action: () => copyLink(sharedLink(playlist.saved!.at)) }] : []),
      ...(playlist && signedIn && !playlist.saved
        ? [
            { item: "Separator" as const },
            { text: tr("profile.copyLink"), icon: Link, action: () => (playlist.public || (setPublic(id, true), syncSoon(0)), copyLink(playlistLink(id), playlist.public ? undefined : tr("core.anyoneWithLink"))) },
            playlist.public ? { text: tr("profile.makePrivate"), icon: Lock, action: () => setPublic(id, false) } : { text: tr("profile.makePublic"), icon: Globe, action: () => (setPublic(id, true), syncSoon(0)) },
          ]
        : []),
      { item: "Separator" as const },
      fixed ? { text: tr("core.removeFromLibrary"), icon: Trash2, action: () => warn(tr("core.removeFromLibraryAsk", { title: playlist.name }), tr("profile.remove"), () => (back(), deletePlaylist(id)), tr("core.removeFromLibraryDetail")) } : { text: tr("profile.deletePlaylist"), icon: Trash2, action: () => warn(tr("profile.deleteAsk", { name: playlist?.name ?? "" }), tr("profile.delete"), () => (back(), deletePlaylist(id)), tr("profile.deleteDetail")) },
    ]);

  const titleName = playlist?.name ?? tr("welcome.likedSongs");
  return (
    <>
    {playlist?.made?.startsWith("mix:") && <FollowMix id={id} mix={playlist.made.slice(4)} />}
    {playlist?.saved && <FollowSaved id={id} at={playlist.saved.at} />}
    <Record
      cover={
        playlist && !fixed ? (
          <button onClick={chooseCover} aria-label={tr("dialogs.chooseCoverImage")} title={tr("dialogs.chooseCoverImage")} className="group/cover relative block size-full">
            <PlaylistCover id={id} tracks={tracks} cover={playlist.cover} />
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover/cover:opacity-100 group-focus-visible/cover:opacity-100">
              <ImagePlus size={36} strokeWidth={1.5} />
            </span>
          </button>
        ) : (
          <PlaylistCover id={id} tracks={tracks} />
        )
      }
      name={titleName}
      title={playlist && !fixed ? <NameField value={playlist.name} onDone={(v) => v !== playlist.name && renamePlaylist(id, v.trim() ? v : tr("core.untitledPlaylist"))} label={tr("dialogs.spPlaylistNameAria")} /> : <h1 className="rec-title"><Label title={titleName} /></h1>}
      who={playlist?.made ? <ByMixtape /> : playlist?.saved ? <Owner profile={playlist.saved.by} id={playlist.saved.at.split("/")[0]} /> : me && <Owner profile={me} id={meId} />}
      about={
        playlist?.saved ? playlist.about && <Blurb text={playlist.about} /> : playlist && !playlist.made && (
          // A draft while you type, saved when you leave it or press Return (as the name is).
          <input
            key={`${id}:${playlist.about}`}
            defaultValue={playlist.about ?? ""}
            onBlur={(e) => e.target.value !== (playlist.about ?? "") && describePlaylist(id, e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            placeholder={tr("dialogs.addDescription")}
            aria-label={tr("dialogs.description")}
            name="playlist-about"
            autoComplete="off"
            className="w-full bg-transparent text-[13px] text-muted [text-align:inherit] outline-none placeholder:text-muted/60"
          />
        )
      }
      meta={playlist?.made ? <MadeFor tracks={tracks} /> : playlist?.saved ? count(tracks.length, lang) : <>{playlist && signedIn && <><Seen on={!!playlist.public} /> · </>}{[folder?.name ?? (playlist ? "" : tr("app.library")), count(tracks.length, lang)].filter(Boolean).join(" · ")}{playlist?.public && !!share?.savers?.length && <> · <Savers who={share.savers} /></>}</>}
      tracks={shown}
      from={from}
      also={playlist?.made}
      actions={
        <>
          <ShuffleButton from={from} icon={24} className={shuffleGhost} />
          <DownloadButton id={from} about={() => ({ title: titleName, thumb: playlist?.cover ?? tracks[0]?.thumb })} tracks={tracks} />
          <MoreButton menu={more} />
          {playlist && <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && void coverFrom(e.target.files[0]).then((c) => setCover(id, c), report), (e.target.value = ""))} />}
        </>
      }
      tools={
        tracks.length > 0 && (
          <>
            <PlaylistSearch value={query} onChange={setQuery} label={tr(id === "liked" ? "core.searchInLiked" : "core.searchInPlaylist")} />
            {tracks.length > 1 && <SortSelect value={sort} custom={playlist ? undefined : tr("app.recentlyAdded")} onChange={(s) => (playlist ? sortPlaylist(id, s) : useSettings.setState({ likedSort: s }))} />}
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
          <Empty className="mx-3" title={tr("core.noMatches")} text={tr("core.noSongsMatch", { query: query.trim() })} />
        )
      ) : (
        <Empty className="mx-3" title={tr(playlist ? "core.nothingInItYet" : "core.noLikedSongsYet")} text={tr(playlist ? "core.playlistEmptyHint" : "core.likedEmptyHint")} action={findSongs} />
      )}
    </Record>
    </>
  );
}
// An image you picked, as a playlist cover: cropped square and drawn at 640 px as a JPEG, so the library
// stays small (about 80 KB a cover) and the cover loads at once. Profile pictures are 256 px.
// WebKit's file picker ignores accept="image/*", so in the app the native one, showing only images, picks it.
export const pickImage = (input: HTMLInputElement | null, use: (image: Blob) => unknown) =>
  canHaveFiles ? openFile({ filters: [{ name: tx("core.images"), extensions: ["jpg", "jpeg", "png", "gif", "webp", "heic", "avif", "bmp", "tif", "tiff"] }], title: tx("core.chooseImage") }).then((p) => p && fetch(convertFileSrc(p)).then((r) => r.blob()).then(use)).catch(report) : input?.click();
// wide: width over height (a profile banner is 3:1, at 960 px).
export async function coverFrom(file: Blob, size = 640, wide = 1) {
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
export type Crop = { image: Blob; wide: number; size: number; use: (url: string) => unknown };
export function Cropper({ image, wide, size, use, onClose }: Crop & { onClose: () => void }) {
  const tr = useT();
  const W = wide > 1 ? 480 : 300, H = W / wide;
  const [img, setImg] = useState<HTMLImageElement>(), [zoom, setZoom] = useState(1), [at, setAt] = useState({ x: 0, y: 0 });
  useEffect(() => { const url = URL.createObjectURL(image), i = new Image(); i.onload = () => (setImg(i), setAt({ x: (W - i.width * Math.max(W / i.width, H / i.height)) / 2, y: (H - i.height * Math.max(W / i.width, H / i.height)) / 2 })); i.onerror = () => (report(new Error(tx("core.couldntOpenImage"))), onClose()); i.src = url; return () => URL.revokeObjectURL(url); }, [image]);
  if (!img) return null;
  const fit = Math.max(W / img.width, H / img.height), scale = fit * zoom;
  // Keeps the image covering the frame, whatever the move or zoom.
  const clamp = (x: number, y: number, s = scale) => ({ x: Math.min(0, Math.max(W - img.width * s, x)), y: Math.min(0, Math.max(H - img.height * s, y)) });
  // Zooms round the frame's centre, so what you're looking at stays put.
  const zoomTo = (z: number) => { z = Math.min(4, Math.max(1, z)); const s = fit * z; setZoom(z); setAt(clamp(W / 2 - (W / 2 - at.x) * s / scale, H / 2 - (H / 2 - at.y) * s / scale, s)); };
  const drag = (e: React.PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const { x, y } = at, sx = e.clientX, sy = e.clientY, move = (m: PointerEvent) => setAt(clamp(x + m.clientX - sx, y + m.clientY - sy)); const el = e.currentTarget as HTMLElement; el.addEventListener("pointermove", move); el.addEventListener("pointerup", () => el.removeEventListener("pointermove", move), { once: true }); };
  const save = () => { const c = document.createElement("canvas"), sw = W / scale; c.width = Math.round(Math.min(size, sw)); c.height = Math.round(c.width / wide); c.getContext("2d")!.drawImage(img, -at.x / scale, -at.y / scale, sw, H / scale, 0, 0, c.width, c.height); use(c.toDataURL("image/jpeg", 0.86)); onClose(); };
  const cropTitle = tr(wide > 1 ? "core.cropBanner" : "core.cropPicture");
  return <Modal label={cropTitle} onClose={onClose} className="w-[min(540px,100%)]">
    <div className="flex flex-col items-center gap-4 p-5">
      <h2 className="self-start text-[18px] font-display font-extrabold tracking-[-0.02em]">{cropTitle}</h2>
      <div onPointerDown={drag} onWheel={(e) => zoomTo(zoom - e.deltaY / 300)} className="crop-frame" data-round={wide > 1 ? undefined : ""} style={{ width: W, height: H }}>
        <img src={img.src} alt="" draggable={false} style={{ width: img.width * scale, height: img.height * scale, translate: `${at.x}px ${at.y}px` }} />
      </div>
      <label className="flex w-full max-w-[300px] items-center gap-3 text-muted"><ZoomOut size={16} /><input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => zoomTo(+e.target.value)} aria-label={tr("core.zoom")} autoFocus className="flex-1 accent-(--color-accent)" /><ZoomIn size={16} /></label>
      <div className="flex gap-2 self-end">
        <button type="button" onClick={onClose} className="press rounded-full px-5 py-2 text-[13px] font-semibold text-muted hover:text-ink">{tr("common.cancel")}</button>
        <button type="button" onClick={save} className="press rounded-full bg-accent px-5 py-2 text-[13px] font-semibold text-paper">{tr("profile.save")}</button>
      </div>
    </div>
  </Modal>;
}
// A link still being made: the clipboard is handed the promise, as Safari only lets a click copy at once.
const copySoon = (link: Promise<string>) => navigator.clipboard.write([new ClipboardItem({ "text/plain": link.then((l) => new Blob([l], { type: "text/plain" })) })]).then(async () => notify({ text: tx("core.linkCopied"), detail: await link }), report);
export const copyLink = (link: string, detail = link) => navigator.clipboard.writeText(link).then(() => notify({ text: tx("core.linkCopied"), detail }), report);
// Someone's public playlist, from its link: play it, or save a copy to your library.
export function SharedPage({ id }: { id: string }) {
  const tr = useT(), lang = useLang();
  const online = useOnline();
  const { data, error } = useAsync(() => (canSignIn ? sharedPlaylist(id) : Promise.reject(new Error(tx("profile.accountsNotSetUp")))), [id, online]);
  const at = data?.at ?? id, kept = useLibrary((l) => l.playlists.find((x) => x.saved?.at === at)?.id);
  const meId = useAccount((s) => s.user?.id), profile = useAccount((s) => s.profile), me = meId ? { ...profile, name: profile?.name ?? "", id: meId } : undefined; // picked apart: a new object from the selector would redraw forever
  const [query, setQuery] = useState(""), [order, setOrder] = useState<TrackSort>("custom");
  if (data === null) return <Lost title={tr("core.noLongerShared")} text={tr("core.noLongerSharedText")} />;
  if (!data && error) return <Lost why={error} title={tr("core.couldntOpenPlaylist")} text={tr("profile.loadErrText")} />;
  if (!data) return <PageLoader say={tr("core.loadingTracklist")} />;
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
      meta={<><Seen on /> · {count(p.tracks.length, lang)}{saved.length > 0 && <> · <Savers who={saved} /></>}</>}
      tracks={shown}
      actions={
        <>
          <ShuffleButton icon={24} className={shuffleGhost} />
          {meId !== owner && <SaveCopy p={p} kept={kept} saved={{ at, by: data.owner }} />}
          <MoreButton menu={() => popup([...listItems(shown), { item: "Separator" }, { text: tr("profile.copyLink"), icon: Link, action: () => copyLink(sharedLink(id)) }])} />
        </>
      }
      tools={p.tracks.length > 0 && <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInPlaylist")} />}
    >
      {p.tracks.length ? shown.length ? <TrackList tracks={shown} numbered order={order} onOrder={setOrder} /> : <Empty className="mx-3" title={tr("core.noMatches")} text={tr("core.noSongsMatch", { query: q })} /> : <Empty className="mx-3" title={tr("core.nothingInItYet")} text={tr("core.sharedEmptyText")} />}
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
  const tr = useT();
  const label = tr(kept ? "core.removeFromYourLibrary" : "core.saveToYourLibrary");
  return (
    <button onClick={() => (kept ? warn(tr("core.removeFromLibraryAsk", { title: p.name }), tr("profile.remove"), () => deletePlaylist(kept), tr("core.removeFromLibraryDetail")) : copyPlaylist(p, saved))} aria-pressed={!!kept} aria-label={label} title={label} className={ghost}>
      <Ring on={!!kept}>{kept ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.6} />}</Ring>
    </button>
  );
}
// How many saved a playlist, with their faces; clicking lists them, each opening their profile.
function Savers({ who }: { who: (Profile & { id: string })[] }) {
  const tr = useT(), lang = useLang();
  const menu = () => popup(who.map((s) => ({ item: "Header", node: <span className="flex items-center gap-2.5"><Avatar profile={s} className="size-7 text-xs" /><span className="min-w-0"><span className="block truncate font-semibold">{s.name || tr("signins.someone")}</span>{s.handle && <span className="block truncate text-xs text-muted">@{s.handle}</span>}</span></span>, action: () => open({ name: "profile", id: s.handle ? `@${s.handle}` : s.id }) })));
  return (
    <button onClick={menu} title={who.map((s) => s.name || tr("signins.someone")).join(", ")} className="hover:underline">
      {tc("save", who.length, lang)}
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
  const tr = useT();
  return (
    <button onClick={() => id && open({ name: "profile", id: profile.handle ? `@${profile.handle}` : id })} className="flex min-w-0 items-center gap-2 hover:underline">
      <Avatar profile={profile} className="size-6 text-[11px]" /> <span className="truncate">{profile.name || tr("signins.someone")}</span>
    </button>
  );
}
// Who can open a playlist: anyone with the link, or only you.
const Seen = ({ on }: { on: boolean }) => {
  const tr = useT();
  return <span className="inline-flex items-center gap-1 align-[-2px]">{on ? <Globe size={13} strokeWidth={2.2} /> : <Lock size={13} strokeWidth={2.2} />}{tr(on ? "settings.publicBadge" : "settings.privateBadge")}</span>;
};
// A folder of your playlists: rename it, play them all, add a playlist straight into it.
export function FolderPage({ id }: { id: string }) {
  const tr = useT(), lang = useLang();
  const folder = useLibrary((s) => s.folders.find((f) => f.id === id));
  const playlists = useLibrary((s) => s.playlists);
  const view = useSettings((s) => s.libraryView);
  const items = useMemo(() => playlists.flatMap((p, i): Item[] => (p.folder === id ? [{ key: libraryKey("playlist", p.id), kind: "playlist", id: p.id, title: p.name, sub: tLang(lang, "core.playlistSub", { detail: count(p.tracks.length, lang) }), at: p.at ?? i, creator: "" }] : [])), [playlists, id, lang]);
  if (!folder) return null; // never shown: a deleted folder leaves the history (store.ts)
  const tracks = playlists.filter((p) => p.folder === id).flatMap((p) => p.tracks);
  const key = libraryKey("folder", id);
  return (
    <Record
      cover={<FolderCover id={id} />}
      name={folder.name}
      title={<NameField value={folder.name} onDone={(v) => v !== folder.name && renameFolder(id, v.trim() ? v : tr("core.untitledFolder"))} label={tr("core.folderName")} />}
      meta={tr("core.folderSub", { count: tc("playlist", items.length, lang) })}
      tracks={tracks}
      from={key}
      actions={
        <>
          <ShuffleButton from={key} icon={24} className={shuffleGhost} />
          <MoreButton menu={() => popup([...listItems(tracks, key), { item: "Separator" }, { text: tr(useLibrary.getState().pinned.includes(key) ? "core.unpin" : "core.pinToTop"), icon: useLibrary.getState().pinned.includes(key) ? PinOff : Pin, action: () => togglePin(key) }, { text: tr("core.newPlaylistInFolder"), icon: Plus, action: () => open({ name: "playlist", id: newPlaylist([], id) }) }, { item: "Separator" }, { text: tr("core.deleteFolder"), icon: Trash2, action: () => warn(tr("core.deleteFolderAsk", { name: folder.name }), tr("profile.delete"), () => (back(), deleteFolder(id)), tr("core.deleteFolderPageDetail")) }])} />
        </>
      }
    >
      {items.length ? <LibraryItems items={items} view={view} /> : <Empty className="mx-3" title={tr("core.nothingInItYet")} text={tr("core.folderEmptyHint")} />}
    </Record>
  );
}
// Songs on this device, from the folders you added (local.ts): play them, order them, search them.
export function LocalPage() {
  const tr = useT(), lang = useLang();
  const tracks = useLocalTracks();
  const folders = useLocal((s) => s.folders);
  const scanning = useLocal((s) => s.scanning);
  const sort = useSettings((s) => s.localSort);
  const [query, setQuery] = useState("");
  const place = tr(isMac ? "app.onThisMac" : "app.onThisPc");
  const rows = useMemo(() => sorted(tracks, sort).filter((r) => !query.trim() || matches(r.t, query.trim())), [tracks, sort, query]);
  const shown = rows.map((r) => r.t);
  return (
    <Record
      cover={<LocalCover />}
      name={tr("welcome.localFiles")}
      title={<h1 className="rec-title"><Label title={tr("welcome.localFiles")} /></h1>}
      meta={`${tr("core.localMeta", { place, songs: count(tracks.length, lang), folders: tc("folder", folders.length, lang) })}${scanning ? tr("core.lookingForChanges") : ""}`}
      tracks={shown}
      from="local"
      actions={
        <>
          <ShuffleButton from="local" icon={24} className={shuffleGhost} />
          {/* Out in the row, not behind More: the page's everyday jobs. The arrows turn while it looks. */}
          <button onClick={() => void addFolder()} aria-label={tr("settings.addFolderEllipsis")} title={tr("settings.addFolderEllipsis")} className={ghost}><FolderPlus size={22} /></button>
          {folders.length > 0 && <button onClick={() => void rescan()} disabled={scanning} aria-label={tr("core.lookForNewSongs")} title={tr("core.lookForNewSongs")} className={ghost}><RefreshCw size={21} className={scanning ? "animate-spin" : ""} /></button>}
          {tracks.length > 0 && <button onClick={() => review(localTracks())} aria-label={tr("core.reviewAllSongs")} title={tr("core.reviewAllSongs")} className={ghost}><ScanSearch size={22} /></button>}
        </>
      }
      tools={
        folders.length > 0 && (
          <>
            <PlaylistSearch value={query} onChange={setQuery} label={tr("core.searchInLocal")} />
            <SortSelect value={sort} custom={tr("core.artistAndAlbum")} onChange={(localSort) => useSettings.setState({ localSort })} />
          </>
        )
      }
    >
      {!folders.length ? (
        <Empty className="mx-3" title={tr(canHaveFiles ? "core.noFoldersYet" : "core.onlyInApp")} text={tr(canHaveFiles ? (isMac ? "core.localEmptyMac" : "core.localEmptyPc") : "core.localWebOnly")} action={canHaveFiles && { label: tr("settings.addFolderEllipsis"), icon: Plus, run: () => void addFolder() }} />
      ) : shown.length ? (
        <TrackList tracks={shown} from="local" numbered order={sort} onOrder={(localSort) => useSettings.setState({ localSort })} />
      ) : (
        <Empty className="mx-3" title={tr(query.trim() ? "core.noMatches" : scanning ? "core.readingMusic" : "core.noSongsYet")} text={query.trim() ? tr("core.noSongsMatchSimple") : !scanning && tr("core.localAddHint")} />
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
// A song's title as released, once known ("Лампочки", not "Lampochki").
const Title = ({ t }: { t: Track }) => <>{useOriginals((s) => s[t.id]) || t.title}</>;
// Songs in columns of four that scroll sideways, like a record shelf.
function TrackGrid({ tracks, numbered, wrap }: { tracks: Track[]; numbered?: boolean; wrap?: boolean | 2 }) {
  const tr = useT();
  const current = useStore((s) => s.queue[s.index]), on = (t: Track) => !!current && sameSong(current, t);
  return (
    <ol className={wrap ? `-mx-2 grid gap-x-3 ${wrap === 2 ? "grid-cols-[repeat(auto-fill,minmax(300px,1fr))]" : "grid-cols-3 @max-4xl:grid-cols-2"}` : "-mx-8 grid auto-cols-[clamp(260px,31%,360px)] grid-flow-col grid-rows-4 gap-x-3 overflow-x-auto px-6 pb-2 [scrollbar-width:none]"}>
      {tracks.map((t, i) => (
        <li key={t.id + i} {...warmSong(t)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))} className={`group relative flex items-center gap-3 rounded-xl transition-colors hover:bg-ink/[0.04] ${wrap === 2 ? "px-2 py-1" : "p-2"}`}>
          <button onClick={() => play(tracks, i)} aria-label={tr("np.playSong", { title: t.title })} className="hit" />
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
              {t.rec && <Sparkle size={14} aria-label={tr("social.recommended")} className="mr-1.5 inline -translate-y-px fill-accent text-accent drop-shadow-[0_0_4px_var(--color-accent)]" />}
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
export function loadArtist(id: string, name?: string) {
  if (!artistPages.has(id)) {
    const page = artist(id);
    const none = { songs: [] as Track[], all: [] as Track[], albums: Promise.resolve([] as Track[]) };
    const early = name ? dzTop(name).catch(() => none) : undefined;
    const dz = page.then((p) => (early && name!.toLowerCase() === p.name.toLowerCase() ? early : dzTop(p.name).catch(() => none)));
    const sp = page.then((p) =>
      Promise.race([
        spotifyMonthlyListeners(p.name, p.songs.map((s) => s.title)).catch(() => undefined),
        new Promise<undefined>((ok) => setTimeout(() => ok(undefined), 3500)),
      ]),
    );
    // YT Music's own top only when Deezer hasn't five.
    const full = page.then(async (p) => {
      const [d, listeners] = await Promise.all([dz, sp]);
      const top = d.songs.length >= 5 ? d.songs : p.more ? await topSongs(p.more).catch(() => []) : [];
      return { ...p, ...(listeners ? { listeners } : {}), ...(top.length ? { songs: top } : {}) };
    });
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
const browsing = (t: Track) => inApp && useSettings.getState().browse && fetchAhead(t);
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
      const host = img.closest(".art");
      if (!host) return;
      const box = host.getBoundingClientRect(), name = host.querySelector(".art-name"), songs = host.querySelector(".art-gl")?.getBoundingClientRect();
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
      <div className="art-banner-wrap pointer-events-none absolute inset-0 overflow-clip [mask-image:linear-gradient(to_bottom,black_45%,transparent)]">
        <img ref={ref} src={art(src, 2160, 900)} alt="" className="art-banner absolute inset-0 size-full object-cover object-[50%_25%]" />
      </div>
    </>
  );
}
export function Artist({ id: linked, by }: { id: string; by?: string }) {
  const tr = useT(), lang = useLang();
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
  const shown0 = full ?? kept ?? page;
  const shown = shown0 ? { ...shown0, listeners: (full ?? titled)?.listeners ?? kept?.listeners ?? page?.listeners } : undefined;
  const now = useNames((n) => shown && n[shown.name]);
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
  if (lost && !id) return <Lost why={lost} title={tr("core.couldntFindArtist", { name: by ?? "" })} text={tr("core.nothingMatchedYtm")} />;
  if (error && !data) return <Lost why={error} title={tr("core.couldntLoadArtist")} text={tr("profile.loadErrText")} />;
  if (!data) return <PageLoader say={tr("core.loadingArtist")} />;
  const me = { id: followed?.id ?? id, name: data.name };
  const from = libraryKey("artist", me.id);
  const stat = data.listeners
    ? tr("core.monthlyListeners", { count: data.listeners })
    : (full || titled || kept) && data.subscribers
      ? tr("np.subscribers", { count: data.subscribers })
      : undefined;

  const songs = !(full ?? kept) ? (
    <div role="status" className="flex h-[300px] animate-pulse flex-col gap-3 px-3 pt-2"><span className="sr-only">{tr("common.loadingEllipsis")}</span>{[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex items-center gap-3"><div className="size-11 rounded-md bg-disc" /><div className="flex flex-col gap-2"><div className="h-3 w-40 rounded-full bg-white/8" /><div className="h-3 w-24 rounded-full bg-white/5" /></div></div>)}</div>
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
          <div className="flex w-full flex-col items-start">
            {data.verified ? (
              <div className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold">
                <span className="grid w-4 shrink-0 place-items-center"><BadgeCheck size={16} aria-hidden className="fill-[#3d91ff] text-paper" /></span>
                <span>{tr("core.verifiedArtist")}</span>
              </div>
            ) : ns ? (
              <span className="ns-kick mb-1.5">{tr("core.kind.Artist")}</span>
            ) : null}
            <h1 ref={head} className="art-name max-w-full">{data.name}</h1>
            <div className="mt-3 flex flex-col items-start gap-2.5">
              {stat && <p className="sys text-[14px] leading-snug font-semibold tabular-nums">{stat}</p>}
              <div className="art-you flex flex-col items-start gap-1.5">
                <button onClick={() => open({ name: "likedBy", id: data.name, thumb: data.banner, old: true })} disabled={!liked.length} className={`press flex w-fit items-center gap-2 text-[14px] font-semibold transition-colors ${liked.length ? "text-ink/90 hover:text-ink" : "text-ink/70"}`}>
                  <span className="grid w-4 shrink-0 place-items-center"><Heart size={14} aria-hidden className="fill-current" /></span>
                  <span>{liked.length ? tc("likedSong", liked.length, lang) : tr("core.noLikedSongsYet")}</span>
                  {liked.length > 0 && <ChevronRight size={12} aria-hidden strokeWidth={3} className="text-ink/60" />}
                </button>
                {saved.length > 0 && (
                  <button onClick={() => open({ name: "likedBy", id: data.name, thumb: data.banner, old: true, saved: true })} className="press flex w-fit items-center gap-2 text-[14px] font-semibold text-ink/90 transition-colors hover:text-ink">
                    <span className="grid w-4 shrink-0 place-items-center"><ListMusic size={14} aria-hidden /></span>
                    <span>{tr("core.songsInPlaylists", { songs: count(saved.length, lang) })}</span>
                    <ChevronRight size={12} aria-hidden strokeWidth={3} className="text-ink/60" />
                  </button>
                )}
              </div>
            </div>
          </div>
          <div ref={act} className="flex items-center gap-1">
            <PlayButton tracks={data.songs} from={from} />
            <button onClick={() => toggleFollow(followed ?? { ...me, thumb: data.banner })} aria-pressed={!!followed} className="press flex h-10 items-center gap-2 px-2 text-[13px] font-semibold whitespace-nowrap text-ink/80 transition-colors hover:text-ink">
              {followed ? <UserCheck size={24} /> : <UserPlus size={24} />} {tr(followed ? "social.following" : "social.follow")}
            </button>
            <ShuffleButton from={from} icon={24} className={`shrink-0 ${shuffleGhost}`} />
            <button onClick={() => tuneIn(data.name, data.songs, me)} disabled={!data.songs.length} aria-label={tr("core.artistRadio")} title={tr("core.artistRadio")} className={ghost}>
              <Radio size={24} />
            </button>
            <MoreButton menu={() => popup([...(data.songs.length ? [{ text: tr("profile.playNext"), icon: ListStart, action: () => enqueue(data.songs, true) }, { text: tr("profile.addToQueue"), icon: ListEnd, action: () => enqueue(data.songs, false) }, { text: tr("core.goToArtistRadio"), icon: Radio, action: () => tuneIn(data.name, data.songs, me) }, { item: "Separator" as const }] : []), { text: tr(followed ? "core.unfollow" : "social.follow"), icon: followed ? UserMinus : UserPlus, action: () => toggleFollow(followed ?? { ...me, thumb: data.banner }) }, ...(followed ? [{ text: tr(useLibrary.getState().pinned.includes(from) ? "core.unpin" : "core.pinToTop"), icon: useLibrary.getState().pinned.includes(from) ? PinOff : Pin, action: () => togglePin(from) }] : []), { text: tr(blocked ? "core.allowThisArtist" : "core.dontPlayThisArtist"), icon: blocked ? CircleCheck : Ban, action: () => toggleBlock(blocked ?? me) }, ...(itemLink("artist", me.id) ? [{ item: "Separator" as const }, ...linkItem(itemLink("artist", me.id))] : [])])} />
          </div>
          {blocked && <p className="text-sm font-semibold text-muted">{tr("core.blockedArtistNotice", { name: data.name })}</p>}
        </div>
        {((full ?? kept) ? data.songs.length > 0 : true) && (
          <section className="art-gl">
            <div className="flex items-baseline justify-between px-3 pt-1 pb-2">
              <h2 className="text-[26px] leading-[1.05] font-extrabold tracking-[-0.015em] [word-spacing:0.08em]"><Label title={tr("core.popularSongs")} /></h2>
              {(full ?? kept) && data.songs.length > 5 && <button onClick={() => setAll(!all)} className="press text-[13px] text-muted transition-colors hover:text-ink">{tr(all ? "core.showLessTitle" : "history.showMore")}</button>}
            </div>
            {songs}
          </section>
        )}
      </header>

      <div className="relative z-[1] px-8 pb-10">
        {data.banner && (
          <div aria-hidden className="art-wash">
            <img src={art(data.banner, 360, 180)} alt="" />
          </div>
        )}
        <ArtistStationsRow key={me.id || me.name} artist={me} seedTracks={data.songs} title={tr("core.playlistsWith", { name: data.name })} />
        {yours.length > 0 && (
          <Section title={tr("core.inYourFiles")} big>
            <TrackList tracks={yours} header={false} from="local" />
          </Section>
        )}
        {([["app.albums", data.albums, data.albumsMore], ["core.singlesAndEps", data.singles, data.singlesMore], ["core.featuredOn", data.featured], ["core.appearsOn", data.appearsOn]] as const).map(
          ([titleKey, items, more]) =>
            !!items?.length && (
              <Section key={titleKey} title={tr(titleKey)} big action={more && <button onClick={() => open({ name: "discography", id: more.browseId, params: more.params, artist: data.name })} className={LINK}>{tr("core.showAll")}</button>}>
                <Albums items={items} />
              </Section>
            ),
        )}
        {!!data.videos?.length && (
          <Section title={tr("core.videos")} big>
            <TrackGrid tracks={data.videos} />
          </Section>
        )}
        {!!data.fans?.length && (
          <Section title={tr("core.fansAlsoLike")} big>
            <ArtistCards items={data.fans} />
          </Section>
        )}
        {data.about && (
          <Section title={tr("settings.pane.about")} big>
            <button onClick={() => setAboutOpen(true)} className="press relative isolate block w-full max-w-2xl overflow-hidden rounded-2xl p-6 text-left text-white">
              {data.banner && <img src={art(data.banner, 1200, 600)} alt="" className="absolute inset-0 -z-10 size-full object-cover object-[50%_25%]" />}
              <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 to-black/30" />
              <div className="flex min-h-36 flex-col justify-end">
                {data.listeners && <div className="font-bold">{tr("core.monthlyListeners", { count: data.listeners })}</div>}
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-white/80">{data.about}</p>
              </div>
            </button>
          </Section>
        )}
      </div>
      {aboutOpen && (
        <Modal label={tr("core.aboutName", { name: data.name })} onClose={() => setAboutOpen(false)} className="max-h-[85vh] w-[min(640px,90vw)] overflow-y-auto p-6">
          <h2 className="text-2xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{data.name}</h2>
          {data.listeners && <p className="mt-1 font-semibold text-muted">{tr("core.monthlyListeners", { count: data.listeners })}</p>}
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
  const tr = useT(), lang = useLang();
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
          <span className="text-[12px] font-semibold text-muted">{tr("welcome.likedSongs")}</span>
          <h1 className="line-clamp-2 text-[28px] leading-tight font-bold">{tr("core.byArtist", { artist })}</h1>
          <span className="text-[12px] text-muted">{count(tracks.length, lang)}</span>
          {tracks.length > 0 && (
            <button onClick={() => play(tracks, 0, from)} className="press mt-0.5 flex items-center gap-1.5 rounded-full bg-accent px-5 py-[9px] text-[13px] font-bold text-paper">
              <Play size={13} aria-hidden className="fill-current" /> {tr("common.play")}
            </button>
          )}
        </div>
      </header>
      {tracks.length ? <TrackList tracks={tracks} from={from} header={false} /> : <Empty title={tr("core.nothingLikedYet")} text={tr("core.noLikedByArtist", { artist })} action={findSongs} />}
    </div>
  );
  const pageTitle = tr(saved ? "core.inYourPlaylists" : "core.youLiked");
  return (
    <Record
      cover={<img src={thumb ?? art(all[0]?.thumb, 400)} alt="" className="size-full object-cover" />}
      glow={thumb ?? all[0]?.thumb}
      name={pageTitle}
      title={<h1 className="rec-title"><Label title={pageTitle} /></h1>}
      about={<p className="text-[13px] leading-[1.45] text-pretty text-muted">{tr(saved ? "core.everySongSavedBy" : "core.everySongLikedBy", { artist })}</p>}
      who={<button onClick={() => open({ name: "artist", id: "", by: artist })} className="truncate hover:underline">{artist}</button>}
      meta={saved ? tr("core.songsInNPlaylists", { songs: count(songs.length, lang), playlists: tc("playlist", groups.length, lang) }) : count(tracks.length, lang)}
      tracks={tracks}
      from={from}
      actions={<><ShuffleButton from={from} icon={24} className={shuffleGhost} /><MoreButton menu={() => popup(listItems(tracks, from))} /></>}
    >
      {/* Spotify's filter pills, as the Library's: All, then a pill per playlist (most songs first); a playlist's name opens it from its own menu. */}
      {saved && groups.length > 1 && (
        <div role="radiogroup" aria-label={tr("core.kind.Playlist")} className={`${TABS_TRACK} mb-4 ml-3`}>
          {[undefined, ...[...groups].sort((a, b) => b.tracks.length - a.tracks.length)].map((g) => (
            <button key={g?.p.id ?? ""} role="radio" aria-checked={only === g?.p.id} onClick={() => setOnly(g?.p.id)} onContextMenu={g && ((e) => (e.preventDefault(), popup([{ text: tr("core.goToPlaylist"), icon: ListMusic, action: () => open({ name: "playlist", id: g.p.id }) }])))} className={tabButton(only === g?.p.id)}>
              {g ? g.p.name : tr("core.all")} <span className="ml-0.5 tabular-nums opacity-60">{g ? g.tracks.length : songs.length}</span>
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
            <span className="text-[13px] text-muted tabular-nums">{tr("core.nOfSongs", { n: fmtNumber(g.tracks.length, undefined, lang), songs: count(g.p.tracks.length, lang) })}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 pr-2 text-[13px] font-semibold text-muted transition-colors group-hover:text-ink">{tr("core.openPlaylist")} <ChevronRight size={14} aria-hidden strokeWidth={2.5} /></span>
        </button>
      ))(group ?? groups[0])}
      {tracks.length ? <TrackList tracks={tracks} from={from} numbered /> : <Empty className="mx-3" title={tr("core.nothingHereYet")} text={tr(saved ? "core.savedByEmpty" : "core.likedByEmpty", { artist })} />}
    </Record>
  );
}
export function DiscographyPage({ id, params, artist }: { id: string; params?: string; artist?: string }) {
  const tr = useT();
  const { data, error } = useAsync(() => discography(id, params), [id, params]), ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`animate-enter px-8 pt-14 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">{tr("core.discoBefore")}<em>{tr("core.discoEm")}</em></h1>{artist && <p>{artist}</p>}</div> : <>{artist && <p className="text-sm font-semibold text-muted">{artist}</p>}
      <h1 className="text-display">{tr("core.discography")}</h1></>}
      <div className="mt-6">
        {error ? <Empty title={tr("core.couldntLoadThese")} text={tr("profile.loadErrText")} action={goBack} /> : data ? <Albums items={data} grid /> : <Skeleton className="h-60 w-full rounded-xl" />}
      </div>
    </div>
  );
}
const COUNTRIES = ["ZZ", "US", "GB", "AU", "BR", "CA", "DE", "ES", "FR", "IN", "IT", "JP", "KR", "MX", "NL", "NZ", "NO", "PL", "SE"];
const regionCache: Partial<Record<Lang, Intl.DisplayNames>> = {};
const countryName = (code: string, lang: Lang = getLang()) => (code === "ZZ" ? tLang(lang, "core.global") : ((regionCache[lang] ??= new Intl.DisplayNames([lang], { type: "region" })).of(code) ?? code));
export function ChartsPage() {
  const tr = useT(), lang = useLang();
  const country = useSettings((s) => s.country);
  const { data, error, loading } = useAsync(() => chartsFor(country), [country]), ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`animate-enter px-8 pt-14 ${ns ? "ns-page" : ""}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {ns ? <div className="ns-hero grid"><h1 className="text-display">{tr("core.chartsHeroBefore")}<em>{tr("core.chartsHeroEm")}</em></h1></div> : <h1 className="text-display">{tr("core.charts")}</h1>}
        {/* The last country's charts stay, faded, under a loader until the new ones come. */}
        <div className="flex items-center gap-3">{loading && data && <Loader />}<Picker label={tr("core.country")} value={country} options={(COUNTRIES.includes(country) ? COUNTRIES : [country, ...COUNTRIES]).map((c) => [c, countryName(c, lang)] as const)} onPick={(country) => useSettings.setState({ country })} className={pill} /></div>
      </div>
      {error ? (
        <div title={error}><Empty className="mt-8" title={tr("core.couldntLoadCharts")} text={tr("profile.loadErrText")} /></div>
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
  const tr = useT(), lang = useLang();
  const [depth, setDepth] = useState<Depth>("anthems");
  const [sub, setSub] = useState<string>();
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [by, setBy] = useState<string>(), [q, setQ] = useState(""); // the artist the page is narrowed to, and what's typed in its field
  const [suggest, setSuggest] = useState(false), [hi, setHi] = useState(-1); // the artist suggestions under the field, and the one the arrow keys are on
  useEffect(() => (setDepth("anthems"), setSub(undefined), setShowAllTracks(false), setBy(undefined), setQ("")), [id]);
  useEffect(() => setShowAllTracks(false), [sub, depth]);
  const depthTabs = useTabLine();
  const profile = profileFor(id);
  const activeSub = profile?.subgenres.find((s) => s.id === sub);
  const byState = useAsync(() => (by ? artistInGenre(by, activeSub?.label ?? id) : undefined), [by, id, sub]);
  const nativeMode = depth === "anthems" && !sub && id !== "House";
  const ytmState = useAsync(() => (nativeMode ? (genresKept[id] ??= genrePage(id).catch((e) => (delete genresKept[id], Promise.reject(e)))) : undefined), [id, nativeMode]);
  const ytmArtists = useAsync(() => (nativeMode ? genreArtists(id).catch(() => []) : undefined), [id, nativeMode]).data ?? [];
  const useExplore = !nativeMode || (!!ytmState.data && !ytmState.data.length);
  const cachedExplore = useExplore ? peekExplore(id, sub, depth) : undefined;
  const exploreState = useAsync(() => (useExplore ? (cachedExplore ? Promise.resolve(cachedExplore) : loadExplore(id, sub, depth)) : undefined), [useExplore, id, sub, depth]);
  const data = useExplore ? undefined : ytmState.data;
  const explore = useExplore ? (cachedExplore ?? exploreState.data) : undefined;
  const switching = useExplore && !cachedExplore && exploreState.loading;
  const error = useExplore ? exploreState.error : ytmState.error;
  useEffect(() => {
    if (!profile || switching || (!explore && !data)) return;
    const timer = setTimeout(() => {
      for (const d of ["anthems", "scene", "underground"] as const) {
        if (d !== depth) prefetchExplore(id, sub, d);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [id, sub, depth, switching, !!explore, !!data, !!profile]);
  const i = Math.max(0, genres.findIndex(([g]) => g === id)), colour = GENRE_FUN[i] ?? "sky";
  const from = `genre:${id}${sub ? `:${sub}` : ""}${by ? `:by:${by}` : depth !== "anthems" ? `:${depth}` : ""}`;
  const songs = by ? (byState.data ?? []) : useExplore ? (explore?.tracks ?? []) : (data?.find((s) => s.tracks.length)?.tracks ?? []);
  const saved = useLibrary((l) => l.genres.some((g) => g.id === id)), ns = useSettings((s) => s.look) === "nonchalant";
  const here = useStore((s) => s.source === from && s.index >= 0), paused = usePaused(), playing = here && !paused;
  const hued = usePageHue(undefined, `var(--color-${colour})`); // Nonchalant: the page wears its tile's colour
  const label = genreLabel(id, lang);
  const metaLine = [activeSub?.bpm ?? profile?.bpm, activeSub?.vibe ?? profile?.vibe].filter(Boolean).join(" · ");
  const tracksTitle = depth === "underground" ? tr("explore.tracksUnderground") : depth === "scene" ? tr("explore.tracksScene") : tr("explore.tracksAnthems");
  const artistsTitle = depth === "underground" ? tr("explore.artistsUnderground") : depth === "scene" ? tr("explore.artistsScene") : tr("core.popularArtists");
  const visibleTracks = explore ? (showAllTracks ? explore.tracks : explore.tracks.slice(0, 6)) : [];
  const style = activeSub?.label ?? genreLabel(id, lang);
  const pick = (name: string) => (setQ(name), setBy(name.trim() || undefined));
  const artistNames = [...new Set([...((activeSub ?? profile)?.popularArtists ?? []), ...((activeSub ?? profile)?.sceneArtists ?? []), ...[...(explore?.artists ?? []), ...ytmArtists].map((a) => a.name)])];
  // Artists that start with what's typed come first, then ones that contain it; the field's own value isn't suggested back.
  const typed = q.trim().toLowerCase(), hints = artistNames.filter((n) => n.toLowerCase().includes(typed) && n.toLowerCase() !== typed).sort((a, b) => +!a.toLowerCase().startsWith(typed) - +!b.toLowerCase().startsWith(typed)).slice(0, 8);
  // The genre's styles: picking one renames the page and narrows everything under it, the artist too.
  const styleChips = profile && profile.subgenres.length > 0 && (
    <div role="radiogroup" aria-label={tr("explore.subgenresAria")} className="-mx-8 flex items-center gap-1.5 overflow-x-auto px-8 [scrollbar-width:none]">
      {[undefined, ...profile.subgenres].map((s) => {
        const on = sub === s?.id;
        return (
          <button key={s?.id ?? ""} role="radio" aria-checked={on} title={s?.vibe} onClick={() => setSub(s && !on ? s.id : undefined)} onPointerEnter={() => prefetchExplore(id, s?.id, depth)} onFocus={() => prefetchExplore(id, s?.id, depth)}
            className={`press h-8 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${on ? "bg-ink text-paper" : "bg-ink/[0.09] text-ink/85 hover:bg-ink/[0.16] hover:text-ink"}`}>
            {s ? s.label : tr("explore.allSubgenres")}
          </button>
        );
      })}
    </div>
  );
  const more = () => popup([...listItems(songs, from), saved ? { text: tr("core.removeFromLibrary"), icon: CircleMinus, action: () => toggleGenre(id) } : { text: tr("core.saveToLibrary"), icon: CirclePlus, action: () => toggleGenre(id) }]);
  return (
    <div ref={hued} className={`animate-enter ${ns ? "ns-page" : ""}`}>
      {ns ? (
        // Nonchalant: Home's and Wrapped's hero, the name in the genre's own colour, its bars rising faintly behind on the right.
        <div className="relative px-8 pb-6">
          <div className="pointer-events-none absolute right-8 -bottom-2 h-[150%] w-[40%] text-(--ns-a) opacity-25 [mask-image:linear-gradient(black_20%,transparent)] @max-[760px]:hidden [&_rect]:fill-current"><GenreCover id={id} bare /></div>
          <div className="ns-hero relative grid">
            <span className="ns-kick">{activeSub ? `${label} · ${activeSub.label}` : tr("core.genre")}</span>
            <h1 className="text-display"><em>{activeSub ? activeSub.label : label}</em></h1>
            <p className="min-h-lh">
              {nativeMode && !useExplore && ytmArtists.length > 2 ? (
                <>{ytmArtists.slice(0, 3).map((a, k) => <Fragment key={a.name}>{k > 0 && ", "}<button onClick={() => open({ name: "artist", id: "", by: a.name })} className="hover:underline">{a.name}</button></Fragment>)}{tr("core.andMoreSuffix")}</>
              ) : metaLine}
            </p>
            {(songs.length > 0 || (!data && !explore)) && (
              <div className="ns-acts">
                <button onClick={() => (here ? toggle() : playList(songs, from))} disabled={!songs.length} className="ns-go">{playing ? <Pause size={16} className="fill-current" /> : <Play size={16} className="fill-current" />}{tr(playing ? "common.pause" : "common.play")}</button>
                <button onClick={() => toggleListShuffle(from)} className="ns-ghost"><Shuffle size={17} />{tr("common.shuffle")}</button>
                <button onClick={() => toggleGenre(id)} aria-pressed={saved} className="ns-ghost">{saved ? <Check size={17} strokeWidth={2.6} /> : <Plus size={17} strokeWidth={2.4} />}{tr(saved ? "core.saved" : "profile.save")}</button>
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
          <h1 className="text-[clamp(56px,9cqw,120px)] leading-[0.9] font-extrabold tracking-[-0.045em]">{activeSub ? activeSub.label : label}</h1>
          {/* Its line is kept while the artists load, so the header doesn't grow and push the page down. */}
          <p className="mt-4 min-h-lh max-w-[54ch] text-[15px] font-medium text-ink/80">
            {nativeMode && !useExplore && ytmArtists.length > 2 ? tr("core.artistsAndMore", { artists: ytmArtists.slice(0, 3).map((a) => a.name).join(", ") }) : metaLine}
          </p>
          {(songs.length > 0 || (!data && !explore)) && (
            <div className="mt-7 flex items-center gap-1">
              <PlayButton tracks={songs} from={from} />
              <ShuffleButton from={from} icon={24} className={shuffleGhost} />
              <button onClick={() => toggleGenre(id)} aria-pressed={saved} aria-label={tr(saved ? "core.removeFromLibrary" : "core.saveToLibrary")} title={tr(saved ? "core.removeFromLibrary" : "core.saveToLibrary")} className={ghost}>
                <Ring on={saved}>{saved ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={2.6} />}</Ring>
              </button>
              <MoreButton menu={more} />
            </div>
          )}
          {styleChips && <div className="mt-6">{styleChips}</div>}
        </div>
      </div>
      </>
      )}
      <div className="px-8 pb-8">
        {ns && styleChips && <div className="mt-1 mb-4">{styleChips}</div>}
        <div className="mt-1 mb-2 flex flex-wrap items-end justify-between gap-x-3 border-b border-ink/[0.08]">
          {profile ? (
            <div ref={depthTabs} role="radiogroup" aria-label={tr("explore.depthAria")} style={!ns ? ({ "--tab-accent": `var(--color-${colour})` } as CSSProperties) : undefined} className="ns-tabs -mb-px">
              {(["anthems", "scene", "underground"] as const).map((d) => (
                <button key={d} role="radio" aria-checked={depth === d} title={tr(`explore.depthDesc.${d}` as PlainKey)} onClick={() => (setDepth(d), pick(""))} onPointerEnter={() => prefetchExplore(id, sub, d)} onFocus={() => prefetchExplore(id, sub, d)}>
                  {tr(`explore.depth.${d}` as PlainKey)}
                </button>
              ))}
            </div>
          ) : <span />}
          {/* Narrow the genre to one artist: their songs in this style. The genre's own artists are suggested as you type. */}
          <form onSubmit={(e) => (e.preventDefault(), setSuggest(false), pick(hints[hi] ?? q))} onBlur={() => setSuggest(false)} className="relative mb-2 flex items-center">
            <span className="pointer-events-none absolute left-3 grid text-muted">{(switching || byState.loading) ? <Loader /> : <SearchIcon size={15} />}</span>
            <input value={q} onFocus={() => setSuggest(true)} onChange={(e) => { const v = e.target.value; setQ(v); setSuggest(true); setHi(-1); if (!v.trim()) setBy(undefined); }}
              onKeyDown={(e) => { const n = hints.length; if (n && (e.key === "ArrowDown" || e.key === "ArrowUp")) e.preventDefault(), setSuggest(true), setHi((i) => (i + (e.key === "ArrowDown" ? 1 : n - 1 + (i < 0 ? 1 : 0))) % n); else if (e.key === "Escape" && suggest && n) e.stopPropagation(), setSuggest(false); }}
              placeholder={tr("explore.artistSearch")} aria-label={tr("explore.artistSearch")} role="combobox" aria-expanded={suggest && hints.length > 0} aria-controls="genre-artists" autoComplete="off" spellCheck={false}
              className="h-9 w-64 rounded-full bg-ink/[0.07] pr-8 pl-9 text-[13px] font-medium caret-accent outline-none placeholder:text-muted focus:bg-ink/[0.1]" />
            {q && <button type="button" onClick={() => pick("")} aria-label={tr("explore.clearArtist")} className="press absolute right-2 grid size-6 place-items-center rounded-full text-muted hover:text-ink"><X size={14} /></button>}
            {/* The genre's own artists, in the app's menu look (not the system's list). */}
            {suggest && hints.length > 0 && (
              <div id="genre-artists" role="listbox" className="animate-menu absolute top-full right-0 z-50 mt-1.5 w-64 rounded-[11px] bg-paper p-1.5 text-[13px] text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10">
                {hints.map((n, i) => (
                  <button key={n} type="button" role="option" aria-selected={i === hi} onMouseDown={(e) => (e.preventDefault(), setSuggest(false), pick(n))} onMouseEnter={() => setHi(i)} className={`block w-full truncate rounded-[5px] px-2.5 py-2 text-left ${i === hi ? "bg-ink/[0.07]" : ""}`}>
                    {typed && n.toLowerCase().startsWith(typed) ? <>{n.slice(0, typed.length)}<b className="font-bold">{n.slice(typed.length)}</b></> : <span className="font-semibold">{n}</span>}
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>
        {by ? (
          byState.error && !byState.data ? <div title={byState.error}><Empty className="mt-4" title={tr("core.couldntLoadName", { name: by })} text={tr("profile.loadErrText")} /></div>
            : !byState.data ? <Skeleton className="mt-4 h-64 rounded-2xl" />
            : (
              <div className={byState.loading ? "pointer-events-none opacity-45 transition-opacity duration-150" : "transition-opacity duration-150"}>
                {byState.data.length ? (
                  <Section title={tr("explore.byArtistTitle", { artist: by, style })} big>
                    <TrackList tracks={byState.data} header={false} noAlbum showSource onPlay={(idx) => play(byState.data!, idx, from)} />
                  </Section>
                ) : <Empty className="mt-4" title={tr("core.nothingHereRightNow")} text={tr("explore.noArtistSongs", { artist: by, style })} />}
              </div>
            )
        ) : useExplore ? (
          error ? <div title={error}><Empty className="mt-4" title={tr("core.couldntLoadName", { name: label })} text={tr("profile.loadErrText")} /></div>
            : !explore ? <Skeleton className="mt-4 h-64 rounded-2xl" />
            : !explore.tracks.length && !explore.playlists.length && !explore.sets.length ? <Empty className="mt-4" title={tr("core.nothingHereRightNow")} text={tr("core.ytmNoGenrePage", { name: activeSub?.label ?? label })} />
            : (
              <div className={switching ? "pointer-events-none opacity-45 transition-opacity duration-150" : "transition-opacity duration-150"}>
                {explore.tracks.length > 0 && (
                  <Section
                    title={tracksTitle}
                    big
                    action={explore.tracks.length > 6 ? (
                      <button onClick={() => setShowAllTracks((v) => !v)} className={soft}>
                        {tr(showAllTracks ? "nonstop.showLess" : "history.showMore")}
                      </button>
                    ) : undefined}
                  >
                    <TrackList tracks={visibleTracks} header={false} noAlbum showSource onPlay={(idx) => play(explore.tracks, idx, from)} />
                  </Section>
                )}
                {explore.artists.length >= 2 && (
                  <Section title={artistsTitle} big>
                    <ArtistCards items={explore.artists} />
                  </Section>
                )}
                {explore.playlists.length > 0 && (
                  <Section title={tr("explore.playlists")} big>
                    <Albums items={explore.playlists} />
                  </Section>
                )}
                {explore.sets.length > 0 && (
                  <Section title={tr("explore.liveSets")} big>
                    <TrackList tracks={explore.sets.slice(0, 5)} header={false} noAlbum showSource onPlay={(idx) => play(explore.sets, idx, `${from}:sets`)} />
                  </Section>
                )}
              </div>
            )
        ) : (
          error ? <div title={error}><Empty className="mt-4" title={tr("core.couldntLoadName", { name: label })} text={tr("profile.loadErrText")} /></div>
            : !data ? <Skeleton className="mt-4 h-64 rounded-2xl" />
            : data.flatMap((shelf, n) => [
              <Section key={shelf.title} title={shelf.title}>
                {shelf.tracks.length > 0 && <TrackGrid tracks={shelf.tracks} />}
                {shelf.albums.length > 0 && <Albums items={shelf.albums} />}
              </Section>,
              // Popular artists come after the songs, as on an artist's page.
              n === 0 && ytmArtists.length >= 4 && <Section key="artists" title={tr("core.popularArtists")}><ArtistCards items={ytmArtists.map((a) => ({ id: "", ...a }))} /></Section>,
            ])
        )}
        {profile && profile.adjacent.length > 0 && (
          <Section title={tr("explore.whereNext")} big>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {profile.adjacent.map((adj) => {
                const idx = Math.max(0, genres.findIndex(([g]) => g === adj));
                return <Tile key={adj} name={genreLabel(adj, lang)} colour={GENRE_FUN[idx] ?? "sky"} under="" genre={adj} run={() => open({ name: "genre", id: adj })} />;
              })}
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}
export const YTMusicLogo = ({ className }: { className: string }) => <svg viewBox="0 0 48 48" aria-hidden className={`shrink-0 rounded-full ${className}`}><circle cx="24" cy="24" r="24" fill="#f00" /><circle cx="24" cy="24" r="12.5" fill="none" stroke="#fff" strokeWidth="1.6" /><path d="M20 17.5v13l11-6.5z" fill="#fff" /></svg>;
// YouTube Music as a profile: your own playlists first when you're connected, then its playlists, a row per mood & genre,
// each loaded as it scrolls near.
export function YouTubeMusicPage() {
  const tr = useT(), lang = useLang();
  const { data, error } = useAsync(moods, []);
  const mine = useMyLists(!!useYtMusic((s) => s.auth)), ns = useSettings((s) => s.look) === "nonchalant";
  return (
    <div className={`animate-enter ${ns ? "ns-page" : ""}`}>
      {/* Nonchalant: the big title like every other page, no red wash or logo tile. */}
      {ns ? <div className="ns-hero grid px-8 pt-14 pb-2"><h1 className="text-display">YouTube <em>Music</em></h1><p>{tr("core.ytmSub")}</p></div> : <div className="flex items-end gap-8 px-8 pt-28 pb-6 text-white" style={{ background: `linear-gradient(to bottom, ${MAST.tomato}, color-mix(in oklab, ${MAST.tomato} 62%, #000))` }}>
        <YTMusicLogo className="size-[clamp(120px,16cqw,184px)] shadow-[0_24px_48px_-16px_rgb(0_0_0/.55)]" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-white/75">{tr("core.profile")}</div>
          <h1 className={title("YouTube Music")}>YouTube Music</h1>
          <div className="mt-2 text-white/75">{tr("core.ytmSub")}</div>
        </div>
      </div>}
      <div className="px-8 pb-8">
        {mine.length > 0 && <Section title={tr("core.yourPlaylists")}><Albums items={mine.map((l) => ({ id: l.id, title: l.title, thumb: l.thumb, kind: "Playlist", by: l.count ? count(l.count, lang) : undefined }))} /></Section>}
        {error ? <div title={error}><Empty className="mt-8" title={tr("core.couldntLoadThese")} text={tr("core.ytmLoadErrText")} /></div> : !data ? <Skeleton className="mt-12 h-64 rounded-2xl" /> : data.map((m) => <MoodShelf key={m.browseId + m.params} mood={m} />)}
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
const RELEASES: Record<"all" | "albums" | "singles", { labelKey: PlainKey; match: (a: Album) => boolean }> = {
  all: { labelKey: "core.all", match: () => true },
  albums: { labelKey: "app.albums", match: (a) => a.kind === "Album" },
  singles: { labelKey: "core.singlesAndEps", match: (a) => a.kind === "Single" || a.kind === "EP" },
};
// Nonchalant: one line under the tabs slides to the picked one (index.css .ns-tabs::after); placed before paint, it only moves after the first.
function useTabLine() {
  const tabs = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = tabs.current, on = el?.querySelector<HTMLElement>('[aria-checked="true"]'); if (!el || !on) return; el.style.setProperty("--x", `${on.offsetLeft}px`); el.style.setProperty("--w", `${on.offsetWidth}`); if (!el.dataset.ready) requestAnimationFrame(() => (el.dataset.ready = "")); });
  return tabs;
}
export function ReleasesPage() {
  const tr = useT();
  const { data, error } = useAsync(newReleases, []);
  const [filter, setFilter] = useState<keyof typeof RELEASES>("all"), ns = useSettings((s) => s.look) === "nonchalant", tabs = useTabLine();
  return (
    <div className={`animate-enter px-8 pt-14 ${ns ? "ns-page" : ""}`}>
      {ns ? <div className="ns-hero grid"><h1 className="text-display">{tr("core.releasesHeroBefore")}<em>{tr("core.releasesHeroEm")}</em></h1></div> : <h1 className="text-display">{tr("core.newReleases")}</h1>}
      <div ref={tabs} role="radiogroup" aria-label={tr("app.showFilterAria")} className={ns ? "ns-tabs mt-6" : "mt-6 flex gap-2"}>
        {(Object.keys(RELEASES) as (keyof typeof RELEASES)[]).map((f) => (
          <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)} className={ns ? "" : `${pill} ${filter === f ? "bg-ink text-paper" : "bg-ink/[0.07] hover:bg-ink/[0.12]"}`}>{tr(RELEASES[f].labelKey)}</button>
        ))}
      </div>
      <div className="mt-6">
        {error ? <div title={error}><Empty title={tr("core.couldntLoadReleases")} text={tr("profile.loadErrText")} /></div> : !data ? <Skeleton className="h-64 rounded-2xl" /> : <Albums items={data.filter(RELEASES[filter].match)} grid />}
      </div>
    </div>
  );
}
export const isMac = /Mac/.test(navigator.userAgent);
// Local songs' files, selected in Finder (Explorer on Windows).
const showFiles = (paths: string[]) => ({ text: tx("settings.showInManagerTitle", { manager: isMac ? "Finder" : "Explorer" }), icon: FolderOpen, action: () => void import("@tauri-apps/plugin-opener").then((o) => o.revealItemInDir(paths)).catch((e) => notify({ text: tx("core.couldntShowFile"), detail: String(e) })) });
export const mod = isMac ? "⌘" : "Ctrl+";
export function Section({ title, action, run, big, children }: { title: string; action?: ReactNode; run?: () => void; big?: boolean; children: ReactNode }) {
  return (
    <section className="mt-12">
      <div className={`${big ? "mb-5" : "mb-4"} flex items-baseline justify-between gap-4`}>
        <ShelfTitle title={title} run={run} big={big} />
        {action}
      </div>
      {children}
    </section>
  );
}
// A song that can't be found or played (store.ts gone), in red beside it.
// A narrow title column (an 800px window) gets the icon so the badge doesn't crush the title
const Unavailable = () => {
  const tr = useT();
  return <><CircleAlert role="img" aria-label={tr("app.unavailable")} className="size-4 shrink-0 text-tomato-ink @[17rem]:hidden"><title>{tr("app.unavailable")}</title></CircleAlert><span className="hidden shrink-0 rounded-full bg-tomato-ink/12 px-2 py-0.5 text-[11px] font-semibold text-tomato-ink @[17rem]:inline">{tr("app.unavailable")}</span></>;
};
// The "E" Spotify and Apple Music put on explicit songs, before the artists.
export const Explicit = () => {
  const tr = useT();
  return (
    <span aria-label={tr("core.explicit")} title={tr("core.explicit")} className="mr-1.5 inline-grid size-[15px] -translate-y-px place-items-center rounded-[3px] bg-current/20 align-middle text-[10px] leading-none font-bold">
      <span className="text-ink/75">E</span>
    </span>
  );
};
// A song's small grey marks before its artists, as the Design Language's: E, the drive for a file on this computer,
// a ring while it downloads and a filled accent dot with an arrow once it has (as Spotify marks them). Where a song came from is said once, in its menu and its list's header.
const mark = "mr-1.5 inline size-[13px] -translate-y-px";
export function Badges({ t }: { t: Track }) {
  const tr = useT();
  const got = useOffline((s) => (s.songs[t.id] ? 2 : s.waiting.includes(t.id) ? 1 : 0));
  return (
    <>
      {t.explicit && <Explicit />}
      {t.file && <HardDrive aria-label={tr("core.onThisComputer")} className={mark}><title>{tr("core.onThisComputer")}</title></HardDrive>}
      {got === 1 && <span role="img" aria-label={tr("core.downloading")} title={tr("core.downloading")} className="ring mr-1.5 inline-block size-[13px] -translate-y-px animate-spin align-middle" />}
      {got === 2 && (
        <svg viewBox="0 0 14 14" role="img" aria-label={tr("settings.downloaded")} className="mr-1.5 inline-block size-[14px] -translate-y-px align-middle text-accent">
          <title>{tr("settings.downloaded")}</title>
          <circle cx="7" cy="7" r="7" fill="currentColor" />
          <path d="M7 3.7v6.1M4.3 7.1 7 9.8l2.7-2.7" fill="none" stroke="var(--color-paper)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </>
  );
}
// Each artist their own link, with commas between. One YT Music didn't link finds its page by search.
// tab: -1 inside a song list, which is one Tab stop (its rows' menus reach the same places).
// Spans, not buttons: a button can't be cut short, so a name that didn't fit vanished whole behind the "…".
export function Artists({ list, tab }: { list: Track["artists"]; tab?: number }) {
  useNames(); // a name found out while it's on screen
  return list.map((a, i) => (
    <Fragment key={i}>
      {i > 0 && ", "}
      <span role="link" onClick={(e) => (e.stopPropagation(), goToArtist(a))} onKeyDown={(e) => e.key === "Enter" && (e.stopPropagation(), goToArtist(a))} {...warm(a)} tabIndex={tab ?? 0} className="relative cursor-default hover:text-ink hover:underline">
        {nameOf(a.name, a.id)}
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
export function QueueSongs({ room }: { room?: boolean }) {
  const tr = useT(), lang = useLang();
  // A Jam guest sees the Jam's queue (who added each song too), and jumping, moving and removing go to the host.
  const jam = useJam((s) => (s.role === "guest" ? s.state : undefined)), members = useJam((s) => (s.role ? s.members : undefined));
  const mineQ = useStore((s) => s.queue), mineI = useStore((s) => s.index), mineAdded = useStore((s) => s.added);
  const queue: JamTrack[] = jam?.queue ?? mineQ, index = jam ? jam.index : mineI, added = jam ? 0 : mineAdded;
  const toSong = jam ? jamJump : jump, moveTo = jam ? jamMove : moveInQueue, removeAt = jam ? jamRemove : removeFromQueue;
  const more = useStore((s) => s.more), repeat = useStore((s) => (jam ? "off" : s.repeat)), autoplay = useSettings((s) => s.autoplay) && !jam;
  const ends = tr(jam ? "core.queueEndJam" : more === "finding" ? "core.queueEndFinding" : more === "none" ? "core.queueEndNone" : repeat === "one" ? "core.queueEndRepeatOne" : repeat === "all" ? "core.queueEndRepeatAll" : autoplay ? "core.queueEndAutoplay" : "core.queueEndStop");
  const [drag, setDrag] = useState<number>();
  const [over, setOver] = useState<number>();
  const mine = queue.slice(index + 1, index + 1 + added);
  const rest = queue.slice(index + 1 + added);
  // Only songs this queue really played (a queue from before heard was kept shows them all), the last 100.
  const heard = useStore((s) => (jam ? undefined : s.heard));
  const played = queue.slice(0, index).flatMap((t, i) => (!heard || heard.includes(t.id) ? [[t, i] as const] : [])).slice(-100);
  const source = useStore((s) => (jam ? undefined : s.source)), lib = useLibrary(), fromName = jam ? tr("np.theJam") : sourceName(source, queue, lib, lang);
  const isRadio = useStore((s) => !jam && s.radio), title = isRadio ? tr("np.radioOf", { name: fromName ?? queue[0]?.title ?? "" }) : fromName; // as Spotify says "Next from: … Radio"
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
      <button onClick={() => toSong(i)} aria-label={tr("np.playSong", { title: t.title })} className="hit" />
      <div className="pointer-events-none relative shrink-0 rounded-md">
        <img src={art(t.thumb, room ? 120 : 96)} alt="" loading="lazy" className={`${room ? "size-14 rounded-lg" : "size-12 rounded-md"} bg-disc object-cover`} />
        <CoverPlay />
        {t.rec && (
          <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-accent text-paper ring-2 ring-paper">
            <Sparkle size={11} aria-label={tr("social.recommended")} className="fill-current" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className={`truncate font-semibold ${room ? "text-[16px]" : "text-sm"} ${i === index ? "text-accent" : ""}`}><SongName t={t} /></div>
        {/* Artists come first; "Recommended" gives way when the row is narrow. */}
        <div className="flex text-sm whitespace-nowrap text-muted">
          <span className="min-w-0 truncate"><Badges t={t} /><Artists list={t.artists} /></span>
          {t.rec && !jam && <span className="min-w-0 shrink-[999] truncate font-semibold text-accent">&nbsp;· {tr("social.recommended")}</span>}
        </div>
      </div>
      {/* In a Jam, who added the song: their picture, named on hover. */}
      {members && t.by && <img src={avatarSrc(members.find((p) => p.user_id === t.by!.id) ?? t.by)} alt={tr("social.addedBy", { name: t.by.name })} title={tr("social.addedBy", { name: t.by.name })} className={`jam-by relative shrink-0 rounded-full bg-ink/[0.06] object-cover ${room ? "size-7" : "size-6"}`} />}
      {/* The room is wide: album and length get columns, as in a playlist. */}
      {room && <div className="hidden w-[32%] shrink-0 truncate text-sm text-muted @2xl/q:block">{t.album}</div>}
      {room && <div className="hidden w-12 shrink-0 text-right text-sm text-muted tabular-nums @lg/q:block">{t.duration}</div>}
      {/* Only laid out on hover or focus, so at rest the title runs to the row's end. */}
      {i !== index && (
        <div className="hidden shrink-0 items-center gap-3 group-focus-within:flex group-hover:flex">
          <button onClick={() => removeAt(i)} aria-label={tr("core.removeFromQueueTitle", { title: t.title })} className="press relative grid size-7 place-items-center rounded-full text-muted hover:text-ink">
            <X size={16} />
          </button>
          <GripVertical size={16} aria-hidden className="relative -mr-1.5 shrink-0 cursor-grab text-muted" />
        </div>
      )}
    </li>
  );
  // Clear sits by the first heading of what's next, as on Spotify (the full screen queue has its own).
  const clear = !room && !jam && index + 1 < queue.length && <button onClick={clearQueue} className="press ml-auto shrink-0 pl-3 text-[13px] font-semibold text-muted hover:text-ink hover:underline">{tr("common.clear")}</button>;
  const heading = room ? "px-3 pt-7 pb-2 text-lg font-bold tracking-tight" : "px-3 pt-5 pb-1.5 text-sm font-bold";
  return (
    <>
      {/* The last few songs already played sit above Now Playing, in view (Recently Played has the rest). */}
      {!room && played.length > 0 && (
        <>
          <h3 className={heading}>{tr("core.played")}</h3>
          <ol className="opacity-60 hover:opacity-100">{played.slice(-5).map(([t, i]) => row(t, i))}</ol>
        </>
      )}
      {!room && <h3 className={heading}>{tr("app.nowPlaying")}</h3>}
      {!room && (queue[index] ? <ol>{row(queue[index], index)}</ol> : <p className="px-3 text-sm text-muted">{tr("np.nothingPlayingDot")}</p>)}
      {lead && (
        <div onContextMenu={(e) => (e.preventDefault(), trackMenu(lead, jam ? undefined : { queue: index + 1 }))} style={hue ? { backgroundImage: `linear-gradient(110deg, color-mix(in oklab, ${hue} 75%, transparent), transparent 90%)` } : undefined} className="np-next group relative mt-6 flex items-center gap-5 rounded-[24px] bg-white/10 p-3 pr-5 transition-colors duration-150 hover:bg-white/15">
          <button onClick={() => toSong(index + 1)} aria-label={tr("np.playSong", { title: lead.title })} className="hit" />
          <div className="pointer-events-none relative shrink-0 rounded-xl">
            <img src={art(lead.thumb, 240)} alt="" className="size-24 rounded-xl bg-disc object-cover shadow-[0_14px_28px_-14px_rgb(0_0_0/0.7)]" />
            <CoverPlay />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold tracking-[0.08em] text-white/70 uppercase">{tr("common.next")}</div>
            <div className="mt-1 truncate text-[clamp(20px,1.8vw,26px)] leading-tight font-extrabold tracking-[-0.025em]"><SongName t={lead} /></div>
            <div className="mt-0.5 truncate text-[15px] text-muted"><Badges t={lead} /><Artists list={lead.artists} /></div>
          </div>
        </div>
      )}
      {m.length > 0 && (
        <>
          <h3 className={`${heading} flex items-baseline`}>{tr("np.nextInQueue")}{clear}</h3>
          <ol>{m.map((t, i) => row(t, index + 1 + mine.length - m.length + i))}</ol>
        </>
      )}
      {(n.length > 0 || (!a.length && !lead && !room)) && <h3 className={`${heading} flex items-baseline text-pretty`}>{title && n.length ? (source?.startsWith("radio:") ? <button onClick={() => open({ name: "radio", id: source })} className="hover:underline">{tr("core.nextFrom", { title })}</button> : source?.startsWith("thisis:") ? <button onClick={() => open({ name: "thisis", id: source, by: thisIsNames[source] })} className="hover:underline">{tr("core.nextFrom", { title })}</button> : source?.startsWith("featuring:") ? <button onClick={() => open({ name: "featuring", id: source, by: featuringNames[source] })} className="hover:underline">{tr("core.nextFrom", { title })}</button> : source?.startsWith("nonstop:") ? <button onClick={() => open({ name: "station", id: source.slice(8) })} className="hover:underline">{tr("core.nextFrom", { title })}</button> : tr("core.nextFrom", { title })) : tr("core.nextUp")}{!m.length && clear}</h3>}
      {/* The next hundred, so a queue of thousands opens at once. */}
      {n.length ? <ol>{n.slice(0, 100).map((t, i) => row(t, index + 1 + added + next.length - n.length + i))}</ol> : !a.length && !room && <p className={`px-3 text-muted ${room ? "" : "text-sm"}`}>{ends}</p>}
      {next.length > 100 && <p className="px-3 pt-2 text-sm text-muted">{tr("core.moreSongs", { songs: count(next.length - 100, lang) })}</p>}
      {/* In the room, Autoplay is a card with its switch, saying what happens when the queue ends. */}
      {room && !isRadio && !source?.startsWith("nonstop:") && !jam && (
        <div className="np-auto mt-8 flex items-center gap-4 rounded-2xl bg-white/10 px-4 py-3.5">
          <Endless size={20} aria-hidden className="shrink-0 text-white/80" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{tr("core.keepPlayingSimilar")}</div>
            <div className="truncate text-sm text-muted">{repeat !== "off" ? tr("core.offWhileRepeat") : a.length ? tr("core.similarAfterQueue") : ends}</div>
          </div>
          <Switch label={tr("core.autoplay")} on={autoplay} onChange={(autoplay) => useSettings.setState({ autoplay })} />
        </div>
      )}
      {a.length > 0 && next.length <= 100 && (
        <>
          {!room && <h3 className={`${heading} flex items-baseline gap-2`}>{tr("core.autoplay")}<span className="text-xs font-medium text-muted">{tr("core.similarAfterQueue")}</span></h3>}
          <ol className={room ? "mt-2" : ""}>{a.slice(0, 100 - next.length).map((t, i) => row(t, index + 1 + added + next.length + auto.length - a.length + i))}</ol>
        </>
      )}
      {/* Autoplay finds its songs ten before the end (store.ts fillSoon); while it looks, its heading says so. */}
      {!room && !a.length && n.length > 0 && autoplay && !isRadio && !source?.startsWith("nonstop:") && more === "finding" && <h3 className={`${heading} flex items-baseline gap-2`}>{tr("core.autoplay")}<span className="text-xs font-medium text-muted">{tr("core.queueEndFinding")}</span></h3>}
      {/* Repeat All: where the list goes round, and the songs it starts over with. */}
      {repeat === "all" && index > 0 && next.length + auto.length < 100 && (
        <>
          <h3 className={`${heading} flex items-center gap-2 text-muted`}><RotateCw size={14} aria-hidden />{tr("core.playingAgain")}</h3>
          <ol className="opacity-60 hover:opacity-100">{queue.slice(0, Math.min(index, 100 - next.length - auto.length)).map((t, i) => row(t, i))}</ol>
        </>
      )}
    </>
  );
}
// Recently Played: the last 50 songs you played (store.ts useHistory), newest first, as Spotify's tab beside the queue. A click plays from that song on.
function RecentSongs() {
  const tr = useT();
  const recent = useHistory((s) => s.recent), playing = useStore((s) => s.queue[s.index]?.id);
  if (!recent.length) return <p className="px-3 pt-5 text-sm text-muted">{tr("core.recentSongsEmpty")}</p>;
  return (
    <ol className="pt-2">
      {recent.map((t, i) => (
        <li key={t.id} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))} aria-current={t.id === playing || undefined} className="group relative flex items-center gap-3 rounded-lg px-3 py-1.5 [contain-intrinsic-size:auto_56px] [content-visibility:auto] hover:bg-ink/[0.04]">
          <button onClick={() => play(recent, i, "recent")} aria-label={tr("np.playSong", { title: t.title })} className="hit" />
          <div className="pointer-events-none relative shrink-0 rounded-md"><img src={art(t.thumb, 96)} alt="" loading="lazy" className="size-12 rounded-md bg-disc object-cover" /><CoverPlay /></div>
          <div className="min-w-0 flex-1">
            <div className={`truncate text-sm font-semibold ${t.id === playing ? "text-accent" : ""}`}><SongName t={t} /></div>
            <div className="truncate text-sm text-muted"><Badges t={t} /><Artists list={t.artists} /></div>
          </div>
        </li>
      ))}
    </ol>
  );
}
// Now Playing lives with the lyrics code (nowPlaying.tsx), loaded the first time it opens.
const NowPanel = lazy(() => import("./nowPlaying").then((m) => ({ default: m.NowPanel })));
export function QueuePanel() {
  const tr = useT(), lang = useLang();
  const width = useSettings((s) => s.queueWidth), ns = useSettings((s) => s.look) === "nonchalant", panel = useSettings((s) => s.panel);

  const [resizing, setResizing] = useState(false), live = useRef(0);
  const [shortRecent, setShortRecent] = useState(false), tabsRef = useRef<HTMLDivElement>(null), fullRef = useRef<HTMLSpanElement>(null);
  const showTabs = panel !== "now" && panel !== "sound";
  // Shorten "Recently Played" to "Recents" whenever the panel is too narrow to show both tabs in full.
  useLayoutEffect(() => {
    const bar = tabsRef.current, full = fullRef.current;
    if (!showTabs || !bar || !full) return;
    const fit = () => {
      const first = bar.firstElementChild as HTMLElement | null;
      const gap = parseFloat(getComputedStyle(bar).columnGap) || 0;
      const needed = (first?.getBoundingClientRect().width ?? 0) + gap + full.getBoundingClientRect().width;
      setShortRecent(needed > bar.clientWidth - 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(bar);
    ro.observe(full);
    return () => ro.disconnect();
  }, [ns, showTabs, lang]);
  const sizing = (on: boolean) => (setResizing(on), (document.documentElement.style.cursor = on ? "col-resize" : ""), document.documentElement.classList.toggle("resizing", on));

  return (
    <aside aria-label={tr(panel === "now" ? "app.nowPlaying" : panel === "sound" ? "app.panelSound" : "app.queue")} data-liquid="1" style={{ width }} className={`relative flex shrink-0 flex-col max-md:fixed max-md:inset-0 max-md:z-45 max-md:!w-full max-md:!max-w-none max-md:rounded-none max-md:pt-[var(--sat)] max-md:pb-[var(--sab)] ${ns ? "rounded-(--frame) bg-(--rail) ns-queue" : "bg-transparent max-md:bg-paper"}`}>{/* Nonchalant: the sidebar's look (index.css .ns-queue) */}
      {/* Drag its left edge to resize, like the sidebar (App.tsx); arrows work too. */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={tr("core.resizeQueue")}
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
        className={`absolute inset-y-0 ${ns ? "-left-2 z-10" : "-left-1 z-30"} w-2 cursor-col-resize outline-none before:absolute before:inset-y-6 before:left-[3px] before:w-0.5 before:rounded-full before:bg-accent before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100 max-md:hidden ${resizing ? "before:opacity-100" : "before:opacity-0"}`}
      />
      {panel === "now" ? <Suspense fallback={null}><NowPanel /></Suspense> : panel === "sound" ? <SoundSide /> : <>
      {/* Spotify's two tabs: the queue, and the songs you played last (History's). */}
      <div className="flex items-center gap-2 px-5 pt-4">
        <div ref={tabsRef} role="tablist" aria-label={tr("app.queue")} className="relative flex min-w-0 flex-1 items-baseline gap-3.5">
          {(["queue", "recent"] as const).map((name) => {
            const on = (name === "queue") === (panel !== "recent");
            const full = tr(name === "queue" ? "app.queue" : "core.recentlyPlayed");
            const label = name === "recent" && shortRecent ? tr("core.sortRecents") : full;
            return (
              <button key={name} role="tab" aria-selected={on} title={name === "recent" && shortRecent ? full : undefined} onClick={() => useSettings.setState({ panel: name === "queue" ? undefined : "recent" })} className={`press text-[16px] font-bold tracking-tight whitespace-nowrap transition-colors ${name === "queue" ? "shrink-0" : "min-w-0 truncate"} ${on ? "text-ink" : "text-muted hover:text-ink"}`}>
                {label}
              </button>
            );
          })}
          <span ref={fullRef} aria-hidden className="queue-tab-probe pointer-events-none invisible absolute text-[16px] font-bold tracking-tight whitespace-nowrap">{tr("core.recentlyPlayed")}</span>
        </div>
        <button onClick={() => useSettings.setState({ queue: false })} aria-label={tr("core.closeQueue")} className="press -mr-2 grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
          <X size={18} />
        </button>
      </div>
      <div className={`min-h-0 flex-1 overflow-y-auto px-2 pb-4 ${ns ? "rounded-b-2xl" : ""}`}>
        {panel === "recent" ? <RecentSongs /> : <QueueSongs />}
      </div>
      </>}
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
type TrackListProps = { tracks: Track[]; numbered?: boolean; plain?: boolean; playlist?: string; from?: string; origin?: number[]; onMove?: (from: number[], to: number) => void; times?: number[]; added?: boolean; header?: boolean; noAlbum?: boolean; exact?: boolean; showSource?: boolean; lyricMatches?: Map<string, string>; onPlay?: (i: number) => void; order?: TrackSort; onOrder?: (o: TrackSort) => void };
 // order, onOrder: the headers sort the list
// Every list with a header is numbered and sorts from it, as Spotify's. A page that keeps its order (a
// playlist's) passes order and onOrder; any other list sorts here while it's open, and plays in that order.
export function TrackList(p: TrackListProps) {
  const swaps = useSwaps(), shown = useMemo(() => p.tracks.map((t) => shownAs(t, swaps[t.id])), [p.tracks, swaps]);
  p = { ...p, tracks: shown }; // a video shows as its song, as the player does
  const [own, setOwn] = useState<TrackSort>("custom");
  const header = p.header ?? true, order = p.onOrder ? (p.order ?? "custom") : own, onOrder = p.onOrder ?? (header ? setOwn : undefined);
  if (p.onOrder || order === "custom") return <TrackRows {...p} numbered={p.numbered ?? header} order={order} onOrder={onOrder} />;
  const rows = sorted(p.tracks, order), tracks = rows.map((r) => r.t);
  return <TrackRows {...p} numbered={p.numbered ?? header} tracks={tracks} origin={rows.map((r) => p.origin?.[r.i] ?? r.i)} times={p.times && rows.map((r) => p.times![r.i])} onMove={undefined} onPlay={(i) => play(tracks, i, p.from)} order={order} onOrder={onOrder} />;
}
export function visibleTrackRange(total: number, top: number, viewHeight: number, rowHeight: number): [number, number] {
  if (total <= 60 || rowHeight <= 0) return [0, total];
  const first = Math.max(0, Math.floor(-top / rowHeight));
  const last = Math.max(0, Math.ceil((viewHeight - top) / rowHeight));
  const a = Math.min(total, Math.max(0, Math.floor((first - 20) / 10) * 10));
  const b = Math.min(total, Math.ceil((last + 20) / 10) * 10);
  return [a, Math.max(a, b)];
}
function TrackRows({ tracks, numbered, plain, playlist, from, origin, onMove, times, added, header = true, noAlbum, exact, showSource, lyricMatches, order, onOrder, onPlay = (i) => play(tracks, i, from) }: TrackListProps) {
  const tr = useT(), lang = useLang();
  const current = useStore((s) => s.queue[s.index]), on = (t: Track) => !!current && (exact ? current.id === t.id : sameSong(current, t));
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
      const [a, b] = visibleTrackRange(now.current.length, top, page.clientHeight, rowH.current);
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
      if (!list.current?.offsetParent || e.pointerType === "touch") return; // a finger scrolls, it doesn't draw a box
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
    addEventListener("pointerup", up), addEventListener("pointercancel", up), addEventListener("pointermove", sweep), addEventListener("pointerdown", away), document.addEventListener("keydown", keys); // before App's shortcuts (on window), so ↑ ↓ move a selection
    return () => (removeEventListener("pointerup", up), removeEventListener("pointercancel", up), removeEventListener("pointermove", sweep), removeEventListener("pointerdown", away), document.removeEventListener("keydown", keys));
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
    const done = (e: PointerEvent) => (cancelAnimationFrame(frame), move(e), removeEventListener("pointermove", move), removeEventListener("pointerup", done), removeEventListener("pointercancel", done), document.documentElement.classList.remove("select-none"), setBoxing(false));
    addEventListener("pointermove", move), addEventListener("pointerup", done), addEventListener("pointercancel", done);
    document.documentElement.classList.add("select-none");
    setBoxing(true), setSel(new Set(add)), (frame = requestAnimationFrame(step));
  };
  const pick = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0 || e.pointerType === "touch") return; // a tap plays (the row's button), it doesn't select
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
  // A finger held on a row opens its menu, as in Spotify and Mixtape on a phone (iOS sends no contextmenu); the tap it ends in is swallowed.
  const hold = useRef<{ t: number; x: number; y: number; fired?: boolean }>(undefined);
  const holdStart = (e: React.PointerEvent, i: number) => {
    clearTimeout(hold.current?.t);
    const x = e.clientX, y = e.clientY;
    hold.current = e.pointerType === "touch" ? { x, y, t: window.setTimeout(() => { hold.current!.fired = true; navigator.vibrate?.(8); pointer = [x, y]; menu(i); }, 450) } : undefined;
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
  const len = tracks.length;
  const s = len <= 60 ? 0 : Math.min(start, len);
  const e = len <= 60 ? len : Math.min(Math.max(s, stop), len);
  return (
    <>
      {header && <TrackHeader grid={grid} num={!!num} flex={flex} played={!!times} order={order} onOrder={onOrder} />}
      {boxing && createPortal(<div ref={box} className="pointer-events-none fixed z-50 rounded-[3px] border border-ink/25 bg-ink/[0.08]" />, document.body)}
      <ol ref={list} data-rows role="listbox" aria-multiselectable aria-label={tr("common.songs")} onPointerEnter={() => (hot.current = true)} onPointerLeave={() => (hot.current = false)} style={{ paddingTop: s * rowH.current, paddingBottom: Math.max(0, len - e) * rowH.current }} className="select-none">
        {tracks.slice(s, e).map((t, k) => {
          const i = s + k, off = skipped(t);
          const dim = off || unavailable(t);
          return (
            <li
              key={t.id + i}
              // Not mid-sweep: the row a press just picked would start a move in place of the sweep.
              draggable={!!onMove && sel.has(i) && !sweeping}
              onPointerDown={(e) => (holdStart(e, i), pick(e, i))}
              onPointerMove={(e) => hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 8 && clearTimeout(hold.current.t)}
              onPointerUp={() => clearTimeout(hold.current?.t)}
              onPointerCancel={() => clearTimeout(hold.current?.t)}
              onClickCapture={(e) => hold.current?.fired && (e.stopPropagation(), e.preventDefault(), (hold.current = undefined))}
              {...warmSong(t)}
              onClick={(e) => e.detail === 1 && held.current === i && setSel(new Set([i]))}
              data-i={i}
              onDragStart={(e) => ((e.dataTransfer.effectAllowed = "move"), setDrag(i))}
              onDragOver={(e) => drag !== undefined && (e.preventDefault(), setOver(i))}
              // Cleared here too: the move re-keys the rows, so dragend never reaches the moved one.
              onDrop={() => (drag !== undefined && !sel.has(i) && onMove?.(sel.has(drag) ? [...sel].sort((a, b) => a - b) : [drag], i), setDrag(undefined), setOver(undefined))}
              onDragEnd={() => (setDrag(undefined), setOver(undefined))}
              onContextMenu={(e) => { e.preventDefault(); if (hold.current?.fired) return; clearTimeout(hold.current?.t); if (hold.current) hold.current.fired = true; menu(i); }}
              role="option"
              aria-selected={sel.has(i)}
              style={grid}
              // A phone gets Spotify's row: the cover, the name the whole width, and ⋯ (index.css hides the columns).
              className={`group relative grid min-h-12 items-center gap-4 rounded-lg px-3 py-1 transition-colors [-webkit-touch-callout:none] max-md:min-h-14 max-md:grid-cols-[minmax(0,1fr)_36px]! max-md:gap-2 max-md:pr-0 max-md:pl-2 ${sel.has(i) ? "bg-ink/[0.12]" : "hover:bg-ink/[0.06]"} ${drag === i ? "opacity-40" : ""} ${
                over === i && drag !== undefined && drag !== i ? (drag > i ? "shadow-[inset_0_2px_var(--color-accent)]" : "shadow-[inset_0_-2px_var(--color-accent)]") : ""
              }`}
            >
              <button onClick={(e) => (e.detail === 0 || matchMedia("(hover: none)").matches) && onPlay(i)} onDoubleClick={() => onPlay(i)} aria-label={tr("np.playSong", { title: t.title })} tabIndex={i === tab ? 0 : -1} className="hit" />
              {num && <span className="track-num max-md:hidden!">{on(t) ? <RowEq /> : i + 1}</span>}
              <div className="@container flex min-w-0 items-center gap-3">
                {!plain && (
                  <button onPointerDown={(e) => e.stopPropagation()} onClick={() => onPlay(i)} tabIndex={-1} aria-label={tr("np.playSong", { title: t.title })} className="relative shrink-0 rounded">
                    <img src={art(t.thumb, 96)} alt="" loading="lazy" draggable={false} className={`size-10 rounded bg-disc object-cover max-md:size-12 ${dim ? "opacity-40" : ""}`} />
                    <CoverPlay />
                  </button>
                )}
                <div className={`min-w-0 ${dim ? "opacity-45" : ""}`}>
                  <div className={`truncate font-semibold ${on(t) ? "text-accent" : ""}`}>
                    {off && <EyeOff size={14} aria-label={tr("core.hidden")} className="mr-1.5 inline -translate-y-px text-muted" />}
                    <SongName t={t} tab={-1} />
                  </div>
                  <div className="sys truncate text-[13px] font-medium text-ink/70">
                    {t.rec && <Sparkle size={14} aria-label={tr("social.recommended")} className="mr-1.5 inline -translate-y-px fill-accent text-accent drop-shadow-[0_0_4px_var(--color-accent)]" />}
                    {lyricMatches?.has(t.id) && (
                      <span title={lyricMatches.get(t.id) || undefined} className="mr-1.5 inline-flex items-center rounded-full bg-ink/[0.09] px-2 py-px align-middle text-[11px] font-semibold text-ink/80">
                        {tr("core.lyricsMatch")}
                      </span>
                    )}
                    {showSource && isSoundCloud(t.id) && (
                      <span className="mr-1.5 inline-flex items-center rounded-full bg-ink/[0.08] px-1.5 py-px align-middle text-[10px] font-semibold text-muted">
                        SoundCloud
                      </span>
                    )}
                    <Badges t={t} />
                    <Artists list={t.artists} tab={-1} />
                  </div>
                </div>
                {gone(t) && <Unavailable />}
              </div>
              {album && (
                <div className={`min-w-0 truncate text-[13px] text-muted max-md:hidden ${dim ? "opacity-45" : ""}`}>
                  {t.album && <button onClick={() => goToAlbum(t)} tabIndex={-1} title={t.album} className="relative max-w-full truncate text-left hover:text-ink hover:underline">{t.album}</button>}
                </div>
              )}
              {added && <div className="min-w-0 truncate text-[13px] text-muted max-md:hidden">{t.at && t.at > 1e11 ? ago(t.at, lang) : ""}</div>}
              <span className="contents max-md:hidden"><LikeButton track={t} hover tab={-1} /></span>
              <div className="flex justify-end text-[13px] text-muted tabular-nums max-md:hidden">{on(t) && !num ? <RowEq /> : times ? fmtDate(times[i], { hour: "numeric", minute: "2-digit" }, lang) : t.duration}</div>
              <button onPointerDown={(e) => e.stopPropagation()} onClick={() => menu(i)} tabIndex={-1} aria-label={tr("core.moreForTitle", { title: t.title })} aria-haspopup="menu" className="press relative grid size-9 place-items-center rounded-full text-muted md:hidden"><Ellipsis size={20} /></button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
const COLUMN_NAME_KEYS: readonly PlainKey[] = ["dialogs.fieldTitle", "dialogs.fieldAlbum", "core.dateAdded"];
const COLUMN_KEYS: SortKey[] = ["title", "album", "added"];
// The header over a list's columns, the same grid as its rows. Dragging a divider moves width between the
// two columns beside it; arrows do it from the keyboard.
function TrackHeader({ grid, num, flex, played, order = "custom", onOrder }: { grid: CSSProperties; num: boolean; flex: number[]; played: boolean; order?: TrackSort; onOrder?: (o: TrackSort) => void }) {
  const tr = useT();
  const row = useRef<HTMLDivElement>(null);
  const shares = useSettings((s) => s.trackCols);
  const resizing = useRef<{ x: number; cols: [number, number, number]; per: number }>(undefined);
  useEffect(() => () => { if (resizing.current) document.documentElement.style.cursor = ""; }, []);
  const move = (left: number, right: number, by: number) => {
    if (!Number.isFinite(by)) return;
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
        aria-label={tr("core.resizeColumns", { left: tr(COLUMN_NAME_KEYS[left]), right: tr(COLUMN_NAME_KEYS[right]) })}
        // The left column's share of the two, in percent.
        aria-valuenow={Math.round((shares[left] / (shares[left] + shares[right])) * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0 || !row.current) return;
          const cols = useSettings.getState().trackCols;
          // How wide one share is: the row less its fixed columns, padding and gaps, over the shares shown.
          const fixed = (num ? 28 : 0) + 32 + 56 + 24 + 16 * (flex.length + (num ? 2 : 1));
          const span = flex.reduce((n, c) => n + cols[c], 0);
          const per = span > 0 ? (row.current.clientWidth - fixed) / span : 0;
          if (!(per > 0 && Number.isFinite(per))) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          resizing.current = { x: e.clientX, cols, per };
          document.documentElement.style.cursor = "col-resize";
        }}
        onPointerMove={(e) => resizing.current && resizing.current.per > 0 && Number.isFinite(resizing.current.per) && move(left, right, (e.clientX - resizing.current.x) / resizing.current.per)}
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
      <button onClick={() => onOrder(nextOrder(order, key))} aria-label={tr("core.sortBy", { label: typeof label === "string" && label !== "#" ? label : tr(key === "custom" ? "core.customOrder" : "core.length") })} className={`flex min-w-0 items-center gap-1 hover:text-ink ${align} ${on ? "text-ink" : ""}`}>
        <span className="truncate">{label}</span>
        {on && <Arrow size={14} strokeWidth={2.6} className="shrink-0 text-accent" />}
      </button>
    );
  };
  return (
    <div ref={row} style={grid} className="mb-2 grid h-9 items-center gap-4 px-3 text-xs font-semibold text-muted select-none max-md:hidden">
      {num && head("custom", "#", "justify-end")}
      {flex.map((c, k) => (
        <div key={c} className="relative min-w-0">
          {k > 0 && divider(k)}
          {head(COLUMN_KEYS[c], tr(COLUMN_NAME_KEYS[c]))}
        </div>
      ))}
      <span />
      {played ? <span className="text-right">{tr("core.played")}</span> : head("duration", <Clock3 size={15} aria-label={tr("core.length")} />, "justify-end")}
    </div>
  );
}
const rtfCache: Partial<Record<Lang, Intl.RelativeTimeFormat>> = {};
const getRtf = (lang: Lang = getLang()) => (rtfCache[lang] ??= new Intl.RelativeTimeFormat(lang, { numeric: "always" }));
// When a song was added: how long ago this week, the date before that.
export function ago(at: number, lang: Lang = getLang()) {
  const s = (Date.now() - at) / 1000;
  const n = (x: number, unit: Intl.RelativeTimeFormatUnit) => getRtf(lang).format(-Math.floor(x), unit);
  if (s < 60) return tLang(lang, "core.justNow");
  if (s < 3600) return n(s / 60, "minute");
  if (s < 86_400) return n(s / 3600, "hour");
  if (s < 7 * 86_400) return n(s / 86_400, "day");
  return fmtDate(at, { day: "numeric", month: "short", year: "numeric" }, lang);
}
// Whether a song's title can lead to an album: a local file only with an album tag.
export const hasAlbum = (t: Track) => !!(t.album || t.albumId || !t.file);
// An album's page. A song kept without the link to it looks it up by name and artist, then keeps the link.
export function goToAlbum(t: Track) {
  const here = useStore.getState().stack.at(-1);
  if (t.albumId) return here?.name === "collection" && here.id === t.albumId && !useStore.getState().sheet ? undefined : open({ name: "collection", id: t.albumId }); // already on it
  if (!hasAlbum(t)) return;
  const artist = t.artists[0]?.name ?? "";
  // Failing that (or with no album named, as on a song from a video), the album of the same song (a file's tag may name a slowed version's own "album").
  (t.album ? albumByName(t.album, artist) : Promise.resolve(undefined)).then((id) => id ?? albumBySong(t.title, artist, parseSecs(t.duration))).then(
    (id) => (id ? (keepAlbum(t, id), open({ name: "collection", id })) : notify({ text: tx("core.noPageForAlbum"), detail: t.album ?? t.title })),
    () => notify({ text: tx("core.couldntFindAlbum"), detail: t.album ?? t.title }),
  );
}
// A file keeps the link in its edit, since its row is made afresh from that.
function keepAlbum(t: Track, albumId: string) {
  patch(t.id, { albumId });
  const e = t.file && useLocal.getState().edits[t.file];
  if (e) useLocal.setState((s) => ({ edits: { ...s.edits, [t.file!]: { ...e, albumId } } }));
}
// One clean Heart everywhere: 1-click Like/Unlike, Option-click to open the Saved In playlist checklist.
export function LikeButton({ track, hover, tab }: { track: Track; hover?: boolean; tab?: number }) {
  const tr = useT();
  const liked = useLibrary((s) => !!likedAs(track, s.liked));
  const label = tr(liked ? "core.unlikeTitle" : "core.likeTitle", { title: track.title });
  return (
    <button
      onClick={(e) => (e.altKey ? savedIn(track) : toggleLike(track))}
      tabIndex={tab}
      aria-label={label}
      title={label}
      aria-pressed={liked}
      className={`press relative grid size-8 place-items-center rounded-full text-muted hover:text-ink ${hover && !liked ? "opacity-0 group-hover:opacity-100 focus-visible:opacity-100" : ""}`}
    >
      <Heart size={18} className={liked ? "fill-accent text-accent" : ""} />
    </button>
  );
}
// Spotify's saved mark: a small accent disc with a check.
const Tick = () => <span className="grid size-[18px] place-items-center rounded-full bg-accent text-paper"><Check size={12} strokeWidth={3.5} /></span>;
const savedIn = (track: Track) => useStore.setState({ dialog: { kind: "saved", track }, toast: undefined });
// Where a song is saved (Mixtape's Saved In, Spotify's Add to Playlist): what holds it, ticked, then every
// other playlist. Ticks wait for Done; Cancel, Escape or a click outside drop them. Rows stay where they
// opened, so they don't jump. Docks bottom-left over the sidebar, above the player bar, at one height.
export function SavedIn({ d: { track: t } }: { d: Extract<Dialog, { kind: "saved" }> }) {
  const tr = useT(), lang = useLang();
  const liked = useLibrary((s) => !!likedAs(t, s.liked));
  const playlists = useLibrary((s) => s.playlists);
  const ns = useSettings((s) => s.look) === "nonchalant"; // in the queue's language (index.css .ns-saved)
  const holds = (p: { tracks: Track[] }) => p.tracks.some((x) => sameSong(x, t));
  const [first, setFirst] = useState(() => new Set([...(liked ? ["liked"] : []), ...playlists.filter(holds).map((p) => p.id)]));
  const [picked, setPicked] = useState(first);
  const pick = (id: string) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const done = () => { if (picked.has("liked") !== liked) toggleLike(t); playlists.forEach((p) => !p.made && !p.saved && picked.has(p.id) !== holds(p) && flip(p)); closeDialog(); };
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
  const likedTitle = tr("welcome.likedSongs");
  const likedRow = (found(likedTitle) || found("Liked Songs")) && row("liked", <PlaylistCover id="liked" tracks={[]} />, likedTitle, count(useLibrary.getState().liked.length, lang), picked.has("liked"), () => pick("liked"));
  const list = (ps: typeof playlists) => ps.map((p) => row(p.id, <PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} />, p.name, count(p.tracks.length, lang), picked.has(p.id), () => pick(p.id)));
  const head = (text: string) => <li className="hd px-2 pt-3 pb-1 text-xs font-semibold text-muted">{text}</li>;
  const mine = shown.filter((p) => first.has(p.id)), rest = shown.filter((p) => !first.has(p.id));
  const readonly = playlists.filter((p) => (p.made || p.saved) && first.has(p.id) && found(p.name)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const readonlyRows = readonly.map((p) => row(p.id, <PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} />, p.name, `${tr(p.made ? "core.savedMix" : "core.savedPlaylist")} · ${count(p.tracks.length, lang)}`, true));
  const bar = document.querySelector("[data-player]")?.getBoundingClientRect() ?? { left: 8, top: innerHeight - 84 };
  const place: CSSProperties = { left: bar.left, bottom: innerHeight - bar.top + 8, height: Math.min(520, bar.top - 16) };
  return createPortal(
    <div onPointerDown={(e) => e.target === e.currentTarget && closeDialog()} className="fixed inset-0 z-50">
      <div role="dialog" aria-label={tr("core.savedIn")} onKeyDown={(e) => e.stopPropagation()} style={place} className={`${ns ? "ns-saved" : ""} fixed flex w-[340px] animate-enter flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10`}>
        <header className="flex items-start gap-2 px-4 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-bold tracking-tight"><Label title={tr("core.savedIn")} /></h2>
            <p className="truncate text-sm text-muted">{t.title} / {t.artists.map((a) => a.name).join(", ")}</p>
          </div>
        </header>
        <div className="relative mx-4 mt-3">
          <SearchIcon size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input autoFocus data-saved-search value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("core.findPlaylist")} aria-label={tr("core.findPlaylist")} autoComplete="off" spellCheck={false} className="h-9 w-full rounded-lg bg-ink/[0.06] pr-3 pl-9 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />
        </div>
        <ul className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          <li>
            {name === undefined ? (
              <button onClick={() => setName("")} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm font-semibold hover:bg-ink/[0.05]">
                <span className="grid size-10 place-items-center rounded-md bg-ink/[0.06]"><Plus size={18} /></span> {tr("app.newPlaylist")}
              </button>
            ) : (
              <form onSubmit={(e) => (e.preventDefault(), name.trim() && create())} className="flex items-center gap-3 px-2 py-1.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-ink/[0.06]"><Plus size={18} /></span>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={() => !name.trim() && setName(undefined)} placeholder={tr("dialogs.spPlaylistNameAria")} aria-label={tr("core.newPlaylistNameAria")} autoComplete="off" spellCheck={false} className="h-10 min-w-0 flex-1 bg-transparent text-sm font-semibold caret-accent outline-none placeholder:font-normal placeholder:text-muted" />
                <button disabled={!name.trim()} className="press px-1 text-sm font-semibold text-accent transition-colors disabled:text-muted/50">{tr("dialogs.create")}</button>
              </form>
            )}
          </li>
          {(t.file || (first.has("liked") && likedRow) || mine.length > 0 || readonly.length > 0) && head(tr("core.savedInHeading"))}
          {t.file && row("local", <span className="grid size-full place-items-center bg-ink/[0.06]"><HardDrive size={18} /></span>, tr("welcome.localFiles"), tr("core.onThisComputer"), true)}
          {first.has("liked") && likedRow}
          {list(mine)}
          {readonlyRows}
          {((!first.has("liked") && likedRow) || rest.length > 0) && head(tr("core.recentlyUpdated"))}
          {!first.has("liked") && likedRow}
          {list(rest)}
        </ul>
        <footer className="flex justify-end gap-2 border-t border-ink/10 px-4 py-3">
          <button onClick={closeDialog} className={quiet}>{tr("common.cancel")}</button>
          <button onClick={done} className={`${btn} bg-accent text-paper`}>{tr("common.done")}</button>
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
  const tr = useT(), lang = useLang();
  const pick = (a: Album) => remember && addRecentSearch({ id: a.id, kind: "album", title: a.title, subtitle: a.by, thumb: a.thumb });
  return (
    <div className={className ?? (grid ? GRID : ROW)}>
      {items.map((a) => {
        const k = kindLabel(a.kind, lang);
        return (
          <div key={a.id} onContextMenu={(e) => (e.preventDefault(), albumMenu(a))} className={`group press relative rounded-xl text-left ${grid || className ? "" : "w-44 shrink-0"}`}>
            <button onClick={() => (pick(a), open({ name: "collection", id: a.id }))} aria-label={a.title} className="hit" />
            <div className="pointer-events-none overflow-hidden rounded-xl bg-ink/[0.06]">
              <img src={art(a.thumb, 400)} alt="" decoding="async" className="aspect-square w-full object-cover" />
            </div>
            <div className="sys pointer-events-none mt-2.5 truncate text-[16px] font-semibold tracking-[-0.01em]">{a.title}</div>
            <div className="sys truncate text-[14px] text-muted">
              {isAlbum(a.id) && a.by && !a.year ? (
                <>{k ? `${k} · ` : ""}<button onClick={(e) => (e.stopPropagation(), pick(a), open({ name: "artist", id: "", by: a.by }))} className="relative hover:text-ink hover:underline">{a.by}</button></>
              ) : [k, a.year ?? a.by].filter(Boolean).join(" · ")}
            </div>
            {/* Sits on the cover's bottom-right corner. */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 aspect-square">
              <button
                onClick={() => (pick(a), playCollection(a.id))}
                aria-label={tr("np.playSong", { title: a.title })}
                className="pointer-events-auto absolute right-2 bottom-2 grid size-11 translate-y-1 place-items-center rounded-full bg-white text-black opacity-0 shadow-lg shadow-black/25 transition-[opacity,translate,scale] duration-200 ease-(--ease-out) group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 active:scale-95"
              >
                <Play size={18} className="ml-0.5 fill-current" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
function ArtistCards({ items, grid, remember, className }: { items: SearchArtist[]; grid?: boolean; remember?: boolean; className?: string }) {
  const tr = useT();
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
          <div className="text-xs text-muted">{tr("core.kind.Artist")}</div>
        </button>
      ))}
    </div>
  );
}

import { canHaveFiles, useLocal, removeFolder, addFolder, rescanAll } from "../local";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { notify, type Playlist, restoreLibrary, type Library as LibraryData, useStore, useSettings, report, go, usePrivate, open, useOnline, useLibrary, setPublic, dropImports, canLiquid, useImports, plural, EQ_PRESETS, EQ_BANDS, spectrum, usePaused, type LyricsSource, audio, audioElements, subscribeAudio, sleepIn, canAlign, undoRun, toggleHide, toggleBlock, useRecentSearches, idbBytes, idbDelete, resetPlayer, useRecents, clearHistory, clearLibrary, resetSettings, deleteAllPlaylists, streamOf } from "../store";
import { isSoundCloud } from "../soundcloud";
import { type Track, art, useYtMusic, type YtWho, ytWho, useYtPrefs } from "../yt";
import { useMine, type Group, useTiming, songKey, nudgeLyrics, type Lyrics, useSource, peek, fromFile, pickSource, lineNow, translateTarget, removeMine, forgetLyrics } from "../lyrics";
import { Airplay, Laptop, Monitor, Speaker, type LucideIcon, UserRound, Sun, Play, SlidersHorizontal, MicVocal, ListMusic, HardDrive, Shield, Link2, Power, Command, Info, TriangleAlert, Search as SearchIcon, X, ChevronRight, History as HistoryIcon, EyeOff, Settings as SettingsIcon, LifeBuoy, MessageSquare, CloudDownload, Users, UserPlus, Radio, UserCog, LogOut, LogIn, ImagePlus, ImageOff, Pencil, Link, Cloud, UserX, Mail, KeyRound, ShieldCheck, Globe, AtSign, Heart, Disc3, Clock, Import, Ear, WandSparkles, ZoomIn, ArrowUpRight, AudioLines, Split, RefreshCw, Check, SkipBack, Pause, SkipForward, Wifi, BatteryFull, AudioWaveform, Timer, Infinity as Endless, ListRestart, ListX, Headphones, Bell, Gauge, MousePointer2, SlidersVertical, Sparkles, PanelBottom, Sparkle, Wind, Quote, Languages, ArrowDownToLine, ListVideo, FileSpreadsheet, Download, Upload, Ban, Trash2, CircleArrowDown, Folder as FolderIcon, FolderOpen, CircleMinus, CirclePlus, Music, RotateCw, RotateCcw, Bug, BarChart3, PanelTopClose, Maximize2, AppWindow, CodeXml, FileText, Flag } from "lucide-react";
import { type ReactNode, createContext, useState, useRef, useEffect, useMemo, type CSSProperties, Children, useContext, useId, useLayoutEffect } from "react";
import { signOut, unsynced, useAccount, canSignIn, setProfile, profileLink, syncNow, me, changeEmail, changePassword, playlistLink, claimHandle, cleanHandle, exportAll, legal, useOwner, linkProvider, unlinkProvider } from "../account";
import { inApp } from "../http";
import { useNativeAudio } from "../nativeAudio";
import { useJam } from "../jam";
import { blockedUsers, unblockUser, type Person } from "../friends";
import { PersonAvatar } from "../social";
import { Wall } from "../wall";
import { SignIn, say, useFree } from "../signin";
import { useSpotify, whoAmI, holds, HISTORY, syncPlays, disconnect, importSpotifyData, pickSpotifyData } from "../spotify";
import { lastfmAuthFinish, lastfmSignOut, lastfmAuthStart, clearDiscordRpc, importLastfm, importListenBrainz } from "../scrobble";
import { importYouTubeMusic, pickPlaylists, importPlaylistFile } from "../import";
import { zoomStep, ZOOMS, setRecording, comboFrom, bind, showCombo, KEYS, comboOf, capsOf, resetKeys } from "../keys";
import { Mark } from "../mark";
import { createPortal } from "react-dom";
import { useOffline, downloadedSize, forgetArt, removeAllDownloads, canDownload, listTracks } from "../offline";
import { version } from "../../package.json";
import { warn, pick, type Crop, pickImage, ago, popup, Cropper, copyLink, useAsync, PlaylistCover, Picker, allowAlerts, watchReleases, count, unsave, isMac } from "./core";
import { BUDGET, usePerf, useFrames } from "../perf";
import { Avatar } from "./profile";
import { newSheet, Band } from "./dialogs";

// The file comes from anywhere, so check its shape before it replaces the library. Exports from before
// follows, folders, pins and hiding have none of them.
// The app's own picker shows only .json files; the web's file input lets anything through.
export const pickExport = (input: HTMLInputElement | null) =>
  canHaveFiles ? invoke<string[]>("pick_text_files", { title: "Restore an Export", filterName: "Mixtape Export", extensions: ["json"], multiple: false }).then(([p]) => (p ? invoke<string>("read_text", { path: p }).then((t) => restore(new File([t], p.split(/[\\/]/).pop()!))) : false)).catch(() => (notify({ text: "Couldn’t Restore", detail: "That isn’t a Mixtape library export" }), false)) : (input?.click(), Promise.resolve(false));
export async function restore(file: File) {
  const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
  const str = (x: unknown): x is string => typeof x === "string";
  const isTrack = (t: unknown): t is Track => isObj(t) && str(t.id) && str(t.title) && Array.isArray(t.artists) && t.artists.every((a) => isObj(a) && str(a.name));
  const isTracks = (x: unknown): x is Track[] => Array.isArray(x) && x.every(isTrack);
  const isIds = (x: unknown) => Array.isArray(x) && x.every((y) => isObj(y) && str(y.id));
  const isPlaylists = (x: unknown): x is Playlist[] => Array.isArray(x) && x.every((p) => isObj(p) && str(p.id) && str(p.name) && isTracks(p.tracks));
  const isFolders = (x: unknown) => x === undefined || (Array.isArray(x) && x.every((f) => isObj(f) && str(f.id) && str(f.name)));
  const isFollowed = (x: unknown) => x === undefined || (Array.isArray(x) && x.every((a) => isObj(a) && str(a.id) && str(a.name)));
  const isNames = (x: unknown) => x === undefined || (Array.isArray(x) && x.every((y) => isObj(y) && str(y.name)));
  const isKeys = (x: unknown) => x === undefined || (Array.isArray(x) && x.every(str));
  const isMine = (m: unknown): m is { title: string; artist: string; text: string; at: number } => isObj(m) && str(m.title) && str(m.artist) && str(m.text) && typeof m.at === "number" && Number.isFinite(m.at);
  try {
    // Only ever read as data (JSON.parse runs nothing, React escapes text), so the risk is size: a huge file
    // would hang the app. Real exports are a few MB even for big libraries.
    if (!/\.json$/i.test(file.name) || file.size > 50e6) throw 0;
    const raw = JSON.parse(await file.text()) as unknown;
    if (!isObj(raw)) throw 0;
    const { liked, saved, playlists, followed, folders, pinned, hidden, blocked, lyrics } = raw;
    if (!isTracks(liked) || !isIds(saved) || !isPlaylists(playlists) || !isFollowed(followed) || !isFolders(folders) || (hidden !== undefined && !isTracks(hidden)) || !isNames(blocked) || !isKeys(pinned)) throw 0;
    restoreLibrary({
      liked,
      saved: saved as LibraryData["saved"],
      playlists,
      ...(followed ? { followed: followed as LibraryData["followed"] } : {}),
      ...(folders ? { folders: folders as LibraryData["folders"] } : {}),
      ...(pinned ? { pinned: pinned as LibraryData["pinned"] } : {}),
      ...(hidden ? { hidden } : {}),
      ...(blocked ? { blocked: blocked as LibraryData["blocked"] } : {}),
    });
    // A full export (Settings → Account) has your lyrics too: added to what's here.
    if (isObj(lyrics)) {
      const entries = Object.entries(lyrics).filter(([k]) => k !== "__proto__" && k !== "constructor" && k !== "prototype");
      if (entries.every((e): e is [string, { title: string; artist: string; text: string; at: number }] => isMine(e[1]))) {
        useMine.setState((s) => ({ songs: { ...s.songs, ...Object.fromEntries(entries) } }));
      }
    }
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
export const btn = "press flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold disabled:opacity-50";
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
  const items = !find ? (
    PANES.map((p, i) => ns ? (
      <button key={p.id} onClick={() => go(p.id)} aria-current={now === p.id ? "page" : undefined} className={now === p.id ? "on" : p.id === "danger" ? "dz" : ""}><i aria-hidden>{String(i + 1).padStart(2, "0")}</i>{p.label}</button>
    ) : (
      <button key={p.id} onClick={() => go(p.id)} aria-current={now === p.id ? "page" : undefined} className={`flex h-8 w-full shrink-0 items-center gap-2.5 rounded-lg px-2 text-left text-[14px] transition-colors duration-100 max-md:w-auto max-md:px-2.5 ${now === p.id ? "bg-ink/[0.07] font-semibold" : "hover:bg-ink/[0.04]"}`}>
        {chip(p)} <span className="truncate">{p.label}</span>
      </button>
    ))
  ) : shown.length ? (
    shown.map((p) => (
      <button key={p.id} onClick={() => pick(p.id)} className="flex w-full shrink-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors duration-100 max-md:w-auto max-md:px-2.5 hover:bg-ink/[0.04]">
        {!ns && chip(p)}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px]">{p.label}</span>
          <span className="block truncate text-[11px] text-muted max-md:hidden">{p.about}</span>
        </span>
        <ChevronRight size={14} aria-hidden className="shrink-0 text-muted max-md:hidden" />
      </button>
    ))
  ) : (
    <p className="px-2 pt-2 text-[13px] text-muted">Nothing found for “{q.trim()}”.</p>
  );
  const nav = (
      <nav aria-label="Settings" className={ns ? "ns-setnav" : "flex w-[220px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-ink/[0.08] p-3 pt-16 md:@max-2xl:w-48 max-md:w-full max-md:border-r-0 max-md:border-b max-md:px-4 max-md:pt-14 max-md:pb-2.5"}>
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
        {ns ? items : <div className="flex flex-col gap-0.5 max-md:-mx-4 max-md:flex-row max-md:gap-1 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]">{items}</div>}
      </nav>
  );
  const body = (
        <Looking value={find || lit}>
          <section key={id} aria-labelledby="settings-pane" className={`sys animate-enter ${ns ? "ns-pane" : "max-w-2xl px-8 pt-8 pb-24 @max-2xl:px-6 max-md:px-4 max-md:pt-5"}`}>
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
    <div className="absolute inset-0 flex animate-enter max-md:flex-col max-md:pt-(--sat)">
      {nav}
      <div ref={page} className="min-w-0 flex-1 overflow-y-auto">{body}</div>
    </div>
  );
}
// The account card: your name and picture over a drifting wall of your own covers, like the welcome (hello.tsx).
export const card = "dark relative mb-[22px] overflow-hidden rounded-[18px] bg-[#0b0b0c] text-white [color-scheme:dark] [--color-ink:#fff] [--color-muted:rgb(255_255_255/0.55)] [--color-paper:#0b0b0c] shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)]";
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
    { text: "Support", icon: LifeBuoy, items: [{ text: "Report a Problem", icon: LifeBuoy, action: () => openLink("https://github.com/mikec-1/mixtape-desktop/issues") }, { text: "Send Feedback…", icon: MessageSquare, action: () => void import("../crash").then((c) => c.feedback()) }] },
    ...(canHaveFiles ? [{ text: "Check for Updates", icon: CloudDownload, action: () => void import("../update").then((u) => u.checkForUpdate()).then((text) => notify({ text }), () => notify({ text: "Couldn't check for updates. Try again later." })) }] : []),
  ];
  const menu = (e: React.MouseEvent<HTMLElement>) => pick(me ? [{ item: "Header", node: who, action: () => open({ name: "profile", id: me }) }, line, { text: "Friend Activity", icon: Users, checked: useSettings.getState().friends, action: () => useSettings.setState((s) => ({ friends: !s.friends, queue: false })) }, { text: "Find People…", icon: UserPlus, action: () => useStore.setState({ dialog: { kind: "people" } }) }, { text: useJam.getState().code ? "Open Jam" : "Start or Join a Jam…", icon: Radio, action: () => useStore.setState({ dialog: { kind: "jam" } }) }, line, { text: "Account", icon: UserCog, action: toAccount }, ...more(), line, { text: "Sign Out", icon: LogOut, action: leave }] : [{ text: "Sign In…", icon: LogIn, action: toAccount }, line, ...more()], e.currentTarget, true);
  // Without an account: a Sign In pill where your picture goes, as Spotify's.
  if (!me && canSignIn) return <button onClick={() => useAccount.setState({ out: true })} className={`press h-10 rounded-full bg-black/60 px-4 text-[14px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/75 ${ns ? "face" : ""}`}>Sign In</button>;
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
  const [value, setValue] = useState(""), [code, setCode] = useState<string>(), [busy, setBusy] = useState(false), [linking, setLinking] = useState<"google" | "discord">(), [error, setError] = useState("");
  const [asked, setAsked] = useState(0); // looks again after an email change, for the one waiting to be confirmed
  const { data: user } = useAsync(() => me(), [email, asked]);
  const providers = user?.app_metadata.providers ?? [];
  const identities = user?.identities ?? [];
  const password = providers.includes("email");
  const others = providers.filter((p) => p !== "email").map((p) => (p === "discord" ? "Discord" : p === "google" ? "Google" : p[0].toUpperCase() + p.slice(1)));
  const providerInfo = (p: "google" | "discord") => {
    const id = identities.find((x) => x.provider === p);
    if (!id && !providers.includes(p)) return undefined;
    const d = (id?.identity_data ?? {}) as Record<string, unknown>;
    const cc = typeof d.custom_claims === "object" && d.custom_claims ? (d.custom_claims as Record<string, unknown>) : undefined;
    const raw = cc?.global_name ?? d.full_name ?? d.name ?? d.preferred_username ?? d.user_name ?? d.email;
    return typeof raw === "string" && raw ? raw : true;
  };
  const start = (what: typeof edit) => (setEdit(what), setValue(""), setCode(undefined), setError(""));
  const run = (work: () => Promise<unknown>) => (setBusy(true), setError(""), work().catch((e) => setError(say(e))).finally(() => setBusy(false)));
  const connectProvider = (p: "google" | "discord") => {
    setLinking(p);
    void linkProvider(p)
      .then(() => setAsked((a) => a + 1))
      .catch((e) => notify({ warn: true, text: `Couldn’t connect ${p === "discord" ? "Discord" : "Google"}`, detail: say(e) }))
      .finally(() => setLinking(undefined));
  };
  const disconnectProvider = (p: "google" | "discord", label: string) => {
    warn(`Disconnect ${label}?`, "Disconnect", () => {
      setLinking(p);
      void unlinkProvider(p)
        .then(() => setAsked((a) => a + 1))
        .catch((e) => notify({ warn: true, text: `Couldn’t disconnect ${label}`, detail: say(e) }))
        .finally(() => setLinking(undefined));
    }, "You’ll still be able to sign in with your other connected methods.");
  };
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
      {([
        ["google", "Google", <svg viewBox="0 0 48 48" aria-hidden className="size-4"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" /></svg>],
        ["discord", "Discord", <svg viewBox="0 0 24 24" aria-hidden className="size-4" fill="#5865F2"><path d="M20.32 4.37a19.8 19.8 0 0 0-4.9-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.26a18.3 18.3 0 0 0-5.46 0 12.6 12.6 0 0 0-.62-1.26.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.05 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.22-2a.08.08 0 0 0-.04-.1 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.12c.13-.1.25-.19.37-.29a.08.08 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.08.08 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.1c.36.7.77 1.37 1.22 2a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.68-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z" /></svg>],
      ] as const).map(([p, label, icon]) => {
        const info = providerInfo(p);
        const canDisconnect = identities.length > 1;
        return (
          <Row
            key={p}
            lead={icon}
            label={label}
            detail={info ? <span className="flex items-center gap-1.5"><span className="size-1.5 shrink-0 rounded-full bg-[#30d158]" />{typeof info === "string" ? `Connected as ${info}` : "Connected"}</span> : `Sign in to Mixtape with your ${label} account`}
          >
            {info ? (
              canDisconnect && <button disabled={busy || !!linking} onClick={() => disconnectProvider(p, label)} className={inline}>{linking === p ? "Disconnecting…" : "Disconnect"}</button>
            ) : (
              <button disabled={busy || !!linking} onClick={() => connectProvider(p)} className={inline}>{linking === p ? (inApp ? "Finish in browser…" : "Connecting…") : "Connect"}</button>
            )}
          </Row>
        );
      })}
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
                {p.public && <span className="absolute right-1.5 bottom-1.5 grid size-5 animate-enter place-items-center rounded-full bg-accent text-paper"><Globe size={12} strokeWidth={2.5} /></span>}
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
  const detail = !changed ? (mine ? "Shows on your profile, next to your name" : "Pick one to show on your profile") : handle.length < 3 ? "At least 3 letters or numbers" : free === false ? <span className="text-tomato-ink">Someone already has that one</span> : free === true ? "It’s yours" : free === "error" ? "Couldn’t check right now" : "Checking…";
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
    <section style={{ "--b": brand } as CSSProperties} className="relative mb-3 overflow-hidden rounded-[18px] bg-[color-mix(in_oklab,var(--b)_10%,var(--color-paper))] [--color-muted:var(--set-muted)] px-6 pt-6 pb-5 shadow-[inset_0_0_0_0.5px_rgb(128_128_128/0.3)]">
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
    <section style={{ "--b": brand } as CSSProperties} className="mb-2.5 rounded-[14px] bg-[color-mix(in_oklab,var(--b)_6%,var(--color-paper))] [--color-muted:var(--set-muted)] p-4 shadow-[inset_0_0_0_0.5px_rgb(128_128_128/0.3)]">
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
  const sp = useSpotify(), ytm = useYtMusic((s) => !!(s.cookie || s.auth));
  const spOAuth = !!sp.refresh;
  const now = useStore((s) => s.queue[s.index]);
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
  useEffect(() => void (spOAuth && sp.name && sp.photo === undefined && whoAmI().catch(() => {})), [spOAuth, sp.name, sp.photo]);
  useEffect(() => { setYt(undefined); if (ytm) void ytWho().then(setYt, (e) => console.warn("ytWho:", e)); }, [ytm]);
  return (
    <>
      <h3 className="mb-2 pl-1 text-[15px] font-semibold tracking-tight">Bring Your Library</h3>
      <Service brand="#1ed760" name="Spotify" live={!!sp.name} status={spOAuth ? `Signed in as ${sp.name}` : sp.name ? "Profile linked" : "Not connected"} who={sp.name ? { name: sp.name, sub: spOAuth ? (sp.id && sp.id.length < 20 && sp.id !== sp.name ? `@${sp.id}` : "Signed in to Spotify") : sp.id ? `@${sp.id} · Public playlists` : "Spotify profile", photo: sp.photo || undefined } : undefined} brings={spOAuth ? ["Liked Songs", "Playlists", "Albums", "Artists", "Your Plays"] : ["Playlists", "Liked Songs", "Albums", "Artists"]}
        tile={<BrandTile bg="#000" fg="#1ed760" size={56}><Glyph d={SPOTIFY} className="size-9" /></BrandTile>} mark={<Glyph d={SPOTIFY} />}
        footer={spOAuth ? "Signing out stops your plays coming in on every device. Nothing changes on Spotify." : sp.name ? "Public playlists can stay in sync automatically. Use Copy & Paste or Data Export for Liked Songs and private playlists." : "Connect your Spotify profile, paste playlists, or import a Spotify data export."}
        more={spOAuth && sp.name && <Toggle icon={HistoryIcon} label="Bring Plays Into History" detail={history ? "What you play on Spotify shows up in History" : "History is off in Settings"} on={!sp.paused && holds(HISTORY, sp.scope)} onChange={(on) => void syncPlays(on).catch(report)} />}>
        {sp.name ? (
          <>
            <button onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} className={`${big} bg-[#1ed760] text-black`}><Import size={16} aria-hidden />Import Library…</button>
            <button onClick={disconnect} className={offKey}>{spOAuth ? "Sign Out" : "Disconnect"}</button>
          </>
        ) : (
          <button onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} className={`${big} bg-[#1ed760] text-black`}>Connect Spotify</button>
        )}
      </Service>
      <Service brand="#ff0000" name="YouTube Music" live={ytm} status={ytm ? "Signed in with Google" : "Not connected"} who={yt && { name: yt.name, sub: yt.email ?? yt.handle, photo: yt.photo }} brings={["Liked Songs", "Playlists"]}
        tile={<BrandTile bg="#f00" size={56}><Glyph d={YTM} className="size-14" /></BrandTile>} mark={<Glyph d={YTM} className="scale-[1.7]" />} more={<YtSwitches on={ytm} />}
        footer={ytm ? `Your sign-in stays ${inApp ? "on this computer" : "in this browser, and only passes through Mixtape on its way to YouTube"}. Disconnecting changes nothing on YouTube Music.` : "Sign in with Google to import and sync your liked songs and playlists."}>
        {ytm ? <button onClick={() => void importYouTubeMusic()} className={`${big} bg-[#f00] text-white`}><Import size={16} aria-hidden />Import Library…</button> : <button onClick={() => useStore.setState({ dialog: { kind: "youtube" } })} className={`${big} bg-[#f00] text-white`}>Connect YouTube Music</button>}
        {ytm && <button onClick={() => { const out = () => useYtMusic.setState({ cookie: undefined, auth: undefined }); warn("Disconnect YouTube Music?", "Remove Music", () => (out(), dropImports("YouTube Music")), "Mixtape forgets your sign-in on this computer. Keep what you imported, or remove the playlists and liked songs it brought.", undefined, { label: "Keep Music", then: out }); }} className={offKey}>Disconnect</button>}
      </Service>
      <h3 className="mt-8 mb-2 pl-1 text-[15px] font-semibold tracking-tight">Scrobbling and Status</h3>
      <Hookup brand="#d51007" name="Last.fm" tile={<BrandTile bg="#d51007" size={40}><Glyph d={LASTFM} className="size-6" /></BrandTile>} step={lastfmSessionKey ? "in" : lastfm.token ? "allow" : "out"}
        status={lastfmSessionKey ? `Scrobbling as ${lastfmUsername} · Connect Spotify in Last.fm settings to bring Spotify plays into History` : lastfm.error ?? (lastfm.token ? "Waiting for you to allow Mixtape on Last.fm…" : "Scrobble everything you play — or link Spotify in Last.fm to import your Spotify plays")}>
        {lastfmSessionKey ? (
          <>
            <button onClick={() => void importLastfm()} className={toPill(commit)}>Import Library…</button>
            <button onClick={lastfmSignOut} className={toPill(inline)}>Disconnect</button>
          </>
        ) : lastfm.token ? (
          <button onClick={() => setLastfm({})} className="press h-7 px-2 text-[13px] font-semibold text-muted transition-colors hover:text-ink">Cancel</button>
        ) : (
          <button onClick={() => step(lastfmAuthStart)} disabled={lastfm.busy} className={toPill(inline)}>Connect…</button>
        )}
      </Hookup>
      <Hookup brand="#353070" name="ListenBrainz" tile={<BrandTile bg="#353070" size={40}><Ear size={21} /></BrandTile>} step={listenBrainzToken ? "in" : "out"}
        status={listenBrainzToken ? "Scrobbling to ListenBrainz" : <>Paste your user token from <a href="https://listenbrainz.org/settings/" onClick={(e) => (e.preventDefault(), openLink("https://listenbrainz.org/settings/"))} className="font-semibold text-ink underline decoration-ink/30 underline-offset-2 transition-colors hover:decoration-ink">listenbrainz.org/settings</a></>}>
        {listenBrainzToken ? (
          <>
            <button onClick={() => void importListenBrainz()} className={toPill(commit)}>Import Library…</button>
            <button onClick={() => warn("Disconnect ListenBrainz?", "Disconnect", () => set({ listenBrainzToken: "" }), "Mixtape stops scrobbling there. To come back, paste your token again.")} className={toPill(inline)}>Disconnect</button>
          </>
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
const shown = "text-[13px] text-muted tabular-nums";
 // a value at the end of a row
// Settings' buttons and fields: small raised keys, white with a hairline edge and a faint shadow, sitting on the
// grey card like System Settings' and Linear's. Never an orange-tinted pill (the Design Language bans those, as
// it did on toasts). The one that commits is solid ink.
const raised = "bg-(--set-raised) shadow-[0_0_0_0.5px_rgb(128_128_128/0.4),0_1px_2px_rgb(0_0_0/0.08)]";
export const inline = `press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-semibold text-ink ${raised} transition-colors hover:bg-(--set-raised-hover) disabled:opacity-40`;
const commit = "press inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] bg-ink px-2.5 text-[13px] font-semibold text-paper transition-opacity hover:opacity-85 disabled:opacity-30";
export const field = "h-7 rounded-[7px] bg-(--set-field) px-2.5 text-[13px] shadow-[inset_0_0_0_0.5px_rgb(128_128_128/0.5)] outline-none transition-shadow placeholder:text-muted focus:shadow-[inset_0_0_0_1px_var(--color-ink),0_0_0_3px_rgb(128_128_128/0.18)]";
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
  return <Row {...row}><Picker label={row.label} value={value} options={options} onPick={onPick} className={ns ? "ns-val" : "h-7 rounded-[7px] bg-(--set-raised)! pr-1.5 pl-2.5 text-[13px]! shadow-[0_0_0_0.5px_rgb(128_128_128/0.4),0_1px_2px_rgb(0_0_0/0.08)] hover:bg-(--set-raised-hover)!"} /></Row>;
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
        <span className={`absolute right-1.5 bottom-1.5 grid size-[18px] place-items-center rounded-full shadow-sm transition-[opacity,scale] duration-150 ease-out ${ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-ink text-paper"} ${on ? "" : "scale-50 opacity-0"}`}><Check size={11} strokeWidth={3.5} /></span>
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
    <div className={`@container absolute inset-0 flex items-end justify-between p-[7%] ${ns ? "text-(--ns-preview-txt)" : "bg-paper text-ink"}`} style={ns ? { background: `radial-gradient(90% 110% at 0% 100%, color-mix(in oklab, ${a} 30%, transparent), transparent 75%), var(--ns-preview-bg)` } : { backgroundImage: `linear-gradient(color-mix(in oklab, ${a} 22%, transparent), transparent 70%)` }}>
      <span className="font-display leading-[0.8] font-extrabold" style={ns ? { fontSize: "clamp(32px, 5.2cqi, 58px)", fontStretch: "125%", letterSpacing: "-0.04em" } : { fontSize: "clamp(40px, 6.4cqi, 72px)", fontStretch: "87.5%", letterSpacing: "-0.035em" }}>
        A<span style={{ color: ns ? a : undefined }}>a</span>
      </span>
      <span className="grid aspect-square w-[16%] self-start place-items-center rounded-full" style={{ background: ns ? `linear-gradient(135deg, ${a}, ${b})` : a, color: "var(--color-paper)" }}><Play className="ml-[6%] size-[42%] fill-current" /></span>
    </div>
  );
}
// Mixtape in miniature: the rail, a playlist with its cover, bold title and Play, and the player bar.
// Its palette uses CSS variables so color-scheme repaints it across modern and legacy WebKit alike.
function Mini({ scheme, tint = "var(--color-brand)", cover = "linear-gradient(135deg, var(--color-lilac), var(--color-bubblegum))", glass }: { scheme?: "light" | "dark"; tint?: string; cover?: string; glass?: boolean | "liquid" }) {
  // Drawn the way the app draws each window (index.css html.mac.glass). Glass: the whole window frosts the desktop, the
  // sidebar and player a shade darker, the page solid. Liquid Glass: solid gaps, and the sidebar, page and player are each
  // a clear pane over the desktop, rimmed with light, the page under a veil so it stays readable.
  const liquid = glass === "liquid", rail = glass === true ? "bg-(--mini-rail)" : "";
  const lens = liquid ? "relative isolate [clip-path:inset(0_round_4px)] shadow-[inset_0_0.5px_0_rgb(255_255_255/0.75),inset_0_0_0_0.5px_rgb(255_255_255/0.2)]" : "";
  const see = liquid && <Desktop className="blur-[1.5px] saturate-[1.8] brightness-105" />;
  const dim = "rounded-full bg-(--mini-dim)", ink = "bg-(--mini-ink)";
  return (
    <div className={`${scheme === "dark" ? "scheme-dark" : scheme ? "scheme-light" : ""} absolute inset-0 isolate flex [transform:translateZ(0)] flex-col gap-[5px] p-[6px] pt-[5px] ${liquid ? "bg-(--mini-bg-liquid)" : glass ? "" : "bg-(--mini-bg)"}`}>
      {glass === true && <><Desktop /><i aria-hidden className="absolute inset-0 -z-10 bg-(--mini-glass) backdrop-blur-[6px] backdrop-saturate-150" /></>}
      <div className="flex gap-[3px] pl-[1px]">{["#ff5f57", "#febc2e", "#28c840"].map((c) => <i key={c} className="size-[4px] rounded-full" style={{ background: c }} />)}</div>
      <div className="flex min-h-0 flex-1 gap-[5px]">
        <div className={`flex w-[7%] flex-col items-center gap-[4px] pt-[2px] ${rail} ${glass ? "w-[9%] rounded-[4px] p-[2px]" : ""} ${lens}`}>{see}{[0, 1, 2].map((i) => <i key={i} className={`aspect-square w-full rounded-[2px] ${i ? "bg-(--mini-dim2)" : ink}`} />)}</div>
        <div className={`flex min-w-0 flex-1 flex-col gap-[5px] overflow-hidden rounded-[5px] p-[7px] ${liquid ? lens : "bg-(--mini-page)"}`}>
          {see}{liquid && <i aria-hidden className="absolute inset-0 -z-[5] bg-(--mini-veil)" />}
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
        <div className="flex w-[22%] flex-col gap-[3px]"><i className="h-[3px] rounded-full bg-(--mini-sub)" /><i className={`h-[3px] w-2/3 ${dim}`} /></div>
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
export function Segments<T extends string | number>({ label, value, options, onPick, square, tabs, wide }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void; square?: boolean; tabs?: boolean; wide?: boolean }) {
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
    <div ref={box} role="radiogroup" aria-label={label} className={`relative ${wide ? "flex" : "inline-flex"} shrink-0 ${r} bg-ink/[0.07] p-0.5`}>
      {thumb && <span aria-hidden className={`absolute inset-y-0.5 left-0 ${ri} bg-[light-dark(#fff,rgb(255_255_255/0.16))] shadow-[0_1px_2px_rgb(0_0_0/0.12)] transition-[translate,width] duration-200 ease-out`} style={{ translate: `${thumb.x}px`, width: thumb.w }} />}
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onPick(v)} className={`relative h-6 ${wide ? "flex-1" : ""} ${ri} px-3 text-[13px] font-semibold transition-colors ${value === v ? "" : "text-muted hover:text-ink"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}
export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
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
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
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
      onWheel={(e) => {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !e.deltaX) return;
        glide(at + e.deltaX / gap);
        clearTimeout(idle.current);
        idle.current = setTimeout(() => (lazy && put(pos.current), setDrag(undefined)), 160);
      }}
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
  const paused = usePaused();
  const box = useRef<HTMLDivElement>(null), glow = useRef<(HTMLElement | null)[]>([]), last = useRef<number>(undefined), [held, setHeld] = useState<number>();
  const hz = (f: number) => (f < 1000 ? `${f}` : `${f / 1000}K`), db = (g: number) => (g > 0 ? `+${g}` : g < 0 ? `−${-g}` : "0"), y = (g: number) => 7 + ((12 - g) / 24) * 146;
  useEffect(() => {
    if (paused) {
      glow.current.forEach((b) => b && (b.style.transform = "scaleY(0.08)"));
      return;
    }
    let raf = 0;
    const tick = () => { const s = spectrum(); glow.current.forEach((b, i) => b && (b.style.transform = `scaleY(${0.08 + (s[i] ?? 0) * 0.92})`)); raf = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [paused]);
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
export function TimingPanel({ track }: { track: Track }) {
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
  const { speed, vinyl } = useSettings(), paused = usePaused(), set = (x: number) => useSettings.setState({ speed: Math.round(Math.min(2, Math.max(0.5, x)) * 100) / 100 });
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
export function SourcePanel({ track, lyrics }: { track: Track; lyrics?: Lyrics | null }) {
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
  const counting = typeof sleep === "number";
  useEffect(() => {
    if (!counting) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [counting]);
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
// The side panel the bar's Sound button opens, like Spotify's Connect panel but for how it sounds: what's
// streaming and how well, then the bar's Sound, Speed and Sleep panels as cards, and Jam.
// The Mac's speakers and headphones (Sound panel). WKWebView can't send one app's sound to its own speaker without a
// microphone prompt, so a pick changes the whole Mac's output, as Control Centre does (output.rs).
type Output = { id: number; uid: string; name: string; kind: string; current: boolean };
type AirPlayAudio = HTMLAudioElement & { webkitShowPlaybackTargetPicker?: () => void; webkitCurrentPlaybackTargetIsWireless?: boolean };
const OUTPUT_ICONS: Record<string, LucideIcon> = { builtin: Laptop, bluetooth: Headphones, airplay: Airplay, display: Monitor };
export function OutputPanel() {
  const [list, setList] = useState<Output[]>([]);
  // AirPlay is Mixtape's own: WebKit's picker sends just the playing song to a speaker, the rest of the Mac stays put. WebKit only opens it once the player has a song in it.
  const [air, setAir] = useState(false), [wireless, setWireless] = useState(false), [loaded, setLoaded] = useState(!!audio.currentSrc);
  useEffect(() => {
    const loadOutputs = () => void invoke<Output[]>("audio_outputs").then(setList, () => {});
    loadOutputs();
    let gone = false;
    let offEvent: (() => void) | undefined;
    if (inApp) {
      void listen("audio-outputs-changed", loadOutputs).then((f) => (gone ? f() : (offEvent = f)), () => {});
    }
    if (useNativeAudio) {
      return () => {
        gone = true;
        offEvent?.();
      };
    }
    const avail = (e: Event) => {
      if (e.target === audio) setAir((e as Event & { availability: string }).availability === "available");
    };
    const syncAir = () => {
      setWireless(!!(audio as AirPlayAudio).webkitCurrentPlaybackTargetIsWireless);
      setLoaded(!!audio.currentSrc);
    };
    for (const el of audioElements) {
      el.addEventListener("webkitplaybacktargetavailabilitychanged", avail);
      el.addEventListener("webkitcurrentplaybacktargetiswirelesschanged", syncAir);
    }
    syncAir();
    const offAudio = subscribeAudio(syncAir);
    return () => {
      gone = true;
      offEvent?.();
      offAudio();
      for (const el of audioElements) {
        el.removeEventListener("webkitplaybacktargetavailabilitychanged", avail);
        el.removeEventListener("webkitcurrentplaybacktargetiswirelesschanged", syncAir);
      }
    };
  }, []);
  const pick = (o: Output) => {
    if (o.current) return;
    const prevUid = useSettings.getState().outputUid;
    useSettings.setState({ outputUid: o.id === 0 ? undefined : o.uid });
    setList((l) => l.map((x) => ({ ...x, current: x.id === o.id })));
    invoke("set_audio_output", { id: o.id }).catch((e) => {
      useSettings.setState({ outputUid: prevUid });
      notify({ text: "Couldn’t Switch Output", detail: String(e) });
      void invoke<Output[]>("audio_outputs").then(setList, () => {});
    });
  };
  return (
    <>
      <PanelHead title="Output" detail={useNativeAudio ? "Mixtape only · Other apps stay on your Mac’s output" : "Changes the sound for your whole Mac"} />
      <div className="-mx-2 flex flex-col" role="radiogroup" aria-label="Output">
        {list.map((o) => {
          const Icon = OUTPUT_ICONS[o.kind] ?? Speaker;
          return (
            <button key={o.id} role="radio" aria-checked={o.current} onClick={() => pick(o)} className="press flex h-9 items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-ink/[0.06]">
              <Icon size={16} className={`shrink-0 ${o.current ? "text-accent" : "text-muted"}`} />
              <span className={`min-w-0 flex-1 truncate ${o.current ? "font-semibold" : ""}`}>{o.name}</span>
              {o.current && <Check size={16} className="shrink-0 text-accent" />}
            </button>
          );
        })}
      </div>
      {!useNativeAudio && air && (
        <button disabled={!loaded} onClick={() => (audio as AirPlayAudio).webkitShowPlaybackTargetPicker?.()} aria-haspopup="menu" className="press -mx-2 flex h-9 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 text-left text-sm enabled:hover:bg-ink/[0.06] disabled:text-muted">
          <Airplay size={16} className={`shrink-0 ${wireless ? "text-accent" : "text-muted"}`} />
          <span className={`min-w-0 flex-1 truncate ${wireless ? "font-semibold" : ""}`}>{wireless ? "Playing on AirPlay" : loaded ? "AirPlay (Mixtape only)…" : "AirPlay (press play first)"}</span>
          {wireless && <Check size={16} className="shrink-0 text-accent" />}
        </button>
      )}
    </>
  );
}
export function StreamingPanel() {
  const track = useStore((s) => s.held ?? s.queue[s.index]), loading = useStore((s) => s.loading), quality = useSettings((s) => s.quality);
  const paused = usePaused(), { data: got } = useAsync(() => (track && !track.file ? (streamOf(track) ?? Promise.resolve(null)) : undefined), [track?.id, paused, quality, loading]); // null: not fetched yet; asked again on play
  const codec = (m: string) => (/opus/.test(m) ? "Opus" : /flac/.test(m) ? "FLAC" : /mpeg|mp3/.test(m) ? "MP3" : /mp4|aac/.test(m) ? "AAC" : m.split(/[/;]/)[1]?.toUpperCase() ?? "");
  const from = !track ? "Nothing playing" : track.file ? "A file on this computer" : got?.origin === "download" ? "Downloaded" : got?.origin === "soundcloud" || isSoundCloud(track.id) ? "SoundCloud" : got?.origin === "account" ? "YouTube Music · Your account" : "YouTube Music";
  const kind = !track ? "" : track.file ? (track.file.split(".").pop() ?? "").toUpperCase() : got ? [codec(got.mime), got.kbps && `${got.kbps} kbps`].filter(Boolean).join(" · ") : got === null && paused && !loading ? "Loads when you press play" : "Loading…";
  return (
    <>
      <PanelHead title="Now Streaming" detail={from} />
      <div className="-mt-1 mb-3 flex items-center gap-2 text-sm"><AudioLines size={16} className="shrink-0 text-accent" /><span className="font-semibold tabular-nums">{kind}</span></div>
      {got?.note && <p className="-mt-1.5 mb-2.5 text-xs text-muted">{got.note}</p>}
      {!track?.file && <Segments label="Streaming Quality" value={quality} options={[["high", "High"], ["low", "Data Saver"]]} onPick={(quality) => useSettings.setState({ quality })} square wide />}
    </>
  );
}
export function OutputAndStreamPanel() {
  return (
    <>
      {inApp && isMac && <><OutputPanel /><div className="my-4 border-t border-ink/10" /></>}
      <StreamingPanel />
    </>
  );
}
export function SoundSide() {
  const jam = useJam((s) => s.code);
  const card = "np-card rounded-xl bg-ink/[0.04] p-4";
  return (
    <div className="sound-side flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-5 pt-4">
        <h2 className="panel-title min-w-0 flex-1 truncate text-[16px] font-bold tracking-tight">Sound</h2>
        <button onClick={() => useSettings.setState({ queue: false })} aria-label="Close Sound" className="press -mr-2 grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink"><X size={18} /></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-b-2xl px-4 pt-3 pb-4">
        {inApp && isMac && <section className={card}><OutputPanel /></section>}
        {canSignIn && (
          <section className={`${card} flex items-center gap-3`}>
            <div className="min-w-0 flex-1"><h2 className="font-bold tracking-tight">Jam</h2><p className="text-sm text-muted">{jam ? `You're in Jam ${jam}` : "Listen along with friends"}</p></div>
            <button data-jam-trigger="" aria-haspopup="dialog" onClick={() => useStore.setState((s) => ({ dialog: s.dialog?.kind === "jam" ? undefined : { kind: "jam" } }))} className="press h-8 shrink-0 rounded-full bg-ink/[0.06] px-3.5 text-[13px] font-semibold hover:bg-ink/[0.1]">{jam ? "Open" : "Start a Jam"}</button>
          </section>
        )}
        <section className={card}><StreamingPanel /></section>
        <section className={card}><SoundPanel /></section>
        <section className={card}><SpeedPanel /></section>
        <section className={card}><SleepPanel /></section>
      </div>
    </div>
  );
}
// Languages lyrics translate into, named in your own. Chinese is the two scripts Google offers.
const LANGUAGES = ["en", "es", "fr", "de", "it", "pt", "nl", "sv", "pl", "tr", "ru", "uk", "el", "ar", "he", "hi", "id", "vi", "th", "ja", "ko", "zh-CN", "zh-TW"];
const names = new Intl.DisplayNames([navigator.language], { type: "language" });
export const languageName = (code: string) => names.of({ "zh-CN": "zh-Hans", "zh-TW": "zh-Hant" }[code] ?? code) ?? code;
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
  const { lastfmSessionKey, listenBrainzToken } = useSettings();
  const spOAuth = useSpotify((s) => !!s.refresh);
  const file = useRef<HTMLInputElement>(null);
  const csvFile = useRef<HTMLInputElement>(null);
  const spFile = useRef<HTMLInputElement>(null);
  return (
    <>
      <Group title="Import">
        <Action icon={ArrowDownToLine} label="Import from Spotify…" detail="Your public profile, copied songs, or Spotify data export" onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} />
        <Action icon={ListVideo} label="Import from YouTube Music…" detail="Sign in with Google to bring over your liked songs and playlists" onClick={() => void importYouTubeMusic()} />
        <Action icon={FileSpreadsheet} label="Import a Playlist File…" detail="CSV, TSV, M3U, PLS, XSPF, or Apple Music’s Library.xml" onClick={() => (canHaveFiles ? void pickPlaylists() : csvFile.current?.click())} />
        <Action icon={FileSpreadsheet} label="Import Spotify Data…" detail="Your whole library and every play (.json or .zip), from Spotify’s Privacy settings → Download your data" onClick={() => (canHaveFiles ? void pickSpotifyData() : spFile.current?.click())} />
        {lastfmSessionKey && <Action icon={ArrowDownToLine} label="Import from Last.fm…" detail="Your loved tracks and recent scrobbles" onClick={() => void importLastfm()} />}
        {listenBrainzToken && <Action icon={ArrowDownToLine} label="Import from ListenBrainz…" detail="Your loved tracks, playlists and listens" onClick={() => void importListenBrainz()} />}
        <Action icon={Link2} label="Import from a Link…" detail="A link to a playlist on another service" onClick={() => newSheet("")} />
        <Action icon={ListVideo} label="Import a YouTube Playlist…" detail="A playlist from YouTube or YouTube Music, added to your Library" onClick={() => useStore.setState({ dialog: { kind: "link", youtube: true } })} />
      </Group>
      <PastImports />
      {spOAuth && (
        <Group title="Send to Spotify" footer="Every song is looked up first, and you check the matches before anything is sent. Nothing on Spotify is changed or deleted. To send a playlist, choose Send to Spotify in its ⋯ menu.">
          <Action icon={ArrowUpRight} label="Add Your Likes to Spotify…" detail="Only the songs your Spotify Liked Songs don’t have yet" onClick={() => useStore.setState({ dialog: { kind: "export" } })} />
        </Group>
      )}
      <Group title="Back Up" footer="Everything in Your Library as one file, to keep or to move to another computer.">
        <Action icon={Download} label="Back Up Library…" onClick={exportLibrary} />
        <Action icon={Upload} label="Restore from a File…" onClick={() => pickExport(file.current)} />
      </Group>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => (e.target.files?.[0] && restore(e.target.files[0]), (e.target.value = ""))} />
      <input ref={csvFile} type="file" accept=".csv,.tsv,.xml,.m3u,.m3u8,.pls,.xspf,text/csv,text/xml" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void (async () => { for (const f of fs) await importPlaylistFile(f); })(); e.target.value = ""; }} />
      <input ref={spFile} type="file" accept=".json,.zip,application/json,application/zip" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void importSpotifyData(fs); e.target.value = ""; }} />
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
function BlockedUsers({ userId }: { userId: string }) {
  const [list, setList] = useState<Person[]>();
  const [busy, setBusy] = useState<string>();
  const [err, setErr] = useState(false);
  const load = () => {
    setErr(false);
    void blockedUsers().then(setList, () => setErr(true));
  };
  useEffect(() => { load(); }, [userId]);
  return (
    <Group title="Blocked Users" footer="People you blocked can’t find you, see your profile or activity, follow you, or invite you to Jam.">
      {err ? (
        <div className="flex items-center justify-between gap-3 py-3 text-sm text-muted">
          <span>Couldn’t load blocked users.</span>
          <button onClick={load} className="press font-semibold text-accent">Try again</button>
        </div>
      ) : list === undefined ? (
        <p className="py-3 text-sm text-muted">Loading…</p>
      ) : !list.length ? (
        <p className="py-3 text-sm text-muted">No blocked users.</p>
      ) : (
        list.map((p) => (
          <div key={p.id} className="flex items-center gap-3 py-2.5">
            <PersonAvatar profile={p} className="size-9" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold">{p.name}</div>
              {p.handle && <div className="truncate text-[12px] text-muted">@{p.handle}</div>}
            </div>
            <button
              disabled={busy === p.id}
              onClick={() => {
                setBusy(p.id);
                void unblockUser(p.id, p.name)
                  .then(() => setList((xs) => xs?.filter((x) => x.id !== p.id)), report)
                  .finally(() => setBusy((b) => (b === p.id ? undefined : b)));
              }}
              className="press flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-ink/[0.08] px-3 text-[12.5px] font-semibold hover:bg-ink/[0.14] disabled:opacity-50"
            >
              <Ban size={13} />Unblock
            </button>
          </div>
        ))
      )}
    </Group>
  );
}
function Privacy() {
  const user = useAccount((s) => s.user);
  const history = useSettings((s) => s.history), crashes = useSettings((s) => s.crashReports), usageStats = useSettings((s) => s.usageStats), shareActivity = useSettings((s) => s.shareActivity);
  const priv = usePrivate((s) => s.on);
  return (
    <>
      <Group title="Listening" footer="A private session ends on its own after six hours.">
        <Toggle icon={EyeOff} label="Private Session" detail="Nothing you play is kept, for 6 hours or until Mixtape quits" on={priv} onChange={(on) => usePrivate.setState({ on })} />
        <Toggle icon={Users} label="Share Listening Activity" detail="Let people who follow you see what you’re playing in Friend Activity" on={shareActivity} onChange={(shareActivity) => useSettings.setState({ shareActivity })} />
        <Toggle icon={HistoryIcon} label="Listening History" detail="Songs you play for 30 s are kept, on this computer only" on={history} onChange={(history) => useSettings.setState({ history })} />
        <Action kind="plain" icon={Sparkles} label="Your Wrapped" detail="Your top songs, artists and minutes, from your history" go="page" onClick={() => open({ name: "wrapped" })} />
      </Group>
      {canSignIn && user && <BlockedUsers userId={user.id} />}
      <Group title="Diagnostics">
        <Toggle icon={Bug} label="Send Crash Reports" detail="When something breaks, what went wrong is sent to help fix it, without your email, files or songs" on={crashes} onChange={(on) => (on ? void import("../crash").then((c) => c.turnOn()) : useSettings.setState({ crashReports: false }))} />
        <Toggle icon={BarChart3} label="Share Anonymous Usage Counts" detail="Counts which features get used and whether songs fail to play, with no account, cookies or song names" on={usageStats} onChange={(usageStats) => useSettings.setState({ usageStats })} />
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
export function openLink(url: string) {
  let u: URL;
  try { u = new URL(url); } catch { return; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return;
  if (canHaveFiles) void import("@tauri-apps/plugin-opener").then((o) => o.openUrl(u.href));
  else window.open(u.href, "_blank", "noopener,noreferrer");
}
// Press ⌥ in About to show or hide it. Frame rate runs only while it shows. A cold start with the window hidden (opened at login) isn't counted.
function Perf({ perf, budget }: { perf: ReturnType<typeof usePerf.getState>; budget: (ms: number | undefined, max: number) => ReactNode }) {
  const f = useFrames();
  const val = (v: ReactNode, ok?: boolean) => <span className={`${shown} tabular-nums font-semibold ${ok === undefined ? "" : ok ? "text-green-500" : "text-amber-500"}`}>{v}</span>;
  return (
    <Group title="Performance Budget" footer="Press ⌥ to show or hide. Targets: cold start < 1 s, view switch < 100 ms, skip < 300 ms, lyrics < 0.8 s, 55+ fps. Busy is the share of frames that ran late, the nearest a page gets to CPU load.">
      <Row label="Cold Start">{budget(perf.coldMs, BUDGET.cold)}</Row>
      <Row label="View Switch">{budget(perf.viewMs, BUDGET.view)}</Row>
      <Row label="Skip to Sound">{perf.findMs !== undefined && perf.skipMs !== undefined && <span className="mr-2 text-[12px] opacity-60 tabular-nums">finding {perf.findMs} ms</span>}{budget(perf.skipMs, BUDGET.skip)}</Row>
      <Row label="Lyrics">{budget(perf.lyricsMs, BUDGET.lyrics)}</Row>
      <Row label="Frame Rate">{f ? val(`${f.fps} fps`, f.fps >= BUDGET.fps) : val("—")}</Row>
      <Row label="Main Thread Busy">{f ? val(`${f.late}%`, f.late <= 5) : val("—")}</Row>
      {f?.heap !== undefined && <Row label="Memory (JS)">{val(`${f.heap} MB`)}</Row>}
    </Group>);
}
function About() {
  const owner = useOwner();
  const autoUpdate = useSettings((s) => s.autoUpdate), ns = useSettings((s) => s.look) === "nonchalant";
  const [update, setUpdate] = useState<string>();
  const [alt, setAlt] = useState(false);
  const perf = usePerf();
  useEffect(() => {
    const down = (e: KeyboardEvent) => e.key === "Alt" && !e.repeat && setAlt((a) => !a); // ⌥ shows it and ⌥ again hides it, so it stays up for a screenshot
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);
  const look = () => (setUpdate("Checking…"), import("../update").then((u) => u.checkForUpdate()).then(setUpdate, () => setUpdate("Couldn't check. Try again later.")));
  const platform = inApp ? (/Mac/.test(navigator.userAgent) ? "Mac" : /Win/.test(navigator.userAgent) ? "Windows" : "Linux") : "Web";
  const budget = (ms: number | undefined, max: number) => (ms === undefined ? <span className={shown}>—</span> : <span className={`${shown} tabular-nums font-semibold ${ms <= max ? "text-green-500" : "text-amber-500"}`}>{ms} ms</span>);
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
      {alt && (
        <Perf perf={perf} budget={budget} />
      )}
      {canHaveFiles && (
        <Group title="Updates">
          <Toggle icon={RefreshCw} label="Update Automatically" detail="Small updates install as you quit Mixtape. New features still ask first" on={autoUpdate} onChange={(autoUpdate) => useSettings.setState({ autoUpdate })} />
          <Action icon={CloudDownload} label="Check for Updates" detail={update} disabled={update === "Checking…"} onClick={look} />
        </Group>
      )}
      <Group>
        <Action kind="plain" icon={CodeXml} label="GitHub" go="web" onClick={() => openLink("https://github.com/mikec-1/mixtape-desktop")} />
        <Action kind="plain" icon={LifeBuoy} label="Report a Problem" go="web" onClick={() => openLink("https://github.com/mikec-1/mixtape-desktop/issues")} />
        <Action icon={MessageSquare} label="Send Feedback…" onClick={() => void import("../crash").then((c) => c.feedback())} />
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

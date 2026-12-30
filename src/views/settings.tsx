import { canHaveFiles, useLocal, removeFolder, addFolder, rescanAll } from "../local";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { notify, type Playlist, restoreLibrary, type Library as LibraryData, useStore, useSettings, report, go, usePrivate, open, useOnline, useLibrary, setPublic, dropImports, useCanLiquid, useImports, EQ_PRESETS, EQ_BANDS, spectrum, usePaused, type LyricsSource, audio, audioElements, subscribeAudio, sleepIn, canAlign, undoRun, toggleHide, toggleBlock, useRecentSearches, idbBytes, idbDelete, resetPlayer, useRecents, clearHistory, clearLibrary, resetSettings, deleteAllPlaylists, streamOf } from "../store";
import { isSoundCloud } from "../soundcloud";
import { type Track, art, useYtMusic, type YtWho, ytWho, useYtPrefs } from "../yt";
import { matchLyrics, useMatchedSong, useMine, type Group, useTiming, songKey, nudgeLyrics, type Lyrics, useSource, peek, fromFile, pickSource, lineNow, translateTarget, removeMine, forgetLyrics } from "../lyrics";
import { Airplay, PanelTopOpen, Laptop, Monitor, Speaker, type LucideIcon, UserRound, Sun, Play, SlidersHorizontal, MicVocal, ListMusic, HardDrive, Shield, Link2, Power, Command, Info, TriangleAlert, Search as SearchIcon, X, ChevronRight, History as HistoryIcon, EyeOff, Settings as SettingsIcon, LifeBuoy, MessageSquare, CloudDownload, Users, UserPlus, Radio, UserCog, LogOut, LogIn, ImagePlus, ImageOff, Pencil, Link, Cloud, UserX, Mail, KeyRound, ShieldCheck, Globe, AtSign, Heart, Disc3, Clock, Import, Ear, ZoomIn, ArrowUpRight, AudioLines, Split, RefreshCw, Check, SkipBack, Pause, SkipForward, Wifi, BatteryFull, AudioWaveform, Timer, Infinity as Endless, ListRestart, ListX, Headphones, Bell, Gauge, MousePointer2, SlidersVertical, PanelBottom, Wind, Quote, Languages, Layers, ArrowDownToLine, ListVideo, FileSpreadsheet, Download, Upload, Ban, Trash2, CircleArrowDown, Folder as FolderIcon, FolderOpen, CircleMinus, CirclePlus, Music, RotateCw, RotateCcw, Bug, BarChart3, PanelTopClose, Maximize2, AppWindow, CodeXml, FileText, Flag, Volume2, Hand, Shuffle, Repeat } from "lucide-react";
import { type ReactNode, createContext, useState, useRef, useEffect, useMemo, type CSSProperties, Children, useContext, useId, useLayoutEffect } from "react";
import { signOut, unsynced, useAccount, canSignIn, setProfile, profileLink, syncNow, me, changeEmail, changePassword, playlistLink, claimHandle, cleanHandle, exportAll, legal, useOwner, linkProvider, unlinkProvider } from "../account";
import { inApp } from "../http";
import { LangFlag } from "../flag";
import { detectLang, fmtDate, fmtNumber, getLang, LANG_NAMES, LANGS, setLang, t as tr, tc, tcWord, useLang, useLangPref, useT, type Lang, type PlainKey } from "../i18n";
import { useNativeAudio } from "../nativeAudio";
import { useJam } from "../jam";
import { blockedUsers, unblockUser, type Person } from "../friends";
import { PersonAvatar } from "../social";
import { Wall } from "../wall";
import { SignIn, say, useFree } from "../signin";
import { useSpotify, whoAmI, holds, HISTORY, syncPlays, disconnect, importSpotifyData, pickSpotifyData } from "../spotify";
import { lastfmAuthFinish, lastfmSignOut, lastfmAuthStart, clearDiscordRpc, importLastfm, importListenBrainz } from "../scrobble";
import { importYouTubeMusic, pickPlaylists, importPlaylistFile } from "../import";
import { zoomStep, ZOOMS, setRecording, comboFrom, bind, showCombo, KEYS, comboOf, capsOf, resetKeys, keyLabel, keyGroupLabel } from "../keys";
import { Mark, eqBars } from "../mark";
import { NOTCH, type NotchPrefs, type NotchTab } from "../notchLayout";
import { createPortal } from "react-dom";
import { useOffline, downloadedSize, forgetArt, removeAllDownloads, canDownload, listTracks, STORAGE_LIMITS, resumeDownloads } from "../offline";
import { version } from "../../package.json";
import { warn, pick, type Crop, pickImage, ago, popup, Cropper, copyLink, useAsync, PlaylistCover, Picker, allowAlerts, watchReleases, unsave, isMac } from "./core";
import { BUDGET, usePerf, useFrames } from "../perf";
import { Avatar } from "./profile";
import { newSheet, Band, Modal } from "./dialogs";
import { clearRemixes } from "../remix";

// The file comes from anywhere, so check its shape before it replaces the library. Exports from before
// follows, folders, pins and hiding have none of them.
// The app's own picker shows only .json files; the web's file input lets anything through.
export const pickExport = (input: HTMLInputElement | null) =>
  canHaveFiles ? invoke<string[]>("pick_text_files", { title: tr("settings.restoreTitle"), filterName: tr("settings.mixtapeExport"), extensions: ["json"], multiple: false }).then(([p]) => (p ? invoke<string>("read_text", { path: p }).then((t) => restore(new File([t], p.split(/[\\/]/).pop()!))) : false)).catch(() => (notify({ text: tr("settings.couldntRestore"), detail: tr("settings.notExportGeneric") }), false)) : (input?.click(), Promise.resolve(false));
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
    notify({ text: tr("settings.couldntRestore"), detail: tr("settings.notExportDetail", { name: file.name }) });
    return false;
  }
}
// In the Design Language's order. tint is the palette colour of the icon's chip (About's is grey); find: extra words the search matches.
const PANES: { id: string; tint: string; labelKey: PlainKey; icon: LucideIcon; aboutKey: PlainKey; findKey: PlainKey; findEn: string; experimental?: boolean; view: () => ReactNode }[] = [
  { id: "account", tint: "lilac", labelKey: "settings.pane.account", icon: UserRound, aboutKey: "settings.pane.accountAbout", findKey: "settings.pane.accountFind", findEn: "account sign in sync profile public delete export", view: AccountPane },
  { id: "appearance", tint: "butter", labelKey: "settings.pane.appearance", icon: Sun, aboutKey: "settings.pane.appearanceAbout", findKey: "settings.pane.appearanceFind", findEn: "appearance live wallpaper desktop theme dark light colour color accent artwork motion zoom size reset menu bar player lyrics icon language sprache язык", view: Appearance },
  ...(canHaveFiles && /Mac/.test(navigator.userAgent) ? [{ id: "notch", tint: "cobalt", labelKey: "settings.pane.notch" as PlainKey, icon: PanelTopOpen, aboutKey: "settings.pane.notchAbout" as PlainKey, findKey: "settings.pane.notchFind" as PlainKey, findEn: "notch player dynamic island menu bar camera lyrics word by word equaliser equalizer visualizer bars cover glow hover click up next paused hide remaining time swipe skip volume experimental", experimental: true, view: NotchPane }] : []),
  { id: "playback", tint: "lime", labelKey: "settings.pane.playback", icon: Play, aboutKey: "settings.pane.playbackAbout", findKey: "settings.pane.playbackFind", findEn: "playback autoplay queue resume startup crossfade headphones device speed", view: Playback },
  { id: "audio", tint: "bubblegum", labelKey: "settings.pane.audio", icon: SlidersHorizontal, aboutKey: "settings.pane.audioAbout", findKey: "settings.pane.audioFind", findEn: "audio quality data saver fetch ahead prefetch preload browsing hover normalise normalize loudness eq equalizer bass treble", view: AudioPane },
  { id: "lyrics", tint: "lilac", labelKey: "settings.pane.lyrics", icon: MicVocal, aboutKey: "settings.pane.lyricsAbout", findKey: "settings.pane.lyricsFind", findEn: "lyrics translate romanise word by word sources player bar", view: LyricsPane },
  { id: "library", tint: "sky", labelKey: "settings.pane.library", icon: ListMusic, aboutKey: "settings.pane.libraryAbout", findKey: "settings.pane.libraryFind", findEn: "library import export restore spotify csv local files folders hidden blocked artists", view: LibraryPane },
  { id: "storage", tint: "cobalt", labelKey: "settings.pane.storage", icon: HardDrive, aboutKey: "settings.pane.storageAbout", findKey: "settings.pane.storageFind", findEn: "storage cache downloads offline space clear lyrics size disk limit cap quota", view: Storage },
  { id: "privacy", tint: "bubblegum", labelKey: "settings.pane.privacy", icon: Shield, aboutKey: "settings.pane.privacyAbout", findKey: "settings.pane.privacyFind", findEn: "privacy private session history wrapped clear crash reports", view: Privacy },
  { id: "linked", tint: "lime", labelKey: "settings.pane.linked", icon: Link2, aboutKey: "settings.pane.linkedAbout", findKey: "settings.pane.linkedFind", findEn: "linked accounts spotify youtube music google sync plays history last.fm lastfm listenbrainz discord scrobble", view: LinkedAccountsPane },
  ...(canHaveFiles ? [{ id: "startup", tint: "butter", labelKey: "settings.pane.startup" as PlainKey, icon: Power, aboutKey: "settings.pane.startupAbout" as PlainKey, findKey: "settings.pane.startupFind" as PlainKey, findEn: "startup login tray menu bar background close window size position remember reopen", view: Startup }] : []),
  { id: "shortcuts", tint: "tomato", labelKey: "settings.pane.shortcuts", icon: Command, aboutKey: "settings.pane.shortcutsAbout", findKey: "settings.pane.shortcutsFind", findEn: "shortcuts keys keyboard hotkeys", view: Shortcuts },
  { id: "about", tint: "", labelKey: "settings.pane.about", icon: Info, aboutKey: "settings.pane.aboutAbout", findKey: "settings.pane.aboutFind", findEn: "about version licences licenses welcome github updates", view: About },
  { id: "danger", tint: "tomato", labelKey: "settings.pane.danger", icon: TriangleAlert, aboutKey: "settings.pane.dangerAbout", findKey: "settings.pane.dangerFind", findEn: "danger zone reset defaults delete playlists clear library history wipe", view: DangerZone },
];
const matching = (q: string, t: ReturnType<typeof useT>) => PANES.filter((p) => !q || `${t(p.labelKey)} ${t(p.aboutKey)} ${t(p.findKey)} ${p.findEn}`.toLowerCase().includes(q));
export const btn = "press flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold disabled:opacity-50";
export const solid = `${btn} bg-ink text-paper`;
export const quiet = `${btn} bg-ink/[0.07] hover:bg-ink/[0.12]`;
// What the settings search is looking for, so a row it names lights up.
const Looking = createContext("");
// Mixtape's layout: the categories down a column of their own under the search, and one pane at a time
// beside them. Searching swaps the categories for the panes that match; picking one opens it with the
// matching rows lit for a few seconds. Opened at a pane (Edit Profile opens Account), it starts there.
export function Settings() {
  const t = useT();
  const pane = useStore((s) => s.pane);
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: one page under "Your Settings", the sections as words beside it (index.css .ns-sets)
  const [now, setNow] = useState(pane ?? "appearance");
  const [q, setQ] = useState("");
  const [lit, setLit] = useState(""); // what a search opened the pane for
  const page = useRef<HTMLDivElement>(null);
  const fade = useRef(0);
  const find = q.trim().toLowerCase();
  const shown = matching(find, t);
  const go = (id: string, light = "") => {
    setNow(id);
    setLit(light);
    clearTimeout(fade.current);
    if (light) fade.current = window.setTimeout(() => setLit(""), 3000);
    page.current?.scrollTo({ top: 0 });
  };
  const pick = (id: string) => (go(id, find), setQ(""));
  useEffect(() => void (pane && (go(pane), useStore.setState({ pane: undefined }))), [pane]);
  const active = PANES.find((p) => p.id === now) ?? PANES[0];
  const { id, view: View } = active, label = t(active.labelKey), about = t(active.aboutKey);
  const items = !find ? (
    PANES.map((p) => ns ? (
      <button key={p.id} onClick={() => go(p.id)} aria-current={now === p.id ? "page" : undefined} className={now === p.id ? "on" : p.id === "danger" ? "dz" : ""}>
        {t(p.labelKey)}
        {p.experimental && <span className="ml-1.5 rounded-full bg-ink/[0.08] px-1.5 py-0.5 align-middle font-mono text-[9.5px] font-semibold uppercase tracking-[0.04em] text-muted">{t("settings.experimental")}</span>}
      </button>
    ) : (
      <button key={p.id} onClick={() => go(p.id)} aria-current={now === p.id ? "page" : undefined} className={`flex h-9 w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-[14px] transition-colors duration-100 max-md:w-auto max-md:px-2.5 ${now === p.id ? (p.id === "danger" ? "bg-tomato-ink/12 font-semibold text-tomato-ink" : "bg-accent/12 font-semibold text-accent") : (p.id === "danger" ? "text-tomato-ink/80 hover:bg-tomato-ink/[0.07] hover:text-tomato-ink" : "text-ink/80 hover:bg-ink/[0.05] hover:text-ink")}`}>
        <p.icon size={16} strokeWidth={now === p.id ? 2.2 : 1.85} aria-hidden className={`shrink-0 ${now === p.id ? "" : p.id === "danger" ? "text-tomato-ink/80" : "text-muted"}`} />
        <span className="truncate">{t(p.labelKey)}</span>
        {p.experimental && <span className="ml-auto shrink-0 rounded-full bg-ink/[0.07] px-1.5 py-0.5 text-[10px] font-semibold text-muted">{t("settings.experimental")}</span>}
      </button>
    ))
  ) : shown.length ? (
    shown.map((p) => (
      <button key={p.id} onClick={() => pick(p.id)} className="flex w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors duration-100 max-md:w-auto max-md:px-2.5 hover:bg-ink/[0.05]">
        {!ns && <p.icon size={16} strokeWidth={1.85} aria-hidden className={`shrink-0 ${p.id === "danger" ? "text-tomato-ink/80" : "text-muted"}`} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px]">{t(p.labelKey)}</span>
          <span className="block truncate text-[11px] text-muted max-md:hidden">{t(p.aboutKey)}</span>
        </span>
        <ChevronRight size={14} aria-hidden className="shrink-0 text-muted max-md:hidden" />
      </button>
    ))
  ) : (
    <p className="px-2 pt-2 text-[13px] text-muted">{t("bar.nothingFound", { query: q.trim() })}</p>
  );
  const nav = (
      <nav aria-label={t("app.settings")} className={ns ? "ns-setnav" : "flex w-[220px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-ink/[0.08] py-3 pr-3 pl-3 pt-16 md:@max-2xl:w-48 max-md:w-full max-md:border-r-0 max-md:border-b max-md:px-4 max-md:pt-14 max-md:pb-2.5"}>
        <label className={ns ? "ns-setfind" : "mb-2.5 flex h-9 shrink-0 items-center gap-2 rounded-[9px] bg-ink/[0.05] px-2.5 text-muted ring-1 ring-ink/[0.08] ring-inset transition-colors hover:bg-ink/[0.08] focus-within:bg-ink/[0.08] focus-within:ring-ink/20"}>
          <SearchIcon size={14} aria-hidden />
          <input
            data-find
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => (e.key === "Escape" && q ? (e.stopPropagation(), setQ("")) : e.key === "Enter" && shown[0] && find && pick(shown[0].id))}
            placeholder={t("settings.searchPlaceholder")} autoComplete="off"
            aria-label={t("settings.searchPlaceholder")}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted"
          />
          {q && <button onClick={() => setQ("")} aria-label={t("settings.clearSearch")} className="press -mr-1 grid size-5 place-items-center rounded-full hover:bg-ink/[0.1] hover:text-ink"><X size={12} /></button>}
        </label>
        {ns ? items : <div className="flex flex-col gap-0.5 max-md:-mx-4 max-md:flex-row max-md:gap-1 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]">{items}</div>}
      </nav>
  );
  const body = (
        <Looking value={find || lit}>
          <section key={id} aria-labelledby="settings-pane" className={`sys animate-enter ${ns ? "ns-pane" : "max-w-2xl px-8 pt-8 pb-24 @max-2xl:px-6 max-md:px-4 max-md:pt-5"}`}>
            <h2 id="settings-pane" className={`${ns ? "text-display" : "font-sans text-[28px] font-extrabold tracking-[-0.02em]"} ${active.experimental ? "flex flex-wrap items-center gap-2.5" : ""}`}>
              <span>{label}</span>
              {active.experimental && <span className={`rounded-full px-2 py-0.5 font-semibold tracking-normal text-muted ${ns ? "bg-ink/[0.08] font-mono text-[10.5px] uppercase tracking-[0.06em]" : "bg-ink/[0.07] font-sans text-[11px]"}`}>{t("settings.experimental")}</span>}
            </h2>
            <p className="mt-0.5 mb-6 text-[13px] text-muted">{about}</p>
            <View />
          </section>
        </Looking>
  );
  return ns ? (
    <div ref={page} className="ns-sets absolute inset-0 overflow-y-auto animate-enter">
      <h1 className="text-display">{t("settings.yourSettingsBefore")}<em>{t("settings.yourSettingsEm")}</em></h1>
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
  const label = everywhere ? tr("settings.signOutEverywhere") : tr("dialogs.spSignOut"), go = () => void signOut(everywhere).catch(report), all = everywhere ? tr("settings.signOutEverywhereExtra") : "";
  void unsynced().then((left) => (left ? warn(tr("settings.signOutUnsyncedAsk"), label, go, tr("settings.signOutUnsyncedDetail", { offline: navigator.onLine ? "" : tr("settings.offlineReason"), all })) : warn(everywhere ? tr("settings.signOutEverywhereAsk") : tr("settings.signOutMixtapeAsk"), label, go, tr("settings.signOutDetail", { where: inApp ? tr("settings.thisComputer") : tr("settings.thisBrowser"), all })))).catch(report);
};
const toAccount = () => (go("settings", true), useStore.setState({ pane: "account" }));
// Your picture at the top right of every page, as Spotify's: your profile, account, Settings and signing out.
export function ProfileButton() {
  const t = useT();
  const profile = useAccount((s) => s.profile), me = useAccount((s) => s.user?.id);
  const email = useAccount((s) => s.user?.email), priv = usePrivate((s) => s.on);
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: a flat disc tinted by the song, not a black blob (index.css .face)
  // Who you are on top, opening your profile (your @, or your email until you pick one), then your pages, then Sign Out on its own, each group set apart by a line.
  const who = (
    <div className="flex max-w-56 items-center gap-3">
      <Avatar profile={profile} className="size-10 text-[15px]" />
      <div className="min-w-0">
        <div className="truncate font-semibold">{profile?.name || t("settings.yourAccount")}</div>
        {(profile?.handle || email) && <div className="truncate text-[13px] text-muted">{profile?.handle ? `@${profile.handle}` : email}</div>}
      </div>
    </div>
  );
  const line = { item: "Separator" as const };
  // As Spotify's: your History, a Private Session (ticked while on), help, and updates in the app, between Account and Settings.
  const more = () => [
    { text: t("app.history"), icon: HistoryIcon, action: () => open({ name: "history" }) },
    { text: t("social.privateSession"), icon: EyeOff, checked: usePrivate.getState().on, action: () => (usePrivate.setState((s) => ({ on: !s.on })), notify(usePrivate.getState().on ? { text: tr("settings.privateSessionOn"), detail: tr("settings.privateSessionDetail") } : { text: tr("settings.privateSessionOff") })) },
    { text: t("app.settings"), icon: SettingsIcon, action: () => go("settings") },
    { text: t("settings.support"), icon: LifeBuoy, items: [{ text: t("menubar.reportProblem"), icon: LifeBuoy, action: () => openLink("https://github.com/mikec-1/mixtape-desktop/issues") }, { text: t("settings.sendFeedbackEllipsis"), icon: MessageSquare, action: () => void import("../crash").then((c) => c.feedback()) }] },
    ...(canHaveFiles ? [{ text: t("settings.checkUpdates"), icon: CloudDownload, action: () => void import("../update").then((u) => u.checkForUpdateAndNotify()) }] : []),
  ];
  const menu = (e: React.MouseEvent<HTMLElement>) => pick(me ? [{ item: "Header", node: who, action: () => open({ name: "profile", id: me }) }, line, { text: t("app.friendActivity"), icon: Users, checked: useSettings.getState().friends, action: () => useSettings.setState((s) => ({ friends: !s.friends, queue: false })) }, { text: t("settings.findPeopleEllipsis"), icon: UserPlus, action: () => useStore.setState({ dialog: { kind: "people" } }) }, { text: useJam.getState().code ? t("settings.openJam") : t("settings.startOrJoinJamEllipsis"), icon: Radio, action: () => useStore.setState({ dialog: { kind: "jam" } }) }, line, { text: t("settings.account"), icon: UserCog, action: toAccount }, ...more(), line, { text: t("dialogs.spSignOut"), icon: LogOut, action: leave }] : [{ text: t("settings.signInEllipsis"), icon: LogIn, action: toAccount }, line, ...more()], e.currentTarget, true);
  // Without an account: a Sign In pill where your picture goes, as Spotify's.
  if (!me && canSignIn) return <button onClick={() => useAccount.setState({ out: true })} className={`press h-10 rounded-full px-4 text-[14px] font-semibold ${ns ? "face backdrop-blur-md text-ink hover:bg-ink/10 transition-colors" : "nav-pill"}`}>{t("signin.signIn")}</button>;
  return (
    <button onClick={menu} aria-label={profile?.name ? t("settings.profileAccountNamed", { name: profile.name }) : t("settings.profileAccount")} title={profile?.name || t("settings.account")} className={`press relative grid size-10 place-items-center rounded-full ${ns ? (me ? "" : "face backdrop-blur-md transition-colors hover:bg-ink/10") : "nav-pill"}`}>
      {me ? <Avatar profile={profile} className={ns ? "size-10 text-[16px]" : "size-[34px] text-[14px]"} /> : <UserRound size={ns ? 19 : 20} />}
      {/* While a Private Session is on, as Spotify's: a badge on your picture, there on every page. */}
      {priv && <span className="absolute -right-0.5 -bottom-0.5 grid size-[18px] place-items-center rounded-full bg-[#0b0b0c] text-white ring-2 ring-paper"><EyeOff size={11} strokeWidth={2.5} /></span>}
    </button>
  );
}
function AccountPane() {
  const t = useT();
  const { user, profile, state: now, synced, error } = useAccount();
  // A quick sync on its own (most are, and coming back to the app starts one) shows nothing: "Syncing…" only once one runs past 400ms.
  // Sync Now shows it at once. Either way it stays 800ms after, so it never flashes up for a split second.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (now === "syncing" && !slow) { const id = setTimeout(() => setSlow(true), 400); return () => clearTimeout(id); }
    if (now !== "syncing" && slow) { const id = setTimeout(() => setSlow(false), 800); return () => clearTimeout(id); }
  }, [now, slow]);
  const state = slow ? "syncing" : now === "syncing" ? "idle" : now;
  const online = useOnline();
  const playlists = useLibrary((s) => s.playlists), liked = useLibrary((s) => s.liked);
  const mine = useMemo(() => [...new Set([...playlists.flatMap((p) => p.tracks), ...liked].map((trk) => trk.thumb).filter(Boolean))].slice(0, 60).map((u) => art(u, 200)!), [playlists, liked]);
  const picture = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState<Crop>(), cropPicture = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => setProfile({ avatar }) });
  const choosePicture = () => pickImage(picture.current, cropPicture);
  const [naming, setNaming] = useState<string>(); // the name while you change it: Enter or clicking away saves it, Esc puts it back
  const keepName = useRef(false); // Esc: the blur that follows doesn't save
  const saveName = () => (!keepName.current && naming?.trim() && naming.trim() !== profile?.name && setProfile({ name: naming.trim() }), (keepName.current = false), setNaming(undefined));
  if (!canSignIn) return <Group footer={t("settings.accountsNotSetUpFooter")} />;
  if (!user)
    return (
      <>
        <div className={`${card} h-[220px]`}>
          <Wall mine={mine} />
          {cardFade}
          <div className="relative flex h-full max-w-[340px] flex-col justify-end p-7">
            <h2 className="font-sans text-[40px] leading-[0.9] font-black tracking-[-0.05em]">{t("settings.yourMusicEverywhere")}</h2>
            <p className="mt-3 text-[13px] text-white/60">{t("settings.yourMusicEverywhereSub")}</p>
          </div>
        </div>
        <SignIn />
      </>
    );
  const status = !online ? t("settings.syncOffline") : state === "syncing" ? t("settings.syncing") : state === "error" ? t("settings.couldntSync", { error: error ?? "" }) : synced ? t("settings.upToDateAgo", { ago: ago(synced) }) : t("settings.notSyncedYet");
  const dot = !online ? "bg-muted" : state === "syncing" ? "animate-pulse bg-accent" : state === "error" ? "bg-tomato-ink" : "bg-[#30d158]";
  const shared = playlists.filter((p) => p.public).length;
  return (
    <>
      <div className={card}>
        <Wall mine={mine} />
        {cardFade}
        <button onClick={() => leave()} className="press absolute top-4 right-4 z-10 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white/70 backdrop-blur-md transition-colors hover:bg-white/10 hover:text-white"><LogOut size={13} />{t("dialogs.spSignOut")}</button>
        <div className="relative max-w-[400px] p-7">
          <div className="flex items-center gap-5">
            <button
              onClick={() => (profile?.avatar ? popup([{ text: t("profile.choosePicture"), icon: ImagePlus, action: choosePicture }, { text: t("profile.removePicture"), icon: ImageOff, action: () => warn(t("profile.removePictureAsk"), t("nonstop.remove"), () => setProfile({ avatar: undefined })) }]) : choosePicture())}
              aria-label={t("profile.changePicture")}
              title={t("profile.changePicture")}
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
                <button onClick={() => setNaming(profile?.name ?? "")} title={t("settings.changeName")} className="group/name -ml-1.5 flex max-w-full items-center gap-2 rounded-lg px-1.5 text-left">
                  <span className={`truncate font-sans text-[34px] leading-[1.1] font-black tracking-[-0.05em] ${profile?.name ? "" : "text-white/40"}`}>{profile?.name || t("settings.addYourName")}</span>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-white/70 transition-colors group-hover/name:bg-white/20 group-hover/name:text-white"><Pencil size={13} strokeWidth={2.25} /></span>
                </button>
              ) : (
                <input autoFocus onFocus={(e) => e.target.select()} value={naming} onChange={(e) => setNaming(e.target.value)} onBlur={saveName} onKeyDown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && (e.stopPropagation(), (keepName.current = true), e.currentTarget.blur()))} maxLength={40} placeholder={t("profile.yourNamePlaceholder")} aria-label={t("profile.yourNamePlaceholder")} name="profile-name" autoComplete="off" className="-ml-1.5 w-full rounded-lg bg-white/[0.08] px-1.5 font-sans text-[34px] leading-[1.1] font-black tracking-[-0.05em] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25)] outline-none placeholder:text-white/40" />
              )}
              {/* A long email goes onto its own line rather than being cut off, and the dot between them, hanging off its left edge, is clipped away there. */}
              <p className="flex flex-wrap overflow-hidden text-[13px] text-white/60">{profile?.handle && <span className="mr-4">@{profile.handle}</span>}<span className={`min-w-0 [overflow-wrap:anywhere] ${profile?.handle ? "relative -ml-4 pl-4 before:absolute before:left-0 before:w-4 before:text-center before:content-['·']" : ""}`}>{user.email}</span></p>
            </div>
          </div>
          <p className="mt-5 flex gap-4 text-[13px] text-white/60 tabular-nums">
            <span><b className="font-bold text-white">{fmtNumber(liked.length)}</b> {t("settings.statLiked")}</span>
            <span><b className="font-bold text-white">{fmtNumber(playlists.length)}</b> {tcWord("playlist", playlists.length)}</span>
            <span><b className="font-bold text-white">{fmtNumber(shared)}</b> {t("settings.statPublic")}</span>
          </p>
          <div className="mt-4 flex items-center gap-4">
            <button onClick={() => open({ name: "profile", id: user.id })} className="press h-9 rounded-full bg-white px-5 text-[13px] font-bold text-black">{t("settings.viewProfile")}</button>
            <button onClick={() => copyLink(profileLink())} className="press flex items-center gap-1.5 text-[13px] font-semibold text-white/70 hover:text-white"><Link size={14} />{t("profile.copyLink")}</button>
          </div>
        </div>
      </div>
      <Group>
        <HandleRow />
        <Row icon={Cloud} label={t("settings.librarySync")} detail={<span className="flex items-center gap-1.5"><span className={`size-1.5 shrink-0 rounded-full ${dot}`} />{status}</span>}><button onClick={() => (setSlow(true), void syncNow())} disabled={slow || !online} className={inline}>{t("settings.syncNow")}</button></Row>
      </Group>
      <SignInGroup />
      <PublicPlaylists />
      <Group footer={t("settings.accountPrivacyFooter")}>
        <Action kind="plain" icon={LogOut} label={t("dialogs.spSignOut")} detail={t("settings.signedInAsHandle", { who: profile?.handle ? `@${profile.handle}` : (user.email ?? "") })} onClick={() => leave()} />
        <Action kind="plain" icon={LogOut} label={t("settings.signOutEverywhere")} detail={t("settings.signOutEverywhereDetail")} onClick={() => leave(true)} />
        <Action kind="danger" icon={UserX} label={t("settings.deleteAccountEllipsis")} onClick={askDeleteAccount} />
      </Group>
    </>
  );
}
// How you sign in: your email and password, changed here, and the services you sign in with. A new email
// takes once you open the link sent to it; a new password may need a code from your inbox first.
function SignInGroup() {
  const t = useT(), lang = useLang();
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
      .catch((e) => notify({ warn: true, text: tr("settings.couldntConnectProvider", { provider: p === "discord" ? "Discord" : "Google" }), detail: say(e) }))
      .finally(() => setLinking(undefined));
  };
  const disconnectProvider = (p: "google" | "discord", label: string) => {
    warn(t("settings.disconnectProviderAsk", { provider: label }), t("common.disconnect"), () => {
      setLinking(p);
      void unlinkProvider(p)
        .then(() => setAsked((a) => a + 1))
        .catch((e) => notify({ warn: true, text: tr("settings.couldntDisconnectProvider", { provider: label }), detail: say(e) }))
        .finally(() => setLinking(undefined));
    }, t("settings.disconnectProviderDetail"));
  };
  const save = () =>
    edit === "email"
      ? run(() => changeEmail(value.trim()).then(() => (start(undefined), setAsked((a) => a + 1), notify({ text: tr("settings.checkYourEmail"), detail: tr("settings.checkEmailOpenLink", { email: value.trim() }) }))))
      : run(() => changePassword(value, code).then((r) => (r === "code" ? setCode("") : (start(undefined), notify({ text: password ? tr("settings.passwordChanged") : tr("settings.passwordAdded"), detail: tr("settings.useNextSignIn") })))));
  const ok = !busy && (edit === "email" ? /\S+@\S+\.\S+/.test(value) && value.trim() !== email : value.length >= 8 && (code === undefined || code.length >= 6));
  const editor = edit && (
    <form key="edit" onSubmit={(e) => (e.preventDefault(), ok && save())} className="animate-enter py-3">
      <div className="flex items-center gap-2">
        {code === undefined ? (
          edit === "email"
            ? <input autoFocus type="email" value={value} onChange={(e) => setValue(e.target.value)} placeholder={t("settings.newEmailPlaceholder")} aria-label={t("settings.newEmailPlaceholder")} name="new-email" autoComplete="email" className={`${field} min-w-0 flex-1`} />
            : <input autoFocus type="password" value={value} onChange={(e) => setValue(e.target.value)} placeholder={t("settings.newPasswordPlaceholder")} aria-label={t("settings.newPasswordAria")} name="new-password" autoComplete="new-password" className={`${field} min-w-0 flex-1`} />
        ) : (
          <input autoFocus inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder={t("dialogs.codeFromEmail")} aria-label={t("dialogs.codeFromEmail")} name="one-time-code" autoComplete="one-time-code" className={`${field} min-w-0 flex-1 tracking-[0.2em]`} />
        )}
        <button type="button" onClick={() => start(undefined)} className={inline}>{t("common.cancel")}</button>
        <button disabled={!ok} className={commit}>{busy ? t("profile.savingEllipsis") : edit === "email" ? t("settings.sendLink") : code === undefined ? t("profile.save") : t("settings.confirm")}</button>
      </div>
      <p className={`mt-1.5 pl-0.5 text-xs ${error ? "text-tomato-ink" : "text-muted"}`}>{error || (code !== undefined ? t("settings.codeSentSecurity", { email: email ?? "" }) : edit === "email" ? t("settings.emailChangeExplain") : t("settings.staySignedIn"))}</p>
    </form>
  );
  return (
    <Group title={t("settings.signInSecurity")}>
      <Row icon={Mail} label={t("signin.email")} detail={user?.new_email ? t("settings.waitingConfirmEmail", { email: user.new_email }) : email}>{edit !== "email" && <button onClick={() => start("email")} className={inline}>{t("settings.change")}</button>}</Row>
      {edit === "email" && editor}
      <Row icon={KeyRound} label={t("signin.password")} detail={password ? t("settings.passwordForEmail") : t("settings.passwordOrProvider", { providers: others.length ? new Intl.ListFormat(lang, { type: "disjunction" }).format(others) : t("settings.aLink") })}>{edit !== "password" && <button onClick={() => start("password")} className={inline}>{password ? t("settings.change") : t("dialogs.add")}</button>}</Row>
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
            detail={info ? <span className="flex items-center gap-1.5"><span className="size-1.5 shrink-0 rounded-full bg-[#30d158]" />{typeof info === "string" ? t("settings.connectedAs", { info }) : t("settings.connected")}</span> : t("settings.signInWithProvider", { provider: label })}
          >
            {info ? (
              canDisconnect && <button disabled={busy || !!linking} onClick={() => disconnectProvider(p, label)} className={inline}>{linking === p ? t("settings.disconnecting") : t("common.disconnect")}</button>
            ) : (
              <button disabled={busy || !!linking} onClick={() => connectProvider(p)} className={inline}>{linking === p ? (inApp ? t("settings.finishInBrowser") : t("settings.connecting")) : t("social.connect")}</button>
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
  const t = useT();
  const playlists = useLibrary((s) => s.playlists);
  const [isOpen, setIsOpen] = useState(false);
  const shared = playlists.filter((p) => p.public);
  if (!playlists.length) return <Group title={t("profile.publicPlaylists")} footer={t("settings.publicPlaylistsEmptyFooter")} />;
  return (
    <Group title={t("profile.publicPlaylists")} footer={t("settings.publicPlaylistsFooter")}>
      <Row
        lead={
          <span className="flex shrink-0 -space-x-4">
            {shared.length ? shared.slice(0, 3).map((p) => <span key={p.id} className="block size-8 overflow-hidden rounded-md shadow-[0_0_0_2px_var(--color-paper)]"><PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} small /></span>) : <span className="grid size-8 place-items-center rounded-md bg-ink/[0.07] text-muted"><Globe size={15} /></span>}
          </span>
        }
        label={shared.length ? t("settings.nOfTotalPublic", { shared: fmtNumber(shared.length), total: fmtNumber(playlists.length) }) : t("settings.allPrivate")}
        detail={shared.length ? shared.map((p) => p.name).join(", ") : t("settings.onlyYouCanSee")}
      >
        <button onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className={inline}>{isOpen ? t("common.done") : t("settings.choose")}</button>
      </Row>
      {isOpen && (
        <div className="grid animate-enter grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-x-3 gap-y-4 py-4">
          {playlists.map((p) => (
            <button key={p.id} onClick={() => setPublic(p.id, !p.public)} onContextMenu={(e) => p.public && (e.preventDefault(), popup([{ text: t("profile.copyLink"), icon: Link, action: () => copyLink(playlistLink(p.id)) }]))} aria-pressed={!!p.public} title={p.public ? t("settings.publicTitle") : t("settings.privateTitle")} className="press group/pl min-w-0 text-left">
              <span className={`relative block aspect-square overflow-hidden rounded-lg transition-[opacity,box-shadow] duration-200 ${p.public ? "shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-accent)]" : "opacity-55 group-hover/pl:opacity-90"}`}>
                <PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} small />
                {p.public && <span className="absolute right-1.5 bottom-1.5 grid size-5 animate-enter place-items-center rounded-full bg-accent text-paper"><Globe size={12} strokeWidth={2.5} /></span>}
              </span>
              <span className="mt-1.5 block truncate text-xs font-medium">{p.name}</span>
              <span className="block text-[11px] text-muted">{p.public ? t("settings.publicBadge") : t("settings.privateBadge")}</span>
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
  const t = useT();
  const mine = useAccount((s) => s.profile?.handle ?? "");
  const [handle, setHandle] = useState(mine);
  useEffect(() => setHandle(mine), [mine]);
  const changed = handle !== mine;
  const free = useFree(changed ? handle : "");
  const [busy, setBusy] = useState(false);
  const ok = changed && handle.length >= 3 && free !== false && !busy;
  const save = () => (setBusy(true), claimHandle(handle).then(() => notify({ text: tr("settings.usernameSaved"), detail: tr("settings.youreHandle", { handle }) }), report).finally(() => setBusy(false)));
  const detail = !changed ? (mine ? t("settings.handleOnProfile") : t("settings.handlePickProfile")) : handle.length < 3 ? t("settings.handleLettersNumbers") : free === false ? <span className="text-tomato-ink">{t("signin.handleTaken")}</span> : free === true ? t("signin.handleFree") : free === "error" ? t("signin.handleCheckError") : t("signin.checking");
  return (
    <Row icon={AtSign} label={t("signin.username")} detail={detail}>
      <span className="relative">
        <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[13px] text-muted">@</span>
        <input value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} onKeyDown={(e) => e.key === "Enter" && ok && save()} placeholder={t("profile.usernamePlaceholder")} aria-label={t("signin.username")} name="username" autoComplete="off" spellCheck={false} className={`${field} w-40 pl-6`} />
      </span>
      {changed && <button onClick={save} disabled={!ok} className={commit}>{busy ? t("profile.savingEllipsis") : t("profile.save")}</button>}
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
type LandKind = "liked" | "playlists" | "albums" | "artists" | "plays" | "recent";
const LANDS: Record<LandKind, [LucideIcon, PlainKey]> = { liked: [Heart, "welcome.likedSongs"], playlists: [ListMusic, "app.playlists"], albums: [Disc3, "app.albums"], artists: [MicVocal, "app.artists"], plays: [Clock, "settings.land.plays"], recent: [Clock, "dialogs.spRecentPlays"] };
// A service that brings your library in gets a whole card: tinted in its colour with its mark cropped large in the
// corner, its name in display type, whether you're in, what comes over, and one big button in its colour.
// who: the account you're signed in as, its picture (or initial) with the green connected dot, name and handle, in place of the status line.
type Who = { name: string; sub?: string; photo?: string };
function Service({ brand, tile, mark, name, live, status, who, brings, footer, children, more }: { brand: string; tile: ReactNode; mark: ReactNode; name: string; live: boolean; status: ReactNode; who?: Who; brings: LandKind[]; footer: ReactNode; children: ReactNode; more?: ReactNode }) {
  const t = useT();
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
              <span title={t("settings.connected")} className="absolute right-0 bottom-0 size-3 rounded-full bg-[#30d158] ring-2 ring-[color-mix(in_oklab,var(--b)_10%,var(--color-paper))]" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight">{who.name}</div>
              <div className="truncate text-[13px] text-muted">{who.sub ?? status}</div>
            </div>
          </div>
        ) : <p key={`s${live}`} className={`mt-2.5 flex items-center gap-1.5 text-[13px] text-muted ${fadeIn}`}>{live && <span className="size-1.5 rounded-full bg-[#30d158]" />}{status}</p>}
        <ul aria-label={t("settings.whatComesOver")} className="mt-4 flex flex-wrap gap-x-4 gap-y-2">{brings.map((b) => { const [I, key] = LANDS[b]; return <li key={b} className="flex items-center gap-1.5 text-[13px] font-semibold text-ink/80"><I size={15} aria-hidden className="text-(--b)" />{t(key)}</li>; })}</ul>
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
  const t = useT();
  const { listenBrainzToken, lastfmSessionKey, lastfmUsername, discordRpc, history } = useSettings();
  const sp = useSpotify(), ytm = useYtMusic((s) => !!(s.cookie || s.auth));
  const spOAuth = !!sp.refresh;
  const now = useStore((s) => s.queue[s.index]);
  const set = useSettings.setState;
  const [token, setToken] = useState("");
  const [lastfm, setLastfm] = useState<{ token?: string; busy?: boolean; error?: string }>({});
  const step = (run: () => Promise<string | undefined>) => {
    setLastfm((s) => ({ ...s, busy: true, error: undefined }));
    run().then((tok) => setLastfm({ token: tok }), (e) => setLastfm((s) => ({ token: s.token, error: e instanceof Error ? e.message : tr("settings.couldntReachLastfm") })));
  };
  // While you're on Last.fm's page, ask every 3 s whether you've allowed Mixtape; it connects the moment you do.
  useEffect(() => {
    if (!lastfm.token || lastfmSessionKey) return;
    const tok = lastfm.token, id = setInterval(() => lastfmAuthFinish(tok).then((ok) => ok && setLastfm({}), (e) => (clearInterval(id), setLastfm({ error: e instanceof Error ? e.message : tr("settings.couldntReachLastfm") }))), 3000);
    return () => clearInterval(id);
  }, [lastfm.token, lastfmSessionKey]);
  const linkBrainz = () => token && (set({ listenBrainzToken: token }), setToken(""), notify({ text: tr("settings.connectedListenBrainz") }));
  // Who you're signed in as: Spotify's picture once for a sign-in from before it was kept, YouTube's each time.
  const [yt, setYt] = useState<YtWho>();
  useEffect(() => void (spOAuth && sp.name && sp.photo === undefined && whoAmI().catch(() => {})), [spOAuth, sp.name, sp.photo]);
  useEffect(() => { setYt(undefined); if (ytm) void ytWho().then(setYt, (e) => console.warn("ytWho:", e)); }, [ytm]);
  return (
    <>
      <h3 className="mb-2 pl-1 text-[15px] font-semibold tracking-tight">{t("settings.bringYourLibrary")}</h3>
      <Service brand="#1ed760" name="Spotify" live={!!sp.name} status={spOAuth ? t("settings.signedInAsName", { name: sp.name ?? "" }) : sp.name ? t("settings.profileLinked") : t("settings.notConnected")} who={sp.name ? { name: sp.name, sub: spOAuth ? (sp.id && sp.id.length < 20 && sp.id !== sp.name ? `@${sp.id}` : t("settings.signedInToSpotify")) : sp.id ? t("dialogs.spHandlePublic", { id: sp.id }) : t("settings.spotifyProfile"), photo: sp.photo || undefined } : undefined} brings={spOAuth ? ["liked", "playlists", "albums", "artists", "plays"] : ["playlists", "liked", "albums", "artists"]}
        tile={<BrandTile bg="#000" fg="#1ed760" size={56}><Glyph d={SPOTIFY} className="size-9" /></BrandTile>} mark={<Glyph d={SPOTIFY} />}
        footer={spOAuth ? t("settings.spOAuthFooter") : sp.name ? t("settings.spProfileFooter") : t("settings.spEmptyFooter")}
        more={spOAuth && sp.name && <Toggle icon={HistoryIcon} label={t("settings.bringPlaysHistory")} detail={history ? t("settings.bringPlaysHistoryOn") : t("dialogs.spHistoryOffSettings")} on={!sp.paused && holds(HISTORY, sp.scope)} onChange={(on) => void syncPlays(on).catch(report)} />}>
        {sp.name ? (
          <>
            <button onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} className={`${big} bg-[#1ed760] text-black`}><Import size={16} aria-hidden />{t("settings.importLibraryEllipsis")}</button>
            <button onClick={disconnect} className={offKey}>{spOAuth ? t("dialogs.spSignOut") : t("common.disconnect")}</button>
          </>
        ) : (
          <button onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} className={`${big} bg-[#1ed760] text-black`}>{t("settings.connectSpotify")}</button>
        )}
      </Service>
      <Service brand="#ff0000" name="YouTube Music" live={ytm} status={ytm ? t("settings.signedInGoogle") : t("settings.notConnected")} who={yt && { name: yt.name, sub: yt.email ?? yt.handle, photo: yt.photo }} brings={["liked", "playlists"]}
        tile={<BrandTile bg="#f00" size={56}><Glyph d={YTM} className="size-14" /></BrandTile>} mark={<Glyph d={YTM} className="scale-[1.7]" />} more={<YtSwitches on={ytm} />}
        footer={ytm ? t("settings.ytConnectedFooter", { where: inApp ? t("settings.ytWhereDesktop") : t("settings.ytWhereWeb") }) : t("settings.ytEmptyFooter")}>
        {ytm ? <button onClick={() => void importYouTubeMusic()} className={`${big} bg-[#f00] text-white`}><Import size={16} aria-hidden />{t("settings.importLibraryEllipsis")}</button> : <button onClick={() => useStore.setState({ dialog: { kind: "youtube" } })} className={`${big} bg-[#f00] text-white`}>{t("settings.connectYtm")}</button>}
        {ytm && <button onClick={() => { const out = () => useYtMusic.setState({ cookie: undefined, auth: undefined }); warn(t("settings.disconnectYtmAsk"), t("settings.removeMusic"), () => (out(), dropImports("YouTube Music")), t("settings.disconnectYtmDetail"), undefined, { label: t("settings.keepMusic"), then: out }); }} className={offKey}>{t("common.disconnect")}</button>}
      </Service>
      <h3 className="mt-8 mb-2 pl-1 text-[15px] font-semibold tracking-tight">{t("settings.scrobblingAndStatus")}</h3>
      <Hookup brand="#d51007" name="Last.fm" tile={<BrandTile bg="#d51007" size={40}><Glyph d={LASTFM} className="size-6" /></BrandTile>} step={lastfmSessionKey ? "in" : lastfm.token ? "allow" : "out"}
        status={lastfmSessionKey ? t("settings.lastfmScrobbling", { user: lastfmUsername ?? "" }) : lastfm.error ?? (lastfm.token ? t("settings.lastfmWaiting") : t("settings.lastfmIdle"))}>
        {lastfmSessionKey ? (
          <>
            <button onClick={() => void importLastfm()} className={toPill(commit)}>{t("settings.importLibraryEllipsis")}</button>
            <button onClick={lastfmSignOut} className={toPill(inline)}>{t("common.disconnect")}</button>
          </>
        ) : lastfm.token ? (
          <button onClick={() => setLastfm({})} className="press h-7 px-2 text-[13px] font-semibold text-muted transition-colors hover:text-ink">{t("common.cancel")}</button>
        ) : (
          <button onClick={() => step(lastfmAuthStart)} disabled={lastfm.busy} className={toPill(inline)}>{t("settings.connectEllipsis")}</button>
        )}
      </Hookup>
      <Hookup brand="#353070" name="ListenBrainz" tile={<BrandTile bg="#353070" size={40}><Ear size={21} /></BrandTile>} step={listenBrainzToken ? "in" : "out"}
        status={listenBrainzToken ? t("settings.lbScrobbling") : <>{t("settings.lbPasteBefore")}<a href="https://listenbrainz.org/settings/" onClick={(e) => (e.preventDefault(), openLink("https://listenbrainz.org/settings/"))} className="font-semibold text-ink underline decoration-ink/30 underline-offset-2 transition-colors hover:decoration-ink">listenbrainz.org/settings</a></>}>
        {listenBrainzToken ? (
          <>
            <button onClick={() => void importListenBrainz()} className={toPill(commit)}>{t("settings.importLibraryEllipsis")}</button>
            <button onClick={() => warn(t("settings.lbDisconnectAsk"), t("common.disconnect"), () => set({ listenBrainzToken: "" }), t("settings.lbDisconnectDetail"))} className={toPill(inline)}>{t("common.disconnect")}</button>
          </>
        ) : (
          <>
            <input type="text" autoComplete="off" data-1p-ignore data-lpignore="true" value={token} onChange={(e) => setToken(e.target.value.trim())} onKeyDown={(e) => e.key === "Enter" && linkBrainz()} placeholder={t("settings.lbTokenPlaceholder")} aria-label={t("settings.lbTokenAria")} className={`${toPill(field)} w-40 [-webkit-text-security:disc]`} />
            <button onClick={linkBrainz} disabled={!token} className={toPill(commit)}>{t("social.connect")}</button>
          </>
        )}
      </Hookup>
      {canHaveFiles && (
        <Hookup brand="#5865f2" name="Discord" tile={<BrandTile bg="#5865f2" size={40}><Glyph d={DISCORD} className="size-[22px]" /></BrandTile>}
          status={discordRpc ? t("settings.discordOnDetail") : t("settings.discordOffDetail")}
          below={discordRpc && now && (
            // What your friends see, as Discord shows it on your profile.
            <div className={`mt-3.5 flex items-center gap-3 rounded-[8px] bg-[#5865f2]/[0.08] p-2.5 ${fadeIn}`}>
              {now.thumb ? <img src={art(now.thumb, 96)} alt="" className="size-12 shrink-0 rounded-[5px] object-cover" /> : <span className="size-12 shrink-0 rounded-[5px] shadow-[inset_0_0_0_1px_rgb(128_128_128/0.3)]" />}
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-muted">{t("settings.listeningToMixtape")}</div>
                <div className="truncate text-[13px] font-semibold">{now.title}</div>
                <div className="truncate text-xs text-muted">{now.artists.map((a) => a.name).join(", ")}</div>
              </div>
            </div>
          )}>
          <Switch label={t("settings.showWhatListening")} on={discordRpc} onChange={(on) => (set({ discordRpc: on }), on || clearDiscordRpc())} />
        </Hookup>
      )}
    </>
  );
}
function Appearance() {
  const t = useT();
  const { theme, artworkAccent, reduceMotion, glass, zoom, look = "classic" } = useSettings();
  const canLiquid = useCanLiquid();
  const set = useSettings.setState;
  return (
    <>
      <Group title={t("settings.look")} footer={t("settings.lookFooter")}>
        <Looks label={t("settings.look")} cols="grid-cols-2">
          <Look label={t("settings.lookClassic")} on={look !== "nonchalant"} onPick={() => set({ look: "classic" })} shape="aspect-[2/1]"><Specimen /></Look>
          <Look label={t("settings.lookModern")} on={look === "nonchalant"} onPick={() => set({ look: "nonchalant" })} shape="aspect-[2/1]"><Specimen ns /></Look>
        </Looks>
      </Group>
      <Group title={t("profile.theme")}>
        <Looks label={t("profile.theme")} cols="grid-cols-3">
          <Look label={t("settings.themeSystem")} on={theme === "system"} onPick={() => set({ theme: "system" })}><Mini scheme="light" /><div className="absolute inset-0 [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]"><Mini scheme="dark" /></div></Look>
          <Look label={t("settings.themeLight")} on={theme === "light"} onPick={() => set({ theme: "light" })}><Mini scheme="light" /></Look>
          <Look label={t("settings.themeDark")} on={theme === "dark"} onPick={() => set({ theme: "dark" })}><Mini scheme="dark" /></Look>
        </Looks>
      </Group>
      <Group title={t("settings.accentColour")} footer={t("settings.accentFooter")}>
        <Looks label={t("settings.accentColour")} cols="grid-cols-2">
          <Look label={t("settings.accentOrange")} on={!artworkAccent} onPick={() => set({ artworkAccent: false })}><Mini /></Look>
          <Look label={t("settings.accentArtwork")} on={artworkAccent} onPick={() => set({ artworkAccent: true })}><Mini tint="var(--color-cobalt)" cover="linear-gradient(135deg, var(--color-sky), var(--color-cobalt))" /></Look>
        </Looks>
      </Group>
      {document.documentElement.classList.contains("mac") && look !== "nonchalant" && <Group title={t("menubar.window")} footer={`${t("settings.windowFooterBase")}${canLiquid ? t("settings.windowFooterLiquid") : ""}`}>
        <Looks label={t("menubar.window")} cols={canLiquid ? "grid-cols-3" : "grid-cols-2"}>
          <Look label={t("settings.windowSolid")} on={glass === false} onPick={() => set({ glass: false })}><Mini /></Look>
          <Look label={t("settings.windowGlass")} on={glass === true || glass === undefined} onPick={() => set({ glass: true })}><Mini glass /></Look>
          {canLiquid && <Look label={t("settings.windowLiquid")} on={glass === "liquid"} onPick={() => set({ glass: "liquid" })}><Mini glass="liquid" /></Look>}
        </Looks>
      </Group>}
      <Group title={t("settings.language")} footer={t("settings.languageDetail")}>
        <LanguageCards />
      </Group>
      <Group title={t("settings.interface")}>
        <Pick icon={Wind} label={t("settings.reduceMotion")} detail={t("settings.reduceMotionDetail")} value={reduceMotion} options={[["system", t("settings.themeSystem")], ["on", t("social.on")], ["off", t("common.off")]]} onPick={(reduceMotion) => set({ reduceMotion })} />
        {canHaveFiles && <Choose icon={ZoomIn} label={t("settings.size")} detail={t("settings.sizeDetail")} value={String(zoomStep(zoom))} options={ZOOMS.map((z) => [String(z), `${Math.round(z * 100)}%`] as const)} onPick={(z) => set({ zoom: Number(z) })} />}
      </Group>
      {canHaveFiles && isMac && <><LiveWallpaper /><MenuBarPlayer /></>}
    </>
  );
}
function LanguageCards() {
  const t = useT();
  const pref = useLangPref();
  const active = useLang();
  const detected = detectLang();
  const ns = useSettings((s) => s.look) === "nonchalant";
  const display = useMemo(() => new Intl.DisplayNames([active], { type: "language" }), [active]);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const sub = (code: Lang) => (code === active ? code.toUpperCase() : cap(display.of(code) ?? code.toUpperCase()));
  const items: { id: "system" | Lang; flag: Lang; title: string; subtitle: string; sys?: boolean }[] = [
    { id: "system", flag: detected, title: t("settings.themeSystem"), subtitle: LANG_NAMES[detected], sys: true },
    ...LANGS.map((code) => ({ id: code, flag: code, title: LANG_NAMES[code], subtitle: sub(code) })),
  ];
  return (
    <div role="radiogroup" aria-label={t("settings.language")} className="grid grid-cols-2 gap-2.5 py-3.5 sm:grid-cols-4">
      {items.map((item) => {
        const on = pref === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setLang(item.id)}
            className={`press group relative flex flex-col items-start rounded-[10px] p-3 text-left transition-all duration-150 ${
              ns
                ? on
                  ? "bg-(--ns-a)/[0.08] shadow-[0_0_0_2px_var(--ns-a),0_8px_24px_-10px_var(--ns-a)]"
                  : "bg-ink/[0.03] shadow-[0_0_0_1px_var(--ns-ring)] hover:bg-ink/[0.06]"
                : on
                  ? "bg-(--set-raised) shadow-[0_0_0_2px_var(--color-ink)]"
                  : "bg-(--set-raised) shadow-[0_0_0_1px_rgb(128_128_128/0.25)] hover:shadow-[0_0_0_1px_rgb(128_128_128/0.55)]"
            }`}
          >
            <div className="relative">
              <LangFlag lang={item.flag} className="h-[22px] w-[33px] rounded-[4px] shadow-[0_2px_8px_-2px_rgb(0_0_0/0.28)]" />
              {item.sys && (
                <span aria-hidden className="absolute -right-1.5 -bottom-1 grid size-[15px] place-items-center rounded-full bg-paper/95 text-ink shadow-xs ring-1 ring-ink/15">
                  <Globe size={9.5} strokeWidth={2.4} />
                </span>
              )}
            </div>
            <div className={`mt-2.5 w-full truncate text-[13.5px] font-semibold ${on && ns ? "text-(--ns-a)" : ""}`}>{item.title}</div>
            <div className="w-full truncate text-[11.5px] text-muted">{item.subtitle}</div>
            <span
              className={`absolute top-2 right-2 grid size-[18px] place-items-center rounded-full shadow-xs transition-[opacity,scale] duration-150 ease-out ${
                ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-ink text-paper"
              } ${on ? "" : "scale-50 opacity-0"}`}
            >
              <Check size={11} strokeWidth={3.5} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
const fill = (v: number, min: number, max: number) => ({ "--p": `${((v - min) / (max - min)) * 100}%` }) as CSSProperties;
// Old Mixtape's settings, made for here: a small grey title, a card of rows, and a note under it.
function Group({ title, footer, children }: { title?: string; footer?: ReactNode; children?: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <section className="ns-grp mb-6">
      {title && <h3 className="mb-2 pl-1 text-[15px] font-semibold tracking-tight">{title}</h3>}
      {rows.length > 0 && <div className="divide-y divide-ink/[0.07] rounded-[12px] bg-ink/[0.035] px-4 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-ink)_8%,transparent)]">{rows}</div>}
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
    <div className="ns-set flex min-h-[52px] flex-wrap items-center gap-x-3.5 gap-y-1.5 py-2.5">
      {(Icon || lead) && <span aria-hidden className={`grid min-w-6 shrink-0 place-items-center ${tone || "text-muted"} ${lead ? "" : "ns-ic"}`}>{lead ?? (Icon && <Icon size={16} />)}</span>}
      <div className="ns-t min-w-32 flex-1">
        <div className={`text-[14px] leading-snug font-[500] text-pretty transition-colors ${looking && label.toLowerCase().includes(looking) ? "text-brand-ink" : tone}`}>{label}</div>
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
  const t = useT(), lang = useLang();
  const p = useYtPrefs(), flip = (k: keyof typeof p) => (v: boolean) => useYtPrefs.setState({ [k]: v });
  // Going separate offers to take back what earlier imports brought; nothing goes without asking.
  const apart = (v: boolean) => {
    flip("separate")(v);
    const runs = useImports.getState().runs.filter((r) => r.from === "YouTube Music"), lists = useLibrary.getState().playlists.filter((x) => x.from === "YouTube Music").length, liked = new Set(runs.flatMap((r) => r.liked)).size;
    if (v && (lists || liked)) {
      const items = new Intl.ListFormat(lang).format([lists ? tc("playlist", lists) : "", liked ? tc("likedSong", liked) : ""].filter(Boolean));
      warn(t("settings.keepCopiesAsk"), t("settings.removeCopies"), () => dropImports("YouTube Music"), t("settings.keepCopiesDetail", { items }), undefined, { label: t("settings.keepInBoth"), then: () => {} });
    }
  };
  if (!on) return <Toggle icon={LogIn} label={t("settings.ytAskSignIn")} detail={t("settings.ytAskSignInDetail")} on={p.ask} onChange={flip("ask")} />;
  return <>
    <Toggle icon={AudioLines} label={t("settings.ytPlayThrough")} detail={t("settings.ytPlayThroughDetail")} on={p.play} onChange={flip("play")} />
    <Toggle icon={Split} label={t("settings.ytKeepSeparate")} detail={t("settings.ytKeepSeparateDetail")} on={p.separate} onChange={apart} />
    {!p.separate && <Toggle icon={RefreshCw} label={t("settings.ytSyncLibrary")} detail={t("settings.ytSyncLibraryDetail")} on={p.sync} onChange={flip("sync")} />}
    <Toggle icon={Heart} label={t("settings.ytLikesBothWays")} detail={t("settings.ytLikesBothWaysDetail")} on={p.likes} onChange={flip("likes")} />
    <Toggle icon={HistoryIcon} label={t("settings.ytSendPlays")} detail={t("settings.ytSendPlaysDetail")} on={p.plays} onChange={flip("plays")} />
    <Toggle icon={Radio} label={t("settings.ytPersonalRadio")} detail={t("settings.ytPersonalRadioDetail")} on={p.personal} onChange={flip("personal")} />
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
// Mixtape in miniature: the flush docked sidebar, playlist page, and full-width player bar.
// Its palette uses CSS variables so color-scheme repaints it across modern and legacy WebKit alike.
function Mini({ scheme, tint = "var(--color-brand)", cover = "linear-gradient(135deg, var(--color-lilac), var(--color-bubblegum))", glass }: { scheme?: "light" | "dark"; tint?: string; cover?: string; glass?: boolean | "liquid" }) {
  // Drawn the way the app draws each window (index.css html.mac.glass). Glass: the whole window frosts the desktop, the
  // sidebar and player a shade darker, the page solid. Liquid Glass: docked flush panes over the desktop, separated by thin seams.
  const liquid = glass === "liquid", rail = glass === true ? "bg-(--mini-rail)" : "bg-(--mini-bg)";
  const lens = liquid ? "relative isolate [clip-path:inset(0)]" : "";
  const see = liquid && <Desktop className="blur-[1.5px] saturate-[1.8] brightness-105" />;
  const seam = "border-[light-dark(rgb(0_0_0/0.1),rgb(255_255_255/0.12))]";
  const dim = "rounded-full bg-(--mini-dim)", ink = "bg-(--mini-ink)";
  return (
    <div className={`${scheme === "dark" ? "scheme-dark" : scheme ? "scheme-light" : ""} absolute inset-0 isolate flex [transform:translateZ(0)] flex-col gap-0 p-0 ${liquid ? "bg-(--mini-bg-liquid)" : glass ? "" : "bg-(--mini-bg)"}`}>
      {glass === true && <><Desktop /><i aria-hidden className="absolute inset-0 -z-10 bg-(--mini-glass) backdrop-blur-[6px] backdrop-saturate-150" /></>}
      <div className="flex min-h-0 flex-1 gap-0">
        <div className={`flex w-[16%] flex-col gap-[4px] px-[4px] pt-[5px] ${glass === true ? rail : liquid ? "" : "bg-(--mini-bg)"} ${lens}`}>
          {see}
          <div className="mb-[1px] flex gap-[2.5px] pl-[1px]">{["#ff5f57", "#febc2e", "#28c840"].map((c) => <i key={c} className="size-[3.5px] rounded-full" style={{ background: c }} />)}</div>
          <div className="flex flex-col items-center gap-[3.5px] px-[2px]">{[0, 1, 2].map((i) => <i key={i} className={`h-[3px] w-full rounded-[1.5px] ${i ? "bg-(--mini-dim2)" : ink}`} />)}</div>
        </div>
        <div className={`flex min-w-0 flex-1 flex-col gap-[5px] overflow-hidden rounded-bl-[4px] border-b border-l p-[7px] ${seam} ${liquid ? lens : "bg-(--mini-page)"}`}>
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
      <div className={`flex h-[18%] items-center gap-[5px] px-[5px] py-[2.5px] ${glass === true ? rail : ""} ${lens}`}>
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
function MenuBarMock({ mode }: { mode: "off" | "icon" | "song" | "lyrics" }) {
  const t = useT();
  const text = mode === "song" ? "Neon Rain · Kaia Bloom" : mode === "lyrics" ? t("settings.menuBarMockLine") : "";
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
                <span className="flex h-7 items-center gap-1.5 rounded-full bg-white/15 px-2.5 text-[11px] opacity-80"><SearchIcon size={12} />{t("bar.playAnything")}</span>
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
  const t = useT();
  const { crossfade, autoplay, resumeQueue, pauseOnDevice, dropQueued, speed, explicit, releaseAlerts } = useSettings();
  const set = useSettings.setState;
  return (
    <>
      <Group title={t("settings.transitions")}>
        <Toggle icon={AudioWaveform} label={t("settings.crossfade")} detail={t("settings.crossfadeDetail")} on={!!crossfade} onChange={(on) => set({ crossfade: on ? 6 : 0 })} />
        {crossfade > 0 && <Slide icon={Timer} label={t("settings.crossfadeLength")} value={crossfade} min={1} max={12} show={t("settings.secondsUnit", { n: fmtNumber(crossfade) })} onChange={(crossfade) => set({ crossfade })} />}
      </Group>
      <Group title={t("app.queue")}>
        <Toggle icon={Endless} label={t("settings.autoplay")} detail={t("settings.autoplayDetail")} on={autoplay} onChange={(autoplay) => set({ autoplay })} />
        <Toggle icon={ListRestart} label={t("settings.resumeQueue")} detail={t("settings.resumeQueueDetail")} on={resumeQueue} onChange={(resumeQueue) => set({ resumeQueue })} />
        <Toggle icon={ListX} label={t("settings.dropQueued")} detail={t("settings.dropQueuedDetail")} on={dropQueued} onChange={(dropQueued) => set({ dropQueued })} />
      </Group>
      <Group title={t("settings.explicitSongs")} footer={t("settings.explicitFooter")}>
        <Choose icon={ShieldCheck} label={t("settings.explicitSongs")} value={explicit} options={[["play", t("common.play")], ["clean", t("settings.explicitClean")], ["skip", t("dialogs.skip")]] as const} onPick={(explicit) => set({ explicit })} />
      </Group>
      <Group title={t("settings.devices")}>
        <Toggle icon={Headphones} label={t("settings.pauseHeadphones")} detail={t("settings.pauseHeadphonesDetail")} on={pauseOnDevice} onChange={(pauseOnDevice) => set({ pauseOnDevice })} />
      </Group>
      <Group title={t("settings.newReleases")} footer={t("settings.newReleasesFooter")}>
        <Toggle icon={Bell} label={t("settings.releaseAlerts")} detail={t("settings.releaseAlertsDetail")} on={releaseAlerts} onChange={(on) => void (on ? allowAlerts() : Promise.resolve(true)).then((ok) => (ok ? (set({ releaseAlerts: on }), on && void watchReleases()) : notify({ text: tr("settings.notificationsOff", { where: canHaveFiles ? tr("settings.systemAdj") : tr("settings.browsersPoss") }) })))} />
      </Group>
      <Group title={t("app.panelSpeed")} footer={t("settings.speedFooter")}>
        <Choose icon={Gauge} label={t("app.playbackSpeed")} value={String(speed)} options={SPEEDS.map((s) => [s, s === "1" ? t("settings.normal") : `${s}×`] as const)} onPick={(s) => set({ speed: +s })} />
      </Group>
    </>
  );
}
const EQ_PRESET_KEYS: Record<string, PlainKey> = {
  Flat: "settings.eq.Flat", Acoustic: "settings.eq.Acoustic", "Bass Boost": "settings.eq.BassBoost", "Bass Reducer": "settings.eq.BassReducer",
  Classical: "settings.eq.Classical", Dance: "settings.eq.Dance", Deep: "settings.eq.Deep", Electronic: "settings.eq.Electronic",
  "Hip-Hop": "settings.eq.HipHop", Jazz: "settings.eq.Jazz", "Late Night": "settings.eq.LateNight", Latin: "settings.eq.Latin",
  Loudness: "settings.eq.Loudness", Lounge: "settings.eq.Lounge", Piano: "settings.eq.Piano", Pop: "settings.eq.Pop",
  "R&B": "settings.eq.RnB", Rock: "settings.eq.Rock", "Small Speakers": "settings.eq.SmallSpeakers", "Spoken Word": "settings.eq.SpokenWord",
  "Treble Boost": "settings.eq.TrebleBoost", "Treble Reducer": "settings.eq.TrebleReducer", Vocal: "settings.eq.Vocal",
};
function AudioPane() {
  const t = useT();
  const { quality, ahead, browse, normalize, eq, eqOn } = useSettings();
  const set = useSettings.setState;
  const preset = Object.entries(EQ_PRESETS).find(([, g]) => g.every((v, i) => v === eq[i]))?.[0] ?? "";
  return (
    <>
      <Group title={t("settings.streaming")}>
        <Pick icon={Radio} label={t("settings.streamingQuality")} detail={t("settings.streamingQualityDetail")} value={quality} options={[["high", t("settings.qualityHigh")], ["low", t("settings.qualityLow")]]} onPick={(quality) => set({ quality })} />
      </Group>
      <Group title={t("settings.smoothPlayback")} footer={t("settings.smoothPlaybackFooter")}>
        <Pick icon={CloudDownload} label={t("settings.fetchAhead")} detail={t("settings.fetchAheadDetail")} value={ahead} options={[[0, t("common.off")], [1, fmtNumber(1)], [3, fmtNumber(3)], [5, fmtNumber(5)], [25, t("common.repeatModeAll")]]} onPick={(ahead) => set({ ahead })} />
        <Toggle icon={MousePointer2} label={t("settings.fetchWhileBrowsing")} detail={t("settings.fetchWhileBrowsingDetail")} on={browse} onChange={(browse) => set({ browse })} />
      </Group>
      <Group title={t("app.panelSound")}>
        <Toggle icon={AudioLines} label={t("settings.normalizeVolume")} detail={t("settings.normalizeVolumeDetail")} on={normalize} onChange={(normalize) => set({ normalize })} />
      </Group>
      <Group title={t("app.equalizer")} footer={t("settings.eqFooter")}>
        <Toggle icon={SlidersVertical} label={t("app.equalizer")} detail={t("settings.eqDetail")} on={eqOn} onChange={(eqOn) => set({ eqOn })} />
        <Choose icon={AudioWaveform} label={t("settings.preset")} value={preset} options={[...Object.keys(EQ_PRESETS).map((n) => [n, EQ_PRESET_KEYS[n] ? t(EQ_PRESET_KEYS[n]) : n] as const), ...(preset ? [] : [["", t("profile.theme.custom")] as const])]} onPick={(n) => n && set({ eq: EQ_PRESETS[n as keyof typeof EQ_PRESETS], eqOn: true })} />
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
  const optKey = options.map(([, text]) => text).join("\0");
  useLayoutEffect(() => {
    const sync = () => {
      const b = box.current?.querySelector<HTMLElement>("[aria-checked=true]");
      setThumb(b ? { x: b.offsetLeft, w: b.offsetWidth } : undefined);
    };
    sync();
    if (line && box.current && !box.current.dataset.ready) requestAnimationFrame(() => box.current && (box.current.dataset.ready = ""));
    const ro = box.current ? new ResizeObserver(sync) : undefined;
    if (ro && box.current) ro.observe(box.current);
    return () => ro?.disconnect();
  }, [value, line, optKey]);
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
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`ns-sw relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? "bg-ink" : "bg-ink/[0.12]"}`}>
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
  const t = useT();
  const { eq, eqOn, crossfade, normalize } = useSettings(), set = useSettings.setState;
  const preset = eqOn && Object.entries(EQ_PRESETS).find(([, g]) => g.every((v, i) => v === eq[i]))?.[0];
  return (
    <>
      <PanelHead title={t("app.equalizer")} detail={t("settings.eqDrawDetail")}><Switch label={t("app.equalizer")} on={eqOn} onChange={(eqOn) => set({ eqOn })} /></PanelHead>
      <div style={{ maskImage: "linear-gradient(90deg, black 85%, transparent)" }} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pr-8 [scrollbar-width:none]">
        {Object.keys(EQ_PRESETS).map((n) => (
          <button key={n} onClick={() => set({ eq: EQ_PRESETS[n], eqOn: true })} aria-pressed={preset === n} className={`press h-7 shrink-0 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap transition-colors ${preset === n ? "bg-ink text-paper" : "bg-ink/[0.06] hover:bg-ink/[0.1]"}`}>{EQ_PRESET_KEYS[n] ? t(EQ_PRESET_KEYS[n]) : n}</button>
        ))}
      </div>
      <DrawEq eq={eq} on={eqOn} onChange={(eq) => set({ eq, eqOn: true })} />
      <div className="mt-4 border-t border-ink/10" />
      <PanelSwitch label={t("settings.crossfade")} detail={t("settings.crossfadeDetail")} on={!!crossfade} onChange={(on) => set({ crossfade: on ? 6 : 0 })} />
      {crossfade > 0 && (<><Fades s={crossfade} /><Dial label={t("settings.crossfadeLength")} value={crossfade} min={1} max={12} step={1} major={1} gap={30} reset={6} text={(v) => t("settings.secondsUnit", { n: fmtNumber(v) })} onChange={(crossfade) => set({ crossfade })} /></>)}
      <PanelSwitch label={t("settings.normalizeVolume")} detail={t("settings.eqNormalizeDetail")} on={normalize} onChange={(normalize) => set({ normalize })} />
    </>
  );
}
// A song's lyrics timing on a ruler, five seconds either way, and back to 0. Kept for this song only.
export function TimingPanel({ track }: { track: Track }) {
  const t = useT();
  const by = useTiming((s) => s.songs[songKey(track)] ?? 0), sec = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x)}s`;
  return (
    <>
      <PanelHead title={t("np.lyricsTiming")}><button onClick={() => nudgeLyrics(track, null)} disabled={!by} className="press h-7 rounded-full px-3 text-[13px] font-semibold text-muted enabled:hover:bg-ink/[0.06] enabled:hover:text-ink disabled:opacity-35">{t("settings.reset")}</button></PanelHead>
      <p aria-live="polite" className="mb-2 text-center text-4xl font-bold tracking-tight tabular-nums">{by ? `${by > 0 ? "+" : "−"}${Math.abs(by).toFixed(2)}s` : "0.00s"}</p>
      <Dial label={t("np.lyricsTiming")} value={by} min={-5} max={5} step={0.05} major={20} gap={8} reset={0} text={sec} onChange={(v) => nudgeLyrics(track, v - by)} />
      <div className="mt-1 flex justify-between text-xs font-semibold text-muted">
        <button onClick={() => nudgeLyrics(track, -0.25)} className="press -mx-1.5 rounded-full px-1.5 py-0.5 hover:bg-ink/[0.06] hover:text-ink">{t("settings.earlier")}</button>
        <button onClick={() => nudgeLyrics(track, 0.25)} className="press -mx-1.5 rounded-full px-1.5 py-0.5 hover:bg-ink/[0.06] hover:text-ink">{t("settings.later")}</button>
      </div>
    </>
  );
}
// The player bar's Speed panel: a record that spins at the song's speed over a ruler from 0.5× to 2×, and Vinyl.
// The switch goes back to normal speed, and on again to the speed you last picked.
let lastSpeed = 1.25;
export function SpeedPanel() {
  const t = useT();
  const { speed, vinyl } = useSettings(), paused = usePaused(), set = (x: number) => useSettings.setState({ speed: Math.round(Math.min(2, Math.max(0.5, x)) * 100) / 100 });
  if (speed !== 1) lastSpeed = speed;
  return (
    <>
      <PanelHead title={t("app.panelSpeed")}><Switch label={t("app.panelSpeed")} on={speed !== 1} onChange={(on) => set(on ? lastSpeed : 1)} /></PanelHead>
      <div className="mb-2 flex items-center justify-center gap-5">
        <span aria-hidden style={{ animationDuration: `${1.8 / speed}s`, animationPlayState: paused ? "paused" : "running", background: "conic-gradient(from 0deg, transparent 0 40deg, rgb(255 255 255/0.18) 60deg, transparent 80deg 220deg, rgb(255 255 255/0.12) 240deg, transparent 260deg), repeating-radial-gradient(circle, #111 0 2px, #1d1d1d 2px 3px)" }} className="grid size-16 animate-spin place-items-center rounded-full shadow-lg ring-1 ring-black/40">
          <i className="grid size-6 place-items-center rounded-full bg-accent"><i className="size-1.5 rounded-full bg-paper" /></i>
        </span>
        <p aria-live="polite" className="w-28 text-4xl font-bold tracking-tight tabular-nums">{speed.toFixed(2)}×</p>
      </div>
      <Dial label={t("app.playbackSpeed")} value={speed} min={0.5} max={2} step={0.05} major={5} gap={14} reset={1} lazy text={(v) => `${v}×`} onChange={set} />
      <PanelSwitch label={t("settings.linkSpeedPitch")} detail={t("settings.vinylStyle")} on={vinyl} onChange={(vinyl) => useSettings.setState({ vinyl })} />
    </>
  );
}
// Where this song's lyrics come from: the best one found (Automatic), or one source picked for it alone.
// Each source as a card playing this moment's line from its own lyrics, word by word where it times words,
// so you can see which fits before you pick it. Automatic goes back to the best one found.
// It starts over for each song (keyed by it), so a skip never shows the last song's cards or answers.
export function SourcePanel({ track, lyrics }: { track: Track; lyrics?: Lyrics | null }) {
  const t = useT();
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
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(id); }, []); // the previews follow the song ten times a second, not every frame
  const matched = useMatchedSong(track);
  const pickSourceRow = (id?: LyricsSource) => pin !== id && pickSource(track, id), now = audio.currentTime;
  const rowCard = (on: boolean) => `press block w-full rounded-xl p-3 text-left transition-[background-color,box-shadow] duration-200 ${on ? "bg-accent/15 ring-1 ring-accent/60" : "bg-ink/[0.04] hover:bg-ink/[0.07]"}`;
  return (
    <>
      <PanelHead title={t("np.lyricsSource")} detail={lyrics === undefined ? t("settings.lookingEllipsis") : lyrics ? t("settings.showingSource", { source: lyrics.source === "you" ? t("settings.yours") : lyrics.source.replace(" Cloud Music", "") }) : t("settings.noneFound")}><button onClick={() => look(true)} className="press h-7 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink">{t("np.lookAgain")}</button></PanelHead>
      {matched && (
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-ink/[0.04] px-3 py-2 text-xs">
          <span className="min-w-0 flex-1 truncate font-medium text-ink/80">{t("np.matchedTo", { title: matched.title })}</span>
          <button onClick={() => matchLyrics(track)} className="press shrink-0 font-semibold text-accent hover:underline">{t("np.clearMatch")}</button>
        </div>
      )}
      <div role="radiogroup" aria-label={t("np.lyricsSource")} className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {!own && (
          <button role="radio" aria-checked={!pin} onClick={() => pickSourceRow()} className={`${rowCard(!pin)} flex items-center gap-3 py-2.5`}>
            <AudioLines size={16} className={`shrink-0 ${pin ? "text-muted" : "text-accent"}`} />
            <span className="min-w-0 flex-1 text-sm font-semibold">{t("settings.automatic")}</span>
          </button>
        )}
        {([...(own ? [[undefined, t("settings.thisFile"), ""]] : []), ...LYRIC_SOURCES.map(([id, label]) => [id, label, label])] as [LyricsSource | undefined, string, string][]).map(([id, displayLabel, matchPrefix]) => {
          // The one showing is the real thing (fitted to this song); the others as their source has them.
          const l = !id ? (pin ? own : lyrics ?? own) : lyrics?.source.startsWith(matchPrefix) && !(asking && found[id] === undefined) ? lyrics : found[id], at = l?.synced ? lineNow(l) : -1, line = l?.lines[Math.max(0, at)], next = l?.synced ? l.lines.slice(at + 1).find((x) => x.text.trim()) : l?.lines.find((x, i) => i > 0 && x.text.trim());
          // Its badge says how the source times them, not the words the app found in the song for the one showing.
          const k = (id && found[id]) || l, isWords = !!k?.lines.some((x) => x.words?.length);
          const kind = l === undefined ? t("settings.lookingEllipsis") : !l ? t("settings.noneFound") : l.instrumental ? t("settings.instrumental") : isWords ? t("np.wordByWord") : l.synced ? t("np.lineByLine") : t("settings.notTimed");
          return (
            <button key={displayLabel} role="radio" aria-checked={pin === id} disabled={l === null} onClick={() => pickSourceRow(id)} className={`${rowCard(pin === id)} disabled:pointer-events-none disabled:opacity-45`}>
              <span className="flex items-center gap-2 text-xs">
                <span className="font-semibold">{displayLabel}</span>
                {(id ? lyrics?.source.startsWith(matchPrefix) : !pin) && <span className="size-1.5 rounded-full bg-accent" title={t("settings.showingNow")} />}
                <span className={`ml-auto rounded-full px-2 py-0.5 font-medium ${isWords ? "bg-accent/20 text-accent" : "bg-ink/[0.06] text-muted"}`}>{kind}</span>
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
  const t = useT();
  const sleep = useStore((s) => s.sleep), [now, setNow] = useState(Date.now()), [wind, setWind] = useState<number>(), ring = useRef<SVGSVGElement>(null);
  const counting = typeof sleep === "number";
  useEffect(() => {
    if (!counting) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [counting]);
  const left = typeof sleep === "number" ? Math.max(0, Math.ceil((sleep - now) / 1000)) : 0, m = wind ?? left / 60, R = 70, C = 2 * Math.PI * R, a = (m / 120) * 2 * Math.PI;
  const clock = `${Math.floor(left / 3600) ? `${Math.floor(left / 3600)}:` : ""}${String(Math.floor(left / 60) % 60).padStart(Math.floor(left / 3600) ? 2 : 1, "0")}:${String(left % 60).padStart(2, "0")}`;
  const at = (e: { clientX: number; clientY: number }) => {
    const r = ring.current!.getBoundingClientRect(), theta = (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) / (2 * Math.PI) + 1) % 1, next = Math.round(theta * 24) * 5;
    setWind((w) => (w !== undefined && Math.abs(next - w) > 60 ? (w > 60 ? 120 : 0) : next)); // no jumping from 2 hours to none across the top
  };
  const done = () => { if (wind !== undefined) sleepIn(wind || undefined, true); setWind(undefined); };
  return (
    <>
      <PanelHead title={t("bar.sleepTimer")}><button onClick={() => sleepIn()} disabled={!sleep} className="press h-7 rounded-full px-3 text-[13px] font-semibold text-muted enabled:hover:bg-ink/[0.06] enabled:hover:text-ink disabled:opacity-35">{t("settings.turnOff")}</button></PanelHead>
      <div className="relative mx-auto size-[220px]">
        <svg
          ref={ring} viewBox="-20 -20 220 220" role="slider" tabIndex={0} aria-label={t("bar.sleepTimer")} aria-valuemin={0} aria-valuemax={120} aria-valuenow={Math.round(m)} aria-valuetext={sleep === "track" ? t("bar.endOfSong") : sleep ? t("settings.sleepMinutesAria", { n: fmtNumber(Math.ceil(m)) }) : t("common.off")}
          onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), setWind(Math.round(m / 5) * 5), at(e))}
          onPointerMove={(e) => wind !== undefined && at(e)} onPointerUp={done}
          onKeyDown={(e) => { const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]; if (d) { e.preventDefault(); const v = Math.min(120, Math.max(0, Math.round(m / 5) * 5 + d)); sleepIn(v || undefined, true); } }}
          className="size-full cursor-grab touch-none rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:cursor-grabbing"
        >
          {Array.from({ length: 24 }, (_, i) => { const theta = (i / 24) * 2 * Math.PI, bigDot = i % 6 === 0, r1 = bigDot ? 50 : 54; return <line key={i} x1={90 + Math.sin(theta) * r1} y1={90 - Math.cos(theta) * r1} x2={90 + Math.sin(theta) * 58} y2={90 - Math.cos(theta) * 58} className={bigDot ? "stroke-ink/50" : "stroke-ink/20"} strokeWidth={bigDot ? 2 : 1.5} strokeLinecap="round" />; })}
          {[0, 15, 30, 45, 60, 75, 90, 105].map((v) => { const theta = (v / 120) * 2 * Math.PI; return <text key={v} x={90 + Math.sin(theta) * 94} y={90 - Math.cos(theta) * 94} textAnchor="middle" dominantBaseline="central" className={`text-[11px] font-semibold tabular-nums ${m >= (v || 120) ? "fill-ink" : "fill-muted"}`}>{v ? v : t("settings.sleepTwoHours")}</text>; })}
          <circle cx="90" cy="90" r={R} fill="none" className="stroke-ink/[0.08]" strokeWidth="12" />
          <circle cx="90" cy="90" r={R} fill="none" className={`stroke-accent ${wind === undefined ? "transition-[stroke-dasharray] duration-700" : ""}`} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(m / 120) * C} ${C}`} transform="rotate(-90 90 90)" />
          {m > 0 && <circle cx={90 + Math.sin(a) * R} cy={90 - Math.cos(a) * R} r="9" className="fill-paper stroke-accent" strokeWidth="3" />}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <p aria-live="polite" className="text-3xl font-bold tracking-tight tabular-nums">{wind !== undefined ? (wind ? t("bar.sleepLeft", { n: fmtNumber(wind) }) : t("common.off")) : sleep === "track" ? t("settings.sleepSongEnd") : sleep ? clock : t("common.off")}</p>
          <p className="text-xs text-muted">{wind !== undefined ? t("settings.letGoToSet") : sleep ? t("settings.untilPauses") : t("settings.windRing")}</p>
        </div>
      </div>
      <button onClick={() => sleepIn(sleep === "track" ? undefined : "track", true)} aria-pressed={sleep === "track"} className={`press mt-3 h-8 w-full rounded-lg text-[13px] font-semibold transition-colors ${sleep === "track" ? "bg-ink text-paper" : "bg-ink/[0.06] hover:bg-ink/[0.1]"}`}>{t("settings.atEndOfSong")}</button>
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
  const t = useT();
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
  const pickOutput = (o: Output) => {
    if (o.current) return;
    const prevUid = useSettings.getState().outputUid;
    useSettings.setState({ outputUid: o.id === 0 ? undefined : o.uid });
    setList((l) => l.map((x) => ({ ...x, current: x.id === o.id })));
    invoke("set_audio_output", { id: o.id }).catch((e) => {
      useSettings.setState({ outputUid: prevUid });
      notify({ text: tr("settings.couldntSwitchOutput"), detail: String(e) });
      void invoke<Output[]>("audio_outputs").then(setList, () => {});
    });
  };
  return (
    <>
      <PanelHead title={t("settings.output")} detail={useNativeAudio ? t("settings.outputNativeDetail") : t("settings.outputSystemDetail")} />
      <div className="-mx-2 flex flex-col" role="radiogroup" aria-label={t("settings.output")}>
        {list.map((o) => {
          const Icon = OUTPUT_ICONS[o.kind] ?? Speaker;
          return (
            <button key={o.id} role="radio" aria-checked={o.current} onClick={() => pickOutput(o)} className="press flex h-9 items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-ink/[0.06]">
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
          <span className={`min-w-0 flex-1 truncate ${wireless ? "font-semibold" : ""}`}>{wireless ? t("settings.playingOnAirPlay") : loaded ? t("settings.airPlayReady") : t("settings.airPlayWait")}</span>
          {wireless && <Check size={16} className="shrink-0 text-accent" />}
        </button>
      )}
    </>
  );
}
export function StreamingPanel() {
  const t = useT();
  const track = useStore((s) => s.held ?? s.queue[s.index]), loading = useStore((s) => s.loading), quality = useSettings((s) => s.quality);
  const paused = usePaused(), { data: got } = useAsync(() => (track && !track.file ? (streamOf(track) ?? Promise.resolve(null)) : undefined), [track?.id, paused, quality, loading]); // null: not fetched yet; asked again on play
  const codec = (m: string) => (/opus/.test(m) ? "Opus" : /flac/.test(m) ? "FLAC" : /mpeg|mp3/.test(m) ? "MP3" : /mp4|aac/.test(m) ? "AAC" : m.split(/[/;]/)[1]?.toUpperCase() ?? "");
  const from = !track ? t("np.nothingPlaying") : track.file ? t("settings.fileOnComputer") : got?.origin === "download" ? t("settings.downloaded") : got?.origin === "soundcloud" || isSoundCloud(track.id) ? "SoundCloud" : got?.origin === "account" ? t("settings.ytmYourAccount") : "YouTube Music";
  const kind = !track ? "" : track.file ? (track.file.split(".").pop() ?? "").toUpperCase() : got ? [codec(got.mime), got.kbps && t("settings.kbps", { kbps: fmtNumber(got.kbps) })].filter(Boolean).join(" · ") : got === null && paused && !loading ? t("settings.loadsWhenPlay") : t("common.loadingEllipsis");
  return (
    <>
      <PanelHead title={t("settings.nowStreaming")} detail={from} />
      <div className="-mt-1 mb-3 flex items-center gap-2 text-sm"><AudioLines size={16} className="shrink-0 text-accent" /><span className="font-semibold tabular-nums">{kind}</span></div>
      {got?.note && <p className="-mt-1.5 mb-2.5 text-xs text-muted">{got.note}</p>}
      {!track?.file && <Segments label={t("settings.streamingQuality")} value={quality} options={[["high", t("settings.qualityHigh")], ["low", t("settings.qualityLow")]]} onPick={(quality) => useSettings.setState({ quality })} square wide />}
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
  const t = useT();
  const jam = useJam((s) => s.code);
  const sideCard = "np-card rounded-xl bg-ink/[0.04] p-4";
  return (
    <div className="sound-side flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-5 pt-4">
        <h2 className="panel-title min-w-0 flex-1 truncate text-[16px] font-bold tracking-tight">{t("app.panelSound")}</h2>
        <button onClick={() => useSettings.setState({ queue: false })} aria-label={t("settings.closeSound")} className="press -mr-2 grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink"><X size={18} /></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-b-2xl px-4 pt-3 pb-4">
        {inApp && isMac && <section className={sideCard}><OutputPanel /></section>}
        {canSignIn && (
          <section className={`${sideCard} flex items-center gap-3`}>
            <div className="min-w-0 flex-1"><h2 className="font-bold tracking-tight">{t("social.jam")}</h2><p className="text-sm text-muted">{jam ? t("settings.youreInJam", { code: jam }) : t("settings.listenAlongFriends")}</p></div>
            <button data-jam-trigger="" aria-haspopup="dialog" onClick={() => useStore.setState((s) => ({ dialog: s.dialog?.kind === "jam" ? undefined : { kind: "jam" } }))} className="press h-8 shrink-0 rounded-full bg-ink/[0.06] px-3.5 text-[13px] font-semibold hover:bg-ink/[0.1]">{jam ? t("common.open") : t("social.startJam")}</button>
          </section>
        )}
        <section className={sideCard}><StreamingPanel /></section>
        <section className={sideCard}><SoundPanel /></section>
        <section className={sideCard}><SpeedPanel /></section>
        <section className={sideCard}><SleepPanel /></section>
      </div>
    </div>
  );
}
// Languages lyrics translate into, named in your own. Chinese is the two scripts Google offers.
const LANGUAGES = ["en", "es", "fr", "de", "it", "pt", "nl", "sv", "pl", "tr", "ru", "uk", "el", "ar", "he", "hi", "id", "vi", "th", "ja", "ko", "zh-CN", "zh-TW"];
const namesByLang = new Map<Lang, Intl.DisplayNames>();
export const languageName = (code: string, lang: Lang = getLang()) => {
  let names = namesByLang.get(lang);
  if (!names) namesByLang.set(lang, (names = new Intl.DisplayNames([lang], { type: "language" })));
  return names.of({ "zh-CN": "zh-Hans", "zh-TW": "zh-Hant" }[code] ?? code) ?? code;
};
const LYRIC_SOURCES: [LyricsSource, string, PlainKey][] = [
  ["apple", "Apple Music", "settings.source.appleDetail"],
  ["lrclib", "LRCLIB", "settings.source.lrclibDetail"],
  ["netease", "NetEase", "settings.source.neteaseDetail"],
];
function LyricsPane() {
  const t = useT(), lang = useLang();
  const { lyricsPeek, lyricsWords, lyricsStill, lyricsDrift, lyricsGenius, translateTo, lyricsOff } = useSettings();
  const set = useSettings.setState;
  const mine = Object.entries(useMine((s) => s.songs)).sort((a, b) => b[1].at - a[1].at);
  return (
    <>
      <Group title={t("settings.display")}>
        <Toggle icon={PanelBottom} label={t("settings.lyricsOnBar")} detail={t("settings.lyricsOnBarDetail")} on={lyricsPeek} onChange={(lyricsPeek) => set({ lyricsPeek })} />
        {canAlign && <Toggle icon={AudioLines} label={t("np.wordByWord")} detail={lyricsWords ? t("settings.wordByWordOnDetail") : t("settings.wordByWordOffDetail")} on={lyricsWords} onChange={(lyricsWords) => set({ lyricsWords })} />}
        <Toggle icon={Wind} label={t("settings.reduceLyricMotion")} detail={t("settings.reduceLyricMotionDetail")} on={lyricsStill} onChange={(lyricsStill) => set({ lyricsStill })} />
        <Toggle icon={Layers} label={t("settings.movingLyricsBg")} detail={t("settings.movingLyricsBgDetail")} on={lyricsDrift} onChange={(lyricsDrift) => set({ lyricsDrift })} />
        <Toggle icon={Quote} label={t("settings.geniusExplanations")} detail={lyricsGenius ? t("settings.geniusOnDetail") : t("settings.geniusOffDetail")} on={lyricsGenius} onChange={(lyricsGenius) => set({ lyricsGenius })} />
      </Group>
      <Group title={t("settings.translation")}>
        <Choose icon={Languages} label={t("settings.translateTo")} detail={t("settings.translateToDetail")} value={translateTo} options={[["", t("settings.languageSystem", { lang: languageName(translateTarget(""), lang) })], ...LANGUAGES.map((code) => [code, languageName(code, lang)] as const)]} onPick={(translateTo) => set({ translateTo })} />
      </Group>
      <Group title={t("settings.sources")} footer={t("settings.sourcesFooter")}>
        {LYRIC_SOURCES.map(([id, label, detailKey]) => <Toggle key={id} label={label} detail={t(detailKey)} on={!lyricsOff.includes(id)} onChange={(on) => set({ lyricsOff: on ? lyricsOff.filter((k) => k !== id) : [...lyricsOff, id] })} />)}
      </Group>
      <Group title={t("settings.yourLyrics")} footer={mine.length ? undefined : t("settings.yourLyricsEmptyFooter")}>
        {mine.map(([key, m]) => (
          <Row key={key} icon={Quote} label={m.title} detail={m.artist}>
            <button onClick={() => useStore.setState({ dialog: { kind: "edit", key, title: m.title, artist: m.artist, text: m.text } })} className={inline}>{t("settings.edit")}</button>
            <button onClick={() => warn(t("settings.removeYourLyricsAsk", { title: m.title }), t("nonstop.remove"), () => removeMine(key), t("settings.removeYourLyricsDetail"))} className={inline}>{t("nonstop.remove")}</button>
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
  notify({ text: tr("settings.libraryBackedUp"), detail: tr("wrapped.cardSavedDetail") });
}
// What each import added, newest first, with Undo for a week (store.ts begin).
function PastImports() {
  const t = useT(), lang = useLang();
  const runs = useImports((s) => s.runs);
  if (!runs.length) return null;
  return (
    <Group title={t("settings.pastImports")} footer={t("settings.pastImportsFooter")}>
      {runs.map((r) => (
        <Row key={r.id} icon={ArrowDownToLine} label={r.name} detail={[r.from, fmtDate(r.at, { day: "numeric", month: "short" }, lang), r.songs ? tc("song", r.songs) : tc("item", r.playlists.length + r.saved.length + r.followed.length)].join(" · ")}>
          {Date.now() - r.at < 7 * 86_400_000 && <button onClick={() => warn(t("settings.undoImportAsk", { name: r.name }), t("settings.undoImport"), () => undoRun(r), t("settings.undoImportDetail"))} className={inline}>{t("common.undo")}</button>}
        </Row>
      ))}
    </Group>
  );
}
function LibraryPane() {
  const t = useT();
  const { hidden, blocked } = useLibrary();
  const { lastfmSessionKey, listenBrainzToken } = useSettings();
  const spOAuth = useSpotify((s) => !!s.refresh);
  const file = useRef<HTMLInputElement>(null);
  const csvFile = useRef<HTMLInputElement>(null);
  const spFile = useRef<HTMLInputElement>(null);
  return (
    <>
      <Group title={t("common.import")}>
        <Action icon={ArrowDownToLine} label={t("settings.importSpotifyEllipsis")} detail={t("settings.importSpotifyDetail")} onClick={() => useStore.setState({ dialog: { kind: "spotify" } })} />
        <Action icon={ListVideo} label={t("settings.importYtmEllipsis")} detail={t("settings.importYtmDetail")} onClick={() => void importYouTubeMusic()} />
        <Action icon={FileSpreadsheet} label={t("settings.importPlaylistFileEllipsis")} detail={t("settings.importPlaylistFileDetail")} onClick={() => (canHaveFiles ? void pickPlaylists() : csvFile.current?.click())} />
        <Action icon={FileSpreadsheet} label={t("settings.importSpotifyDataEllipsis")} detail={t("settings.importSpotifyDataDetail")} onClick={() => (canHaveFiles ? void pickSpotifyData() : spFile.current?.click())} />
        {lastfmSessionKey && <Action icon={ArrowDownToLine} label={t("settings.importLastfmEllipsis")} detail={t("settings.importLastfmDetail")} onClick={() => void importLastfm()} />}
        {listenBrainzToken && <Action icon={ArrowDownToLine} label={t("settings.importListenBrainzEllipsis")} detail={t("settings.importListenBrainzDetail")} onClick={() => void importListenBrainz()} />}
        <Action icon={Link2} label={t("settings.importLinkEllipsis")} detail={t("settings.importLinkDetail")} onClick={() => newSheet("")} />
        <Action icon={ListVideo} label={t("settings.importYtEllipsis")} detail={t("settings.importYtDetail")} onClick={() => useStore.setState({ dialog: { kind: "link", youtube: true } })} />
      </Group>
      <PastImports />
      {spOAuth && (
        <Group title={t("dialogs.spSendTitle")} footer={t("settings.sendSpotifyFooter")}>
          <Action icon={ArrowUpRight} label={t("settings.addLikesSpotifyEllipsis")} detail={t("settings.addLikesSpotifyDetail")} onClick={() => useStore.setState({ dialog: { kind: "export" } })} />
        </Group>
      )}
      <Group title={t("settings.backUp")} footer={t("settings.backUpFooter")}>
        <Action icon={Download} label={t("settings.backUpLibraryEllipsis")} onClick={exportLibrary} />
        <Action icon={Upload} label={t("settings.restoreFileEllipsis")} onClick={() => pickExport(file.current)} />
      </Group>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => (e.target.files?.[0] && restore(e.target.files[0]), (e.target.value = ""))} />
      <input ref={csvFile} type="file" accept=".csv,.tsv,.xml,.m3u,.m3u8,.pls,.xspf,text/csv,text/xml" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void (async () => { for (const f of fs) await importPlaylistFile(f); })(); e.target.value = ""; }} />
      <input ref={spFile} type="file" accept=".json,.zip,application/json,application/zip" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void importSpotifyData(fs); e.target.value = ""; }} />
      {canHaveFiles && <LocalFolders />}
      <Group title={t("settings.hiddenSongs")} footer={hidden.length ? t("settings.hiddenOnFooter") : t("settings.hiddenEmptyFooter")}>
        {hidden.map((trk) => (
          <Row key={trk.id} lead={<img src={art(trk.thumb, 96)} alt="" loading="lazy" className="size-8 rounded-md bg-disc object-cover" />} label={trk.title} detail={trk.artists.map((a) => a.name).join(", ")}>
            <button onClick={() => toggleHide(trk)} className={inline}>{t("settings.unhide")}</button>
          </Row>
        ))}
      </Group>
      <Group title={t("settings.artistsDontPlay")} footer={blocked.length ? t("settings.artistsDontPlayFooter") : t("settings.artistsDontPlayEmptyFooter")}>
        {blocked.map((a) => (
          <Row key={a.id ?? a.name} icon={Ban} label={a.name}>
            <button onClick={() => toggleBlock(a)} className={inline}>{t("settings.allow")}</button>
          </Row>
        ))}
      </Group>
    </>
  );
}
// What's kept on this computer, by kind, each with its own Clear.
// What's kept here, as a ring by kind with the total in the middle. Untick what to keep, then clear the rest.
// Annular sector path in a 100×100 coordinate space starting at 12 o'clock clockwise.
function slicePath(startFrac: number, endFrac: number, rIn: number, rOut: number) {
  const span = endFrac - startFrac;
  if (span >= 0.9999) {
    return `M 50 ${50 - rOut} A ${rOut} ${rOut} 0 1 0 50 ${50 + rOut} A ${rOut} ${rOut} 0 1 0 50 ${50 - rOut} Z M 50 ${50 - rIn} A ${rIn} ${rIn} 0 1 0 50 ${50 + rIn} A ${rIn} ${rIn} 0 1 0 50 ${50 - rIn} Z`;
  }
  const a0 = (startFrac * 2 - 0.5) * Math.PI, a1 = (endFrac * 2 - 0.5) * Math.PI;
  const large = span > 0.5 ? 1 : 0;
  const x0 = 50 + rOut * Math.cos(a0), y0 = 50 + rOut * Math.sin(a0);
  const x1 = 50 + rOut * Math.cos(a1), y1 = 50 + rOut * Math.sin(a1);
  const x2 = 50 + rIn * Math.cos(a1), y2 = 50 + rIn * Math.sin(a1);
  const x3 = 50 + rIn * Math.cos(a0), y3 = 50 + rIn * Math.sin(a0);
  return `M ${x0.toFixed(3)} ${y0.toFixed(3)} A ${rOut} ${rOut} 0 ${large} 1 ${x1.toFixed(3)} ${y1.toFixed(3)} L ${x2.toFixed(3)} ${y2.toFixed(3)} A ${rIn} ${rIn} 0 ${large} 0 ${x3.toFixed(3)} ${y3.toFixed(3)} Z`;
}
function Storage() {
  const t = useT(), lang = useLang();
  const songs = useOffline((s) => s.songs);
  const searches = useRecentSearches((s) => s.items);
  const limitGb = useSettings((s) => s.storageLimitGb ?? 0);
  const [m, setM] = useState<number[]>();
  const [off, setOff] = useState<string[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [dwell, setDwell] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customVal, setCustomVal] = useState("");
  useEffect(() => {
    if (!hover) return void setDwell(null);
    const id = setTimeout(() => setDwell(hover), dwell ? 100 : 350);
    return () => clearTimeout(id);
  }, [hover]);
  const kept = (prefix: string) => idbBytes(prefix).then((n) => Math.max(0, n - 2), () => 0); // an empty list is "[]"
  const measure = () => void Promise.all([downloadedSize().catch(() => [0, 0]), kept("lyrics:"), kept("artist:")]).then(([[dlSongs, artSize], lyrics, artists]) => setM([artSize, dlSongs, lyrics, artists]));
  useEffect(measure, [songs]);
  const kinds = [
    { id: "art", labelKey: "settings.storageArt" as PlainKey, colour: "var(--color-sky)", size: m?.[0], clear: forgetArt },
    { id: "downloads", labelKey: "settings.storageDownloads" as PlainKey, colour: "var(--color-cobalt)", size: m?.[1], clear: removeAllDownloads },
    { id: "lyrics", labelKey: "app.lyrics" as PlainKey, colour: "var(--color-bubblegum)", size: m?.[2], clear: forgetLyrics },
    { id: "catalog", labelKey: "settings.storageCatalog" as PlainKey, colour: "var(--color-butter)", size: m && m[3] + (searches.length && new Blob([JSON.stringify(searches)]).size), clear: () => (useRecentSearches.setState({ items: [] }), idbDelete("artist:")) },
  ].slice(canDownload ? 0 : 2).map((k) => ({ ...k, label: t(k.labelKey), size: k.size ?? 0, on: !!k.size && !off.includes(k.id) }));
  const total = kinds.reduce((n, k) => n + k.size, 0);
  const limitBytes = limitGb * 1024 ** 3;
  const over = limitBytes > 0 && total >= limitBytes;
  const picked = kinds.filter((k) => k.on);
  const activeKind = kinds.find((k) => k.id === dwell && k.size > 0);
  const [num, unit] = bytes(total).split(" ");
  const [hNum, hUnit] = activeKind ? bytes(activeKind.size).split(" ") : ["", ""];
  // True proportional fill against the chosen limit (0.5% floor only when near zero so 1 GB / 5 GB / 25 GB differ visibly).
  const usedFrac = total > 0 ? (limitBytes > 0 ? Math.min(1, Math.max(total / limitBytes, 0.005)) : 1) : 0;
  const nonZero = kinds.filter((k) => k.size > 0);
  const rawShares = kinds.map((k) => (total && k.size ? k.size / total : 0));
  const shareSum = rawShares.reduce((n, s) => n + s, 0);
  let at = 0;
  const arcs = kinds.map((k, idx) => {
    const span = shareSum && k.size ? (rawShares[idx] / shareSum) * usedFrac : 0;
    const start = at;
    const end = at + span;
    at = end;
    return { ...k, span, start, end };
  });
  const clear = () => warn(t("settings.clearItemsAsk", { items: new Intl.ListFormat(lang).format(picked.map((k) => k.label)) }), t("common.clear"), () => void Promise.all(picked.map((k) => k.clear())).then(() => (measure(), notify({ text: tr("settings.cleared") })), report), picked.some((k) => k.clear === removeAllDownloads) ? t("settings.clearDownloadsDetail") : t("settings.clearOtherDetail"));
  const toggleKind = (id: string) => setOff((o) => (o.includes(id) ? o.filter((l) => l !== id) : [...o, id]));
  const hasPreset = (STORAGE_LIMITS as readonly number[]).includes(limitGb);
  const limitOptions = [
    ...STORAGE_LIMITS.map((g) => [String(g), g ? `${g} GB` : t("settings.storageNoLimit")] as const),
    ...(!hasPreset && limitGb > 0 ? [[String(limitGb), `${limitGb} GB`] as const] : []),
    ["custom", t("settings.storageCustom")] as const,
  ];
  const applyLimit = (next: number) => {
    useSettings.setState({ storageLimitGb: next });
    if (next === 0 || next > limitGb) resumeDownloads();
  };
  const customNum = Number(customVal);
  const customValid = Number.isFinite(customNum) && customNum >= 0.5 && customNum <= 1000;
  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customValid) return;
    applyLimit(Math.round(customNum * 10) / 10);
    setCustomOpen(false);
  };
  return (
    <>
      <Group footer={t("settings.storageFooter")}>
        <div className="flex flex-wrap items-center gap-x-9 gap-y-5 py-5 pl-1">
          <figure className="relative size-[156px] shrink-0">
            <svg viewBox="0 0 100 100" aria-hidden className="size-full overflow-visible">
              <circle cx="50" cy="50" r="38.5" fill="none" strokeWidth="9" className="stroke-ink/[0.08]" />
              {arcs.map((a) => {
                if (!a.span) return null;
                const isHover = hover === a.id;
                const mid = -Math.PI / 2 + ((a.start + a.end) / 2) * Math.PI * 2;
                const shift = isHover && a.span < 0.9999 ? `translate(${(Math.cos(mid) * 2.2).toFixed(2)}px, ${(Math.sin(mid) * 2.2).toFixed(2)}px)` : isHover ? "scale(1.025)" : "translate(0px, 0px)";
                const padEnd = nonZero.length > 1 && a.id !== nonZero.at(-1)?.id && a.end < 0.9999 ? Math.min(1, a.end + 0.001) : a.end;
                const d = slicePath(a.start, padEnd, 34, 43);
                return (
                  <g
                    key={a.id}
                    onMouseEnter={() => setHover(a.id)}
                    onMouseLeave={() => setHover((h) => (h === a.id ? null : h))}
                    onClick={() => toggleKind(a.id)}
                    className="cursor-pointer"
                  >
                    <path d={d} fill="transparent" fillRule="evenodd" />
                    <path
                      d={d}
                      fill={a.colour}
                      fillRule="evenodd"
                      style={{
                        transform: shift,
                        transformOrigin: "50px 50px",
                        opacity: hover ? (isHover ? 1 : 0.62) : a.on ? 1 : 0.28,
                        transition: "transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out",
                      }}
                    />
                  </g>
                );
              })}
            </svg>
            <figcaption className="pointer-events-none absolute inset-0 grid place-content-center px-4 text-center leading-none">
              <div key={activeKind?.id ?? "total"} className="grid place-content-center animate-[fade_200ms_ease-out]">
                {activeKind ? (
                  <>
                    <span className="text-[26px] font-[800] tracking-[-0.03em] tabular-nums">{hNum}</span>
                    <span className="mt-1 text-[11px] text-muted tabular-nums">{hUnit} · {total ? `${Math.round((activeKind.size / total) * 100)}%` : ""}</span>
                  </>
                ) : (
                  <>
                    <span className="text-[26px] font-[800] tracking-[-0.03em] tabular-nums">{m ? num : "…"}</span>
                    <span className="mt-1 text-[11px] text-muted">{m ? (limitGb > 0 ? t("settings.storageOfLimit", { unit, limit: `${limitGb} GB` }) : t("settings.unitUsed", { unit })) : ""}</span>
                  </>
                )}
              </div>
            </figcaption>
          </figure>
          <div className="min-w-52 flex-1">
            {kinds.map((k) => {
              const isHover = hover === k.id;
              return (
                <label
                  key={k.id}
                  onMouseEnter={() => k.size && setHover(k.id)}
                  onMouseLeave={() => setHover((h) => (h === k.id ? null : h))}
                  className={`-mx-2 flex h-9 items-center gap-2.5 rounded-lg px-2 transition-[opacity,background-color] duration-200 ease-out ${isHover ? "bg-ink/[0.05]" : ""} ${hover && !isHover ? "opacity-70" : k.on ? "" : "opacity-50"} ${k.size ? "cursor-pointer" : ""}`}
                >
                  <input type="checkbox" checked={k.on} disabled={!k.size} onChange={() => toggleKind(k.id)} className="peer sr-only" />
                  <span className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-ink/[0.1] text-paper transition-colors duration-150 peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent">{k.on && <Check size={11} strokeWidth={3.5} />}</span>
                  <i className="size-2 shrink-0 rounded-full" style={{ background: k.colour }} />
                  <span className={`truncate text-[14px] ${isHover ? "font-semibold text-ink" : "font-[500]"}`}>{k.label}</span>
                  <span className={`ml-auto pl-3 text-[13px] tabular-nums ${isHover ? "text-ink" : "text-muted"}`}>{m ? bytes(k.size) : ""}</span>
                  <span className="w-9 text-right text-[11px] text-muted tabular-nums">{total ? `${Math.round((k.size / total) * 100)}%` : ""}</span>
                </label>
              );
            })}
          </div>
        </div>
        {canDownload && (
          <Choose
            icon={HardDrive}
            label={t("settings.storageLimit")}
            detail={over ? <span className="text-tomato-ink">{t("settings.storageOverLimit")}</span> : t("settings.storageLimitDetail")}
            value={String(limitGb)}
            options={limitOptions}
            onPick={(v) => {
              if (v === "custom") {
                setCustomVal(limitGb > 0 ? String(limitGb) : "30");
                setCustomOpen(true);
              } else {
                applyLimit(Number(v));
              }
            }}
          />
        )}
        <Action icon={Trash2} label={t("settings.clearSelected")} disabled={!picked.length} onClick={clear} />
      </Group>
      {canDownload && <Downloads />}
      {customOpen && (
        <Modal label={t("settings.storageLimit")} onClose={() => setCustomOpen(false)} className="w-[340px] p-5">
          <form onSubmit={submitCustom}>
            <h2 className="text-[16px] font-bold tracking-[-0.01em]">{t("settings.storageLimit")}</h2>
            <p className="mt-1 text-[13px] text-muted">{t("settings.storageLimitDetail")}</p>
            <div className="relative mt-4">
              <input
                autoFocus
                onFocus={(e) => e.currentTarget.select()}
                type="text"
                inputMode="decimal"
                value={customVal}
                onChange={(e) => {
                  const v = e.target.value.replace(/,/g, ".");
                  if (/^\d{0,4}(\.\d{0,1})?$/.test(v)) setCustomVal(v);
                }}
                aria-label={t("settings.storageLimit")}
                className="h-10 w-full rounded-[9px] bg-ink/[0.07] pr-11 pl-3.5 text-[15px] font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[13px] font-semibold text-muted">GB</span>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setCustomOpen(false)} className={quiet}>{t("common.cancel")}</button>
              <button type="submit" disabled={!customValid} className={solid}>{t("settings.storageApply")}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
// What's downloaded, in Settings → Storage, and the room it takes.
function Downloads() {
  const t = useT();
  const { songs, lists, waiting } = useOffline();
  const [size, setSize] = useState<number>();
  useEffect(() => void downloadedSize().then(([s, a]) => setSize(s + a), () => {}), [songs]);
  const entries = Object.entries(lists).sort((a, b) => b[1].at - a[1].at);
  const n = Object.keys(songs).length;
  return (
    <Group title={t("settings.yourDownloads")} footer={entries.length ? t("settings.downloadsFooter") : t("settings.downloadsEmptyFooter")}>
      <Row icon={CircleArrowDown} label={t("settings.offlineDownloads")} detail={n ? (waiting.length ? t("settings.downloadsDetailWaiting", { songs: tc("song", n), waiting: fmtNumber(waiting.length) }) : t("settings.downloadsDetail", { songs: tc("song", n) })) : t("settings.nothingDownloaded")}>
        <span className={shown}>{n && size !== undefined ? bytes(size) : ""}</span>
      </Row>
      {entries.map(([key, l]) => (
        <Row key={key} icon={ListMusic} label={l.title} detail={tc("song", listTracks(key).length)}>
          <button onClick={() => unsave(key)} className={inline}>{t("nonstop.remove")}</button>
        </Row>
      ))}
      {entries.length > 0 && <Action kind="danger" icon={Trash2} label={t("settings.removeAllDownloads")} onClick={() => warn(t("settings.removeAllDownloadsAsk"), t("settings.removeAll"), () => (removeAllDownloads(), notify({ text: tr("settings.downloadsRemoved") })), t("settings.clearDownloadsDetail"))} />}
    </Group>
  );
}
// The folders Local Files reads, in Settings → Library.
function LocalFolders() {
  const t = useT();
  const folders = useLocal((s) => s.folders).filter((f) => !/remix-[\w-]+\.wav$/.test(f));
  const scanning = useLocal((s) => s.scanning);
  const songs = useLocal((s) => Object.keys(s.files).length);
  const name = (f: string) => f.split(/[\\/]/).filter(Boolean).at(-1) ?? f;
  const manager = isMac ? "Finder" : "Explorer";
  return (
    <Group title={t("welcome.localFiles")} footer={t("settings.localFilesFooter")}>
      {folders.map((f) => (
        <Row key={f} icon={FolderIcon} label={name(f)} detail={<span title={f} className="block truncate">{f}</span>}>
          <button onClick={() => void import("@tauri-apps/plugin-opener").then((o) => o.revealItemInDir(f)).catch((e) => notify({ text: tr("settings.couldntShowFolder"), detail: String(e) }))} aria-label={t("settings.showInFileManager", { name: name(f), manager })} title={t("settings.showInManagerTitle", { manager })} className="press grid size-7 place-items-center rounded-full text-muted transition-colors hover:text-ink"><FolderOpen size={16} /></button>
          <button onClick={() => warn(t("settings.removeFolderAsk", { name: name(f) }), t("nonstop.remove"), () => removeFolder(f), t("settings.removeFolderDetail"))} aria-label={t("settings.removeFolderAria", { name: name(f) })} title={t("nonstop.remove")} className="press grid size-7 place-items-center rounded-full text-muted transition-colors hover:text-tomato-ink"><CircleMinus size={16} /></button>
        </Row>
      ))}
      <Action icon={CirclePlus} label={t("settings.addFolderEllipsis")} onClick={() => void addFolder()} />
      {folders.length > 0 && (
        <>
          <Row icon={Music} label={t("settings.songsFound")}><span className={shown}>{scanning ? t("settings.scanningEllipsis") : fmtNumber(songs)}</span></Row>
          <Action icon={RotateCw} label={t("settings.rescanNow")} disabled={scanning} onClick={() => void rescanAll()} />
        </>
      )}
    </Group>
  );
}
// Click a shortcut, then press the new one: Esc keeps what it was, Delete takes it off. One already
// in use moves here.
function Shortcuts() {
  const t = useT();
  useLang();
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
        if (took) notify({ text: tr("settings.shortcutMoved", { combo: showCombo(combo) }), detail: tr("settings.shortcutMovedDetail", { label: took }) });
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
          <Group key={g} title={keyGroupLabel(g)} footer={i === all.length - 1 && t("settings.shortcutsFooter")}>
            {KEYS.filter((k) => k.group === g).map(({ id }) => {
              const label = keyLabel(id), combo = comboOf(id), on = editing === id;
              return (
                <Row key={id} label={label}>
                  <button onClick={() => setEditing(on ? undefined : id)} aria-label={t("settings.changeShortcutFor", { label })} aria-pressed={on} className="press flex gap-1">
                    {on ? <kbd className="keycap">{t("settings.pressKeys")}</kbd> : combo ? capsOf(combo).map((c) => <kbd key={c} className="keycap">{c}</kbd>) : <kbd className="keycap none">{t("profile.frame.none")}</kbd>}
                  </button>
                </Row>
              );
            })}
          </Group>
        ))}
      </div>
      {Object.keys(keymap).length > 0 && (
        <Group>
          <Action icon={RotateCcw} label={t("settings.restoreDefaults")} onClick={resetKeys} />
        </Group>
      )}
    </>
  );
}
const bytes = (n: number) => (n < 1e3 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1e3)} KB` : n < 1e9 ? `${n < 1e7 ? (n / 1e6).toFixed(1) : Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);
// The big resets in one place, each asking first.
// Everything you've put in Mixtape, in one go: what's playing, the library, local music, recents and history.
const eraseAll = () => (resetPlayer(), useRecents.setState({}, true), clearRemixes(), useLocal.setState({ folders: [], files: {}, edits: {}, skip: [] }), clearHistory(), clearLibrary());
function DangerZone() {
  const t = useT();
  const user = useAccount((s) => s.user);
  const lyrics = useMine((s) => Object.keys(s.songs).length);
  return (
    <>
      <Group title={t("settings.thisDevice")} footer={t("settings.thisDeviceFooter")}>
        <Action kind="danger" icon={RotateCcw} label={t("settings.resetAllSettings")} detail={t("settings.resetAllSettingsDetail")} onClick={() => warn(t("settings.resetAllSettingsAsk"), t("settings.reset"), resetSettings, t("settings.resetAllSettingsDetail"))} />
        {lyrics > 0 && <Action kind="danger" icon={MicVocal} label={t("settings.removeAllYourLyrics")} detail={t("settings.removeAllYourLyricsDetail", { songs: tc("song", lyrics) })} onClick={() => warn(t("settings.removeAllYourLyricsAsk"), t("settings.removeAll"), () => Object.keys(useMine.getState().songs).forEach(removeMine), t("settings.removeYourLyricsDetail"))} />}
      </Group>
      <Group title={t("app.yourLibrary")}>
        <Action kind="danger" icon={Trash2} label={t("settings.eraseEverything")} detail={t("settings.eraseEverythingDetail")} onClick={() => warn(t("settings.eraseEverythingAsk"), t("settings.erase"), eraseAll, t("settings.eraseEverythingWarnDetail"))} />
        <Action kind="danger" icon={HistoryIcon} label={t("settings.clearListeningHistory")} detail={t("settings.clearHistoryDetail")} onClick={() => warn(t("history.clearAsk"), t("history.clearConfirm"), clearHistory, t("history.clearDetail"))} />
        <Action kind="danger" icon={ListX} label={t("settings.deleteAllPlaylists")} detail={t("settings.deleteAllPlaylistsDetail")} onClick={() => warn(t("settings.deleteAllPlaylistsAsk"), t("settings.deleteAll"), deleteAllPlaylists, t("settings.deleteAllPlaylistsWarnDetail"))} />
        <Action kind="danger" icon={Trash2} label={t("settings.clearLibrary")} detail={t("settings.clearLibraryDetail")} onClick={() => warn(t("settings.clearLibraryAsk"), t("settings.clearLibraryConfirm"), clearLibrary, t("settings.clearLibraryWarnDetail"))} />
      </Group>
      {canSignIn && user && (
        <Group title={t("settings.yourAccount")}>
          <Action kind="danger" icon={UserX} label={t("settings.deleteAccountEllipsis")} detail={t("settings.deleteAccountDetail")} onClick={askDeleteAccount} />
        </Group>
      )}
    </>
  );
}
function BlockedUsers({ userId }: { userId: string }) {
  const t = useT();
  const [list, setList] = useState<Person[]>();
  const [busy, setBusy] = useState<string>();
  const [err, setErr] = useState(false);
  const load = () => {
    setErr(false);
    void blockedUsers().then(setList, () => setErr(true));
  };
  useEffect(() => { load(); }, [userId]);
  return (
    <Group title={t("settings.blockedUsers")} footer={t("settings.blockedUsersFooter")}>
      {err ? (
        <div className="flex items-center justify-between gap-3 py-3 text-sm text-muted">
          <span>{t("settings.couldntLoadBlocked")}</span>
          <button onClick={load} className="press font-semibold text-accent">{t("common.tryAgain")}</button>
        </div>
      ) : list === undefined ? (
        <p className="py-3 text-sm text-muted">{t("common.loadingEllipsis")}</p>
      ) : !list.length ? (
        <p className="py-3 text-sm text-muted">{t("settings.noBlockedUsers")}</p>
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
              <Ban size={13} />{t("profile.unblock")}
            </button>
          </div>
        ))
      )}
    </Group>
  );
}
function Privacy() {
  const t = useT();
  const user = useAccount((s) => s.user);
  const history = useSettings((s) => s.history), crashes = useSettings((s) => s.crashReports), usageStats = useSettings((s) => s.usageStats), shareActivity = useSettings((s) => s.shareActivity);
  const priv = usePrivate((s) => s.on);
  return (
    <>
      <Group title={t("settings.listening")} footer={t("settings.listeningFooter")}>
        <Toggle icon={EyeOff} label={t("social.privateSession")} detail={t("settings.privateSessionSettingsDetail")} on={priv} onChange={(on) => usePrivate.setState({ on })} />
        <Toggle icon={Users} label={t("settings.shareActivity")} detail={t("settings.shareActivityDetail")} on={shareActivity} onChange={(shareActivity) => useSettings.setState({ shareActivity })} />
        <Toggle icon={HistoryIcon} label={t("settings.listeningHistory")} detail={t("settings.listeningHistoryDetail")} on={history} onChange={(history) => useSettings.setState({ history })} />
        <Action kind="plain" icon={BarChart3} label={t("settings.yourWrapped")} detail={t("settings.yourWrappedDetail")} go="page" onClick={() => open({ name: "wrapped" })} />
      </Group>
      {canSignIn && user && <BlockedUsers userId={user.id} />}
      <Group title={t("settings.diagnostics")}>
        <Toggle icon={Bug} label={t("settings.sendCrashReports")} detail={t("settings.sendCrashReportsDetail")} on={crashes} onChange={(on) => (on ? void import("../crash").then((c) => c.turnOn()) : useSettings.setState({ crashReports: false }))} />
        <Toggle icon={BarChart3} label={t("settings.shareUsageCounts")} detail={t("settings.shareUsageCountsDetail")} on={usageStats} onChange={(usageStats) => useSettings.setState({ usageStats })} />
      </Group>
      <Group title={t("settings.yourData")}>
        <Action icon={Download} label={t("dialogs.downloadData")} detail={t("settings.downloadDataDetail")} onClick={() => void exportAll()} />
      </Group>
      <Group footer={t("settings.privacyPolicyFooter")}>
        <Action kind="plain" icon={Shield} label={t("signin.privacyPolicy")} go="web" onClick={() => openLink(legal("privacy"))} />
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
function LiveWallpaper() {
  const t = useT(), id = useAccount(s => s.user?.id) ?? "local";
  const lyricsOff = useSettings(s => s.wallpaperLyricsOff);
  const ids = useSettings(s => s.wallpaperFor), tray = useSettings(s => s.closeToTray);
  return <Group footer={tray ? t("settings.wallpaperTray") : t("settings.wallpaperQuit")}>
    <Toggle icon={Monitor} label={t("settings.wallpaper")} detail={t("settings.wallpaperDetail")} on={ids.includes(id)}
      onChange={on => useSettings.setState({ wallpaperFor: on ? [...ids, id] : ids.filter(x => x !== id) })} />
    {ids.includes(id) && <Toggle icon={MicVocal} label={t("app.lyrics")} detail={t("settings.wallpaperLyricsDetail")} on={!lyricsOff.includes(id)}
      onChange={on => useSettings.setState({ wallpaperLyricsOff: on ? lyricsOff.filter(x => x !== id) : [...lyricsOff, id] })} />}
  </Group>;
}

// In Appearance on a Mac: how the menu bar player looks, with a preview.
function MenuBarPlayer() {
  const t = useT();
  const [menuBar, setMenuBar] = useMenuBar();
  return (
    <Group title={t("settings.menuBarPlayer")} footer={t("settings.menuBarFooter")}>
      <Pick icon={PanelTopClose} label={t("settings.showInMenuBar")} value={menuBar} options={[["off", t("common.off")], ["icon", t("settings.menuIcon")], ["song", t("settings.menuSong")], ["lyrics", t("app.lyrics")]]} onPick={setMenuBar} />
      <div className="py-3.5"><div className="relative aspect-[16/7] overflow-hidden rounded-[9px] shadow-[0_0_0_1px_rgb(128_128_128/0.25)]"><MenuBarMock mode={menuBar} /></div></div>
    </Group>
  );
}
// Settings → Notch (Mac only): Canopy-inspired Dynamic Island configurator with an interactive stage and visual look tiles.
function NotchPane() {
  const t = useT();
  const { notchFor, notch } = useSettings(), id = useAccount((a) => a.user?.id) ?? "local", on = notchFor.includes(id);
  const p = { ...NOTCH, ...notch }, set = (v: Partial<NotchPrefs>) => useSettings.setState({ notch: { ...p, ...v } });
  const hides: [string, string][] = [["0", t("settings.notchRightAway")], ["1", t("profile.minutesShort", { n: 1 })], ["5", t("profile.minutesShort", { n: 5 })], ["15", t("profile.minutesShort", { n: 15 })], ["-1", t("settings.notchNever")]];
  return (
    <>
      <div className="mb-4 rounded-xl border border-ink/10 bg-ink/[0.03] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
        {t("settings.notchExperimental")}
      </div>
      <Group footer={t("settings.notchFooter")}>
        <NotchMock p={p} />
        <Toggle icon={PanelTopOpen} label={t("settings.notchShow")} detail={t("settings.notchShowDetail")} on={on} onChange={(v) => useSettings.setState({ notchFor: v ? [...new Set([...notchFor, id])] : notchFor.filter((u) => u !== id) })} />
      </Group>
      <Group title={t("settings.notchAppearance")}>
        <div className="pt-2.5">
          <div className="flex items-center gap-3.5 text-[14px] font-[500]">
            <span aria-hidden className="grid w-6 shrink-0 place-items-center text-muted"><Layers size={16} /></span>
            <span>{t("settings.notchDefaultTab")}</span>
          </div>
          <Looks label={t("settings.notchDefaultTab")} cols="grid-cols-3">
            <Look label={t("settings.notchTabPlayer")} on={p.tab === "player"} onPick={() => set({ tab: "player" })} shape="aspect-[16/11]"><NotchViewTile view="player" /></Look>
            <Look label={t("app.lyrics")} on={p.tab === "lyrics"} onPick={() => set({ tab: "lyrics" })} shape="aspect-[16/11]"><NotchViewTile view="lyrics" /></Look>
            <Look label={t("common.upNext")} on={p.tab === "queue"} onPick={() => set({ tab: "queue" })} shape="aspect-[16/11]"><NotchViewTile view="queue" /></Look>
          </Looks>
        </div>
        <Pick icon={AudioLines} label={t("settings.notchBars")} value={p.bars} options={[["accent", t("settings.accentArtwork")], ["brand", "Mixtape"], ["white", t("settings.notchWhite")], ["off", t("common.off")]]} onPick={(bars) => set({ bars })} />
        <Toggle icon={ImagePlus} label={t("settings.notchCover")} detail={t("settings.notchCoverDetail")} on={p.cover} onChange={(cover) => set({ cover })} />
        <Toggle icon={Disc3} label={t("settings.notchGlow")} detail={t("settings.notchGlowDetail")} on={p.glow} onChange={(glow) => set({ glow })} />
        <Toggle icon={Clock} label={t("settings.notchRemaining")} detail={t("settings.notchRemainingDetail")} on={p.remaining} onChange={(remaining) => set({ remaining })} />
      </Group>
      <Group title={t("settings.notchLyricsGroup")} footer={t("settings.notchLyricsDetail")}>
        <div className="pt-2.5">
          <div className="flex items-center gap-3.5 text-[14px] font-[500]">
            <span aria-hidden className="grid w-6 shrink-0 place-items-center text-muted"><Quote size={16} /></span>
            <span>{t("settings.notchLyrics")}</span>
          </div>
          <Looks label={t("settings.notchLyrics")} cols="grid-cols-3">
            <Look label={t("settings.notchJustNotch")} on={p.lines === 0} onPick={() => set({ lines: 0 })} shape="aspect-[16/11]"><NotchLinesTile lines={0} /></Look>
            <Look label={t("settings.notchOneLine")} on={p.lines === 1} onPick={() => set({ lines: 1 })} shape="aspect-[16/11]"><NotchLinesTile lines={1} /></Look>
            <Look label={t("settings.notchTwoLines")} on={p.lines === 2} onPick={() => set({ lines: 2 })} shape="aspect-[16/11]"><NotchLinesTile lines={2} /></Look>
          </Looks>
        </div>
        <Toggle icon={MicVocal} label={t("settings.notchWords")} detail={t("settings.notchWordsDetail")} on={p.words} onChange={(words) => set({ words })} />
        <Toggle icon={Bell} label={t("settings.notchPeek")} detail={t("settings.notchPeekDetail")} on={p.peek} onChange={(peek) => set({ peek })} />
      </Group>
      <Group title={t("settings.notchBehavior")}>
        <Pick icon={MousePointer2} label={t("settings.notchOpensOn")} value={p.open} options={[["hover", t("settings.notchHover")], ["click", t("settings.notchClick")]]} onPick={(open) => set({ open })} />
        {p.open === "hover" && <Slide icon={Timer} label={t("settings.notchWait")} value={p.wait / 50} min={0} max={16} show={p.wait ? `${p.wait} ms` : t("settings.notchRightAway")} onChange={(v) => set({ wait: v * 50 })} />}
        <Choose icon={Timer} label={t("settings.notchHide")} detail={t("settings.notchHideDetail")} value={String(p.hide)} options={hides} onPick={(v) => set({ hide: +v })} />
        <Toggle icon={Hand} label={t("settings.notchSwipe")} detail={t("settings.notchSwipeDetail")} on={p.swipe} onChange={(swipe) => set({ swipe })} />
      </Group>
    </>
  );
}
const NOTCH_WALL = "bg-[radial-gradient(120%_95%_at_12%_115%,#ff7a3d_0%,transparent_52%),radial-gradient(90%_85%_at_92%_5%,#7c5cff_0%,transparent_58%),linear-gradient(165deg,#0f172a,#1e1b4b_55%,#311442)]";
const NOTCH_COVER = "linear-gradient(135deg,#ffb36b,#ff5e8a)";
const NOTCH_UP: [string, string, string][] = [["Paper Moons", "Lio", "#7b61ff,#3ee0c5"], ["Slow Static", "June Arcade", "#ffd166,#ef476f"], ["Afterglow", "Kaia Bloom", "#06d6a0,#118ab2"], ["Tidewater", "Mono Lake", "#f72585,#7209b7"]];
// Miniature visual scene cards for Settings → Notch Default View.
function NotchViewTile({ view }: { view: NotchTab }) {
  return (
    <div aria-hidden className={`absolute inset-0 overflow-hidden ${NOTCH_WALL} text-white`}>
      <div className="flex h-[13%] items-center justify-between bg-black/25 px-[7%]"><span className="h-[3px] w-[18%] rounded-full bg-white/75" /><span className="h-[3px] w-[14%] rounded-full bg-white/60" /></div>
      <div className="absolute top-0 left-1/2 flex h-[76%] w-[78%] -translate-x-1/2 flex-col rounded-b-[11px] bg-black px-[7%] pt-[6%] pb-[7%] shadow-[0_6px_16px_rgb(0_0_0/0.6)]">
        <div className="mb-[7%] flex items-center justify-between">
          <div className="flex gap-[3px] rounded-full bg-white/10 p-[2px]">
            {(["player", "lyrics", "queue"] as const).map((k) => (
              <i key={k} className={`h-[5px] rounded-full ${view === k ? "w-[14px] bg-white/80" : "w-[5px] bg-white/25"}`} />
            ))}
          </div>
          <i className="h-[5px] w-[10px] rounded-full bg-white/35" />
        </div>
        {view === "player" && (
          <div className="flex flex-1 flex-col justify-between">
            <div className="flex items-center gap-[8%]">
              <i className="aspect-square w-[28%] shrink-0 rounded-[5px]" style={{ background: NOTCH_COVER }} />
              <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                <i className="h-[5px] w-[78%] rounded-full bg-white/90" />
                <i className="h-[3.5px] w-[54%] rounded-full bg-white/45" />
              </div>
            </div>
            <i className="h-[2.5px] w-full rounded-full bg-white/20 [background-image:linear-gradient(90deg,#fff_38%,transparent_38%)]" />
            <div className="flex items-center justify-center gap-[10%]"><i className="size-[5px] rounded-full bg-white/60" /><i className="size-[11px] rounded-full bg-white" /><i className="size-[5px] rounded-full bg-white/60" /></div>
          </div>
        )}
        {view === "lyrics" && (
          <div className="flex flex-1 flex-col justify-between">
            <div className="flex flex-1 flex-col items-center justify-center gap-[5px]">
              <i className="h-[4px] w-[62%] rounded-full bg-white/25" />
              <i className="h-[5.5px] w-[86%] rounded-full bg-white" />
              <i className="h-[4px] w-[70%] rounded-full bg-white/35" />
            </div>
            <i className="h-[2.5px] w-full rounded-full bg-white/20 [background-image:linear-gradient(90deg,#fff_38%,transparent_38%)]" />
          </div>
        )}
        {view === "queue" && (
          <div className="flex flex-1 flex-col justify-center gap-[5px]">
            {NOTCH_UP.slice(0, 3).map(([a, , g]) => (
              <div key={a} className="flex items-center gap-[6%]">
                <i className="size-[10px] shrink-0 rounded-[2.5px]" style={{ background: `linear-gradient(135deg,${g})` }} />
                <div className="flex flex-1 flex-col gap-[2px]"><i className="h-[3.5px] w-[68%] rounded-full bg-white/85" /><i className="h-[2.5px] w-[42%] rounded-full bg-white/35" /></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
// Miniature visual scene cards for Settings → Lyrics Under the Notch.
function NotchLinesTile({ lines }: { lines: 0 | 1 | 2 }) {
  const h = lines === 0 ? "22%" : lines === 1 ? "42%" : "58%";
  const w = lines === 0 ? "44%" : "58%";
  return (
    <div aria-hidden className={`absolute inset-0 overflow-hidden ${NOTCH_WALL} text-white`}>
      <div className="flex h-[22%] items-center justify-between bg-black/25 px-[6%]">
        <span className="h-[3px] w-[16%] rounded-full bg-white/75" />
        <div className="flex items-center gap-[3px] opacity-75">
          {[0, 1, 2].map((i) => <i key={i} className="size-[4px] rounded-full bg-white" />)}
        </div>
      </div>
      <div
        className={`absolute top-0 left-1/2 flex -translate-x-1/2 flex-col justify-between bg-black px-[7px] py-[4px] shadow-[0_6px_14px_rgb(0_0_0/0.6)] ${lines ? "rounded-b-[10px]" : "rounded-b-[6px]"}`}
        style={{ width: w, height: h }}
      >
        <div className="flex items-center justify-between">
          <i className="size-[7px] rounded-[2px]" style={{ background: NOTCH_COVER }} />
          <i className="h-[5px] w-[7px] rounded-[1px] bg-accent" />
        </div>
        {lines > 0 && (
          <div className="mb-[2px] flex flex-col items-center gap-[3.5px]">
            <i className="h-[4px] w-[88%] rounded-full bg-white/40 [background-image:linear-gradient(90deg,#fff_58%,transparent_58%)]" />
            {lines === 2 && <i className="h-[3.5px] w-[68%] rounded-full bg-white/35" />}
          </div>
        )}
      </div>
    </div>
  );
}
function NotchMock({ p }: { p: NotchPrefs }) {
  const t = useT();
  const [hover, setHover] = useState(false), [open, setOpen] = useState(false), [clicked, setClicked] = useState(false), [pinned, setPinned] = useState(false);
  const [tab, setTab] = useState<NotchTab>(p.tab);
  useEffect(() => setTab(p.tab), [p.tab]);
  useEffect(() => {
    if (pinned) return setOpen(true);
    if (!hover) return setClicked(false), setOpen(false);
    if (p.open === "click" && !clicked) return;
    const id = setTimeout(() => setOpen(true), clicked ? 0 : p.wait);
    return () => clearTimeout(id);
  }, [pinned, hover, clicked, p.open, p.wait]);
  const bar = { brand: "var(--color-brand)", accent: "#ff5e8a", white: "#fff", off: "" }[p.bars];
  const sung = [t("settings.menuBarMockLine"), t("settings.notchMockNext")];
  const w = open ? 344 : p.lines ? 196 : 154;
  const h = 22 + (open ? (tab === "player" ? 132 : 156) : p.lines ? p.lines * 14 + 10 : 0);
  const lyricLines = (big: boolean) => sung.slice(0, big ? 2 : p.lines).map((l, i) => (
    <p key={i} className={`truncate ${i ? "text-white/35" : "text-white"}`}>
      {i === 0 && p.words ? <><span>{l.slice(0, Math.ceil(l.length * 0.55))}</span><span className="text-white/40">{l.slice(Math.ceil(l.length * 0.55))}</span></> : l}
    </p>
  ));
  const tabs: { id: NotchTab; label: string; icon: typeof Disc3 }[] = [
    { id: "player", label: t("settings.notchTabPlayer"), icon: Disc3 },
    { id: "lyrics", label: t("app.lyrics"), icon: MicVocal },
    { id: "queue", label: t("common.upNext"), icon: ListMusic },
  ];
  return (
    <div className="py-3.5">
      <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} className={`relative h-[228px] overflow-hidden rounded-[12px] ${NOTCH_WALL} text-white shadow-[0_0_0_1px_rgb(128_128_128/0.28)]`}>
        <div className="flex h-[22px] items-center gap-3.5 bg-black/25 px-3 text-[11px] font-medium whitespace-nowrap backdrop-blur-md">
          <span className="font-bold">Mixtape</span>
          <span className="ml-auto flex items-center gap-2.5 opacity-85"><span className="flex items-center gap-1.5 opacity-75"><i className="size-1.5 rounded-full bg-white" /><i className="size-1.5 rounded-full bg-white" /></span><Wifi size={12.5} strokeWidth={2.5} /><BatteryFull size={15} /><span>Tue 9:41</span></span>
        </div>
        <div
          onClick={() => hover && setClicked(true)}
          className="absolute top-0 left-1/2 -translate-x-1/2 overflow-hidden bg-black shadow-[0_0_0_0.5px_rgb(255_255_255/0.12)_inset,0_16px_38px_-8px_rgb(0_0_0/0.7)] transition-[width,height,border-radius] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          style={{ width: w, height: h, borderRadius: `0 0 ${open ? 22 : p.lines ? 14 : 8}px ${open ? 22 : p.lines ? 14 : 8}px` }}
        >
          {open && p.glow && <i aria-hidden className="pointer-events-none absolute top-5 -left-8 size-44 animate-enter rounded-full opacity-30 blur-2xl" style={{ background: NOTCH_COVER }} />}
          {open ? (
            <div className="relative flex h-full flex-col px-3.5 pb-2.5">
              {/* Simulated top notch ears */}
              <div className="flex h-[22px] items-center justify-between">
                <div className="flex items-center gap-0.5 rounded-full bg-white/10 p-0.5">
                  {tabs.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={(e) => (e.stopPropagation(), setTab(id))}
                      className={`flex h-4 w-5 items-center justify-center rounded-full text-[9.5px] font-semibold transition-colors ${tab === id ? "bg-white/20 text-white" : "text-white/50 hover:text-white"}`}
                    >
                      <Icon size={9.5} />
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {bar && <span aria-hidden className="eq loader" style={{ color: bar, width: 10, height: 10 }}>{eqBars(10)}</span>}
                  <Heart size={10.5} className="fill-accent text-accent" />
                  <ArrowUpRight size={10.5} className="text-white/55" />
                </div>
              </div>
              {tab === "player" && (
                <>
                  <div className="mt-1.5 flex items-center gap-3">
                    <i className="size-13 shrink-0 rounded-[11px] shadow-md" style={{ background: NOTCH_COVER }} />
                    <div className="min-w-0 flex-1 text-left">
                      <b className="block truncate text-[13.5px] leading-tight">Neon Rain</b>
                      <span className="block truncate text-[11px] text-white/60">Kaia Bloom</span>
                      <span className="mt-1 flex items-center gap-1 truncate text-[9.5px] text-white/75"><MicVocal size={9} className="shrink-0 text-accent" />{sung[0]}</span>
                    </div>
                  </div>
                  <div className="mt-auto flex items-center gap-2 text-[9px] text-white/55 tabular-nums">
                    <span>1:14</span>
                    <span className="h-[3.5px] flex-1 rounded-full bg-white/20 [background-image:linear-gradient(90deg,#fff_36%,transparent_36%)]" />
                    <span>{p.remaining ? "-2:18" : "3:32"}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-white/45"><Shuffle size={11} /><Repeat size={11} /></div>
                    <div className="flex items-center gap-3.5"><SkipBack size={13} fill="currentColor" /><span className="grid size-7 place-items-center rounded-full bg-white text-black shadow"><Pause size={12} fill="currentColor" /></span><SkipForward size={13} fill="currentColor" /></div>
                    <Volume2 size={12} className="text-white/60" />
                  </div>
                </>
              )}
              {tab === "lyrics" && (
                <>
                  <div className="mt-1.5 flex items-center gap-2 border-b border-white/10 pb-1.5 text-left">
                    <i className="size-5 shrink-0 rounded-[4px]" style={{ background: NOTCH_COVER }} />
                    <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold">Neon Rain <span className="font-normal text-white/50">· Kaia Bloom</span></span>
                    <span className="grid size-5 place-items-center rounded-full bg-white text-black"><Pause size={9} fill="currentColor" /></span>
                  </div>
                  <div className="my-auto space-y-1 text-center text-[11.5px] leading-snug font-bold">{lyricLines(true)}</div>
                  <div className="flex items-center gap-2 text-[9px] text-white/45 tabular-nums">
                    <span>1:14</span>
                    <span className="h-[3px] flex-1 rounded-full bg-white/20 [background-image:linear-gradient(90deg,#fff_36%,transparent_36%)]" />
                    <span>{p.remaining ? "-2:18" : "3:32"}</span>
                  </div>
                </>
              )}
              {tab === "queue" && (
                <>
                  <div className="mt-1.5 flex items-center justify-between border-b border-white/10 pb-1 text-[9px] font-bold tracking-[0.08em] text-white/50 uppercase">
                    <span>{t("common.upNext")}</span>
                    <span className="grid size-5 place-items-center rounded-full bg-white text-black"><Pause size={9} fill="currentColor" /></span>
                  </div>
                  <div className="mt-1.5 space-y-1 text-left">
                    {NOTCH_UP.map(([a, b, g]) => (
                      <div key={a} className="flex items-center gap-2">
                        <i className="size-5 shrink-0 rounded-[4px]" style={{ background: `linear-gradient(135deg,${g})` }} />
                        <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold">{a} <span className="font-normal text-white/45">· {b}</span></span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              <i className="absolute top-[4px] left-[8px] size-[14px] rounded-[4px] transition-opacity" style={{ background: NOTCH_COVER, opacity: p.cover ? 1 : 0 }} />
              {bar && <span aria-hidden className="eq loader absolute top-[5px] right-[8px]" style={{ color: bar, width: 12, height: 12 }}>{eqBars(12)}</span>}
              {p.lines > 0 && <div className="absolute inset-x-3 top-[24px] text-center text-[10px] leading-[14px] font-semibold">{lyricLines(false)}</div>}
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPinned((x) => !x)}
          className="press absolute right-3 bottom-2.5 rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-semibold text-white/85 backdrop-blur-md transition-colors hover:bg-black/65 hover:text-white"
        >
          {pinned ? t("settings.notchPreviewClosed") : t("settings.notchPreviewOpen")}
        </button>
        {!open && <span className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[11px] font-medium text-white/65">{p.open === "click" ? t("settings.notchTryClick") : t("settings.notchTryHover")}</span>}
      </div>
    </div>
  );
}
function Startup() {
  const t = useT();
  const { loginHidden, closeToTray } = useSettings(), [menuBar, setMenuBar] = useMenuBar();
  const set = useSettings.setState;
  const [login, setLogin] = useState<boolean>(), [where, setWhere] = useState<boolean>();
  useEffect(() => void invoke<boolean>("remember_window").then(setWhere, () => setWhere(false)), []);
  useEffect(() => void import("@tauri-apps/plugin-autostart").then((a) => a.isEnabled()).then(setLogin, () => setLogin(false)), []);
  const toggleLogin = (on: boolean) =>
    void import("@tauri-apps/plugin-autostart").then((a) => (on ? a.enable() : a.disable())).then(() => setLogin(on), report);
  const macOs = /Mac/.test(navigator.userAgent);
  return (
    <>
      <Group title={t("settings.pane.startup")}>
        <Toggle icon={Power} label={t("settings.openAtLogin")} detail={t("settings.openAtLoginDetail")} on={!!login} onChange={toggleLogin} />
        <Toggle icon={PanelTopClose} label={t("settings.openInBackground")} detail={t("settings.openInBackgroundDetail")} on={loginHidden} onChange={(loginHidden) => set({ loginHidden })} />
        <Toggle icon={Maximize2} label={t("settings.reopenWhereLeft")} detail={t("settings.reopenWhereLeftDetail")} on={!!where} onChange={(on) => void invoke<boolean>("remember_window", { on }).then(setWhere, report)} />
      </Group>
      <Group title={macOs ? t("settings.menuBar") : t("settings.tray")}>
        {macOs ? null : (
          <Toggle icon={PanelBottom} label={t("settings.trayPlayer")} detail={t("settings.trayPlayerDetail")} on={menuBar !== "off"} onChange={(on) => setMenuBar(on ? (useSettings.getState().menuBar === "off" ? "icon" : useSettings.getState().menuBar) : "off")} />
        )}
        <Toggle icon={AppWindow} label={macOs ? t("settings.keepInMenuBar") : t("settings.closeToTray")} detail={t("settings.closeToTrayDetail", { where: macOs ? t("settings.inMenuBar") : t("settings.inTray") })} on={closeToTray} onChange={(closeToTray) => set({ closeToTray })} />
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
  const t = useT();
  const f = useFrames();
  const val = (v: ReactNode, ok?: boolean) => <span className={`${shown} tabular-nums font-semibold ${ok === undefined ? "" : ok ? "text-green-500" : "text-amber-500"}`}>{v}</span>;
  return (
    <Group title={t("settings.perfBudget")} footer={t("settings.perfBudgetFooter")}>
      <Row label={t("settings.coldStart")}>{budget(perf.coldMs, BUDGET.cold)}</Row>
      <Row label={t("settings.viewSwitch")}>{budget(perf.viewMs, BUDGET.view)}</Row>
      <Row label={t("settings.skipToSound")}>{perf.findMs !== undefined && perf.skipMs !== undefined && <span className="mr-2 text-[12px] opacity-60 tabular-nums">{t("settings.findingMs", { ms: fmtNumber(perf.findMs) })}</span>}{budget(perf.skipMs, BUDGET.skip)}</Row>
      <Row label={t("app.lyrics")}>{budget(perf.lyricsMs, BUDGET.lyrics)}</Row>
      <Row label={t("settings.frameRate")}>{f ? val(t("settings.fpsValue", { fps: fmtNumber(f.fps) }), f.fps >= BUDGET.fps) : val("—")}</Row>
      <Row label={t("settings.mainThreadBusy")}>{f ? val(`${fmtNumber(f.late)}%`, f.late <= 5) : val("—")}</Row>
      {f?.heap !== undefined && <Row label={t("settings.memoryJs")}>{val(t("settings.mbValue", { mb: fmtNumber(f.heap) }))}</Row>}
    </Group>);
}
function About() {
  const t = useT();
  const owner = useOwner();
  const autoUpdate = useSettings((s) => s.autoUpdate), ns = useSettings((s) => s.look) === "nonchalant";
  const [update, setUpdate] = useState<string>(), [checking, setChecking] = useState(false);
  const [alt, setAlt] = useState(false);
  const perf = usePerf();
  useEffect(() => {
    const down = (e: KeyboardEvent) => e.key === "Alt" && !e.repeat && setAlt((a) => !a); // ⌥ shows it and ⌥ again hides it, so it stays up for a screenshot
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);
  const look = () => (setChecking(true), setUpdate(undefined), import("../update").then((u) => u.checkForUpdate(true)).then(setUpdate, () => setUpdate(tr("settings.couldntCheckSimple"))).finally(() => setChecking(false)));
  const platform = inApp ? (/Mac/.test(navigator.userAgent) ? "Mac" : /Win/.test(navigator.userAgent) ? "Windows" : "Linux") : t("settings.platformWeb");
  const budget = (ms: number | undefined, max: number) => (ms === undefined ? <span className={shown}>—</span> : <span className={`${shown} tabular-nums font-semibold ${ms <= max ? "text-green-500" : "text-amber-500"}`}>{t("settings.msValue", { ms: fmtNumber(ms) })}</span>);
  return (
    <>
      {/* Nonchalant: the name and version on the page itself, no colour card. */}
      {ns ? <div className="mb-[22px]">
        <b className="block text-[30px] leading-none font-extrabold tracking-[-0.03em]">Mixtape</b>
        <span className="mt-1.5 block text-[13px] font-semibold text-muted tabular-nums">{t("settings.versionBeta", { version })} · {platform} · {__BUILD__}</span>
      </div> : <Band colour="sky" className="mb-[22px] min-h-[150px] rounded-2xl p-5">
        <b className="block text-[30px] leading-none font-extrabold tracking-[-0.03em] [font-stretch:87.5%]">Mixtape</b>
        <span className="mt-1.5 block text-[13px] font-semibold tabular-nums">{t("settings.versionBeta", { version })} <span className="opacity-60">· {platform} · {__BUILD__}</span></span>
      </Band>}
      {alt && (
        <Perf perf={perf} budget={budget} />
      )}
      {canHaveFiles && (
        <Group title={t("settings.updates")}>
          <Toggle icon={RefreshCw} label={t("settings.updateAutomatically")} detail={t("settings.updateAutomaticallyDetail")} on={autoUpdate} onChange={(autoUpdate) => useSettings.setState({ autoUpdate })} />
          <Action icon={CloudDownload} label={t("settings.checkUpdates")} detail={checking ? t("signin.checking") : update} disabled={checking} onClick={look} />
        </Group>
      )}
      <Group>
        <Action kind="plain" icon={CodeXml} label="GitHub" go="web" onClick={() => openLink("https://github.com/mikec-1/mixtape-desktop")} />
        <Action kind="plain" icon={LifeBuoy} label={t("menubar.reportProblem")} go="web" onClick={() => openLink("https://github.com/mikec-1/mixtape-desktop/issues")} />
        <Action icon={MessageSquare} label={t("settings.sendFeedbackEllipsis")} onClick={() => void import("../crash").then((c) => c.feedback())} />
        <Action kind="plain" icon={Shield} label={t("signin.privacyPolicy")} go="web" onClick={() => openLink(legal("privacy"))} />
        <Action kind="plain" icon={FileText} label={t("signin.termsOfUse")} go="web" onClick={() => openLink(legal("terms"))} />
        {owner && <Action icon={LogIn} label={t("settings.signinLogEllipsis")} onClick={() => useStore.setState({ dialog: { kind: "signins" } })} />}
        {owner && <Action icon={Flag} label={t("settings.reportsEllipsis")} onClick={() => useStore.setState({ dialog: { kind: "reports" } })} />}
        {owner && <Action icon={RotateCcw} label={t("settings.showWelcomeAgain")} onClick={() => ((sessionStorage.welcome = 1), location.reload())} />}
      </Group>
      <Group title={t("settings.licences")} footer={t("settings.licencesFooter")}>
        {LICENCES.map(([name, licence]) => <Row key={name} label={name}><span className={shown}>{licence}</span></Row>)}
      </Group>
    </>
  );
}

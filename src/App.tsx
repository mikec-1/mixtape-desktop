import { useMirror } from "./vault/mirror";
import { VaultHome } from "./vault/VaultHome";
import { enterVault } from "./vault/World";
import { UnreleasedSection } from "./vault/UnreleasedSection";
import { fetch as http } from "./http";
import { Component, Fragment, lazy, memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type ErrorInfo, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AudioLines, CirclePlay, CloudDownload, Download, Gauge, SlidersVertical, ChevronDown, ChevronLeft, ChevronRight, Clock, Compass, Disc3, EyeOff, Undo2, ZoomIn, ZoomOut, Folder as FolderIcon, HardDrive, Heart, House, Plus, Library as LibraryIcon, ArrowUpDown, ListMusic, Maximize2, MicVocal, Moon, Music, PanelLeftClose, PanelLeftOpen, Pause, PencilLine, PictureInPicture2, Play, Repeat, Repeat1, Infinity as InfinityIcon, Search as SearchIcon, Settings as SettingsIcon, Shuffle, SkipBack, Check, Sparkle, SkipForward, SquarePlay, Users, Volume2, VolumeX, WifiOff, X, type LucideIcon } from "lucide-react";
import { progress, useOffline } from "./offline";
import { NONSTOP, shapes, playhead, viewKey, type View, useRooms, audio, back, canBack, canForward, forward, notify, showLibrary, newFolder, open as openView, cycleRepeat, go, next, prev, seekTo, setMuted, setVolume, subscribeAudio, toggle, toggleMini, toggleSheet, toggleShuffle, useAudio, useMuted, usePaused, useVolume, useLibrary, useOnline, useHistory, useRecents, useSettings, useStore, usePlaying, stationDisplayName } from "./store";
import { safeLsGet } from "./storage";
import { actionFor, comboFrom, comboOf, recording, searchTab, showCombo } from "./keys";
import { t, tc, useLang, useT } from "./i18n";
import { useExtras, useLine, useLyrics } from "./lyrics";
import { Mark } from "./mark";
import { useYtLists, addedTracks, playList, AddedPage, Artist, Artists, Dots, Eq, Loader, Browse, SongName, LikeButton, LikedByPage, ChartsPage, CollectionPage, DiscographyPage, Explicit, WebMenu, FolderPage, GenrePage, Home, itemMenu, itemView, ItemCover, Library, libraryItems, LIBRARY_SORTS, pick, PinMark, SavedMark, type Item, LocalPage, MixPage, MixtapePage, RadioPage, ThisIsPage, FeaturingPage, PlaylistPage, popup, QueuePanel, RecentPage, ReleasesPage, YouTubeMusicPage, Search, SharedPage, trackMenu, watchReleases } from "./views/core";
import { boxBlur, newSheet, Dialogs } from "./views/dialogs";
import { BarPanel, OutputAndStreamPanel, SleepPanel, SoundPanel, SpeedPanel, ProfileButton, restore, Settings } from "./views/settings";
import { canSignIn, inApp, jamFromLink, legal, publicProfile, skipSignIn, setProfile, useAccount, useOwner } from "./account";
import { Logo } from "./done";
import { startFriends } from "./friends";
import { hostAt, jamCurrent, jamSkip, jamToggle, useJam, type JamState } from "./jam";
import { FollowCard, FriendsPanel, JamPill, NotificationsButton } from "./social";
import { Hello } from "./hello";
import { endViewSwitch, markColdPaint } from "./perf";
import { setAnalyticsConsent } from "./analytics";
import { consentPending, setUsageEnabled, track } from "./stats";
const Welcome = lazy(() => import("./welcome").then((m) => ({ default: m.Welcome })));
const ProfilePage = lazy(() => import("./views/profile").then((m) => ({ default: m.ProfilePage })));
const HistoryPage = lazy(() => import("./views/history").then((m) => ({ default: m.HistoryPage })));
const WrappedPage = lazy(() => import("./views/history").then((m) => ({ default: m.WrappedPage })));
const NonstopPage = lazy(() => import("./views/nonstop").then((m) => ({ default: m.NonstopPage })));
const StationPage = lazy(() => import("./views/nonstop").then((m) => ({ default: m.StationPage })));
const SongEditor = lazy(() => import("./views/editor").then((m) => ({ default: m.SongEditor })));
const NowPlaying = lazy(() => import("./views/nowPlaying").then((m) => ({ default: m.NowPlaying })));
const setSide = (nowSide: "lyrics" | "queue" | "none") => {
  const step = () => flushSync(() => useSettings.setState({ nowSide }));
  document.startViewTransition ? document.startViewTransition(step) : step();
};
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { Effect, EffectState, getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { addFiles, canHaveFiles, localTracks, useLocal } from "./local";
import { create } from "zustand";
import { importCsvPaths, importLink, importPlaylistFile, isLink } from "./import";
import { importSpotifyData } from "./spotify";
import { art, beats, useYtMusic, useYtPrefs, type Track } from "./yt";

// A picture that can't load (offline, say) leaves its grey tile rather than WebKit's broken-image mark;
// it shows again once its source loads.
addEventListener("error", (e) => e.target instanceof HTMLImageElement && (e.target.style.visibility = "hidden"), true);
addEventListener("load", (e) => e.target instanceof HTMLImageElement && e.target.style.visibility && (e.target.style.visibility = ""), true);

function ViewGuardError({ label, overlay, message, onRetry }: { label: string; overlay?: boolean; message: string; onRetry: () => void }) {
  const tr = useT();
  const card = (
    <div className={overlay ? "max-w-sm rounded-2xl bg-paper p-6 text-ink shadow-2xl ring-1 ring-ink/10" : "max-w-sm"}>
      <p className="text-base font-bold">{tr("app.viewError", { label })}</p>
      <p className="mt-1 text-sm text-muted">{message || tr("app.unexpectedError")}</p>
      <button onClick={onRetry} className="press mt-4 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper">{tr("common.tryAgain")}</button>
    </div>
  );
  return (
    <div className={overlay ? "fixed inset-0 z-50 grid place-items-center bg-black/45 p-6 text-center" : "grid min-h-full place-items-center p-8 text-center"}>
      {card}
    </div>
  );
}

class ViewGuard extends Component<{ label: string; overlay?: boolean; onReset?: () => void; children: ReactNode }, { err?: Error }> {
  state: { err?: Error } = {};
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error, info: ErrorInfo) { console.error(`[${this.props.label}]`, err, info.componentStack); }
  render() {
    if (!this.state.err) return this.props.children;
    return <ViewGuardError label={this.props.label} overlay={this.props.overlay} message={this.state.err.message} onRetry={() => (this.props.onReset?.(), this.setState({ err: undefined }))} />;
  }
}

// The welcome is for a new library: one that's already got things in it (from before it existed) skips it.
// With accounts, the account decides once you're in (below): a new install's empty library says nothing about it.
function firstLaunch() {
  let seen = false;
  try { seen = !!localStorage.onboarded; } catch {}
  if (canSignIn || seen || !useLibrary.persist.hasHydrated()) return false; // not read yet: can't tell
  const l = useLibrary.getState();
  const fresh = !l.liked.length && !l.playlists.length && !l.saved.length && !l.followed.length && !useAccount.getState().user;
  if (!fresh) try { localStorage.onboarded = 1; } catch {}
  return fresh;
}

export default function App() {
  const tr = useT();
  useEffect(() => { document.title = tr("app.pageTitle"); }, [tr]);
  // Dev only: ?welcome (Orbit), ?welcome=demo (Orbit + sample imports), or ?welcome=full (starts at Sign-in) opens onboarding without touching your library.
  const devWelcomeParam = import.meta.env.DEV ? new URLSearchParams(location.search).get("welcome") : null;
  const devWelcome = import.meta.env.DEV && new URLSearchParams(location.search).has("welcome");
  // Settings → About can show it again ("preview"), after a reload.
  const [welcome, setWelcome] = useState<boolean | "preview">(() => {
    if (devWelcome) return devWelcomeParam === "full" ? "preview" : true;
    try { if (sessionStorage.welcome) return delete sessionStorage.welcome, "preview"; } catch {}
    return firstLaunch();
  });
  // The owner (or dev mode): ⌘⇧O replays the welcome from sign-in, without wiping anything.
  const owner = useOwner();
  // New-release alerts: a check soon after opening (once the library's loaded), then hourly; each waits 20 hours since the last.
  useEffect(() => {
    let f = 0;
    f = requestAnimationFrame(() => markColdPaint());
    setUsageEnabled(useSettings.getState().usageStats);
    track("app_open");
    return () => cancelAnimationFrame(f);
  }, []);
  useEffect(() => {
    startFriends();
    const first = setTimeout(watchReleases, 30e3), hourly = setInterval(watchReleases, 36e5);
    return () => (clearTimeout(first), clearInterval(hourly));
  }, []);
  useEffect(() => {
    if (!owner && !import.meta.env.DEV) return;
    const key = (e: KeyboardEvent) => e.metaKey && e.shiftKey && e.code === "KeyO" && (e.preventDefault(), setWelcome("preview"));
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [owner]);
  // Signed out: the app's sign-in until Not now (account.ts), and the website's when you asked to sign in or it's
  // signing the app in (out). Signed in without an
  // @ yet (or still asking): pick one first, on the app and the website alike.
  const signedIn = useAccount((s) => !!s.user), profile = useAccount((s) => s.profile), handoff = useAccount((s) => !!s.handoff);
  const named = useAccount((s) => (s.profile?.handle ? true : s.named)), checkup = useAccount((s) => s.checkup);
  const oauthCode = !inApp && /[?&]code=/.test(location.search);
  useEffect(() => {
    const run = () => void import("./genres").then((g) => g.prelearnHistory()).catch(() => {});
    const t = setTimeout(run, 3000);
    addEventListener("online", run);
    return () => (clearTimeout(t), removeEventListener("online", run));
  }, [signedIn]);
  const locked = useAccount((s) => (s.out && !s.user) || !!s.handoff || (!!s.user && ((!s.profile?.handle && !s.named) || s.checked === false || !!s.checkup))) || (oauthCode && !signedIn);
  const showWelcome = !!welcome && (!locked || (import.meta.env.DEV && (devWelcome || welcome === "preview")));
  useEffect(() => {
    if (!signedIn && !devWelcome) setWelcome(false);
  }, [signedIn, devWelcome]);
  // An account that's never had the welcome gets it, even after a reload mid sign-in. One from before the
  // welcome (it already has a library) is marked done instead. Not by this browser's onboarded flag: that
  // belongs to whoever used it before. Waits for the profile so it never syncs a blank name.
  useEffect(() => {
    if (!signedIn || locked || !profile?.name || profile.welcomed) return;
    const l = useLibrary.getState();
    if (l.liked.length || l.playlists.length || l.saved.length || l.followed.length) setProfile({ welcomed: true });
    else setWelcome((w) => w || true);
  }, [signedIn, locked, profile]);
  // Just signed in: the sign-in says hi and fades into the app, rather than vanishing the moment the account lands.
  const [leaving, setLeaving] = useState<false | "wait" | "hi" | "out">(false);
  const [hiName, setHiName] = useState<string>();
  const needsGreeting = useRef(false);
  useEffect(() => {
    if (!NONSTOP || locked || leaving || showWelcome || (import.meta.env.DEV && new URLSearchParams(location.search).has("unreleased"))) return;
    const devPreview = import.meta.env.DEV && new URLSearchParams(location.search).has("nonstop-intro");
    if (!devPreview && safeLsGet("seenNonstopIntro")) return;
    const id = setTimeout(() => {
      if (!useStore.getState().dialog) useStore.setState({ dialog: { kind: "nonstopIntro" } });
    }, 450);
    return () => clearTimeout(id);
  }, [locked, leaving, showWelcome]);
  useEffect(() => {
    if (locked) {
      if (!signedIn || named === false || !!checkup) needsGreeting.current = true;
      setLeaving(false);
      setHiName(undefined);
      return;
    }
    const user = useAccount.getState().user;
    if (!user || !needsGreeting.current) {
      needsGreeting.current = false;
      return;
    }
    needsGreeting.current = false;
    let cancelled = false, settled = false, t: ReturnType<typeof setTimeout> | undefined;
    let unsub = () => {};
    const firstName = (n?: string) => n?.trim().split(/\s+/)[0] || "";
    const greet = (first: string) => {
      if (cancelled || settled) return;
      settled = true;
      clearTimeout(t);
      unsub();
      setHiName(first);
      setLeaving("hi");
      t = setTimeout(() => {
        if (cancelled) return;
        setLeaving("out");
        t = setTimeout(() => {
          if (cancelled) return;
          setLeaving(false);
          setHiName(undefined);
        }, 450);
      }, 1500);
    };
    const existing = firstName(useAccount.getState().profile?.name);
    if (existing) {
      greet(existing);
    } else {
      setLeaving("wait");
      const me = user.id;
      unsub = useAccount.subscribe((s) => {
        if (s.user?.id !== me) return;
        const n = firstName(s.profile?.name);
        if (n) greet(n);
      });
      t = setTimeout(() => greet(firstName(useAccount.getState().profile?.name)), 1500);
      void publicProfile(me).then((p) => {
        if (cancelled || settled || useAccount.getState().user?.id !== me) return;
        const first = firstName(p?.profile?.name);
        if (first) greet(first);
      }, () => {});
    }
    return () => {
      cancelled = true;
      unsub();
      clearTimeout(t);
    };
  }, [locked, signedIn, named, checkup]);
  const stack = useStore((s) => s.stack), backable = useStore(canBack), forwardable = useStore(canForward);
  const activeView = stack.at(-1)!;
  const activeKey = viewKey(activeView);
  useEffect(() => {
    if (!import.meta.env.DEV || !useSettings.getState().vault) return;
    // A running Vite server can preview a different page without relinking the native shell.
    const preview = (inApp && import.meta.env.VITE_UNRELEASED_PREVIEW) || new URLSearchParams(location.search).get("unreleased");
    if (preview === "artist") openView({ name: "artist", id: "", by: "Travis Scott" });
    if (preview === "home" || preview === "travis") openView({ name: "vault", id: preview === "home" ? "" : "Travis Scott" });
  }, []);
  const activeViewKey = `${stack.length}:${activeKey}`;
  const preview = useMirror(s => s.preview);
  const previewKey = preview && viewKey(preview);
  const pages = useMemo(() => {
    const recent = new Set<string>();
    for (let i = stack.length - 1; i >= 0 && recent.size < 16; i--) recent.add(viewKey(stack[i]));
    const seen = new Map<string, View>();
    for (const v of stack) {
      const k = viewKey(v);
      if (recent.has(k)) seen.set(k, v);
    }
    if (preview) seen.set(viewKey(preview), preview);
    return [...seen.entries()];
  }, [stack, preview]);
  useEffect(() => {
    const f = requestAnimationFrame(() => endViewSwitch());
    return () => cancelAnimationFrame(f);
  }, [activeViewKey]);
  const look = useSettings((s) => s.look); // the sidebars read their own open and width, so folding or dragging one doesn't redraw the page
  const queue = useSettings((s) => s.queue);
  const friends = useSettings((s) => s.friends);

  useEffect(() => {
    // Whether focus last moved by mouse or by Tab, so Space only presses buttons you tabbed to.
    let tabbed = false;
    const onPointer = () => (tabbed = false);
    const onKey = (e: KeyboardEvent) => {
      const key = comboFrom(e);
      if (e.key === "Tab") tabbed = true;
      if (!key || recording || e.defaultPrevented) return; // Settings → Shortcuts, or what's focused, took this press
      const target = e.target as Element;
      // Fields keep their own keys (arrows, space, ⌘← …); ⌘ shortcuts without arrows still work in them.
      if (target.closest?.("input, textarea, select") && key !== "escape" && !(key.startsWith("mod+") && !key.includes("arrow"))) return;
      // Space presses a button you tabbed to; one focused by a click or by code (the lyrics sheet's Close) doesn't steal play/pause.
      if (key === " " && (e.repeat || (tabbed && target.closest?.("button")))) return;
      if (key === "escape" && document.querySelector("[role=dialog]:not([data-sheet])")) return; // a window over the page (or the lyrics) takes Escape for itself
      const action = actionFor(key);
      if (!action) return;
      e.preventDefault();
      action.run();
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onPointer, true);
    // A song link pasted outside a text field plays it; a playlist or album link imports it.
    const onPaste = (e: ClipboardEvent) => {
      if (useStore.getState().dialog) return;
      const text = e.clipboardData?.getData("text") ?? "";
      if ((e.target as Element).closest?.("input, textarea, [contenteditable]")) return;
      const jam = jamFromLink(text);
      if (jam) return e.preventDefault(), void useStore.setState({ dialog: { kind: "jam", code: jam } });
      if (!isLink(text)) return;
      e.preventDefault();
      void importLink(text);
    };
    addEventListener("paste", onPaste);
    // A link or file dragged in (on Web or Windows, where native Tauri file drop is disabled).
    const isBackup = (d: unknown): d is { liked: unknown[]; playlists: unknown[] } => !!d && typeof d === "object" && !Array.isArray(d) && Array.isArray((d as any).liked) && Array.isArray((d as any).playlists);
    const dropFiles = async (files: File[]) => {
      for (const f of files.filter((x) => /\.(csv|tsv|xml|m3u8?|pls|xspf)$/i.test(x.name))) await importPlaylistFile(f);
      const sp: File[] = [];
      for (const f of files.filter((x) => /\.(json|zip)$/i.test(x.name))) {
        if (/\.json$/i.test(f.name)) {
          try { if (isBackup(JSON.parse(await f.text()))) { await restore(f); continue; } } catch {}
        }
        sp.push(f);
      }
      if (sp.length) await importSpotifyData(sp);
    };
    const onOver = (e: DragEvent) => {
      const t = e.dataTransfer?.types;
      if (t?.includes("text/uri-list") || (t?.includes("Files") && (!canHaveFiles || onWindows))) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (e.dataTransfer?.files?.length && (!canHaveFiles || onWindows)) {
        e.preventDefault();
        return void dropFiles([...e.dataTransfer.files]);
      }
      if (!e.dataTransfer?.types.includes("text/uri-list")) return;
      e.preventDefault();
      const text = e.dataTransfer.getData("text/uri-list").split(/\r?\n/).find((l) => !l.startsWith("#")) ?? "";
      if (isLink(text)) void importLink(text);
    };
    addEventListener("dragover", onOver), addEventListener("drop", onDrop);
    return () => (removeEventListener("keydown", onKey), removeEventListener("pointerdown", onPointer, true), removeEventListener("paste", onPaste), removeEventListener("dragover", onOver), removeEventListener("drop", onDrop));
  }, []);

  // Files dropped on the window: a playlist (.csv/.xml) imports, songs play from Local Files.
  // While they're held over it, a sheet says what dropping them will do.
  const [dragging, setDragging] = useState<{ kind: "backup" | "spotify" | "playlists" | "playlist" | "local" | "unsupported"; count?: number }>();
  useEffect(() => {
    if (!canHaveFiles) return;
    const isBackup = (d: unknown): d is { liked: unknown[]; playlists: unknown[] } => !!d && typeof d === "object" && !Array.isArray(d) && Array.isArray((d as any).liked) && Array.isArray((d as any).playlists);
    const sort = (paths: string[]) => ({
      csv: paths.filter((p) => /\.(csv|tsv|xml|m3u8?|pls|xspf)$/i.test(p)), // a playlist, or Apple Music's exported library
      data: paths.filter((p) => /\.(json|zip)$/i.test(p)), // Spotify's data download (.zip or .json) or Mixtape export
      // Folders (no extension; "Vol. 2" or "Audio.2024" aren't file extensions) are added whole, like Settings → Add Folder.
      songs: paths.filter((p) => { const b = p.split(/[\\/]/).pop() ?? ""; return /\.(mp3|m4a|aac|flac|wav|aiff?|ogg|oga|opus)$/i.test(b) || !/\.[a-z][a-z0-9]{0,5}$/i.test(b); }),
    });
    const off = getCurrentWebview().onDragDropEvent(async ({ payload: e }) => {
      if (e.type === "over") return;
      if (e.type === "enter") {
        if (!e.paths.length) return; // a drag from inside the app (moving songs in a list), not files
        const { csv, data, songs } = sort(e.paths);
        return setDragging(data.length ? (data.some((p) => /mixtape/i.test(p) && /\.json$/i.test(p)) ? { kind: "backup" } : { kind: "spotify" }) : csv.length ? (csv.length > 1 ? { kind: "playlists", count: csv.length } : { kind: "playlist" }) : songs.length ? { kind: "local" } : { kind: "unsupported" });
      }
      setDragging(undefined);
      if (e.type !== "drop") return;
      const { csv, data, songs } = sort(e.paths);
      if (songs.length) void addFiles(songs);
      if (data.length) {
        const sp: string[] = [];
        for (const p of data) {
          if (/\.json$/i.test(p)) {
            const text = await invoke<string>("read_text", { path: p }).catch(() => "");
            try { if (text && isBackup(JSON.parse(text))) { await restore(new File([text], p.split(/[\\/]/).pop()!)); continue; } } catch {}
          }
          sp.push(p);
        }
        if (sp.length) void importSpotifyData(sp);
      }
      void importCsvPaths(csv);
    });
    return () => void off.then((f) => f());
  }, []);

  useLiquid();
  // Nonchalant's squarer window: a 16pt corner, not 26pt, with 8px cards inside (lib.rs square, index.css --frame).
  useEffect(() => void (onMac && invoke("square", { on: look === "nonchalant" }).catch(() => {})), [look]);
  // Linux keeps its own title bar outside Nonchalant, which draws its own buttons (Lights).

  return (
    // The sidebar, one big page card and the queue side by side, the player under all three. The gaps drag the window.
    // The toast sits at the bottom of the page card. The welcome goes over all of it.
    <>
    <div id="gaps" />
    <div data-vault-world={activeView.name === "vault" || undefined} data-tauri-drag-region inert={showWelcome || locked} className={`flex h-full flex-col max-md:gap-0 max-md:p-0 ${look === "nonchalant" ? "gap-[calc(8px/var(--z))] p-[calc(8px/var(--z))]" : "gap-0 bg-paper in-[.liquid]:bg-transparent p-0 max-md:bg-transparent"} ${onWindows ? "pt-8" : ""}`}>
      <div className={`flex min-h-0 flex-1 max-md:gap-0 ${look === "nonchalant" ? "gap-[calc(8px/var(--z))]" : "gap-0"}`}>
        {look === "nonchalant" ? <NSidebar /> : <Sidebar />}
        {/* In Nonchalant the page is a square sheet out to the window's edge (its corner rounds it), so it meets the sidebar in one straight line, as the sketch. */}
        <Main data-liquid="3" className={`relative min-h-0 flex-1 overflow-hidden bg-paper max-md:m-0 max-md:border-0 max-md:rounded-none ${look !== "nonchalant" ? "" : `${queue || friends ? "" : "-mr-[calc(8px/var(--z))]"} -mt-[calc(8px/var(--z))]`}`}>
          <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-20 h-11" />
          {/* Recently visited pages stay mounted, so going back keeps results and scroll position.
              They share one still wrapper, so a page can fade out under a page's bar (index.css): WebKit won't mask a scroller's own content. */}
          <div data-pages data-mirroring={!!preview || undefined} className={`absolute inset-0 [container-type:size] ${look !== "nonchalant" ? `classic-pages ${queue || friends ? "has-right" : ""}` : ""}`}>
          {pages.map(([k, view]) => (
            <div key={k} hidden={k !== activeKey && k !== previewKey} inert={k === previewKey} data-mirror-target={k === previewKey || undefined} className="absolute inset-0 overflow-x-hidden overflow-y-auto pb-10">
              <ViewGuard label={view.name}>
                <Suspense fallback={null}>
                  {look === "nonchalant" && k === activeKey && view.name !== "vault" && <Room page={view} />}
                  <Page view={view} />
                </Suspense>
              </ViewGuard>
            </div>
          ))}
          </div>
          {/* Back and Forward at the top left and your picture at the top right, as Spotify's: always there, over every page. */}
          <div data-nav className={`pointer-events-none absolute inset-x-4 z-30 flex items-center gap-2 max-md:inset-x-3 max-md:top-[max(0.75rem,var(--sat))] [&>*]:pointer-events-auto ${look !== "nonchalant" ? "top-[18px]" : "top-4"}`}>
            {([[back, backable, ChevronLeft, "back", tr("common.back")], [forward, forwardable, ChevronRight, "forward", tr("common.forward")]] as const).map(([go, can, Icon, dir, label]) => (
              <button key={dir} onClick={go} disabled={!can} aria-label={label} title={label} className={`press grid size-9 place-items-center rounded-full ${look === "nonchalant" ? "bg-black/60 text-white backdrop-blur-md transition-[background-color,opacity] hover:bg-black/75 disabled:opacity-40 disabled:hover:bg-black/60" : "nav-pill"} ${dir === "forward" ? "max-md:hidden" : ""}`}>
                <Icon size={20} strokeWidth={2.4} className={dir === "back" ? "-ml-0.5" : "ml-0.5"} />
              </button>
            ))}
            <span className="flex-1" />
            {!inApp && (
              <a
                href="/?site#download"
                title={tr("app.downloadDesktopTitle")}
                className={`press inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13.5px] font-semibold transition-colors max-md:hidden ${look === "nonchalant" ? "face backdrop-blur-md text-ink hover:bg-ink/10" : "nav-pill"}`}
              >
                <Download size={15} strokeWidth={2.2} aria-hidden />
                <span>{tr("app.getApp")}</span>
              </a>
            )}
            {canSignIn && signedIn && <NotificationsButton className={`press relative grid size-10 place-items-center rounded-full transition-colors ${look === "nonchalant" ? "face backdrop-blur-md hover:bg-ink/10" : "nav-pill"}`} />}
            {canSignIn && signedIn && (
              <button
                data-friend-activity
                onClick={() => useSettings.setState((s) => ({ friends: !s.friends, queue: false }))}
                aria-label={tr("app.friendActivity")}
                aria-pressed={friends}
                title={tr("app.friendActivity")}
                className={`press grid size-10 place-items-center rounded-full transition-colors ${friends ? "bg-accent text-paper" : look === "nonchalant" ? "face backdrop-blur-md hover:bg-ink/10" : "nav-pill"}`}
              >
                <Users size={18} />
              </button>
            )}
            <ProfileButton />
          </div>
          {/* Files over the window: the card dims and an ink outline shows where they land. */}
          {dragging && (
            <div className="pointer-events-none absolute inset-0 z-40 grid animate-[fade_0.15s_ease-out] place-items-center bg-paper/70 ring-2 ring-ink ring-inset">
              <div className="flex animate-enter items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[15px] font-semibold text-paper">
                {dragging.kind === "local" ? <Music size={18} /> : dragging.kind === "unsupported" ? <X size={18} /> : <ListMusic size={18} />}
                {dragging.kind === "backup" ? tr("app.dragRestoreBackup") : dragging.kind === "spotify" ? tr("app.dragImportSpotify") : dragging.kind === "playlists" ? tr("app.dragImportPlaylists", { count: tc("playlist", dragging.count ?? 0) }) : dragging.kind === "playlist" ? tr("app.dragImportPlaylist") : dragging.kind === "local" ? tr("app.dragAddLocal") : tr("app.dragUnsupported")}
              </div>
            </div>
          )}
        </Main>
        {queue ? <ViewGuard label={tr("common.upNext")}><QueuePanel /></ViewGuard> : friends && <ViewGuard label={tr("app.viewFriendActivity")}><FriendsPanel /></ViewGuard>}
      </div>
      <PlayerBar />
      <MobileNav current={activeView.name} />

      <ViewGuard label={tr("app.viewNowPlaying")} overlay onReset={() => useStore.setState({ sheet: undefined })}><Suspense fallback={null}><NowPlaying controls={<SheetControls />} /></Suspense></ViewGuard>
    </div>
    {/* The welcome sits under the hi as it fades, so the app never shows in between. */}
    {showWelcome && <Suspense fallback={null}><Welcome preview={welcome === "preview"} devMode={devWelcome} onDone={() => setWelcome(false)} /></Suspense>}
    <ViewGuard label={tr("app.viewDialog")} overlay onReset={() => useStore.setState({ dialog: undefined })}><Dialogs /></ViewGuard>
    {/* Outside the frame, which goes inert under the welcome/login gate, so update banners & toasts still show and answer there. */}
    <Notices />
    <Toast />
    {!locked && !showWelcome && <ConsentBar />}
    <FollowCard />
    <Tip />
    <ZoomLevel />
    <WebMenu />
    {!showWelcome && (locked || leaving) && <Hello leaving={leaving} greetingName={hiName} onSkip={handoff || signedIn ? undefined : () => { skipSignIn(); try { if (inApp && !localStorage.onboarded) setWelcome(true); } catch {} }} />}
    {/* Windows' own buttons & menu in every look; Linux keeps its window manager's title bar. */}
    {onWindows && <WindowButtons locked={locked || !!leaving} />}
    </>
  );
}

// Settings → Appearance → Liquid Glass: macOS 26's own glass panels (lib.rs liquid) sit behind the sidebar, queue and player bar,
// which turn clear over them (index.css). The window has no effect of its own, so the panes bend the desktop, and the gaps between them go solid dark (lib.rs, in #gaps' colour).
// Before macOS 26 it falls back to Glass.
let wasLiquid = false;
const onMac = "__TAURI_INTERNALS__" in window && /Mac/.test(navigator.userAgent);
// Nonchalant's room: the playing song's cover blown up and blurred into light, three copies drifting at different speeds
// so it never repeats (index.css .ns-room). A new song fades in over the last. A mix or radio's page shows its own cover
// there instead (store.ts useRooms); other pages with their own glow or banner hide it. It sits in the page's own slot, over the
// sheet tinted with the page's colour, so the whole page takes that colour, as the sketch, not only the room.
// The cover blurred once on a small canvas, soft round edge and all, then stretched to the copy's size. CSS's blur(90px) on a layer
// this big paints in tiles in WebKit, so a new song showed blocky squares before it smoothed. Undefined if the cover can't be read.
const glows = new Map<string, Promise<string | undefined>>(), lights = new Map<string, number>();
const glow = (u: string) => {
  const hit = glows.get(u);
  if (hit) return glows.delete(u), glows.set(u, hit), hit;
  glows.set(u, new Promise((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    // Only revoke a temporary blob URL we created ourselves for CORS fallback; never revoke a caller-owned blob URL (e.g. stillOf covers).
    let owned: string | undefined;
    const drop = () => {
      if (owned) {
        URL.revokeObjectURL(owned);
        owned = undefined;
      }
    };
    // A host that won't let the page read its pixels (SoundCloud's) is fetched by the app itself and read from a local copy.
    img.onerror = () => (owned || u.startsWith("blob:") ? (drop(), done(undefined)) : void http(u).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => (img.src = owned = URL.createObjectURL(b)), () => done(undefined)));
    img.onload = () => {
      try {
        // The copy is 1.8× the cover (index.css .ns-room i), and the blur reaches about an eighth of the cover's width.
        const n = 96, d = n / 1.8, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!, s = d / Math.min(img.width, img.height);
        c.width = c.height = n;
        g.imageSmoothingQuality = "high";
        g.beginPath(), g.arc(n / 2, n / 2, d / 2, 0, 2 * Math.PI), g.clip();
        g.drawImage(img, (n - img.width * s) / 2, (n - img.height * s) / 2, img.width * s, img.height * s);
        // Blurred premultiplied, as CSS does, so the edge fades out in the cover's colour, not toward black.
        const im = g.getImageData(0, 0, n, n), px = im.data, each = (f: (a: number) => number) => { for (let i = 0; i < px.length; i += 4) { const k = f(px[i + 3] / 255); px[i] *= k; px[i + 1] *= k; px[i + 2] *= k; } };
        each((a) => a);
        boxBlur(im, 6);
        each((a) => (a ? 1 / a : 0));
        g.putImageData(im, 0, 0);
        // How light it is on average (0–1), so a pale cover is dimmed enough for the page's light text (and a dark one lifted in light mode).
        let v = 0, w = 0;
        for (let i = 0; i < px.length; i += 4) (v += (px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722) * px[i + 3]), (w += px[i + 3]);
        const url = c.toDataURL();
        lights.set(url, w ? v / w / 255 : 0.5);
        if (lights.size > 32) lights.delete(lights.keys().next().value!);
        drop();
        done(url);
      } catch {
        drop();
        done(undefined);
      }
    };
    img.src = u;
  }));
  if (glows.size > 24) {
    const old = glows.keys().next().value!, p = glows.get(old);
    glows.delete(old);
    void p?.then((url) => url && lights.delete(url));
  }
  return glows.get(u)!;
};
// At most a quarter light behind dark mode's light text, at least three quarters behind light mode's dark text (index.css .ns-room).
// ponytail: by the cover's average; a cover read only by CSS ("raw") isn't measured and stays as it is.
const fit = (v?: number): Record<string, number> => (v ? { "--dim": Math.min(1, 0.25 / (v * 0.72)), "--lift": Math.min(3, Math.max(1, 0.75 / (v * 1.1))) } : {});
// A page, drawn again only when it changes: every tab's pages stay mounted, so without this a tab switch redrew all of them.
const Page = memo(function Page({ view }: { view: View }) {
  return "id" in view ? (
    view.name === "vault" ? (view.id ? <UnreleasedSection profile session={view.session} albumId={view.albumId} initialEra={view.era} artistName={view.id} banner={view.banner} albums={view.albums} releaseTitles={view.releaseTitles} openMenu={items => popup(items)} /> : <VaultHome />) :
    view.name === "artist" ? <Artist id={view.id} by={view.by} /> : view.name === "discography" ? <DiscographyPage id={view.id} params={view.params} artist={view.artist} /> : view.name === "likedBy" ? <LikedByPage artist={view.id} thumb={view.thumb} old={view.old} saved={view.saved} /> : view.name === "playlist" ? <PlaylistPage id={view.id} /> : view.name === "folder" ? <FolderPage id={view.id} /> : view.name === "shared" ? <SharedPage id={view.id} /> : view.name === "profile" ? <ProfilePage id={view.id} /> : view.name === "mix" ? <MixPage id={view.id} /> : view.name === "radio" ? <RadioPage id={view.id} /> : view.name === "thisis" ? <ThisIsPage id={view.id} by={view.by} /> : view.name === "featuring" ? <FeaturingPage id={view.id} by={view.by} /> : view.name === "station" ? <StationPage id={view.id} /> : view.name === "remix" ? <SongEditor key={view.id} t={view.track} /> : view.name === "genre" ? <GenrePage id={view.id} /> : <CollectionPage id={view.id} />
  ) : view.name === "home" ? <Home /> : view.name === "browse" ? <Browse /> : view.name === "search" ? <Search /> : view.name === "settings" ? <Settings /> : view.name === "history" ? <HistoryPage /> : view.name === "nonstop" ? <NonstopPage /> : view.name === "recent" ? <RecentPage /> : view.name === "mixtape" ? <MixtapePage /> : view.name === "added" ? <AddedPage /> : view.name === "local" ? <LocalPage /> : view.name === "charts" ? <ChartsPage /> : view.name === "releases" ? <ReleasesPage /> : view.name === "ytmusic" ? <YouTubeMusicPage /> : view.name === "wrapped" ? <WrappedPage /> : <Library />;
}, (a, b) => JSON.stringify(a.view) === JSON.stringify(b.view));

function Room({ page }: { page?: View }) {
  const own = useRooms((s) => (page?.name === "mix" || page?.name === "radio" || page?.name === "thisis" || page?.name === "featuring" || page?.name === "station" ? s[page.id] : undefined)), hide = !!page && "id" in page && !own;
  const thumb = useStore((s) => s.queue[s.index]?.thumb), [lays, setLays] = useState<string[]>([]);
  const paused = usePaused(), covered = useStore((s) => !!s.sheet);
  useEffect(() => {
    if (!own && !thumb) return;
    // A cover that can't be read on a canvas falls back to CSS's blur ("raw").
    const u = own ?? art(thumb, 300)!;
    let t = 0, gone = false;
    glow(u).then((b) => {
      if (gone) return;
      const lay = b ?? `raw ${u}`;
      setLays((l) => (l.at(-1) === lay ? l : [...l, lay]));
      t = window.setTimeout(() => setLays((l) => l.slice(-1)), 1500);
    });
    return () => ((gone = true), clearTimeout(t));
  }, [own, thumb]);
  return <div aria-hidden data-paused={paused || covered || undefined} className={`ns-room ${hide ? "off" : ""}`}>{lays.map((u) => <div key={u} className={u.startsWith("raw ") ? "raw" : ""}>{[0, 1, 2].map((i) => <i key={i} style={{ "--img": `url("${u.replace(/^raw /, "")}")`, ...fit(lights.get(u)) } as CSSProperties} />)}</div>)}</div>;
}

function useLiquid() {
  const liquid = useSettings((s) => s.glass === "liquid" && s.look !== "nonchalant"), queue = useSettings((s) => s.queue || s.friends), theme = useSettings((s) => s.theme);
  // Before paint, so a pane that just opened (the queue) gets its glass on the frame it first shows.
  useLayoutEffect(() => {
    if (!onMac) return;
    if (liquid || wasLiquid) void getCurrentWindow().setEffects({ effects: liquid ? [] : [Effect.LiquidGlassRegular, Effect.Sidebar], state: EffectState.FollowsWindowActiveState }); // lib.rs starts it as glass
    wasLiquid = liquid;
    if (!liquid) return void invoke("liquid", { panels: [], zoom: 1, width: 0 });
    // Measured and sent in the same frame the page lays out (ResizeObserver runs before paint), so the panes keep up with a sidebar being dragged.
    const send = () => {
      // Always the same four slots, an empty one for a pane that's shut (the queue): a new count makes lib.rs build all the glass again, which flickers.
      const panels = [0, 1, 2, 3].map((i) => { const el = document.querySelector<HTMLElement>(`[data-liquid="${i}"]`), r = el?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height, parseFloat(getComputedStyle(el!).borderTopLeftRadius), i] : [0, 0, 0, 0, 0, i]; });
      // Mid-drag of a sidebar or the queue, each pane's glass reaches everywhere its moving edge could go (lib.rs clips it to the pane), so it never
      // changes size: resized glass samples the window behind again and shows a flat frame, a flicker over a busy app behind ours.
      const row = [0, 1, 3].map((i) => panels[i]).filter((p) => p[2]), L = Math.min(...row.map((p) => p[0])), R = Math.max(...row.map((p) => p[0] + p[2]));
      const held = /\b(resizing|folding)\b/.test(document.documentElement.className);
      for (const p of panels) p.push(...(!held || p[5] == 2 || !p[2] ? [p[0], p[2]] : p[5] == 0 ? [p[0], R - p[0]] : p[5] == 1 ? [L, p[0] + p[2] - L] : [L, R - L]));
      const css = getComputedStyle(document.getElementById("gaps")!), rgba = (c: string) => { const [r, g, b, a = 1] = c.match(/[\d.]+/g)!.map(Number); return [r / 255, g / 255, b / 255, a]; };
      // The gaps' colour and the content card's veil, light or dark.
      // The page width goes with them, measured in the same layout, so lib.rs can skip panels measured before a new zoom laid out: that happens a moment after the setting changes, and the ResizeObserver sends then.
      void invoke<boolean>("liquid", { zoom: useSettings.getState().zoom, width: innerWidth, panels, back: rgba(css.backgroundColor), veil: rgba(css.color) }).then((ok) => ok || useSettings.setState({ glass: true }));
    };
    const watch = new ResizeObserver(send);
    document.querySelectorAll("[data-liquid]").forEach((el) => watch.observe(el));
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const drag = new MutationObserver(send); // a drag starting or ending (.resizing)
    drag.observe(document.documentElement, { attributeFilter: ["class"] });
    dark.addEventListener("change", send); // no window resize listener: the panes resize with the window, so the ResizeObserver already sends, and a second send each frame slowed a window being tiled
    return () => { watch.disconnect(); drag.disconnect(); dark.removeEventListener("change", send); };
  }, [liquid, queue, theme]);
}

// Windows has no title bar here (lib.rs), so its three buttons sit in the strip above the cards, drawn in
// its own icon font. They stay usable over the welcome.
const onWindows = "__TAURI_INTERNALS__" in window && /Windows/.test(navigator.userAgent);
// macOS: double-clicking anywhere that drags the window zooms it, like a title bar. Tauri's own double-click
// never fires there, since the drag each click starts swallows the click count, so this counts clicks itself.
if ("__TAURI_INTERNALS__" in window && /Mac/.test(navigator.userAgent)) {
  const drags = (e: MouseEvent) => e.button === 0 && e.target instanceof HTMLElement && e.target.hasAttribute("data-tauri-drag-region");
  let last = { at: -1e9, x: 0, y: 0 };
  addEventListener("mousedown", (e) => {
    if (!drags(e)) return;
    const twice = e.timeStamp - last.at < 500 && Math.abs(e.screenX - last.x) + Math.abs(e.screenY - last.y) < 6;
    last = twice ? { at: -1e9, x: 0, y: 0 } : { at: e.timeStamp, x: e.screenX, y: e.screenY };
    e.preventDefault(), e.stopImmediatePropagation(), void (twice ? getCurrentWindow().toggleMaximize() : invoke("drag")); // lib.rs drag, not Tauri's macOS drag
  }, true);
  // Should Tauri's double-click ever fire, it would zoom straight back.
  addEventListener("mouseup", (e) => drags(e) && e.detail === 2 && e.stopImmediatePropagation(), true);
}
function WindowButtons({ locked }: { locked?: boolean }) {
  const tr = useT();
  const [win] = useState(getCurrentWindow);
  const [max, setMax] = useState(false);
  useEffect(() => {
    void win.isMaximized().then(setMax);
    const off = win.onResized(() => void win.isMaximized().then(setMax));
    return () => void off.then((f) => f());
  }, [win]);
  const tone = locked ? "text-white/80 hover:bg-white/10" : "text-ink/80 hover:bg-ink/10";
  const button = `grid h-8 w-[46px] place-items-center font-['Segoe_Fluent_Icons','Segoe_MDL2_Assets'] text-[10px] transition-colors ${tone}`;
  return (
    <>
      <button
        onClick={(e) => pick([
          { text: tr("settings.checkUpdates"), icon: CloudDownload, action: () => void import("./update").then((u) => u.checkForUpdateAndNotify()) },
          { item: "Separator" },
          { text: tr("menubar.github"), action: () => void import("@tauri-apps/plugin-opener").then((o) => o.openUrl("https://github.com/mikec-1/mixtape-desktop")) },
          { text: tr("menubar.reportProblem"), action: () => void import("@tauri-apps/plugin-opener").then((o) => o.openUrl("https://github.com/mikec-1/mixtape-desktop/issues/new")) },
          { item: "Separator" },
          { text: tr("tray.quitMixtape"), action: () => void win.destroy() },
        ], e.currentTarget)}
        aria-label="Mixtape"
        className={`fixed top-0 left-0 z-[110] flex h-8 items-center gap-1.5 px-2.5 text-[12px] font-semibold transition-colors ${tone}`}
      >
        <Mark size={13} className="fill-brand" />
        <span>Mixtape</span>
        <ChevronDown size={12} className="opacity-65" />
      </button>
      <div className="fixed top-0 right-0 z-[110] flex">
        <button aria-label={tr("app.minimise")} onClick={() => win.minimize()} className={button}>{"\uE921"}</button>
        <button aria-label={max ? tr("app.restore") : tr("app.maximise")} onClick={() => win.toggleMaximize()} className={button}>{max ? "\uE923" : "\uE922"}</button>
        <button aria-label={tr("common.close")} onClick={() => win.close()} className={`grid h-8 w-[46px] place-items-center font-['Segoe_Fluent_Icons','Segoe_MDL2_Assets'] text-[10px] transition-colors hover:bg-[#c42b1c] hover:text-white ${locked ? "text-white/80" : "text-ink/80"}`}>{"\uE8BB"}</button>
      </div>
    </>
  );
}


// Wide enough that the traffic lights (lib.rs) sit as far from the divider as from the top and left; the rows' 9px inset centres the icons in it, open or folded, so nothing moves as it folds.
const RAIL = 90;
// Widths saved under the old 180, 200 and 220 minimums grow to 240, room for a pinned, downloaded row's song count.
// It opens up to 30% of the window, from 240 to 420.
const widest = () => Math.round(Math.min(420, Math.max(240, innerWidth * 0.3)));
const useSidebar = () => ({ open: useSettings((s) => s.sidebar), width: useSettings((s) => Math.min(widest(), Math.max(240, s.sidebarWidth))) });
const toggleSidebar = (sidebar = !useSettings.getState().sidebar) => useSettings.setState({ sidebar });
// Folding, the page lays out once, at the width it ends at, rather than every frame (its type is sized to it): it's pinned to the right,
// so the sidebar slides off or over its left edge. html.folding holds the Liquid Glass and drops the blurs meanwhile, as a drag does.
function useFold(nav: React.RefObject<HTMLElement | null>, open: boolean, end: number) {
  useLayoutEffect(() => {
    const pages = document.querySelector<HTMLElement>("[data-pages]"), start = nav.current?.offsetWidth; // still the width it folds from: the transition has just begun
    if (!pages || !start || start === end) return; // Reduce Motion, or a drag that snapped it shut
    const html = document.documentElement, done = () => ((pages.style.left = pages.style.width = ""), html.classList.remove("folding"));
    pages.style.width = `${pages.offsetWidth + start - end}px`; pages.style.left = "auto"; html.classList.add("folding");
    const t = setTimeout(done, 320);
    return () => (clearTimeout(t), done());
  }, [open]);
}
// As in Spotify, a window dragged narrower than 920 folds the sidebar to the rail, which gives a song list room
// for its Album column again; dragged wider, a sidebar folded this way opens back up. In Nonchalant an open queue
// counts against the width (index.css .ns-queue), so opening it in a small window folds the sidebar rather than crush the page.
let autoFolded = false;
const narrow = () => { const s = useSettings.getState(); return innerWidth - (s.queue && s.look === "nonchalant" ? 340 : 0) < 920; };
let was = narrow();
const refold = () => { const n = narrow(); if (n === was) return; was = n; n ? useSettings.getState().sidebar && ((autoFolded = true), toggleSidebar(false)) : autoFolded && ((autoFolded = false), toggleSidebar(true)); };
addEventListener("resize", refold);
useSettings.subscribe((s, p) => (s.queue !== p.queue || s.look !== p.look) && refold());
// Dragged past halfway between the rail and 240 it snaps shut, like Spotify's; dragged back past it, it opens.
const resize = (w: number, rail: number) => (w < (rail + 240) / 2 ? toggleSidebar(false) : useSettings.setState({ sidebar: true, sidebarWidth: Math.round(Math.min(widest(), Math.max(240, w))) }));

const fold = (part: "library" | "playlists") => useSettings.setState((s) => ({ folded: s.folded?.includes(part) ? s.folded.filter((f) => f !== part) : [...(s.folded ?? []), part] }));
const twist = (id: string) => useSettings.setState((s) => ({ openFolders: s.openFolders?.includes(id) ? s.openFolders.filter((f) => f !== id) : [...(s.openFolders ?? []), id] }));
// A Library row: the Library page shown one way (filter and order), as Spotify's sidebar links do.
const makeMenu = () => [{ text: t("app.newPlaylistEllipsis"), icon: ListMusic, action: () => newSheet() }, { text: t("app.newFolder"), icon: FolderIcon, action: () => { const id = newFolder(); if (id) openView({ name: "folder", id }); } }];
// Right-click on the sidebar's blank space, as in the simulator.
// Nonchalant's sidebar has nothing to edit (its rows are fixed), so it isn't offered there.
const sideMenu = (e: { preventDefault(): void }) => (e.preventDefault(), popup([...makeMenu(), { item: "Separator" as const }, ...(useSettings.getState().look === "nonchalant" ? [] : [{ text: t("app.editSidebar"), icon: PencilLine, action: editSidebar }]), { text: useSettings.getState().sidebar ? t("app.hideSidebar") : t("app.showSidebar"), icon: PanelLeftClose, action: () => toggleSidebar() }]));
// Edit Sidebar: tick the rows that show and drag them anywhere, into the top group or Library, and drag Library and
// Playlists by their names above or below the rest. It opens the sidebar and Library.
const useEditing = create(() => ({ on: false }));
const editSidebar = () => (useEditing.setState({ on: true }), useSettings.setState((s) => ({ sidebar: true, folded: s.folded?.filter((f) => f !== "library") })));
const GROUPS = { top: ["home", "browse", "history", ...(NONSTOP ? ["nonstop"] : [])], lib: ["liked", "added", "albums", "artists", "youtube", "local"] };
const ROWS = [...GROUPS.top, ...GROUPS.lib], BLOCKS = ["top", "library", "playlists"];
type Order = Partial<Record<"top" | "lib" | "blocks", string[]>> | undefined;
// A row sits in whichever group you dragged it to, and a row that's never been moved in its own.
const ordered = (g: "top" | "lib", saved: Order) => {
  const mine = saved?.[g]?.filter((k) => ROWS.includes(k)) ?? [], theirs = saved?.[g === "top" ? "lib" : "top"] ?? [];
  return [...mine, ...GROUPS[g].filter((k) => !mine.includes(k) && !theirs.includes(k))];
};
const blocks = (saved: Order) => { const mine = saved?.blocks?.filter((b) => BLOCKS.includes(b)) ?? []; return [...mine, ...BLOCKS.filter((b) => !mine.includes(b))]; };
// Dropped on a row it goes where that row is (after it, coming from above); dropped on Library's name, first in Library.
const moveRow = (from: string, g: "top" | "lib", on?: string, after?: boolean) => useSettings.setState((s) => {
  const was = ordered(g, s.sidebarOrder), list = was.filter((x) => x !== from), other = ordered(g === "top" ? "lib" : "top", s.sidebarOrder).filter((x) => x !== from);
  list.splice(on ? list.indexOf(on) + (after ? 1 : 0) : 0, 0, from);
  return { sidebarOrder: { ...s.sidebarOrder, [g]: list, [g === "top" ? "lib" : "top"]: other } };
});
const moveBlock = (from: string, on: string, after: boolean) => useSettings.setState((s) => {
  const was = blocks(s.sidebarOrder), list = was.filter((x) => x !== from);
  list.splice(list.indexOf(on) + (after ? 1 : 0), 0, from);
  return { sidebarOrder: { ...s.sidebarOrder, blocks: list } };
});
const setHidden = (k: string, off: boolean) => useSettings.setState((s) => ({ sidebarHidden: off ? [...(s.sidebarHidden ?? []), k] : s.sidebarHidden?.filter((x) => x !== k) }));
// Your own songs play from the row's menu, as from their page.
const plays: Record<string, () => Track[]> = { liked: () => useLibrary.getState().liked, added: addedTracks, local: localTracks };

// The sidebar, as the Mixtape simulator draws it: one scrolling list from Home down to the last playlist.
function Sidebar() {
  const vault = useSettings(s => s.vault);
  const tr = useT();
  const inert = useStore(covered);
  const { open, width } = useSidebar();
  const view = useStore((s) => s.stack.at(-1)!), source = useStore((s) => s.source), paused = usePaused(), playingStation = usePlaying();
  const { libraryFilter, librarySort, folded = [], openFolders = [] } = useSettings();
  const l = useLibrary(), local = useLocal((s) => (s.folders.length ? Object.keys(s.files).length : -1));
  const onLibrary = view.name === "library";
  const at = (name: string, id?: string) => view.name === name && (!id || ("id" in view && view.id === id));
  const row = (icon: LucideIcon, label: string, active: boolean, onClick: () => void, move?: string) => <SideButton move={move} icon={icon} label={label} active={active} open={open} onClick={onClick} />;
  const editing = useEditing((s) => s.on), hidden = useSettings((s) => s.sidebarHidden) ?? [], order = useSettings((s) => s.sidebarOrder);
  const parts = useRef<HTMLDivElement>(null), [bar, setBar] = useState<number>();
  // Edit Sidebar's dragging, by pointer (WebKit's own drag never reaches the page in the app): a row or a whole part
  // (Library, Playlists) picked up, a bar where it would land, and it moves there when let go.
  const grab = (k: string) => ({ "data-side": k, onPointerDown: (e: React.PointerEvent) => {
    if (e.button) return;
    const x0 = e.clientX, y0 = e.clientY;
    let moved = false, to: (() => void) | undefined;
    const move = (e: PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
      moved = true, (to = undefined), document.documentElement.classList.add("dragging");
      // Whatever's nearest the pointer, up or down, wherever it is across: past the last one, it goes last.
      const py = e.clientY, near = (sel: string, span: (el: HTMLElement) => [number, number]) => [...parts.current!.querySelectorAll<HTMLElement>(sel)].map((el) => [el, ...span(el)] as const).sort((a, b) => Math.max(a[1] - py, py - a[2], 0) - Math.max(b[1] - py, py - b[2], 0))[0];
      let y: number | undefined;
      if (BLOCKS.includes(k)) {
        // A part goes before or after the nearest part, by which half of it the pointer is in.
        const [part, top, bottom] = near("[data-part]", (el) => [(el.firstElementChild ?? el).getBoundingClientRect().top, (el.lastElementChild ?? el).getBoundingClientRect().bottom]) ?? [], on = part?.dataset.part;
        if (part && on && on !== k) { const after = py > (top! + bottom!) / 2; (y = after ? bottom : top), (to = () => moveBlock(k, on, after)); }
      } else {
        // A row goes above or below the nearest row; nearest Library's name, first in Library.
        const [row, top, bottom] = near("[data-group], [data-side=library]", (el) => { const r = el.getBoundingClientRect(); return [r.top, r.bottom]; }) ?? [], on = row?.dataset.side;
        if (row && on === "library") (y = bottom), (to = () => moveRow(k, "lib"));
        else if (row && on && on !== k) { const after = py > (top! + bottom!) / 2; (y = after ? bottom : top), (to = () => moveRow(k, row.dataset.group as "top" | "lib", on, after)); }
      }
      const box = parts.current!;
      setBar(y === undefined ? undefined : y - box.getBoundingClientRect().top + box.scrollTop);
    };
    const up = () => {
      removeEventListener("pointermove", move), removeEventListener("pointerup", up), document.documentElement.classList.remove("dragging"), setBar(undefined), to?.();
      // A drag isn't a click: the click that ends it doesn't tick the row.
      const eat = (e: MouseEvent) => (e.stopPropagation(), e.preventDefault());
      if (moved) (addEventListener("click", eat, true), setTimeout(() => removeEventListener("click", eat, true)));
    };
    addEventListener("pointermove", move), addEventListener("pointerup", up);
  } });
  useEffect(() => { if (!editing) return; const esc = (e: KeyboardEvent) => e.key === "Escape" && useEditing.setState({ on: false }); addEventListener("keydown", esc); return () => removeEventListener("keydown", esc); }, [editing]);
  const apart = useYtPrefs((s) => s.separate), authed = !!useYtMusic((s) => s.auth); // YouTube Music gets a row while it's kept separate
  const rows: Record<string, [LucideIcon, string, boolean, () => void, number?]> = {
    home: [House, tr("app.home"), view.name === "home", () => go("home")],
    browse: [Compass, tr("app.browse"), view.name === "browse", () => go("browse")],
    history: [Clock, tr("app.history"), at("history"), () => openView({ name: "history" })],
    nonstop: [InfinityIcon, tr("app.nonstop"), at("nonstop") || at("station"), () => openView({ name: "nonstop" })],
    liked: [Heart, tr("app.likedSongs"), at("playlist", "liked"), () => openView({ name: "playlist", id: "liked" }), l.liked.length],
    added: [Plus, tr("app.recentlyAdded"), at("added"), () => openView({ name: "added" })],
    albums: [Disc3, tr("app.albums"), onLibrary && libraryFilter === "albums", () => showLibrary("albums"), l.saved.length],
    artists: [MicVocal, tr("app.artists"), onLibrary && libraryFilter === "artists", () => showLibrary("artists"), l.followed.length],
    youtube: [CirclePlay, "YouTube Music", onLibrary && libraryFilter === "youtube", () => showLibrary("youtube")],
    local: [HardDrive, onWindows ? tr("app.onThisPc") : tr("app.onThisMac"), at("local"), () => openView({ name: "local" }), local],
  };
  // A row of the sidebar's own: right-click to open, play, hide it or edit the sidebar; editing, a click ticks it and a drag moves it.
  const nav = (g: "top" | "lib") => ordered(g, order).filter((k) => (k !== "local" || local >= 0) && (k !== "youtube" || (apart && authed)) && (editing || !hidden.includes(k))).map((k) => {
    const [icon, label, active, click, count] = rows[k], off = hidden.includes(k);
    const hide = () => (setHidden(k, true), notify({ text: tr("app.hiddenFromSidebar", { label }), undo: () => setHidden(k, false) }));
    const menu = (e: React.MouseEvent) => (e.preventDefault(), e.stopPropagation(), popup([{ text: tr("common.open"), action: click }, ...(plays[k] ? [{ text: tr("common.play"), icon: Play, action: () => playList(plays[k](), k === "local" ? "local" : k) }] : []), { item: "Separator" as const }, { text: tr("app.hideFromSidebar"), icon: EyeOff, action: hide }, { text: tr("app.editSidebar"), icon: PencilLine, action: editSidebar }]));
    return editing ? (
      <SideButton key={k} move={k} icon={icon} label={label} open={open} onClick={() => setHidden(k, !off)} count={count} tick={!off} extra={{ ...grab(k), "data-group": g, onContextMenu: menu }} />
    ) : (
      <SideButton key={k} move={k} icon={icon} label={label} active={active} open={open} onClick={click} count={count} right={k === "nonstop" && playingStation ? <Eq paused={paused} /> : undefined} extra={{ onContextMenu: menu }} />
    );
  });
  // Your playlists as the Library's Playlists tab lists them: Liked Songs and your pins on top, then in the Library's order.
  // Search and order for the playlists, as in Spotify's sidebar: the order is the Library's own.
  const [q, setQ] = useState(""), [finding, setFinding] = useState(false);
  // Recently Played and Local Files too, as the Library's tiles.
  const recents = useRecents(), played = useHistory((s) => s.recent.length), lists = useOffline((s) => s.lists), saved = useOffline((s) => Object.keys(s.lists).filter((k) => progress(k, s)?.done).join("\n")).split("\n"); // the lists with every song down
  const list = libraryItems(l, recents, librarySort, "playlists", q, local, lists, undefined, played >= 10 ? played : 0).filter((i) => !(i.kind === "liked" || i.kind === "local") || hidden.includes(i.kind) || l.pinned.includes(i.key)); // Liked Songs and On this Mac have rows of their own, so they list here too only while pinned
  const ytLists = useYtLists(apart && authed, q); // kept separate, your YouTube Music playlists list here too
  const rowLook = (on: boolean) => `press flex h-14 w-full shrink-0 items-center gap-2 rounded-lg text-left text-ink ${on ? "bg-ink/[0.07]" : "hover:bg-ink/[0.04]"}`;
  // One of them, with its cover and, open, its name over what it is (and its pin), as the Library's list draws it.
  const entry = (i: Item, kid?: boolean, pad = "") => {
    const view = itemView(i), here = at(view.name, "id" in view ? view.id : undefined);
    return (
      <button key={i.key} onClick={() => openView(view)} onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), itemMenu(i, [], true))} aria-label={open ? undefined : i.title} title={open ? undefined : i.title} aria-current={here ? "page" : undefined} {...(open && fullName)} className={`side ${rowLook(here)} ${open && kid ? "pl-5" : "pl-[9px]"} ${open ? pad : ""}`}>
        <span className="size-11 shrink-0 overflow-hidden rounded-md bg-disc"><ItemCover item={i} small /></span>
        {open && (
          <span className={`grid min-w-0 flex-1 gap-0.5 ${pad ? "" : "pr-[9px]"}`}>
            {/* The playing bars sit on the name's line; the pin and the downloaded mark lead the line under it, as in Spotify. Both lines stop as far from the row's right edge as the cover sits from its left. */}
            <span className="flex min-w-0 items-center gap-2"><span className={`clip min-w-0 flex-1 text-[14px] font-semibold ${source === i.key ? "text-brand-ink" : ""}`}>{i.title}</span>{source === i.key && <Eq paused={paused} />}</span>
            <span className="flex min-w-0 items-center gap-1 text-[13px] font-medium text-muted">{l.pinned.includes(i.key) && <PinMark />}{saved.includes(i.key) && <SavedMark />}<span className="flex h-[1lh] min-w-0 flex-1 flex-wrap overflow-hidden">{i.sub.split(" · ").map((x, n) => <span key={n} className="whitespace-nowrap">{n ? `\u00a0· ${x}` : x}</span>)}</span></span>
          </span>
        )}
      </button>
    );
  };
  // A folder: its row opens its page, the arrow opens it here to show its playlists underneath.
  const folder = (i: Item) => {
    const shown = openFolders.includes(i.id), kids = libraryItems(l, recents, librarySort, "playlists", "", -1, {}, i.id);
    return (
      <Fragment key={i.key}>
        <div className="relative shrink-0">
          {entry(i, false, "pr-8")}
          {open && (
            <button onClick={() => twist(i.id)} aria-label={shown ? tr("app.closeFolder") : tr("app.openFolder")} title={shown ? tr("app.closeFolder") : tr("app.openFolder")} aria-expanded={shown} className="press absolute top-1/2 right-2 grid size-[18px] -translate-y-1/2 place-items-center rounded-[5px] text-muted hover:bg-ink/[0.07] hover:text-ink">
              <ChevronDown size={14} className={`transition-transform ${shown ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
        {shown && (kids.length ? kids.map((k) => entry(k, true)) : open && <p className="py-1.5 pl-7 text-[12px] text-muted">{tr("app.noPlaylistsInFolder")}</p>)}
      </Fragment>
    );
  };
  const foldButton = (part: "library" | "playlists", label: string) => (
    <button onClick={(e) => (e.stopPropagation(), fold(part))} aria-label={tr("app.foldSection", { label })} title={tr("app.foldSection", { label })} aria-expanded={!folded.includes(part)} className="press grid size-[18px] shrink-0 place-items-center rounded-[5px] text-muted hover:bg-ink/[0.07] hover:text-ink">
      <ChevronDown size={16} className={`transition-transform ${folded.includes(part) ? "-rotate-90" : ""}`} />
    </button>
  );
  return (
    <nav inert={inert} data-tauri-drag-region data-liquid="0" onContextMenu={sideMenu} style={{ width: open ? width : `max(${RAIL}px, ${RAIL}px / var(--z))` }} className={`relative flex shrink-0 flex-col gap-3 bg-transparent pt-[calc(14px/var(--z))] pb-1 max-md:hidden ${open ? "px-3.5" : "px-[calc((max(90px,90px/var(--z))-62px)/2)]"} transition-[width,padding] duration-300 ease-drawer in-[.zooming]:transition-none in-[.resizing]:transition-none`}>
      {/* On macOS, reserve the traffic lights' row; the Mixtape bars sit top-left in the icon column (open or collapsed) and swap into the fold icon on hover. */}
      <div data-tauri-drag-region className="shrink-0">
        {onMac && <div data-tauri-drag-region className="h-[calc(34px/var(--z))] shrink-0" />}
        <div data-tauri-drag-region className="flex h-9 shrink-0 items-center gap-1.5 pl-[9px]">
          <span className="grid w-11 shrink-0 place-items-center">
            <button
              onClick={() => toggleSidebar()}
              aria-label={open ? tr("app.hideSidebar") : tr("app.showSidebar")}
              title={open ? tr("app.hideSidebar") : tr("app.showSidebar")}
              className="side-swap press grid size-9 place-items-center rounded-lg text-ink hover:bg-ink/[0.06]"
            >
              <Mark size={21} className="fill-brand" />
              {open ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
            </button>
          </span>
          {open && (
            <span className="pointer-events-none text-[17px] font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">
              Mixtape
            </span>
          )}
        </div>
      </div>
      {/* Search is the first row, a sidebar row like the rest, with its shortcut beside it. */}
      {editing ? <p className="mb-0.5 flex h-9 shrink-0 items-center px-2 text-[12px] text-muted">{tr("app.editSidebarHint")}</p> : <div className="mb-0.5 shrink-0"><SideButton move="search" icon={SearchIcon} label={tr("app.search")} active={view.name === "search"} open={open} onClick={() => searchTab()} kbd={comboOf("search") && showCombo(comboOf("search"))} /></div>}
      <div ref={parts} className="relative -mx-0.5 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-0.5 overflow-y-auto px-0.5 [scrollbar-width:none]">
        {blocks(order).map((b) => [b, b === "top" ? nav("top") : undefined] as const).filter(([b, rows]) => b !== "top" || rows!.length || (vault && !editing)).map(([b, rows], n) => {
          const line = n ? "mt-[25px] before:absolute before:inset-x-2 before:-top-[13px] before:h-px before:bg-ink/[0.08]" : ""; // a line between parts
          if (b === "top") {
            if (vault && !editing && rows) {
              const index = rows.findIndex(row => row.key === "nonstop");
              rows.splice(index < 0 ? rows.length : index + 1, 0, <UnreleasedNav key="vault" open={open} active={view.name === "vault"} />);
            }
            return <div key={b} data-part={b} className={`relative grid shrink-0 gap-0.5 ${line}`}>{rows}</div>;
          }
          if (b === "library") return (
            <div key={b} data-part={b} className="contents">
              {/* Library is a row of its own; in the closed sidebar a line sits above it. */}
              <div className={`relative shrink-0 ${line}`}>
                {editing ? <SideButton move="library" icon={LibraryIcon} label={tr("app.library")} open={open} onClick={() => {}} extra={grab("library")} /> : row(LibraryIcon, tr("app.library"), onLibrary && !libraryFilter, () => showLibrary(), "library")}
                {open && !editing && <span className="absolute top-1/2 right-2 -translate-y-1/2">{foldButton("library", tr("app.library"))}</span>}
              </div>
              {(editing || !folded.includes("library")) && nav("lib")}
            </div>
          );
          return (
            <div key={b} data-part={b} className="contents">
        {/* Playlists is a row like Library: it opens the Library's Playlists tab, + makes a playlist or folder.
            The magnifier turns the row itself into a filter, its count of matches where the name was. */}
        {/* Filter and order show on hover, and the name stops short of the buttons rather than running under them. */}
        <div className={`group relative shrink-0 ${line} [&>button]:pr-[52px] hover:[&>button]:pr-[96px] focus-within:[&>button]:pr-[96px]`}>
          {editing ? <SideButton move="playlists" icon={ListMusic} label={tr("app.playlists")} open={open} onClick={() => {}} extra={grab("playlists")} /> : open && (finding || q) ? (
            <label className="flex h-9 items-center gap-3 rounded-lg bg-ink/[0.07] pr-2 pl-[9px]">
              <span className="grid w-11 shrink-0 place-items-center"><SearchIcon size={18} className="text-accent" /></span>
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setFinding(false)} onKeyDown={(e) => e.key === "Escape" && (setQ(""), e.currentTarget.blur())} placeholder={tr("app.filterPlaylists")} aria-label={tr("app.filterPlaylists")} className="min-w-0 flex-1 bg-transparent text-[14px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-muted" />
              {q && <em className="text-[12px] font-semibold text-muted not-italic tabular-nums">{list.length}</em>}
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => (setQ(""), setFinding(false))} aria-label={tr("app.stopFiltering")} className="press grid size-[18px] shrink-0 place-items-center rounded-[5px] text-muted hover:bg-ink/[0.07] hover:text-ink"><X size={14} /></button>
            </label>
          ) : (
            <>
              {row(ListMusic, tr("app.playlists"), onLibrary && libraryFilter === "playlists", () => showLibrary("playlists"), "playlists")}
              {open && (
                <span className="absolute top-1/2 right-2 flex -translate-y-1/2 gap-1">
                  <button onClick={() => setFinding(true)} aria-label={tr("app.filterPlaylists")} title={tr("app.filterPlaylists")} className="press hidden group-focus-within:grid group-hover:grid size-[18px] place-items-center rounded-[5px] text-muted hover:bg-ink/[0.07] hover:text-ink"><SearchIcon size={14} /></button>
                  <button onClick={(e) => pick(LIBRARY_SORTS.map(([s, key]) => ({ text: tr(key), checked: librarySort === s, action: () => useSettings.setState({ librarySort: s }) })), e.currentTarget)} aria-label={tr("app.orderBy", { sort: tr(LIBRARY_SORTS.find(([s]) => s === librarySort)?.[1] ?? "core.sortRecents") })} title={tr("app.orderBy", { sort: tr(LIBRARY_SORTS.find(([s]) => s === librarySort)?.[1] ?? "core.sortRecents") })} className="press hidden group-focus-within:grid group-hover:grid size-[18px] place-items-center rounded-[5px] text-muted hover:bg-ink/[0.07] hover:text-ink"><ArrowUpDown size={14} /></button>
                  <button onClick={() => newSheet()} aria-label={tr("app.newPlaylist")} title={tr("app.newPlaylist")} className="press grid size-[18px] place-items-center rounded-[5px] text-muted hover:bg-ink/[0.07] hover:text-ink"><Plus size={16} /></button>
                  {foldButton("playlists", tr("app.playlists"))}
                </span>
              )}
            </>
          )}
        </div>
        {(editing || !folded.includes("playlists") || q) && [...list, ...ytLists].map((i) => (i.kind === "folder" ? folder(i) : entry(i)))}
        {open && q && !list.length && !ytLists.length && <p className="py-2 pl-[59px] text-[13px] text-muted">{tr("app.nothingCalled", { query: q })}</p>}
            </div>
          );
        })}
        {bar !== undefined && <span style={{ top: bar }} className="pointer-events-none absolute inset-x-2 h-0.5 -translate-y-1/2 rounded-full bg-brand" />}
      </div>
      {editing ? <button onClick={() => useEditing.setState({ on: false })} className="press h-9 shrink-0 rounded-full bg-ink text-[14px] font-semibold text-paper">{tr("common.done")}</button> : <div className="shrink-0">{row(SettingsIcon, tr("app.settings"), view.name === "settings", () => go("settings"), "settings")}</div>}
      <Resizer open={open} width={width} rail={RAIL} flush />
    </nav>
  );
}

// The resize handle fills the gap beside the sidebar. Keys follow the window-splitter pattern: arrows resize, Enter collapses.
// With flick (Nonchalant), a quick throw left or right folds or opens it, however far it moved.
function Resizer({ open, width, rail, flick, flush }: { open: boolean; width: number; rail: number; flick?: boolean; flush?: boolean }) {
  const tr = useT();
  const [dragging, setDragging] = useState(false), from = useRef({ x: 0, t: 0 });
  const drag = (on: boolean) => (setDragging(on), (document.documentElement.style.cursor = on ? "col-resize" : ""), document.documentElement.classList.toggle("resizing", on));
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={tr("app.resizeSidebar")}
      aria-valuenow={open ? width : rail}
      aria-valuemin={rail}
      aria-valuemax={widest()}
      tabIndex={0}
      onPointerDown={(e) => e.button === 0 && (e.currentTarget.setPointerCapture(e.pointerId), (from.current = { x: e.clientX, t: e.timeStamp }), drag(true))}
      onPointerMove={(e) => dragging && resize(e.clientX - e.currentTarget.parentElement!.getBoundingClientRect().left, rail)}
      onLostPointerCapture={(e) => {
        drag(false);
        const dx = e.clientX - from.current.x, v = dx / (e.timeStamp - from.current.t);
        if (flick && Math.abs(dx) > 8 && Math.abs(v) > 0.6) toggleSidebar(v > 0);
      }}
      onDoubleClick={() => toggleSidebar()}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
        if (by) resize((open ? width : rail) + by, rail);
        else if (e.key === "Enter") toggleSidebar();
        else return;
        e.preventDefault();
      }}
      className={`absolute inset-y-0 ${flush ? "-right-1 z-30" : "-right-2 z-10"} w-2 cursor-col-resize outline-none before:absolute before:inset-y-6 before:left-[3px] before:w-0.5 before:rounded-full before:bg-accent before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100 ${dragging ? "before:opacity-100" : "before:opacity-0"}`}
    />
  );
}

// Nonchalant's sidebar (Settings → Appearance → Look): search, three rows, then Your Library as one list of covers you
// can narrow to Playlists, Albums or Artists. Folded, it's a rail of covers, the playing one ringed.
const CHIPS = [["playlists", "app.playlists"], ["albums", "app.albums"], ["artists", "app.artists"]] as const;
// Nonchalant's own icons: bold and plain, a solid shape with one cut or mark. They hold still on hover.
const ni = (body: React.ReactNode) => ({ size = 24, ...p }: React.SVGProps<SVGSVGElement> & { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" {...p}>{body}</svg>;
const NsHome = ni(<><path d="M10 20.5v-4.5a2 2 0 0 1 4 0v4.5" /><path d="M3.5 10.6 12 3.5l8.5 7.1V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19z" fill="currentColor" fillOpacity={0.18} /></>);
const NsBrowse = ni(<><circle cx="12" cy="12" r="9" /><path d="m15.6 8.4-2 5.2-5.2 2 2-5.2z" fill="currentColor" /></>);
const NsHistory = ni(<><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity={0.18} /><path d="M12 3v0" /><path d="M12 7.5V12l3 2" /></>);
const NsNonstop = ni(<><path d="M12 12c-2-2.7-3.6-4-5.5-4a4 4 0 0 0 0 8c1.9 0 3.5-1.3 5.5-4Zm0 0c2 2.7 3.6 4 5.5 4a4 4 0 0 0 0-8c-1.9 0-3.5 1.3-5.5 4Z" fill="currentColor" fillOpacity={0.18} /></>);
const NsSearch = ni(<><circle cx="11" cy="11" r="7" /><path d="m20.5 20.5-4.5-4.5" /></>);
const NsLibrary = ni(<><path d="M5 4v16M10 4v16" /><path d="m15 4.6 4.4 15" /></>);
const NsSettings = ni(<><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2.2" fill="currentColor" /><circle cx="9" cy="17" r="2.2" fill="currentColor" /></>);
function UnreleasedNav({open, active}: {open:boolean; active:boolean}) {
  return <button className="side uw-nav h-9 rounded-lg text-sm font-semibold text-muted hover:bg-ink/[0.04] hover:text-ink"
    aria-label="UNRELEASED" title={open ? undefined : "UNRELEASED"} aria-current={active ? "page" : undefined}
    data-folded={!open || undefined} onClick={() => enterVault()}>{open ? "UNRELEASED" : "UNRL"}</button>;
}

function NSidebar() {
  const vault = useSettings(s => s.vault);
  const tr = useT();
  const inert = useStore(covered);
  const { open, width } = useSidebar(), ref = useRef<HTMLElement>(null);
  useFold(ref, open, open ? width : 76);
  const view = useStore((s) => s.stack.at(-1)!), source = useStore((s) => s.source), paused = usePaused(), playingStation = usePlaying();
  const { librarySort } = useSettings(), l = useLibrary(), recents = useRecents(), local = useLocal((s) => (s.folders.length ? Object.keys(s.files).length : -1));
  const [chip, setChip] = useState<(typeof CHIPS)[number][0]>();
  const list = libraryItems(l, recents, librarySort, chip, "", local);
  const at = (name: string, id?: string) => view.name === name && (!id || ("id" in view && view.id === id));
  const nav = (Icon: LucideIcon | ReturnType<typeof ni>, label: string, on: boolean, click: () => void, right?: ReactNode) => <button onClick={click} aria-label={label} title={open ? undefined : label} aria-current={on ? "page" : undefined} className={`side ${on ? "on" : ""}`}><Icon size={24} /><span>{label}</span>{open && right && <span className="ml-auto">{right}</span>}</button>;
  const combo = comboOf("search");
  return (
    <nav ref={ref} inert={inert} data-tauri-drag-region onContextMenu={sideMenu} style={{ width: open ? width : 76 }} className={`ns-side max-md:hidden ${open ? "" : "slim"}`}>
      {"__TAURI_INTERNALS__" in window && <div data-tauri-drag-region className="h-[calc(28px/var(--z))] shrink-0" />}{/* the window's buttons (Lights); the website has none, so the sidebar starts higher */}
      <div data-tauri-drag-region className="ns-logo">{/* the mark is the fold button: hovered, it blurs into the panel icon */}
        <button onClick={() => toggleSidebar()} aria-label={open ? tr("app.hideSidebar") : tr("app.showSidebar")} title={open ? tr("app.hideSidebar") : tr("app.showSidebar")} className="ns-swap"><Mark size={22} />{open ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}</button>
        <span>Mixtape</span>
      </div>
      <button onClick={() => searchTab()} aria-label={tr("app.search")} title={open ? undefined : tr("app.search")} className={`ns-find ${view.name === "search" ? "on" : ""}`}><NsSearch size={22} /><span>{tr("app.search")}</span>{combo && <kbd>{showCombo(combo)}</kbd>}</button>
      <div className="ns-nav">
        {nav(NsHome, tr("app.home"), view.name === "home", () => go("home"))}
        {nav(NsBrowse, tr("app.browse"), view.name === "browse", () => go("browse"))}
        {nav(NsHistory, tr("app.history"), at("history"), () => openView({ name: "history" }))}
        {NONSTOP && nav(NsNonstop, tr("app.nonstop"), at("nonstop") || at("station"), () => openView({ name: "nonstop" }), playingStation && <Eq paused={paused} />)}
        {vault && <UnreleasedNav open={open} active={at("vault")} />}
      </div>
      <div className={`ns-libhd ${view.name === "library" ? "on" : ""}`}><button onClick={() => showLibrary(chip)} title={open ? undefined : tr("app.yourLibrary")}><NsLibrary size={24} /><b>{tr("app.yourLibrary")}</b><span>{String(list.length)}</span></button></div>
      <div role="radiogroup" aria-label={tr("app.showFilterAria")} className="ns-chips">{CHIPS.map(([k, key]) => <button key={k} role="radio" aria-checked={chip === k} onClick={() => setChip(chip === k ? undefined : k)} className={chip === k ? "on" : ""}>{tr(key)}</button>)}</div>
      <div className="ns-lib">
        {list.map((i) => {
          const view = itemView(i), here = source === i.key, on = at(view.name, "id" in view ? view.id : undefined);
          return (
            <button key={i.key} onClick={() => openView(view)} onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), itemMenu(i, [], true))} aria-label={i.title} title={open ? undefined : i.title} aria-current={on ? "page" : undefined} className={`${on ? "on" : ""} ${here ? "here" : ""}`}>
              <span className={`ns-cv bg-disc ${i.kind === "artist" ? "rounded-full" : ""}`}><ItemCover item={i} small /></span>
              <div className="ns-tx min-w-0"><b>{i.title}</b><span>{i.sub}</span></div>
              {here && <Eq paused={paused} />}
            </button>
          );
        })}
      </div>
      <div className="ns-foot ns-nav">{nav(NsSettings, tr("app.settings"), view.name === "settings", () => go("settings"))}</div>
      <Resizer open={open} width={width} rail={76} flick />
    </nav>
  );
}

// A name cut short gets the whole of it as a tooltip, on hover or keyboard focus (Tip reads the title).
const fullName = { onPointerEnter: named, onFocus: named };
function named(e: React.SyntheticEvent<HTMLElement>) {
  const s = e.currentTarget.querySelector<HTMLElement>(".clip, .truncate");
  e.currentTarget.title = s && s.scrollWidth > s.clientWidth ? s.textContent! : "";
}

// A sidebar row: an orange icon, its name, and a count when it has one; closed, just the icon.
// Editing, a tick box ends it, and a row that's off fades.
// move: the icon's own little move on hover (index.css .side). One that drags is a div.
function SideButton({ icon: Icon, label, active, open, onClick, count, tick, move, kbd, right, extra }: { icon: LucideIcon; label: string; active?: boolean; open: boolean; onClick: () => void; count?: number; tick?: boolean; move?: string; kbd?: string; right?: ReactNode; extra?: React.HTMLAttributes<HTMLElement> & { [k: `data-${string}`]: string } }) {
  const Tag = extra?.onPointerDown ? "div" : "button";
  const keys = extra?.onPointerDown ? { role: tick === undefined ? undefined : "checkbox", "aria-checked": tick, tabIndex: tick === undefined ? -1 : 0, onKeyDown: (e: React.KeyboardEvent) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), onClick()) } : { "aria-pressed": tick };
  return (
    <Tag {...extra} {...keys} {...(open && fullName)} onClick={onClick} aria-label={label} title={open ? undefined : label} aria-current={active ? "page" : undefined} className={`side press flex h-9 w-full shrink-0 items-center gap-3 overflow-hidden rounded-lg pl-[9px] text-[14px] font-semibold whitespace-nowrap ${extra?.onPointerDown ? "cursor-grab active:cursor-grabbing" : ""} ${open ? "pr-2" : ""} ${active ? "bg-ink/[0.07] text-ink" : "text-muted hover:bg-ink/[0.04] hover:text-ink"} ${tick === false ? "opacity-45" : ""}`}>
      <span className="grid w-11 shrink-0 place-items-center"><Icon size={20} data-move={move} className="text-accent" /></span>
      {open && <span className="min-w-0 flex-1 truncate text-left">{label}</span>}
      {open && right}
      {open && kbd && <kbd className="font-sans text-[11px] font-semibold text-muted">{kbd}</kbd>}
      {open && !!count && <em className="text-[12px] font-semibold text-muted not-italic tabular-nums">{count}</em>}
      {open && tick !== undefined && <span className={`grid size-[18px] shrink-0 place-items-center rounded-[5px] ${tick ? "bg-ink text-paper" : "text-transparent ring-[1.5px] ring-muted ring-inset"}`}><Check size={12} strokeWidth={3} /></span>}
    </Tag>
  );
}

const fmt = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");
const fill = (v: number, max: number) => ({ "--p": `${(v / max) * 100 || 0}%` }) as CSSProperties;

// On: the accent, with a dot under it, as in Spotify.
const mode = (on: boolean) => `press relative grid size-8 shrink-0 place-items-center rounded-full ${on ? "text-accent after:absolute after:bottom-0 after:size-1 after:rounded-full after:bg-accent" : "text-ink/60 hover:text-ink"}`;
const icon = "press grid size-8 shrink-0 place-items-center rounded-full text-ink/60 hover:text-ink";
type Show = (kind: Kind) => (e: React.MouseEvent<HTMLElement>) => void;
// The Sound, Speed or Sleep Timer panel, opened from the button it sits above.
function usePanel() {
  const tr = useT();
  const [panel, setPanel] = useState<{ kind: Kind; at: DOMRect }>();
  const show: Show = (kind) => (e) => setPanel({ kind, at: e.currentTarget.getBoundingClientRect() });
  return [show, panel && <BarPanel label={tr(PANEL_KEYS[panel.kind])} at={panel.at} onClose={() => setPanel(undefined)}>{panel.kind === "output" ? <OutputAndStreamPanel /> : panel.kind === "sound" ? <SoundPanel /> : panel.kind === "speed" ? <SpeedPanel /> : <SleepPanel />}</BarPanel>] as const;
}

// The sheet or a dialog is over the page. The sidebar and page read it themselves, so opening the lyrics doesn't redraw every page in every tab.
const modalOpen = (s: { dialog?: { kind: string } }) => !!s.dialog && s.dialog.kind !== "jam";
const covered = (s: { sheet?: unknown; dialog?: { kind: string } }) => !!s.sheet || modalOpen(s);
// Going inert restyles the whole page (some 20ms), so under the sheet it waits till the sheet has opened, keeping that off its first frame.
function Main(props: ComponentProps<"main">) {
  const dialog = useStore(modalOpen), sheet = useStore((s) => !!s.sheet), [late, setLate] = useState(sheet);
  useEffect(() => {
    if (!sheet) return setLate(false);
    const t = setTimeout(() => setLate(true), 600);
    return () => clearTimeout(t);
  }, [sheet]);
  return <main inert={dialog || (sheet && late)} {...props} />;
}

function useJamRoom() {
  const room = useJam((s) => (s.role === "guest" ? s.state : undefined));
  const here = useJam((s) => (s.role === "guest" ? s.here : undefined));
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!room?.playing) return;
    const timer = window.setInterval(() => setTick((t) => (t + 1) & 1023), 500);
    return () => clearInterval(timer);
  }, [room?.playing, room?.updatedAt, room?.position]);
  const duration = room ? room.duration : 0;
  const time = room ? Math.min(duration || Infinity, hostAt(room)) : 0;
  return { room, here, time, duration };
}

function BarFill({ open, ns, room, roomTime, roomDuration }: { open: boolean; ns: boolean; room?: JamState; roomTime: number; roomDuration: number }) {
  const local = useAudio();
  const duration = room ? roomDuration : local.duration;
  const time = room ? roomTime : local.time;
  const p = duration ? (time / duration) * 100 : 0;
  const mask = !ns ? "linear-gradient(to top, rgb(0 0 0 / 0.65) 20%, transparent)" : undefined;
  return (
    <div
      data-fill
      className="absolute inset-0 -z-10 transition-opacity duration-500"
      style={{
        opacity: !open || ns ? 1 : 0,
        WebkitMaskImage: mask,
        maskImage: mask,
        background: `linear-gradient(to right, color-mix(in oklch, var(--color-accent-vivid) 22%, transparent) ${p}%, transparent calc(${p}% + 6%)), linear-gradient(to right, color-mix(in oklch, var(--color-accent-vivid) 9%, transparent) ${Math.min(100, p * 2)}%, transparent calc(${Math.min(100, p * 2)}% + 12%))`,
      }}
    />
  );
}

function MobileNav({ current }: { current: View["name"] }) {
  const tr = useT();
  const items = [
    { id: "home", label: tr("app.home"), icon: House },
    { id: "browse", label: tr("app.browse"), icon: Compass },
    { id: "search", label: tr("app.search"), icon: SearchIcon },
    { id: "library", label: tr("app.library"), icon: LibraryIcon },
    { id: "settings", label: tr("app.settings"), icon: SettingsIcon },
  ] as const;
  return (
    <nav aria-label={tr("app.primaryNavAria")} className="grid shrink-0 grid-cols-5 border-t border-ink/[0.08] bg-(--chrome) pb-[var(--sab)] md:hidden">
      {items.map(({ id, label, icon: Icon }) => {
        const on = current === id;
        return (
          <button
            key={id}
            onClick={() => go(id)}
            aria-current={on ? "page" : undefined}
            className={`press flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors ${on ? "text-accent" : "text-muted hover:text-ink"}`}
          >
            <Icon size={20} strokeWidth={on ? 2.25 : 1.9} />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}

// One line that uses every pixel of width and fades softly at whichever edge overflows, like Spotify's player bar.
function FadeLine({ className = "", title, resetKey, "aria-live": live, children }: { className?: string; title?: string; resetKey?: string; "aria-live"?: "polite"; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [fade, setFade] = useState({ left: false, right: false });
  const sync = () => {
    const el = box.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setFade((f) => (f.left === left && f.right === right ? f : { left, right }));
  };
  useLayoutEffect(() => {
    if (box.current) box.current.scrollLeft = 0;
    sync();
  }, [resetKey]);
  useEffect(() => {
    const el = box.current, text = inner.current;
    if (!el || !text) return;
    sync();
    const o = new ResizeObserver(sync);
    o.observe(el);
    o.observe(text);
    return () => o.disconnect();
  }, []);
  const mask = fade.left && fade.right
    ? "[mask-image:linear-gradient(90deg,transparent,#000_20px,#000_calc(100%-22px),transparent)]"
    : fade.right
      ? "[mask-image:linear-gradient(90deg,#000_calc(100%-22px),transparent)]"
      : fade.left
        ? "[mask-image:linear-gradient(90deg,transparent,#000_20px,#000)]"
        : "";
  return (
    <div ref={box} onScroll={sync} title={title} aria-live={live} className={`overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${mask} ${className}`}>
      <span ref={inner} className="inline-block">{children}</span>
    </div>
  );
}

function PlayerBar() {
  const tr = useT();
  const { room, here, time: roomTime, duration: roomDuration } = useJamRoom();
  const localTrack = useStore(s => s.held ?? s.queue[s.index]);
  const track = room ? jamCurrent(room) : localTrack;
  const localError = useStore(s => s.error);
  const error = !room || here === true ? localError : undefined;
  const lang = useLang();
  const [show, panel] = usePanel();
  const open = useStore((s) => !!s.sheet); // over the lyrics: the same bar, white in a faint glass box (in Nonchalant, bare on the room in its dark colours)
  const away = useStore((s) => s.sheet === "playing"); // Now Playing has its own controls, so the bar steps aside
  const ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: the sketch's bar (index.css .ns-bar)
  const station = usePlaying(); // on a station: "Nonstop · <its name>" after the artist, opening it
  const stationName = station ? stationDisplayName(station.name, lang) : undefined;

  // Stays above the lyrics sheet, so it keeps working while the sheet is up. Mini Player and Full Screen
  // (the artwork opens it too) wait for a wide window, so the default one isn't squeezed; narrower still, it
  // tightens up and lets go of the volume slider (mute and ⌘↑/↓ stay).
  return (
    <div data-player data-unreleased={track?.vault && track.vault.mode !== "test" || undefined} data-liquid="2" inert={away} className={`@container relative isolate z-40 shrink-0 overflow-hidden ${ns ? "rounded-(--frame) max-md:rounded-none max-md:border-t max-md:border-ink/[0.08]" : `${open ? "" : "max-md:border-t max-md:border-ink/[0.08]"}`} transition-[opacity,color] duration-300 ${ns ? "ns-bar" : ""} ${away ? "opacity-0" : ""} ${open ? (ns ? "[color-scheme:dark]" : "text-white [--color-accent:white] [--color-ink:white] [--color-muted:rgb(255_255_255/0.72)] [--color-paper:black]") : ""}`}>
      {/* Borderless open bar in Classic: stays completely transparent over both the app canvas and the lyrics sheet (only controls turn white). */}
      <div className={`absolute inset-0 -z-20 ${ns ? "rounded-(--frame) max-md:rounded-none" : ""} transition-[background-color,box-shadow] duration-300 ease-out ${open ? (ns ? "bg-white/10 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)]" : "bg-transparent") : ns ? "bg-(--chrome)" : "bg-transparent max-md:bg-(--chrome)"}`} />
      {/* Subtle artwork tint on the bar (faded upward so it has no hard top edge), hidden over lyrics. */}
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-accent/18 via-accent/6 to-transparent transition-opacity duration-500" style={{ opacity: track && !open ? 1 : 0, WebkitMaskImage: !ns ? "linear-gradient(to top, rgb(0 0 0 / 0.85) 25%, transparent)" : undefined, maskImage: !ns ? "linear-gradient(to top, rgb(0 0 0 / 0.85) 25%, transparent)" : undefined }} />
      {/* And fills it as the song plays: the artwork's colour follows the song, under a lighter trail running ahead at twice the speed. */}
      {!away && track && <BarFill open={open} ns={ns} room={room} roomTime={roomTime} roomDuration={roomDuration} />}
      {/* Both sides are symmetric so Play stays centred: the seek bar stays within 18–38rem and the sides take the rest, letting the title, artists and + reach all the way to the start time and fade smoothly past that, like Spotify's. */}
      <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 @[48rem]:grid-cols-[minmax(max(14rem,31%),1fr)_minmax(min(18rem,32%),min(38rem,35%))_minmax(max(14rem,31%),1fr)] @[48rem]:gap-3 @[70rem]:gap-4 ${ns ? "px-2.5 py-2 max-md:py-1.5 @[48rem]:py-2.5 @[48rem]:pr-3 @[48rem]:pl-2.5 @[70rem]:pr-4" : "px-4 py-3 max-md:px-2.5 max-md:py-1.5 @[48rem]:px-4 @[48rem]:py-3 @[70rem]:px-5"}`}>
        <div onContextMenu={(e) => !room && track && (e.preventDefault(), trackMenu(track))} className="flex min-w-0 items-center gap-3">
          <button data-bar-cover onClick={() => toggleSheet("playing")} aria-label={tr("app.nowPlaying")} className={`press size-12 max-md:size-11 shrink-0 overflow-hidden rounded-lg ${track ? "bg-ink/[0.06] shadow-md shadow-black/15" : "ring-1 ring-ink/15 ring-inset"}`}>
            {track && <img src={art(track.thumb, 120)} alt="" className="size-full object-cover" />}
          </button>
          <div className="min-w-0 flex-1">
            {/* The heart follows the title and artists, centred on them, and stops at the side's end once they fade out; the lyrics run underneath. */}
            <div className="flex min-w-0 items-center gap-2">
              <div onClick={() => matchMedia("(max-width: 767px)").matches && toggleSheet("playing")} className="min-w-0 max-md:flex-1 max-md:cursor-pointer">
                <FadeLine resetKey={track?.id} title={track?.title} className="leading-tight font-semibold [&_button]:max-w-none [&_button]:overflow-visible [&_button]:text-clip">{track ? <SongName t={track} /> : tr("mini.nothingPlaying")}</FadeLine>
                <FadeLine resetKey={track?.id} aria-live="polite" title={track?.artists.map((a) => a.name).join(", ")} className="text-sm text-muted max-md:text-xs">{!track ? tr("app.pickSomethingToPlay") : <>{error && <span title={error} className="font-semibold text-tomato-ink">{tr("app.unavailable")} · </span>}{track.explicit && <Explicit />}<Artists list={track.artists} />{track.vault && track.vault.mode !== "test" && <button className="vs-credit" onClick={e=>{ e.stopPropagation(); enterVault(track.vault!.artist); }}> · Unreleased</button>}{!room && NONSTOP && station && <> · <button onClick={() => openView({ name: "station", id: station.id })} className="text-(--ns-a,var(--color-accent)) hover:underline">{tr("app.nonstop")} · {stationName}</button></>}</>}</FadeLine>
              </div>
              {track && <span className="shrink-0"><LikeButton track={track} /></span>}
            </div>
            {track && !error && !open && <div className="contain-inline-size max-md:hidden"><Peek track={track} /></div>}
          </div>
        </div>
        <Transport show={show} room={room} roomTime={roomTime} hidden={away} />
        <div className="hidden min-w-0 @[48rem]:block">
          <Tools show={show} />
        </div>
      </div>
      {panel}
    </div>
  );
}

// Now Playing's own controls, once the bar steps aside: the seek line on top, the buttons spread under it, and the rest under those.
export function SheetControls() {
  const [show, panel] = usePanel();
  const { room, time } = useJamRoom();
  return (
    <div className="flex flex-col gap-3">
      <Transport show={show} big room={room} roomTime={time} />
      <Tools show={show} sheet />
      {panel}
    </div>
  );
}

function TransportSeek({ show, big, room, roomTime = 0, speed }: { show: Show; big?: boolean; room?: JamState; roomTime?: number; speed: number }) {
  const tr = useT();
  const local = useAudio();
  const localId = useStore((s) => (s.held ?? s.queue[s.index])?.id);
  const trackId = room ? jamCurrent(room)?.id : localId;
  const [scrub, setScrub] = useState<number>();
  useEffect(() => setScrub(undefined), [trackId, !!room]);
  const time = room ? roomTime : local.time, duration = room ? room.duration : local.duration;
  const shown = scrub ?? time;
  return (
    <div className={`w-full items-center gap-3 font-medium text-muted tabular-nums ${big ? "flex text-xs" : "hidden @[48rem]:flex text-[11px]"}`}>
      <span className="w-9 text-right">{fmt(shown)}</span>
      <Wave time={shown} duration={duration} room={room} scrub={scrub} onScrub={setScrub} />
      <span className="w-9">{fmt(duration)}</span>
      {speed !== 1 && <button onClick={show("speed")} aria-label={tr("app.playbackSpeed")} title={tr("app.playbackSpeed")} className="press -ml-1 rounded-full bg-ink/[0.07] px-1.5 py-px font-semibold text-ink hover:bg-ink/[0.12]">{speed}×</button>}
    </div>
  );
}

// The play buttons and the seek line: the bar's middle, and bigger on Now Playing, where the seek line goes on top.
function Transport({ show, big, room, roomTime = 0, hidden = false }: { show: Show; big?: boolean; room?: JamState; roomTime?: number; hidden?: boolean }) {
  const tr = useT(), lang = useLang();
  const here = useJam((s) => (s.role === "guest" ? s.here : undefined));
  const localTrack = useStore((s) => s.held ?? s.queue[s.index]);
  const track = room ? jamCurrent(room) : localTrack;
  const localLoading = useStore((s) => s.loading);
  const localPaused = usePaused();
  const paused = room ? !room.playing : localPaused, loading = (!room || here === true) && localLoading;
  const shuffle = useStore((s) => s.shuffle);
  const repeat = useStore((s) => s.repeat), station = usePlaying();
  const localSpeed = useSettings((s) => s.speed);
  const speed = room ? (room.speed ?? 1) : localSpeed;
  const skip = `press grid disabled:opacity-35 place-items-center rounded-full ${big ? "size-12" : "size-10"}`;
  return (
    <div className={`flex items-center ${big ? "flex-col-reverse gap-3" : "flex-col gap-0.5"}`}>
      <div className={`flex items-center ${big ? "w-full justify-between" : "gap-1 @[48rem]:gap-2"}`}>
        <button onClick={toggleShuffle} disabled={!!room} aria-label={shuffle === "smart" ? tr("common.smartShuffle") : tr("common.shuffle")} aria-pressed={!!shuffle} title={shuffle === "smart" ? tr("app.smartShuffleTitle") : shuffle ? tr("app.shuffleAgainTitle") : tr("common.shuffle")} className={`${mode(!!shuffle)} ${big ? "" : "hidden @[48rem]:grid"} disabled:opacity-35`}>
          <Shuffle size={big ? 19 : 17} />
          {shuffle === "smart" && <Sparkle size={9} className="absolute top-0.5 right-0.5 fill-current" />}
        </button>
        <button data-prev onClick={room ? () => jamSkip("prev") : prev} aria-label={tr("common.previous")} disabled={!track} className={`${skip} ${big ? "" : "hidden @[48rem]:grid"}`}><SkipBack size={big ? 26 : 20} className="fill-current" /></button>
        <button data-play onClick={room ? jamToggle : toggle} aria-label={paused ? tr("common.play") : tr("common.pause")} aria-busy={loading} disabled={!track} className={`${skip} ${big ? "!size-16" : ""} bg-accent text-paper`}>
          {loading ? <Dots /> : paused ? <Play size={big ? 26 : 18} className="ml-0.5 fill-current" /> : <Pause size={big ? 26 : 18} className="fill-current" />}
        </button>
        <button onClick={room ? () => jamSkip("next") : next} aria-label={tr("common.next")} disabled={!track} className={skip}><SkipForward size={big ? 26 : 20} className="fill-current" /></button>
        {station ? ( // a station never ends, so Repeat is its ∞: it opens the station
          <button onClick={() => openView({ name: "station", id: station.id })} aria-label={tr("app.nonstopStation", { name: stationDisplayName(station.name, lang) })} title={`${tr("app.nonstop")} · ${stationDisplayName(station.name, lang)}`} className={`${mode(true)} ${big ? "" : "hidden @[48rem]:grid"}`}><InfinityIcon size={big ? 21 : 19} /></button>
        ) : (
          <button onClick={cycleRepeat} disabled={!!room} aria-label={repeat === "one" ? tr("common.repeatOne") : repeat === "all" ? tr("common.repeatAll") : tr("common.repeat")} aria-pressed={repeat !== "off"} title={repeat === "one" ? tr("common.repeatOne") : repeat === "all" ? tr("common.repeatAll") : tr("common.repeat")} className={`${mode(repeat !== "off")} ${big ? "" : "hidden @[48rem]:grid"} disabled:opacity-35`}>
          {repeat === "one" ? <Repeat1 size={big ? 19 : 17} /> : <Repeat size={big ? 19 : 17} />}
        </button>
        )}
      </div>
      {!hidden && <TransportSeek show={show} big={big} room={room} roomTime={roomTime} speed={speed} />}
    </div>
  );
}

// Sound, Speed, Sleep, the lyrics and queue, and volume. On Now Playing, the lyrics and queue buttons open them beside the song instead.
function Tools({ show, sheet }: { show: Show; sheet?: boolean }) {
  const tr = useT();
  const volume = useVolume(), muted = useMuted();
  const sleep = useStore((s) => s.sleep), speed = useSettings((s) => s.speed), eqOn = useSettings((s) => s.eqOn);
  const lyrics = useStore((s) => s.sheet === "lyrics");
  const open = useStore((s) => !!s.sheet);
  const panel = useSettings((s) => (s.queue ? (s.panel ?? "queue") : undefined)), listed = panel === "queue" || panel === "recent"; // what the panel beside the page shows
  const side = useSettings((s) => s.nowSide ?? "none");
  const roomy = sheet ? icon : icon.replace("grid", "hidden @[86rem]:grid"); // only when the bar has room
  const sleepLabel = sleep === "track" ? tr("app.sleepEndOfTrack") : sleep ? tr("app.sleepMinLeft", { n: Math.ceil((sleep - Date.now()) / 60_000) }) : tr("bar.sleepTimer");
  const on = [eqOn && tr("app.equalizer"), speed !== 1 && `${speed}×`, sleep && sleepLabel].filter((x): x is string => !!x), jamming = useJam((s) => !!s.code);
  return (
    <div className={`flex items-center gap-1.5 ${sheet ? "" : "justify-end"}`}>
      {sheet || open ? <>
      <button onClick={show("output")} aria-label={tr("app.panelOutput")} title={tr("app.panelOutput")} className={icon}>
        <AudioLines size={17} />
      </button>
      <button data-eq-btn onClick={show("sound")} aria-label={tr("app.equalizer")} aria-pressed={eqOn} title={tr("app.equalizer")} className={mode(eqOn)}>
        <SlidersVertical size={17} />
      </button>
      <button onClick={show("speed")} aria-label={tr("app.panelSpeed")} aria-pressed={speed !== 1} title={tr("app.panelSpeed")} className={mode(speed !== 1)}>
        <Gauge size={17} />
      </button>
      <button onClick={show("sleep")} aria-label={sleepLabel} aria-pressed={!!sleep} title={sleepLabel} className={mode(!!sleep)}>
        <Moon size={17} />
      </button>
      </> : (
        // One Sound button opens the Sound panel beside the page (Equalizer, Speed, Sleep, Jam); lit while open, dotted while any effect is active.
        <button onClick={() => useSettings.setState({ queue: panel !== "sound", panel: "sound", friends: false })} aria-label={tr("app.panelSound")} aria-pressed={panel === "sound"} title={[tr("app.panelSound"), ...on].join(" · ")} className={`relative ${mode(panel === "sound")}`}>
          <SlidersVertical size={17} />
          {panel !== "sound" && on.length > 0 && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" />}
        </button>
      )}
      {sheet ? (
        <>
          <button onClick={() => setSide(side === "lyrics" ? "none" : "lyrics")} aria-label={tr("app.lyrics")} aria-pressed={side === "lyrics"} title={tr("app.lyrics")} className={mode(side === "lyrics")}>
            <MicVocal size={17} />
          </button>
          <button onClick={() => setSide(side === "queue" ? "none" : "queue")} aria-label={tr("common.upNext")} aria-pressed={side === "queue"} title={tr("common.upNext")} className={mode(side === "queue")}>
            <ListMusic size={18} />
          </button>
          <JamPill />
          <span className="flex-1" />
        </>
      ) : (
        (!open || lyrics) && (
          <>
            {(jamming || open) && <JamPill />}{/* idle, Jam lives in the Sound panel */}
            {!open && <>
            <button onClick={() => toggleSheet("lyrics")} aria-label={tr("app.lyrics")} aria-pressed={lyrics} title={tr("app.lyrics")} className={mode(lyrics)}>
              <MicVocal size={17} />
            </button>
            <button onClick={() => useSettings.setState({ queue: panel !== "now", panel: "now", friends: false })} aria-label={tr("app.nowPlayingView")} aria-pressed={panel === "now"} title={tr("app.nowPlayingView")} className={mode(panel === "now")}>
              <SquarePlay size={17} />
            </button>
            <button onClick={() => useSettings.setState((s) => (listed ? { queue: false } : { queue: true, panel: s.panel === "recent" ? "recent" : undefined, friends: false }))} aria-label={tr("app.queue")} aria-pressed={listed} title={tr("app.queue")} className={mode(listed)}>
              <ListMusic size={18} />
            </button>
            </>}
          </>
        )
      )}
      <button onClick={() => setMuted(!muted)} aria-label={muted ? tr("common.unmute") : tr("common.mute")} className={icon}>
        {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <input data-volume type="range" aria-label={tr("common.volume")} min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(e) => setVolume(+e.target.value)} style={fill(muted ? 0 : volume, 1)} className={`w-20 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent ${sheet ? "" : "hidden @[70rem]:block"}`} />
      <button onClick={toggleMini} aria-label={tr("common.miniPlayer")} title={tr("common.miniPlayer")} className={roomy}>
        <PictureInPicture2 size={17} />
      </button>
      {!open && <button onClick={() => toggleSheet("playing")} aria-label={tr("app.fullScreen")} title={tr("app.fullScreen")} className={roomy}>
        <Maximize2 size={17} />
      </button>}
    </div>
  );
}

// The seek line is the song's waveform: 72 bars of how loud it is from where its sound starts to where it stops
// (yt.ts hear, which every song goes through). Flat until it's been heard, then the bars rise. A see-through
// slider on top does the seeking, dragging and arrow keys.
// The last songs' wave shapes, so one waiting to play (after a relaunch) shows its wave before it's heard again.
function Wave({ time, duration, room, scrub, onScrub }: { time: number; duration: number; room?: JamState; scrub?: number; onScrub: (t?: number) => void }) {
  const tr = useT();
  const localId = useStore((s) => s.queue[s.index]?.id);
  const id = room ? jamCurrent(room)?.id : localId;
  const b = beats.get(audio), heard = (!room || id === localId) && b?.src === audio.src ? b : undefined; // a guest playing along hears it here too
  const sent = room?.wave; // the host's, on the host's device
  const [bars, computed] = useMemo(() => {
    const fallback = (id && shapes[id]) || (Array.isArray(sent) && sent.length === 72 ? sent.map((p) => Math.min(1, Math.max(0, +p || 0))) : Array<number>(72).fill(0));
    if (!heard) return [fallback, false] as const;
    const [w, x, y, z] = heard.bands, from = Math.max(0, Math.floor(heard.from * 30)), to = Math.min(w.length, Math.ceil(heard.to * 30)), step = (to - from) / 72;
    if (!(step > 0) || !w.length) return [fallback, false] as const;
    const v = Array.from({ length: 72 }, (_, i) => {
      let s = 0, n = 0;
      const start = Math.max(0, Math.floor(from + i * step)), end = Math.min(w.length, from + (i + 1) * step);
      for (let f = start; f < end; f++, n++) s += (w[f] ?? 0) + (x[f] ?? 0) + (y[f] ?? 0) + (z[f] ?? 0);
      return n ? s / n : 0;
    });
    const top = Math.max(...v) || 1;
    return [v.map((p) => Math.round((p / top) * 100) / 100), true] as const;
  }, [heard, id, sent]);
  useEffect(() => {
    if (!computed || !id) return;
    delete shapes[id], (shapes[id] = bars);
    try { localStorage.waves = JSON.stringify(Object.fromEntries(Object.entries(shapes).slice(-200))); } catch {} // ponytail: newest 200 songs, ~80 KB
  }, [computed, id, bars]);
  const dragging = useRef(false);
  const pending = useRef<number | undefined>(undefined);
  const cleanupRef = useRef<(() => void) | null>(null);
  const onScrubRef = useRef(onScrub);
  onScrubRef.current = onScrub;
  const finish = (commit: boolean) => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    if (!dragging.current) return;
    dragging.current = false;
    const target = pending.current;
    pending.current = undefined;
    onScrubRef.current(undefined);
    if (commit && target !== undefined && !room) seekTo(target);
  };
  useEffect(() => () => finish(false), [id, !!room]);
  const startDrag = () => {
    if (room || !(duration > 0)) return;
    finish(false);
    dragging.current = true;
    pending.current = undefined;
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onCancel);
    cleanupRef.current = () => {
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onCancel);
    };
  };
  const at = duration ? (time / duration) * 72 : 0;
  // Hovering shades the bars between the playhead and the pointer: darker grey ahead, faded colour behind.
  const [hover, setHover] = useState<number>();
  const shade = (i: number) => (hover === undefined || scrub !== undefined ? "" : i < at ? (i >= hover ? "opacity-60" : "") : i < hover ? "!bg-ink/[0.4]" : "");
  return (
    <span onPointerMove={(e) => !room && ((r) => setHover(((e.clientX - r.left) / r.width) * 72))(e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setHover(undefined)} className="group relative flex h-5 min-w-0 flex-1 items-center gap-[min(2px,0.6%)] rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
      {bars.map((p, i) => <i key={i} style={{ height: 3 + p * 15, transition: "height .3s ease-out, scale .12s ease-out", "--i": i } as CSSProperties} className={`min-w-px flex-1 rounded-[2px] group-hover:scale-y-112 ${i < at ? "bg-accent" : "bg-ink/[0.22]"} ${shade(i)}`} />)}
      <input
        data-seek
        type="range"
        aria-label={room ? tr("app.jamProgress") : tr("common.seek")}
        disabled={!!room}
        min={0}
        max={duration || 0}
        step={0.1}
        value={time}
        onPointerDown={startDrag}
        onChange={(e) => {
          const v = +e.target.value;
          if (dragging.current) {
            pending.current = v;
            onScrub(v);
          } else {
            seekTo(v);
          }
        }}
        style={{ height: "100%" }}
        className="absolute inset-0 w-full opacity-0"
      />
    </span>
  );
}

// The line being sung, under the artist, for songs with synced lyrics; it opens the lyrics. Its height
// is the artwork's and the controls', so it never makes the bar taller. It runs on under the heart, and a
// line longer than that shows a piece at a time, each when it's sung.
let peekCtx: CanvasRenderingContext2D | null | undefined;
function Peek({ track }: { track: Track }) {
  const tr = useT();
  const on = useSettings((s) => s.lyricsPeek);
  const { value } = useLyrics(track);
  const lyrics = on && value?.synced ? value : undefined;
  const { romanised } = useExtras(track, lyrics);
  const at = useLine(lyrics);
  const line = lyrics?.lines[at], words = romanised?.[at] ?? line?.text ?? "♪";
  const box = useRef<HTMLButtonElement>(null);
  const [part, setPart] = useState<{ at: number; list: string[]; i: number }>();
  useLayoutEffect(() => {
    const el = box.current, shown = el?.firstElementChild;
    if (!el || !shown || !line) return setPart(undefined);
    const room = shown.getBoundingClientRect().width - 3;
    if (peekCtx === undefined) peekCtx = document.createElement("canvas").getContext("2d");
    let pen: HTMLElement | undefined;
    const fits = peekCtx
      ? (() => {
          const cs = getComputedStyle(shown);
          peekCtx!.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          return (t: string) => peekCtx!.measureText(t).width <= room;
        })()
      : (() => {
          pen = el.appendChild(shown.cloneNode() as HTMLElement);
          pen.style.cssText = "position:absolute;visibility:hidden;width:max-content";
          return (t: string) => ((pen!.textContent = t), pen!.getBoundingClientRect().width <= room);
        })();
    const list = words.split(" ").reduce<string[]>((out, w) => (out.length && fits(`${out.at(-1)} ${w}`) ? (out[out.length - 1] += ` ${w}`) : out.push(w), out), []);
    pen?.remove();
    if (list.length < 2) return setPart(undefined);
    // ponytail: takes the singing as even through the line; its word timings would place each switch exactly.
    const end = line.end ?? lyrics!.lines[at + 1]?.time ?? line.time + 5;
    const sync = () => {
      const sung = ((playhead() - line.time) / Math.max(1, end - line.time)) * words.length;
      let i = 0;
      for (let n = list[0].length + 1; i < list.length - 1 && n <= sung; n += list[++i].length + 1);
      setPart((p) => (p?.list === list && p.i === i ? p : { at, list, i }));
    };
    sync();
    return subscribeAudio(sync);
  }, [lyrics, at, words]);
  if (!lyrics) return null;
  const i = part?.at === at ? part.i : 0;
  return (
    <button ref={box} onClick={() => toggleSheet("lyrics")} title={tr("app.lyrics")} className="block w-full text-left text-[13px] leading-[15px] font-semibold text-accent">
      <span key={`${at}:${i}`} className="block animate-enter truncate">{part?.at === at ? part.list[i] : words}</span>
    </button>
  );
}

const PANEL_KEYS = { output: "app.panelOutput", sound: "app.panelSound", speed: "app.panelSpeed", sleep: "bar.sleepTimer" } as const;
type Kind = keyof typeof PANEL_KEYS;

// Asked once on the web, as the toast's raised card above the player: the logo, one plain sentence, and Allow as the only filled button.
function ConsentBar() {
  const tr = useT();
  const [show, setShow] = useState(consentPending);
  if (!show) return null;
  const pick = (allow: boolean) => {
    try { localStorage.consentAsked = "1"; } catch {}
    setAnalyticsConsent(allow);
    useSettings.setState({ usageStats: allow });
    setUsageEnabled(allow);
    if (allow) track("app_open");
    setShow(false);
  };
  return (
    <div role="region" aria-label={tr("app.consentAria")} data-silver className="fixed bottom-[110px] left-1/2 z-[60] flex w-[min(520px,calc(100vw-24px))] -translate-x-1/2 animate-enter items-center gap-3.5 rounded-xl bg-raised py-3 pr-2.5 pl-4 text-ink shadow-[0_16px_36px_-14px_rgb(0_0_0/0.4)] ring-1 ring-ink/[0.08] max-md:bottom-[calc(122px+var(--sab))] max-sm:flex-wrap">
      <Logo className="size-7 shrink-0" />
      <div className="grid min-w-0 flex-1 gap-0.5 max-sm:basis-[calc(100%-2.625rem)]">
        <b className="text-[14px] leading-tight font-semibold">{tr("app.consentTitle")}</b>
        <p className="text-[13px] leading-snug text-pretty text-muted">{tr("app.consentBody")} <a href={legal("privacy")} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink/75 hover:text-ink hover:underline">{tr("app.privacy")}</a></p>
      </div>
      <div className="flex shrink-0 items-center gap-1 max-sm:ml-auto">
        <button onClick={() => pick(false)} className="press h-8 px-2.5 text-[14px] font-semibold text-muted transition-colors hover:text-ink">{tr("app.notNow")}</button>
        <button onClick={() => pick(true)} className="press h-8 rounded-full bg-accent px-4 text-[14px] font-semibold text-white">{tr("app.allow")}</button>
      </div>
    </div>
  );
}

// News that stays (offline, a new version) waits at the top, over the drag strip, where it covers no page or player.
// On a phone the top is the page's title, so it sits over the player instead, as Spotify's offline bar.
function Notices() {
  return (
    <div className="fixed top-3 left-1/2 z-[120] flex -translate-x-1/2 flex-col items-center gap-2 max-md:top-auto max-md:bottom-[calc(122px+var(--sab))] max-md:whitespace-nowrap">
      <Offline />
      <UpdateNotice />
    </div>
  );
}

function Offline() {
  const tr = useT();
  if (useOnline()) return null;
  return (
    <div role="status" className="glass flex animate-enter items-center gap-2.5 rounded-full py-2 pr-5 pl-4 text-sm font-semibold">
      <WifiOff size={16} /> {tr("app.offlineBanner")}
    </div>
  );
}

// The news on top and what to do about it underneath, so they don't read as three equal words in a row.
// Closing it hides it till the next launch, or Settings → About.
function UpdateNotice() {
  const tr = useT();
  const update = useStore((s) => s.update), ns = useSettings((s) => s.look) === "nonchalant";
  if (!update || update.done) return null;
  // Nonchalant: the toast's raised card, the accent pill for Update and plain words for See Changes.
  return (
    <div role="status" data-silver className={`relative flex w-max max-w-[min(460px,calc(100vw-32px))] animate-enter flex-col items-center gap-2.5 px-10 py-3 ${ns ? "rounded-xl bg-raised text-ink shadow-[0_16px_36px_-14px_rgb(0_0_0/0.4)] ring-1 ring-ink/[0.08]" : "rounded-[10px] bg-white scheme-light text-black shadow-xl shadow-black/25"}`}>
      <div className="max-w-full truncate text-[15px] font-semibold">{update.run ? tr("app.updateOut", { version: update.version }) : update.step === "restart" ? tr("app.updateRestarting") : update.step === "install" ? tr("app.updateInstalling", { version: update.version }) : tr("app.updateDownloading", { version: update.version })}</div>
      {/* While it goes in: a bar that fills with the download, then runs full while it installs and restarts. */}
      {!update.run && <div className="flex w-56 items-center gap-2.5">
        <div className={`h-1 flex-1 overflow-hidden rounded-full ${ns ? "bg-ink/[0.1]" : "bg-black/[0.08]"}`}><div className={`h-full rounded-full bg-accent transition-[width] duration-300 ${update.part === undefined && update.step === "download" ? "w-1/3 animate-pulse" : ""}`} style={update.part !== undefined || update.step !== "download" ? { width: `${update.step === "download" ? Math.round((update.part ?? 0) * 100) : 100}%` } : undefined} /></div>
        {update.step === "download" && update.part !== undefined && <span className={`w-9 text-right text-[12px] font-semibold tabular-nums ${ns ? "text-muted" : "text-black/50"}`}>{Math.round(update.part * 100)}%</span>}
      </div>}
      {update.run && <>
        <div className="flex items-center gap-2 text-[14px] font-semibold">
          {update.notes && <button onClick={() => useStore.setState({ dialog: { kind: "update" } })} className={ns ? "ns-ghost h-8 px-2 text-[14px]!" : "press h-8 rounded-lg bg-black/[0.07] px-3.5 hover:bg-black/[0.12]"}>{tr("app.seeChanges")}</button>}
          <button onClick={update.run} className={ns ? "ns-go h-8! px-4! text-[14px]!" : "press h-8 rounded-lg bg-accent px-3.5 text-white"}>{tr("app.update")}</button>
        </div>
        <button onClick={() => useStore.setState({ update: undefined })} aria-label={tr("common.close")} className={`press absolute top-2 right-2 grid size-6 place-items-center rounded-full ${ns ? "text-muted hover:bg-ink/[0.06] hover:text-ink" : "text-black/40 hover:bg-black/[0.06] hover:text-black"}`}><X size={15} /></button>
      </>}
    </div>
  );
}

// Every library change answers here: one line on a raised card, bottom centre of the page card, 14px above
// the player bar. Stays mounted so it can fade out and so screen readers hear each one; holds still while the
// pointer or focus is on it. No close button: it goes by itself.
// Tooltips: every title= shows as our own label instead of the browser's. It waits 500ms, then comes straight away while moving between controls.
// Like a browser, and old Mixtape: changing the size shows the new percent just under the top bar for a moment.
// Solid, not frosted: in the see-through Liquid Glass window a blur samples the app behind and flickers (index.css).
function ZoomLevel() {
  const tr = useT();
  const [zoom, setZoom] = useState<number>(), [on, setOn] = useState(false);
  useEffect(() => {
    let timer = 0;
    const off = useSettings.subscribe((s, was) => s.zoom !== was.zoom && (setZoom(s.zoom), setOn(true), clearTimeout(timer), (timer = window.setTimeout(() => setOn(false), 1500))));
    return () => (off(), clearTimeout(timer));
  }, []);
  const Icon = !zoom || zoom === 1 ? Undo2 : zoom > 1 ? ZoomIn : ZoomOut;
  return <div role="status" data-silver className={`pointer-events-none fixed top-[68px] left-1/2 z-[200] flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-raised px-3.5 py-1.5 text-[12px] font-semibold text-ink tabular-nums shadow-[0_8px_24px_-8px_rgb(0_0_0/0.45),inset_0_0_0_1px_rgb(255_255_255/0.12)] transition-[opacity,scale] duration-200 ease-out ${on ? "scale-100 opacity-100" : "scale-[0.92] opacity-0"}`}>{zoom && <><Icon size={13} strokeWidth={2.25} aria-hidden />{zoom === 1 ? tr("app.zoomReset") : `${Math.round(zoom * 100)}%`}</>}</div>;
}

function Tip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; at: string }>();
  useEffect(() => {
    let el: HTMLElement | null = null, timer = 0, warm = 0, shown = false;
    const show = () => {
      if (!el?.isConnected) return;
      const r = el.getBoundingClientRect(), text = el.dataset.tip!;
      shown = true;
      // Beside the icon rail, below anything at the very top, above everything else.
      if (r.right < 100) setTip({ text, x: r.right + 8, y: r.top + r.height / 2, at: "-translate-y-1/2" });
      else setTip({ text, x: Math.min(Math.max(r.left + r.width / 2, 170), innerWidth - 170), y: r.top < 44 ? r.bottom + 6 : r.top - 6, at: `-translate-x-1/2 ${r.top < 44 ? "" : "-translate-y-full"}` });
    };
    // The title comes back off hover, so it still names the control for anything else that reads it.
    const drop = () => {
      clearTimeout(timer);
      if (el) el.title = "cut" in el.dataset ? "" : el.dataset.tip!, delete el.dataset.tip, delete el.dataset.cut, el = null;
      if (shown) warm = Date.now() + 400, shown = false;
      setTip(undefined);
    };
    const over = (e: PointerEvent) => {
      // Any name cut short with … reads in full on hover, without each row having to ask for it.
      const c = (e.target as Element).closest?.<HTMLElement>(".truncate, .clip, [class*=line-clamp]");
      if (c && !c.title && !c.dataset.tip && (c.scrollWidth > c.clientWidth || c.scrollHeight > c.clientHeight + 1)) c.title = c.textContent!, c.dataset.cut = "";
      const t = (e.target as Element).closest?.<HTMLElement>("[title], [data-tip]");
      if (t === el) return;
      drop();
      if (!t?.title) return;
      el = t, t.dataset.tip = t.title, t.removeAttribute("title");
      if (Date.now() < warm) show(); else timer = window.setTimeout(show, 500);
    };
    const out = (e: PointerEvent) => !e.relatedTarget && drop();
    // Tabbing to a control shows its tip straight away, so keyboard users get it too.
    const focus = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      drop();
      if (t.title && t.matches(":focus-visible")) el = t, t.dataset.tip = t.title, t.removeAttribute("title"), show();
    };
    // Only a scroll that moves the control: the lyrics scroll on their own all the time.
    const scroll = (e: Event) => el && (e.target as Node).contains?.(el) && drop();
    addEventListener("pointerover", over), addEventListener("pointerout", out), addEventListener("pointerdown", drop, true), addEventListener("keydown", drop, true), addEventListener("scroll", scroll, true), addEventListener("blur", drop), addEventListener("focusin", focus), addEventListener("focusout", drop);
    return () => { drop(); removeEventListener("pointerover", over), removeEventListener("pointerout", out), removeEventListener("pointerdown", drop, true), removeEventListener("keydown", drop, true), removeEventListener("scroll", scroll, true), removeEventListener("blur", drop), removeEventListener("focusin", focus), removeEventListener("focusout", drop); };
  }, []);
  if (!tip) return null;
  return <div role="tooltip" data-silver style={{ left: tip.x, top: tip.y }} className={`pointer-events-none fixed z-[200] max-w-80 rounded-md text-balance bg-ink px-2 py-1 text-[12px] font-semibold text-paper shadow-[0_6px_16px_-6px_rgb(0_0_0/0.35)] ${tip.at}`}>{tip.text}</div>;
}

function Toast() {
  const tr = useT();
  const toast = useStore((s) => s.toast);
  const [last, setLast] = useState(toast);
  const [hold, setHold] = useState(false);
  const [at, setAt] = useState<CSSProperties>({ left: "50%", bottom: 110 });
  const playing = useStore((s) => s.queue[s.index]?.id);
  // A new toast starts unheld: the button that was pressed for it is gone without a blur.
  if (toast && toast !== last) setLast(toast), setHold(false);
  useEffect(() => void (toast?.for && playing !== toast.for && useStore.setState({ toast: undefined })), [toast, playing]);
  useEffect(() => {
    if (!toast || hold || toast.sticky) return;
    const t = setTimeout(() => useStore.setState({ toast: undefined }), toast.ms ?? (toast.action || toast.undo || toast.actions ? 3500 : 2500)); // shorter when there's nothing to press
    return () => clearTimeout(t);
  }, [toast, hold]);
  // Centred on the window, just above the bottom of the page card, as the sidebar, queue and window change size.
  useLayoutEffect(() => {
    const card = document.querySelector("main");
    if (!card) return;
    const place = () => { const r = card.getBoundingClientRect(); setAt({ left: innerWidth / 2, bottom: innerHeight - r.bottom + 14 }); };
    const ro = new ResizeObserver(place);
    ro.observe(card), addEventListener("resize", place);
    return () => (ro.disconnect(), removeEventListener("resize", place));
  }, []);
  const t = toast ?? last;
  const text = "press h-8 shrink-0 px-2.5 text-[14px] font-semibold transition-colors duration-160";

  return (
    <div role="status" style={at} className="pointer-events-none fixed z-[150] w-max max-w-[min(480px,calc(100vw-32px))] -translate-x-1/2">
      {t && (
        <div
          inert={!toast}
          onPointerEnter={() => setHold(true)}
          onPointerLeave={() => setHold(false)}
          onFocus={() => setHold(true)}
          onBlur={() => setHold(false)}
          data-silver
          className={`group relative flex min-h-[52px] items-center gap-3 rounded-xl py-2.5 bg-raised pr-1.5 pl-2.5 text-[14px] text-ink shadow-[0_16px_36px_-14px_rgb(0_0_0/0.4)] ring-1 ring-ink/[0.08] ${
            toast ? "pointer-events-auto translate-y-0 opacity-100 transition-[opacity,translate] duration-200 ease-(--ease-out)" : "translate-y-2 opacity-0 transition-[opacity,translate] duration-150 ease-(--ease-out)"
          }`}
        >
          {/* Close, on hover, at the corner like a macOS notification. */}
          <button onClick={() => useStore.setState({ toast: undefined })} aria-label={tr("common.close")} className="press absolute -top-2 -right-2 z-10 grid size-5 place-items-center rounded-full bg-raised text-muted opacity-0 shadow-sm ring-1 ring-ink/10 transition-opacity duration-150 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"><X size={11} strokeWidth={2.6} /></button>
          {/* A new toast over a showing one swaps its contents in place. The thing it's about goes first. */}
          <div key={t.id} className="flex min-w-0 flex-1 animate-[fade_0.2s] items-center gap-3">
            {t.warn ? <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tomato text-on-colour"><X size={16} strokeWidth={2.5} /></span>
              : t.thumb ? <img src={art(t.thumb, 120)} alt="" className="size-8 shrink-0 rounded-[4px] object-cover" />
              : t.sticky ? <span className="grid size-8 shrink-0 place-items-center"><Loader /></span>
              : null}
            {/* Beside a cover, the song's name goes under the message on its own line, cut short like a song row. Otherwise the detail
                follows in grey, wrapping onto more lines rather than cut off, so a reason is read in full. Even sides when there's nothing beside it. */}
            {t.thumb && !t.warn ? <span className="min-w-0 flex-1 pr-1 leading-tight"><b className="block truncate font-semibold">{t.text}</b>{t.detail && <span className="mt-0.5 block truncate text-[13px] text-muted">{t.detail}</span>}</span>
            : <span className={`min-w-0 flex-1 text-pretty ${t.warn || t.thumb || t.sticky || t.actions || t.action || t.undo ? "pr-1" : "pl-1 pr-2 text-center"}`}><b className="font-semibold">{t.text}</b>{t.detail && <span className="text-muted"> · {t.detail}</span>}</span>}
          </div>
          {/* Several choices: bare icons, the last in ink. */}
          {t.actions?.map(({ label, icon: Icon, run }, i, all) => (
            <button key={label} onClick={run} aria-label={label} title={label} className={`press grid size-8 shrink-0 place-items-center rounded-full transition-colors duration-160 hover:text-ink ${i === all.length - 1 ? "text-ink" : "text-muted"}`}>
              {Icon ? <Icon size={17} /> : label}
            </button>
          ))}
          {/* View (or Retry) in ink, Undo in grey. */}
          {t.action && <button onClick={t.action.run} data-pane className={`${text} text-ink`}>{t.action.label}</button>}
          {t.undo && <button onClick={t.undo} className={`${text} text-muted hover:text-ink`}>{tr("common.undo")}</button>}
        </div>
      )}
    </div>
  );
}

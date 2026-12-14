import { type ReactNode, useRef, useEffect, lazy, Suspense, useMemo, Fragment, useState } from "react";
import { createPortal } from "react-dom";
import { version } from "../../package.json";
import { useStore, type Dialog, meantIt, report, useLibrary, useSettings, type View, open, begin, newPlaylist, describePlaylist, notify, patch, audio, NONSTOP_MOODS, startStation, stationDisplayName } from "../store";
import { fmtNumber, t as tr, tc, useT, type PlainKey } from "../i18n";
import { useAccount, canSignIn, me, sendCode, enterCode, signInWithPassword, ensureCleared, deleteAccount, exportAll } from "../account";
import { inApp, onBroadcast } from "../http";
import { JamDialog, FindPeopleDialog } from "../social";
import { safeLsSet } from "../storage";
import { Megaphone, CornerDownLeft, Lock, Check, Copy, ArrowUpRight, ArrowRight, Heart, UserX, Mail, KeyRound, Trash2, Download, ImagePlus, ChevronDown, ChevronUp, GripVertical, AudioLines, Disc3, UserCheck, History as HistoryIcon, Ellipsis, X, Music, PencilLine, Clock3, RefreshCw, RotateCcw, ImageDown, ClipboardPaste, FileJson, UserRound, Infinity as Endless, SlidersHorizontal } from "lucide-react";
import { type Track, art, useYtMusic, ytSignIn, type MyList, myPlaylists, collection as ytCollection, asSongs, aboutVideo, visible, nameVideo } from "../yt";
import { Mark, bars } from "../mark";
import qrcode from "qrcode-generator";
import { say } from "../signin";
import { importYouTubeMusic, importRows, isLink, readLink, importYouTube, importLink, songOf, sameSong, importSpotifyClipboard, extractSpotifyTrackLinks, type PublicSpotifyPlaylist } from "../import";
import { canHaveFiles, type SongEdit, useLocal, guessTags, lookUp, identify, fileTrack, addedFiles } from "../local";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { useSpotify, importSpotify, contents, holds, FOLLOW, HISTORY, connect, disconnect, connectProfile, profilePlaylists, importPublicPlaylists, importSpotifyData, pickSpotifyData, setClientId, type Match, plan, missingLikes, WRITE, canWrite, sendPlaylist, sendLikes, uri } from "../spotify";
import { findAgain } from "../deezer";
import { lookAgain, useMine, useLyrics, asText, lyricsNow, saveMine, lrcTime, removeMine, fromMine, lyricParts, layParts, autoSync, remixId, shareRemix, type Part } from "../lyrics";
import { isSoundCloud, scFresh } from "../soundcloud";
import { SavedIn, YTMusicLogo, Loader, LIKED, useAsync, TrackList, BARS, pickImage, coverFrom, PlaylistCover, WaveformCover, tint, pick, SOURCE_COLOUR, mod } from "./core";
import { card, openLink, btn, solid, inline, field, quiet } from "./settings";

const modalStack: symbol[] = [];
// One style for every modal: a card over a dimmed window. A click outside or Esc closes it, and it keeps
// the keyboard to itself, so app shortcuts (⌘S is Shuffle) don't fire while you type in it.
export function Modal({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: ReactNode }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Esc closes only the topmost modal even when focus sits outside it, and marks the press used so the app's Esc skips it even after closing.
  useEffect(() => {
    const id = Symbol();
    modalStack.push(id);
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && modalStack[modalStack.length - 1] === id) {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("keydown", esc);
      const i = modalStack.lastIndexOf(id);
      if (i >= 0) modalStack.splice(i, 1);
    };
  }, []);
  return createPortal(
    <div onPointerDown={(e) => e.target === e.currentTarget && onClose()} className="fixed inset-0 z-[130] grid place-items-center bg-black/45 p-6 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        data-panel
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); onClose(); }
        }}
        className={`flex max-h-full ${/\bmax-w-/.test(className) ? "" : "max-w-[calc(100vw-48px)] "}animate-enter flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10 ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
// The owner's Sign-in Log, loaded only when opened.
const SignIns = lazy(() => import("../signins")), Reports = lazy(() => import("../signins").then((m) => ({ default: m.Reports })));
export function Dialogs() {
  const dialog = useStore((s) => s.dialog), guest = useAccount((s) => canSignIn && !inApp && !s.user);
  // Importing needs an account, so on the website without one these ask you to sign up instead.
  return dialog?.kind === "join" || (guest && /^(songs|link|new|spotify|youtube|export|jam|people)$/.test(dialog?.kind ?? "")) ? <Join track={dialog?.kind === "join" ? dialog.track : undefined} jamCode={dialog?.kind === "jam" ? dialog.code : undefined} /> : dialog?.kind === "guest" ? <GuestLibrary d={dialog} /> : dialog?.kind === "nonstopIntro" ? <NonstopIntro /> : dialog?.kind === "edit" ? <LyricsEditor d={dialog} /> : dialog?.kind === "card" ? <LyricCard d={dialog} /> : dialog?.kind === "songs" ? <SongImport key={dialog.paths[0]} d={dialog} /> : dialog?.kind === "info" ? <SongInfo t={dialog.track} /> : dialog?.kind === "notice" ? <Notice d={dialog} /> : dialog?.kind === "signins" ? <Suspense><SignIns /></Suspense> : dialog?.kind === "reports" ? <Suspense><Reports /></Suspense> : dialog?.kind === "warn" ? <Warning d={dialog} /> : dialog?.kind === "link" ? <LinkImport youtube={dialog.youtube} /> : dialog?.kind === "new" ? <NewPlaylist d={dialog} /> : dialog?.kind === "spotify" ? <SpotifyImport /> : dialog?.kind === "youtube" ? <YtConnect /> : dialog?.kind === "export" ? <SpotifyExport id={dialog.id} /> : dialog?.kind === "saved" ? <SavedIn key={dialog.track.id} d={dialog} /> : dialog?.kind === "update" ? <UpdateNotes /> : dialog?.kind === "passed" ? <Passed /> : dialog?.kind === "delete" ? <DeleteAccount /> : dialog?.kind === "jam" ? <JamDialog initialCode={dialog.code} /> : dialog?.kind === "people" ? <FindPeopleDialog /> : null;
}
export const closeDialog = () => useStore.setState({ dialog: undefined });
// First-launch spotlight introducing Nonstop: tailored headers for Classic & Modern, 3 clear highlights, and a 4-mood quick launch row.
function NonstopIntro() {
  const t = useT();
  const ns = useSettings((s) => s.look) === "nonchalant";
  const dismiss = () => {
    safeLsSet("seenNonstopIntro", "1");
    closeDialog();
  };
  const explore = () => {
    dismiss();
    open({ name: "nonstop" });
  };
  const launchMood = (m: (typeof NONSTOP_MOODS)[number]) => {
    dismiss();
    open({ name: "nonstop" });
    void startStation(m.id, m.colour, m.subEn, m.query, m.id);
  };
  const feats = [
    { Icon: Endless, title: t("nonstop.introFeat1Title"), body: t("nonstop.introFeat1Body") },
    { Icon: SlidersHorizontal, title: t("nonstop.introFeat2Title"), body: t("nonstop.introFeat2Body") },
    { Icon: Heart, title: t("nonstop.introFeat3Title"), body: t("nonstop.introFeat3Body") },
  ];
  const closeBtn = (
    <button
      type="button"
      onClick={dismiss}
      aria-label={t("common.close")}
      className={
        ns
          ? "press absolute top-5 right-5 z-10 grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-ink/8 hover:text-ink"
          : "press absolute top-4 right-4 z-10 grid size-8 place-items-center rounded-full bg-black/15 text-current transition-colors hover:bg-black/25"
      }
    >
      <X size={16} strokeWidth={2.2} aria-hidden />
    </button>
  );
  return (
    <Modal label={`${t("nonstop.introTitleBefore")}${t("nonstop.introTitleEm")}`} onClose={dismiss} className="w-[480px]">
      {ns ? (
        <div className="relative overflow-hidden border-b border-ink/8 px-7 pt-7 pb-5">
          <div aria-hidden className="pointer-events-none absolute -top-16 -right-12 size-52 rounded-full bg-accent/14 blur-3xl" />
          {closeBtn}
          <div className="relative flex flex-col gap-2 pr-8">
            <span className="inline-flex w-fit items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-[0.12em] text-accent uppercase">
              <Endless size={13} strokeWidth={2.3} aria-hidden />
              {t("nonstop.introBadge")}
            </span>
            <h2 className="font-display text-[34px] leading-[0.96] font-extrabold tracking-[-0.03em]">
              {t("nonstop.introTitleBefore")}
              <em className="ns-em">{t("nonstop.introTitleEm")}</em>
            </h2>
            <p className="text-[14px] leading-snug text-muted">{t("nonstop.introSub")}</p>
          </div>
        </div>
      ) : (
        <div className="relative">
          {closeBtn}
          <Band colour="lilac" className="min-h-[150px] px-6 pt-6 pb-5">
            <div className="flex flex-col gap-2 pr-8">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-black/15 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.06em] uppercase">
                <Endless size={12} strokeWidth={2.4} aria-hidden />
                {t("nonstop.introBadge")}
              </span>
              <h2 className="font-display text-[32px] leading-[0.98] font-extrabold tracking-[-0.03em]">
                {t("nonstop.introTitleBefore")}
                {t("nonstop.introTitleEm")}
              </h2>
              <p className="text-[14px] leading-snug opacity-85">{t("nonstop.introSub")}</p>
            </div>
          </Band>
        </div>
      )}
      <div className={`grid min-h-0 gap-6 overflow-y-auto pt-6 pb-6 ${ns ? "px-7" : "px-6"}`}>
        <ul className="grid gap-4.5">
          {feats.map(({ Icon, title, body }, i) => (
            <li key={i} className="flex items-start gap-3.5">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-accent ${ns ? "border border-ink/10 bg-ink/[0.035]" : "bg-accent/12"}`}>
                <Icon size={18} strokeWidth={2} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[15.5px] leading-tight font-bold tracking-[-0.015em] text-ink">{title}</p>
                <p className="mt-1 text-[13.5px] leading-snug text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ul>

        <div>
          <p className={`mb-2.5 text-muted uppercase ${ns ? "font-mono text-[10.5px] tracking-[0.1em]" : "text-[11px] font-bold tracking-[0.06em]"}`}>
            {t("nonstop.introJumpIn")}
          </p>
          <div className="flex items-center gap-2">
            {NONSTOP_MOODS.slice(0, 4).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => launchMood(m)}
                className={
                  ns
                    ? "press flex flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-ink/10 bg-ink/[0.03] px-2.5 py-2 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/25 hover:bg-ink/[0.07]"
                    : "press flex flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-ink/10 bg-ink/[0.04] px-2.5 py-2 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/25 hover:bg-ink/[0.08]"
                }
              >
                <span style={{ background: `var(--color-${m.colour})` }} className="size-2 shrink-0 rounded-full" aria-hidden />
                <span>{stationDisplayName(m.id)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={dismiss} className={`${btn} text-muted hover:text-ink`}>
            {t("nonstop.introLater")}
          </button>
          <button type="button" autoFocus onClick={explore} className={`${solid} inline-flex items-center gap-1.5`}>
            <span>{t("nonstop.introCta")}</span>
            <ArrowRight size={14} strokeWidth={2.3} aria-hidden />
          </button>
        </div>
      </div>
    </Modal>
  );
}
// A shortcut follows the word, the pair centred by the key's even padding.
const hint = "flex items-center font-sans";
// A notice from resolver.json: news everyone should read once, in a box rather than a toast that slips by.
function Notice({ d }: { d: Extract<Dialog, { kind: "notice" }> }) {
  const t = useT();
  return (
    <Modal label={d.title} onClose={closeDialog} className="w-full max-w-[420px] p-6">
      <span className="grid size-11 place-items-center rounded-full bg-accent/15 text-accent"><Megaphone size={20} /></span>
      <p className="mt-4 text-[19px] leading-snug font-bold tracking-[-0.015em]">{d.title}</p>
      <p className="mt-1.5 text-[14px] leading-relaxed text-pretty whitespace-pre-line text-muted">{d.text}</p>
      <button autoFocus onClick={closeDialog} className="press mt-6 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent text-[14px] font-semibold text-paper transition-[filter] hover:brightness-110">{t("dialogs.gotIt")}<kbd aria-hidden className={`${hint} opacity-70`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd></button>
    </Modal>
  );
}
function GuestLibrary({ d }: { d: Extract<Dialog, { kind: "guest" }> }) {
  const t = useT();
  const keep = () => (closeDialog(), d.onKeep());
  return (
    <Modal label={t("dialogs.guestTitle")} onClose={keep} className="w-full max-w-[440px] p-5">
      <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em]">{t("dialogs.guestTitle")}</p>
      <p className="mt-1.5 text-[13px] leading-normal text-muted">
        {t("dialogs.guestBody", { summary: d.summary })}
      </p>
      <div className="mt-5 flex items-center justify-between gap-2">
        <button type="button" onClick={() => (closeDialog(), d.onDiscard())} className="press h-9 rounded-lg px-2.5 text-[13px] font-semibold text-muted transition-colors hover:bg-ink/[0.06] hover:text-tomato-ink">{t("dialogs.discard")}</button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={keep} className="press flex h-9 items-center gap-2 rounded-lg bg-ink/[0.07] px-4 text-[13px] font-semibold transition-colors hover:bg-ink/[0.12]">{t("dialogs.keepSeparate")}</button>
          <button type="button" autoFocus onClick={() => (closeDialog(), d.onAdd())} className="press flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-semibold text-paper transition-[filter] hover:brightness-110">{t("dialogs.add")}<kbd aria-hidden className={`${hint} opacity-70`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd></button>
        </div>
      </div>
    </Modal>
  );
}
function Warning({ d }: { d: Extract<Dialog, { kind: "warn" }> }) {
  const t = useT();
  return (
    // The question and its keys on the left, the cover of what's going on its own on the right. The question and
    // the keys set its width (240 to 460), and the explanation wraps to it, filling each line, rather than widening it.
    <Modal label={d.title} onClose={closeDialog} className="max-w-[460px] !flex-row items-center gap-5 p-5">
      <div className="flex min-w-[240px] flex-1 flex-col self-stretch">
        <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em]">{d.title}</p>
        {d.text && <p className="mt-1 w-0 min-w-full text-[13px] leading-normal text-muted">{d.text}</p>}
        <div className="mt-auto flex gap-2 pt-5">
          <button onClick={closeDialog} className="press flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold bg-ink/[0.07] transition-colors hover:bg-ink/[0.12]">{t("common.cancel")}<kbd className={`${hint} text-[11px] font-semibold text-muted`}>esc</kbd></button>
          {d.or && <button autoFocus onClick={() => (closeDialog(), d.or!.then())} className="press flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold bg-ink/[0.07] transition-colors hover:bg-ink/[0.12]">{d.or.label}<kbd aria-hidden className={`${hint} text-muted`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd></button>}
          <button autoFocus={!d.or} onClick={() => (meantIt(), closeDialog(), d.then())} className="press flex h-9 items-center gap-2 rounded-lg bg-tomato px-4 text-[13px] font-semibold text-white outline-offset-2 transition-[filter] hover:brightness-110">{d.yes}{!d.or && <kbd aria-hidden className={`${hint} opacity-70`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd>}</button>
        </div>
      </div>
      {!!d.art?.length && <div aria-hidden className="size-28 shrink-0 overflow-hidden rounded-lg bg-ink/[0.06] shadow-lg ring-1 shadow-black/30 ring-ink/10">{d.art[0]}</div>}
    </Modal>
  );
}
// The website without an account, as Spotify's: whatever needs one (playing, liking, playlists, imports) asks here.
const join = (out: true | "up", jamCode?: string) => {
  if (jamCode) try { sessionStorage.pendingJam = jamCode; } catch {}
  closeDialog();
  useAccount.setState({ out });
};
// The covers on the sign-in wall (the shipped ones before it's ever loaded), for a cover when there's no song's own.
const wallCovers = (): string[] => { try { const c = JSON.parse(localStorage.wall ?? "null")?.covers; if (c?.length) return c; } catch {} return Array.from({ length: 19 }, (_, i) => `${import.meta.env.BASE_URL}wall/${i + 1}.jpg`); };
const desktopDownload = () => {
  const base = `https://github.com/mikec-1/mixtape-desktop/releases/download/v${version}`;
  if (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints < 2) return { url: `${base}/Mixtape_${version}_universal.dmg`, label: "macOS" as const };
  if (/Windows/.test(navigator.userAgent)) return { url: `${base}/Mixtape_${version}_x64-setup.exe`, label: "Windows" as const };
  return undefined;
};

function Join({ track, jamCode }: { track?: Track; jamCode?: string }) {
  // Settings → Account's card made tall: who and why up top, the song itself waiting in the middle (its cover locked,
  // a player stopped at the start, its colours tinting the card), and what to do at the bottom.
  const t = useT();
  const hero = useMemo(() => art(track?.thumb, 400) || wallCovers()[3], [track]);
  const dl = desktopDownload();
  return (
    <Modal label={t("dialogs.joinAria")} onClose={closeDialog} className="w-[min(380px,calc(100vw-48px))] !bg-transparent !ring-0">
      <div className={`${card} !mb-0 flex max-h-[90dvh] flex-col !overflow-y-auto`}>
        <img src={hero} alt="" aria-hidden className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-30 blur-3xl" />
        <button type="button" onClick={closeDialog} aria-label={t("common.close")} className="press absolute top-4 right-4 z-10 grid size-8 place-items-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"><X size={16} /></button>
        <div className="relative p-7 pb-0">
          <span className="flex items-center gap-1.5 text-[17px] font-extrabold tracking-[-0.02em] [font-stretch:87.5%]"><Mark size={20} className="fill-brand" />Mixtape</span>
          <h2 className="mt-5 font-sans text-[32px] leading-[1.02] font-black tracking-[-0.035em] text-balance">{track ? t("dialogs.joinTrackTitle") : jamCode ? t("dialogs.joinJamTitle") : t("hello.allYourMusic")}</h2>
          <p className="mt-2.5 text-[13px] text-white/60">{jamCode ? t("dialogs.joinJamSub") : t("dialogs.joinFreeSub")}</p>
        </div>
        <div className="relative flex flex-col items-center px-7 py-6">
          <div className="relative size-[156px] shrink-0 overflow-hidden rounded-[14px] shadow-[0_24px_48px_-16px_rgb(0_0_0/0.9)] outline-1 -outline-offset-1 outline-white/10">
            <img src={hero} alt="" className="size-full object-cover" />
            <span className="absolute inset-0 grid place-items-center bg-black/30"><Lock size={28} strokeWidth={2.25} /></span>
          </div>
          {track && (
            <div className="mt-3.5 w-full max-w-[260px] text-center">
              <p className="truncate text-[14.5px] font-semibold text-white">{track.title}</p>
              {!!track.artists.length && <p className="truncate text-[12.5px] text-white/55">{track.artists.map((a) => a.name).join(", ")}</p>}
            </div>
          )}
          {track?.duration && <div className="mt-2.5 flex w-[170px] items-center gap-2 text-[11px] text-white/40 tabular-nums">0:00<i className="h-1 flex-1 rounded-full bg-white/15" />{track.duration}</div>}
        </div>
        <div className="relative px-7 pt-1 pb-7 text-center">
          <button autoFocus onClick={() => join("up", jamCode)} className="press h-11 w-full rounded-full bg-white text-[14px] font-bold text-black">{t("dialogs.signUpFree")}</button>
          <p className="mt-4 text-[13px] text-white/60">{t("dialogs.haveAccountPrefix")}<button onClick={() => join(true, jamCode)} className="press font-semibold text-white hover:underline">{t("dialogs.logIn")}</button></p>
          {!jamCode && (
            <p className="mt-2.5 text-[12px] text-white/50">
              {t("dialogs.orDownloadBefore")}
              <a
                href={dl ? dl.url : "/?site#download"}
                onClick={dl ? () => notify({ text: tr("hello.downloadingFor", { platform: dl.label }), detail: dl.label === "macOS" ? tr("hello.downloadMacDetail") : tr("hello.downloadWinDetail"), ms: 6000 }) : undefined}
                className="font-medium text-white/80 underline decoration-white/30 underline-offset-3 transition-colors hover:text-white hover:decoration-white"
              >
                {t("dialogs.downloadDesktopApp")}
              </a>
              {t("dialogs.orDownloadAfter")}
            </p>
          )}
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
  const t = useT();
  const ok = useYtMusic((s) => !!(s.auth || s.cookie));
  return <Modal label={t("dialogs.ytImportTitle")} onClose={closeDialog} className="flex max-h-[86vh] w-[460px] flex-col">{ok ? <YtChoose key="choose" /> : <YtCode key="code" />}</Modal>;
}
// Google's page as a QR: square dots with soft corners, square-ish eyes, and the Mixtape mark in the middle (level H
// still reads with the middle cleared).
const qrOf = (url: string, label: string) => {
  const q = qrcode(0, "H");
  q.addData(url), q.make();
  const n = q.getModuleCount(), c = (n - 1) / 2, eye = (x: number, y: number) => ((x < 7 || x >= n - 7) && y < 7) || (x < 7 && y >= n - 7), dots: ReactNode[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x) && !eye(x, y) && !(Math.abs(x - c) <= 4 && Math.abs(y - c) <= 4)) dots.push(<rect key={`${x}.${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} rx={0.2} />);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} fill="#121212" role="img" aria-label={label} className="size-full">
      {dots}
      {[[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => <Fragment key={`${x}-${y}`}><rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.1} fill="none" stroke="#121212" /><rect x={x + 2} y={y + 2} width={3} height={3} rx={0.5} /></Fragment>)}
      <svg x={c - 3} y={c - 3} width={7} height={7} viewBox="0 0 100 100"><rect width={100} height={100} rx={23} />{bars(60).map((b, i) => <rect key={i} x={20 + b.x} y={(100 - b.h) / 2} width={b.w} height={b.h} rx={b.w / 2} fill="#fbf9f5" />)}</svg>
    </svg>
  );
};
function YtCode() {
  const t = useT();
  const [got, setGot] = useState<{ code: string; url: string }>(), [opened, setOpened] = useState<"" | "here" | "phone">(""), [copied, setCopied] = useState(false), [no, setNo] = useState(""), [round, setRound] = useState(0);
  useEffect(() => {
    let quit = false;
    setGot(undefined), setOpened(""), setNo("");
    // Ran out: a new code fades in. Said no, or Google didn't answer: say so, with Try Again.
    ytSignIn((code, url) => !quit && setGot({ code, url }), () => quit).then((ok) => !quit && (ok === "denied" ? setNo(tr("dialogs.ytDenied")) : !ok && setRound((r) => r + 1)), (e) => !quit && setNo(say(e)));
    return () => void (quit = true);
  }, [round]);
  // The QR goes through the website (worker/index.ts), which tells the sheet a phone opened it, then on to Google.
  // Google's ?user_code= only shows the code to confirm and then asks for it again, so you type it either way.
  const qrLabel = t("dialogs.ytQrAria");
  const qr = useMemo(() => got && qrOf(canSignIn ? `https://mixtaped.tech/connect/${got.code.toLowerCase()}` : got.url, qrLabel), [got?.code, qrLabel]);
  useEffect(() => { if (got && canSignIn) return onBroadcast(`qr:${got.code}`, () => setOpened("phone")); }, [got?.code]);
  const copy = () => got && navigator.clipboard.writeText(got.code).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)), report);
  const open = () => got && openLink(got.url);
  const text = `${btn} text-muted transition-colors hover:text-ink`, line = "border-t border-ink/[0.08]";
  return (
    <>
      <div className="flex items-center gap-3 p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-ink/[0.08] ring-inset"><YTMusicLogo className="size-[26px]" /></span>
        <div><b className="block text-[24px] leading-none font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.ytConnectTitle")}</b><p className="mt-[5px] text-[13px] text-muted">{t("dialogs.ytConnectSub")}</p></div>
      </div>
      {no ? <p className={`${line} px-5 py-6 text-[14px] text-muted`}>{no}</p> : <>
        <div className={`${line} grid justify-items-center gap-4 bg-ink/[0.02] px-5 pt-6 pb-5`}>
          <div className="grid size-[200px] place-items-center rounded-xl bg-[#fbf9f5] p-3 ring-1 ring-ink/[0.08]">{qr ?? <Loader size={22} className="text-[#6e6e73]" />}</div>
          <p className="text-[13px] text-muted"><b className="font-semibold text-ink">{t("dialogs.ytScanBold")}</b>{t("dialogs.ytScanDetail")}</p>
        </div>
        <div className={`${line} grid justify-items-center gap-4 px-5 py-6 text-center`}>
          <p className="text-[13px] text-muted">{t("dialogs.ytOrEnterCode")}<button disabled={!got} onClick={open} className="mx-auto block text-[15px] font-semibold text-ink underline-offset-2 hover:underline">{got ? got.url.replace(/^https?:\/\/(www\.)?/, "") : "google.com/device"}</button></p>
          {/* The box hugs the code and stays centred; the copy button sits beside it, outside. Either one copies. */}
          <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
            <button disabled={!got} onClick={copy} title={t("broken.copy")} className="press col-start-2 flex h-[52px] min-w-[120px] items-center justify-center rounded-xl bg-ink/[0.07] pr-[18px] pl-5 transition-colors hover:bg-ink/[0.12]">
              {got ? <span key={got.code} className="animate-enter text-[28px] leading-none font-bold tracking-[0.07em] tabular-nums">{got.code.split("-").map((p, i) => <Fragment key={i}>{i ? <i className="text-muted not-italic">–</i> : null}{p}</Fragment>)}</span> : <Loader size={18} className="text-muted" />}
            </button>
            <button disabled={!got} onClick={copy} aria-label={t("dialogs.ytCopyCode")} title={t("broken.copy")} className="press grid size-10 place-items-center justify-self-start rounded-full text-muted transition-colors hover:bg-ink/[0.07] hover:text-ink">{copied ? <Check size={16} strokeWidth={2.4} className="text-ink" /> : <Copy size={16} />}</button>
          </div>
        </div>
      </>}
      <div className={`${line} flex items-center justify-end gap-2 px-5 py-4`}>
        {no ? <>
          <button onClick={closeDialog} className={text}>{t("common.cancel")}</button>
          <button autoFocus onClick={() => setRound((r) => r + 1)} className={solid}>{t("common.tryAgain")}</button>
        </> : opened ? <>
          <span className="mr-auto flex items-center gap-2 whitespace-nowrap text-[13px] text-muted"><Loader size={14} />{opened === "phone" ? t("dialogs.ytOpenedPhone") : t("dialogs.ytWaitingSignIn")}</span>
          <button onClick={closeDialog} className={text}>{t("common.cancel")}</button>
        </> : <>
          <button onClick={closeDialog} className={text}>{t("common.cancel")}</button>
          <button autoFocus disabled={!got} onClick={() => (copy(), open(), setOpened("here"))} className={solid}>{t("dialogs.ytContinueBrowser")}<ArrowUpRight size={14} /></button>
        </>}
      </div>
    </>
  );
}
function YtChoose() {
  const t = useT();
  const [lists, setLists] = useState<MyList[]>(), [error, setError] = useState(""), [round, setRound] = useState(0);
  const [off, setOff] = useState(() => new Set<string>()); // unticked: playlist ids, or liked
  useEffect(() => void (setError(""), myPlaylists().then(setLists, (e) => setError(say(e)))), [round]);
  const mine = new Set(useLibrary((l) => l.playlists).map((p) => p.name)); // a playlist of the same name: only its missing songs come
  const tick = (id: string) => setOff((o) => (o.has(id) ? new Set([...o].filter((x) => x !== id)) : new Set([...o, id])));
  const all = !!lists && lists.every((l) => !off.has(l.id)), liked = !off.has("liked"), picked = lists?.filter((l) => !off.has(l.id)) ?? [];
  const playlistsText = picked.length > 0 ? tc("playlist", picked.length) : "";
  const what = liked && playlistsText ? t("dialogs.ytImportBoth", { playlists: playlistsText }) : liked ? t("dialogs.ytImportOne", { what: t("welcome.likedSongs") }) : playlistsText ? t("dialogs.ytImportOne", { what: playlistsText }) : "";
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
        <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.ytImportTitle")}</h2>
        <p className="text-sm text-muted">{t("dialogs.ytChooseSub")}</p>
      </header>
      {error ? <p className="px-6 pt-3 text-sm text-muted">{error}</p> : !lists ? <Loader size={20} className="mx-auto my-8 text-muted" /> : (
        <ul className="mt-3 min-h-0 flex-1 overflow-y-auto px-4">
          {row("liked", <div className={`grid size-10 shrink-0 place-items-center rounded-md text-white ${LIKED}`}><Heart size={16} className="fill-white" /></div>, t("welcome.likedSongs"), t("dialogs.ytThumbsUp"))}
          {lists.length > 0 && (
            <li className="flex items-baseline px-2 pt-4 pb-1">
              <span className="text-sm font-semibold text-muted">{t("dialogs.ytPlaylistsCount", { count: fmtNumber(lists.length) })}</span>
              <button onClick={() => setOff((o) => new Set(all ? [...o, ...lists.map((l) => l.id)] : [...o].filter((id) => !lists.some((l) => l.id === id))))} className="ml-auto text-sm font-semibold text-accent">{all ? t("common.selectNone") : t("common.selectAll")}</button>
            </li>
          )}
          {lists.map((l) => row(l.id, l.thumb ? <img src={l.thumb} alt="" loading="lazy" className="size-10 shrink-0 rounded-md object-cover" /> : <span className="size-10 shrink-0 rounded-md ring-1 ring-ink/15 ring-inset" />, l.title, [l.count !== undefined && tc("song", l.count), mine.has(l.title) && t("dialogs.ytAlreadyHere")].filter(Boolean).join(" · ") || t("dialogs.ytPlaylist")))}
        </ul>
      )}
      <footer className="flex items-center gap-3 px-6 py-4">
        <span className="mr-auto min-w-0 text-[13px] leading-snug text-muted">{t("dialogs.ytNothingChanges")}</span>
        {error ? <>
          <button onClick={() => useYtMusic.setState({ auth: undefined })} className={`${btn} text-muted hover:text-ink`}>{t("dialogs.ytConnectAgain")}</button>
          <button autoFocus onClick={() => setRound((r) => r + 1)} className={solid}>{t("common.tryAgain")}</button>
        </> : <button autoFocus disabled={!lists || !what} onClick={() => (closeDialog(), void importYouTubeMusic({ liked, lists: picked }))} className={`${solid} shrink-0 whitespace-nowrap`}>{what || t("common.import")}</button>}
      </footer>
    </div>
  );
}
// Deleting your account, like GitHub and Apple ask for it, one screen at a time: what goes (and a copy first if
// you want one), then proof it's you (your password, or a code sent to your email), then DELETE typed out.
function DeleteAccount() {
  const t = useT();
  const email = useAccount((s) => s.user?.email) ?? "";
  const { data: user } = useAsync(() => me(), []);
  const hasPassword = !!user?.app_metadata.providers?.includes("email");
  const [step, setStep] = useState(0), [byCode, setByCode] = useState(false), [sent, setSent] = useState(false);
  const [secret, setSecret] = useState(""), [typed, setTyped] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const code = byCode || (user && !hasPassword);
  const confirmWord = t("dialogs.deleteConfirmWord"), typedUpper = typed.trim().toUpperCase();
  const run = (work: () => Promise<unknown>) => (setBusy(true), setError(""), work().catch((e) => setError(say(e))).finally(() => setBusy(false)));
  const send = () => run(() => sendCode(email).then(() => (setByCode(true), setSent(true), setSecret(""))));
  const move = (to: number) => (setError(""), setStep(to));
  const ready = !busy && [true, code ? sent && secret.length >= 6 : secret.length > 0, typedUpper === "DELETE" || typedUpper === confirmWord.toUpperCase()][step];
  // Proof is checked as you leave its screen, so a wrong password shows there, not after you've typed DELETE.
  const next = () => step === 0 ? move(1) : step === 1 ? run(() => (code ? enterCode(email, secret) : signInWithPassword(email, secret)).then(() => ensureCleared()).then(() => move(2))) : run(() => deleteAccount().then(closeDialog));
  const Icon = step === 0 ? UserX : step === 1 ? (code ? Mail : KeyRound) : Trash2;
  return (
    <Modal label={t("dialogs.deleteTitle")} onClose={() => !busy && closeDialog()} className="w-[440px]">
      <form onSubmit={(e) => (e.preventDefault(), ready && next())} className="p-6">
        <div className="flex items-start justify-between">
          <span className="grid size-10 place-items-center rounded-full bg-tomato/15 text-tomato-ink"><Icon size={19} /></span>
          <span className="text-xs font-semibold text-muted tabular-nums">{t("dialogs.stepOf3", { step: fmtNumber(step + 1) })}</span>
        </div>
        <div key={step} className="animate-[fade_200ms_var(--ease-out)_both]">
          {step === 0 ? (<>
            <p className="mt-4 text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.deleteAsk")}</p>
            <p className="mt-1.5 text-sm text-muted"><b className="font-semibold text-ink">{t("dialogs.deleteCantUndo")}</b>{t("dialogs.deleteBodyBefore")}<b className="font-semibold text-ink">{email}</b>{t("dialogs.deleteBodyAfter")}</p>
            <div className="mt-5 flex items-center gap-3 rounded-[10px] bg-ink/[0.04] px-3.5 py-2.5 shadow-[0_0_0_0.5px_rgb(128_128_128/0.3)]">
              <Download size={16} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 text-[13px]">{t("dialogs.wantCopyFirst")}</span>
              <button type="button" onClick={() => void exportAll()} className={inline}>{t("dialogs.downloadData")}</button>
            </div>
          </>) : step === 1 ? (<>
            <p className="mt-4 text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("signin.headingCheckup")}</p>
            <p className="mt-1.5 text-sm text-muted">{code ? (sent ? <>{t("dialogs.confirmCodeToBefore")}<b className="font-semibold text-ink">{email}</b>{t("dialogs.confirmEndDot")}</> : <>{t("dialogs.confirmCodeWillBefore")}<b className="font-semibold text-ink">{email}</b>{t("dialogs.confirmEndDot")}</>) : <>{t("dialogs.confirmPasswordForBefore")}<b className="font-semibold text-ink">{email}</b>{t("dialogs.confirmEndDot")}</>}</p>
            <div className="mt-5 flex gap-2">
              {code ? (<>
                <input autoFocus={sent} inputMode="numeric" disabled={!sent} value={secret} onChange={(e) => setSecret(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder={sent ? t("signin.sixDigitCode") : t("dialogs.sendCodeFirst")} aria-label={t("dialogs.codeFromEmail")} name="one-time-code" autoComplete="one-time-code" className={`${field} h-9! min-w-0 flex-1 tracking-[0.2em] disabled:opacity-50`} />
                <button type="button" onClick={send} disabled={busy} className={`${inline} h-9!`}>{sent ? t("dialogs.sendAgain") : t("dialogs.emailMeCode")}</button>
              </>) : (
                <input autoFocus type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={t("signin.password")} aria-label={t("dialogs.yourPassword")} name="current-password" autoComplete="current-password" className={`${field} h-9! min-w-0 flex-1`} />
              )}
            </div>
            {!code && <button type="button" onClick={send} disabled={busy} className="mt-2 text-xs font-semibold text-muted hover:text-ink hover:underline">{t("dialogs.emailCodeInstead")}</button>}
          </>) : (<>
            <p className="mt-4 text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.oneLastCheck")}</p>
            <p className="mt-1.5 text-sm text-muted">{t("dialogs.typeWordBefore")}<b className="font-mono font-semibold text-ink">{confirmWord}</b>{t("dialogs.typeWordMid")}<b className="font-semibold text-ink">{email}</b>{t("dialogs.typeWordAfter")}</p>
            <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={t("dialogs.typeWordAria", { word: confirmWord })} name="confirm-delete" autoComplete="off" spellCheck={false} className={`${field} mt-5 h-9! w-full font-mono uppercase`} />
          </>)}
        </div>
        {error && <p className="mt-3 text-xs text-tomato-ink">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => (step ? move(step - 1) : closeDialog())} disabled={busy} className={quiet}>{step ? t("common.back") : t("common.cancel")}</button>
          {step < 2 ? <button disabled={!ready} className={`${btn} bg-ink text-paper`}>{busy ? t("signin.checking") : t("common.continue")}</button> : <button disabled={!ready} className={`${btn} bg-[#ff375f] text-white`}>{busy ? t("dialogs.deletingEllipsis") : t("dialogs.deleteTitle")}</button>}
        </div>
      </form>
    </Modal>
  );
}
// The songs the queue skipped because they aren't available (store.ts pass). Double-click tries one again.
function Passed() {
  const t = useT();
  const passed = useStore((s) => s.passed) ?? [];
  return (
    <Modal label={t("dialogs.skippedTitle")} onClose={closeDialog} className="flex max-h-[86vh] w-[min(560px,94vw)] flex-col p-5">
      <p className="text-lg font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.skippedHeading", { songs: tc("song", passed.length) })}</p>
      <p className="mt-0.5 mb-3 text-sm text-muted">{passed.length === 1 ? t("dialogs.skippedOneSub") : t("dialogs.skippedManySub")}</p>
      <div data-scroller className="-mx-3 min-h-0 overflow-y-auto">
        <TrackList tracks={passed} header={false} />
      </div>
      <div className="mt-4 flex justify-end">
        <button autoFocus onClick={closeDialog} className={quiet}>{t("common.done")}</button>
      </div>
    </Modal>
  );
}
// What's in a new version (its release notes, from the tag's message in release.yml), as the Design Language's
// sheet: a lilac band with the logo whole on its right, then the changes. Later keeps the note at the top of
// the window till the next launch.
const bullet = /^[-*•]\s+/, section = /^\[\s*(.+?)\s*\]$/;
function UpdateNotes() {
  const t = useT();
  const update = useStore((s) => s.update), ns = useSettings((s) => s.look) === "nonchalant";
  if (!update?.run && !update?.done) return null;
  const run = update.run, lines = (update.notes ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  // Grouped under the tag's [ SECTION ] lines, as in Steam's patch notes. Other lines (the "Mixtape vX Update" title) repeat the heading.
  const groups: { title?: string; items: string[] }[] = [];
  if (!lines.some((l) => bullet.test(l))) groups.push({ items: lines });
  else for (const l of lines) section.test(l) ? groups.push({ title: l.replace(section, "$1"), items: [] }) : bullet.test(l) && (groups.at(-1) ?? groups[groups.push({ items: [] }) - 1]).items.push(l.replace(bullet, ""));
  const done = () => useStore.setState({ dialog: undefined, update: undefined }), v = update.version.split(".").slice(0, 2).join(".");
  const title = "block max-w-[9ch] text-[34px] leading-[0.95] font-display font-extrabold tracking-[-0.03em] [font-stretch:87.5%]";
  return (
    <Modal label={`Mixtape ${update.version}`} onClose={closeDialog} className="w-[420px]">
      {/* Nonchalant: the big title on the dialog itself, the version in the accent, no colour band. */}
      {ns ? <b className={`${title} max-w-none! px-5 pt-6`}>{t("dialogs.whatsNewBefore")}<em className="ns-em">{v}</em></b> : <Band colour="lilac" className="h-[132px] px-5 py-[18px]">
        <b className={title}>{t("dialogs.whatsNewBefore")}{v}</b>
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
          <button onClick={closeDialog} className={`${btn} text-muted hover:text-ink`}>{t("dialogs.later")}</button>
          <button autoFocus onClick={() => (closeDialog(), run())} className={solid}>{t("dialogs.restartToUpdate")}</button>
          </> : <button autoFocus onClick={done} className={solid}>{t("common.done")}</button>}
        </div>
      </div>
    </Modal>
  );
}
// The Design Language's inverted waveform: a palette colour with the logo whole on its right, no bar touching an
// edge, and the words at the bottom left. The logo goes when it's too narrow to fit beside them.
export const Band = ({ colour, className = "", children }: { colour: string; className?: string; children: ReactNode }) => (
  <div style={{ background: `var(--color-${colour})` }} className={`@container relative grid shrink-0 content-end overflow-hidden text-on-colour ${className}`}>
    <svg viewBox="0 0 100 100" aria-hidden className="absolute top-1/2 right-0 aspect-square h-[110%] -translate-y-1/2 fill-current @max-[460px]:hidden"><path d={BARS} /></svg>
    <div className="relative">{children}</div>
  </div>
);
// The New Playlist sheet, like Liner's: an empty playlist with a cover, name and description, or one from a link,
// read before it comes in and named as you like. Each side keeps its own draft, so a copied link never ends up
// in a playlist you started from scratch. link: open on the link side ("" for none yet).
export const newSheet = (link?: string) => useStore.setState({ dialog: { kind: "new", link: typeof link === "string" ? link : undefined } });
const SERVICES: [RegExp, string][] = [[/spotify/, "Spotify"], [/apple/, "Apple Music"], [/deezer/, "Deezer"], [/listenbrainz/, "ListenBrainz"], [/music\.youtube/, "YouTube Music"], [/youtu/, "YouTube"], [/soundcloud/, "SoundCloud"]];
const SWATCHES = ["tomato", "bubblegum", "lilac", "sky", "cobalt", "butter", "lime"];
const SWATCH_KEYS: Record<string, PlainKey> = { tomato: "dialogs.swatch.tomato", bubblegum: "dialogs.swatch.bubblegum", lilac: "dialogs.swatch.lilac", sky: "dialogs.swatch.sky", cobalt: "dialogs.swatch.cobalt", butter: "dialogs.swatch.butter", lime: "dialogs.swatch.lime" };
type Got = { name: string; cover?: string; tracks?: Track[]; rows?: Parameters<typeof importRows>[1]; view?: View; cut?: boolean };
// One side's playlist: its name, description and cover (an image, or a made one in tint). typed: you named it.
function useDraft(tint: string) {
  const [name, setName] = useState(""), [about, setAbout] = useState(""), [image, setImage] = useState<string>(), [colour, setColour] = useState(tint), [picked, setPicked] = useState(false);
  return { name, setName, about, setAbout, image, setImage, colour, setColour, picked, setPicked, typed: useRef(false) };
}
function NewPlaylist({ d }: { d: Extract<Dialog, { kind: "new" }> }) {
  const t = useT();
  const count = useLibrary((l) => l.playlists.length);
  const [tab, setTab] = useState<"new" | "link">(d.link === undefined ? "new" : "link");
  const fresh = useDraft(SWATCHES[count % SWATCHES.length]), linked = useDraft(SWATCHES[(count + 3) % SWATCHES.length]);
  const cur = tab === "new" ? fresh : linked;
  const [link, setLink] = useState(d.link ?? ""), [got, setGot] = useState<Got>(), [state, setState] = useState<"" | "reading" | "failed">("");
  const [copied, setCopied] = useState(false); // the link came off the clipboard: the link tab gets a dot
  const file = useRef<HTMLInputElement>(null);
  const fallback = tab === "link" && got?.name ? got.name : t("dialogs.playlistNumber", { n: fmtNumber(count + 1) }), service = SERVICES.find(([r]) => r.test(link))?.[1];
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
        // YouTube playlists come with their songs swapped to album versions; a Deezer album just opens.
        const c = v?.name === "collection" && !v.id.startsWith("dz:") ? await ytCollection(v.id) : undefined;
        const tracks = c ? await asSongs(c.tracks) : undefined;
        const g: Got | undefined = !r ? undefined : c ? { name: c.title, cover: c.thumb, tracks } : "view" in r ? { name: "", view: r.view } : "song" in r ? { name: "", tracks: [r.song] } : r; // a song's link starts the playlist with it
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
    const run = from && begin(service ?? tr("dialogs.link")), id = from?.rows ? importRows(n, from.rows, cur.image)! : newPlaylist(from?.tracks ?? [], undefined, n, cur.image, undefined, cur.image ? undefined : { colour: cur.colour });
    run?.done(n);
    if (cur.about.trim()) describePlaylist(id, cur.about.trim());
    open({ name: "playlist", id });
  };
  useEffect(() => void (got && wanted.current && ((wanted.current = false), go())), [got]);
  useEffect(() => void (state === "failed" && (wanted.current = false)), [state]);
  const tabBtn = (kind: typeof tab, label: string, dot = false) => (
    <button role="tab" aria-selected={tab === kind} onClick={() => setTab(kind)} className={`press relative flex h-9 items-center gap-1.5 text-[13px] font-semibold transition-colors ${tab === kind ? "text-ink" : "text-muted hover:text-ink"}`}>
      {label}
      {dot && <span aria-label={t("dialogs.copiedLinkDot")} className="size-1.5 rounded-full bg-accent" />}
      {tab === kind && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-ink" />}
    </button>
  );
  const input = "w-full rounded-lg bg-ink/[0.06] px-3 outline-none placeholder:text-muted focus:ring-2 focus:ring-accent disabled:opacity-50";
  // ⌘↩ makes it from the description too, where ↩ is a new line.
  const fields = (
    <>
      <input autoFocus={tab === "new"} value={cur.name} onChange={(e) => ((cur.typed.current = true), cur.setName(e.target.value))} onKeyDown={(e) => e.key === "Enter" && go()} placeholder={fallback} aria-label={t("profile.name")} maxLength={100} className={`${input} h-11 text-[17px] font-semibold`} />
      <textarea value={cur.about} onChange={(e) => cur.setAbout(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.metaKey && go()} placeholder={t("dialogs.addDescription")} aria-label={t("dialogs.description")} maxLength={300} className={`${input} mt-2 min-h-0 flex-1 resize-none py-2.5 text-[13px] leading-normal`} />
    </>
  );
  return (
    <Modal label={t("app.newPlaylist")} onClose={closeDialog} className="w-[560px]">
      <div role="tablist" className="flex gap-5 border-b border-ink/10 px-5 pt-2">{tabBtn("new", t("app.newPlaylist"))}{tabBtn("link", t("dialogs.tabFromLink"), copied && tab !== "link")}</div>
      <div className="flex gap-5 p-5">
        {/* The cover: your image, the link's, or a made one in the colour you pick, with the name on it. */}
        <div className="flex shrink-0 flex-col gap-3">
          <button onClick={choose} aria-label={t("dialogs.chooseCoverImage")} title={t("dialogs.chooseCoverImage")} className="press group relative size-44 overflow-hidden rounded-lg bg-ink/[0.06] shadow-lg ring-1 shadow-black/25 ring-ink/10">
            {cur.image ? (
              <img src={cur.image} alt="" className="size-full object-cover" />
            ) : tab === "link" && !cur.picked && (got?.tracks?.length ?? 0) >= 4 ? (
              <PlaylistCover id="new" tracks={got?.tracks ?? []} name={cur.name.trim() || fallback} />
            ) : (
              <WaveformCover colour={cur.colour} name={cur.name.trim() || fallback} />
            )}
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100"><ImagePlus size={28} strokeWidth={1.75} /></span>
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && void coverFrom(e.target.files[0]).then(cur.setImage, report), (e.target.value = ""))} />
          {/* The link's own cover first, then the made cover's colours; a picked image rings none. */}
          <div className="flex h-7 items-center justify-between px-1">
            {tab === "link" && got?.cover && <button onClick={() => (linked.setImage(got.cover), linked.setPicked(false))} aria-label={t("dialogs.playlistsCover")} title={t("dialogs.playlistsCover")} aria-pressed={cur.image === got.cover} className={`press size-4 shrink-0 overflow-hidden rounded-full ring-ink ring-offset-2 ring-offset-paper ${cur.image === got.cover ? "ring-2" : ""}`}><img src={got.cover} alt="" className="size-full object-cover" /></button>}
            {SWATCHES.map((c) => <button key={c} onClick={() => (cur.setColour(c), cur.setImage(undefined), cur.setPicked(true))} aria-label={t(SWATCH_KEYS[c])} aria-pressed={!cur.image && cur.colour === c} style={{ background: `var(--color-${c})` }} className={`press size-4 shrink-0 rounded-full ring-ink ring-offset-2 ring-offset-paper ${!cur.image && cur.colour === c ? "ring-2" : ""}`} />)}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {tab === "new" ? fields : (
            <>
              <input autoFocus value={link} onChange={(e) => setLink(e.target.value.trim())} onKeyDown={(e) => e.key === "Enter" && go()} placeholder={t("dialogs.pasteServiceLink")} aria-label={t("dialogs.link")} autoComplete="off" spellCheck={false} className={`${input} h-10 text-ellipsis text-[13px]`} />
              {/* What the link holds, before anything comes in: then name it as you like. */}
              {got && !got.view ? (
                <div key={link} className="mt-3 flex min-h-0 flex-1 animate-enter flex-col">
                  {fields}
                  <p className="mt-2 truncate text-[12px] text-muted">{t("dialogs.songsFromService", { songs: tc("song", songs), service: service ?? "" })}{got.cut && (useSpotify.getState().refresh ? t("dialogs.spotifyCutSignedIn") : t("dialogs.spotifyCutSignedOut"))}</p>
                </div>
              ) : (
                <div aria-live="polite" className="mt-3 flex-1 text-[13px] leading-normal">
                  {state === "reading" ? <p className="animate-pulse font-semibold text-muted">{t("dialogs.readingLink", { what: service ?? t("dialogs.linkLower") })}</p>
                    : state === "failed" ? <p className="font-semibold text-tomato-ink">{t("dialogs.couldntReadLink")}</p>
                    : got?.view ? <p className="text-muted">{t("dialogs.serviceAlbumOpens", { service: service ?? "" })}</p>
                    : <p className="text-muted text-pretty">{t("dialogs.newPlaylistHint")}</p>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <button onClick={closeDialog} className="press flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold bg-ink/[0.07] transition-colors hover:bg-ink/[0.12]">{t("common.cancel")}<kbd className={`${hint} text-[11px] font-semibold text-muted`}>esc</kbd></button>
        <button disabled={!ready && state !== "reading"} onClick={go} className="press flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-[13px] font-semibold text-paper transition-[opacity,filter] hover:brightness-125 disabled:opacity-40">{tab === "new" ? t("dialogs.create") : got?.view ? t("common.open") : songs ? t("welcome.importCount", { count: tc("song", songs) }) : t("common.import")}<kbd aria-hidden className={`${hint} opacity-60`}><CornerDownLeft size={12} strokeWidth={2.5} /></kbd></button>
      </div>
    </Modal>
  );
}
// A playlist or album from another app, by its link (import.ts importLink). Pasting one anywhere does the same.
// youtube: Settings' YouTube import, which saves the playlist to your Library instead of opening it.
function LinkImport({ youtube }: { youtube?: true }) {
  const t = useT();
  const [text, setText] = useState("");
  const ok = youtube ? /^https:\/\/(((music|www|m)\.)?youtube\.com|youtu\.be)\/.*[?&]list=/.test(text.trim()) : isLink(text);
  const go = () => ok && (closeDialog(), void (youtube ? importYouTube : importLink)(text));
  const title = youtube ? t("dialogs.importYtPlaylist") : t("dialogs.importFromLink");
  return (
    <Modal label={title} onClose={closeDialog} className="w-[440px] p-6">
      <p className="text-lg leading-snug font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{title}</p>
      <p className="mt-1.5 text-sm text-muted">{youtube ? t("dialogs.importYtDetail") : t("dialogs.importLinkDetail")}</p>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder={youtube ? "https://www.youtube.com/playlist?list=…" : "https://open.spotify.com/playlist/…"} aria-label={t("dialogs.link")} autoComplete="off" spellCheck={false} className="mt-4 h-10 w-full rounded-lg bg-ink/[0.06] px-3 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />
      <div className="mt-6 flex justify-end gap-2">
        <button onClick={closeDialog} className={quiet}>{t("common.cancel")}</button>
        <button disabled={!ok} onClick={go} className={solid}>{t("common.import")}</button>
      </div>
    </Modal>
  );
}
// Your Spotify library: live OAuth if signed in, otherwise the unified no-OAuth hub (public profile link,
// ⌘A/⌘C clipboard paste for Liked Songs & private playlists, .zip data export, and hidden tester OAuth).
export function SpotifyImport({ inline }: { inline?: (job?: ReturnType<typeof importSpotify>) => void }) {
  const sp = useSpotify();
  const oauth = !!sp.refresh;
  if (oauth) return <SpotifyOAuthImport inline={inline} />;
  return <SpotifyHub inline={inline} />;
}

function SpotifyHub({ inline }: { inline?: (job?: ReturnType<typeof importSpotify>) => void }) {
  const t = useT();
  const close = () => (inline ? inline() : closeDialog());
  const sp = useSpotify();
  const linked = sp.mode === "profile" && !!sp.id;
  const mac = typeof navigator !== "undefined" && /Mac/i.test(navigator.userAgent);
  const copyShortcut = mac ? "⌘A, ⌘C" : `${t("keys.ctrl")}+A, ${t("keys.ctrl")}+C`;
  const pasteShortcut = mac ? "⌘V" : `${t("keys.ctrl")}+V`;
  const [tab, setTab] = useState<"profile" | "paste" | "data">("profile");
  const [profileInput, setProfileInput] = useState("");
  const [switching, setSwitching] = useState(false);
  const [lists, setLists] = useState<PublicSpotifyPlaylist[]>();
  const [off, setOff] = useState(() => new Set<string>());
  const [pasteDest, setPasteDest] = useState<"liked" | "playlist">("liked");
  const [pasteName, setPasteName] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [pasteInfo, setPasteInfo] = useState("");
  const [cid, setCid] = useState(sp.clientId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const spFile = useRef<HTMLInputElement>(null);
  const mine = new Set(useLibrary((l) => l.playlists).map((p) => p.name));
  const sayErr = (e: unknown) => setError(String(e instanceof Error ? e.message : e));

  useEffect(() => {
    if (!linked || switching) return;
    let alive = true;
    setError("");
    profilePlaylists().then((l) => alive && setLists(l), (e) => alive && sayErr(e));
    return () => { alive = false; };
  }, [linked, sp.id, switching]);

  const linkProfile = () => {
    const q = profileInput.trim();
    if (!q || busy) return;
    setBusy(true), setError("");
    connectProfile(q)
      .then((p) => (setLists(p.playlists), setOff(new Set()), setSwitching(false), setProfileInput("")))
      .catch(sayErr)
      .finally(() => setBusy(false));
  };

  const tick = (id: string) => setOff((o) => (o.has(id) ? new Set([...o].filter((x) => x !== id)) : new Set([...o, id])));
  const picked = lists?.filter((p) => !off.has(p.id)) ?? [];
  const allLists = () => lists && setOff((o) => (lists.every((p) => !o.has(p.id)) ? new Set([...o, ...lists.map((p) => p.id)]) : new Set()));

  const runPublicImport = () => {
    if (!picked.length || busy) return;
    const job = importPublicPlaylists(picked);
    if (inline) inline(job);
    else closeDialog();
  };

  const handlePaste = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    setError(""), setPasteInfo("");
    if (!extractSpotifyTrackLinks(text).length) {
      setError(t("dialogs.spNoLinks", { shortcut: copyShortcut }));
      return;
    }
    setBusy(true);
    try {
      const res = await importSpotifyClipboard(text, pasteDest === "liked" ? { liked: true } : { name: pasteName });
      if (!res) setError(t("welcome.errReadPaste"));
      else (setPasteText(""), setPasteName(""), setPasteInfo(t("dialogs.spImportedInto", { songs: tc("song", res.count), name: res.name })));
    } catch (e) { sayErr(e); } finally { setBusy(false); }
  };

  const pasteFromClipboard = async () => {
    setError(""), setPasteInfo("");
    try {
      const text = await navigator.clipboard.readText();
      await handlePaste(text);
    } catch {
      setError(t("welcome.errClipboardBlocked", { shortcut: pasteShortcut }));
    }
  };

  const pickData = async () => {
    if (!canHaveFiles) return void spFile.current?.click();
    setBusy(true), setError("");
    try { await pickSpotifyData(); } catch (e) { sayErr(e); } finally { setBusy(false); }
  };

  const devSignIn = () => {
    setClientId(cid);
    setBusy(true), setError("");
    connect().catch(sayErr).finally(() => setBusy(false));
  };

  const tabs: [typeof tab, string][] = [["profile", t("dialogs.spTabProfile")], ["paste", t("dialogs.spTabPaste")], ["data", t("dialogs.spTabData")]];
  const body = (
    <>
      <header className="px-6 pt-5">
        <div className="flex items-center justify-between gap-3">
          {!inline && <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.spImportTitle")}</h2>}
          <div role="tablist" aria-label={t("dialogs.spMethodAria")} className={`inline-flex rounded-full bg-ink/[0.06] p-1 ${inline ? "mx-auto" : "ml-auto"}`}>
            {tabs.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => (setTab(id), setError(""))} className={`press rounded-full px-3 py-1 text-xs font-semibold transition-colors ${tab === id ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"}`}>{label}</button>
            ))}
          </div>
        </div>
      </header>

      {tab === "profile" && (
        <div className="flex min-h-0 flex-1 flex-col">
          {linked && !switching ? (
            <>
              <div className="mx-6 mt-4 flex items-center gap-3 rounded-2xl bg-ink/[0.04] p-3 ring-1 ring-ink/[0.08]">
                {sp.photo ? <img src={sp.photo} alt="" referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-full object-cover" /> : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#1ed760]/20 font-bold text-[#1ed760]">{[...(sp.name ?? "S")][0]?.toUpperCase()}</span>}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{sp.name}</div>
                  <div className="truncate text-xs text-muted">{t("dialogs.spHandlePublic", { id: sp.id ?? "" })}</div>
                </div>
                <button onClick={() => setSwitching(true)} className={quiet}>{t("common.switch")}</button>
                <button onClick={() => (disconnect(), setLists(undefined))} className={quiet}>{t("common.disconnect")}</button>
              </div>
              {lists ? (
                lists.length > 0 ? (
                  <ul className="mt-3 min-h-0 flex-1 overflow-y-auto px-4">
                    <li className="flex items-baseline px-2 pt-2 pb-1">
                      <span className="text-sm font-semibold text-muted">{t("dialogs.spPublicCount", { count: fmtNumber(lists.length) })}</span>
                      <button onClick={allLists} className="ml-auto text-sm font-semibold text-accent">{lists.every((p) => !off.has(p.id)) ? t("common.selectNone") : t("common.selectAll")}</button>
                    </li>
                    {lists.map((p) => {
                      const n = (p.items ?? p.tracks)?.total;
                      return (
                        <li key={p.id}>
                          <label className="flex h-14 items-center gap-3 rounded-xl px-2 hover:bg-ink/[0.05]">
                            {p.images?.[0]?.url ? <img src={p.images[0].url} alt="" loading="lazy" className="size-10 shrink-0 rounded-md object-cover" /> : <span className="size-10 shrink-0 rounded-md ring-1 ring-ink/10" />}
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold">{p.name}</div>
                              <div className="truncate text-sm text-muted">{[n !== undefined && tc("song", n), p.owner?.display_name && p.owner.display_name !== sp.name && t("dialogs.spByOwner", { owner: p.owner.display_name }), mine.has(p.name) && t("dialogs.spAlreadyImported")].filter(Boolean).join(" · ")}</div>
                            </div>
                            <input type="checkbox" checked={!off.has(p.id)} onChange={() => tick(p.id)} className="size-4 shrink-0 accent-accent" />
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="px-6 py-7 text-center">
                    <p className="text-sm font-semibold">{t("dialogs.spNoPublicTitle")}</p>
                    <p className="mt-1 text-xs text-muted">{t("dialogs.spNoPublicSub")}</p>
                    <div className="mt-4 flex justify-center gap-2">
                      <button onClick={() => setTab("paste")} className="press rounded-full bg-ink/[0.07] px-3.5 py-1.5 text-xs font-semibold hover:bg-ink/[0.12]">{t("dialogs.spTabPaste")}</button>
                      <button onClick={() => setTab("data")} className="press rounded-full bg-ink/[0.07] px-3.5 py-1.5 text-xs font-semibold hover:bg-ink/[0.12]">{t("dialogs.spTabData")}</button>
                    </div>
                  </div>
                )
              ) : (
                !error && <Loader size={20} className="mx-auto my-8 text-muted" />
              )}
            </>
          ) : (
            <div className="px-6 pt-4 pb-2">
              <p className="text-sm text-muted">{t("dialogs.spConnectProfileSub")}</p>
              <div className="mt-4 flex gap-2">
                <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-ink/[0.06] px-3.5 focus-within:ring-2 focus-within:ring-accent">
                  <UserRound size={16} className="shrink-0 text-muted" />
                  <input autoFocus value={profileInput} onChange={(e) => setProfileInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && linkProfile()} placeholder="https://open.spotify.com/user/…" aria-label={t("dialogs.spProfileInputAria")} autoComplete="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
                </label>
                <button disabled={!profileInput.trim() || busy} onClick={linkProfile} className={`${btn} h-11 bg-[#1ed760] text-black disabled:opacity-50`}>{busy ? t("common.loadingEllipsis") : t("social.connect")}</button>
              </div>
              <p className="mt-2.5 text-xs text-muted">{t("dialogs.spCopyProfileBefore")}<strong className="font-semibold text-ink/80">{t("dialogs.spCopyProfileBold")}</strong>{t("dialogs.spCopyProfileAfter")}</p>
              {switching && <button onClick={() => setSwitching(false)} className="mt-2 text-xs font-semibold text-accent hover:underline">{t("dialogs.spBackTo", { name: sp.name ?? "" })}</button>}
              <div className="mt-4 rounded-xl bg-ink/[0.03] px-3.5 py-2.5 text-xs text-muted">{t("dialogs.spWantPart1")}<strong className="font-semibold text-ink/80">{t("welcome.likedSongs")}</strong>{t("dialogs.spWantPart2")}<strong className="font-semibold text-ink/80">{t("dialogs.spPrivatePlaylists")}</strong>{t("dialogs.spSwitchTo")}<button onClick={() => setTab("paste")} className="font-semibold text-ink hover:underline">{t("dialogs.spTabPaste")}</button>{t("dialogs.spWantPart2")}<button onClick={() => setTab("data")} className="font-semibold text-ink hover:underline">{t("dialogs.spTabData")}</button>{t("dialogs.spEndDot")}</div>
            </div>
          )}
        </div>
      )}

      {tab === "paste" && (
        <div className="px-6 pt-4 pb-2">
          <p className="text-sm text-muted">{t("dialogs.spPasteStep1Before")}<strong className="font-semibold text-ink">{copyShortcut}</strong>{t("dialogs.spEndDot")}<br />{t("dialogs.spPasteStep2")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-ink/[0.06] p-1">
              <button type="button" onClick={() => setPasteDest("liked")} className={`press rounded-full px-3 py-1 text-xs font-semibold transition-colors ${pasteDest === "liked" ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"}`}>{t("welcome.likedSongs")}</button>
              <button type="button" onClick={() => setPasteDest("playlist")} className={`press rounded-full px-3 py-1 text-xs font-semibold transition-colors ${pasteDest === "playlist" ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"}`}>{t("app.newPlaylist")}</button>
            </div>
            {pasteDest === "playlist" && <input value={pasteName} onChange={(e) => setPasteName(e.target.value)} placeholder={t("dialogs.spOptionalName")} aria-label={t("dialogs.spPlaylistNameAria")} className="h-8 min-w-0 flex-1 rounded-full bg-ink/[0.06] px-3.5 text-xs outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />}
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} onClick={() => void pasteFromClipboard()} className={`${btn} flex-1 justify-center bg-[#1ed760] text-black disabled:opacity-50`}><ClipboardPaste size={15} />{busy ? t("common.importing") : t("dialogs.spPasteClipboard")}</button>
          </div>
          <textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} onPaste={(e) => { const txt = e.clipboardData.getData("text"); if (txt) (e.preventDefault(), setPasteText(txt), void handlePaste(txt)); }} placeholder={t("dialogs.spPasteBoxPlaceholder", { shortcut: pasteShortcut })} rows={3} aria-label={t("dialogs.spPasteAria")} className="mt-3 w-full resize-none rounded-xl bg-ink/[0.05] p-3 text-xs outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />
          {pasteInfo && <p className="mt-2 text-xs font-semibold text-[#1ed760]">{pasteInfo}</p>}
        </div>
      )}

      {tab === "data" && (
        <div className="px-6 pt-4 pb-2">
          <p className="text-sm text-muted">{t("dialogs.spDataSub")}</p>
          <button type="button" disabled={busy} onClick={() => void pickData()} className="press mt-4 flex w-full items-center gap-3.5 rounded-2xl bg-ink/[0.05] p-4 text-left transition-colors hover:bg-ink/[0.08] disabled:opacity-50">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#1ed760]/15 text-[#1ed760]"><FileJson size={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{busy ? t("dialogs.spImportingData") : t("dialogs.spChooseData")}</span>
              <span className="block truncate text-xs text-muted">Playlist1.json, YourLibrary.json, StreamingHistory, or my_spotify_data.zip</span>
            </span>
          </button>
          <p className="mt-3 text-xs text-muted">{t("dialogs.spNoExportYet")}<button type="button" onClick={() => openLink("https://www.spotify.com/account/privacy/")} className="font-semibold text-ink hover:underline">{t("dialogs.spRequestDataLink")}</button>{t("dialogs.spAccountPrivacy")}</p>
          <input ref={spFile} type="file" accept=".json,.zip,application/json,application/zip" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void (setBusy(true), importSpotifyData(fs).catch(sayErr).finally(() => setBusy(false))); e.target.value = ""; }} />
        </div>
      )}

      {error && <p className="px-6 pt-3 text-sm text-[#ff375f]">{error}</p>}

      {!inline && (
        <details className="mx-6 mt-3 rounded-xl bg-ink/[0.03] px-3.5 py-2 text-xs text-muted">
          <summary className="cursor-pointer font-semibold select-none hover:text-ink">{t("dialogs.spDevTitle")}</summary>
          <p className="mt-1.5 leading-relaxed">{t("dialogs.spDevBody")}</p>
          <div className="mt-2 flex gap-2 pb-1">
            <input value={cid} onChange={(e) => setCid(e.target.value)} placeholder={t("dialogs.spClientIdPlaceholder")} aria-label={t("dialogs.spClientIdAria")} spellCheck={false} className="h-8 min-w-0 flex-1 rounded-lg bg-ink/[0.06] px-2.5 text-xs text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />
            <button type="button" disabled={busy} onClick={devSignIn} className="press h-8 shrink-0 rounded-lg bg-ink/[0.09] px-3 text-xs font-semibold text-ink hover:bg-ink/[0.15] disabled:opacity-50">{busy ? t("dialogs.spWaiting") : t("dialogs.spDevSignIn")}</button>
          </div>
        </details>
      )}

      <footer className="flex items-center gap-2 px-6 py-4">
        <div className="ml-auto flex gap-2">
          <button onClick={close} className={quiet}>{tab === "profile" && linked && !switching && picked.length ? t("common.cancel") : t("common.done")}</button>
          {tab === "profile" && linked && !switching && (lists?.length ?? 0) > 0 && <button disabled={!picked.length || busy} onClick={runPublicImport} className={solid}>{picked.length ? t("welcome.importCount", { count: tc("playlist", picked.length) }) : t("common.import")}</button>}
        </div>
      </footer>
    </>
  );
  return inline ? <div className="flex w-full max-w-xl flex-col rounded-2xl bg-ink/[0.05] text-left">{body}</div> : <Modal label={t("dialogs.spImportTitle")} onClose={closeDialog} className="flex max-h-[86vh] w-[min(520px,94vw)] flex-col">{body}</Modal>;
}

function SpotifyOAuthImport({ inline }: { inline?: (job?: ReturnType<typeof importSpotify>) => void }) {
  const t = useT();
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
        {!inline && <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.spImportTitle")}</h2>}
        {!(inline && choose) && <p className="text-sm text-muted">{name ? inline ? t("dialogs.spSignedInClick", { name }) : t("dialogs.spSignedInUntick", { name }) : t("dialogs.spOAuthIntro")}</p>}
      </header>
      {inline && choose && <button onClick={() => setChoose(false)} className="mx-auto -mt-1 flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink">{t("dialogs.spDoneChoosing")}<ChevronDown size={15} className="rotate-180" /></button>}
      {lib ? (
        <ul className={`mt-3 overflow-y-auto px-4 ${inline ? (choose ? "max-h-[52vh] [mask-image:linear-gradient(transparent,black_20px,black_calc(100%-56px),transparent)] pb-10" : "") : "min-h-0 flex-1"}`}>
          {inline ? (
            !choose && <li className="pb-2">
              <ul className="flex justify-center gap-3 pt-2">
                {big(LIKED, GLYPHS.liked, t("welcome.likedSongs"), 0, { id: "liked", detail: tc("song", lib.liked) })}
                {lib.playlists.length > 0 && big(tint("d"), GLYPHS.playlists, t("app.playlists"), 1, { id: "playlists", detail: picked.length === lib.playlists.length ? tc("playlist", picked.length) : t("dialogs.spPickedOfTotal", { picked: fmtNumber(picked.length), total: fmtNumber(lib.playlists.length) }), sel: picked.length > 0, flip: allLists })}
                {big(tint("b"), GLYPHS.albums, t("app.albums"), 2, { id: "albums", detail: tc("album", lib.albums) })}
                {big(tint("c"), GLYPHS.artists, t("app.artists"), 3, { id: "artists", detail: lib.artists === undefined ? t("dialogs.spSpotifyAsksFirst") : tc("artist", lib.artists) })}
                {big(tint("a"), GLYPHS.recent, t("dialogs.spRecentPlays"), 4, { id: "recent", detail: history ? t("dialogs.spLast50") : t("dialogs.spHistoryOff") })}
              </ul>
              {lib.playlists.length > 0 && <button onClick={() => setChoose(!choose)} className="mx-auto mt-4 flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink">{choose ? t("dialogs.spDoneChoosing") : t("dialogs.spChoosePlaylists")}<ChevronDown size={15} className={`transition-transform duration-200 ${choose ? "rotate-180" : ""}`} /></button>}
            </li>
          ) : (
            <>
              {row("liked", tile(LIKED, <Heart size={16} className="fill-white" />), t("welcome.likedSongs"), tc("song", lib.liked))}
              {row("albums", tile(tint("b"), <Disc3 size={18} />), t("app.albums"), tc("album", lib.albums))}
              {row("artists", tile(tint("c"), <UserCheck size={18} />), t("app.artists"), lib.artists === undefined ? t("dialogs.spSpotifyAsksFirst") : tc("artist", lib.artists))}
              {row("recent", tile(tint("a"), <HistoryIcon size={18} />), t("dialogs.spRecentPlays"), history ? t("dialogs.spRecentDetail") : t("dialogs.spHistoryOffSettings"))}
            </>
          )}
          {lib.playlists.length > 0 && (!inline || choose) && (
            <li className="flex items-baseline px-2 pt-4 pb-1">
              <span className="text-sm font-semibold text-muted">{t("app.playlists")}</span>
              <button onClick={allLists} className="ml-auto text-sm font-semibold text-accent">
                {lib.playlists.every((p) => !off.has(p.id)) ? t("common.selectNone") : t("common.selectAll")}
              </button>
            </li>
          )}
          {(!inline || choose) && lib.playlists.map((p) => {
            const n = (p.items ?? p.tracks)?.total;
            return row(p.id, <img src={p.images?.[0]?.url} alt="" loading="lazy" className="size-10 shrink-0 rounded-md object-cover" />, p.name, [n !== undefined && tc("song", n), p.owner?.display_name !== name && p.owner?.display_name && t("dialogs.spByOwner", { owner: p.owner.display_name }), mine.has(p.name) && t("dialogs.spAlreadyImported")].filter(Boolean).join(" · "));
          })}
        </ul>
      ) : (
        name && !error && <Loader size={20} className="mx-auto my-8 text-muted" />
      )}
      {error && <p className="px-6 pt-3 text-sm text-[#ff375f]">{error}</p>}
      <footer className="flex items-center gap-2 px-6 py-4">
        {name && <button onClick={() => (disconnect(), setLib(undefined))} className={quiet}>{t("dialogs.spSignOut")}</button>}
        <div className="ml-auto flex gap-2">
          <button onClick={close} className={quiet}>{t("common.cancel")}</button>
          {name ? <button disabled={!any || busy} onClick={() => void go()} className={solid}>{busy ? t("dialogs.spWaiting") : t("common.import")}</button> : <button disabled={busy} onClick={signIn} className={`${btn} bg-[#1ed760] text-black`}>{busy ? t("dialogs.spWaiting") : t("dialogs.spSignInButton")}</button>}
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
          {([[LIKED, GLYPHS.liked, t("welcome.likedSongs")], [tint("d"), GLYPHS.playlists, t("app.playlists")], [tint("b"), GLYPHS.albums, t("app.albums")], [tint("c"), GLYPHS.artists, t("app.artists")], [tint("a"), GLYPHS.recent, t("dialogs.spRecentPlays")]] as const).map(([bg, glyph, label], i) => big(bg, glyph, label, i))}
        </ul>
        <button disabled={busy} onClick={signIn} className="press flex h-12 items-center rounded-full bg-[#1ed760] px-7 font-semibold text-black disabled:opacity-50">{busy ? t("dialogs.spWaiting") : t("dialogs.spSignInButton")}</button>
        {error ? <p className="text-sm text-[#ff375f]">{error}</p> : <p className="text-sm text-muted">{t("dialogs.spNothingChanges")}</p>}
      </div>
    );
  return inline ? <div className="flex w-full max-w-xl flex-col rounded-2xl bg-ink/[0.05] text-left">{body}</div> : <Modal label={t("dialogs.spImportTitle")} onClose={closeDialog} className="flex max-h-[86vh] w-[min(520px,94vw)] flex-col">{body}</Modal>;
}
// Sending a playlist, or your likes, to Spotify (Mixtape §15): every song is looked up and you review the plan
// first. Sure matches come ticked; unsure ones unticked, with the other results a click away; songs Spotify
// doesn't have are listed at the end. A playlist becomes one new private playlist there.
function SpotifyExport({ id }: { id?: string }) {
  const t = useT();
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
      notify({ text: playlist ? tr("dialogs.spSentPlaylist", { name: name.trim() || playlist.name }) : tr("dialogs.spAddedLikes"), detail: tc("song", sent.length), thumb: sent[0]?.thumb, action: link ? { label: tr("dialogs.spOpenInSpotify"), run: () => openLink(link) } : undefined });
    } catch (e) { say(e) } finally { setBusy(false) }
  };
  const artistsOf = (trk: Track) => trk.artists.map((a) => a.name).join(", ");
  const row = (m: Match, i: number) => {
    const hit = m.hits[chose[i] ?? 0], other = songOf(hit) !== songOf(m.t);
    return (
      <li key={i}>
        <label className="flex h-14 items-center gap-3 rounded-xl px-2 hover:bg-ink/[0.05]">
          <img src={art(m.t.thumb, 80)} alt="" loading="lazy" className="size-10 shrink-0 rounded-md bg-disc object-cover" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{m.t.title}</div>
            <div className="truncate text-sm text-muted">{other ? `→ ${hit.title} · ${artistsOf(hit)}` : artistsOf(m.t)}{!m.sure && chose[i] === undefined && t("dialogs.spCheckThisOne")}</div>
          </div>
          {m.hits.length > 1 && <button type="button" aria-label={t("dialogs.spOtherMatches")} onClick={(e) => (e.preventDefault(), pick(m.hits.map((h, n) => ({ text: `${h.title} · ${artistsOf(h)} · ${h.duration}`, checked: (chose[i] ?? 0) === n, action: () => (setChose((c) => ({ ...c, [i]: n })), setOff((o) => new Set([...o].filter((x) => x !== i)))) })), e.currentTarget, true))} className="press grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/[0.07] hover:text-ink"><Ellipsis size={16} /></button>}
          <input type="checkbox" checked={!off.has(i)} onChange={() => tick(i)} className="size-4 shrink-0 accent-accent" />
        </label>
      </li>
    );
  };
  const ready = signedIn && canWrite();
  return (
    <Modal label={t("dialogs.spSendTitle")} onClose={closeDialog} className="flex max-h-[86vh] w-[min(520px,94vw)] flex-col">
      <header className="px-6 pt-5">
        <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{playlist ? t("dialogs.spSendTitle") : t("dialogs.spAddLikesTitle")}</h2>
        <p className="text-sm text-muted">{!ready ? t("dialogs.spWriteExplain") : !list ? t("dialogs.spLookingUp", { done: fmtNumber(done), total: fmtNumber(songs.length) }) : found.length ? t("dialogs.spUntickSend") : ""}</p>
      </header>
      {list && playlist && found.length > 0 && <input value={name} onChange={(e) => setName(e.target.value)} aria-label={t("dialogs.spPlaylistNameAria")} placeholder={playlist.name} className="mx-6 mt-3 h-10 rounded-xl bg-ink/[0.06] px-3 font-semibold outline-none focus:ring-2 focus:ring-accent" />}
      {list && (found.length || gone.length ? (
        <ul className="mt-3 min-h-0 flex-1 overflow-y-auto px-4">
          {found.map(({ m, i }) => row(m, i))}
          {gone.length > 0 && <li className="px-2 pt-4 pb-1 text-sm font-semibold text-muted">{t("dialogs.spNotOnSpotify")}</li>}
          {gone.map((m, i) => (
            <li key={`gone${i}`} className="flex h-14 items-center gap-3 px-2 opacity-55">
              <img src={art(m.t.thumb, 80)} alt="" loading="lazy" className="size-10 shrink-0 rounded-md bg-disc object-cover" />
              <div className="min-w-0 flex-1"><div className="truncate font-semibold">{m.t.title}</div><div className="truncate text-sm text-muted">{artistsOf(m.t)}</div></div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-6 pt-6 pb-2 text-center"><div className="font-semibold">{t("dialogs.spNothingToAdd")}</div><p className="text-sm text-muted">{playlist ? t("dialogs.spPlaylistEmpty") : t("dialogs.spAllLikesInSpotify")}</p></div>
      ))}
      {error && <p className="px-6 pt-3 text-sm text-[#ff375f]">{error}</p>}
      <footer className="flex items-center justify-end gap-2 px-6 py-4">
        <button onClick={closeDialog} className={quiet}>{list && !found.length ? t("common.done") : t("common.cancel")}</button>
        {!ready ? <button disabled={busy} onClick={allow} className={`${btn} bg-[#1ed760] text-black`}>{busy ? t("dialogs.spWaiting") : signedIn ? t("dialogs.spAllowOnSpotify") : t("dialogs.spSignInButton")}</button>
          : found.length > 0 && <button disabled={busy || !sent.length} onClick={() => void go()} className={solid}>{busy ? t("social.sendingEllipsis") : playlist ? t("dialogs.spCreatePlaylist") : t("dialogs.spAddCount", { songs: tc("song", sent.length) })}</button>}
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
export const review = (ts: Track[]) => ts.length && useStore.setState({ dialog: { kind: "songs", paths: ts.map((t) => t.file!), again: true } });
const EMPTY_EDIT: SongEdit = { title: "", artist: "", feat: "", album: "", year: "", genre: "" };
function SongImport({ d }: { d: Extract<Dialog, { kind: "songs" }> }) {
  const t = useT();
  const files = useLocal((s) => s.files);
  const [at, setAt] = useState(0);
  const pickCover = useRef<HTMLInputElement>(null);
  const touched = useRef(new Set<keyof SongEdit>()); // what you've changed; the lookup leaves those alone
  const coverPicked = (f: Blob) => void coverFrom(f).then((cover) => (touched.current.add("cover"), setEdit((x) => ({ ...x, cover }))), report);
  const path = d.paths[at];
  const file = files[path];
  const saved = d.editing ? useLocal.getState().edits[path] : undefined;
  const [edit, setEdit] = useState<SongEdit>(() => saved ?? (file ? guessTags(file) : EMPTY_EDIT));
  const [found, setFound] = useState<Awaited<ReturnType<typeof lookUp>> | null>(null);
  // Lookups by file, so the next song's is already under way (or done) by the time you get to it.
  const asked = useRef(new Map<string, ReturnType<typeof lookUp>>());
  const ask = (p: string) => {
    const cur = asked.current.get(p);
    if (cur) return cur;
    const f = useLocal.getState().files[p];
    const req = f ? identify(p, guessTags(f)) : Promise.resolve(undefined);
    return asked.current.set(p, req).get(p)!;
  };
  // What was found fills in everything you haven't changed here; a song moved on from drops its answer.
  const stop = useRef<() => void>(undefined);
  const look = () => {
    let live = true;
    setFound(null), stop.current?.(), (stop.current = () => void (live = false));
    ask(path).then(
      (f) => {
        if (!live) return;
        setFound(f);
        const cur = useLocal.getState().files[path];
        if (f)
          setEdit((e) => {
            const mine = Object.fromEntries([...touched.current].map((k) => [k, e[k]]));
            return { ...f.edit, cover: cur?.cover ? undefined : f.edit.cover, ...mine };
          });
      },
      () => live && setFound(undefined),
    );
  };
  useEffect(() => {
    const cur = useLocal.getState().files[path];
    if (!cur) return void closeDialog();
    const own = saved ?? guessTags(cur);
    setEdit(own), touched.current.clear();
    if (saved) return setFound(undefined);
    if (d.paths[at + 1]) void ask(d.paths[at + 1]).catch(() => {});
    look();
    return () => stop.current?.();
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every song is looked up as the sheet opens, three at a time, so each is ready by the time you get to it.
  useEffect(() => {
    if (d.editing) return;
    let i = 0, active = true;
    const run = (): unknown => active && d.paths[i] && ask(d.paths[i++]).then(run, run);
    for (let k = 0; k < 3; k++) run();
    return () => void (active = false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Edit Song Info shows what you saved; this looks the file up afresh, from its own tags and sound.
  const again = () => (asked.current.delete(path), look());
  const next = (save: boolean) => {
    // The ISRC is of the song as heard; retitled, it may be another.
    const from = found?.edit ?? saved, same = from && edit.title === from.title && edit.artist === from.artist;
    if (save) useLocal.setState((s) => ({ edits: { ...s.edits, [path]: { ...edit, ...(!same && { isrc: undefined, albumId: undefined }) } } }));
    // Now another song: its YouTube match (for radio) and lyrics are found again as that.
    if (save && saved && file && (edit.title !== saved.title || edit.artist !== saved.artist || edit.feat !== saved.feat || edit.speed !== saved.speed)) findAgain([`file:${path}`]), lookAgain(fileTrack(file));
    // Your playlists, likes, the queue and the player keep their own copy of the song, so it changes there too.
    if (save && file) patch(`file:${path}`, { isrc: undefined, albumId: undefined, ...fileTrack(file) });
    if (at < d.paths.length - 1) return setAt(at + 1);
    if (!d.editing && !d.again) addedFiles(d.paths);
    else notify({ text: tr("dialogs.changesSaved"), detail: d.paths.length > 1 ? tc("song", d.paths.length) : edit.title });
    closeDialog();
  };
  if (!file) return null;
  const cover = edit.cover ?? (file.cover && convertFileSrc(file.cover));
  const looking = found === null;
  const rows: [keyof SongEdit, string, string?][] = [["title", t("dialogs.fieldTitle")], ["artist", t("dialogs.fieldArtist")], ["feat", t("dialogs.fieldFeaturing"), t("dialogs.fieldOtherArtists")], ["album", t("dialogs.fieldAlbum")], ["year", t("dialogs.fieldYear")], ["genre", t("dialogs.fieldGenre")]];
  return (
    <Modal label={d.editing ? t("dialogs.editSongInfo") : t("dialogs.reviewSong")} onClose={closeDialog} className="w-[min(600px,94vw)]">
      <header className="flex items-start gap-4 px-6 pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{d.editing ? t("dialogs.editSongInfo") : t("dialogs.reviewSong")}</h2>
          <p className="mt-0.5 text-[14px] text-muted">{d.paths.length > 1 ? t("dialogs.songAtOf", { at: fmtNumber(at + 1), total: fmtNumber(d.paths.length) }) : ""}{d.editing ? t("dialogs.editSongSub") : d.again ? t("dialogs.reviewAgainSub") : t("dialogs.reviewAddSub")}</p>
        </div>
        <button onClick={closeDialog} aria-label={t("common.close")} className="press grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.08] hover:bg-ink/[0.14]">
          <X size={16} />
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto px-6 pt-5 pb-2">
        <div key={path} className="flex animate-enter items-center gap-5">
          <div className="relative size-40 shrink-0 overflow-hidden rounded-xl bg-ink/[0.06] shadow-xl shadow-black/25">
            {cover ? <img key={cover} src={art(cover, 400)} alt="" className="size-full animate-[fade_0.4s] object-cover" /> : <Music size={44} className={`absolute inset-0 m-auto text-muted ${looking ? "animate-pulse" : ""}`} />}
            {/* "" is no cover at all, the file's own included. */}
            {cover && (
              <button onClick={() => (touched.current.add("cover"), setEdit({ ...edit, cover: "" }))} aria-label={t("dialogs.removeCover")} title={t("dialogs.removeCover")} className="press absolute bottom-2 left-2 grid size-9 place-items-center rounded-full bg-red-500 text-white shadow-lg">
                <Trash2 size={16} />
              </button>
            )}
            <button onClick={() => pickImage(pickCover.current, coverPicked)} aria-label={t("dialogs.changeCover")} title={t("dialogs.changeCover")} className="press absolute right-2 bottom-2 grid size-9 place-items-center rounded-full bg-black/60 text-white shadow-lg backdrop-blur">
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
              <div className="line-clamp-2 text-[22px] leading-tight font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{edit.title || t("dialogs.untitled")}</div>
              <div className="mt-1 truncate text-[15px] font-semibold text-accent">{[edit.artist, edit.feat].filter(Boolean).join(", ") || t("dialogs.unknownArtist")}</div>
              {(edit.album || edit.year) && <div className="mt-0.5 truncate text-[14px] text-muted">{[edit.album, edit.year].filter(Boolean).join(" · ")}</div>}
            </div>
            <div className="grid gap-1 text-[13px] text-muted">
              <span className="flex min-w-0 items-center gap-2">
                {looking ? <Loader size={14} /> : <span className={`mx-[3px] size-2 shrink-0 rounded-full ${found ? SOURCE_COLOUR[found.source] : "bg-ink/25"}`} />}
                <span className="truncate">{looking ? t("dialogs.lookingUp") : found ? <><span className="font-semibold text-ink">{found.source}</span> · {found.sure ? t("dialogs.goodMatch") : found.note ? (found.edit.speed ? t("dialogs.editOfOriginal") : t("dialogs.differentLength")) : t("dialogs.bestGuess")}</> : saved ? t("dialogs.yourSavedInfo") : t("dialogs.fromFileNotOnline")}</span>
              </span>
              {!looking && found?.note && <span className="flex min-w-0 items-center gap-2"><Clock3 size={14} className="shrink-0" /><span className="truncate">{found.note}</span></span>}
              {d.editing && !looking && <button onClick={again} className="press flex w-fit items-center gap-2 hover:text-ink"><RefreshCw size={14} className="shrink-0" /> {t("dialogs.lookUpAgain")}</button>}
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]">
          {rows.map(([key, label, hintText]) => (
            <label key={key} className="col-span-2 grid grid-cols-subgrid items-center gap-x-4 px-4 focus-within:bg-ink/[0.03]">
              <span className="text-muted whitespace-nowrap">{label}</span>
              <input value={edit[key] ?? ""} onChange={(e) => (touched.current.add(key), setEdit({ ...edit, [key]: e.target.value }))} placeholder={hintText ?? "—"} spellCheck={false} inputMode={key === "year" ? "numeric" : undefined} className="min-w-0 flex-1 bg-transparent py-3 outline-none placeholder:text-muted/60" />
            </label>
          ))}
          <div className="col-span-2 grid grid-cols-subgrid items-center gap-x-4 px-4 py-3"><span className="text-muted whitespace-nowrap">{t("dialogs.fieldFile")}</span><span className="min-w-0 flex-1 truncate text-muted" title={path}>{path.split(/[\\/]/).pop()}</span></div>
        </div>
      </div>
      <footer className="flex items-center justify-end gap-2 px-6 pt-3 pb-5">
        <button onClick={() => (d.editing ? closeDialog() : next(false))} className="press rounded-full px-5 py-2.5 font-semibold hover:bg-ink/[0.06]">{d.editing ? t("common.cancel") : t("dialogs.skip")}</button>
        <button onClick={() => next(true)} className={`press rounded-full px-6 py-2.5 font-semibold transition-colors duration-300 ${looking ? "bg-ink/[0.07] text-ink" : "bg-accent text-paper"}`}>{d.editing ? t("profile.save") : at < d.paths.length - 1 ? t("dialogs.applyAndNext") : t("dialogs.applyChanges")}</button>
      </footer>
    </Modal>
  );
}
// Edit Song Info for a streamed song: its name and artists everywhere it's kept, and a nameless video's name for
// when it's fetched again (yours, "Untitled" included, is never looked up again). It still plays the same video.
function SongInfo({ t: trk }: { t: Track }) {
  const t = useT();
  const was = trk.artists.map((a) => a.name).join(", ");
  const [edit, setEdit] = useState({ title: trk.title, artist: was, thumb: trk.thumb });
  // The name where the song comes from: YouTube's for the video exactly, invisible characters and all; SoundCloud's read as an import reads it (title and artists).
  const [asking, setAsking] = useState(false), sc = isSoundCloud(trk.id), from = sc ? "SoundCloud" : "YouTube";
  const theirs = () => (setAsking(true), (sc ? scFresh(trk.id).then((f) => setEdit((e) => ({ ...e, title: f.title || e.title, artist: f.artists.map((a) => a.name).join(", ") || e.artist }))) : aboutVideo(trk.id).then((a) => setEdit((e) => ({ ...e, title: a.title || e.title })))).catch(() => notify({ warn: true, text: tr("dialogs.couldntReach", { source: from }) })).finally(() => setAsking(false)));
  const pickCover = useRef<HTMLInputElement>(null), picked = (b: Blob) => coverFrom(b).then((thumb) => setEdit((e) => ({ ...e, thumb })), report);
  const save = () => {
    const title = visible(edit.title) ? edit.title.trim() : edit.title || tr("dialogs.untitled"), names = edit.artist.split(",").map((n) => n.trim()).filter(Boolean);
    const artists = edit.artist === was || !names.length ? trk.artists : names.map((n) => trk.artists.find((a) => a.name === n) ?? { name: n });
    patch(trk.id, { title, artists, ...(edit.thumb !== trk.thumb && { thumb: edit.thumb }) }), sc || nameVideo(trk.id, title), lookAgain({ ...trk, title, artists }), closeDialog(), notify({ text: tr("dialogs.changesSaved"), detail: title });
  };
  return (
    <Modal label={t("dialogs.editSongInfo")} onClose={closeDialog} className="w-[min(520px,94vw)]">
      <header className="flex items-start gap-4 px-6 pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("dialogs.editSongInfo")}</h2>
          <p className="mt-0.5 text-muted">{t("dialogs.onlyMixtapeChangesSource", { source: sc ? "SoundCloud" : t("dialogs.theVideo") })}</p>
        </div>
        <button onClick={closeDialog} aria-label={t("common.close")} className="press grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.08] hover:bg-ink/[0.14]">
          <X size={16} />
        </button>
      </header>
      <form onSubmit={(e) => (e.preventDefault(), save())} className="px-6 pt-5">
        <div className="flex items-center gap-4">
          {/* Click the cover to choose your own. */}
          <button type="button" onClick={() => pickImage(pickCover.current, picked)} aria-label={t("dialogs.changeCover")} title={t("dialogs.changeCover")} className="press group relative size-20 shrink-0 overflow-hidden rounded-lg bg-ink/[0.06] shadow-lg shadow-black/25">
            {edit.thumb && <img src={art(edit.thumb, 200)} alt="" className="size-full object-cover" />}
            <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100"><PencilLine size={18} /></span>
            <input ref={pickCover} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) picked(f); }} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-xl leading-tight font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{edit.title || t("dialogs.untitled")}</div>
            <div className="mt-1 truncate text-lg font-semibold text-accent">{edit.artist || t("dialogs.unknownArtist")}</div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]">
          {([["title", t("dialogs.fieldTitle")], ["artist", t("dialogs.fieldArtist"), t("dialogs.separateArtists")]] as const).map(([key, label, hintText]) => (
            <label key={key} className="col-span-2 grid grid-cols-subgrid items-center gap-x-4 px-4 focus-within:bg-ink/[0.03]">
              <span className="text-muted whitespace-nowrap">{label}</span>
              <input value={edit[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} placeholder={hintText ?? t("dialogs.untitled")} autoFocus={key === "title"} spellCheck={false} className="min-w-0 flex-1 bg-transparent py-3 outline-none placeholder:text-muted/60" />
            </label>
          ))}
        </div>
        <footer className="flex items-center justify-end gap-2 pt-4 pb-5">
          <button type="button" onClick={theirs} disabled={asking} className="press mr-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2.5 text-sm font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink disabled:opacity-60">
            {asking ? <Loader size={14} /> : <RotateCcw size={14} />} {t("dialogs.useSourceName", { source: from })}
          </button>
          <button type="button" onClick={closeDialog} className="press rounded-full px-5 py-2.5 font-semibold hover:bg-ink/[0.06]">{t("common.cancel")}</button>
          <button className="press rounded-full bg-accent px-6 py-2.5 font-semibold text-paper">{t("profile.save")}</button>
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
  const t = useT();
  const [text, setText] = useState(d.text);
  const area = useRef<HTMLTextAreaElement>(null);
  const mine = useMine((s) => s.songs[d.key]);
  // Lyrics not fetched yet (a song you haven't opened) come in here when they land, unless you've started typing.
  const found = useLyrics(d.text ? undefined : d.track);
  useEffect(() => void (found.value && setText((was) => was || asText(lyricsNow(d.track!, true)!))), [found.value]);
  const playing = useStore((s) => !!d.track && !!s.queue[s.index] && sameSong(s.queue[s.index], d.track));
  const [view, setView] = useState<"text" | "sections">("text");
  const [share, setShare] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const signedIn = useAccount((s) => !!s.user);
  const parsed = fromMine({ title: "", artist: "", text, at: 0 });
  const video = d.track ? remixId(d.track) : undefined;
  const save = () => {
    if (share && video && signedIn && parsed.synced) void shareRemix(video, parsed.lines, d.track!.title);
    saveMine(d.key, d, text), closeDialog(), notify({ text: tr("dialogs.lyricsSaved") });
  };
  const sync = async () => {
    setSyncing(true);
    const lines = await autoSync(d.track!, parsed.lines).catch((e) => {
      console.warn("[autoSync]", e);
      return undefined;
    });
    setSyncing(false);
    if (lines) setText(asText({ lines, synced: true, source: "you" }));
    else notify({ text: tr("dialogs.autoSyncFailed") });
  };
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
    <Modal label={t("np.editLyrics")} onClose={closeDialog} className="h-[min(640px,86vh)] w-[min(620px,92vw)]">
      <header className="flex items-start gap-3 px-6 pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("np.editLyrics")}</h2>
          <p className="truncate text-sm text-muted">{d.title} · {d.artist}</p>
        </div>
        <div role="radiogroup" aria-label={t("dialogs.lyricsView")} className="flex shrink-0 gap-1.5">
          {(["text", "sections"] as const).map((v) => (
            <button key={v} role="radio" aria-checked={view === v} onClick={() => setView(v)} className={`press h-8 rounded-full px-3.5 text-sm font-semibold transition-colors ${view === v ? "bg-ink text-paper" : "bg-ink/[0.07] hover:bg-ink/[0.12]"}`}>
              {t(v === "text" ? "dialogs.lyricsText" : "dialogs.lyricsSections")}
            </button>
          ))}
        </div>
        {found.loading && <span className="mt-0.5 inline-flex shrink-0 animate-enter items-center gap-1.5 rounded-full bg-accent-vivid [animation-delay:0.8s] px-3 py-1 text-sm font-semibold text-white shadow-sm"><Loader size={14} className="" /> {t("dialogs.findingLyrics")}</span>}
      </header>
      {view === "sections" ? <Sections text={text} onChange={setText} /> : <textarea
        ref={area}
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          const k = e.metaKey || e.ctrlKey;
          if (k && e.key === "Enter" && playing) e.preventDefault(), stampLine();
          else if (k && e.key.toLowerCase() === "s") e.preventDefault(), save();
        }}
        aria-label={t("settings.pane.lyrics")}
        spellCheck={false}
        placeholder={found.loading ? "" : t("dialogs.lyricsPlaceholder")}
        className="mx-6 mt-4 min-h-0 flex-1 resize-none rounded-xl bg-ink/[0.05] p-4 font-mono text-[13px] leading-relaxed outline-none select-text placeholder:font-sans placeholder:text-sm placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent"
      />}
      <footer className="flex flex-wrap items-center gap-2 px-6 py-4">
        {view === "sections" && d.track && (
          <button onClick={sync} disabled={syncing} className={quiet}>{syncing ? <Loader size={15} className="" /> : <AudioLines size={15} />} {t(syncing ? "dialogs.autoSyncing" : "dialogs.autoSync")}</button>
        )}
        {video && signedIn && parsed.synced && (
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="accent-accent" /> {t("dialogs.shareRemix")}
          </label>
        )}
        {view === "text" && playing && (
          <button onClick={stampLine} title={t("dialogs.stampLineTitle", { shortcut: `${mod}↩` })} className={quiet}>
            {t("dialogs.stampLine")} <kbd className="font-sans text-xs text-muted">{mod}↩</kbd>
          </button>
        )}
        {mine && <button onClick={() => (removeMine(d.key), closeDialog())} className={quiet}>{t("dialogs.removeMyLyrics")}</button>}
        <div className="ml-auto flex gap-2">
          <button onClick={closeDialog} className={quiet}>{t("common.cancel")}</button>
          <button onClick={save} className={solid}>{t("profile.save")}</button>
        </div>
      </footer>
    </Modal>
  );
}
// The lyrics as sections to put in the order a remix sings them: moved, repeated or taken out. Synced ones are laid
// out one after another, each keeping the time it had until the next began (Auto-Sync then puts them where the song has them).
function Sections({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const t = useT();
  const l = fromMine({ title: "", artist: "", text, at: 0 });
  const parts = lyricParts(l.lines);
  const [dragging, setDragging] = useState<number>();
  useEffect(() => {
    if (dragging === undefined) return;
    const up = () => setDragging(undefined);
    addEventListener("pointerup", up);
    return () => removeEventListener("pointerup", up);
  }, [dragging]);
  const write = (ps: Part[]) => {
    if (!l.synced) return onChange(ps.map((p) => p.lines.map((x) => x.text).join("\n")).join("\n\n"));
    onChange(asText({ lines: layParts(ps, parts[0].lines[0].time), synced: true, source: "you" }));
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= parts.length || from === to) return;
    const ps = [...parts];
    ps.splice(to, 0, ps.splice(from, 1)[0]);
    write(ps);
  };
  if (!parts.length) return <p className="mx-6 mt-4 flex min-h-0 flex-1 items-center justify-center rounded-xl bg-ink/[0.05] p-6 text-center text-sm text-muted">{t("dialogs.noSections")}</p>;
  return (
    <ol className="mx-6 mt-4 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
      {parts.map((p, k) => (
        <li key={`${k}:${p.id}`} onPointerEnter={() => dragging !== undefined && dragging !== k && (move(dragging, k), setDragging(k))} className={`flex items-start gap-2 rounded-xl bg-ink/[0.05] p-3 transition-colors ${dragging === k ? "bg-ink/[0.1]" : ""}`}>
          <button aria-label={t("dialogs.dragSection")} title={t("dialogs.dragSection")} onPointerDown={(e) => (e.preventDefault(), setDragging(k))} className="mt-0.5 cursor-grab touch-none text-muted active:cursor-grabbing"><GripVertical size={16} /></button>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{t("dialogs.section", { n: p.id + 1 })}{l.synced && <span className="ml-2 font-mono text-xs font-normal text-muted tabular-nums">{lrcTime(p.lines[0].time)}</span>}</p>
            {p.lines.slice(0, 2).map((x, j) => <p key={j} className="truncate text-sm text-muted">{x.text}</p>)}
          </div>
          <div className="flex shrink-0 gap-0.5 text-muted">
            <button aria-label={t("social.moveUp")} title={t("social.moveUp")} disabled={!k} onClick={() => move(k, k - 1)} className="press grid size-7 place-items-center rounded-full hover:bg-ink/[0.08] hover:text-ink disabled:opacity-30"><ChevronUp size={15} /></button>
            <button aria-label={t("social.moveDown")} title={t("social.moveDown")} disabled={k === parts.length - 1} onClick={() => move(k, k + 1)} className="press grid size-7 place-items-center rounded-full hover:bg-ink/[0.08] hover:text-ink disabled:opacity-30"><ChevronDown size={15} /></button>
            <button aria-label={t("profile.duplicate")} title={t("profile.duplicate")} onClick={() => write([...parts.slice(0, k + 1), p, ...parts.slice(k + 1)])} className="press grid size-7 place-items-center rounded-full hover:bg-ink/[0.08] hover:text-ink"><Copy size={14} /></button>
            <button aria-label={t("dialogs.removeSection")} title={t("dialogs.removeSection")} onClick={() => write(parts.filter((_, j) => j !== k))} className="press grid size-7 place-items-center rounded-full hover:bg-ink/[0.08] hover:text-ink"><X size={15} /></button>
          </div>
        </li>
      ))}
    </ol>
  );
}
// A lyric card: up to four lines over one of four backdrops, as an image to save or copy.
const BACKDROPS = ["Artwork", "Colour", "Dark", "Light"] as const;
type Backdrop = (typeof BACKDROPS)[number];
const BACKDROP_KEYS: Record<Backdrop, PlainKey> = { Artwork: "dialogs.backdrop.Artwork", Colour: "dialogs.backdrop.Colour", Dark: "dialogs.backdrop.Dark", Light: "dialogs.backdrop.Light" };
function LyricCard({ d }: { d: Extract<Dialog, { kind: "card" }> }) {
  const t = useT();
  const lyrics = useMemo(() => lyricsNow(d.track), [d.track]);
  const lines = lyrics?.lines ?? [];
  const [pickedLines, setPickedLines] = useState(d.pick);
  const [backdrop, setBackdrop] = useState<Backdrop>("Artwork");
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => void drawCard(canvas.current!, d.track, pickedLines.map((i) => lines[i].text), backdrop), [pickedLines, backdrop]);
  const choose = (i: number) => setPickedLines((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < 4 ? [...p, i].sort((a, b) => a - b) : p));
  const name = `${d.track.title} - ${d.track.artists[0]?.name ?? ""}`.replace(/[\\/:*?"<>|]/g, "");
  const save = () =>
    canvas.current!.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      notify({ text: tr("dialogs.lyricCardSaved"), detail: tr("wrapped.cardSavedDetail") });
    }, "image/png");
  // The blob as a promise keeps the click's permission to write to the clipboard (Safari needs that).
  const copy = () =>
    navigator.clipboard
      .write([new ClipboardItem({ "image/png": new Promise<Blob>((ok, fail) => canvas.current!.toBlob((b) => (b ? ok(b) : fail()), "image/png")) })])
      .then(() => notify({ text: tr("dialogs.lyricCardCopied"), detail: name }), () => notify({ text: tr("wrapped.cardCopyFailed"), detail: tr("wrapped.cardCopyFailedDetail") }));
  return (
    <Modal label={t("np.lyricCard")} onClose={closeDialog} className="h-[min(700px,90vh)] w-[min(940px,94vw)]">
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_min(360px,38vw)] gap-6 overflow-y-auto p-6">
        <div className="flex min-h-0 flex-col">
          <h2 className="text-xl font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("np.lyricCard")}</h2>
          <p className="text-sm text-muted">{t("dialogs.pickFourLines")}</p>
          <ol className="-mx-2 mt-4 min-h-0 flex-1 overflow-y-auto">
            {lines.map((l, i) =>
              l.text ? (
                <li key={i}>
                  <button onClick={() => choose(i)} aria-pressed={pickedLines.includes(i)} disabled={!pickedLines.includes(i) && pickedLines.length >= 4} className={`w-full rounded-lg px-2 py-1.5 text-left font-semibold transition-colors disabled:opacity-40 ${pickedLines.includes(i) ? "bg-accent text-paper" : "hover:bg-ink/[0.05]"}`}>
                    {l.text}
                  </button>
                </li>
              ) : null,
            )}
          </ol>
        </div>
        <div className="flex flex-col items-center gap-4">
          {/* Drawn at 1080 × 1350, shown at the column's width. */}
          <canvas ref={canvas} aria-label={t("dialogs.cardPreview")} className="aspect-[4/5] w-full rounded-xl shadow-xl shadow-black/25" />
          <div role="radiogroup" aria-label={t("dialogs.backdrop")} className="flex flex-wrap justify-center gap-2">
            {BACKDROPS.map((b) => (
              <button key={b} role="radio" aria-checked={backdrop === b} onClick={() => setBackdrop(b)} className={`press h-8 rounded-full px-3.5 text-sm font-semibold transition-colors ${backdrop === b ? "bg-ink text-paper" : "bg-ink/[0.07] hover:bg-ink/[0.12]"}`}>
                {t(BACKDROP_KEYS[b])}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={copy} disabled={!pickedLines.length} className={quiet}><Copy size={15} /> {t("dialogs.copyImage")}</button>
            <button onClick={save} disabled={!pickedLines.length} className={solid}><ImageDown size={16} /> {t("dialogs.saveImage")}</button>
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
export async function drawCard(c: HTMLCanvasElement, t: Track, texts: string[], backdrop: Backdrop) {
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

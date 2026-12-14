import { flushSync } from "react-dom";
import { useSettings, useStore, useLibrary, subscribeAudio, audio, clearQueue, shufflePlay, libraryKey, go, canAlign, playhead, stopped, toggle, open as openView, jump, toggleSheet, useHistory, plays } from "../store";
import { songOf, sameSong } from "../import";
import { useFriends } from "../friends";
import { useAccount, publicProfile, type Snap } from "../account";
import { avatarSrc } from "../avatar";
import { memo, type ReactNode, useState, useEffect, useSyncExternalStore, useRef, type CSSProperties, Fragment, useMemo, useLayoutEffect } from "react";
import { useLyricWork, editBaseQuery, matchLyrics, useLyrics, useMatchedSong, useExtras, type Lyrics, useTiming, songKey, useGenius, BORROWED, nudgeLyrics, lyricsNow, useMine, asText, titleOf, lineNow, type Word, type Group, useLine, type Note, estimateWords, groups, wordProgressInto, lookAgain, isRtl, sampleSpring, springProgress } from "../lyrics";
import { art, searchKind, type Track } from "../yt";
import { Ellipsis, ChevronDown, ChevronLeft, CaseSensitive, Languages, Quote, BookText, PencilLine, Share, Minimize2, Maximize2, BadgeCheck, X, ArrowUpRight, Search as SearchIcon } from "lucide-react";
import { sourceName, sourceView, hasAlbum, goToAlbum, Artists, trackMenu, LikeButton, QueueSongs, Dots, Loader, SongName, Badges, loadArtist, useAsync } from "./core";
import { isDeezer, recording } from "../deezer";
import { artistByName } from "../yt";
import { languageName, BarPanel, TimingPanel, SourcePanel, openLink } from "./settings";
import { useJam } from "../jam";
import { fmtDate, fmtNumber, fmtRelative, tcWord, tLang, useLang, useT, type Lang } from "../i18n";


// A sheet that rises gently from the bottom: Now Playing (the artwork, with lyrics or Up Next beside it), or
// just the lyrics, big, on the artwork's colour. Always mounted so it can fade/glide both ways; transitions,
// not keyframes, so a quick open-close reverses from wherever it is. Its contents go once it's down,
// so a closed sheet costs nothing.
// Lyrics or Up Next beside the song, or neither: the song alone in the middle. Everything glides to its new place (with Reduce Motion, the room fades from one to the other: index.css).
export function setSide(nowSide: "lyrics" | "queue" | "none") {
  const go = () => flushSync(() => useSettings.setState({ nowSide }));
  document.startViewTransition ? document.startViewTransition(go) : go();
}
export function NowPlaying({ controls }: { controls: ReactNode }) {
  const t = useT();
  const sheet = useStore((s) => s.sheet);
  // Which one it was stays while it slides away, so it doesn't change on the way down.
  const [last, setLast] = useState(sheet);
  if (sheet && sheet !== last) setLast(sheet);
  const open = !!sheet;
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setDrawn(false), 420);
    return () => clearTimeout(timer);
  }, [open]);
  const big = (sheet ?? last) === "lyrics";
  const queue = useStore((s) => s.queue);
  const index = useStore((s) => s.index);
  const track = queue[index];
  const upNext = queue.slice(index + 1);
  const source = useStore((s) => s.source), radio = useStore((s) => s.radio), fromName = sourceName(source, queue, useLibrary());
  const side = useSettings((s) => s.nowSide ?? "none"), stage = side === "none";
  const lyrics = useLyrics(track, drawn && (big || side === "lyrics"));
  const extras = useExtras(track, drawn ? lyrics.value : undefined);
  const drift = useSettings((s) => s.lyricsDrift), ns = useSettings((s) => s.look) === "nonchalant"; // Nonchalant: full-screen lyrics keep Now Playing's room (index.css)
  // Loading the next song isn't a pause: the record keeps turning through the change instead of tucking in and out.
  const guest = useJam((s) => s.role === "guest");
  const loading = useStore((s) => s.loading), paused = useSyncExternalStore(subscribeAudio, stopped) && !loading;
  const close = useRef<HTMLButtonElement>(null);
  const playingFrom = fromName && <span className="np-from text-sm font-medium text-white/85">{t("np.playingFrom")}<b className="font-bold text-white">{radio ? t("np.radioOf", { name: fromName }) : fromName}</b></span>;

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
    if (!open || matchMedia("(max-width: 767px), (hover: none)").matches) return setIdle(false), setTopIdle(false);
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
  const rest = `transition-opacity duration-500 ${idle ? "pointer-events-none opacity-0 max-md:pointer-events-auto max-md:opacity-100" : ""}`;
  const topRest = `transition-opacity duration-500 ${topIdle ? "pointer-events-none opacity-0 max-md:pointer-events-auto max-md:opacity-100" : ""}`;
  // Beside the lyrics or Up Next, the song's side can be dragged wider or narrower, as the album pages' cover can; double-click puts it back.
  const width = useSettings((s) => s.nowWidth), [sizing, setSizing] = useState(false), grab = useRef({ x: 0, w: 0 });
  const size = (w?: number) => useSettings.setState({ nowWidth: w && Math.round(Math.min(560, Math.max(300, w))) });
  const drag = (on: boolean) => (setSizing(on), (document.documentElement.style.cursor = on ? "col-resize" : ""), document.documentElement.classList.toggle("resizing", on));
  useEffect(() => () => { document.documentElement.style.cursor = ""; document.documentElement.classList.remove("resizing"); }, []);

  return (
    <div
      inert={!open}
      data-sheet={big ? "lyrics" : "playing"}
      role="dialog"
      aria-modal="true"
      aria-label={big ? t("app.lyrics") : t("app.nowPlaying")}
      className={`fixed inset-0 z-30 overflow-clip ${idle ? "cursor-none [&_*]:cursor-none" : ""} ${big && !ns ? "bg-accent-vivid" : "bg-accent-deep"} ${
        open
          ? "visible opacity-100 [translate:0_0] [transition:opacity_300ms_var(--ease-out),translate_450ms_var(--ease-drawer),background-color_300ms]"
          : "invisible opacity-0 [translate:0_16px] [transition:opacity_220ms_ease-out,translate_220ms_ease-out,visibility_0s_220ms]"
      }`}
    >
      {/* The blurred cover is the room's light; on Now Playing it turns slowly while the song plays, and stops with it. */}
      {drawn && track && <div data-paused={paused || (big && !ns) || !open || !drift || undefined} className={`room absolute inset-0 transition-opacity duration-300 ${big && !ns ? "opacity-0" : "opacity-45"}`}><img src={art(track.thumb, 120)} alt="" className="size-full object-cover blur-3xl saturate-150" /></div>}
      {drawn && big && !ns && <Drift moving={open && drift} />}
      <div className={`absolute inset-0 transition-opacity duration-300 ${big ? "bg-linear-to-b from-black/0 via-black/5 to-black/26" : ns ? "bg-linear-to-t from-black/45 to-black/5" : "bg-linear-to-t from-black/55 via-black/30 to-black/20"}`} />
      {/* Everything on the sheet is white: the palette is remapped rather than restyled. */}
      {!drawn ? null : big ? (
        <div key="lyrics" data-tauri-drag-region className="relative flex h-full animate-enter flex-col pb-24 text-white [--color-accent:white] [--color-ink:white] [--color-muted:rgb(255_255_255/0.75)]">
          {/* The song and artist are in the player bar under it, so the words have the page to themselves, from the very top: the lyric tools sit in the top row by the close button (it would cover them in a header of their own). */}
          <LyricLines track={track} value={lyrics.value} loading={lyrics.loading} timing={lyrics.timing} translation={extras.translation} romanised={extras.romanised} live={open} size="big" />
          {track && <LyricWork track={track} className="right-6 bottom-28" />}
        </div>
      ) : (
        <div key="playing" data-tauri-drag-region className={`relative flex h-full animate-enter text-white [--color-accent:white] [--color-ink:white] [--color-paper:black] [--color-muted:rgb(255_255_255/0.68)] ${stage ? "items-center justify-center px-16 pt-24 pb-12 max-sm:px-5 max-sm:pt-16 max-sm:pb-8" : "gap-16 px-16 pt-24 pb-14 max-md:gap-0 max-md:px-5 max-md:pt-16 max-md:pb-8"}`}>
          {/* The cover stands over the song and its controls, the record spinning out to its right: alone in the middle of the room, or on the left beside the lyrics or Up Next. */}
          <div data-tauri-drag-region style={!stage && width ? { width: `clamp(300px, ${width}px, calc(100vw - 36rem))` } : undefined} className={`np-stack relative flex min-h-0 w-[min(calc(50vw-6rem),520px)] flex-none flex-col max-sm:w-full max-sm:max-w-[360px] ${stage ? "items-center [--w:min(100%,max(160px,calc(100vh-27rem)))]" : "justify-end [--w:min(62%,40vh)] max-md:hidden"}`}>
            {/* The grip sits in the middle of the gap, the playlist pages' short pill: faint while the pointer moves, brighter under it. */}
            {!stage && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={t("np.resize")}
                title={t("np.resizeTitle")}
                tabIndex={0}
                onPointerDown={(e) => e.button === 0 && (e.preventDefault(), (grab.current = { x: e.clientX, w: e.currentTarget.parentElement!.offsetWidth }), e.currentTarget.setPointerCapture(e.pointerId), drag(true))}
                onPointerMove={(e) => sizing && size(grab.current.w + e.clientX - grab.current.x)}
                onLostPointerCapture={() => drag(false)}
                onDoubleClick={() => size()}
                onKeyDown={(e) => { const by = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (by) size(e.currentTarget.parentElement!.offsetWidth + by), e.preventDefault(); }}
                className={`absolute -inset-y-24 -right-[42px] z-10 w-5 cursor-col-resize outline-none max-md:hidden before:absolute before:top-1/2 before:left-[7.5px] before:h-11 before:w-[5px] before:-translate-y-1/2 before:rounded-full before:bg-white before:transition-opacity hover:before:opacity-55 focus-visible:before:opacity-55 ${sizing ? "before:opacity-55" : `before:opacity-0 ${rest}`}`}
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
                    <button onClick={() => trackMenu(track)} aria-label={t("nonstop.more")} title={t("nonstop.more")} aria-haspopup="menu" className={`press grid size-8 shrink-0 place-items-center rounded-full text-muted [view-transition-name:np-more] hover:text-ink`}><Ellipsis size={22} /></button>
                    <div className="scale-125 [view-transition-name:np-like]"><LikeButton track={track} /></div>
                  </div>
                  <div data-awake className="mt-7 [view-transition-name:np-controls]">{controls}</div>
                </>
              ) : (
                <>
                  <h1 className="text-[clamp(40px,5vw,72px)] leading-[0.95] font-extrabold tracking-[-0.04em]">{t("np.nothingPlaying")}</h1>
                  <Start />
                </>
              )}
            </div>
          </div>
          {/* Lyrics or Up Next, from the top of the room to the bottom: the lyric tools float over where the lines fade in. The player's buttons switch between them. */}
          {!stage && (
            <div data-bare={topIdle || undefined} className="np-panel relative -mt-24 -mb-14 flex min-h-0 min-w-0 flex-1 flex-col max-md:-mt-16 max-md:-mb-8 [view-transition-name:np-panel]">
              {side === "lyrics" ? (
                <>
                  <LyricLines track={track} value={lyrics.value} loading={lyrics.loading} timing={lyrics.timing} translation={extras.translation} romanised={extras.romanised} live={sheet === "playing"} />
                  {track && <LyricWork track={track} className="right-4 bottom-18" />}
                </>
              ) : (
                // Up Next as the Queue pane has it (Next in Queue, Next from its list, Autoplay; drag to reorder), bigger, under a title like the song's.
                <div data-scroller data-up-next aria-label={t("common.upNext")} className="@container/q -mx-3 min-h-0 overflow-y-auto pt-24 pb-14 max-md:pt-16 max-md:pb-8 [mask-image:linear-gradient(to_bottom,transparent_64px,black_96px,black_85%,transparent)]">
                  <div className="flex items-center gap-3 px-3">
                    <h2 className="flex-1 text-[clamp(28px,2.6vw,40px)] leading-none font-extrabold tracking-[-0.035em]">{t("common.upNext")}</h2>
                    {upNext.length > 0 && !guest && <button onClick={clearQueue} className={`${round} w-auto px-3 text-sm font-semibold`}>{t("common.clear")}</button>}
                  </div>
                  <QueueSongs room />
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {/* The top row: the lyric tools beside the close button, and where the queue came from ("Playing from"), centred across
          the window in the top strip above the controls row on desktop, or inline on narrow screens. */}
      <div data-tauri-drag-region className="@container/lyr absolute inset-x-6 top-12 z-10 grid h-9 grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-3 max-md:inset-x-4 max-md:top-[max(0.75rem,var(--sat))]">
        {drawn && !big && playingFrom && <span data-tauri-drag-region className={`absolute bottom-full left-1/2 mb-2.5 max-w-[40vw] -translate-x-1/2 truncate text-center whitespace-nowrap max-md:top-1/2 max-md:bottom-auto max-md:mb-0 max-md:-translate-y-1/2 ${!stage ? "max-md:hidden" : ""} ${topRest}`}>{playingFrom}</span>}
        {drawn && !big && !stage ? (
          <button onClick={() => setSide("none")} aria-label={t("np.backToPlayer")} data-awake-top className={`glass press hidden size-9 shrink-0 place-items-center rounded-full text-white max-md:grid ${topRest}`}>
            <ChevronLeft size={20} strokeWidth={2.4} className="-ml-0.5" />
          </button>
        ) : <span />}
        <span />
        <div className="col-start-3 flex justify-end gap-2">
          {drawn && (big || side === "lyrics") && (
            <div data-awake-top className={`flex ${topRest}`}>
              <LyricBar track={track} lyrics={lyrics.value} extras={extras} full={() => useStore.setState({ sheet: big ? "playing" : "lyrics" })} small={big} />
            </div>
          )}
          <button ref={close} data-sheet-close onClick={() => useStore.setState({ sheet: undefined })} aria-label={t("common.close")} data-awake-top className={`glass press grid size-9 shrink-0 place-items-center rounded-full text-white ${topRest}`}>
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
  const t = useT();
  const liked = useLibrary((s) => s.liked);
  const pill = "press h-10 rounded-full px-5 text-[15px] font-bold";
  return (
    <>
      <p className="mt-3 text-xl text-white/75">{liked.length ? t("np.startLiked") : t("np.startEmpty")}</p>
      <div className="mt-6 flex gap-2">
        {liked.length > 0 && <button onClick={() => shufflePlay(liked, libraryKey("liked"))} className={`${pill} bg-white text-black`}>{t("np.shuffleLiked")}</button>}
        <button onClick={() => (useStore.setState({ sheet: undefined }), go("search"))} className={`${pill} ${liked.length ? "bg-white/15 hover:bg-white/25" : "bg-white text-black"}`}>{t("app.search")}</button>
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
  const t = useT();
  const by = useTiming((s) => (track ? s.songs[songKey(track)] ?? 0 : 0));
  const [timing, setTiming] = useState<DOMRect>(), [from, setFrom] = useState<DOMRect>();
  const words = useSettings((s) => s.lyricsWords), meanings = useSettings((s) => s.lyricsGenius);
  // Genius is looked up either way (once a song), so its button only shows on songs it explains.
  const genius = useGenius(track, lyrics);
  if (!track) return null;
  const groups = [
    [
      failed && (on.translate || on.romanise) && <button key="retry" onClick={retry} title={t("np.translationFailed")} className={`${tb()} text-white/75 hover:text-white`}>{t("common.tryAgain")}</button>,
      can.romanise && <button key="rom" onClick={() => useSettings.setState({ lyricsRomanise: !on.romanise })} aria-pressed={on.romanise} aria-label={t("np.romanise")} title={t("np.romaniseTitle")} className={tb(on.romanise)}>{on.romanise && loading ? <Dots /> : <CaseSensitive size={17} />}<span className={label}>{t("np.romanise")}</span></button>,
      can.translate && <button key="tr" onClick={() => useSettings.setState({ lyricsTranslate: !on.translate })} aria-pressed={on.translate} aria-label={t("np.translate")} title={t("np.translateTo", { language: languageName(to) })} className={tb(on.translate)}>{on.translate && loading ? <Dots /> : <Languages size={15} />}<span className={label}>{t("np.translate")}</span></button>,
      // Its chip is the lines' own bubble: Genius-yellow while they show, grey while they're hidden.
      (genius.about || genius.notes.some(Boolean)) && <button key="gen" data-genius onClick={() => useSettings.setState({ lyricsGenius: !meanings })} aria-pressed={meanings} aria-label={t("np.genius")} title={t("np.geniusTitle")} className={`${tb()} pl-1 ${meanings ? "" : "text-white/60"}`}><span className="spark-chip"><Quote aria-hidden /></span><span className={label}>{t("np.genius")}</span></button>,
    ],
    // Settings → Lyrics → Word by Word, here too, as one button that flips and says which is on: Words lights each word, Lines whole lines. Borrowed lyrics without words (a slowed version whose original has none) can only show lines.
    lyrics?.synced && canAlign && (lyrics.borrowed !== BORROWED || lyrics.lines.some((x) => x.words?.length))
      ? [<button key="words" onClick={() => useSettings.setState({ lyricsWords: !words })} aria-label={t("np.wordByWord")} aria-pressed={words} title={words ? t("np.wordByWord") : t("np.lineByLine")} className={`${tb()} px-2.5`}>{words ? t("np.words") : t("np.lines")}</button>]
      : [],
    lyrics?.synced
      ? [<button key="t" data-lyrics-timing onClick={(e) => setTiming(e.currentTarget.getBoundingClientRect())} aria-label={t("np.lyricsTiming")} title={t("np.lyricsTimingTitle")} className={tb()}>{by ? `${by > 0 ? "+" : ""}${by.toFixed(2)}s` : "0s"}</button>]
      : [],
    [
      <button key="src" onClick={(e) => setFrom(e.currentTarget.getBoundingClientRect())} aria-label={t("np.lyricsSource")} title={t("np.lyricsSource")} className={icon}><BookText size={15} /></button>,
      <button key="edit" onClick={() => editLyrics(track)} aria-label={t("np.editLyrics")} title={t("np.editLyrics")} className={icon}><PencilLine size={15} /></button>,
      lyrics?.lines.some((l) => l.text) && <button key="card" onClick={() => makeCard(track)} aria-label={t("np.lyricCard")} title={t("np.lyricCard")} className={icon}><Share size={15} /></button>,
      // Full screen, the opposite arrows go back to Now Playing.
      full && (small ? <button key="full" onClick={full} aria-label={t("app.nowPlaying")} title={t("app.nowPlaying")} className={icon}><Minimize2 size={15} /></button> : lyrics?.lines.length && <button key="full" onClick={full} aria-label={t("np.fullScreenLyrics")} title={t("np.fullScreenLyrics")} className={icon}><Maximize2 size={15} /></button>),
    ],
  ].map((g) => g.filter(Boolean)).filter((g) => g.length);
  return (
    <>
      <div role="toolbar" data-lyric-tools aria-label={t("np.lyricTools")} className="flex h-9 max-w-full shrink-0 items-center gap-0.5 rounded-full bg-black/25 px-1 text-white backdrop-blur-xl backdrop-saturate-150">
        {groups.map((g, k) => [k > 0 && <span key={`sep${k}`} aria-hidden className="mx-1 h-4 w-px shrink-0 bg-white/20" />, ...g])}
      </div>
      {timing && <BarPanel label={t("np.lyricsTiming")} at={timing} onClose={() => setTiming(undefined)} again={() => nudgeLyrics(track, null)}><TimingPanel track={track} /></BarPanel>}
      {from && <BarPanel label={t("np.lyricsSource")} at={from} onClose={() => setFrom(undefined)}><SourcePanel key={songKey(track)} track={track} lyrics={lyrics} /></BarPanel>}
    </>
  );
}
// The editor opens on your own lyrics, or else the song's current ones (as LRC when synced) to fix.
export function editLyrics(t: Track) {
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
  card: { ol: "text-[22px] leading-[1.18] font-extrabold tracking-[-0.02em]", note: "text-lg", bar: "h-5", pad: "px-4", top: "pt-4", fade: "[mask-image:linear-gradient(to_bottom,transparent,black_14%,black_80%,transparent)]" },
  panel: { ol: "text-[clamp(28px,2.8vw,42px)] leading-[1.16] font-extrabold tracking-[-0.025em]", note: "text-2xl", bar: "h-7", pad: "", top: "pt-36", fade: "[mask-image:linear-gradient(to_bottom,transparent_var(--fade-a),black_var(--fade-b),black_78%,transparent)]" },
};
const LEAD = 0.35;
 // the view moves this early (s), so it lands as the line starts (am-lyrics' look-ahead)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
// How soft a line is, by where it sits from the one in focus (am-lyrics' falloff): the next few barely,
// the rest a little more. Lines farther than ten away go unblurred: past the visible window, and blur costs.
const blurAt = (d: number) => (Math.abs(d) > 10 ? undefined : d === -1 ? 0.022 : d === 1 ? 0.014 : d === 2 ? 0.026 : d === 3 ? 0.038 : 0.052);

function MatchLyricsPicker({ track, ns }: { track: Track; ns: boolean }) {
  const t = useT();
  const matched = useMatchedSong(track);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(() => editBaseQuery(track)?.title ?? titleOf(track));
  const [term, setTerm] = useState(q);
  useEffect(() => {
    const clean = editBaseQuery(track)?.title ?? titleOf(track);
    setQ(clean);
    setTerm(clean);
    setOpen(false);
  }, [track.id]);
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(id);
  }, [q, open]);
  const { data: hits, loading } = useAsync(() => (open && term ? searchKind(term, "song").catch(() => [] as Track[]) : undefined), [open && term]);
  const pill = ns ? "ns-ghost" : "press h-8 rounded-full bg-white/15 px-3.5 text-sm font-semibold text-white/85 hover:bg-white/25 hover:text-white";
  return (
    <div className="flex w-full max-w-md flex-col items-start gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => lookAgain(track)} className={pill}>{t("np.lookAgain")}</button>
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className={pill}>{t("np.matchSong")}</button>
        {matched && (
          <button onClick={() => matchLyrics(track)} className={pill}>{t("np.clearMatch")}</button>
        )}
      </div>
      {open && (
        <div className="grid w-full gap-2 rounded-2xl bg-black/25 p-3 ring-1 ring-white/15 backdrop-blur-md">
          <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5">
            <SearchIcon size={15} className="shrink-0 text-white/60" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setOpen(false))}
              placeholder={t("np.matchSongPlaceholder")}
              aria-label={t("np.matchSongPlaceholder")}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/50"
            />
            {q && <button onClick={() => setQ("")} aria-label={t("common.clear")} className="press text-white/60 hover:text-white"><X size={14} /></button>}
          </div>
          {loading ? (
            <div className="grid gap-1.5 py-1">
              {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-white/10" />)}
            </div>
          ) : hits && hits.length > 0 ? (
            <ul className="grid gap-1">
              {hits.slice(0, 5).map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => (matchLyrics(track, s), setOpen(false))}
                    className="press flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-white/12"
                  >
                    <img src={art(s.thumb, 64)} alt="" className="size-9 shrink-0 rounded bg-white/10 object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">{s.title}</span>
                      <span className="block truncate text-xs text-white/65">{s.artists.map((a) => a.name).join(", ")}</span>
                    </span>
                    {s.duration && <span className="shrink-0 text-xs text-white/55 tabular-nums">{s.duration}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : term ? (
            <p className="px-1 py-2 text-xs text-white/60">{t("core.noSongsFound")}</p>
          ) : null}
        </div>
      )}
    </div>
  );
}
type Words = { words: Word[]; groups: Group[] };
const fmtP = (v: number) => (v <= 0 ? "0" : v >= 1 ? "1" : v.toFixed(4));
// What's being done to this song's lyrics (its sections found, each word timed), in the corner while it runs, with how far
// the song has been heard. Shown after a moment, so a quick step never flashes it.
const WORK = { song: "np.work.song", sections: "np.work.sections", whisper: "np.work.whisper", words: "np.work.words", sync: "np.work.sync" } as const;
function LyricWork({ track, className }: { track: Track; className: string }) {
  const t = useT();
  const { song, step, part } = useLyricWork();
  if (!step || song !== recording(track)) return null;
  const pct = part && part[1] < 1 ? Math.round(part[1] * 100) : undefined;
  return (
    <div className={`pointer-events-none absolute z-10 flex h-8 animate-enter items-center gap-2 rounded-full bg-black/30 pr-3.5 pl-3 text-[13px] font-semibold text-white/85 backdrop-blur-md [animation-delay:600ms] ${className}`}>
      <Loader size={14} className="text-white" />
      {t(part?.[0] === "model" ? "np.work.model" : WORK[step])}
      {pct !== undefined && <span className="text-white/60 tabular-nums">{pct}%</span>}
    </div>
  );
}
// Lyrics that follow the song, moving the way am-lyrics (and Apple Music) does. The line being sung is
// bright and full size, the rest smaller, dimmer and softer the further they are; as the song moves on,
// the lines glide up on springs, each a beat after the last. Words lift as they're sung, the fill wipes
// across them with a soft edge, held words swell and glow letter by letter, and long instrumental
// breaks breathe with three dots. Clicking a line plays from it; scrolling by hand makes every line
// sharp for five seconds. live: on screen. It re-renders only when the line changes; all motion is
// painted straight to the DOM, and lines move on the GPU. The system's Reduce Motion doesn't stop it (it
// looked broken without its motion); Settings → Lyrics has a switch of its own.
const LyricLines = memo(function LyricLines({ track, value, loading, timing, translation, romanised, live, size = "panel" }: { track?: Track; value?: Lyrics | null; loading: boolean; timing: boolean; translation?: Extras["translation"]; romanised?: Extras["romanised"]; live: boolean; size?: keyof typeof SIZES }) {
  const t = useT();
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
  const estimate = wordsOn && (!timing || flip.current.song === track?.id);
  const byWord = wordsOn;

  // The lines around the one being sung, as words: their own timings when they have them (and show their
  // own words, not a romanisation); otherwise spread by the words' lengths.
  const near = useMemo(() => {
    const out = new Map<number, Words>();
    for (const i of synced ? new Set([at - 1, at, ahead]) : []) {
      const line = lines[i];
      if (!line?.text) continue;
      const roman = romanised?.[i];
      const real = !!line.words && !roman && (byWord || !canAlign);
      const words = real ? line.words! : estimate ? estimateWords(lines, i, roman ?? line.text) : undefined;
      // Words that land partway through a line start on the next one, so the line being sung doesn't dim back to them.
      if (words && !(i === at && whole.current === at)) out.set(i, { words, groups: groups(words, real) });
    }
    if (synced && lines[at]?.text && !out.has(at)) whole.current = at;
    return out;
  }, [value, at, ahead, romanised, estimate, byWord]);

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
  }, [live, track?.id, value, ahead, open, still, scrolling, translation, romanised, genius.about]);

  // The line being sung, every frame while playing and again on a pause or seek: the fill, each word's
  // lift, held words' letters, backing vocals, and an instrumental break's dots. Only mutated spans are written.
  useEffect(() => {
    const root = box.current;
    if (!live || !root) return;
    // After a seek back, lines still to come lose the lift they had.
    const keep = Math.max(at, ahead);
    root.querySelectorAll<HTMLElement>(".lw[data-on]").forEach((w) => {
      const l = w.closest<HTMLElement>("[data-line]");
      if (l && +l.dataset.line! > keep) w.removeAttribute("data-on");
    });
    root.querySelectorAll<HTMLElement>(".lc").forEach((c) => {
      const l = c.closest<HTMLElement>("[data-line]");
      if (l && +l.dataset.line! > keep && c.style.transform) (c.style.transform = ""), (c.style.willChange = "");
    });
    const el = root.querySelector<HTMLElement>(`[data-line="${at}"]`);
    if (!el) return;
    const line = lines[at];
    const prepLine = (idx: number) => {
      const node = idx === at ? el : root.querySelector<HTMLElement>(`[data-line="${idx}"]`);
      const set = near.get(idx);
      if (!node || !set) return undefined;
      return {
        idx,
        set,
        syl: [...node.querySelectorAll<HTMLElement>("[data-s]:not([data-c])")].map((x) => ({ el: x, s: +x.dataset.s!, prev: -1 })),
        chars: [...node.querySelectorAll<HTMLElement>("[data-c]")].map((x) => ({ el: x, s: +x.dataset.s!, n: +x.dataset.n!, k: +x.dataset.k!, prev: -1 })),
        lifts: [...node.querySelectorAll<HTMLElement>(".lw[data-g]")].map((x) => ({ el: x, start: set.groups[+x.dataset.g!]?.start ?? 0, on: x.hasAttribute("data-on") })),
        letters: [...node.querySelectorAll<HTMLElement>(".lc")].map((x): LetterItem => ({
          el: x,
          glyph: x.firstElementChild as HTMLElement,
          g: +x.dataset.g!,
          i: +x.dataset.i!,
          n: +x.dataset.w!,
          prevT: "",
          prevG: "",
          active: false,
        })),
        prog: new Float32Array(set.words.length),
      };
    };
    const mainLine = prepLine(at);
    const aheadLine = ahead !== at ? prepLine(ahead) : undefined;
    const paintLine = (lp: NonNullable<typeof mainLine>, now: number) => {
      const p = wordProgressInto(lp.set.words, lines, lp.idx, now, lp.prog);
      for (let idx = 0; idx < lp.syl.length; idx++) {
        const item = lp.syl[idx], v = p[item.s];
        if (Math.abs(v - item.prev) > 0.0005 || ((v === 0 || v === 1) && v !== item.prev)) {
          item.prev = v;
          item.el.style.setProperty("--p", fmtP(v));
        }
      }
      for (let idx = 0; idx < lp.chars.length; idx++) {
        const item = lp.chars[idx], v = clamp01(p[item.s] * item.n - item.k);
        if (Math.abs(v - item.prev) > 0.0005 || ((v === 0 || v === 1) && v !== item.prev)) {
          item.prev = v;
          item.el.style.setProperty("--p", fmtP(v));
        }
      }
      for (let idx = 0; idx < lp.lifts.length; idx++) {
        const item = lp.lifts[idx], on = now >= item.start;
        if (on !== item.on) {
          item.on = on;
          item.el.toggleAttribute("data-on", on);
        }
      }
      if (!still) {
        for (let idx = 0; idx < lp.letters.length; idx++) {
          const item = lp.letters[idx];
          letterFast(item, lp.set.groups[item.g], now);
        }
      }
    };
    const bg = [...el.querySelectorAll<HTMLElement>("[data-b]")].map((x) => ({ el: x, b: +x.dataset.b!, prev: -1 }));
    const prev = lines[at - 1]?.bgWords?.length ? lines[at - 1] : undefined, tailEl = prev && root.querySelector<HTMLElement>(`[data-line="${at - 1}"]`);
    const tail = tailEl ? [...tailEl.querySelectorAll<HTMLElement>("[data-b]")].map((x) => ({ el: x, b: +x.dataset.b!, prev: -1 })) : [];
    const tailEnd = prev ? Math.max(...prev.bgWords!.map((w) => w.end ?? w.time + 1)) : 0;
    let tailOpen = tailEl ? tailEl.hasAttribute("data-tail") : false;
    root.querySelectorAll("[data-tail]").forEach((l) => l !== tailEl && l.removeAttribute("data-tail"));
    const gap = el.classList.contains("lyric-gap") && el.firstElementChild ? (el.firstElementChild as HTMLElement) : undefined;
    const gapDots = gap ? ([...gap.children] as HTMLElement[]) : undefined;
    const bgProg = line?.bgWords ? new Float32Array(line.bgWords.length) : undefined;
    const tailProg = prev?.bgWords ? new Float32Array(prev.bgWords.length) : undefined;
    let frame = 0;
    const paint = () => {
      const now = playhead();
      if (mainLine) paintLine(mainLine, now);
      if (aheadLine && now >= (aheadLine.set.words[0]?.time ?? Infinity)) paintLine(aheadLine, now);
      if (line?.bgWords && bg.length && bgProg) {
        const p = wordProgressInto(line.bgWords, lines, at, now, bgProg);
        for (let idx = 0; idx < bg.length; idx++) {
          const item = bg[idx], v = p[item.b];
          if (Math.abs(v - item.prev) > 0.0005 || ((v === 0 || v === 1) && v !== item.prev)) {
            item.prev = v;
            item.el.style.setProperty("--p", fmtP(v));
          }
        }
      }
      // The last line's backing vocals often run on into this one: they stay open and keep lighting till sung.
      if (prev && tailEl && tailProg) {
        const p = wordProgressInto(prev.bgWords!, lines, at - 1, now, tailProg);
        for (let idx = 0; idx < tail.length; idx++) {
          const item = tail[idx], v = p[item.b];
          if (Math.abs(v - item.prev) > 0.0005 || ((v === 0 || v === 1) && v !== item.prev)) {
            item.prev = v;
            item.el.style.setProperty("--p", fmtP(v));
          }
        }
        const wantTail = now < tailEnd;
        if (wantTail !== tailOpen) {
          tailOpen = wantTail;
          tailEl.toggleAttribute("data-tail", wantTail);
          cascade(root, null, at, motion.current, true, still);
        }
      }
      if (gap && gapDots) breathe(gap, gapDots, line.time, lines[at + 1].time, now, still);
      frame = stopped() ? 0 : requestAnimationFrame(paint);
    };
    paint();
    const wake = () => { if (!frame) paint(); };
    const off = subscribeAudio(wake);
    // Held words left mid-swell (a seek, or the line moving on) come to rest, raised and unlit.
    return () => {
      off();
      cancelAnimationFrame(frame);
      if (mainLine) for (let idx = 0; idx < mainLine.letters.length; idx++) letterFast(mainLine.letters[idx], mainLine.set.groups[mainLine.letters[idx].g], Infinity);
      if (aheadLine) for (let idx = 0; idx < aheadLine.letters.length; idx++) letterFast(aheadLine.letters[idx], aheadLine.set.groups[aheadLine.letters[idx].g], Infinity);
    };
  }, [live, at, ahead, near, still]);

  const quiet = useRef(0);
  const hold = () => {
    held.current = Date.now();
    setScrolling(true);
    clearTimeout(quiet.current);
    quiet.current = setTimeout(() => setScrolling(false), 5000);
  };
  const seekTo = (time: number) => {
    if (useJam.getState().role === "guest") return;
    held.current = 0;
    setScrolling(false);
    audio.currentTime = time;
    if (audio.paused) void toggle();
  };
  const note = `font-bold ${sz.note}`;
  const google = translation && romanised && !value?.lines.some((l) => l.roman) ? t("np.googleBoth") : translation ? t("np.googleTranslation") : romanised && !value?.lines.some((l) => l.roman) ? t("np.googleRomanisation") : "";

  if (!track) return size === "big" ? <div className={`${sz.top} ${sz.pad}`}><p className={note}>{t("np.nothingPlayingDot")}</p><Start /></div> : <p className={`${sz.top} text-white/60 ${sz.pad}`}>{t("np.lyricsEmptyPanel")}</p>;
  if (loading && !value)
    return (
      <div role="status" className={`flex animate-pulse flex-col gap-4 ${sz.top} ${sz.pad}`}>
        <span className="sr-only">{t("np.loadingLyrics")}</span>
        {[70, 55, 80, 45, 65].map((w) => <div key={w} className={`rounded-full bg-white/15 ${sz.bar}`} style={{ width: `${w}%` }} />)}
      </div>
    );
  // No source had any, or none answered (they're asked again next time): no lyrics either way, no error.
  if (!value)
    return (
      <div className={`flex flex-col items-start gap-4 ${sz.top} ${sz.pad}`}>
        <p className={note}>{t("np.noLyricsYet")}</p>
        {size === "card" ? (
          <button onClick={() => lookAgain(track)} className={ns ? "ns-ghost" : "press h-8 rounded-full bg-white/15 px-3.5 text-sm font-semibold text-white/80 hover:bg-white/25 hover:text-white"}>
            {t("np.lookAgain")}
          </button>
        ) : (
          <MatchLyricsPicker track={track} ns={ns} />
        )}
      </div>
    );
  if (value.instrumental) return <p className={`${sz.top} ${note} ${sz.pad}`}>{t("np.instrumental")}</p>;

  const focus = Math.max(0, ahead);
  return (
    <div
      ref={box}
      onWheel={size === "card" && synced ? undefined : hold}
      onTouchMove={size === "card" && synced ? undefined : hold}
      onKeyDown={hold}
      onPointerDown={(e) => e.target === e.currentTarget && hold()}
      data-plain={!synced || undefined}
      data-blur={(synced && !scrolling && !open) || undefined}
      data-scrolling={scrolling || undefined}
      data-duet={lines.some((l) => l.side) || undefined}
      data-still={still || undefined}
      data-size={size}
      // Full screen, synced lines start where they're read (a little under a third of the way down), so the first line never has to move there.
      className={`lyrics relative min-h-0 flex-1 ${size === "card" && synced ? "overflow-hidden" : "overflow-y-auto overscroll-contain"} [scrollbar-width:none] ${sz.fade} ${sz.pad} ${size === "big" && synced ? "pt-[26vh]" : sz.top}`}
    >
      {size !== "card" && genius.about && <SongAbout key={track.id} text={genius.about} url={genius.url!} />}
      <ol className={`${size !== "card" && genius.about ? "pt-10" : size === "big" ? "" : size === "card" ? "pt-3" : "pt-[8vh]"} ${sz.ol}`}>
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
          const text = romanised?.[i] ?? l.text;
          const sub = translation?.[i];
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
                <button onClick={() => (open === n ? (setOpen(undefined), hold()) : setOpen(n))} aria-expanded={open === n} aria-label={t("np.whatItMeans")} title={t("np.whatItMeans")} className="lyric-spark">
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
        {!synced && <>{t("np.lyricsNotSynced")} </>}
        {value.source === "you"
          ? t("np.lyricsOwn")
          : value.slid
            ? t(value.slid > 0 ? "np.lyricsFromLater" : "np.lyricsFromEarlier", { source: value.source, seconds: Math.abs(value.slid).toFixed(1) })
            : t("np.lyricsFrom", { source: value.source })}
        {value.writers && ` ${t("np.writtenBy", { writers: value.writers })}`}
        {google && ` ${google}`}
        {genius.url && ` ${t("np.geniusExplanations")}`}
      </p>
    </div>
  );
});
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
  const t = useT();
  const long = short !== text.trim();
  return (
    <p className="whitespace-pre-line">
      {more ? text.trim() : short}
      {long && <>{" "}<button onClick={() => setMore(!more)} className="font-bold text-white/60 hover:text-white">{more ? t("np.less") : t("np.more")}</button></>}
    </p>
  );
}
// An explanation pops out beside its line, on the side the line leaves free, with a tail pointing at it.
function NotePop({ note, close }: { note: Note; close: () => void }) {
  const t = useT(), lang = useLang();
  const [more, setMore] = useState(false);
  const short = brief(note.text);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), close());
    addEventListener("keydown", esc, true);
    return () => removeEventListener("keydown", esc, true);
  }, []);
  return (
    <div role="dialog" aria-label={t("np.whatItMeans")} className="lyric-pop">
      <p className="lyric-pop-head">
        {note.artist ? <><BadgeCheck size={14} aria-hidden /> {t("np.fromArtist")}</> : t("np.whatItMeans")}
        <button onClick={close} aria-label={t("common.close")} className="press -my-1 ml-auto grid size-6 place-items-center rounded-full text-white/60 hover:bg-white/15 hover:text-white"><X size={14} /></button>
      </p>
      <Gist text={note.text} short={short} more={more} setMore={setMore} />
      <p className="lyric-pop-foot">
        {note.votes > 0 && <span>♥ {fmtNumber(note.votes, undefined, lang)}</span>}
        <button onClick={() => openLink(note.url)} className="ml-auto flex items-center gap-0.5 hover:text-white">{t("np.genius")} <ArrowUpRight size={14} aria-hidden /></button>
      </p>
    </div>
  );
}
// What the song is about, from Genius, above its lyrics: a Genius bubble, a sentence or two in big type, the rest a click away.
function SongAbout({ text, url }: { text: string; url: string }) {
  const t = useT();
  const [more, setMore] = useState(false);
  const short = brief(text, 220);
  return (
    <section className="song-about">
      <p className="song-about-head">
        <span aria-hidden className="lyric-spark"><Quote /></span>
        {t("np.aboutThisSong")}
        <button onClick={() => openLink(url)} className="ml-auto flex items-center gap-0.5 normal-case tracking-normal hover:text-white">{t("np.genius")} <ArrowUpRight size={14} aria-hidden /></button>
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
type LetterItem = { el: HTMLElement; glyph: HTMLElement; g: number; i: number; n: number; prevT: string; prevG: string; active: boolean };
function letterFast(item: LetterItem, g: Group, now: number) {
  const { el, glyph, i, n } = item;
  const d = Math.max(0.001, g.end - g.start);
  const rise = g.motion === "rise";
  const stagger = (d / n) * (rise ? 0.4 : 0.35);
  const delay = rise ? Math.min(stagger, 0.05, 0.2 / n) : Math.min(stagger, 0.35);
  const hold = (2 * d) / n, response = Math.min(3, d);
  const strength = rise ? 0 : clamp01(d - 1);
  const glow = rise ? 0 : 0.45 * clamp01((d - 1) / 0.5);
  const span = Math.max(hold + response * 2, rise ? 3 : 0);
  const t = now - g.start - (i + 1) * delay;
  if (t <= 0 || t >= span) {
    const nextT = t <= 0 ? "" : "translateY(-3px)";
    if (item.active) {
      item.active = false;
      el.style.willChange = "";
    }
    if (item.prevT !== nextT) {
      item.prevT = nextT;
      el.style.transform = nextT;
    }
    if (item.prevG !== "") {
      item.prevG = "";
      glyph.style.removeProperty("--glow");
    }
    return;
  }
  if (!item.active) {
    item.active = true;
    el.style.willChange = "transform";
  }
  const up = rise ? 1 - sampleSpring(1, 0, t, Math.sqrt(14), 3.5).position : springProgress(t, response);
  const swell = springProgress(t, response) * (1 - springProgress(t - hold, response));
  const nextT = `translate(${((i - (n - 1) / 2) * 0.05 * strength * swell).toFixed(3)}em, ${(-3 * up - 2.5 * strength * swell).toFixed(2)}px) scale(${(1 + 0.1 * strength * swell).toFixed(4)})`;
  if (item.prevT !== nextT) {
    item.prevT = nextT;
    el.style.transform = nextT;
  }
  if (glow) {
    const x = t / span; // the glow's curve: up fast, peak at 30 %, gone by the end
    const k = x < 0.15 ? (x / 0.15) * 0.8 : x < 0.3 ? 0.8 + ((x - 0.15) / 0.15) * 0.2 : x < 0.6 ? 1 - ((x - 0.3) / 0.3) * 0.7 : 0.3 * (1 - (x - 0.6) / 0.4);
    const nextG = (glow * k).toFixed(3);
    if (item.prevG !== nextG) {
      item.prevG = nextG;
      glyph.style.setProperty("--glow", nextG);
    }
  } else if (item.prevG !== "") {
    item.prevG = "";
    glyph.style.removeProperty("--glow");
  }
}
// An instrumental break (am-lyrics' gap): three dots grow in, breathe, fill one by one across the break,
// then pop and vanish just before the singing comes back.
function breathe(el: HTMLElement, dots: HTMLElement[], start: number, end: number, now: number, still: boolean) {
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
  el.style.setProperty("--gs", scale.toFixed(4));
  el.style.setProperty("--go", opacity.toFixed(4));
  for (let k = 0; k < dots.length; k++) dots[k].style.setProperty("--d", (0.25 + 0.75 * clamp01((t - (k * out) / 3) / (out / 3))).toFixed(4));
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
  (unit ??= Array.from({ length: 41 }, (_, f) => ({ offset: f / 40, p: f === 40 ? 0 : sampleSpring(1, 0, (1.2 * f) / 40, 10).position, v: f === 40 ? 0 : sampleSpring(0, 1, (1.2 * f) / 40, 10).position }))).map(({ offset, p, v }) => ({ offset, translate: `0 ${(pos * p + vel * v).toFixed(2)}px` }));
function cascade(root: HTMLElement, el: HTMLElement | null, ref: number, m: Motion, glide: boolean, together = false) {
  const { springs } = m;
  const items = [...root.querySelectorAll<HTMLElement>("[data-line]")];
  const width = root.clientWidth;
  const known = glide && width === m.width; // no resize since, so the old places still hold
  const topsBefore = items.map((item) => item.offsetTop);
  const moved = items.map((item, i) => (known ? (m.tops.get(item) ?? topsBefore[i]) - topsBefore[i] : 0));
  const from = root.scrollTop;
  if (el) root.scrollTop = topsBefore[items.indexOf(el)] - root.clientHeight * 0.3;
  const scrollTop = root.scrollTop;
  const delta = scrollTop - from;
  m.width = width;
  const topsAfter = el ? items.map((item) => item.offsetTop) : topsBefore;
  items.forEach((item, i) => m.tops.set(item, topsAfter[i]));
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
  const lo = Math.min(from, scrollTop) - 200, hi = Math.max(from, scrollTop) + root.clientHeight + 200;
  items.forEach((item, i) => {
    const pose = poses[i] || { position: 0, velocity: 0, delay: 0 };
    const pos = pose.position + delta + moved[i];
    const top = topsAfter[i];
    if (Math.abs(i - ref) > 14 || (!poses[i] && (top + item.offsetHeight < lo || top > hi)) || (Math.abs(pos) < 0.1 && Math.abs(pose.velocity) < 0.1)) return;
    const wait = retarget ? pose.delay : together ? 0 : Math.max(0, Math.min(4, delta >= 0 ? i - ref : ref - i)) * 0.05;
    const anim = item.animate(springFrames(pos, pose.velocity), { duration: 1200, delay: wait * 1000, fill: "both", easing: "linear" });
    const s = { anim, pos, vel: pose.velocity, delay: wait };
    springs.set(item, s);
    anim.onfinish = () => springs.get(item) === s && (anim.cancel(), springs.delete(item));
  });
}

// Now Playing beside the page (Spotify's), in the Queue's place (core.tsx QueuePanel): the cover, the song with its like, the lyrics
// moving with the song on its cover's colour, the artist, and what's next. Only the lyrics card follows the song's time (LyricLines);
// the rest redraws when the song changes.
// You and this song, from your plays: how often, since when, and its place among this month's songs.
// ponytail: reads every play once per song; keep counts by song if a long history makes it slow.
type PlayIndex = { totals: Map<string, { n: number; first: number; month: number }>; idKeys: Map<string, Set<string>> };
let playCache: { recent: Track[]; day: number; p: Promise<PlayIndex> } | undefined;
function getPlayIndex(recent: Track[]): Promise<PlayIndex> {
  const day = Math.floor(Date.now() / 864e5);
  if (playCache?.recent === recent && playCache.day === day) return playCache.p;
  const month = Date.now() - 30 * 864e5;
  const p = (async () => {
    const totals = new Map<string, { n: number; first: number; month: number }>(), idKeys = new Map<string, Set<string>>();
    await plays((row) => {
      const k = songOf(row.t);
      let entry = totals.get(k);
      if (!entry) totals.set(k, (entry = { n: 0, first: row.at, month: 0 }));
      entry.n++;
      if (row.at < entry.first) entry.first = row.at;
      if (row.at >= month) entry.month++;
      let set = idKeys.get(row.t.id);
      if (!set) idKeys.set(row.t.id, (set = new Set()));
      set.add(k);
      return true;
    });
    return { totals, idKeys };
  })().catch((e) => {
    if (playCache?.p === p) playCache = undefined;
    throw e;
  });
  playCache = { recent, day, p };
  return p;
}
function useYouAndIt(t?: Track) {
  const on = useSettings((s) => s.history), recent = useHistory((s) => s.recent); // recent changes whenever plays change
  return useAsync(async () => {
    if (!t || !on) return;
    const idx = await getPlayIndex(recent);
    const keys = new Set([songOf(t), ...(idx.idKeys.get(t.id) ?? [])]);
    let n = 0, first = 0, here = 0;
    for (const k of keys) {
      const e = idx.totals.get(k);
      if (!e) continue;
      n += e.n;
      here += e.month;
      if (!first || e.first < first) first = e.first;
    }
    let ahead = 0;
    if (here) for (const [k, e] of idx.totals) if (!keys.has(k) && e.month > here) ahead++;
    return { n, first, rank: here ? ahead + 1 : 0 };
  }, [t?.id, on, recent]).data;
}
// Friends on this song: who's playing it now or played it last (their shared activity), and who has it on repeat
// or among their last five (their profiles). Successes cache for 10 min per friend; errors retry after 30 s.
let friendOwner = "";
const friendCache = new Map<string, { at: number; ok: boolean; snap?: Snap }>();
const friendPending = new Map<string, Promise<Snap | undefined>>();
function readFriendSnap(id: string): Promise<Snap | undefined> {
  const hit = friendCache.get(id);
  if (hit && Date.now() - hit.at < (hit.ok ? 600e3 : 30e3)) return Promise.resolve(hit.snap);
  let p = friendPending.get(id);
  if (!p) {
    p = publicProfile(id)
      .then((r) => (friendCache.set(id, { at: Date.now(), ok: true, snap: r?.profile.snap }), r?.profile.snap), () => (friendCache.set(id, { at: Date.now(), ok: false }), undefined))
      .finally(() => friendPending.delete(id));
    friendPending.set(id, p);
  }
  return p;
}
function playedAgo(iso: string | undefined, lang: Lang) {
  if (!iso) return "";
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
  if (mins < 1) return tLang(lang, "np.playedJustNow");
  const rel = mins < 60
    ? fmtRelative(-mins, "minute", { style: "short" }, lang)
    : mins < 24 * 60
      ? fmtRelative(-Math.floor(mins / 60), "hour", { style: "short" }, lang)
      : fmtRelative(-Math.floor(mins / (24 * 60)), "day", { style: "short" }, lang);
  return tLang(lang, "np.playedAgo", { time: rel });
}
function useFriendsOn(t?: Track) {
  const lang = useLang();
  const items = useFriends((s) => s.items), me = useAccount((s) => s.user?.id), idsKey = items.map((f) => f.id).join(",");
  const { data: snaps } = useAsync(async () => {
    if (!me || !items.length) return;
    if (me !== friendOwner) (friendOwner = me), friendCache.clear(), friendPending.clear();
    const list = await Promise.all(items.map((f) => readFriendSnap(f.id).then((snap) => [f.id, snap] as const)));
    return new Map(list);
  }, [me, idsKey]);
  if (!t || !me) return [];
  return items.flatMap((f) => {
    const s = snaps?.get(f.id), heard = s?.recent?.find((r) => sameSong(r.t, t));
    const what = f.track && sameSong(f.track, t) ? (f.playing && f.updated_at && Date.now() - Date.parse(f.updated_at) < 3 * 60e3 ? tLang(lang, "np.listeningNow") : playedAgo(f.updated_at, lang)) : s?.repeat.some((x) => sameSong(x, t)) ? tLang(lang, "np.hasOnRepeat") : heard && playedAgo(new Date(heard.at).toISOString(), lang);
    return what ? [{ f, what }] : [];
  }).slice(0, 4);
}
export function NowPanel() {
  const t = useT(), lang = useLang();
  const jam = useJam((s) => (s.role === "guest" ? s.state : undefined));
  const mine = useStore((s) => s.held ?? s.queue[s.index]), mineNext = useStore((s) => s.queue[s.index + 1]), index = useStore((s) => s.index);
  const track = jam ? jam.queue[jam.index] : mine, next = jam ? jam.queue[jam.index + 1] : mineNext;
  const queue = useStore((s) => s.queue), source = useStore((s) => s.source), radio = useStore((s) => s.radio), sheet = useStore((s) => !!s.sheet), fromName = jam ? t("np.theJam") : sourceName(source, queue, useLibrary()), fromView = jam ? undefined : sourceView(source);
  const lyrics = useLyrics(track), extras = useExtras(track, lyrics.value);
  // The first artist's page (a file's, found by name), as the artist link warms it: the photo, monthly audience and about.
  const a = track?.artists[0];
  const { data: whoId } = useAsync(() => a && (a.id && !isDeezer(a.id) ? Promise.resolve(a.id) : artistByName(a.name)), [a?.id, a?.name]);
  const { data: whoPage } = useAsync(() => whoId && a ? loadArtist(whoId, a.name).page.then((p) => ({ ...p, id: whoId })) : undefined, [whoId, a?.name]);
  const { data: whoFull } = useAsync(() => whoId && a ? loadArtist(whoId, a.name).full.then((p) => ({ ...p, id: whoId })) : undefined, [whoId, a?.name]);
  const who = whoFull ?? whoPage;
  const you = useYouAndIt(track), pals = useFriendsOn(track), tinted = useSettings((s) => s.artworkAccent);
  const label = "text-[13px] font-bold";
  const heading = fromName ? (radio ? t("np.radioOf", { name: fromName }) : fromName) : t("app.nowPlaying");
  return (
    <div className={`flex min-h-0 flex-1 flex-col rounded-[inherit] ${tinted ? "np-side" : ""}`}>
      <div className="flex items-center gap-2 px-5 pt-4">
        <h2 className="panel-title min-w-0 flex-1 truncate text-[16px] font-bold tracking-tight">
          {fromView ? <button onClick={() => openView(fromView)} className="press max-w-full truncate text-left hover:underline">{heading}</button> : heading}
        </h2>
        <button onClick={() => useSettings.setState({ queue: false })} aria-label={t("np.closeNowPlaying")} className="press -mr-2 grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
          <X size={18} />
        </button>
      </div>
      {!track ? <div className="px-5 pt-5 text-sm text-muted">{t("np.nothingPlayingDot")}</div> : (
        <div className="np-panel flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-b-2xl px-4 pt-3 pb-4">
          <button onClick={() => toggleSheet("playing")} onContextMenu={(e) => (e.preventDefault(), trackMenu(track))} aria-label={t("app.fullScreen")} title={t("app.fullScreen")} className="press shrink-0 overflow-hidden rounded-lg">
            <img src={art(track.thumb, 640)} alt="" className="aspect-square w-full bg-disc object-cover" />
          </button>
          <div onContextMenu={(e) => (e.preventDefault(), trackMenu(track))} className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <div className="np-title truncate text-2xl leading-tight font-extrabold tracking-[-0.02em]"><SongName t={track} /></div>
              <div className="truncate text-[15px] text-muted"><Badges t={track} /><Artists list={track.artists} /></div>
            </div>
            <button onClick={() => trackMenu(track)} aria-label={t("nonstop.more")} title={t("nonstop.more")} aria-haspopup="menu" className="press grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink"><Ellipsis size={18} /></button>
            <LikeButton track={track} />
          </div>
          {/* The lyrics on the cover's colour, white as on the sheet; Show Lyrics opens them full screen. */}
          <div className="np-lyrics flex h-[22rem] shrink-0 flex-col overflow-hidden rounded-xl bg-accent-deep text-white [--color-accent:white] [--color-ink:white] [--color-muted:rgb(255_255_255/0.68)]">
            <div className="flex items-center justify-between px-4 pt-3.5">
              <div className={label}>{t("app.lyrics")}</div>
              <button onClick={() => toggleSheet("lyrics")} className="press text-[13px] font-semibold text-white/75 hover:text-white hover:underline">{t("np.showLyrics")}</button>
            </div>
            <LyricLines track={track} value={lyrics.value} loading={lyrics.loading} timing={lyrics.timing} translation={extras.translation} romanised={extras.romanised} live={!sheet} size="card" />
          </div>
          {/* You and this song, your friends on it and what's next (last, so the stats read as this song's), in one card that holds whichever of them there are, a hairline between. */}
          {(() => {
            const parts = [
              (you || track.via) && (
                <div key="you">
                  <div className={`mb-2.5 ${label}`}>{t("np.youAndSong")}</div>
                  {track.via && <div className="mb-3 text-sm text-pretty text-muted">{track.via.by ? t("np.viaRadioBy", { title: track.via.title, artist: track.via.by }) : t("np.viaRadio", { title: track.via.title })}</div>}
                  {you && (you.n ? (
                    <div className="flex gap-6">
                      {[
                        ["plays", fmtNumber(you.n, undefined, lang), tcWord("play", you.n, lang)],
                        ...(you.rank ? [["rank", `#${you.rank}`, t("np.thisMonth")]] : []),
                        ["first", fmtDate(you.first, { month: "short", year: "numeric" }, lang), t("np.firstPlayed")],
                      ].map(([k, big, small]) => (
                        <div key={k} className="min-w-0">
                          <div className="text-[22px] leading-tight font-extrabold tracking-[-0.02em] tabular-nums">{big}</div>
                          <div className="text-[13px] text-muted">{small}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center gap-1.5 text-[22px] leading-tight font-extrabold tracking-[-0.02em]">{t("np.newToYou")}</div>
                      <div className="text-[13px] text-pretty text-muted">{pals[0] ? t("np.firstFriendHint", { name: pals[0].f.name.split(" ")[0] }) : t("np.play30Hint")}</div>
                    </div>
                  ))}
                </div>
              ),
              pals.length > 0 && (
                <div key="pals">
                  <div className={`mb-1.5 ${label}`}>{t("np.friendsOnSong")}</div>
                  {pals.map(({ f, what }) => (
                    <button key={f.id} onClick={() => openView({ name: "profile", id: f.handle ? `@${f.handle}` : f.id })} className="press -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-ink/[0.05]">
                      <img src={avatarSrc(f)} alt="" className="size-9 shrink-0 rounded-full bg-ink/[0.06] object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{f.name}</div>
                        <div className="truncate text-[13px] text-muted">{what}</div>
                      </div>
                    </button>
                  ))}
                </div>
              ),
              next && (
                <div key="next">
                  <div className="mb-2 flex items-center justify-between">
                    <div className={label}>{t("np.nextInQueue")}</div>
                    <button onClick={() => useSettings.setState({ panel: undefined })} className="press text-[13px] font-semibold text-muted hover:text-ink hover:underline">{t("np.openQueue")}</button>
                  </div>
                  <div onContextMenu={(e) => (e.preventDefault(), trackMenu(next, jam ? undefined : { queue: index + 1 }))} className={`group relative -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 ${jam ? "" : "hover:bg-ink/[0.05]"}`}>
                    {!jam && <button onClick={() => jump(index + 1)} aria-label={t("np.playSong", { title: next.title })} className="hit" />}
                    <img src={art(next.thumb, 96)} alt="" className="pointer-events-none size-12 shrink-0 rounded-md bg-disc object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold"><SongName t={next} /></div>
                      <div className="truncate text-sm text-muted"><Badges t={next} /><Artists list={next.artists} /></div>
                    </div>
                  </div>
                </div>
              ),
            ].filter(Boolean);
            return parts.length > 0 && <div className="np-card shrink-0 divide-y divide-ink/[0.08] rounded-xl bg-ink/[0.05] px-4 [&>*]:py-3.5">{parts}</div>;
          })()}
          {who && (
            <div className="np-card group relative shrink-0 overflow-hidden rounded-xl bg-ink/[0.05]">
              <button onClick={() => openView({ name: "artist", id: who.id, by: who.name })} aria-label={t("np.openArtist", { name: who.name })} className="hit" />
              {who.banner && <div className="relative"><img src={who.banner} alt="" className="aspect-[16/10] w-full object-cover" /><div className={`absolute top-3 left-4 text-white drop-shadow ${label}`}>{t("np.aboutArtist")}</div></div>}
              <div className="flex flex-col gap-1 p-4">
                {!who.banner && <div className={label}>{t("np.aboutArtist")}</div>}
                <div className="text-lg font-bold group-hover:underline">{who.name}</div>
                {(who.listeners || (whoFull && who.subscribers)) && <div className="text-sm text-muted">{who.listeners ? t("core.monthlyListeners", { count: who.listeners }) : t("np.subscribers", { count: who.subscribers! })}</div>}
                {who.about && <div className="mt-1 line-clamp-3 text-sm text-muted">{who.about}</div>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { ArrowUpRight, Disc3, Heart, ListMusic, MicVocal, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { useT } from "./i18n";
import { bars, eqBars } from "./mark";
import { Slide } from "./slide";
import { CARD, chunkNear, CORNER, FALLBACK, NOTCH, notchFrame, notchShows, pieceIndex, splitLyricPieces, STACK, type NotchGeometry, type NotchTab } from "./notchLayout";
import type { MiniState, Near, Remote } from "./store";
import { art } from "./yt";

// Canopy-inspired notch player (Settings → Notch, Mac only): grows smoothly from the MacBook hardware notch
// (or floats as a sleek pill on notchless/external displays). Purely event-driven: receives MiniState via
// "player" events and sends Remote commands back to the main window without instantiating a second audio player.
const send = (...command: Remote) => void emit("remote", command);
const root = document.documentElement;
root.dataset.theme = "dark";
root.style.background = document.body.style.background = "transparent";
const fmt = (s = NaN) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");
const fmtLeft = (time: number, dur = NaN) => (Number.isFinite(dur) ? `-${fmt(Math.max(0, dur - time))}` : "–:––");
const fill = (v: number, max: number) => ({ "--p": `${(v / max) * 100 || 0}%` }) as CSSProperties;
const same = (a: NotchGeometry, b: NotchGeometry) => JSON.stringify(a) === JSON.stringify(b);

const SPRING = "linear(0, 0.059, 0.194, 0.359, 0.523, 0.67, 0.79, 0.882, 0.948, 0.992, 1.019, 1.032, 1.036, 1.035, 1.03, 1.024, 1.018, 1.013, 1.008, 1.005, 1)";

type Levels = { levels: number[]; t: number };
let heard = 0;

function Bars({ size, className = "", style }: { size: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const b = bars(size), w = b[0].w, span = b[5].x + w - b[0].x;
    const off = listen<Levels>("levels", (e) => ref.current && [...ref.current.children].forEach((el, i) => ((el as HTMLElement).style.transform = `scaleY(${(w + (span - w) * e.payload.levels[i]) / b[i].h})`)));
    return () => void off.then((f) => f());
  }, [size]);
  return <span ref={ref} aria-hidden className={`eq ${className}`} style={{ width: size, height: size, ...style }}>{eqBars(size)}</span>;
}

function light(el: ParentNode | null) {
  el?.querySelectorAll<HTMLElement>(".notch-w").forEach((w) => {
    const a = +w.dataset.a!, p = w.parentElement!.dataset.now ? Math.min(1, Math.max(0, (heard - a) / Math.max(0.05, +w.dataset.b! - a))).toFixed(3) : "";
    if (w.dataset.p !== p) (w.dataset.p = p), p ? w.style.setProperty("--wp", p) : w.style.removeProperty("--wp");
  });
}

function Stack({ id, near, keys, lead, className, style, onClick }: { id: string; near: Near; keys?: string[]; lead: number; className: string; style?: CSSProperties; onClick?: () => void }) {
  const col = useRef<HTMLDivElement>(null), was = useRef(new Map<string, number>());
  const lines = near.lines.map((text, j) => ({ key: keys?.[j] ? `${id}:${keys[j]}` : `${id}:${near.at - 1 + j}`, text, words: near.words?.[j], now: j === 1 }));
  useLayoutEffect(() => {
    const el = col.current!, kids = [...el.children] as HTMLElement[], cur = kids.find((k) => k.dataset.now);
    el.style.transform = `translateY(${lead - (cur?.offsetTop ?? 0)}px)`;
    const tops = new Map<string, number>(), still = root.dataset.motion === "reduce";
    for (const k of kids) {
      const top = k.getBoundingClientRect().top, from = was.current.get(k.dataset.key!);
      tops.set(k.dataset.key!, top);
      if (still) continue;
      if (from === undefined) k.animate([{ opacity: 0, transform: "translateY(10px)", filter: "blur(4px)" }, {}], { duration: 460, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      else if (Math.abs(from - top) > 0.5) k.animate([{ transform: `translateY(${from - top}px)` }, { transform: "none" }], { duration: 560, easing: SPRING });
    }
    was.current = tops;
    light(el);
  }, [id, near.at, keys?.join("\0"), near.lines.join("\n"), lead]);
  return (
    <div onClick={onClick} className={`notch-stack ${className}`} style={style}>
      <div ref={col}>
        {lines.map((l) => (
          <p key={l.key} data-key={l.key} data-now={l.now || undefined}>
            {l.words ? l.words.map(([a, b, w], i) => <span key={i} className="notch-w" data-a={a} data-b={b}>{w}</span>) : l.text || "♪"}
          </p>
        ))}
      </div>
    </div>
  );
}

export default function Notch() {
  const tr = useT();
  const [s, setS] = useState<MiniState>();
  const [g, setG] = useState(FALLBACK);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [clicked, setClicked] = useState(false);
  const [seeking, setSeeking] = useState<number>();
  const [pausedAt, setPausedAt] = useState<number>();
  const [, tick] = useState(0);
  const [, setPieceAt] = useState(0);
  const drag = useRef<{ on: boolean; pending?: number; off?: () => void; settle?: ReturnType<typeof setTimeout> }>({ on: false });
  const nearRef = useRef<Near | undefined>(undefined), maxCharsRef = useRef(30), pieceRef = useRef(0);

  useEffect(() => {
    const measure = () => void invoke<NotchGeometry | null>("notch_geometry").then((m) => m && setG((o) => (same(o, m) ? o : m)));
    measure();
    const offs = [
      listen<MiniState>("player", (e) => (setS(e.payload), (root.dataset.motion = e.payload.calm ? "reduce" : ""))),
      listen("screens", measure),
      listen<boolean>("hover", (e) => setHover(e.payload)),
      listen<Levels>("levels", (e) => {
        heard = e.payload.t;
        light(document);
        const cur = nearRef.current;
        if (cur) {
          const next = pieceIndex(splitLyricPieces(cur.lines[1] ?? "", cur.words[1], cur.times?.[1], maxCharsRef.current), heard);
          if (next !== pieceRef.current) {
            pieceRef.current = next;
            setPieceAt(next);
          }
        }
      }),
    ];
    const gone = () => send("notchVis", false);
    addEventListener("beforeunload", gone);
    send("notchVis", true);
    send("ready");
    return () => (removeEventListener("beforeunload", gone), gone(), offs.forEach((off) => void off.then((f) => f())));
  }, []);
  useEffect(() => { if (s?.accent) root.style.setProperty("--accent-raw", s.accent); }, [s?.accent]);

  const t = s?.track, p = { ...NOTCH, ...s?.notch };
  const [activeTab, setActiveTab] = useState<NotchTab>(p.tab);
  useEffect(() => {
    if (!open) setActiveTab(p.tab);
  }, [open, p.tab]);

  const playing = s?.paused === false;
  const was = useRef<boolean>(undefined), played = useRef(false), idle = p.hide < 0 ? Infinity : p.hide * 60_000;
  useEffect(() => {
    if (s?.paused === false) (played.current = true), setPausedAt(undefined);
    else if (s?.paused && was.current !== true) setPausedAt(Date.now());
    was.current = s?.paused;
  }, [s?.paused]);
  useEffect(() => {
    if (pausedAt === undefined) return;
    const id = idle < 2 ** 31 ? setTimeout(() => tick((n) => n + 1), pausedAt + idle - Date.now() + 50) : undefined;
    return () => clearTimeout(id);
  }, [pausedAt, idle]);
  const shows = notchShows(!!t, (s?.paused ?? true) && !s?.loading, pausedAt, Date.now(), idle, !played.current) || (!!t && (hover || open) && pausedAt !== undefined);
  const lines = s?.near ? p.lines : 0;

  // New-song toast banner drops briefly under the closed island on track changes.
  const [peek, setPeek] = useState(false), first = useRef<string>(undefined);
  useEffect(() => {
    if (!t?.id || (first.current ??= t.id) === t.id || !p.peek) return;
    first.current = "";
    setPeek(true);
    const id = setTimeout(() => setPeek(false), 3200);
    return () => clearTimeout(id);
  }, [t?.id, p.peek]);
  const peeking = peek && !open && shows;

  // Two-finger horizontal trackpad swipe across the expanded island skips prev/next.
  const swipe = useRef({ x: 0, last: 0, at: 0 });
  const onWheel = (e: React.WheelEvent) => {
    if (!p.swipe) return;
    const w = swipe.current, now = Date.now();
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || now - w.at < 700) return;
    if (now - w.last > 250) w.x = 0;
    (w.x += e.deltaX), (w.last = now);
    if (Math.abs(w.x) > 90) send(w.x > 0 ? "next" : "prev"), (w.x = 0), (w.at = now);
  };

  useEffect(() => {
    if (!hover) setClicked(false);
    if (hover && shows && (p.open === "hover" || clicked)) {
      const id = setTimeout(() => setOpen(true), clicked ? 0 : p.wait);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => setOpen(false), shows ? 120 : 0);
    return () => clearTimeout(id);
  }, [hover, shows, clicked, p.open, p.wait]);

  const f = notchFrame(g, open, lines, activeTab, peeking);
  const size = f.window;
  const maxChars = Math.max(16, Math.floor((f.width - 24) / 7.2));
  const closedNear = lines > 0 && !peeking && s?.near ? chunkNear(s.near, heard, maxChars) : undefined;
  nearRef.current = !open && lines > 0 && !peeking ? s?.near : undefined;
  maxCharsRef.current = maxChars;
  pieceRef.current = closedNear?.pieceAt ?? 0;

  useEffect(() => {
    if (!shows || open) return;
    const id = setInterval(() => {
      void invoke<NotchGeometry | null>("notch_geometry").then((m) => m && setG((o) => (same(o, m) ? o : m)));
    }, 4000);
    return () => clearInterval(id);
  }, [shows, open]);
  useEffect(() => {
    void invoke<NotchGeometry | null>("float_notch", { ...size, show: shows }).then((m) => m && !same(m, g) && setG(m));
  }, [g, shows]);
  useEffect(() => void invoke("notch_hot", { width: f.width, height: f.topGap + f.height }).catch(() => {}), [f.width, f.height, f.topGap]);

  const finishSeek = (commit: boolean) => {
    drag.current.off?.();
    drag.current.off = undefined;
    if (!drag.current.on) return;
    drag.current.on = false;
    const v = drag.current.pending;
    drag.current.pending = undefined;
    clearTimeout(drag.current.settle);
    if (commit && v !== undefined) {
      send("seek", v);
      drag.current.settle = setTimeout(() => !drag.current.on && setSeeking(undefined), 180);
    } else {
      setSeeking(undefined);
    }
  };
  useEffect(() => {
    finishSeek(false);
    clearTimeout(drag.current.settle);
    setSeeking(undefined);
  }, [s?.track?.id]);
  useEffect(() => () => {
    finishSeek(false);
    clearTimeout(drag.current.settle);
  }, []);
  const startSeek = (e: React.PointerEvent<HTMLInputElement>) => {
    if (!s?.duration) return;
    finishSeek(false);
    clearTimeout(drag.current.settle);
    drag.current = { on: true };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const onUp = () => finishSeek(true);
    const onCancel = () => finishSeek(false);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onCancel);
    drag.current.off = () => {
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onCancel);
    };
  };

  const time = seeking ?? s?.time ?? 0;
  const vol = s?.muted ? 0 : (s?.volume ?? 1);
  const c = Math.min(18, Math.max(14, f.ear - 6)), eq = g.hasNotch ? Math.min(13, Math.max(11, f.ear - 10)) : 12;
  const openH = activeTab === "player" ? CARD.playerHeight : CARD.panelHeight;
  const radius = open ? 26 : !g.hasNotch && !lines && !peeking ? f.band / 2 : lines || peeking ? 16 : g.hasNotch ? f.corner : 14;
  const earCap = g.hasNotch ? Math.max(0, Math.floor((f.width - g.notchWidth) / 2) - 16) : undefined;
  const who = t ? t.artists.map((a) => a.name).join(", ") : "";
  const activeBarColor = p.bars === "accent" ? "notch-eq-accent" : p.bars === "white" ? "notch-eq-white" : "";
  const btn = "press grid size-7 place-items-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white";
  const mode = (on: boolean) => `press grid size-7 place-items-center rounded-full transition-colors ${on ? "text-accent hover:bg-white/10" : "text-white/40 hover:bg-white/10 hover:text-white/80"}`;
  const tabs: { id: NotchTab; label: string; icon: typeof Disc3 }[] = [
    { id: "player", label: tr("settings.notchTabPlayer"), icon: Disc3 },
    { id: "lyrics", label: tr("app.lyrics"), icon: MicVocal },
    { id: "queue", label: tr("common.upNext"), icon: ListMusic },
  ];
  const VolIcon = s?.muted || vol === 0 ? VolumeX : vol < 0.5 ? Volume1 : Volume2;

  if (!t) return null;
  return (
    <div
      className="notch"
      data-open={open || undefined}
      data-pill={!g.hasNotch || undefined}
      onClick={() => !open && setClicked(true)}
      style={{ top: f.topGap, width: f.width, height: f.height, "--r": `${radius}px`, "--c": `${f.corner}px` } as CSSProperties}
    >
      {/* Ambient artwork glow */}
      <div aria-hidden className="notch-glow">{p.glow && t.thumb && <img key={t.thumb} src={art(t.thumb, 160)} alt="" />}</div>

      {/* Closed -> open morphing artwork */}
      <button
        onClick={(e) => open && (e.stopPropagation(), send("sheet", "playing"))}
        aria-label={tr("bar.openNowPlaying")}
        className="notch-cover"
        data-hidden={(!open && (!p.cover || f.ear < 20)) || (open && activeTab !== "player") ? "" : undefined}
        style={
          open
            ? { left: 16, top: f.band + 6, width: 76, height: 76, borderRadius: 15 }
            : { left: (f.ear - c) / 2, top: (f.band - c) / 2, width: c, height: c, borderRadius: g.hasNotch ? 5 : 999 }
        }
      >
        {t.thumb && <img key={t.id} src={art(t.thumb, 320)} alt="" className="notch-art size-full object-cover" />}
      </button>

      {/* Closed right-ear equalizer */}
      {!open && p.bars !== "off" && f.ear >= 20 && (
        <Bars size={eq} className={`notch-eq ${activeBarColor}`} style={{ right: (f.ear - eq) / 2, top: (f.band - eq) / 2 }} />
      )}

      {/* Closed pill song title on notchless screens */}
      {!g.hasNotch && (
        <div className="notch-fade absolute truncate text-center text-[11px] font-semibold text-white/85" style={{ left: f.ear, right: f.ear, top: 0, lineHeight: `${f.band}px` }}>
          {t.title}
        </div>
      )}

      {/* Closed under-notch new song banner */}
      {peeking && (
        <div key={t.id} className="notch-peek absolute inset-x-4 text-center" style={{ top: f.band }}>
          <div className="truncate text-[13px] leading-[18px] font-bold text-white">{t.title}</div>
          <div className="truncate text-[11px] leading-[15px] text-white/55">{who}</div>
        </div>
      )}

      {/* Closed under-notch live lyric pieces */}
      {closedNear && (
        <Stack id={t.id} near={{ at: s!.near!.at, lines: closedNear.lines, words: closedNear.words }} keys={closedNear.keys} lead={0} className={`notch-fade notch-small absolute inset-x-3 ${lines === 1 ? "notch-one" : ""}`} style={{ top: f.band + 4, height: lines * STACK.line }} />
      )}

      {/* Open Canopy-inspired top ear controls (strictly capped inside left/right hardware-notch ears) */}
      <div className="notch-ears" style={{ height: f.band }}>
        <div role="tablist" aria-label={tr("settings.notchDefaultTab")} style={earCap !== undefined ? { maxWidth: earCap } : undefined} className="flex items-center gap-0.5 rounded-full bg-white/[0.08] p-0.5">
          {tabs.map(({ id, label, icon: Icon }) => {
            const on = activeTab === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={on}
                aria-label={label}
                title={label}
                onClick={(e) => (e.stopPropagation(), setActiveTab(id))}
                className={`press flex h-[20px] items-center justify-center rounded-full text-[11px] font-semibold transition-colors ${g.hasNotch ? "w-[26px]" : "gap-1 px-2"} ${on ? "bg-white/18 text-white" : "text-white/50 hover:text-white/85"}`}
              >
                <Icon size={11.5} strokeWidth={2.2} />
                {!g.hasNotch && on && <span className="leading-none">{label}</span>}
              </button>
            );
          })}
        </div>
        <div style={earCap !== undefined ? { maxWidth: earCap } : undefined} className="flex items-center gap-1">
          {p.bars !== "off" && <Bars size={13} className={`mr-1 ${activeBarColor}`} />}
          <button
            onClick={() => send("like")}
            aria-label={s.liked ? tr("common.removeFromLiked") : tr("common.addToLiked")}
            aria-pressed={s.liked}
            className={`press grid size-6 place-items-center rounded-full transition-colors ${s.liked ? "text-accent" : "text-white/50 hover:bg-white/10 hover:text-white"}`}
          >
            <Heart size={14} className={`notch-heart ${s.liked ? "fill-current" : ""}`} />
          </button>
          <button
            onClick={() => send("show")}
            aria-label={tr("notch.openMixtape")}
            title={tr("notch.openMixtape")}
            className="press grid size-6 place-items-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ArrowUpRight size={14.5} />
          </button>
        </div>
      </div>

      {/* Expanded island body */}
      <div className="notch-card" onWheel={onWheel} style={{ top: f.band, width: Math.min(CARD.width, f.window.width - 2 * CORNER), height: openH }}>
        {activeTab === "player" && (
          <div className="flex h-full flex-col px-4 pt-1.5 pb-3">
            {/* Artwork space is occupied by the morphing .notch-cover (left 16, top band+6, size 76) */}
            <div className="flex h-[76px] min-w-0 flex-col justify-center pl-[92px]">
              <div key={t.id} className="notch-in min-w-0">
                <Slide className="text-[17px] leading-tight font-bold tracking-[-0.02em] text-white">{t.title}</Slide>
                <Slide className="mt-0.5 text-[13px] font-medium text-white/60">{who}</Slide>
                {s.near && (
                  <button
                    onClick={() => setActiveTab("lyrics")}
                    className="mt-1.5 flex max-w-full items-center gap-1.5 truncate text-left text-[11.5px] font-medium text-white/75 transition-colors hover:text-white"
                  >
                    <MicVocal size={11} className="shrink-0 text-accent" />
                    <span className="truncate">{s.near.lines[1] || "♪"}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Scrub bar */}
            <div className="mt-auto flex items-center gap-2 text-[11px] font-medium text-white/55 tabular-nums">
              <span className="w-8 text-right">{fmt(time)}</span>
              <input
                data-seek
                type="range"
                aria-label={tr("common.seek")}
                min={0}
                max={s.duration || 0}
                step={0.1}
                value={time}
                disabled={!s.duration}
                onPointerDown={startSeek}
                onChange={(e) => {
                  const v = +e.target.value;
                  setSeeking(v);
                  if (drag.current.on) drag.current.pending = v;
                  else send("seek", v);
                }}
                onKeyUp={() => !drag.current.on && setSeeking(undefined)}
                style={fill(time, s.duration ?? 0)}
                className="notch-scrub flex-1"
              />
              <span className="w-9">{p.remaining ? fmtLeft(time, s.duration) : fmt(s.duration)}</span>
            </div>

            {/* Playback & volume controls */}
            <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center">
              <div className="flex items-center gap-1">
                <button onClick={() => send("shuffle")} aria-label={s.shuffle === "smart" ? tr("common.smartShuffle") : tr("common.shuffle")} aria-pressed={!!s.shuffle} className={mode(!!s.shuffle)}>
                  <Shuffle size={14} />
                </button>
                <button onClick={() => send("repeat")} aria-label={s.repeat === "one" ? tr("common.repeatOne") : s.repeat === "all" ? tr("common.repeatAll") : tr("common.repeat")} aria-pressed={s.repeat !== "off"} className={mode(s.repeat !== "off")}>
                  {s.repeat === "one" ? <Repeat1 size={14} /> : <Repeat size={14} />}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => send("prev")} aria-label={tr("common.previous")} className={btn}>
                  <SkipBack size={18} className="fill-current" />
                </button>
                <button
                  onClick={() => send("toggle")}
                  aria-label={s.loading ? tr("common.loadingEllipsis") : playing ? tr("common.pause") : tr("common.play")}
                  className="notch-play press grid size-10 place-items-center rounded-full bg-white text-black shadow-lg shadow-black/40"
                >
                  {s.loading ? <span aria-label={tr("common.loading")} className="dots"><i /><i /><i /></span> : playing ? <Pause size={17} className="fill-current" /> : <Play size={17} className="ml-0.5 fill-current" />}
                </button>
                <button onClick={() => send("next")} aria-label={tr("common.next")} className={btn}>
                  <SkipForward size={18} className="fill-current" />
                </button>
              </div>
              <div
                className="notch-vol flex items-center justify-end gap-1.5"
                onWheel={(e) => {
                  e.stopPropagation();
                  const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? -e.deltaY : e.deltaX;
                  if (Math.abs(delta) > 0) send("volume", Math.min(1, Math.max(0, vol + delta * 0.002)));
                }}
              >
                <input
                  type="range"
                  aria-label={tr("common.volume")}
                  min={0}
                  max={1}
                  step={0.02}
                  value={vol}
                  onChange={(e) => send("volume", +e.target.value)}
                  style={fill(vol, 1)}
                  className="notch-scrub notch-vol-range"
                />
                <button onClick={() => send("mute", !s?.muted)} aria-label={s?.muted ? tr("common.unmute") : tr("common.mute")} className={btn}>
                  <VolIcon size={15} />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "lyrics" && (
          <div className="flex h-full flex-col px-4 pt-1 pb-3">
            <div className="flex h-9 shrink-0 items-center gap-2.5 border-b border-white/[0.08] pb-1.5">
              <button onClick={() => send("sheet", "playing")} className="size-7 shrink-0 overflow-hidden rounded-[6px] bg-white/10">
                {t.thumb && <img src={art(t.thumb, 80)} alt="" className="size-full object-cover" />}
              </button>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-bold text-white">{t.title}</div>
                <div className="truncate text-[11px] text-white/55">{who}</div>
              </div>
              <div className="flex items-center gap-0.5">
                <button onClick={() => send("prev")} aria-label={tr("common.previous")} className={btn}><SkipBack size={14} className="fill-current" /></button>
                <button onClick={() => send("toggle")} aria-label={playing ? tr("common.pause") : tr("common.play")} className="press grid size-7 place-items-center rounded-full bg-white text-black">
                  {playing ? <Pause size={13} className="fill-current" /> : <Play size={13} className="ml-px fill-current" />}
                </button>
                <button onClick={() => send("next")} aria-label={tr("common.next")} className={btn}><SkipForward size={14} className="fill-current" /></button>
              </div>
            </div>
            <div className="min-h-0 flex-1 py-1">
              {s?.near ? (
                <Stack id={t.id} near={s.near} lead={40} className="notch-big h-full cursor-pointer text-center" onClick={() => send("sheet", "lyrics")} />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <Bars size={28} className="notch-eq-accent" />
                  <span className="text-[12px] font-medium text-white/45">{tr("notch.noSyncedLyrics")}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 text-[10px] font-medium text-white/45 tabular-nums">
              <span className="w-7 text-right">{fmt(time)}</span>
              <input
                data-seek
                type="range"
                aria-label={tr("common.seek")}
                min={0}
                max={s.duration || 0}
                step={0.1}
                value={time}
                disabled={!s.duration}
                onPointerDown={startSeek}
                onChange={(e) => {
                  const v = +e.target.value;
                  setSeeking(v);
                  if (drag.current.on) drag.current.pending = v;
                  else send("seek", v);
                }}
                onKeyUp={() => !drag.current.on && setSeeking(undefined)}
                style={fill(time, s.duration ?? 0)}
                className="notch-scrub flex-1"
              />
              <span className="w-8">{p.remaining ? fmtLeft(time, s.duration) : fmt(s.duration)}</span>
            </div>
          </div>
        )}

        {activeTab === "queue" && (
          <div className="flex h-full flex-col px-4 pt-1 pb-2.5">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.08] pb-1.5">
              <span className="text-[11px] font-bold tracking-[0.08em] text-white/50 uppercase">{tr("common.upNext")}</span>
              <div className="flex items-center gap-0.5">
                <button onClick={() => send("prev")} aria-label={tr("common.previous")} className={btn}><SkipBack size={14} className="fill-current" /></button>
                <button onClick={() => send("toggle")} aria-label={playing ? tr("common.pause") : tr("common.play")} className="press grid size-7 place-items-center rounded-full bg-white text-black">
                  {playing ? <Pause size={13} className="fill-current" /> : <Play size={13} className="ml-px fill-current" />}
                </button>
                <button onClick={() => send("next")} aria-label={tr("common.next")} className={btn}><SkipForward size={14} className="fill-current" /></button>
              </div>
            </div>
            <div className="mt-1.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden">
              {s?.next.length ? (
                s.next.slice(0, 4).map((song, i) => (
                  <button
                    key={`${song.id}:${i}`}
                    onClick={() => send("jump", s.index + 1 + i)}
                    style={{ animationDelay: `${0.04 + i * 0.03}s` }}
                    className="notch-in press group flex h-9 w-full min-w-0 items-center gap-2.5 rounded-xl px-1.5 text-left transition-colors hover:bg-white/[0.08]"
                  >
                    <span className="relative size-7 shrink-0 overflow-hidden rounded-[6px] bg-white/10">
                      {song.thumb && <img src={art(song.thumb, 80)} alt="" className="size-full object-cover" />}
                      <span className="absolute inset-0 grid place-items-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                        <Play size={11} className="ml-px fill-current text-white" />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-white/90">{song.title}</span>
                      <span className="block truncate text-[11px] text-white/45">{song.artists.map((a) => a.name).join(", ")}</span>
                    </span>
                  </button>
                ))
              ) : (
                <div className="grid h-full place-items-center text-[12px] text-white/45">{tr("notch.queueEmpty")}</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

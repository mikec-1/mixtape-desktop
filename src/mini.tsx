import { type CSSProperties, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow, LogicalSize, PhysicalSize } from "@tauri-apps/api/window";
import { Maximize2, Minimize2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useT } from "./i18n";
import type { MiniState, Remote } from "./store";
import { art } from "./yt";

// The mini player window: borderless and transparent (store.ts toggleMini), so this card is the
// whole window. Playback lives in the main window, which sends this its state.
// Imports only types from store, so this window never builds a second player.
const send = (...command: Remote) => void emit("remote", command);
const root = document.documentElement;
try { root.dataset.theme = JSON.parse(localStorage.settings ?? "{}").state?.theme ?? "system"; } catch { root.dataset.theme = "system"; }
root.style.background = document.body.style.background = "transparent";
// Always on top (store.ts toggleMini), and a panel (lib.rs float) so that includes other
// apps' full-screen spaces.
const win = getCurrentWindow();
// It opens hidden (store.ts toggleMini) and shows only once it's a panel: float swaps the window's class, and anything macOS
// started watching on the old class before that (the Touch Bar watches the focused window) crashes the app when it stops.
void invoke("float").then(() => win.show()).then(() => win.setFocus());
// Minimal or More, picked with the button by the close button and kept for next time; store.ts toggleMini opens it at that size.
// Its edges and corners drag it bigger or smaller, within limits (the same as store.ts's), and each look keeps the size you left it.
const sizes = { more: [380, 140], minimal: [320, 64] } as const;
const limits = { more: { min: [300, 120], max: [720, 260] }, minimal: { min: [240, 56], max: [640, 96] } } as const;
const saved = (look: keyof typeof sizes): readonly number[] => { try { return JSON.parse(localStorage[`mini-${look}`]) ?? sizes[look]; } catch { return sizes[look]; } };
const fill = (v: number, max: number) => ({ "--p": `${(v / max) * 100 || 0}%` }) as CSSProperties;
const fmt = (s = NaN) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");

export default function Mini() {
  const tr = useT();
  const [s, setS] = useState<MiniState>();
  const timeRef = useRef({ time: 0, duration: 0 });
  timeRef.current = { time: s?.time ?? 0, duration: s?.duration ?? 0 };
  useEffect(() => {
    const off = listen<MiniState>("player", (e) => (setS(e.payload), (document.documentElement.dataset.motion = e.payload.calm ? "reduce" : ""))) /* Reduce Motion, as the main window has it (index.css) */;
    const gone = () => send("miniVis", false);
    addEventListener("beforeunload", gone);
    send("miniVis", true);
    send("ready");
    return () => {
      removeEventListener("beforeunload", gone);
      gone();
      void off.then((f) => f());
    };
  }, []);
  useEffect(() => {
    if (s?.accent) root.style.setProperty("--accent-raw", s.accent);
  }, [s?.accent]);
  const [look, setLook] = useState<keyof typeof sizes>(() => { try { return localStorage.miniLook === "minimal" ? "minimal" : "more"; } catch { return "more"; } });
  const flip = () => {
    const next = look === "more" ? "minimal" : "more", { min, max } = limits[next], [w, h] = saved(next);
    try { localStorage.miniLook = next; } catch {}
    setLook(next);
    // Limits wide enough for both while it changes, so neither look's size is clamped by the other's.
    void win.setMinSize(new LogicalSize(Math.min(min[0], limits[look].min[0]), Math.min(min[1], limits[look].min[1])))
      .then(() => win.setMaxSize(new LogicalSize(Math.max(max[0], limits[look].max[0]), Math.max(max[1], limits[look].max[1]))))
      .then(() => win.setSize(new LogicalSize(w, h)))
      .then(() => win.setMinSize(new LogicalSize(min[0], min[1]))).then(() => win.setMaxSize(new LogicalSize(max[0], max[1])));
  };
  // The size you drag it to, kept for this look.
  useEffect(() => {
    const off = win.onResized(({ payload }: { payload: PhysicalSize }) => void win.scaleFactor().then((k) => { try { localStorage[`mini-${look}`] = JSON.stringify([Math.round(payload.width / k), Math.round(payload.height / k)]); } catch {} }));
    return () => void off.then((f) => f());
  }, [look]);
  // How many letters of the line being sung fit, so a long one comes in parts as it's sung (lyrics.ts lyricPart).
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => send("fit", Math.max(12, Math.floor(el.clientWidth / 7.4))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [look]);
  // Dragging or clicking along the bar, or ← and →, move through the song; space plays and pauses.
  const [seeking, setSeeking] = useState<number>();
  const drag = useRef<{ on: boolean; pending?: number; off?: () => void; settle?: ReturnType<typeof setTimeout> }>({ on: false });
  const finishSeek = (commit: boolean) => {
    drag.current.off?.();
    drag.current.off = undefined;
    if (!drag.current.on) return;
    drag.current.on = false;
    const target = drag.current.pending;
    drag.current.pending = undefined;
    clearTimeout(drag.current.settle);
    if (commit && target !== undefined) {
      send("seek", target);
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
  const startSeek = () => {
    if (!s?.duration) return;
    finishSeek(false);
    clearTimeout(drag.current.settle);
    drag.current.on = true;
    drag.current.pending = undefined;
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
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type === "range") return; // the bar takes its own arrows
      if (e.key === " ") e.preventDefault(), send("toggle");
      else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && timeRef.current.duration) e.preventDefault(), send("seek", Math.min(timeRef.current.duration, Math.max(0, timeRef.current.time + (e.key === "ArrowLeft" ? -5 : 5))));
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const scrub = (className: string) => (
    <input
      data-seek
      type="range"
      aria-label={tr("common.seek")}
      min={0}
      max={s?.duration || 0}
      step={0.1}
      value={time}
      disabled={!s?.duration}
      onPointerDown={startSeek}
      onChange={(e) => {
        const v = +e.target.value;
        setSeeking(v);
        if (drag.current.on) drag.current.pending = v;
        else send("seek", v);
      }}
      onBlur={() => !drag.current.on && setSeeking(undefined)}
      onKeyUp={() => !drag.current.on && setSeeking(undefined)}
      style={fill(time, s?.duration ?? 0)}
      className={className}
    />
  );
  const t = s?.track;
  const playing = s?.paused === false;
  const ns = s?.look === "nonchalant"; // Nonchalant: the main window's player in small (index.css .ns-mini)
  const side = "press grid size-9 place-items-center rounded-full text-ink/75 hover:text-ink";
  const hover = "press grid size-6 place-items-center rounded-full bg-ink/10 text-ink/70 hover:bg-ink/20 hover:text-ink";
  const play = (
    <button data-play onClick={() => send("toggle")} aria-label={s?.loading ? tr("common.loadingEllipsis") : playing ? tr("common.pause") : tr("common.play")} className="press grid size-10 shrink-0 place-items-center rounded-full bg-accent text-paper">
      {s?.loading ? <span aria-label={tr("common.loading")} className="dots"><i /><i /><i /></span> : playing ? <Pause size={17} className="fill-current" /> : <Play size={17} className="ml-0.5 fill-current" />}
    </button>
  );
  const words = (
    <div ref={box} data-tauri-drag-region className="min-w-0">
      <div data-tauri-drag-region className="truncate text-[15px] leading-tight font-bold">{t?.title ?? tr("mini.nothingPlaying")}</div>
      {/* The line being sung, in place of the artist, when the song has synced lyrics. */}
      {s?.line ? (
        <div key={s.part} data-tauri-drag-region className="animate-enter truncate text-[13px] font-semibold text-accent">{s.part || s.line}</div>
      ) : (
        <div data-tauri-drag-region className="truncate text-[13px] text-muted">{t ? t.artists.map((a) => a.name).join(", ") : tr("mini.pickSomething")}</div>
      )}
    </div>
  );
  return (
    <div
      data-tauri-drag-region
      data-look={ns ? "nonchalant" : undefined}
      className={`group relative flex h-screen overflow-hidden rounded-[18px] bg-paper text-ink select-none ${ns ? `ns-mini ${look}` : `classic-mini ${look}`}`}
    >
      <div className={`pointer-events-none aspect-square h-full shrink-0 ${t?.thumb ? "" : "ring-1 ring-ink/15 ring-inset"}`}>
        {t?.thumb && <img src={art(t.thumb, 300)} alt="" className="size-full object-cover" />}
      </div>
      {look === "minimal" ? (
        <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-1 pr-3 pl-3">
          <div data-tauri-drag-region className="min-w-0 flex-1">{words}</div>
          {play}
          <button onClick={() => send("next")} aria-label={tr("common.next")} className={side}><SkipForward size={18} className="fill-current" /></button>
          {scrub("absolute inset-x-0 -bottom-[6.5px] w-full")}
        </div>
      ) : (
      <div data-tauri-drag-region className="flex min-w-0 flex-1 flex-col justify-between py-3 pr-4 pl-4">
        {/* Clear of the buttons in the corner. */}
        <div data-tauri-drag-region className="min-w-0 pr-12">
          {words}
        </div>
        <div className="flex items-center justify-center gap-3">
          <button data-prev onClick={() => send("prev")} aria-label={tr("common.previous")} className={side}><SkipBack size={18} className="fill-current" /></button>
          {play}
          <button onClick={() => send("next")} aria-label={tr("common.next")} className={side}><SkipForward size={18} className="fill-current" /></button>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-muted tabular-nums">
          <span className="w-7 text-right">{fmt(time)}</span>
          {scrub("min-w-0 flex-1")}
          <span className="w-7">{fmt(s?.duration)}</span>
        </div>
      </div>
      )}
      {/* Over the cover in Minimal, where the right side is all buttons. */}
      <div className={`absolute flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 has-focus-visible:opacity-100 ${look === "minimal" ? "top-1.5 left-1.5" : "top-2 right-2"}`}>
        <button data-mini-ctrl onClick={flip} aria-label={look === "more" ? tr("mini.minimal") : tr("mini.more")} title={look === "more" ? tr("mini.minimal") : tr("mini.more")} className={hover}>
          {look === "more" ? <Minimize2 size={12} strokeWidth={2.5} /> : <Maximize2 size={12} strokeWidth={2.5} />}
        </button>
        <button data-mini-ctrl onClick={() => void win.close()} aria-label={tr("mini.close")} className={hover}>
          <X size={13} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}

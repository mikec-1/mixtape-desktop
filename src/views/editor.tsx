import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Play, Pause, SkipBack, Repeat, RotateCcw, X, Plus } from "lucide-react";
import { useStore, useSettings, usePaused, pause, back, notify, viewKey } from "../store";
import { useT } from "../i18n";
import { type Track, art } from "../yt";
import { clock } from "../local";
import { Loader, usePageHue, warn, mod } from "./core";
import { Switch } from "./settings";
import { type Recipe, type Sound, PRESETS, SPEED_MIN, SPEED_MAX, PITCH_MAX, plain, decode, fresh, peaks, moveHandle, lengthOf, isOriginal, remixName, remixLabel, saveRemix, soundOf, sameSound, usePresets, Preview } from "../remix";

// Times to a tenth, as an editor shows them: 1:02.3. Typed back as 1:02.3, or plain seconds.
const fmt = (s: number) => ((n) => `${Math.floor(n / 600)}:${String(Math.floor(n / 10) % 60).padStart(2, "0")}.${n % 10}`)(Math.max(0, Math.round(s * 10)));
const parseTime = (v: string) => ((a, b) => ((s) => (Number.isFinite(s) ? s : null))(b == null ? parseFloat(a) : parseFloat(a) * 60 + parseFloat(b)))(...(v.trim().split(":") as [string, string?]));
const num = (v: string) => ((n) => (Number.isFinite(n) ? n : null))(parseFloat(v.replace(",", ".").replace("−", "-")));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const Wave = ({ bars, className }: { bars: number[]; className: string }) => (
  <svg viewBox={`0 0 ${bars.length} 100`} preserveAspectRatio="none" aria-hidden className={`absolute inset-0 size-full ${className}`}>
    <path fill="currentColor" d={bars.map((b, i) => ((h) => `M${i + 0.15} ${50 - h / 2}h0.7v${h}h-0.7z`)(Math.max(2, b * 96))).join("")} />
  </svg>
);
// A number you can type exactly: Enter or leaving keeps it, Esc drops it, ↑/↓ step it (⇧ ten steps).
function Field({ label, text, commit, step, className = "" }: { label: string; text: string; commit: (v: string) => void; step?: (by: number) => void; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null), drop = useRef(false);
  return (
    <input aria-label={label} value={draft ?? text} spellCheck={false} autoComplete="off" onFocus={(e) => (setDraft(text), e.currentTarget.select())} onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (drop.current || draft == null || draft === text || commit(draft), (drop.current = false), setDraft(null))}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") e.preventDefault(), (drop.current = true), e.currentTarget.blur();
        else if (step && (e.key === "ArrowUp" || e.key === "ArrowDown")) e.preventDefault(), step((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1)), setDraft(null);
      }}
      className={`h-7 w-[4.5rem] rounded-[7px] bg-ink/[0.06] px-2 text-right font-mono text-[12.5px] tabular-nums outline-none [font-stretch:100%] focus:bg-paper focus:shadow-[inset_0_0_0_1px_var(--color-accent),0_0_0_3px_color-mix(in_oklab,var(--color-accent)_20%,transparent)] ${className}`} />
  );
}

// The song editor (right-click → Edit Song…; remix.ts), a page of its own: a big waveform with the trim and fades
// on it, transport, exact numbers by every slider, presets (yours too), A/B against the original and keyboard
// shortcuts. Everything here plays live through Preview and renders the same way when saved as a new song.
export function SongEditor({ t: trk }: { t: Track }) {
  const t = useT(), ns = useSettings((s) => s.look === "nonchalant"), page = `remix:${trk.id}`;
  const active = useStore((s) => !s.sheet && viewKey(s.stack.at(-1)!) === page), paused = usePaused(), mine = usePresets((s) => s.list);
  const [buf, setBuf] = useState<AudioBuffer | null>(null), [failed, setFailed] = useState(false);
  const [r, setR] = useState<Recipe | null>(null), [name, setName] = useState(""), [saving, setSaving] = useState(false), [playing, setPlaying] = useState(false);
  const [ab, setAb] = useState(false), [loop, setLoop] = useState(false), [naming, setNaming] = useState<string | null>(null);
  const preview = useRef<Preview | null>(null), wave = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), lit = useRef<HTMLDivElement>(null), pos = useRef<HTMLSpanElement>(null), stopDrag = useRef<(() => void) | undefined>(undefined);
  const hued = usePageHue(art(trk.thumb, 120) || undefined);
  useEffect(() => {
    let live = true;
    decode(trk).then((b) => live && (setBuf(b), setR(fresh(b.duration)), (preview.current = new Preview(b, fresh(b.duration)))), () => live && setFailed(true));
    return () => void ((live = false), stopDrag.current?.(), preview.current?.close(), (preview.current = null));
  }, [trk.id]);
  const bars = useMemo(() => (buf ? peaks(Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c))) : []), [buf]);
  const dur = buf?.duration ?? 1, pc = (s: number) => `${(s / dur) * 100}%`, R = r ?? fresh(dur);
  // A/B: the original's sound over the same trim and fades.
  useEffect(() => void (r && preview.current?.apply(ab ? { ...r, ...plain } : r)), [r, ab]);
  useEffect(() => void (preview.current && (preview.current.loop = loop)), [loop, buf]);
  // It stops when you leave the page or the player plays something.
  useEffect(() => void ((!active || !paused) && preview.current?.playing && (preview.current.pause(), setPlaying(false))), [active, paused]);
  // The playhead, the part played so far and the time follow the preview each frame, without React.
  const draw = (at: number) => {
    if (head.current) head.current.style.left = pc(at);
    if (lit.current && r) lit.current.style.clipPath = `inset(0 ${100 - (Math.max(at, r.start) / dur) * 100}% 0 ${(r.start / dur) * 100}%)`;
    if (pos.current) pos.current.textContent = fmt(at);
  };
  useEffect(() => {
    if (!playing) return void (preview.current && draw(preview.current.position));
    let id = 0;
    const frame = () => {
      const p = preview.current!, at = p.tick();
      draw(at);
      if (!p.playing) return setPlaying(false);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, r]);
  const toggle = () => {
    const p = preview.current;
    if (!p) return;
    if (p.playing) return p.pause(), setPlaying(false);
    pause(), p.play(), setPlaying(true);
  };
  const seek = (s: number) => preview.current && (preview.current.seek(clamp(s, R.start, R.end)), draw(preview.current.position));
  const put = (c: Partial<Recipe>) => setR((x) => x && { ...x, ...c });
  const at = (h: "start" | "end" | "in" | "out", s: number) => put(moveHandle(h, s, dur, R));
  // Dragging a handle moves it; a click anywhere else on the waveform plays from there.
  const down = (e: React.PointerEvent) => {
    if (!r || !wave.current) return;
    const box = wave.current.getBoundingClientRect(), x = (ev: { clientX: number }) => (clamp(ev.clientX - box.left, 0, box.width) / box.width) * dur;
    const h = (e.target as HTMLElement).closest<HTMLElement>("[data-h]")?.dataset.h as "start" | "end" | "in" | "out" | undefined;
    if (!h) return void seek(x(e));
    e.preventDefault(), (e.target as HTMLElement).setPointerCapture(e.pointerId);
    stopDrag.current?.();
    const go = (ev: PointerEvent) => setR((y) => y && { ...y, ...moveHandle(h, x(ev), dur, y) });
    const up = () => (removeEventListener("pointermove", go), removeEventListener("pointerup", up), removeEventListener("pointercancel", up), (stopDrag.current = undefined));
    stopDrag.current = up;
    addEventListener("pointermove", go), addEventListener("pointerup", up), addEventListener("pointercancel", up);
  };
  // Arrow keys move a focused handle a second at a time, ten with Shift.
  const key = (h: "start" | "end" | "in" | "out", s: number) => (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
    if (d) e.preventDefault(), at(h, s + d * (e.shiftKey ? 10 : 1));
  };
  const changed = !!r && !isOriginal(r, dur);
  const save = async () => {
    if (!r || !buf || saving || !changed) return;
    setSaving(true), preview.current?.pause(), setPlaying(false);
    try {
      await saveRemix(trk, r, name, buf);
      if (viewKey(useStore.getState().stack.at(-1)!) === page) back();
    } catch (e) {
      notify({ warn: true, text: t("remix.couldntSave"), detail: e instanceof Error ? e.message : String(e) });
      setSaving(false);
    }
  };
  // The page's keys, ahead of the app's (Space plays the preview, not the song; ←/→ move the playhead), only while it's in front.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.defaultPrevented || !r || useStore.getState().dialog || document.querySelector("[role=dialog]:not([data-sheet])")) return;
    const el = e.target as HTMLElement, typing = !!el.closest?.("input:not([type=range]), textarea, select, [contenteditable=true]");
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") return void (e.preventDefault(), save());
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    const pressing = !!el.closest?.("button, a, [role=switch]") && el.matches(":focus-visible"), p = preview.current!, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const own = !!el.closest?.("[data-h], input[type=range]"), arrow = k === "ArrowLeft" || k === "ArrowRight";
    const act = k === " " && !pressing ? toggle : k === "b" ? () => setAb((x) => !x) : k === "l" ? () => setLoop((x) => !x) : k === "i" ? () => at("start", p.position) : k === "o" ? () => at("end", p.position) : k === "Home" || (k === "Enter" && !pressing) ? () => seek(R.start) : arrow && !own ? () => seek(p.position + (k === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 10 : 1)) : null;
    if (!act || (e.repeat && !arrow)) return;
    e.preventDefault(), act();
  };
  useEffect(() => {
    if (!active) return;
    const on = (e: KeyboardEvent) => keys.current(e);
    addEventListener("keydown", on, true);
    return () => removeEventListener("keydown", on, true);
  }, [active]);

  const saveKeys = mod === "⌘" ? "⌘↩" : "Ctrl+Enter";
  const icon = "press grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink";
  const panel = ns ? "rounded-2xl bg-(--ns-raise) shadow-[inset_0_0_0_1px_var(--ns-ring)]" : "rounded-2xl bg-ink/[0.04]";
  const box = ns ? "divide-y divide-ink/[0.06] overflow-hidden rounded-xl bg-(--ns-raise) shadow-[inset_0_0_0_1px_var(--ns-ring)]" : "divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]";
  const group = (title: string, body: ReactNode) => (
    <section>
      <h3 className={ns ? "px-1 pb-2.5 font-mono text-[11px] font-semibold tracking-[0.04em] text-(--ns-dim) uppercase [font-stretch:100%]" : "px-1 pb-2 text-[13px] font-semibold text-muted"}>{title}</h3>
      <div className={box}>{body}</div>
    </section>
  );
  const reset = (label: string, on: boolean, go: () => void) => (
    <button type="button" onClick={go} tabIndex={on ? 0 : -1} aria-hidden={!on} aria-label={t("remix.reset", { name: label })} title={t("remix.reset", { name: label })} className={`${icon} size-6! ${on ? "" : "invisible"}`}>
      <RotateCcw size={13} />
    </button>
  );
  const row = "grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem_1.5rem] items-center gap-x-3 px-4 py-2 @max-md:grid-cols-[5rem_minmax(0,1fr)_4.5rem_1.5rem]";
  const slider = (o: { label: string; v: number; lo: number; hi: number; step: number; fine: number; text: string; parse: (s: string) => number | null; set: (v: number) => void; moved: boolean; reset: () => void; dim?: boolean }) => (
    <div className={row}>
      <span className="truncate text-[14px] text-muted">{o.label}</span>
      <input type="range" aria-label={o.label} min={o.lo} max={o.hi} step={o.step} value={o.v} onChange={(e) => o.set(+e.target.value)} style={{ "--p": `${((o.v - o.lo) / (o.hi - o.lo)) * 100}%` } as CSSProperties} className={`knob min-w-0 ${o.dim ? "opacity-45" : ""}`} />
      <Field label={o.label} text={o.text} commit={(s) => ((n) => n != null && o.set(clamp(n, o.lo, o.hi)))(o.parse(s))} step={(by) => o.set(clamp(+(o.v + by * o.fine).toFixed(3), o.lo, o.hi))} />
      {reset(o.label, o.moved, o.reset)}
    </div>
  );
  const pct = (label: string, k: "reverb" | "bass" | "muffle" | "pan") => ((v) => slider({ label, v, lo: 0, hi: 1, step: 0.01, fine: 0.01, text: `${Math.round(v * 100)}%`, parse: (s) => ((n) => n == null ? null : n / 100)(num(s)), set: (x) => put({ [k]: x }), moved: v >= 0.005, reset: () => put({ [k]: 0 }) }))(R[k] ?? 0);
  const time = (label: string, v: number, set: (s: number) => void, def: number) => (
    <div className="flex items-center gap-3 px-4 py-2">
      <span className="flex-1 truncate text-[14px] text-muted">{label}</span>
      <Field label={label} text={fmt(v)} commit={(s) => ((n) => n != null && set(n))(parseTime(s))} step={(by) => set(v + by * 0.1)} />
      {reset(label, Math.abs(v - def) >= 0.05, () => set(def))}
    </div>
  );
  const handle = (h: "start" | "end" | "in" | "out", s: number, label: string) => (
    <div data-h={h} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(s)} aria-valuetext={clock(s)} onKeyDown={key(h, s)} style={{ left: pc(s) }}
      className={`absolute z-10 -translate-x-1/2 cursor-ew-resize touch-none outline-none focus-visible:[&>span]:ring-2 focus-visible:[&>span]:ring-ink ${h === "start" || h === "end" ? "inset-y-0 grid w-4 place-items-center" : "top-0 grid size-4 place-items-center"}`}>
      {h === "start" || h === "end" ? <span className="relative grid h-full w-0.5 place-items-center bg-accent"><span className="h-7 w-2 rounded-full bg-accent shadow-[0_1px_4px_rgb(0_0_0/0.3)]" /></span> : <span className="size-2.5 rounded-full bg-paper ring-2 ring-accent" />}
    </div>
  );
  const tick = [5, 10, 15, 30, 60, 120].find((s) => dur / s <= 10) ?? 300, ticks = Array.from({ length: Math.floor(dur / tick) + 1 }, (_, i) => i * tick).filter((s) => !s || dur - s > tick * 0.4);
  const preset = (key: string, label: string, s: Sound, side?: ReactNode) => {
    const on = !!r && sameSound(soundOf(r), s);
    return (
      <div key={key} className="group/p flex items-center hover:bg-ink/[0.04]">
        <button type="button" disabled={!r} aria-pressed={on} onClick={() => put({ speed: s.speed, pitch: s.pitch, reverb: s.reverb, bass: s.bass, muffle: s.muffle ?? 0, pan: s.pan ?? 0 })} className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-4 text-left text-[14px] disabled:opacity-50">
          <span className={`size-1.5 shrink-0 rounded-full ${on ? "bg-accent" : ""}`} />
          <span className={`min-w-0 flex-1 truncate ${on ? "font-semibold text-accent" : ""}`}>{label}</span>
          <span className="font-mono text-[11px] text-muted tabular-nums [font-stretch:100%]">{s.speed.toFixed(2)}×</span>
        </button>
        <span className="w-4 shrink-0">{side}</span>
      </div>
    );
  };
  const shortcuts: [string[], string][] = [[[t("remix.spaceKey")], t("remix.playPause")], [["B"], t("remix.hearOriginal")], [["L"], t("remix.loop")], [["I"], t("remix.setStart")], [["O"], t("remix.setEnd")], [["←", "→"], t("remix.nudge")], [["↩"], t("remix.toStart")], [[saveKeys], t("profile.save")]];
  const follow = 12 * Math.log2(R.speed), st = (n: number) => t("remix.semitones", { n: `${n > 0.05 ? "+" : n < -0.05 ? "−" : ""}${Math.abs(n) < 0.05 ? 0 : +Math.abs(n).toFixed(1)}` });
  const Icon = playing ? Pause : Play;
  return (
    <div ref={hued} className={`@container mx-auto max-w-[1180px] animate-enter px-8 pt-16 pb-14 max-md:px-4 ${ns ? "ns-page" : ""}`}>
      <header className="flex items-end gap-5 max-md:flex-wrap">
        <div className={`size-[clamp(72px,9cqw,112px)] shrink-0 overflow-hidden rounded-xl ${trk.thumb ? "shadow-lg shadow-black/25" : "border border-ink/15"}`}>{trk.thumb && <img src={art(trk.thumb, 240)} alt="" className="size-full object-cover" />}</div>
        <div className="min-w-0 flex-1 pb-1">
          <p className="text-[13px] font-semibold text-muted">{t("remix.title")}</p>
          <h1 className="text-display mt-1 truncate text-[clamp(28px,4.4cqw,52px)] leading-[1.04] tracking-[-0.03em]">{trk.title}</h1>
          <p className="mt-1 truncate text-muted">{[trk.artists.map((a) => a.name).join(", "), trk.album].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1 pb-1">
          <button type="button" onClick={back} disabled={saving} className="press h-9 rounded-full px-4 text-sm font-semibold text-muted hover:text-ink disabled:opacity-50">{t("common.cancel")}</button>
          <button type="button" onClick={() => void save()} disabled={!changed || saving} title={changed ? `${t("profile.save")} (${saveKeys})` : t("remix.nothingChanged")} className={ns ? "ns-go h-10! gap-2! px-5! text-[14px]! disabled:opacity-50" : "press flex h-9 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-paper disabled:opacity-50"}>
            {saving && <Loader size={14} className="text-current" />}
            {saving ? t("remix.saving") : t("profile.save")}
          </button>
        </div>
      </header>

      <section className={`mt-7 p-4 ${panel}`}>
        {!r ? (
          <div className="grid h-[13.5rem] place-items-center text-muted">{failed ? t("remix.couldntLoad") : <span className="inline-flex items-center gap-2"><Loader size={14} /> {t("remix.loading")}</span>}</div>
        ) : (
          <>
            <div aria-hidden className="relative mb-1.5 h-4 font-mono text-[11px] text-muted tabular-nums [font-stretch:100%]">
              {ticks.map((s) => <span key={s} className={`absolute top-0 ${s ? "-translate-x-1/2" : ""}`} style={{ left: pc(s) }}>{clock(s)}</span>)}
            </div>
            <div ref={wave} onPointerDown={down} className="relative h-40 cursor-pointer touch-none select-none">
              {ticks.map((s) => <span key={s} aria-hidden className="absolute inset-y-0 w-px bg-ink/[0.06]" style={{ left: pc(s) }} />)}
              <div className="absolute inset-y-0 left-0 bg-ink/[0.05]" style={{ width: pc(r.start) }} />
              <div className="absolute inset-y-0 right-0 bg-ink/[0.05]" style={{ width: pc(dur - r.end) }} />
              {/* The bars three times: all of them faint, the part kept, and the part played in the accent. */}
              <Wave bars={bars} className="text-ink/15" />
              <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - (r.end / dur) * 100}% 0 ${(r.start / dur) * 100}%)` }}><Wave bars={bars} className={ab ? "text-ink/30" : "text-ink/50"} /></div>
              <div ref={lit} className="absolute inset-0" style={{ clipPath: "inset(0 100% 0 0)" }}><Wave bars={bars} className={ab ? "text-ink/70" : "text-accent"} /></div>
              <svg viewBox={`0 0 ${dur} 1`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible text-accent">
                <polyline points={`${r.start},1 ${r.start + r.fadeIn},0 ${r.end - r.fadeOut},0 ${r.end},1`} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeDasharray="3 3" opacity={r.fadeIn || r.fadeOut ? 0.8 : 0} />
              </svg>
              <div ref={head} className="pointer-events-none absolute inset-y-0 z-20 w-px bg-ink" style={{ left: pc(r.start), opacity: playing ? 1 : 0.4 }} />
              {handle("start", r.start, t("remix.trimStart"))}
              {handle("end", r.end, t("remix.trimEnd"))}
              {handle("in", r.start + r.fadeIn, t("remix.fadeIn"))}
              {handle("out", r.end - r.fadeOut, t("remix.fadeOut"))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1">
              <button type="button" onClick={toggle} aria-label={playing ? t("common.pause") : t("common.play")} title={`${playing ? t("common.pause") : t("common.play")} (${t("remix.spaceKey")})`} className={`press mr-1 grid size-10 place-items-center rounded-full ${ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-brand text-white"}`}>
                <Icon size={17} className={`fill-current ${playing ? "" : "ml-0.5"}`} />
              </button>
              <button type="button" onClick={() => seek(r.start)} aria-label={t("remix.toStart")} title={`${t("remix.toStart")} (↩)`} className={icon}><SkipBack size={16} /></button>
              <button type="button" onClick={() => setLoop(!loop)} aria-pressed={loop} aria-label={t("remix.loop")} title={`${t("remix.loop")} (L)`} className={`${icon} ${loop ? "text-accent!" : ""}`}><Repeat size={16} /></button>
              <span className="ml-2 font-mono text-[13px] tabular-nums [font-stretch:100%]"><span ref={pos}>{fmt(r.start)}</span><span className="text-muted"> / {fmt(dur)}</span></span>
              <button type="button" onClick={() => setAb(!ab)} aria-pressed={ab} title={`${t("remix.hearOriginal")} (B)`} className={`press ml-auto inline-flex h-8 items-center gap-2 rounded-full px-3 text-[13px] font-semibold transition-colors ${ab ? "text-accent shadow-[inset_0_0_0_1.5px_currentColor]" : "text-muted hover:text-ink"}`}>
                {t("remix.hearOriginal")}
              </button>
              <span className="ml-2 text-[13px] text-muted tabular-nums">{t("remix.long", { length: clock(lengthOf(r)) })}</span>
            </div>
          </>
        )}
      </section>

      {r && (
        <div className="mt-8 grid grid-cols-[15rem_minmax(0,1fr)] items-start gap-6 @max-3xl:grid-cols-1">
          <aside className="grid gap-6">
            {group(t("remix.presets"), PRESETS.map((p) => preset(p.key, t(p.key), p)))}
            {group(t("remix.yourPresets"), (
              <>
                {!mine.length && naming == null && <p className="px-4 py-2.5 text-[13px] text-muted">{t("remix.noPresets")}</p>}
                {mine.map((x) => preset(`mine:${x.name}`, x.name, x.sound, (
                  <button type="button" onClick={() => warn(t("remix.deletePresetAsk", { name: x.name }), t("remix.deletePreset"), () => usePresets.setState((s) => ({ list: s.list.filter((y) => y.name !== x.name) })))} aria-label={t("remix.deletePreset")} title={t("remix.deletePreset")} className="-ml-1 grid size-5 place-items-center rounded-full text-muted opacity-0 group-hover/p:opacity-100 hover:text-ink focus-visible:opacity-100"><X size={13} /></button>
                )))}
                {naming == null ? (
                  <button type="button" onClick={() => setNaming("")} className="flex w-full items-center gap-2 px-4 py-2 text-[14px] text-muted hover:text-ink"><Plus size={14} /> {t("remix.savePreset")}</button>
                ) : (
                  <form onSubmit={(e) => (e.preventDefault(), ((n) => usePresets.setState((s) => ({ list: [...s.list.filter((y) => y.name !== n), { name: n, sound: soundOf(r) }] })))(naming.trim() || remixLabel(r)), setNaming(null))} className="flex items-center gap-2 py-1.5 pr-2 pl-3">
                    <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.preventDefault(), setNaming(null))} placeholder={remixLabel(r)} aria-label={t("remix.presetName")} className="h-7 min-w-0 flex-1 rounded-[7px] bg-ink/[0.06] px-2 text-[13px] outline-none placeholder:text-muted focus:shadow-[inset_0_0_0_1px_var(--color-accent)]" />
                    <button type="submit" className="press h-7 rounded-full px-2.5 text-[13px] font-semibold text-accent">{t("profile.save")}</button>
                  </form>
                )}
              </>
            ))}
          </aside>
          <div className="grid gap-6">
            {group(t("remix.trim"), (
              <div className="grid grid-cols-2 divide-ink/10 @max-md:grid-cols-1 [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-ink/10 @max-md:[&>*:nth-child(n+2)]:border-t">
                {time(t("remix.trimStart"), r.start, (s) => at("start", s), 0)}
                {time(t("remix.trimEnd"), r.end, (s) => at("end", s), dur)}
                {time(t("remix.fadeIn"), r.fadeIn, (s) => at("in", r.start + s), 0)}
                {time(t("remix.fadeOut"), r.fadeOut, (s) => at("out", r.end - s), 0)}
              </div>
            ))}
            {group(t("remix.speedPitch"), (
              <>
                {slider({ label: t("remix.speed"), v: r.speed, lo: SPEED_MIN, hi: SPEED_MAX, step: 0.01, fine: 0.01, text: `${r.speed.toFixed(2)}×`, parse: num, set: (speed) => put({ speed }), moved: Math.abs(r.speed - 1) >= 0.005, reset: () => put({ speed: 1 }) })}
                {slider({ label: t("remix.pitch"), v: r.pitch ?? follow, lo: -PITCH_MAX, hi: PITCH_MAX, step: 1, fine: 0.1, text: st(r.pitch ?? follow), parse: num, set: (n) => put({ pitch: Math.round(n * 10) / 10 }), moved: r.pitch != null, reset: () => put({ pitch: null }), dim: r.pitch == null })}
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-[14px] text-muted">{t("remix.followsSpeed")}</span>
                  <Switch label={t("remix.followsSpeed")} on={r.pitch == null} onChange={(on) => put({ pitch: on ? null : Math.round(follow) })} />
                </div>
              </>
            ))}
            {group(t("remix.spaceTone"), (
              <>
                {pct(t("remix.reverb"), "reverb")}
                {pct(t("remix.bass"), "bass")}
                {pct(t("remix.muffle"), "muffle")}
                {pct(t("remix.pan"), "pan")}
              </>
            ))}
            {group(t("remix.output"), (
              <label className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-[6.5rem] shrink-0 text-[14px] text-muted @max-md:w-20">{t("remix.name")}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={remixName(trk.title, r)} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" />
              </label>
            ))}
          </div>
        </div>
      )}

      {r && (
        <footer className="mt-10 flex flex-wrap gap-x-6 gap-y-2.5 text-[13px] text-muted" aria-label={t("remix.shortcuts")}>
          {shortcuts.map(([ks, label]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              {ks.map((k) => <kbd key={k} className="keycap h-6! min-w-6! rounded-md! px-1.5! text-[11.5px]!">{k}</kbd>)}
              {label}
            </span>
          ))}
        </footer>
      )}
    </div>
  );
}

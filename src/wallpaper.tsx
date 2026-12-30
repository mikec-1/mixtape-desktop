import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import type { Line } from "./lyrics";
import { phrase, type Frame, type Update } from "./wallpaperState";
import "./wallpaper.css";

type Sample = Frame & { received: number };
const ready = (visible: boolean) => emitTo("main", "wallpaper-ready", visible);
const place = () => invoke("place_wallpaper").catch(e => emitTo("main", "wallpaper-error", String(e)));

// Decode before swapping scenes. Never hold the desktop hostage to a bad URL.
async function decode(url: string) {
  const image = new Image();
  image.src = url;
  let timer = 0;
  try {
    return await Promise.race([image.decode().then(() => url), new Promise<undefined>(resolve => {
      timer = window.setTimeout(() => resolve(undefined), 3500);
    })]);
  } catch { return undefined; }
  finally { clearTimeout(timer); }
}

export default function Wallpaper() {
  const [sample, show] = useState<Sample>(), [visible, setVisible] = useState(true);
  const placed = useRef(false);
  useEffect(() => {
    let active = true, seen = 0, current: Sample | undefined;
    let wasVisible = true;
    function visibility() {
      if (!placed.current) return;
      const on = !document.hidden;
      if (on === wasVisible) return;
      wasVisible = on;
      setVisible(on);
      void ready(on);
    }
    function receive(update: Update) {
      if (!active || update.seq <= seen) return;
      // A clock tick can overtake a larger scene payload. Never borrow words from
      // another generation, and leave the missing scene eligible for delivery.
      if (!update.scene && current?.generation !== update.generation) {
        void ready(!document.hidden);
        return;
      }
      const scene = update.scene ?? current?.scene;
      if (!scene) return;
      seen = update.seq;
      current = { ...update, scene, received: performance.now() };
      show(current);
    }
    const handlers = [
      listen<Update>("wallpaper-frame", e => receive(e.payload)),
      listen("wallpaper-sync", () => ready(true)),
      listen("screens", () => { if (placed.current) void place(); }),
    ];
    document.addEventListener("visibilitychange", visibility);
    void Promise.all(handlers).then(() => { if (active) void ready(true); });
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visibility);
      handlers.forEach(off => void off.then(f => f()));
    };
  }, []);
  useEffect(() => {
    if (!sample || placed.current) return;
    placed.current = true;
    void place();
  }, [sample]);
  if (!sample) return null;
  const { scene, calm, paused } = sample;
  const artOnly = paused || scene.coverOnly;
  return <main className="live-wall" data-still={calm || !visible} data-art-only={artOnly}>
    <Artwork cover={scene.cover} fallback={scene.fallback} />
    <Lyrics sample={sample} visible={visible} />
    <FadeThrough identity={artOnly ? undefined : scene.id} instant={calm || !visible} enter={520} exit={220}>
      <footer>
        <strong dir="auto">{scene.title}</strong>
        <span dir="auto">{scene.artist}</span>
      </footer>
    </FadeThrough>
  </main>;
}

// Artwork can finish after several skips. It never gates the title or lyric clock.
function Artwork({ cover: url, fallback }: { cover?: string; fallback?: string }) {
  const [layers, setLayers] = useState<{ id: number; url?: string }[]>([{ id: 0 }]);
  useEffect(() => {
    let active = true;
    function reveal(cover?: string) {
      if (!active) return;
      setLayers(stack => {
        const top = stack[stack.length - 1];
        return top.url === cover ? stack : [...stack, { id: top.id + 1, url: cover }];
      });
    }
    if (url) void decode(url).then(src => {
      if (active && !src && fallback && fallback !== url) return decode(fallback);
      return src;
    }).then(reveal);
    else reveal();
    return () => { active = false; };
  }, [url, fallback]);

  // Each incoming cover fades over the current composite. On a rapid skip keep
  // that composite intact until an opaque layer actually covers it.
  return <div className="live-art">
    {layers.map(({ id, url }) => <div key={id} onAnimationEnd={() => setLayers(stack => stack.filter(layer => layer.id >= id))}>
      {url && <img src={url} alt="" />}
    </div>)}
  </div>;
}

// Keep exactly one set of words on screen. While it fades out the target can
// change several times. At zero opacity render only the latest target.
function FadeThrough({ identity, instant, enter, exit, children }: {
  identity?: string; instant: boolean; enter: number; exit: number; children: ReactNode;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const previous = useRef<{ id: string; content: ReactNode } | undefined>(undefined);
  const [, refresh] = useState(0);
  const old = previous.current;
  const leaving = !!old && !instant && old.id !== identity;
  const id = leaving ? old.id : identity;
  useLayoutEffect(() => {
    if (!leaving) previous.current = identity === undefined ? undefined : { id: identity, content: children };
  });
  useLayoutEffect(() => {
    const el = layer.current;
    if (!el || instant) return;
    if (!leaving) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: enter, easing: "cubic-bezier(.22,.61,.36,1)" });
      return;
    }
    // If skipped mid-entrance, start here instead of jumping to full opacity.
    const opacity = Number(getComputedStyle(el).opacity);
    const fade = el.animate([{ opacity }, { opacity: 0 }], { duration: exit * opacity, easing: "ease-in-out", fill: "forwards" });
    fade.onfinish = () => {
      previous.current = undefined;
      refresh(n => n + 1);
    };
    return () => { fade.onfinish = null; fade.cancel(); };
  }, [id, leaving]);
  if (id === undefined) return null;
  return <div ref={layer} key={id} data-fade={leaving ? "out" : "in"}>{leaving ? old.content : children}</div>;
}

function Lyrics({ sample, visible }: { sample: Sample; visible: boolean }) {
  const { scene, calm, generation, rate } = sample;
  const lines = scene.lines ?? [];
  const [, redraw] = useState(0);
  const moving = visible && !sample.paused;
  const elapsed = moving ? Math.min(1, (performance.now() - sample.received) / 1000) : 0;
  const time = sample.time + elapsed * sample.rate;
  const { index, next } = phrase(lines, time, rate);
  useEffect(() => {
    if (!moving || elapsed >= 1 || !Number.isFinite(next)) return;
    const timer = setTimeout(() => redraw(n => n + 1), Math.max(8, (next - time) * 1000 / sample.rate));
    return () => clearTimeout(timer);
  }, [sample, time, moving, elapsed, next]);
  const duration = ((lines[index + 1]?.time ?? Infinity) - time) / rate;
  return <FadeThrough identity={sample.paused || index < 0 ? undefined : `${generation}:${scene.id}`} instant={calm || !visible}
    enter={Math.min(650, Math.max(140, duration * 450))} exit={index < 0 ? 540 : 320}>
    {index >= 0 && <Stack lines={lines} center={index} time={time} calm={calm} />}
  </FadeThrough>;
}

function Stack({ lines, center, time, calm }: { lines: Line[]; center: number; time: number; calm: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // Measure wrapped lines at their natural width. Stable line keys let each
  // phrase glide through the focal point without remounting the stack.
  useLayoutEffect(() => {
    const el = box.current!;
    const rows = Array.from(el.children) as HTMLElement[];
    const measure = () => {
      const gap = Math.min(el.clientHeight * .062, 54);
      let y = 0;
      const offsets = rows.map(row => {
        const d = Math.abs(Number(row.dataset.step)), scale = [1, .69, .5, .42][d];
        const height = row.offsetHeight * scale;
        const mid = y + height / 2;
        y += height + gap;
        return { mid, scale };
      });
      const origin = offsets[rows.findIndex(row => row.dataset.step === "0")]?.mid ?? 0;
      rows.forEach((row, i) => {
        const { mid, scale } = offsets[i];
        row.style.transform = `translateY(calc(-50% + ${mid - origin}px)) scale(${scale})`;
      });
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    rows.forEach(row => resize.observe(row));
    return () => resize.disconnect();
  }, [center, lines]);
  return <div ref={box} className="live-lyrics">
    {[-3,-2,-1,0,1,2,3].map(step => {
      const i = center + step, row = lines[i];
      if (!row?.text.trim() || Math.abs(row.time - lines[center].time) > 10) return null;
      const words = row.words;
      const timed = words && words.length > 1 && words.map(w => w.text).join("").trim() === row.text.trim();
      return <div key={i} data-step={step} dir="auto">{timed
        ? words.map((w, j) => <em key={j} data-dim={!step && !calm && time < w.time}>{w.text}</em>)
        : row.text}</div>;
    })}
  </div>;
}

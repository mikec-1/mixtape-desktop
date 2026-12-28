import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { SoundPoint } from "../discover";
import { useT } from "../i18n";

export type MapPick = SoundPoint;
const centre = { x: .5, y: .5 };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const axes = [
  ["discover.energetic", .5, 0], ["discover.chill", .5, 1],
  ["discover.familiar", 0, .5], ["discover.explore", 1, .5],
] as const;
const hints = [
  ["discover.upLeft", "discover.up", "discover.upRight"],
  ["discover.left", "discover.mapHelp", "discover.right"],
  ["discover.downLeft", "discover.down", "discover.downRight"],
] as const;

// Repaint only on input or resize. A smooth radial displacement keeps the
// magnified dots joined to the rest of the grid without a visible lens edge.
function Lens({ point }: { point: SoundPoint }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<(p: SoundPoint) => void>(() => {});
  const latest = useRef(point);
  useLayoutEffect(() => {
    const el = canvas.current!, ctx = el.getContext("2d");
    if (!ctx) return;
    const paint = ({ x, y }: SoundPoint) => {
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(3, window.devicePixelRatio);
      if (!w || !h) return;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const radius = Math.min(94, w * .23, h * .38);
      const step = Math.min(18, w / 17);
      ctx.fillStyle = "white";
      for (let i = w / 2 % step; i < w; i += step) {
        for (let j = h / 2 % step; j < h; j += step) {
          const dx = i - x * w, dy = j - y * h;
          const strength = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
          ctx.globalAlpha = (.23 + .65 * strength) * clamp((Math.hypot(dx, dy) - 10) / 6);
          ctx.beginPath();
          ctx.arc(i + dx * strength * .55, j + dy * strength * .55, 1 + 1.65 * strength, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    draw.current = paint;
    const observer = new ResizeObserver(() => paint(latest.current));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => { latest.current = point; draw.current(point); }, [point]);
  return <canvas ref={canvas} className="discover-grid" aria-hidden />;
}

export function DiscoverMap({ choose, onDrag, picked }: {
  choose: (answer: MapPick) => void; onDrag: (dragging: boolean) => void; picked: boolean;
}) {
  const tr = useT();
  const [point, setPoint] = useState(centre);
  const pointer = useRef<number | null>(null);
  const coords = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - rect.left) / rect.width), y: clamp((e.clientY - rect.top) / rect.height) };
  };
  const finish = (value: SoundPoint) => {
    if (picked) return;
    setPoint(value);
    choose(value);
  };
  const release = () => { pointer.current = null; onDrag(false); };
  const zone = (v: number) => v < .4 ? 0 : v > .6 ? 2 : 1;
  const hint = hints[zone(point.y)][zone(point.x)];
  return <>
    <div className="discover-map" role="group" aria-label={tr("discover.mapHelp")} data-picked={picked}
      style={{ "--x": point.x * 100 + "%", "--y": point.y * 100 + "%" } as CSSProperties}
      onPointerDown={e => {
        if (picked || !e.isPrimary || e.button || (e.target as Element).closest("button")) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        onDrag(true);
        setPoint(coords(e));
      }}
      onPointerMove={e => { if (pointer.current === e.pointerId) setPoint(coords(e)); }}
      onPointerUp={e => {
        if (pointer.current !== e.pointerId) return;
        const value = coords(e);
        release();
        if (zone(value.x) === 1 && zone(value.y) === 1) setPoint(centre);
        else finish(value);
      }}
      onLostPointerCapture={e => { if (pointer.current === e.pointerId) { release(); setPoint(centre); } }}>
      <div className="discover-field" aria-hidden>
        {axes.map(([key, x, y]) => <i key={key} style={{ opacity: .22 + .65 * ((x - .5) * (point.x - .5) + (y - .5) * (point.y - .5)) }} />)}
      </div>
      <Lens point={point} />
      {axes.map(([key, x, y]) => <button key={key} data-axis={key.split(".")[1]} onClick={() => finish({ x, y })}
        style={{ opacity: .78 + .85 * ((x - .5) * (point.x - .5) + (y - .5) * (point.y - .5)) }}>{tr(key)}</button>)}
      <div className="discover-dot" aria-hidden />
    </div>
    <p aria-live="polite"><span key={hint}>{tr(hint)}</span></p>
  </>;
}

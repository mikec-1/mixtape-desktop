// Nonchalant's made covers (the sketch's E+): 56 fine bars in the cover's colour drawn from a picture's light, over the picture's
// glow, with a dark scrim behind the words. A photo gives the picture; anything without one gets a soft cloud of light of its
// own, the same every time for the same name. Still covers are drawn once, when the app is idle, and kept as images; a cover
// only moves (its bars breathe) while it's hovered or playing, and never under Reduce Motion.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audio, calm, subscribeAudio, useSettings, useStore } from "./store";

const BN = 56, BW = 720;
type Pic = { base: Map<string, HTMLCanvasElement>; g: number[]; img: CanvasImageSource & { blob?: boolean } };
const rng = (name: string) => { let n = [...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7); return () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32; };
const canvas = (w: number) => Object.assign(document.createElement("canvas"), { width: w, height: w });
// How bright each cell of a picture is, stretched so its darkest and brightest twentieths reach the ends.
function grid(img: CanvasImageSource, n: number) {
  const x = canvas(n).getContext("2d", { willReadFrequently: true })!; x.drawImage(img, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, v: number[] = [];
  for (let i = 0; i < d.length; i += 4) v.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255);
  const s = [...v].sort((a, b) => a - b), lo = s[Math.floor(s.length * 0.05)], hi = s[Math.floor(s.length * 0.95)];
  return v.map((y) => Math.min(1, Math.max(0, (y - lo) / (hi - lo || 1))));
}
// A cloud of light, its own shape for every name.
function blob(name: string) {
  const rnd = rng(name), R = 180, c = canvas(R) as HTMLCanvasElement & { blob?: boolean };
  const lobes = Array.from({ length: 2 + Math.floor(rnd() * 3) }, () => ({ x: 0.32 + rnd() * 0.36, y: 0.26 + rnd() * 0.3, a: 0.1 + rnd() * 0.14, b: 0.07 + rnd() * 0.1, t: rnd() * Math.PI, w: 0.6 + rnd() * 0.4 }));
  const fx = 5 + rnd() * 6, fy = 5 + rnd() * 6, ph = rnd() * 6, f = new Float32Array(R * R); let top = 0;
  for (let i = 0; i < R * R; i++) {
    const X = (i % R) / R, Y = Math.floor(i / R) / R;
    let v = 0; for (const l of lobes) { const dx = X - l.x, dy = Y - l.y, u = dx * Math.cos(l.t) + dy * Math.sin(l.t), w = dy * Math.cos(l.t) - dx * Math.sin(l.t); v += l.w * Math.exp(-(u * u / (l.a * l.a) + w * w / (l.b * l.b)) / 2); }
    f[i] = v * (0.84 + 0.16 * Math.sin(X * fx + Math.sin(Y * fy + ph) * 2)); top = Math.max(top, f[i]);
  }
  const x = c.getContext("2d")!, d = x.createImageData(R, R);
  f.forEach((v, i) => { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255 * 0.88 * Math.min(1, v / top) ** 1.1; d.data[i * 4 + 3] = 255; });
  x.putImageData(d, 0, 0); c.blob = true; return c;
}
// The light behind the bars: a blurred copy of the cloud in its colour, or a plain glow behind a photo.
function wash(x: CanvasRenderingContext2D, img: Pic["img"], col: string) {
  if (!img.blob) { const g = x.createRadialGradient(BW * 0.5, BW * 0.38, 0, BW * 0.5, BW * 0.38, BW * 0.7); g.addColorStop(0, col + "55"); g.addColorStop(1, col + "00"); x.fillStyle = g; return x.fillRect(0, 0, BW, BW); }
  const y = canvas(BW).getContext("2d")!; y.drawImage(img, 0, 0, BW, BW); y.globalCompositeOperation = "multiply"; y.fillStyle = col; y.fillRect(0, 0, BW, BW);
  x.save(); x.filter = "blur(56px)"; x.globalAlpha = 0.6; x.globalCompositeOperation = "screen"; x.drawImage(y.canvas, 0, 0); x.restore();
}
function draw(p: Pic, col: string, c: HTMLCanvasElement, t?: number) {
  const x = c.getContext("2d")!, cell = BW / BN;
  let b = p.base.get(col);
  if (!b) { const y = (b = canvas(BW)).getContext("2d")!; y.fillStyle = "#0b0b0c"; y.fillRect(0, 0, BW, BW); wash(y, p.img, col); p.base.set(col, b); }
  x.drawImage(b, 0, 0); x.fillStyle = col; x.beginPath();
  for (let r = 0; r < BN; r++) for (let k = 0; k < BN; k++) {
    let v = Math.max(0, p.g[r * BN + k] - 0.14) / 0.86;
    if (t) v *= 0.74 + 0.26 * Math.sin(t / (210 + (k % 7) * 23) + k * 1.7 + r * 0.23);
    const h = v ** 0.8 * cell * 0.98;
    if (h >= 3) x.roundRect(k * cell + cell * 0.3, r * cell + (cell - h) / 2, cell * 0.4, h, cell * 0.2);
  }
  x.fill();
  let s = x.createLinearGradient(0, BW * 0.5, 0, BW); s.addColorStop(0, "#0000"); s.addColorStop(0.55, "#0009"); s.addColorStop(1, "#000e"); x.fillStyle = s; x.fillRect(0, 0, BW, BW);
  s = x.createRadialGradient(BW * 0.1, BW * 0.08, 0, BW * 0.1, BW * 0.08, BW * 0.42); s.addColorStop(0, "#000e"); s.addColorStop(0.5, "#0008"); s.addColorStop(1, "#0000"); x.fillStyle = s; x.fillRect(0, 0, BW, BW);
}

// A photo needs CORS to be read; one that won't load or can't be read gets the name's cloud instead.
const pics = new Map<string, Promise<Pic>>();
const cloud = (name: string): Pic => { const img = blob(name); return { img, g: grid(img, BN), base: new Map() }; };
// A wide picture (an artist's banner) is cut square around at (0–1 across), a little above the middle.
const square = (img: HTMLImageElement, at: number) => { const w = img.naturalWidth, h = img.naturalHeight, s = Math.min(w, h), c = canvas(BW); c.getContext("2d")!.drawImage(img, (w - s) * at, (h - s) * 0.3, s, s, 0, 0, BW, BW); return c; };
const pic = (src: string | undefined, name: string, at = 0.5) => {
  const key = src ? `${src}@${at}` : `cloud:${name}`;
  if (!pics.has(key)) pics.set(key, !src ? Promise.resolve().then(() => cloud(name)) : new Promise<Pic>((ok) => {
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => { try { const sq = square(img, at); ok({ img: sq, g: grid(sq, BN), base: new Map() }); } catch { ok(cloud(name)); } };
    img.onerror = () => ok(cloud(name)); img.src = src;
  }));
  return pics.get(key)!;
};
const hexOf = (colour: string) => { const v = getComputedStyle(document.documentElement).getPropertyValue(`--color-${colour}`).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : "#ff7a1a"; };

// Still covers, drawn one at a time when the app has a moment, so a page full of them never holds anything up.
const stills = new Map<string, Promise<string>>(), queue: (() => void)[] = [];
const idle = (f: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 16));
const pump = () => idle(() => { queue.shift()?.(); if (queue.length) pump(); });
const still = (src: string | undefined, name: string, col: string, at = 0.5) => {
  const key = `${src ? `${src}@${at}` : `cloud:${name}`}|${col}`;
  if (!stills.has(key)) stills.set(key, pic(src, name, at).then((p) => new Promise<string>((ok) => { queue.push(() => { const c = canvas(BW); draw(p, col, c); c.toBlob((b) => ok(b ? URL.createObjectURL(b) : c.toDataURL()), "image/webp", 0.85); }); if (queue.length === 1) pump(); })));
  return stills.get(key)!;
};

// The ones moving now share one frame loop.
const moving = new Map<HTMLCanvasElement, { p: Pic; col: string }>();
let tick = 0;
const loop = (t: number) => { for (const [c, m] of moving) draw(m.p, m.col, c, t); tick = moving.size ? requestAnimationFrame(loop) : 0; };

export function Bars({ src, name, colour, from, at = 0.5 }: { src?: string; name: string; colour: string; from?: string; at?: number }) {
  const col = hexOf(colour), [url, setUrl] = useState<string>(), [p, setP] = useState<Pic>(), [hover, setHover] = useState(false), me = useRef<HTMLSpanElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const on = useStore((s) => !!from && s.source === from && s.index >= 0), paused = useSyncExternalStore(subscribeAudio, () => audio.paused), still_ = useSettings((s) => calm(s));
  const live = !still_ && (hover || (on && !paused));
  useEffect(() => { let gone = false; still(src, name, col, at).then((u) => !gone && setUrl(u)); return () => void (gone = true); }, [src, name, col, at]);
  useEffect(() => { const g = me.current?.closest(".group"); if (!g) return; const a = () => setHover(true), b = () => setHover(false); g.addEventListener("pointerenter", a); g.addEventListener("pointerleave", b); return () => (g.removeEventListener("pointerenter", a), g.removeEventListener("pointerleave", b)); }, []);
  useEffect(() => setP(undefined), [src, name, at]); // a new picture (a weekly mix filling in) moves as itself
  useEffect(() => { if (live && !p) pic(src, name, at).then(setP); }, [live, p, src, name, at]);
  useEffect(() => { const c = cv.current; if (!live || !p || !c) return; moving.set(c, { p, col }); tick ||= requestAnimationFrame(loop); return () => void moving.delete(c); }, [live, p, col]);
  return (
    <span ref={me} className="ns-bars" style={{ background: `radial-gradient(70% 70% at 50% 38%, ${col}55, ${col}00) #0b0b0c` }}>
      {url && <img src={url} alt="" />}
      {live && p && <canvas ref={cv} width={BW} height={BW} />}
    </span>
  );
}

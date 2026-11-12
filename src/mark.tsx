// The logo's bars drawn for a box of size px, each edge on a half pixel (a Retina pixel), so small ones
// keep even widths and gaps instead of blurring unevenly. Heights keep the logo's shape.
const half = (n: number) => Math.round(n * 2) / 2, SHAPE = [14.95, 32.21, 55.93, 22.99, 41.86, 19.02];
export const bars = (size: number) => {
  const w = Math.max(1, half(size * 0.095)), g = Math.max(half(w * 0.6), half((size * 0.896 - 6 * w) / 5)), span = 6 * w + 5 * g, x0 = half((size - span) / 2);
  return SHAPE.map((h, i) => ({ x: x0 + i * (w + g), w, h: Math.max(w, half((h / 57.35) * span)) }));
};
export const Mark = ({ size, className }: { size: number; className?: string }) => (
  <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden className={className}>{bars(size).map((b, i) => <rect key={i} x={b.x} y={half((size - b.h) / 2)} width={b.w} height={b.h} rx={b.w / 2} />)}</svg>
);
// The bars as spans, placed by margin from the box's left edge, so they keep their half-pixel places.
export const eqBars = (size: number) => bars(size).map((b, i, all) => <i key={i} style={{ width: b.w, height: b.h, marginLeft: i ? b.x - all[i - 1].x - all[i - 1].w : b.x }} />);

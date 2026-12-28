import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { lyricFrame, DISCOVER_SECONDS } from "../discover";
import { type Line, useLyrics } from "../lyrics";
import { calm, discoverClock, usePreview } from "../store";
import { type Track } from "../yt";

export function DiscoverVisual({ track }: { track: Track }) {
  const { paused, loading } = usePreview();
  const scene = useRef<HTMLDivElement>(null);
  const { value } = useLyrics(track);
  const lines = value?.synced && !value.instrumental ? value.lines : undefined;
  const [line, setLine] = useState(-1);
  useEffect(() => {
    if (loading) return;
    const el = scene.current!;
    const card = el.closest<HTMLElement>(".discover-card")!;
    let last = -2;
    const update = () => {
      const { time, elapsed, power } = discoverClock(track);
      const { index, rest } = lines ? lyricFrame(lines, time) : { index: -1, rest: true };
      const reduced = calm();
      if (index !== last) setLine(index), last = index;
      el.dataset.rest = String(rest);
      // The excerpt can loop in the middle of a phrase. Fade the text only,
      // keeping the lighting, artwork and player steady across the cut.
      const blend = Math.min(elapsed / .36, (DISCOVER_SECONDS - elapsed) / .44);
      el.style.setProperty("--loop", String(reduced ? 1 : Math.max(0, Math.min(1, blend))));
      const row = el.querySelector<HTMLElement>('[data-step="0"]');
      if (row && row.dataset.line === String(index) && lines?.[index]) {
        const phrase = lines[index], length = (lines[index + 1]?.time ?? phrase.time + 4) - phrase.time;
        const phase = Math.max(0, Math.min(1, (time - phrase.time) / Math.max(.6, length)));
        row.style.setProperty("--lift", String(reduced ? 1 : 1 + .022 * phase));
        row.querySelectorAll("em").forEach((word, j) => {
          word.dataset.lit = String(reduced || time >= (phrase.words?.[j]?.time ?? phrase.time));
        });
      }
      el.style.setProperty("--progress", String(Math.min(1, elapsed / DISCOVER_SECONDS)));
      card.style.setProperty("--pulse", String(reduced ? 0 : Math.min(1, power)));
    };
    update();
    if (paused) return;
    const timer = setInterval(update, 66);
    return () => clearInterval(timer);
  }, [track, lines, loading, paused]);
  return <div ref={scene} className="discover-scene" data-hold={!!(paused || loading)} aria-hidden>
    {lines?.[line] && <div className="discover-phrase"><FlowingLyrics lines={lines} index={line} /></div>}
    <div className="discover-progress" />
  </div>;
}

// Keep the same nodes as each phrase moves through the centre. Measure the
// untransformed lines so wrapped phrases have room on either side of the arc.
function FlowingLyrics({ lines, index }: { lines: Line[]; index: number }) {
  const box = useRef<HTMLDivElement>(null);
  const current = lines[index];
  const duration = Math.min(770, Math.max(160, ((lines[index + 1]?.time ?? current.time + 2) - current.time) * 350));
  // A single moving centre drives every row. Recompute the stack from the
  // current scales on each frame, so entering rows cannot pass moving ones.
  const cursor = useRef(index);
  useLayoutEffect(() => {
    const el = box.current!;
    const rows = Array.from(el.querySelectorAll("span"));
    const mid = rows.findIndex(row => row.dataset.step === "0");
    if (mid < 0) return;
    const start = cursor.current, from = performance.now();
    const animate = !calm() && Math.abs(index - start) <= 2;
    let frame = 0, gap = 0, heights: number[] = [];
    const draw = () => {
      const position = mid + cursor.current - index;
      let y = 0;
      const stack = rows.map((row, i) => {
        const distance = Math.min(3, Math.abs(i - position));
        const scale = distance < 1 ? 1 - .3 * distance : .7 - .18 * (distance - 1);
        const opacity = distance < 1 ? 1 - .65 * distance : distance < 2 ? .35 - .24 * (distance - 1) : .11 * (3 - distance);
        const tilt = Math.sign(position - i) * Math.min(35, distance * 20);
        const size = heights[i] * scale * 1.022;
        const centre = y + size / 2;
        y += size + gap;
        return { row, centre, scale, opacity, tilt };
      });
      const base = Math.max(0, Math.min(stack.length - 1, position));
      const low = Math.floor(base), high = Math.ceil(base);
      const origin = stack[low].centre + (stack[high].centre - stack[low].centre) * (base - low);
      for (const { row, centre, scale, opacity, tilt } of stack) {
        row.style.transform = `translateY(calc(-50% + ${centre - origin}px)) rotateX(${tilt}deg) scale(${scale})`;
        row.style.opacity = String(opacity);
      }
    };
    const measure = () => {
      gap = Math.max(8, el.clientHeight * .056);
      heights = rows.map(row => row.offsetHeight);
      draw();
    };
    const tick = (now: number) => {
      const t = animate ? Math.min(1, Math.max(0, (now - from) / duration)) : 1;
      cursor.current = start + (index - start) * t * t * (3 - 2 * t);
      draw();
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    measure();
    tick(from);
    // Window resize fires before the next animation frame, ahead of ResizeObserver.
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    rows.forEach(row => observer.observe(row));
    return () => { window.removeEventListener("resize", measure); observer.disconnect(); cancelAnimationFrame(frame); };
  }, [index, lines, duration]);
  return <div ref={box} className="discover-words" style={{ transitionDuration: duration + "ms" }}>
    {[-3, -2, -1, 0, 1, 2, 3].map(step => {
      const i = index + step, row = lines[i];
      if (!row?.text.trim() || Math.abs(row.time - current.time) > 10) return null;
      const timed = row.words && row.words.length > 1 && row.words.map(w => w.text).join("").trim() === row.text.trim();
      return <span key={i} data-step={step} data-line={i} dir="auto"><b>{timed
        ? row.words!.map((word, j) => <em key={j}>{word.text}</em>)
        : row.text}</b></span>;
    })}
  </div>;
}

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
      if (row && lines?.[index]) {
        const phrase = lines[index], length = (lines[index + 1]?.time ?? phrase.time + 4) - phrase.time;
        const phase = Math.max(0, Math.min(1, (time - phrase.time) / Math.max(.6, length)));
        row.style.setProperty("--lift", String(reduced ? 1 : 1 + .022 * phase));
        row.querySelectorAll("em").forEach((word, j) => {
          word.dataset.lit = String(reduced || time >= phrase.words![j].time);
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
  useLayoutEffect(() => {
    const el = box.current!;
    const rows = Array.from(el.querySelectorAll("span"));
    const position = () => {
      const mid = rows.findIndex(row => row.dataset.step === "0");
      if (mid < 0) return;
      const gap = Math.max(8, el.clientHeight * .056);
      const h = rows.map(row => row.offsetHeight);
      rows[mid].style.setProperty("--offset", "0px");
      for (const dir of [-1, 1]) {
        let edge = h[mid] / 2;
        for (let i = mid + dir; rows[i]; i += dir) {
          const size = h[i] * (Math.abs(i - mid) === 1 ? .7 : .52);
          rows[i].style.setProperty("--offset", dir * (edge + gap + size / 2) + "px");
          edge += gap + size;
        }
      }
    };
    position();
    const observer = new ResizeObserver(position);
    rows.forEach(row => observer.observe(row));
    return () => observer.disconnect();
  }, [index, lines]);
  return <div ref={box} className="discover-words" style={{ transitionDuration: duration + "ms" }}>
    {[-2, -1, 0, 1, 2].map(step => {
      const i = index + step, row = lines[i];
      if (!row?.text.trim() || Math.abs(row.time - current.time) > 10) return null;
      const timed = row.words && row.words.length > 1 && row.words.map(w => w.text).join("").trim() === row.text.trim();
      return <span key={i} data-step={step} dir="auto"><b>{timed
        ? row.words!.map((word, j) => <em key={j}>{word.text}</em>)
        : row.text}</b></span>;
    })}
  </div>;
}

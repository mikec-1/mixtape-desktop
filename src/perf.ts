import { useEffect, useState } from "react";
import { create } from "zustand";

// Performance budget (PLAN.md Week 4 / ROADMAP 0.7.0):
// cold start < 1000 ms to first paint, view switch < 100 ms, skip < 300 ms to sound.
export const BUDGET = { cold: 1000, view: 100, skip: 300, lyrics: 800, fps: 55 } as const;

type PerfState = {
  coldMs?: number;
  viewMs?: number;
  skipMs?: number;
  findMs?: number; // the part of the skip spent finding and starting the stream, before the page has sound to play
  lyricsMs?: number;
};

export const usePerf = create<PerfState>(() => ({}));

// A window opened hidden (at login, behind another app) holds its first frame until it's shown, which isn't a slow start: not counted.
let coldMarked = false, wasHidden = document.hidden;
document.addEventListener("visibilitychange", () => void (wasHidden ||= document.hidden), { once: true });
export function markColdPaint() {
  if (coldMarked) return;
  coldMarked = true;
  if (wasHidden) return;
  try {
    performance.mark("mixtape:cold-paint");
  } catch {}
  usePerf.setState({ coldMs: Math.round(performance.now()) });
}

let viewAt = 0;
export function startViewSwitch() {
  viewAt = performance.now();
  try {
    performance.mark("mixtape:view-start");
  } catch {}
}

export function endViewSwitch() {
  if (!viewAt) return;
  const ms = Math.max(0, Math.round(performance.now() - viewAt));
  viewAt = 0;
  try {
    performance.mark("mixtape:view-end");
    performance.measure("mixtape:view-switch", "mixtape:view-start", "mixtape:view-end");
  } catch {}
  usePerf.setState({ viewMs: ms });
}

let skipAt = 0;
export function startSkip() {
  skipAt = performance.now();
  try {
    performance.mark("mixtape:skip-start");
  } catch {}
}

// The stream is in hand (store.ts load): the rest of the skip is the page starting it.
export const markFound = () => skipAt && usePerf.setState({ findMs: Math.round(performance.now() - skipAt) });

export function endSkip() {
  if (!skipAt) return;
  const ms = Math.max(0, Math.round(performance.now() - skipAt));
  skipAt = 0;
  try {
    performance.mark("mixtape:skip-end");
    performance.measure("mixtape:skip", "mixtape:skip-start", "mixtape:skip-end");
  } catch {}
  usePerf.setState({ skipMs: ms });
}

// From asking for a song's lyrics to having them (from the cache or a source).
export function timeLyrics<T>(p: Promise<T>) {
  const at = performance.now();
  return p.finally(() => usePerf.setState({ lyricsMs: Math.round(performance.now() - at) }));
}

// While the panel shows: frames a second, the share of the last second's frames that ran late (the main thread busy:
// the closest a page gets to CPU load, since the webview's own processes and the GPU aren't open to it), and the JS heap where the engine says (Chromium only).
export function useFrames() {
  const [s, set] = useState<{ fps: number; late: number; heap?: number }>();
  useEffect(() => {
    let f = 0, last = performance.now(), from = last, gaps: number[] = [];
    const tick = (now: number) => {
      if (document.hidden) { gaps = []; from = last = now; f = requestAnimationFrame(tick); return; } // a hidden window draws a frame a second: not a slow one
      gaps.push(now - last); last = now;
      // Late against the screen's own pace, not 60 fps: Low Power Mode and some screens draw at 30, and that isn't a busy thread.
      if (now - from >= 1000) { const pace = Math.min(...gaps), heap = (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize; set({ fps: Math.round((gaps.length * 1000) / (now - from)), late: Math.round((gaps.filter((g) => g > pace * 1.5).length / gaps.length) * 100), heap: heap && Math.round(heap / 1048576) }); gaps = []; from = now; }
      f = requestAnimationFrame(tick);
    };
    f = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(f);
  }, []);
  return s;
}

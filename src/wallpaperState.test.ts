import { describe, expect, it } from "vitest";
import { phrase, sameScene, wallpaperFrame } from "./wallpaperState";

const a = { id: "a", title: "One", artist: "A" }, b = { ...a, id: "b" };
const clock = { local: true, time: 12, rate: 1, paused: false, generation: 1, calm: false };
const live = wallpaperFrame(undefined, clock, false, a)!;

describe("desktop wallpaper", () => {
  it("leaves a restored queue, preview or remote session alone", () => {
    expect(wallpaperFrame(undefined, { ...clock, paused: true }, false, a)).toBeUndefined();
    expect(wallpaperFrame(undefined, { ...clock, local: false }, false, a)).toBeUndefined();
    expect(wallpaperFrame(undefined, clock, true, a)).toBeUndefined();
    expect(live.scene).toBe(a);
  });
  it("holds a paused or ended song, supports seeking while held, then resumes", () => {
    const held = wallpaperFrame(live, { ...clock, paused: true, time: 29 }, false, a);
    expect(held).toMatchObject({ scene: a, paused: true, time: 29 });
    expect(wallpaperFrame(held, clock, false, a)).toEqual(live);
  });
  it("keeps the last frame through failed loads and skips until a new deck plays", () => {
    const next = { ...clock, generation: 2, time: 0 };
    const pending = wallpaperFrame(live, next, true, b);
    expect(pending).toEqual({ ...live, paused: true });
    expect(wallpaperFrame(pending, { ...next, paused: true }, false, b)).toEqual(pending);
    expect(wallpaperFrame(pending, next, false, b)?.scene).toBe(b);
    expect(wallpaperFrame(live, clock, false)).toMatchObject({ scene: a, paused: true });
  });
  it("refreshes when artwork or lyrics arrive later", () => {
    expect(sameScene(a, { ...a })).toBe(true);
    expect(sameScene(a, { ...a, cover: "x" })).toBe(false);
    expect(sameScene(a, { ...a, lines: [] })).toBe(false);
  });
  it("glides across short blank markers but clears long rests at the current speed", () => {
    const lines = [{ time: 1, text: "A" }, { time: 2, text: "" }, { time: 2.25, text: "B", end: 3 }, { time: 5, text: "C" }];
    expect(phrase(lines, 2.1)).toEqual({ index: 0, next: 2.25 });
    expect(phrase(lines, 3.5).index).toBe(-1);
    expect(phrase(lines, 3.5, 2).index).toBe(2);
    expect(phrase(lines, 4.6)).toEqual({ index: 3, next: 5 });
    expect(phrase(lines, 15).index).toBe(-1);
  });
  it("finds the next word, respects long breaks and jumps directly on seek", () => {
    const lines = [{ time: 2, text: "A B", words: [{ time: 2, text: "A " }, { time: 3, text: "B", end: 4 }] }, { time: 12, text: "C" }];
    expect(phrase(lines, 0)).toEqual({ index: -1, next: 1.48 });
    expect(phrase(lines, 2.5)).toEqual({ index: 0, next: 3 });
    expect(phrase(lines, 12)).toEqual({ index: 1, next: 18.12 });
    expect(phrase(lines, 8)).toEqual({ index: -1, next: 11.48 });
    expect(phrase([], 3).index).toBe(-1);
  });
});

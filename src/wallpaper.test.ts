import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import Wallpaper from "./wallpaper";
import type { Update } from "./wallpaperState";

const events = vi.hoisted(() => new Map<string, (e: { payload: Update }) => void>());
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, handler: (e: { payload: Update }) => void) => {
    events.set(name, handler);
    return () => events.delete(name);
  },
  emitTo: async () => {},
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => {} }));

const fades = new Map<Element, { onfinish: (() => void) | null }>();
beforeEach(() => {
  fades.clear();
  const animate = function(this: Element) {
    const fade = { onfinish: null, cancel() {} };
    fades.set(this, fade);
    return fade;
  };
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
  return () => { Reflect.deleteProperty(Element.prototype, "animate"); };
});
const finishFade = () => act(async () => {
  for (const fade of [...fades.values()]) fade.onfinish?.();
});

it("replaces the lyric DOM across skips and removes it completely on an instrumental", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const host = document.createElement("div"), root = createRoot(host);
  const send = (seq: number, title: string, text?: string) => act(async () => {
    events.get("wallpaper-frame")!({ payload: {
      seq, generation: seq, time: 1, rate: 1, paused: false, calm: false,
      scene: { id: String(seq), title, artist: "Test", lines: text ? [{ time: 0, text }] : undefined },
    } });
  });
  try {
    await act(async () => root.render(createElement(Wallpaper)));
    await send(1, "One Dance", "first line");
    await send(2, "Passionfruit", "second line");
    expect(host.querySelector(".live-lyrics")?.textContent).toBe("first line");
    expect(host.querySelector(".live-lyrics")?.parentElement?.dataset.fade).toBe("out");
    await finishFade();
    expect(host.querySelector("footer strong")?.textContent).toBe("Passionfruit");
    expect(host.querySelectorAll(".live-lyrics")).toHaveLength(1);
    expect(host.querySelector(".live-lyrics")?.textContent).toBe("second line");
    await send(3, "Instrumental");
    await finishFade();
    expect(host.querySelector(".live-lyrics")).toBeNull();
    await send(4, "Next", "fourth line");
    await send(2, "Passionfruit", "second line");
    expect(host.querySelector(".live-lyrics")?.textContent).toBe("fourth line");
    expect(host.querySelectorAll("footer")).toHaveLength(1);
    await send(5, "Skipped", "skip this");
    await send(6, "Final", "last line");
    expect(host.querySelector(".live-lyrics")?.textContent).toBe("fourth line");
    await finishFade();
    expect(host.querySelector(".live-lyrics")?.textContent).toBe("last line");
    expect(host.querySelectorAll(".live-lyrics")).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("keeps the visible covers through rapid skips until the new fade completes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const waiting = new Map<string, () => void>();
  vi.stubGlobal("Image", class {
    src = "";
    decode() { return new Promise<void>(resolve => waiting.set(this.src, resolve)); }
  });
  const host = document.createElement("div"), root = createRoot(host);
  let seq = 0;
  const send = (cover: string, paused = false) => act(async () => {
    events.get("wallpaper-frame")!({ payload: {
      seq: ++seq, generation: seq, time: 1, rate: 1, paused, calm: false,
      scene: { id: cover, title: cover, artist: "Test", cover },
    } });
  });
  const load = (url: string) => act(async () => { waiting.get(url)!(); });
  const finish = () => act(async () => {
    host.querySelector(".live-art > div:last-child")!.dispatchEvent(new Event("AnimationEvent" in window ? "animationend" : "webkitAnimationEnd", { bubbles: true }));
  });
  const covers = () => Array.from(host.querySelectorAll(".live-art img:first-child"), el => el.getAttribute("src"));
  try {
    await act(async () => root.render(createElement(Wallpaper)));
    await send("A");
    await load("A");
    await finish();
    await send("B");
    expect(covers()).toEqual(["A"]);
    await load("B");
    expect(covers()).toEqual(["A", "B"]);
    await send("C");
    await send("D");
    await load("D");
    await load("C");
    expect(covers()).toEqual(["A", "B", "D"]);
    await finish();
    expect(covers()).toEqual(["D"]);
    await send("D", true);
    expect(host.querySelector("main")?.dataset.artOnly).toBe("true");
    expect(covers()).toEqual(["D"]);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("fades to just the cover on pause and brings back the current words on resume", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("Image", class { decode() { return Promise.resolve(); } });
  const host = document.createElement("div"), root = createRoot(host);
  const send = (seq: number, paused: boolean, coverOnly = false) => act(async () => {
    events.get("wallpaper-frame")!({ payload: {
      seq, generation: 1, time: 1, rate: 1, paused, calm: false,
      scene: { id: "1", title: "Track", cover: "art", artist: "Test", coverOnly, lines: coverOnly ? undefined : [{ time: 0, text: "line" }] },
    } });
  });
  try {
    await act(async () => root.render(createElement(Wallpaper)));
    await send(1, false);
    const cover = host.querySelector(".live-art img");
    expect(cover).not.toBeNull();
    await send(2, true);
    await finishFade();
    expect(host.querySelector(".live-lyrics, footer")).toBeNull();
    expect(host.querySelector(".live-art img")).toBe(cover);
    expect(host.querySelectorAll(".live-art img")).toHaveLength(1);
    await send(3, false);
    expect(host.querySelector(".live-lyrics")?.textContent).toBe("line");
    expect(host.querySelector("footer strong")?.textContent).toBe("Track");
    expect(host.querySelector(".live-art img")).toBe(cover);
    await send(4, false, true);
    await finishFade();
    expect(host.querySelector("main")?.dataset.artOnly).toBe("true");
    expect(host.querySelector(".live-lyrics, footer")).toBeNull();
    expect(host.querySelector(".live-art img")).toBe(cover);
    await send(5, false);
    expect(host.querySelector(".live-lyrics")?.textContent).toBe("line");
    expect(host.querySelector("footer strong")?.textContent).toBe("Track");
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("uses a single still cover when the larger artwork fails to decode", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("Image", class {
    src = "";
    async decode() { if (this.src === "large") throw new Error("Unavailable"); }
  });
  const host = document.createElement("div"), root = createRoot(host);
  try {
    await act(async () => root.render(createElement(Wallpaper)));
    await act(async () => {
      events.get("wallpaper-frame")!({ payload: {
        seq: 1, generation: 1, time: 0, rate: 1, paused: false, calm: false,
        scene: { id: "1", title: "Track", artist: "Test", cover: "large", fallback: "regular" },
      } });
    });
    const images = host.querySelectorAll(".live-art img");
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute("src")).toBe("regular");
    expect(fades.has(images[0])).toBe(false);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

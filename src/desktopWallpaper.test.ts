import { expect, it, vi } from "vitest";
import { startWallpaper } from "./desktopWallpaper";
import type { Update } from "./wallpaperState";

const app = vi.hoisted(() => {
  const handlers = new Map<string, (e: { payload: boolean }) => void>();
  const subscribers = new Set<() => void>();
  const subscribe = (fn: () => void) => subscribers.add(fn);
  const settings = { wallpaperFor: [] as string[], wallpaperLyricsOff: [] as string[] };
  const clock = { time: 1, rate: 1, paused: true, local: true, generation: 1 };
  const queue = ["One Dance", "Passionfruit", "Third"].map((title, i) => ({ id: String(i), title, artists: [] }));
  const lyrics = queue.map(track => ({ synced: true, lines: [{ time: 0, text: "line-" + track.id }] }));
  const player = { queue, index: 0, loading: false };
  const frames: Update[] = [];
  const windows: string[] = [];
  return { lyrics, player, handlers, subscribers, subscribe, settings, clock, frames, windows };
});
vi.mock("@tauri-apps/api/event", () => ({
  listen: (name: string, fn: (e: { payload: boolean }) => void) => app.handlers.set(name, fn),
  emitTo: async (_: string, name: string, frame: Update) => { if (name === "wallpaper-frame") app.frames.push(frame); },
}));
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: class {
    static async getByLabel() { return app.windows.length ? { destroy: async () => app.windows.pop() } : null; }
    constructor(label: string) { app.windows.push(label); }
    once(name: string, fn: () => void) { if (name === "tauri://created") fn(); }
  },
}));
vi.mock("./store", () => ({
  useSettings: { subscribe: app.subscribe, getState: () => app.settings },
  useStore: { subscribe: app.subscribe, getState: () => app.player },
  audioElements: [], desktopClock: () => app.clock, subscribeAudio: app.subscribe, onSysCalm: app.subscribe, calm: () => false,
}));
vi.mock("./account", () => ({ useAccount: { subscribe: app.subscribe, getState: () => ({}) } }));
vi.mock("./lyrics", () => ({ lyricsNow: (track: { id: string }) => track.id === "2" ? null : app.lyrics[Number(track.id)], subscribeLyrics: app.subscribe, useMine: app, useTiming: app }));
vi.mock("./yt", () => ({ art: () => undefined }));
vi.mock("./i18n", () => ({ t: () => "" }));

it("starts only on play, sleeps while covered, catches up and tears down on disable", async () => {
  const refresh = async () => {
    app.subscribers.forEach(fn => fn());
    await new Promise(resolve => setTimeout(resolve, 0));
  };
  const ready = (payload: boolean) => app.handlers.get("wallpaper-ready")!({ payload });
  await startWallpaper();
  app.settings.wallpaperFor = ["local"];
  await refresh();
  expect(app.windows).toEqual([]);
  app.clock.paused = false;
  await refresh();
  expect(app.windows).toEqual(["wallpaper"]);
  expect(app.frames).toHaveLength(0);
  ready(true);
  expect(app.frames[0].scene?.title).toBe("One Dance");
  app.clock.paused = true;
  await refresh();
  expect(app.frames.at(-1)).toMatchObject({ paused: true, scene: undefined });
  ready(false);
  app.clock.time = 50;
  await refresh();
  expect(app.frames).toHaveLength(2);
  ready(true);
  expect(app.frames.at(-1)).toMatchObject({ time: 50, scene: { id: "0" } });
  // A covered desktop must get every track boundary even if the visible notification never arrives.
  ready(false);
  app.player.loading = true;
  app.player.index = 1;
  app.clock.generation++;
  await refresh();
  app.clock.paused = false;
  app.player.loading = false;
  await refresh();
  expect(app.frames.at(-1)?.scene).toMatchObject({ title: "Passionfruit", lines: [{ text: "line-1" }] });
  app.settings.wallpaperLyricsOff = ["local"];
  await refresh();
  expect(app.frames.at(-1)?.scene).toMatchObject({ coverOnly: true, lines: undefined });
  app.settings.wallpaperLyricsOff = [];
  await refresh();
  expect(app.frames.at(-1)?.scene).toMatchObject({ coverOnly: false, lines: [{ text: "line-1" }] });
  app.player.index = 2;
  app.clock.generation++;
  await refresh();
  expect(app.frames.at(-1)?.scene).toMatchObject({ title: "Third", lines: undefined });
  expect(app.windows).toEqual(["wallpaper"]);
  app.settings.wallpaperFor = [];
  await refresh();
  expect(app.windows).toEqual([]);
});

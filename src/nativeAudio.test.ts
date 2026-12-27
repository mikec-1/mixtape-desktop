import { beforeEach, describe, expect, it, vi } from "vitest";

const { calls, listeners, handlers } = vi.hoisted(() => ({
  calls: [] as { cmd: string; args?: unknown; resolveAt?: () => void }[],
  listeners: new Map<string, (ev: { payload: any }) => void>(),
  handlers: new Map<string, (args: unknown) => Promise<unknown>>(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (p: string) => `asset://localhost/${p}`,
  invoke: (cmd: string, args?: unknown) => {
    const h = handlers.get(cmd);
    if (h) return h(args);
    calls.push({ cmd, args });
    return Promise.resolve(cmd === "audio_stream_open" ? 1 : undefined);
  },
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (event: string, cb: (ev: { payload: any }) => void) => {
    listeners.set(event, cb);
    return () => listeners.delete(event);
  }),
  emitTo: vi.fn(async () => {}),
}));

vi.mock("./http", () => ({
  inApp: true,
  fetch: vi.fn(),
  itunes: vi.fn(),
  web: "",
  webHeaders: () => ({}),
}));

vi.mock("./yt", () => ({
  hear: vi.fn(async () => {}),
  soundStart: vi.fn(async () => 0),
  edges: {},
}));

vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" });

const { NativePlayer, playNativeStream } = await import("./nativeAudio");

const defer = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("nativeAudio IPC serialization and sequence filtering", () => {
  beforeEach(() => {
    calls.length = 0;
    handlers.clear();
  });

  it("serializes audio_stop before audio_stream_open on rapid track switch", async () => {
    const stopGate = defer<void>();
    const order: string[] = [];

    handlers.set("audio_stop", async () => {
      order.push("audio_stop:start");
      await stopGate.promise;
      order.push("audio_stop:end");
    });
    handlers.set("audio_stream_open", async (args) => {
      order.push("audio_stream_open");
      const seq = (args as { seq?: number })?.seq;
      queueMicrotask(() => {
        listeners.get("native-audio-event")?.({ payload: { slot: 0, seq, kind: "loadedmetadata", duration: 120 } });
      });
      return 42;
    });

    const player = new NativePlayer(0);
    player.removeAttribute("src");
    const playing = playNativeStream(
      player,
      { chunks: [Promise.resolve(new ArrayBuffer(8))], mime: "audio/webm; codecs=\"opus\"", loudness: 0 },
      0,
      true,
      "track-1",
    );

    await Promise.resolve();
    expect(order).toEqual(["audio_stop:start"]);

    stopGate.resolve();
    await playing;

    expect(order).toEqual(["audio_stop:start", "audio_stop:end", "audio_stream_open"]);
  });

  it("serializes audio_pause before audio_play on rapid pause then play", async () => {
    const pauseGate = defer<void>();
    const order: string[] = [];

    handlers.set("audio_pause", async () => {
      order.push("audio_pause:start");
      await pauseGate.promise;
      order.push("audio_pause:end");
    });
    handlers.set("audio_play", async () => {
      order.push("audio_play");
    });

    const player = new NativePlayer(0);
    player._markPlaying();
    player.pause();
    const playPromise = player.play();

    await Promise.resolve();
    expect(order).toEqual(["audio_pause:start"]);

    pauseGate.resolve();
    await playPromise;

    expect(order).toEqual(["audio_pause:start", "audio_pause:end", "audio_play"]);
  });

  it("ignores stale native-audio-event and state updates from older seq", async () => {
    let openedSeq = 0;
    handlers.set("audio_stream_open", async (args) => {
      openedSeq = (args as { seq?: number })?.seq ?? 0;
      return 99;
    });

    const player = new NativePlayer(0);
    // Advance once so we can test both seq=0 and seq=(openedSeq - 1) > 0 as stale sequences.
    player._nextSeq();
    const errors: unknown[] = [];
    const ended = vi.fn();
    player.addEventListener("error", (e) => errors.push(e));
    player.addEventListener("ended", ended);

    const streamPromise = playNativeStream(
      player,
      { chunks: [Promise.resolve(new ArrayBuffer(8))], mime: "audio/mp4", loudness: 0 },
      0,
      true,
      "track-2",
    );

    // Wait for audio_stream_open to be invoked and capture openedSeq
    await vi.waitFor(() => expect(openedSeq).toBeGreaterThan(1));

    // Stale events from previous sequences (both 0 and openedSeq - 1) must be ignored
    listeners.get("native-audio-event")?.({
      payload: { slot: 0, seq: 0, kind: "error", message: "stale failure 0" },
    });
    listeners.get("native-audio-event")?.({
      payload: { slot: 0, seq: openedSeq - 1, kind: "error", message: "stale failure" },
    });
    listeners.get("native-audio-event")?.({
      payload: { slot: 0, seq: openedSeq - 1, kind: "ended" },
    });
    listeners.get("native-audio-state")?.({
      payload: {
        decks: [
          { seq: openedSeq - 1, time: 99, duration: 99, paused: true, ended: true },
          { seq: 0, time: 0, duration: 0, paused: true, ended: false },
        ],
        spectrum: [],
      },
    });
    expect(errors).toHaveLength(0);
    expect(ended).not.toHaveBeenCalled();
    expect(player.currentTime).toBe(0);

    // Matching sequence resolves playNativeStream cleanly
    listeners.get("native-audio-event")?.({
      payload: { slot: 0, seq: openedSeq, kind: "loadedmetadata", duration: 200 },
    });
    await streamPromise;
    expect(player.duration).toBe(200);
    expect(player.paused).toBe(false);
  });

  it("clears player.src and pauses on pre-ready and post-ready stream failures", async () => {
    const player = new NativePlayer(0);
    const chunkGate = defer<ArrayBuffer>();
    let openedSeq = 0;

    handlers.set("audio_stream_open", async (args) => {
      openedSeq = (args as { seq?: number })?.seq ?? 0;
      return 77;
    });

    // Pre-ready chunk failure
    const failingStream = playNativeStream(
      player,
      { chunks: [chunkGate.promise], mime: "audio/mp4", loudness: 0 },
      0,
      true,
      "track-fail-pre",
    );
    await vi.waitFor(() => expect(openedSeq).toBeGreaterThan(0));
    expect(player.src).not.toBe("");
    chunkGate.reject(new Error("chunk failed"));
    await expect(failingStream).rejects.toThrow("chunk failed");
    expect(player.src).toBe("");
    expect(player.paused).toBe(true);

    // Post-ready chunk failure
    const lateGate = defer<ArrayBuffer>();
    let lateSeq = 0;
    handlers.set("audio_stream_open", async (args) => {
      lateSeq = (args as { seq?: number })?.seq ?? 0;
      return 88;
    });
    const postReadyStream = playNativeStream(
      player,
      { chunks: [Promise.resolve(new ArrayBuffer(8)), lateGate.promise], mime: "audio/mp4", loudness: 0 },
      0,
      true,
      "track-fail-post",
    );
    await vi.waitFor(() => expect(lateSeq).toBeGreaterThan(openedSeq));
    listeners.get("native-audio-event")?.({
      payload: { slot: 0, seq: lateSeq, kind: "loadedmetadata", duration: 180 },
    });
    await postReadyStream;
    expect(player.src).not.toBe("");
    expect(player.paused).toBe(false);

    const errs: string[] = [];
    player.addEventListener("error", (e) => errs.push(String((e as CustomEvent).detail)));
    lateGate.reject(new Error("mid-stream abort"));
    await vi.waitFor(() => expect(errs).toEqual(["mid-stream abort"]));
    expect(player.src).toBe("");
    expect(player.paused).toBe(true);
  });
});

it("routes a seek to the active native player slot", async () => {
  const player = new NativePlayer(1);
  player.src = "fixture";
  player.currentTime = 23;
  await vi.waitFor(() => expect(calls).toContainEqual({cmd:"audio_seek",args:{slot:1,secs:23}}));
});

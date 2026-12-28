import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { inApp } from "./http";
import { t } from "./i18n";
import { hear, soundStart, edges, type StreamOrigin } from "./yt";

export const useNativeAudio = inApp && typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);

type DeckState = { seq?: number; time: number; duration: number; paused: boolean; ended: boolean };
type NativeState = { decks: [DeckState, DeckState]; spectrum: number[] };
type NativeEvent = { slot: number; seq?: number; kind: string; duration?: number; message?: string };

const registry: (NativePlayer | undefined)[] = [undefined, undefined];
let liveSpectrum: number[] = [];
let lastEqKey = "";
let lastSpeedKey = "";
let listenersPromise: Promise<void> | undefined;

function ensureListeners(): Promise<void> {
  if (!useNativeAudio) return Promise.resolve();
  if (!listenersPromise) {
    listenersPromise = Promise.all([
      listen<NativeState>("native-audio-state", ({ payload }) => {
        liveSpectrum = payload.spectrum;
        const now = performance.now();
        for (let i = 0; i < 2; i++) {
          registry[i]?._syncState(payload.decks[i], now);
        }
      }),
      listen<NativeEvent>("native-audio-event", ({ payload }) => {
        registry[payload.slot]?._onEvent(payload);
      }),
    ])
      .then(() => {})
      .catch((e) => {
        listenersPromise = undefined;
        throw e;
      });
  }
  return listenersPromise;
}

export const nativeSpectrum = () => (useNativeAudio ? liveSpectrum : []);

export function syncNativeEq(eq: number[]) {
  if (!useNativeAudio) return;
  const key = eq.join(",");
  if (key === lastEqKey) return;
  lastEqKey = key;
  void invoke("audio_set_eq", { eq }).catch((e) => {
    lastEqKey = "";
    console.error("[nativeAudio] audio_set_eq failed:", e);
  });
}

export function syncNativeSpeed(speed: number, vinyl: boolean) {
  if (!useNativeAudio) return;
  const key = `${speed}:${vinyl ? 1 : 0}`;
  if (key === lastSpeedKey) return;
  lastSpeedKey = key;
  void invoke("audio_set_speed", { speed, vinyl }).catch((e) => {
    lastSpeedKey = "";
    console.error("[nativeAudio] audio_set_speed failed:", e);
  });
}

export function syncNativeNowPlaying(info: {
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  duration: number;
  elapsed: number;
  rate: number;
  playing: boolean;
}) {
  if (!useNativeAudio) return;
  void invoke("now_playing_set", {
    title: info.title,
    artist: info.artist,
    album: info.album ?? null,
    artwork: info.artwork ?? null,
    duration: Number.isFinite(info.duration) ? info.duration : 0,
    elapsed: Number.isFinite(info.elapsed) ? info.elapsed : 0,
    rate: info.rate,
    playing: info.playing,
  }).catch((e) => {
    console.error("[nativeAudio] now_playing_set failed:", e);
  });
}

export class NativePlayer extends EventTarget {
  readonly slot: number;
  #src = "";
  #paused = true;
  #duration = NaN;
  #time = 0;
  #syncPerf = 0;
  #rate = 1;
  #defaultRate = 1;
  #preservesPitch = true;
  #vol = 1;
  #streamId?: number;
  #seq = 0;
  #ops: Promise<void> = Promise.resolve();
  #localPauseUntil = 0;
  #localSeekUntil = 0;

  constructor(slot: number) {
    super();
    this.slot = slot;
    registry[slot] = this;
    void ensureListeners();
  }

  _enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.#ops.then(fn, fn);
    this.#ops = run.then(
      () => {},
      () => {},
    );
    return run;
  }

  get src() {
    return this.#src;
  }
  set src(v: string) {
    this.#src = v;
  }
  get currentSrc() {
    return this.#src;
  }
  get paused() {
    return this.#paused;
  }
  get duration() {
    return this.#duration;
  }
  get currentTime() {
    if (!this.#paused && this.#syncPerf > 0) {
      const est = this.#time + ((performance.now() - this.#syncPerf) / 1000) * this.#rate;
      return Number.isFinite(this.#duration) && this.#duration > 0 ? Math.min(this.#duration, Math.max(0, est)) : Math.max(0, est);
    }
    return this.#time;
  }
  set currentTime(v: number) {
    const next = Math.max(0, v);
    if (Number.isFinite(this.#duration) && this.#duration > 0 && next >= this.#duration - 0.05) {
      this.#time = this.#duration;
      this.#paused = true;
      this.#syncPerf = 0;
      const until = performance.now() + 250;
      this.#localPauseUntil = until;
      this.#localSeekUntil = until;
      if (this.#src) {
        void this._enqueue(() => invoke("audio_seek", { slot: this.slot, secs: this.#duration })).catch((e) => {
          console.error("[nativeAudio] audio_seek failed:", e);
        });
      }
      return;
    }
    this.#time = next;
    this.#syncPerf = performance.now();
    this.#localSeekUntil = this.#syncPerf + 150;
    if (this.#src) {
      void this._enqueue(() => invoke("audio_seek", { slot: this.slot, secs: next })).catch((e) => {
        console.error("[nativeAudio] audio_seek failed:", e);
      });
      this.dispatchEvent(new Event("timeupdate"));
    }
  }
  get volume() {
    return this.#vol;
  }
  set volume(v: number) {
    const clamped = Math.min(1, Math.max(0, v));
    this.#vol = clamped;
    void invoke("audio_set_volume", { slot: this.slot, volume: clamped }).catch((e) => {
      console.error("[nativeAudio] audio_set_volume failed:", e);
    });
  }
  get playbackRate() {
    return this.#rate;
  }
  set playbackRate(v: number) {
    this.#rate = v;
    syncNativeSpeed(this.#rate, !this.#preservesPitch);
  }
  get defaultPlaybackRate() {
    return this.#defaultRate;
  }
  set defaultPlaybackRate(v: number) {
    this.#defaultRate = v;
  }
  get preservesPitch() {
    return this.#preservesPitch;
  }
  set preservesPitch(v: boolean) {
    this.#preservesPitch = v;
    syncNativeSpeed(this.#rate, !this.#preservesPitch);
  }

  async play() {
    this.#paused = false;
    this.#syncPerf = performance.now();
    this.#localPauseUntil = this.#syncPerf + 150;
    await this._enqueue(() => invoke("audio_play", { slot: this.slot }));
    this.dispatchEvent(new Event("play"));
    this.dispatchEvent(new Event("playing"));
  }

  pause() {
    if (this.#paused) return;
    this.#time = this.currentTime;
    this.#paused = true;
    this.#syncPerf = 0;
    this.#localPauseUntil = performance.now() + 150;
    void this._enqueue(() => invoke("audio_pause", { slot: this.slot })).catch((e) => {
      console.error("[nativeAudio] audio_pause failed:", e);
    });
    this.dispatchEvent(new Event("pause"));
  }

  removeAttribute(name: string) {
    if (name !== "src") return;
    this._nextSeq();
    this.#src = "";
    this.#paused = true;
    this.#duration = NaN;
    this.#time = 0;
    this.#syncPerf = 0;
    void this._enqueue(() => invoke("audio_stop", { slot: this.slot })).catch((e) => {
      console.error("[nativeAudio] audio_stop failed:", e);
    });
  }

  load() {
    if (!this.#src) this.dispatchEvent(new Event("emptied"));
  }

  _nextSeq() {
    this._abortStream();
    return ++this.#seq;
  }

  _seq() {
    return this.#seq;
  }

  _markPlaying() {
    this.#paused = false;
    this.#syncPerf = performance.now();
    this.#localPauseUntil = this.#syncPerf + 150;
  }

  _setStream(id?: number) {
    this.#streamId = id;
  }

  _setMeta(src: string, duration?: number, start = 0) {
    this.#src = src;
    this.#duration = duration && duration > 0 ? duration : NaN;
    this.#time = start;
    this.#syncPerf = performance.now();
  }

  _abortStream() {
    if (this.#streamId !== undefined) {
      const id = this.#streamId;
      this.#streamId = undefined;
      void invoke("audio_stream_abort", { id }).catch(() => {});
    }
  }

  _syncState(s: DeckState, now: number) {
    if (!this.#src) return;
    if (s.seq !== undefined && s.seq !== this.#seq) return;
    const prevDur = this.#duration;
    if (s.duration > 0) this.#duration = s.duration;
    if (now >= this.#localSeekUntil) {
      this.#time = s.time;
      this.#syncPerf = now;
    }
    if (s.duration > 0 && s.duration !== prevDur) this.dispatchEvent(new Event("durationchange"));
    if (now >= this.#localPauseUntil && this.#paused !== s.paused) {
      this.#paused = s.paused;
      this.dispatchEvent(new Event(s.paused ? "pause" : "play"));
    }
    this.dispatchEvent(new Event("timeupdate"));
  }

  _onEvent(ev: NativeEvent) {
    if (ev.seq !== undefined && ev.seq !== this.#seq) return;
    if (ev.kind === "loadedmetadata") {
      if (ev.duration && ev.duration > 0) {
        this.#duration = ev.duration;
        this.dispatchEvent(new Event("durationchange"));
      }
      this.dispatchEvent(new Event("loadedmetadata"));
    } else if (ev.kind === "playing") {
      this.#paused = false;
      this.#syncPerf = performance.now();
      this.dispatchEvent(new Event("playing"));
    } else if (ev.kind === "ended") {
      this.#paused = true;
      this.#syncPerf = 0;
      this.dispatchEvent(new Event("ended"));
    } else if (ev.kind === "seeked") {
      this.#syncPerf = performance.now();
      this.dispatchEvent(new Event("seeked"));
    } else if (ev.kind === "error") {
      this.#paused = true;
      this.#src = "";
      this.#syncPerf = 0;
      this.dispatchEvent(new CustomEvent("error", { detail: ev.message }));
    }
  }
}

type StreamInput = {
  chunks: Promise<ArrayBuffer>[];
  mime: string;
  duration?: number;
  loudness: number;
  url?: string;
  kbps?: number;
  itag?: number;
  origin?: StreamOrigin;
  note?: string;
};

function waitReady(player: NativePlayer, isStale: () => boolean, onFail?: Promise<unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const check = setInterval(() => {
      if (isStale()) done(resolve);
    }, 50);
    const cleanup = () => {
      clearInterval(check);
      player.removeEventListener("loadedmetadata", onOk);
      player.removeEventListener("error", onErr);
    };
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };
    const onOk = () => done(resolve);
    const onErr = (e: Event) => {
      const msg = e instanceof CustomEvent && typeof e.detail === "string" ? e.detail : "Audio decode failed";
      done(() => reject(new Error(msg)));
    };
    player.addEventListener("loadedmetadata", onOk, { once: true });
    player.addEventListener("error", onErr, { once: true });
    void onFail?.then(undefined, (e) => done(() => reject(e instanceof Error ? e : new Error(String(e)))));
  });
}

export async function playNativeStream(
  player: NativePlayer,
  data: StreamInput,
  start = 0,
  autoplay = true,
  key?: string,
  isStale: () => boolean = () => false,
) {
  await ensureListeners();
  if (isStale()) return;
  const seq = player._nextSeq();
  const stale = () => isStale() || player._seq() !== seq;

  const chunks = data.chunks.length
    ? data.chunks
    : data.url
      ? [globalThis.fetch(data.url).then((r) => r.arrayBuffer())]
      : [];
  if (!chunks.length) throw new Error(t("nativeAudio.noStream"));

  const tokenSrc = `native:${player.slot}:${seq}:${key ?? ""}`;
  player._setMeta(tokenSrc, data.duration, start);

  let isReady = false;
  let rejectStream!: (reason: unknown) => void;
  const streamFailed = new Promise<never>((_, rej) => {
    rejectStream = rej;
  });
  streamFailed.catch(() => {});

  const ready = waitReady(player, stale, streamFailed);
  let streamId: number;
  try {
    streamId = await player._enqueue(() =>
      invoke<number>("audio_stream_open", {
        slot: player.slot,
        mime: data.mime,
        size: null,
        duration: data.duration && data.duration > 0 ? data.duration : null,
        start,
        autoplay,
        seq,
      }),
    );
  } catch (e) {
    rejectStream(e);
    await ready;
    return;
  }
  if (stale()) {
    void invoke("audio_stream_abort", { id: streamId }).catch(() => {});
    await ready;
    return;
  }
  player._setStream(streamId);

  const sends = chunks.map((p, i) =>
    p.then(async (buf) => {
      if (stale()) return buf;
      await invoke("audio_stream_chunk", buf, {
        headers: { "x-stream": String(streamId), "x-index": String(i) },
      });
      return buf;
    }),
  );

  void Promise.all(sends)
    .then(async (all) => {
      if (stale()) return;
      await invoke("audio_stream_end", { id: streamId }).catch(() => {});
      const blob = await new Blob(all).arrayBuffer();
      if (!stale()) await hear(player, blob, key).catch(() => {});
    })
    .catch((e) => {
      void invoke("audio_stream_abort", { id: streamId }).catch(() => {});
      if (!stale()) {
        if (isReady) {
          player._onEvent({ slot: player.slot, seq, kind: "error", message: e instanceof Error ? e.message : String(e) });
        } else {
          rejectStream(e);
        }
      }
    });

  try {
    await ready;
    isReady = true;
  } catch (e) {
    if (!stale()) player.removeAttribute("src");
    throw e;
  }
  if (autoplay && !stale() && player.paused) {
    player._markPlaying();
    player.dispatchEvent(new Event("play"));
  }
}

export async function playNativeFile(
  player: NativePlayer,
  path: string,
  start = 0,
  autoplay = true,
  key?: string,
) {
  await ensureListeners();
  if (/^(?:https?:\/\/|tauri:\/\/localhost\/)/.test(path)) {
    const buf = globalThis.fetch(path).then((r) => {
      if (!r.ok) throw new Error(t("nativeAudio.loadFailed", { status: r.status }));
      return r.arrayBuffer();
    });
    return playNativeStream(player, { chunks: [buf], mime: "", loudness: 0 }, start, autoplay, key);
  }

  const seq = player._nextSeq();
  const src = convertFileSrc(path);
  const stale = () => player._seq() !== seq || player.src !== src;
  player._setMeta(src, undefined, start);

  const bytes = fetch(src).then((r) => r.arrayBuffer());
  const opening = !start && key && !(key in edges) ? bytes.then(soundStart).catch(() => 0) : undefined;
  if (opening) {
    start = await Promise.race([opening, new Promise<number>((ok) => setTimeout(ok, 1000, 0))]);
    if (stale()) return;
    if (start && key && !(key in edges)) edges[key] = { from: start, to: 1e9 };
  }

  let rejectLoad!: (reason: unknown) => void;
  const loadFailed = new Promise<never>((_, rej) => {
    rejectLoad = rej;
  });
  loadFailed.catch(() => {});
  const ready = waitReady(player, stale, loadFailed);
  try {
    await player._enqueue(() => invoke("audio_load_file", { slot: player.slot, path, start, autoplay, seq }));
  } catch (e) {
    rejectLoad(e);
  }
  try {
    await ready;
  } catch (e) {
    if (!stale()) player.removeAttribute("src");
    throw e;
  }
  if (stale()) return;
  if (autoplay && player.paused) {
    player._markPlaying();
    player.dispatchEvent(new Event("play"));
  }
  void bytes.then((b) => hear(player, b, key)).catch(() => {});
}

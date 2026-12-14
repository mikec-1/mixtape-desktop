// Song edits (Mixtape §22, ported from its songEdit.ts): speed, pitch, reverb, bass boost and a trim with fades,
// rendered here from this computer's copy of the original into a new song in Local Files ("Song (Slowed + Reverb)")
// that keeps the original's cover. Only the recipe syncs (account.ts remix:<id>); each computer renders its own file.
import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { idb, songBytes } from "./store";
import { addedFiles, rescan, useLocal, type SongEdit } from "./local";
import { t as tr } from "./i18n";
import type { Track } from "./yt";

export const SPEED_MIN = 0.5, SPEED_MAX = 1.5, PITCH_MAX = 12, WAVE_BARS = 500;
// start and end: the part kept, in the original's seconds; fadeIn and fadeOut: how long each fade is, the same way.
// pitch: semitones, or null to follow the speed like a record. muffle (a low-pass, as through a wall) and pan (8D: the
// sound circling your head) came later, so older recipes have neither.
export type Recipe = { speed: number; pitch: number | null; reverb: number; bass: number; start: number; end: number; fadeIn: number; fadeOut: number; muffle?: number; pan?: number };
export type Remix = { id: string; of: Track; recipe: Recipe; title: string; at: number };
// The sound of an edit, its trim aside: what a preset sets.
export type Sound = Pick<Recipe, "speed" | "pitch" | "reverb" | "bass" | "muffle" | "pan">;
export const plain: Sound = { speed: 1, pitch: null, reverb: 0, bass: 0, muffle: 0, pan: 0 };
export const PRESETS = [
  { key: "remix.original", ...plain },
  { key: "remix.slowedReverb", ...plain, speed: 0.85, reverb: 0.35 },
  { key: "remix.slowed", ...plain, speed: 0.85 },
  { key: "remix.daycore", ...plain, speed: 0.75 },
  { key: "remix.spedUp", ...plain, speed: 1.2 },
  { key: "remix.nightcore", ...plain, speed: 1.35 },
  { key: "remix.bassBoosted", ...plain, bass: 0.6 },
  { key: "remix.eightD", ...plain, reverb: 0.2, pan: 0.8 },
  { key: "remix.muffled", ...plain, reverb: 0.3, muffle: 0.7 },
] as const;
export const soundOf = (r: Recipe): Sound => ({ speed: r.speed, pitch: r.pitch, reverb: r.reverb, bass: r.bass, muffle: r.muffle ?? 0, pan: r.pan ?? 0 });
export const sameSound = (a: Sound, b: Sound) => (Object.keys(plain) as (keyof Sound)[]).every((k) => (a[k] == null || b[k] == null ? a[k] == b[k] : near(a[k]!, b[k]!)));
// Your own presets, kept on this computer and cleared with the rest on an account switch (clearRemixes).
export const usePresets = create<{ list: { name: string; sound: Sound }[] }>()(persist(() => ({ list: [] as { name: string; sound: Sound }[] }), { name: "remixPresets", storage: createJSONStorage(() => idb) }));
export const fresh = (secs: number): Recipe => ({ speed: 1, pitch: null, reverb: 0, bass: 0, start: 0, end: secs, fadeIn: 0, fadeOut: 0 });

// The playback rate: the pitch's when it's set apart, and stretch makes up the rest of the speed.
export const rateOf = (r: Recipe) => (r.pitch == null ? r.speed : 2 ** (r.pitch / 12));
export const tempoOf = (r: Recipe) => r.speed / rateOf(r);
// Where the original's 0:00 falls in the new song, for its lyrics (lyrics.ts stretched, local.ts SongEdit lag).
export const lagOf = (r: Recipe) => -r.start / r.speed;
// How long the new song is, reverb's tail aside.
export const lengthOf = (r: Recipe) => Math.max(0, r.end - r.start) / r.speed;
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;
export const isOriginal = (r: Recipe, secs: number) => near(r.speed, 1) && near(r.pitch ?? 0, 0) && r.bass < 0.005 && r.reverb < 0.005 && (r.muffle ?? 0) < 0.005 && (r.pan ?? 0) < 0.005 && r.start < 0.05 && r.end > secs - 0.05 && !r.fadeIn && !r.fadeOut;

// What the edit is called (SongEdit.label in Mixtape): "Slowed + Reverb", "Nightcore + Bass Boosted", "Edit".
export function remixLabel(r: Recipe) {
  const slow = r.speed < 0.995, fast = r.speed > 1.005, wet = r.reverb >= 0.005;
  const tone = [...(r.pitch != null && Math.abs(r.pitch) >= 0.005 ? [tr(r.pitch < 0 ? "remix.pitchedDown" : "remix.pitchedUp")] : []), ...(r.bass >= 0.005 ? [tr("remix.bassBoosted")] : []), ...((r.muffle ?? 0) >= 0.005 ? [tr("remix.muffled")] : []), ...((r.pan ?? 0) >= 0.005 ? [tr("remix.eightD")] : [])];
  const pace = slow ? tr(wet ? "remix.slowedReverb" : r.speed <= 0.78 ? "remix.daycore" : "remix.slowed") : fast ? (wet ? tr("remix.spedUpReverb") : tr(r.speed >= 1.3 ? "remix.nightcore" : "remix.spedUp")) : wet ? tr("remix.reverb") : "";
  return [pace, ...tone].filter(Boolean).join(" + ") || tr("remix.edit");
}
export const remixName = (title: string, r: Recipe) => `${title} (${remixLabel(r)})`;

// Loudness of each of n slices (RMS over every channel), the loudest 1: the sheet's waveform.
export function peaks(channels: Float32Array[], n = WAVE_BARS) {
  const len = channels[0]?.length ?? 0, out = new Array<number>(n).fill(0);
  if (!len) return out;
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * len) / n), b = Math.max(a + 1, Math.floor(((i + 1) * len) / n));
    let sum = 0;
    for (const ch of channels) for (let k = a; k < b && k < len; k++) sum += ch[k] * ch[k];
    out[i] = Math.sqrt(sum / ((b - a) * channels.length));
  }
  const top = Math.max(...out) || 1;
  return out.map((p) => p / top);
}
// Clamps trim & fade handles so start <= end - min and fadeIn + fadeOut never exceed the kept span.
export function moveHandle(h: "start" | "end" | "in" | "out", s: number, dur: number, x: Recipe): Partial<Recipe> {
  const min = Math.min(1, dur / 4);
  if (h === "start") {
    const start = Math.min(Math.max(0, s), x.end - min), span = x.end - start;
    const fadeIn = Math.min(x.fadeIn, span), fadeOut = Math.min(x.fadeOut, span - fadeIn);
    return { start, fadeIn, fadeOut };
  }
  if (h === "end") {
    const end = Math.max(Math.min(dur, s), x.start + min), span = end - x.start;
    const fadeOut = Math.min(x.fadeOut, span), fadeIn = Math.min(x.fadeIn, span - fadeOut);
    return { end, fadeIn, fadeOut };
  }
  if (h === "in") return { fadeIn: Math.min(Math.max(0, s - x.start), x.end - x.start - x.fadeOut) };
  return { fadeOut: Math.min(Math.max(0, x.end - s), x.end - x.start - x.fadeIn) };
}
// The part kept, with straight fades in and out.
export function cut(channels: Float32Array[], rate: number, r: Recipe) {
  const len = channels[0]?.length ?? 0, a = Math.min(len, Math.max(0, Math.round(r.start * rate))), b = Math.max(a, Math.min(len, Math.round(r.end * rate)));
  const fin = Math.min(b - a, Math.round(r.fadeIn * rate)), fout = Math.min(b - a, Math.round(r.fadeOut * rate));
  return channels.map((ch) => {
    const out = ch.slice(a, b);
    for (let i = 0; i < fin; i++) out[i] *= i / fin;
    for (let i = 0; i < fout; i++) out[out.length - 1 - i] *= i / fout;
    return out;
  });
}
// 16-bit PCM WAV, channels interleaved: about 11 MB a minute at 48 kHz stereo.
export function wav(channels: Float32Array[], rate: number) {
  const ch = channels.length, n = channels[0]?.length ?? 0, out = new ArrayBuffer(44 + n * ch * 2), h = new DataView(out), pcm = new Int16Array(out, 44);
  const w = (o: number, s: string) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"), h.setUint32(4, 36 + n * ch * 2, true), w(8, "WAVEfmt "), h.setUint32(16, 16, true), h.setUint16(20, 1, true), h.setUint16(22, ch, true);
  h.setUint32(24, rate, true), h.setUint32(28, rate * ch * 2, true), h.setUint16(32, ch * 2, true), h.setUint16(34, 16, true), w(36, "data"), h.setUint32(40, n * ch * 2, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, channels[c][i]));
    pcm[i * ch + c] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

// Stretching runs on a worker (stretch.ts); a job's answer finds its promise by id.
let worker: Worker | undefined, jobs = 0;
const waiting = new Map<number, { ok: (c: Float32Array[]) => void; no: (e: Error) => void }>();
export function stretch(channels: Float32Array[], tempo: number): Promise<Float32Array[]> {
  if (Math.abs(tempo - 1) < 0.001) return Promise.resolve(channels);
  if (!worker) {
    worker = new Worker(new URL("./stretch.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ id: number; channels: Float32Array[] }>) => (waiting.get(data.id)?.ok(data.channels), waiting.delete(data.id));
    worker.onerror = () => {
      for (const j of waiting.values()) j.no(new Error(tr("remix.couldntPitch")));
      waiting.clear(), worker?.terminate(), (worker = undefined);
    };
  }
  const id = ++jobs, copies = channels.map((c) => c.slice()); // copies, since a buffer's own arrays can't be handed over
  worker.postMessage({ id, channels: copies, tempo }, copies.map((c) => c.buffer));
  return new Promise((ok, no) => waiting.set(id, { ok, no }));
}
const channelsOf = (b: AudioBuffer) => Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c));
const bufferOf = (channels: Float32Array[], rate: number) => {
  const b = new AudioBuffer({ numberOfChannels: channels.length, length: Math.max(1, channels[0]?.length ?? 0), sampleRate: rate });
  channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  return b;
};

// About 2.5 s of decaying stereo noise, a stand-in for Mixtape's large hall. Seeded, so every render matches.
function impulse(ctx: BaseAudioContext) {
  const len = Math.round(2.5 * ctx.sampleRate), b = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 7;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) (seed = (seed * 16807) % 2147483647), (d[i] = (seed / 1073741823.5 - 1) * (1 - i / len) ** 3);
  }
  return b;
}
// Mixtape's EQ, reverb and limiter into out: a 100 Hz shelf up to +10 dB, 5 dB quieter at full for headroom,
// reverb 60% wet at most, then a limiter that only works while the bass is up (a ratio of 1 leaves it alone).
// Before them a low-pass that closes from wide open to 400 Hz (muffle); after, a pan swung left and right once
// every 8 s (8D). Both sit in the preview and the render alike, so what you hear is what's saved.
function effects(ctx: BaseAudioContext, input: AudioNode, out: AudioNode) {
  const low = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(), dry = ctx.createGain(), wet = ctx.createGain(), verb = ctx.createConvolver(), limit = ctx.createDynamicsCompressor();
  const pan = ctx.createStereoPanner(), swing = ctx.createOscillator(), depth = ctx.createGain();
  low.type = "lowpass", (low.Q.value = Math.SQRT1_2), (shelf.type = "lowshelf"), (shelf.frequency.value = 100), (verb.buffer = impulse(ctx));
  limit.threshold.value = -3, (limit.knee.value = 0), (limit.attack.value = 0.001), (limit.release.value = 0.1);
  (swing.frequency.value = 0.125), swing.connect(depth).connect(pan.pan), swing.start();
  input.connect(low).connect(shelf), shelf.connect(dry).connect(limit), shelf.connect(verb).connect(wet).connect(limit), limit.connect(pan).connect(out);
  return (r: Recipe) => {
    const room = 10 ** ((-r.bass * 5) / 20);
    shelf.gain.value = r.bass * 10, (limit.ratio.value = r.bass >= 0.005 ? 20 : 1), (wet.gain.value = r.reverb * 0.6 * room), (dry.gain.value = (1 - r.reverb * 0.6) * room);
    (low.frequency.value = Math.min(ctx.sampleRate / 2, 20000 * 0.02 ** (r.muffle ?? 0))), (depth.gain.value = r.pan ?? 0);
  };
}
// The new song: the part kept, faded, stretched when the pitch is set apart, then played at its rate through the
// effects, with 2 s more for the reverb to ring out.
export async function render(buf: AudioBuffer, r: Recipe) {
  const rate = buf.sampleRate, played = await stretch(cut(channelsOf(buf), rate, r), tempoOf(r));
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(((played[0]?.length ?? 0) / rate / rateOf(r) + (r.reverb >= 0.005 ? 2 : 0)) * rate)), rate);
  const src = ctx.createBufferSource();
  src.buffer = bufferOf(played, rate), (src.playbackRate.value = rateOf(r));
  effects(ctx, src, ctx.destination)(r);
  src.start();
  return ctx.startRendering();
}
// The original's sound, at Opus's own 48 kHz so a stream isn't resampled; falls back to Rust when WebKit can't decode WebM/Opus or FLAC.
export async function decode(t: Track) {
  const raw = await songBytes(t);
  const ctx = () => new OfflineAudioContext(2, 1, 48000);
  try {
    return await ctx().decodeAudioData(raw.slice(0));
  } catch (e) {
    if (!("__TAURI_INTERNALS__" in window && /Mac/.test(navigator.userAgent))) throw e;
    const wavBuf = await invoke<ArrayBuffer>("audio_decode_wav", new Uint8Array(raw));
    return await ctx().decodeAudioData(wavBuf);
  }
}

// The sheet's live preview, in its own AudioContext. Positions are the original's seconds, before speed.
// A pitch set apart plays from a short stretched window (base to until), since a whole song takes a second or two.
export class Preview {
  private ctx = new AudioContext();
  private fade = this.ctx.createGain();
  private set = effects(this.ctx, this.fade, this.ctx.destination);
  private src: { node: AudioBufferSourceNode; gain: GainNode } | null = null;
  private on = false; // playing, or about to once its window is stretched
  private played: AudioBuffer;
  private tempo = 1;
  private base = 0;
  private until: number;
  private startedAt = 0;
  private offset = 0;
  private busy = false;
  private closed = false;
  loop = false; // at the end, back to the start and on, instead of stopping
  constructor(readonly buffer: AudioBuffer, private r: Recipe) {
    this.played = buffer, (this.until = buffer.duration);
    this.offset = r.start;
    this.set(r);
  }
  get playing() {
    return this.on;
  }
  get position() {
    return this.src ? Math.min(this.offset + (this.ctx.currentTime - this.startedAt) * this.r.speed, this.buffer.duration) : this.offset;
  }
  apply(r: Recipe) {
    this.offset = this.position, (this.startedAt = this.ctx.currentTime), (this.r = r), this.set(r);
    if (this.src) this.src.node.playbackRate.value = r.speed / this.tempo;
    this.fades(), this.load();
  }
  // Gets what's about to play ready, one window at a time and always for the latest pitch, so it follows the slider:
  // 6 s after a change, which takes a blink, then 20 s at a time before the last runs out.
  private load() {
    const tempo = tempoOf(this.r), p = this.position, rate = this.buffer.sampleRate;
    if (Math.abs(tempo - 1) < 0.001) return void (this.played !== this.buffer && this.swap(this.buffer, 1, 0, this.buffer.duration));
    const has = Math.abs(tempo - this.tempo) < 0.001 && p >= this.base && (p < this.until || this.until >= this.r.end);
    if (this.busy || this.closed || (has && (p < this.until - 3 || this.until >= this.r.end))) return;
    const a = Math.max(0, Math.floor((p - 0.05) * rate)), b = Math.min(this.buffer.length, a + (has ? 20 : 6) * rate), from = a / rate, to = b / rate;
    this.busy = true;
    stretch(channelsOf(this.buffer).map((c) => c.subarray(a, b)), tempo).then((c) => {
      this.busy = false;
      // Dropped if it's been moved elsewhere or back to the plain song meanwhile; a pitch that moved on still beats the last one.
      const q = this.position, whole = Math.abs(tempoOf(this.r) - 1) < 0.001;
      if (!this.closed && !whole && q >= from && (q < to || to >= this.r.end)) this.swap(bufferOf(c, rate), tempo, from, to);
      this.load();
    }, () => ((this.busy = false), this.pause()));
  }
  private swap(played: AudioBuffer, tempo: number, base: number, until: number) {
    this.stop(), (this.played = played), (this.tempo = tempo), (this.base = base), (this.until = until);
    if (this.on) this.start();
  }
  // The fades, as gain ramps from where it's playing now.
  private fades() {
    if (!this.src) return;
    const g = this.fade.gain, now = this.ctx.currentTime, p = this.position, { start, end, fadeIn, fadeOut, speed } = this.r;
    const at = (s: number) => now + Math.max(0, s - p) / speed, level = (s: number) => Math.max(0, Math.min(1, fadeIn ? (s - start) / fadeIn : 1, fadeOut ? (end - s) / fadeOut : 1));
    g.cancelScheduledValues(now), g.setValueAtTime(level(p), now);
    if (fadeIn && p < start + fadeIn) g.linearRampToValueAtTime(level(start + fadeIn), at(start + fadeIn));
    if (fadeOut) g.setValueAtTime(level(Math.max(p, end - fadeOut)), at(end - fadeOut)), g.linearRampToValueAtTime(0, at(end));
  }
  // Sound on and off at the current place, eased over a few ms so one window runs into the next without a click.
  private start() {
    if (this.offset < this.base || this.offset >= this.until) return; // load brings the window it needs
    const node = this.ctx.createBufferSource(), gain = this.ctx.createGain(), now = this.ctx.currentTime;
    node.buffer = this.played, (node.playbackRate.value = this.r.speed / this.tempo), node.connect(gain).connect(this.fade);
    gain.gain.setValueAtTime(0, now), gain.gain.setTargetAtTime(1, now, 0.005);
    node.onended = () => {
      if (this.src?.node !== node) return;
      const over = this.until >= this.r.end;
      this.src = null, (this.offset = over ? this.r.start : this.until), (this.on &&= !over || this.loop);
      if (over && this.on) this.start();
      this.load();
    };
    node.start(0, (this.offset - this.base) / this.tempo);
    this.src = { node, gain }, (this.startedAt = now), this.fades();
  }
  private stop() {
    if (!this.src) return;
    const { node, gain } = this.src, now = this.ctx.currentTime;
    this.offset = this.position, (this.src = null), gain.gain.setTargetAtTime(0, now, 0.005), node.stop(now + 0.04);
  }
  play() {
    if (this.on) return;
    if (this.offset < this.r.start || this.offset >= this.r.end - 0.05) this.offset = this.r.start;
    void this.ctx.resume();
    this.on = true, this.start(), this.load();
  }
  pause() {
    this.on = false, this.stop();
  }
  seek(s: number) {
    this.stop(), (this.offset = Math.min(Math.max(s, 0), this.buffer.duration));
    if (this.on) this.start();
    this.load();
  }
  // Called each frame while playing: past the end, it goes back to the start and stops (or plays on, looping).
  tick() {
    if (this.on && this.position >= this.r.end) this.loop ? this.seek(this.r.start) : (this.pause(), (this.offset = this.r.start));
    this.load();
    return this.position;
  }
  close() {
    this.closed = true, this.pause(), void this.ctx.close();
  }
}

// Recipes by id, synced. A remix's file on this computer is remix-<id>.wav among the downloads (offline.rs).
export const useRemixes = create<{ songs: Record<string, Remix> }>()(persist(() => ({ songs: {} as Record<string, Remix> }), { name: "remixes", storage: createJSONStorage(() => idb) }));
const fileName = (id: string) => `remix-${id}.wav`;
export const remixOf = (path?: string) => (path ? useRemixes.getState().songs[/remix-([\w-]+)\.wav$/.exec(path)?.[1] ?? ""] : undefined);
// How Local Files shows it: the original's artists, album and cover, its speed and where it starts for the lyrics.
export const remixEdit = (x: Remix): SongEdit => ({ title: x.title, artist: x.of.artists[0]?.name ?? "", feat: x.of.artists.slice(1).map((a) => a.name).join(", "), album: x.of.album ?? "", cover: x.of.thumb, speed: x.recipe.speed, lag: lagOf(x.recipe) });
const pathOf = (id: string) => invoke<string>("downloads_dir").then((d) => `${d}${d.includes("\\") ? "\\" : "/"}${fileName(id)}`);
async function make(x: Remix, buf?: AudioBuffer) {
  const out = await render(buf ?? (await decode(x.of)), x.recipe);
  await invoke("save_download", new Uint8Array(wav(channelsOf(out), out.sampleRate)), { headers: { "x-name": fileName(x.id) } });
  const path = await pathOf(x.id);
  useLocal.setState((s) => ({ folders: [...s.folders, path], skip: s.skip.filter((p) => p !== path), edits: { ...s.edits, [path]: remixEdit(x) } }));
  await rescan();
  if (!useLocal.getState().files[path]) throw new Error(tr("remix.couldntSave"));
  return path;
}
// Saves an edit as a new song in Local Files; it doesn't play (importing never does), an "Added" toast says where it went.
export async function saveRemix(of: Track, recipe: Recipe, title: string, buf?: AudioBuffer) {
  const x: Remix = { id: crypto.randomUUID(), of: { id: of.id, title: of.title, artists: of.artists, album: of.album, thumb: of.thumb, duration: of.duration, ...(of.file && { file: of.file }), ...(of.isrc && { isrc: of.isrc }) }, recipe, title: title.trim() || remixName(of.title, recipe), at: Date.now() };
  const path = await make(x, buf);
  useRemixes.setState((s) => ({ songs: { ...s.songs, [x.id]: x } }));
  addedFiles([path]);
  return path;
}
// Recipes synced from another computer are rendered here, one at a time, from this computer's copy of the original.
// ponytail: an edit of a file only renders where that file is; a playlist holding an edit points at one computer's path.
let rendering: Promise<void> = Promise.resolve();
export const renderMissing = () =>
  (rendering = rendering.then(async () => {
    const have = new Set(Object.keys(useLocal.getState().files).map((p) => /remix-([\w-]+)\.wav$/.exec(p)?.[1]));
    for (const x of Object.values(useRemixes.getState().songs)) if (!have.has(x.id) && (!x.of.file || useLocal.getState().files[x.of.file])) await make(x).catch(() => {});
  }));
// Taken out of Mixtape (local.ts removeFiles): the recipe goes everywhere, and the file from this computer.
export function dropRemixes(paths: string[]) {
  const ids = paths.map((p) => remixOf(p)?.id).filter((id): id is string => !!id);
  if (!ids.length) return;
  useRemixes.setState((s) => ({ songs: Object.fromEntries(Object.entries(s.songs).filter(([k]) => !ids.includes(k))) }));
  void invoke("delete_downloads", { names: ids.map(fileName) }).catch(() => {});
}
// Deletes every rendered remix file on disk and clears local remix recipes without emitting sync deletions.
export function clearRemixes() {
  const ids = Object.keys(useRemixes.getState().songs);
  useRemixes.setState({ songs: {} }), usePresets.setState({ list: [] });
  if (ids.length) void invoke("delete_downloads", { names: ids.map(fileName) }).catch(() => {});
}

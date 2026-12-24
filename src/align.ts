// Word timings from the song itself on the web: align.rs ported line for line, the same model run by onnxruntime-web
// in a worker (lyrics.ts alignHere), so the music and the page never wait on it. The model is fetched the first time
// and cached.
import * as ort from "onnxruntime-web/webgpu";
// Its runtime (a 25 MB file, over what Cloudflare will host) comes from the CDN too, at the version installed;
// vite.config.ts leaves it out of the build.
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;

// Two word finders. Where the graphics card does 16-bit maths, the desktop's, for any language spelt in Latin letters
// (197 MB here, seconds a song). It would take minutes on the browser's single CPU thread, so everything else gets the one
// that only knows English (95 MB), and hears other languages poorly.
// ponytail: phones stay on the small one, as the bigger one may not fit in a phone tab's memory; untested on one.
type Finder = { url: string; letters: string; first: number; space?: number }; // its letters from id first on, and "|" between words if it has one
const ANY: Finder = { url: "https://huggingface.co/onnx-community/mms-300m-1130-forced-aligner-ONNX/resolve/main/onnx/model_q4f16.onnx", letters: "AIENOUTSRMKLDGHYBPWCVJZF'QX", first: 4 };
const ENGLISH: Finder = { url: "https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/main/onnx/model_quantized.onnx", letters: "ETAONIHSRDLUMWCFGYPBVK'XJQZ", first: 5, space: 4 };
let finder = ENGLISH; // the one loaded
const pickFinder = async () => {
  const card = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) ? null : await (navigator as any).gpu?.requestAdapter().catch(() => null);
  return card?.features.has("shader-f16") ? ANY : ENGLISH;
};
const RATE = 16000, BLANK = 0, WORST = -6, LEAD = 0.18, PAUSE = 0.5, AFTER_PAUSE = 0.10, MAX_TAIL = 0.35, GAP = 0.85, PAD = 0.6, PAD_FIT = 0.3, FRAME = 0.02, SLIDE = 8, BETTER = 1, MAX_PATH_CELLS = 1_000_000;
type Line = { start: number; end: number; words: string[] };
type LogProbs = { data: Float32Array; frames: number; vocab: number };
type Early = [number, [number, number][] | null][]; // a line's place in the list, and its words
type Each = (lp: LogProbs, has: (from: number, to: number) => boolean) => void;
type PreparedLine = { start: number; end: number; tokens: number[] };

let session: Promise<ort.InferenceSession> | undefined;
let latestGen = 0;
const lpCache: { key: number; lp: LogProbs }[] = [];

const isCancelled = (gen?: number) => gen !== undefined && gen < latestGen;

function hashPcm(pcm: Float32Array): number {
  let h = (2166136261 ^ pcm.length) >>> 0;
  const step = Math.max(1, (pcm.length / 2048) | 0);
  for (let i = 0; i < pcm.length; i += step) {
    h = Math.imul(h ^ ((pcm[i] * 32768) | 0), 16777619) >>> 0;
  }
  return h;
}

async function load(use?: Finder): Promise<ort.InferenceSession> {
  finder = use ?? await pickFinder();
  const model = finder.url, cache = await caches.open("models"), got = await cache.match(model);
  const res = got ?? await fetch(model);
  if (!res.ok) throw new Error(`model ${res.status}`);
  // Kept only once it's all here, so a download cut off midway is never taken for the model.
  const bytes = new Uint8Array(await res.arrayBuffer());
  // No room to keep it still times this song. The other model, from before, is let go.
  if (!got) try { for (const k of await cache.keys()) if (k.url !== model) await cache.delete(k); await cache.put(model, new Response(bytes)); } catch (e) { console.warn("model not kept", e); }
  if (finder === ENGLISH) return ort.InferenceSession.create(bytes, { executionProviders: ["webgpu", "wasm"] });
  return ort.InferenceSession.create(bytes, { executionProviders: ["webgpu"] }).catch((e) => (console.warn("word finder didn't fit the graphics card", e), load(ENGLISH)));
}

async function open(gen?: number) {
  if (isCancelled(gen)) throw new Error("cancelled");
  const s = await (session ??= load().catch((e) => { session = undefined; throw e; }));
  if (isCancelled(gen)) throw new Error("cancelled");
  return s;
}
// The whole song heard, kept for the last two songs.
async function song(s: ort.InferenceSession, pcm: Float32Array, gen?: number, now?: () => number, each?: Each) {
  const key = hashPcm(pcm);
  let lp = lpCache.find((x) => x.key === key)?.lp;
  if (!lp) {
    lp = await hearAll(s, pcm, gen, now, each);
    if (lp.frames) {
      if (lpCache.length >= 2) lpCache.shift();
      lpCache.push({ key, lp });
    }
  }
  if (isCancelled(gen)) throw new Error("cancelled");
  return lp;
}

async function run(pcm: Float32Array, lines: Line[], alt?: Line[], slideOnly?: boolean, gen?: number, sampleOnly?: boolean, maxSlide?: number, now?: () => number, early?: (got: Early) => void): Promise<[number, ([number, number][] | null)[], boolean]> {
  const s = await open(gen);
  const limit = maxSlide ?? SLIDE;
  if (slideOnly && sampleOnly && !lpCache.some((x) => x.key === hashPcm(pcm))) {
    const [sampledLines, sampledLp] = await hearSampled(s, pcm, lines, gen);
    const by = sampledLines.length >= 2 && sampledLp.frames ? slide(sampledLp, sampledLines, limit, finder.space ? 0 : PAD_FIT) : 0;
    return [by, [], false];
  }
  // The any-language one isn't listened to past a line's end, where the next line's first word would count as its own and
  // slide the lyrics early (align.rs slide_within).
  const trim = finder.space ? 0 : PAD_FIT;
  // Each line's words as soon as the song around it is heard, once two lines or more fit best where the lyrics put them:
  // lyrics that may belong elsewhere in the song wait for all of it. The answer at the end replaces them all.
  const told = new Set<number>();
  const lp = await song(s, pcm, gen, now, early && !slideOnly ? (lp, has) => {
    const prep = prepareInside(lp, lines.filter((l) => has(l.start - limit - PAD_FIT, l.end + limit + PAD_FIT)), trim);
    if (prep.length < 2) return;
    let best = -Infinity, at = 0;
    for (let by = -limit; by <= limit; by += 0.25) { const f = fitsPrepared(lp, prep, by); if (f > best) [best, at] = [f, by]; }
    if (Math.abs(at) > PAD) return;
    const got = lines.flatMap((l, k): Early => (!told.has(k) && has(l.start - PAD, l.end + PAD) ? (told.add(k), [[k, align(lp, l, 0)]]) : []));
    if (got.length) early(got);
  } : undefined);
  let by = slide(lp, lines, limit, trim), other = false;
  if (slideOnly) return [by, [], false];
  if (alt) { const altBy = slide(lp, alt, limit, trim); if (perLetter(lp, alt, altBy) - perLetter(lp, lines, by) > BETTER) [lines, by, other] = [alt, altBy, true]; }
  return [by, lines.map((l) => align(lp, l, by)), other];
}

async function hear(s: ort.InferenceSession, clip: Float32Array): Promise<LogProbs> {
  // The model wants zero mean and unit variance.
  let mean = 0, v = 0;
  for (let i = 0; i < clip.length; i++) mean += clip[i];
  mean /= clip.length || 1;
  for (let i = 0; i < clip.length; i++) { const d = clip[i] - mean; v += d * d; }
  const sd = Math.max(Math.sqrt(v / (clip.length || 1)), 1e-5);
  const norm = new Float32Array(clip.length);
  for (let i = 0; i < clip.length; i++) norm[i] = (clip[i] - mean) / sd;
  const inTensor = new ort.Tensor("float32", norm, [1, clip.length]);
  let out: ort.InferenceSession.OnnxValueMapType | undefined;
  try {
    out = await s.run({ [s.inputNames[0]]: inTensor });
    const t = out[s.outputNames[0]], frames = t.dims[1] as number, vocab = t.dims[2] as number, logits = t.data as Float32Array;
    const data = new Float32Array(frames * vocab);
    for (let k = 0; k < frames; k++) {
      const off = k * vocab;
      let max = -Infinity;
      for (let j = 0; j < vocab; j++) if (logits[off + j] > max) max = logits[off + j];
      let sum = 0;
      for (let j = 0; j < vocab; j++) sum += Math.exp(logits[off + j] - max);
      const ln = Math.log(sum) + max;
      for (let j = 0; j < vocab; j++) data[off + j] = logits[off + j] - ln;
    }
    return { data, frames, vocab };
  } finally {
    try { inTensor.dispose(); } catch {}
    if (out) for (const tensor of Object.values(out)) try { tensor.dispose(); } catch {}
  }
}

// Which 20 s of the song to hear next: what's playing at that second, then what follows it, then what came before.
export function nextChunk(done: boolean[], at: number) {
  const k = done.indexOf(false, Math.min(Math.max(Math.trunc(at / 20), 0), done.length - 1));
  return k < 0 ? done.indexOf(false) : k;
}
// now: where the song is playing (s). each: called with what's heard so far, and whether that takes in all of a stretch (s).
async function hearAll(s: ort.InferenceSession, pcm: Float32Array, gen?: number, now = () => 0, each?: Each): Promise<LogProbs> {
  const step = 20 * RATE, pad = RATE, n = Math.trunc(pcm.length / RATE / FRAME);
  const done: boolean[] = new Array(Math.ceil(pcm.length / step)).fill(false);
  const has = (from: number, to: number) => done.slice(Math.max(Math.trunc(from / 20), 0), Math.trunc(to / 20) + 1).every(Boolean);
  let data: Float32Array | undefined;
  let vocab = 0, took = 0;
  for (let heard = 1; heard <= done.length; heard++) {
    if (isCancelled(gen)) throw new Error("cancelled");
    // Where it'll be playing once this part is heard, as slow computers take most of a part's length to hear it.
    const t = performance.now(), k = nextChunk(done, now() + took), c = k * step;
    const a = Math.max(c - pad, 0), b = Math.min(c + step + pad, pcm.length);
    const lp = await hear(s, pcm.subarray(a, b));
    postMessage({ part: ["listen", heard / done.length] });
    done[k] = true;
    if (!lp.frames) continue;
    if (!data) {
      vocab = lp.vocab;
      data = new Float32Array(n * vocab).fill(-10);
    }
    const per = (b - a) / lp.frames;
    for (let f = Math.ceil(c / RATE / FRAME); f < Math.min((c + step) / RATE / FRAME, n); f++) {
      const i = Math.min(Math.max(Math.trunc((f * FRAME * RATE - a) / per), 0), lp.frames - 1);
      data.set(lp.data.subarray(i * vocab, (i + 1) * vocab), f * vocab);
    }
    took = (performance.now() - t) / 1000;
    if (heard < done.length) each?.({ data, frames: n, vocab }, has);
  }
  return { data: data ?? new Float32Array(0), frames: data ? n : 0, vocab };
}

async function hearSampled(s: ort.InferenceSession, pcm: Float32Array, lines: Line[], gen?: number): Promise<[Line[], LogProbs]> {
  const step = 20 * RATE, pad = RATE, n = Math.trunc(pcm.length / RATE / FRAME), endS = n * FRAME;
  const valid = lines.filter((l) => Number.isFinite(l.start) && Number.isFinite(l.end) && l.end > l.start && l.start - SLIDE - PAD_FIT >= 0 && l.end + SLIDE + PAD_FIT <= endS);
  if (valid.length < 2) return [[], { data: new Float32Array(0), frames: 0, vocab: 0 }];
  const count = Math.min(valid.length, 12), sampled: Line[] = [];
  for (let i = 0; i < count; i++) sampled.push(valid[count === 1 ? 0 : Math.trunc((i * (valid.length - 1)) / (count - 1))]);
  const numChunks = Math.ceil(pcm.length / step), need = new Uint8Array(numChunks), chunkSec = step / RATE;
  for (const l of sampled) {
    const lo = Math.trunc(Math.max(l.start - SLIDE - PAD_FIT, 0) / chunkSec);
    const hi = Math.min(Math.trunc((l.end + SLIDE + PAD_FIT) / chunkSec), numChunks - 1);
    for (let k = lo; k <= hi; k++) need[k] = 1;
  }
  let data: Float32Array | undefined, vocab = 0;
  for (let chunkIdx = 0, c = 0; c < pcm.length; chunkIdx++, c += step) {
    if (!need[chunkIdx]) continue;
    if (isCancelled(gen)) throw new Error("cancelled");
    const a = Math.max(c - pad, 0), b = Math.min(c + step + pad, pcm.length);
    const lp = await hear(s, pcm.subarray(a, b));
    if (!lp.frames) continue;
    if (!data) {
      vocab = lp.vocab;
      data = new Float32Array(n * vocab).fill(-10);
    }
    const per = (b - a) / lp.frames;
    const fStart = Math.min(Math.ceil(c / RATE / FRAME), n), fEnd = Math.min(Math.ceil((c + step) / RATE / FRAME), n);
    for (let f = fStart; f < fEnd; f++) {
      const i = Math.min(Math.max(Math.trunc((f * FRAME * RATE - a) / per), 0), lp.frames - 1);
      data.set(lp.data.subarray(i * vocab, (i + 1) * vocab), f * vocab);
    }
  }
  return [sampled, { data: data ?? new Float32Array(0), frames: data ? n : 0, vocab }];
}

function prepareInside(lp: LogProbs, lines: Line[], trim = 0): PreparedLine[] {
  const end = lp.frames * FRAME;
  return lines
    .filter((l) => Number.isFinite(l.start) && Number.isFinite(l.end) && l.end > l.start && l.start - SLIDE - PAD_FIT >= 0 && l.end + SLIDE + PAD_FIT <= end)
    .map((l) => ({ start: l.start, end: trim ? Math.max(l.end - trim, l.start + FRAME) : l.end, tokens: spell(l.words)[0] }));
}

let scratchPrev = new Float32Array(0), scratchCurr = new Float32Array(0);
function ensureScratch(S: number) {
  if (scratchPrev.length < S) {
    scratchPrev = new Float32Array(S);
    scratchCurr = new Float32Array(S);
  }
}

function slide(lp: LogProbs, lines: Line[], limit = SLIDE, trim = 0) {
  const maxS = Math.max(0, Math.min(SLIDE, limit));
  if (maxS < 0.1) return 0;
  const prep = prepareInside(lp, lines, trim);
  if (!prep.length) return 0;
  const coarse: [number, number][] = [];
  for (let i = -Math.trunc(maxS * 4); i <= Math.trunc(maxS * 4); i++) { const s = i / 4; coarse.push([s, fitsPrepared(lp, prep, s)]); }
  coarse.sort((a, b) => b[1] - a[1]);
  const peaks: number[] = [];
  for (const [s] of coarse) if (peaks.every((p) => Math.abs(p - s) >= 0.75) && (peaks.push(s), peaks.length >= 2)) break;
  if (peaks.every((p) => Math.abs(p) >= 0.75)) peaks.push(0);
  let by = 0, best = -Infinity;
  for (const center of peaks) {
    for (let i = -7; i <= 7; i++) {
      const s = (Math.round(center * 20) + i) / 20;
      if (Math.abs(s) <= maxS) { const f = fitsPrepared(lp, prep, s); if (f > best) [by, best] = [s, f]; }
    }
  }
  if (by === 0) return 0;
  const baseScores = prep.map((l) => fitTokens(lp, l.start, l.end, l.tokens, 0));
  const bestScores = prep.map((l) => fitTokens(lp, l.start, l.end, l.tokens, by));
  const totalTokens = Math.max(1, prep.reduce((n, l) => n + l.tokens.length, 0));
  const baseSum = baseScores.reduce((a, b) => a + b, 0);
  const bestSum = bestScores.reduce((a, b) => a + b, 0);
  const baseAvg = baseSum / prep.length;
  const bestAvg = bestSum / prep.length;
  const basePerLetter = baseSum / totalTokens;
  const bestPerLetter = bestSum / totalTokens;
  const improved = baseScores.filter((b, i) => bestScores[i] > b).length;
  const consensus = prep.length < 4 || improved * 5 >= prep.length * 3;
  return bestPerLetter > -5.5 && bestPerLetter - basePerLetter > 0.35 && bestAvg - baseAvg > 6 && consensus ? by : 0;
}
function fitsPrepared(lp: LogProbs, prep: PreparedLine[], by: number) {
  if (!prep.length) return 0;
  let sum = 0;
  for (let i = 0; i < prep.length; i++) sum += fitTokens(lp, prep[i].start, prep[i].end, prep[i].tokens, by);
  return sum / prep.length;
}
function perLetter(lp: LogProbs, lines: Line[], by: number) {
  const prep = prepareInside(lp, lines);
  let sum = 0, total = 0;
  for (const l of prep) {
    sum += fitTokens(lp, l.start, l.end, l.tokens, by);
    total += l.tokens.length;
  }
  return sum / Math.max(total, 1);
}
function fitTokens(lp: LogProbs, start: number, end: number, tokens: number[], by: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(by) || end <= start) return -Infinity;
  const F = Math.fround; // f32 like align.rs, so a window edge lands on the same frame
  const a = Math.min(Math.trunc(F(Math.max(F(F(F(start) + F(by)) - F(PAD_FIT)), 0) / F(FRAME))), lp.frames);
  const b = Math.min(Math.trunc(F(Math.max(F(F(F(end) + F(by)) + F(PAD_FIT)), 0) / F(FRAME))), lp.frames);
  if (!tokens.length || b - a < tokens.length) return -1e4;
  const S = 2 * tokens.length + 1, { data, vocab } = lp;
  ensureScratch(S);
  let prev = scratchPrev, curr = scratchCurr;
  prev.fill(-Infinity, 0, S);
  const aOff = a * vocab;
  prev[0] = data[aOff + BLANK];
  prev[1] = data[aOff + tokens[0]];
  for (let t = a + 1; t < b; t++) {
    const off = t * vocab, fBlank = data[off + BLANK];
    curr[0] = prev[0] + fBlank;
    for (let s = 1; s < S; s++) {
      if (s % 2 === 0) curr[s] = (prev[s] >= prev[s - 1] ? prev[s] : prev[s - 1]) + fBlank;
      else {
        const k = (s - 1) >> 1, tok = tokens[k];
        const skip = k > 0 && tok !== tokens[k - 1] ? prev[s - 2] : -Infinity;
        let bestPrev = prev[s] >= prev[s - 1] ? prev[s] : prev[s - 1];
        if (skip > bestPrev) bestPrev = skip;
        curr[s] = bestPrev + data[off + tok];
      }
    }
    [prev, curr] = [curr, prev];
  }
  const last = prev[S - 1] >= prev[S - 2] ? prev[S - 1] : prev[S - 2];
  return last > -1e4 ? last : -1e4;
}

function spell(words: string[]): [number[], (number | null)[], boolean] {
  const hasSpaces = words.some((w) => w.endsWith(" "));
  const tokens: number[] = [], owner: (number | null)[] = [];
  let prevSpace = false;
  words.forEach((word, w) => {
    const start = tokens.length;
    let saw = false;
    for (let i = 0; i < word.length; i++) {
      const idx = finder.letters.indexOf(word[i]);
      if (idx >= 0) {
        if (finder.space && !saw && tokens.length && (!hasSpaces || prevSpace)) {
          tokens.push(finder.space);
          owner.push(null);
        }
        saw = true;
        tokens.push(idx + finder.first);
        owner.push(w);
      }
    }
    if (!saw && word.endsWith(" ") && tokens.length) prevSpace = true;
    else if (tokens.length > start) prevSpace = word.endsWith(" ");
  });
  return [tokens, owner, hasSpaces];
}

function path(lp: LogProbs, a: number, b: number, tokens: number[]): [number, number][] | null {
  const T = Math.max(0, b - a), J = tokens.length, S = 2 * J + 1;
  if (!J || T < J || T * S > MAX_PATH_CELLS) return null;
  const { data, vocab } = lp;
  let prev = new Float64Array(S).fill(-Infinity), curr = new Float64Array(S).fill(-Infinity);
  const back = new Uint8Array(T * S);
  const aOff = a * vocab;
  prev[0] = data[aOff + BLANK];
  prev[1] = data[aOff + tokens[0]];
  for (let t = 1; t < T; t++) {
    const rowOff = t * S, fOff = (a + t) * vocab, fBlank = data[fOff + BLANK];
    curr[0] = prev[0] + fBlank;
    back[rowOff] = 0;
    for (let s = 1; s < S; s++) {
      if (s % 2 === 0) {
        const v0 = prev[s], v1 = prev[s - 1];
        if (v0 >= v1) curr[s] = v0 + fBlank, back[rowOff + s] = 0;
        else curr[s] = v1 + fBlank, back[rowOff + s] = 1;
      } else {
        const k = (s - 1) >> 1, tok = tokens[k];
        const v0 = prev[s], v1 = prev[s - 1], v2 = k > 0 && tok !== tokens[k - 1] ? prev[s - 2] : -Infinity;
        if (v0 >= v1 && v0 >= v2) curr[s] = v0 + data[fOff + tok], back[rowOff + s] = 0;
        else if (v1 >= v2) curr[s] = v1 + data[fOff + tok], back[rowOff + s] = 1;
        else curr[s] = v2 + data[fOff + tok], back[rowOff + s] = 2;
      }
    }
    [prev, curr] = [curr, prev];
  }
  let s = prev[S - 1] >= prev[S - 2] ? S - 1 : S - 2;
  if (!Number.isFinite(prev[s])) return null;
  const spans: ([number, number] | undefined)[] = new Array(J);
  let heardSum = 0, heardFrames = 0;
  for (let t = T - 1; t >= 0; t--) {
    if (s % 2 === 1) {
      const k = (s - 1) >> 1, span = spans[k];
      if (!span) spans[k] = [t, t + 1];
      else span[0] = Math.min(span[0], t), span[1] = Math.max(span[1], t + 1);
      if (tokens[k] !== finder.space) heardSum += data[(a + t) * vocab + tokens[k]], heardFrames++;
    }
    if (t > 0) s -= back[t * S + s];
  }
  if (!heardFrames || heardSum / heardFrames <= WORST || spans.some((x) => !x)) return null;
  return spans as [number, number][];
}

function align(lp: LogProbs, line: Line, by: number): [number, number][] | null {
  if (!Number.isFinite(line.start) || !Number.isFinite(line.end) || !Number.isFinite(by) || line.end <= line.start) return null;
  const a = Math.min(Math.trunc(Math.max(line.start + by - PAD, 0) / FRAME), lp.frames);
  const b = Math.min(Math.trunc(Math.max(line.end + by + (finder.space ? PAD : LEAD), 0) / FRAME), lp.frames);
  if (b - a < 12) return null;
  const at = (f: number) => (a + f) * FRAME, [tokens, owner, hasSpaces] = spell(line.words), spans = path(lp, a, b, tokens);
  if (!spans) return null;
  const out: ([number, number] | undefined)[] = line.words.map(() => undefined), sung = line.words.map(() => 0);
  let prevW: number | null = null;
  spans.forEach(([sF, eF], k) => {
    const w = owner[k];
    if (w === null) {
      if (prevW !== null) {
        const span = out[prevW];
        if (span) {
          const capped = at(eF) - at(sung[prevW]) <= MAX_TAIL ? eF : Math.min(sung[prevW] + 6, eF);
          span[1] = Math.max(span[1], capped);
        }
      }
      return;
    }
    prevW = w;
    const span = (out[w] ??= [sF, eF]);
    if (at(sF) - at(Math.max(span[1] - 1, 0)) > GAP) span[0] = sF;
    span[1] = Math.max(span[1], eF);
    sung[w] = Math.max(sung[w], eF);
  });
  // Without a "|" to stretch to, only where letters start is marked, not how long they're held: a word stays lit to the next.
  if (!finder.space) for (let i = out.length - 1, next: number | undefined; i >= 0; i--) {
    const span = out[i];
    if (!span) continue;
    span[1] = Math.max(span[1], next !== undefined && at(next) - at(span[1]) <= MAX_TAIL ? next : span[1] + 6);
    next = span[0];
  }
  let last = 0, heard = 0, floor = 0, wordLead = LEAD;
  const res: [number, number][] = out.map((s, i) => {
    const [st, e] = s ?? [last, last];
    const wordStart = i === 0 || !hasSpaces || line.words[i - 1].endsWith(" ");
    if (wordStart) wordLead = i > 0 && at(st) - at(heard) > PAUSE ? AFTER_PAUSE : LEAD;
    [last, heard] = [e, Math.max(sung[i], st)];
    const start = Math.max(at(st) - wordLead - by, floor, 0);
    floor = start;
    return [start, Math.max(at(e) - wordLead - by, start + 0.08)];
  });
  if (hasSpaces && res.length > 1) {
    for (let i = 0; i < res.length - 1; i++) {
      const nextStart = res[i + 1][0];
      if (!line.words[i].endsWith(" ")) res[i][1] = Math.max(nextStart, res[i][0] + 0.05);
      else if (nextStart > res[i][0] + 0.05) res[i][1] = Math.min(res[i][1], nextStart);
    }
  }
  // A first word heard well before its line, with a pause after it, is the end of the line before (or noise): it starts with the line.
  if (res.length > 1 && res[0][0] < line.start - 0.3 && res[1][0] - res[0][0] > 0.3) res[0] = [Math.max(Math.min(res[1][0] - 0.2, line.start), res[0][0]), res[1][0]];
  return smoothBunches(res, line.words);
}

function wordWeight(word: string): number {
  let n = 0;
  for (let i = 0; i < word.length; i++) if (finder.letters.includes(word[i])) n++;
  return Math.max(1, n);
}

function smoothBunches(res: [number, number][], words: string[]): [number, number][] | null {
  const n = res.length;
  if (n < 3 || n !== words.length) return res;
  const weights = words.map(wordWeight);
  const dt = res.map((r, i) => (i + 1 < n ? res[i + 1][0] - r[0] : r[1] - r[0]));
  const collapsed = dt.filter((d) => d < 0.065).length;
  if (collapsed >= 3 && collapsed * 2 >= n) return null;
  let i = 0;
  while (i < n) {
    if (dt[i] >= 0.065) { i++; continue; }
    const lo = i;
    while (i + 1 < n && dt[i + 1] < 0.065) i++;
    const hi = i++;
    if (hi - lo + 1 < 2) continue;
    const preceded = lo > 0 && res[lo][0] - res[lo - 1][0] > 0.45;
    const followed = hi + 1 < n && res[hi + 1][0] - res[hi][0] > 0.45;
    let spanStart = 0, spanEnd = 0;
    if (preceded) {
      spanStart = res[lo - 1][0] + Math.min(0.35, Math.max(0.14, weights[lo - 1] * 0.055));
      spanEnd = hi + 1 < n ? res[hi + 1][0] : res[hi][1];
    } else if (followed) {
      const runW = weights.slice(lo, hi + 1).reduce((a, b) => a + b, 0);
      spanStart = res[lo][0];
      spanEnd = Math.min(res[hi + 1][0], res[lo][0] + runW * 0.09 + 0.15);
    } else continue;
    if (spanEnd <= spanStart || spanEnd - spanStart < 0.08 * (hi - lo + 1)) continue;
    const totalW = Math.max(1, weights.slice(lo, hi + 1).reduce((a, b) => a + b, 0));
    let cur = spanStart;
    for (let j = lo; j <= hi; j++) {
      const dur = (spanEnd - spanStart) * (weights[j] / totalW);
      res[j] = [cur, j + 1 === n ? Math.max(cur + 0.08, cur + dur) : cur + dur];
      cur += dur;
    }
    if (preceded) res[lo - 1][1] = Math.max(res[lo - 1][0] + 0.05, Math.min(res[lo - 1][1], spanStart));
  }
  return res;
}

// align.rs resequence(), line for line: for a remix or edit whose sections are moved, repeated or cut, where each
// section of the lyrics is sung. Its comments explain each step; the numbers are the same.
const STRONG = -4, FLOOR = -9, PEAKS = 12, ASKED = 0.25, CUT = 1, JUMP = 0.5, SHIFTS = 4, ECHO = 0.2, MOVED = 3;
type Section = { id: number; lines: Line[] };
type Measured = { id: number; first: number; rel: [number, number, number[]][]; letters: number; length: number; lo: number; hi: number; coarse: number[]; median: number };
type Resequenced = { placed: { section_id: number; offset: number; score: number }[]; reordered: boolean; strong: boolean; rigid: number; score: number; moved: boolean };
const asc = (a: number, b: number) => (a < b ? -1 : a > b ? 1 : 0);
const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);
// The last of the best, as Rust's max_by keeps on ties.
const top = <T>(xs: T[], by: (x: T) => number) => xs.reduce<T | undefined>((b, x) => (b === undefined || by(x) >= by(b) ? x : b), undefined);
const tenths = (o: number, r: number) => Array.from({ length: 2 * r + 1 }, (_, i) => o + (i - r) * 0.1);
function fitAt(lp: LogProbs, m: Measured, o: number) {
  o = clamp(o, m.lo, m.hi);
  let sum = 0;
  for (const [s, e, t] of m.rel) sum += fitTokens(lp, s, e, t, o);
  return sum / m.letters;
}
const curve = (m: Measured, o: number) => (o >= m.lo - 0.25 && o <= m.hi + 0.25 ? m.coarse[Math.min(Math.max(Math.round((o - m.lo) / 0.5), 0), m.coarse.length - 1)] : undefined);
const tune = (lp: LogProbs, m: Measured, os: number[]) => top(os.map((o) => clamp(o, m.lo, m.hi)).map((o): [number, number] => [o, fitAt(lp, m, o)]), (x) => x[1])!;

function resequence(lp: LogProbs, lines: Line[], sections: Section[], order: [number, number][], force: boolean): Resequenced {
  const by = slide(lp, lines);
  let sum = 0, letters = 0;
  for (const l of lines.filter((l) => l.end > l.start)) {
    const tokens = spell(l.words)[0];
    if (tokens.length) (sum += fitTokens(lp, l.start, l.end, tokens, by)), (letters += tokens.length);
  }
  const rigid = sum / Math.max(letters, 1);
  if (!letters) return { placed: [], reordered: false, strong: false, rigid: FLOOR, score: FLOOR, moved: false };
  if (rigid > STRONG && !force) return { placed: [], reordered: false, strong: true, rigid, score: rigid, moved: false };
  const songEnd = lp.frames * FRAME, secs: Measured[] = [];
  for (const sec of sections) {
    const starts = sec.lines.map((l) => l.start).filter(Number.isFinite);
    if (!starts.length) continue;
    const first = Math.min(...starts);
    const rel = sec.lines.filter((l) => l.end > l.start).map((l): [number, number, number[]] => [l.start - first, l.end - first, spell(l.words)[0]]).filter((x) => x[2].length);
    const letters = rel.reduce((a, x) => a + x[2].length, 0), length = rel.reduce((a, x) => Math.max(a, x[1]), 0);
    const lo = PAD_FIT, hi = songEnd - length - PAD_FIT;
    if (!letters || length <= 0 || hi < lo) continue;
    const m: Measured = { id: sec.id, first, rel, letters, length, lo, hi, coarse: [], median: 0 };
    for (let i = 0; i <= Math.trunc((hi - lo) / 0.5); i++) m.coarse.push(fitAt(lp, m, lo + i * 0.5));
    m.median = [...m.coarse].sort(asc)[m.coarse.length >> 1];
    secs.push(m);
  }
  const allLetters = secs.reduce((a, s) => a + s.letters, 0);
  let occ = order.flatMap(([id, at]): [number, number][] => { const k = secs.findIndex((s) => s.id === id); return k < 0 ? [] : [[k, at]]; });
  if (!occ.length) occ = secs.map((s, k) => [k, s.first]);
  occ.sort((a, b) => asc(a[1], b[1]));

  const votes = (d: number) => occ.reduce((a, [k, w]) => { const f = curve(secs[k], w + d); return a + (f === undefined ? 0 : Math.max(f - secs[k].median, 0) * secs[k].letters); }, 0);
  const g = Math.trunc(songEnd / 0.5), grid: [number, number][] = [];
  for (let i = -g; i <= g; i++) grid.push([i * 0.5, votes(i * 0.5)]);
  const peaks = grid.filter((x, i) => x[1] > 0 && (i === 0 || x[1] >= grid[i - 1][1]) && (i + 1 >= grid.length || x[1] > grid[i + 1][1])).sort((a, b) => asc(b[1], a[1]));
  const shifts = [by];
  const exact = (d: number) => occ.reduce((a, [k, w]) => (curve(secs[k], w + d) === undefined ? a : a + Math.max(fitAt(lp, secs[k], w + d) - secs[k].median, 0) * secs[k].letters), 0);
  for (const [d] of peaks) {
    if (shifts.length > SHIFTS) break;
    if (shifts.every((s) => Math.abs(s - d) >= 2)) shifts.push(top(tenths(d, 4).map((d): [number, number] => [d, exact(d)]), (x) => x[1])![0]);
  }

  const n = occ.length, ks = shifts.length;
  const z = occ.map(([k, w]) => shifts.map((d) => (curve(secs[k], w + d) === undefined ? undefined : (secs[k].letters * (fitAt(lp, secs[k], w + d) - secs[k].median)))));
  const cutBefore = [0];
  for (let i = 0; i < n; i++) cutBefore.push(cutBefore[i] + CUT * secs[occ[i][0]].letters);
  const best = occ.map(() => shifts.map(() => -Infinity)), from = occ.map(() => shifts.map((): [number, number] | undefined => undefined));
  for (let i = 0; i < n; i++) {
    const [k, w] = occ[i];
    for (let s = 0; s < ks; s++) {
      const zi = z[i][s];
      if (zi === undefined) continue;
      const start = w + shifts[s];
      let b = -cutBefore[i], f: [number, number] | undefined;
      for (let j = 0; j < i; j++) {
        for (let t = 0; t < ks; t++) {
          if (best[j][t] === -Infinity || occ[j][1] + shifts[t] + secs[occ[j][0]].length > start + 0.25) continue;
          const v = best[j][t] - (cutBefore[i] - cutBefore[j + 1]) - (t !== s ? JUMP * secs[k].letters : 0);
          if (v > b) (b = v), (f = [j, t]);
        }
      }
      best[i][s] = b + zi;
      from[i][s] = f;
    }
  }
  let end: [number, number] | undefined, most = -cutBefore[n];
  for (let i = 0; i < n; i++) for (let s = 0; s < ks; s++) { const v = best[i][s] - (cutBefore[n] - cutBefore[i + 1]); if (v > most) (most = v), (end = [i, s]); }
  const chain: [number, number, number, number][] = [], written: number[] = []; // section index, offset, per-letter fit, z
  while (end) {
    const [i, s] = end, k = occ[i][0];
    written.push(i);
    const [o, f] = tune(lp, secs[k], [3, -3, 2, -2, 1, -1, 0].map((j) => occ[i][1] + shifts[s] + j * 0.1));
    chain.push([k, o, f, (f - secs[k].median) * secs[k].letters]);
    end = from[i][s];
  }
  chain.reverse();
  written.reverse();

  const candidates: [number, number, number, number, number][] = [], doubted: number[] = []; // start, end, weight, section index, per-letter fit
  const pool = 5, step = FRAME * pool, V = lp.vocab, heard: Float32Array[] = [], loud: number[] = [];
  for (let i = 0; i < Math.trunc(lp.frames / pool); i++) {
    const v = new Float32Array(V);
    for (let t = i * pool; t < (i + 1) * pool; t++) for (let c = 0; c < V; c++) if (c !== BLANK) v[c] += Math.exp(lp.data[t * V + c]);
    let n2 = 0;
    for (const x of v) n2 += x * x;
    const norm = Math.sqrt(n2), d = Math.max(norm, 1e-9);
    for (let c = 0; c < V; c++) v[c] /= d;
    heard.push(v), loud.push(norm);
  }
  const atIndex = (o: number) => Math.round(Math.max(o - PAD_FIT, 0) / step);
  secs.forEach((m, k) => {
    const bestCopy = top(chain.filter((c) => c[0] === k && c[3] > 0), (c) => c[3]);
    if (!bestCopy) {
      chain.forEach((x, c) => x[0] === k && x[3] <= 0 && doubted.push(c));
      const gate = force ? Math.max(ASKED, (Math.max(...m.coarse) - m.median) / 2) : BETTER;
      const spots: [number, number][] = [];
      m.coarse.forEach((s, i) => { if (s >= (m.coarse[i - 1] ?? -Infinity) && s > (m.coarse[i + 1] ?? -Infinity) && s > FLOOR && s - m.median > gate) spots.push(tune(lp, m, tenths(m.lo + i * 0.5, 4))); });
      spots.sort((a, b) => asc(b[1], a[1]));
      const kept: [number, number][] = [];
      for (const p of spots) if (kept.length < PEAKS && kept.every((q) => Math.abs(q[0] - p[0]) >= Math.max(m.length / 2, 1))) kept.push(p);
      for (const [o, s] of kept) candidates.push([o, o + m.length, (s - m.median) * m.letters, k, s]);
      return;
    }
    const len = Math.max(Math.trunc((m.length + 2 * PAD_FIT) / step), 1);
    const likeOf = (at: number) => {
      const from = atIndex(at);
      if (from + len > heard.length) return undefined;
      let weight = 0;
      for (let j = 0; j < len; j++) weight += loud[from + j];
      weight = Math.max(weight, 1e-9);
      const like = new Float64Array(heard.length - len + 1);
      for (let o = 0; o < like.length; o++) {
        let sum = 0;
        for (let j = 0; j < len; j++) {
          const a = heard[from + j], b = heard[o + j];
          let dot = 0;
          for (let c = 0; c < V; c++) dot += a[c] * b[c];
          sum += loud[from + j] * dot;
        }
        like[o] = sum / weight;
      }
      const sorted = Float64Array.from(like).sort(), median = sorted[sorted.length >> 1];
      return { from, like, median, gate: Math.max(ECHO, 3 * (sorted[Math.trunc((sorted.length * 9) / 10)] - median)) };
    };
    const first = likeOf(bestCopy[1]);
    if (!first) return;
    chain.forEach(([q, o, , zc], c) => {
      if (q !== k) return;
      const i = Math.min(atIndex(o), first.like.length - 1);
      let near = -Infinity;
      for (let j = Math.max(i - 2, 0); j < Math.min(i + 3, first.like.length); j++) near = Math.max(near, first.like[j]);
      if (zc <= 0 && near - first.median <= first.gate / 2) doubted.push(c);
    });
    const placed = chain.flatMap((x, c) => (x[0] === k && !doubted.includes(c) ? [x[1]] : []));
    const kept = [...placed];
    for (const t of placed) {
      const e = likeOf(t);
      if (!e) continue;
      const { like, median, gate } = e, spots: [number, number][] = [];
      for (let o = 0; o < like.length; o++) if (like[o] - median > gate && (o === 0 || like[o] >= like[o - 1]) && (o + 1 >= like.length || like[o] > like[o + 1])) spots.push([t + (o - e.from) * step, like[o] - median]);
      spots.sort((a, b) => asc(b[1], a[1]));
      for (const [o, s] of spots) {
        if (o >= m.lo && o <= m.hi && kept.every((q) => Math.abs(q - o) >= m.length / 2)) {
          kept.push(o);
          const [at, f] = tune(lp, m, tenths(o, 4));
          candidates.push([at, at + m.length, s * m.letters, k, f]);
        }
      }
    }
  });
  const kept = chain.flatMap(([k, o, f], c): [number, number, number, number][] => (doubted.includes(c) ? [] : [[k, o, f, written[c]]]));
  const base = candidates.length;
  kept.forEach(([k, o, f], c) => candidates.push([o, Math.min(o + secs[k].length, kept[c + 1]?.[1] ?? Infinity), 1e6, k, f]));
  const picked = schedule(candidates.map((c): [number, number, number] => [c[0], c[1], c[2]]));
  const placed = picked.map((i): [number, number, number] => [candidates[i][3], candidates[i][0], candidates[i][4]]);
  const used = picked.filter((i) => i >= base).map((i) => kept[i - base][3]);
  const ends = ([q, s]: [number, number, number]) => s + secs[q].length;
  for (const i of picked) {
    if (i < base) continue;
    const [, o, , w] = kept[i - base], kw = occ[w][0];
    for (const nb of [w - 1, w + 1]) {
      if (!occ[nb] || used.includes(nb)) continue;
      const [k, at] = occ[nb], start = o + at - occ[w][1], len = secs[k].length;
      const free = (a: number) => placed.every((p) => ends(p) <= a + 1 || p[1] >= a + len - 1) && placed.some((p) => Math.abs(ends(p) - a) <= 1.5) && placed.some((p) => Math.abs(p[1] - a - len) <= 1.5);
      const spot = top(tenths(start, 3).filter((s) => s >= secs[k].lo && s <= secs[k].hi && free(s)).map((s): [number, number] => [s, fitAt(lp, secs[k], s)]), (x) => x[1]);
      if (spot) placed.push([k, spot[0], spot[1]]);
    }
    const much = (o: number) => {
      const a = Math.max(0, Math.min(Math.trunc(o / step), loud.length)), b = Math.max(0, Math.min(Math.ceil((o + secs[kw].length) / step), loud.length));
      let c = 0;
      for (let j = a; j < b; j++) if (loud[j] > 0.5) c++;
      return c;
    };
    for (const nb of [w - 1, w + 1]) {
      if (!occ[nb] || occ[nb][0] !== kw || used.includes(nb)) continue;
      const [k, at] = occ[nb], apart = Math.abs(at - occ[w][1]), len = secs[k].length;
      const fits = (s: number) => s >= secs[k].lo && s <= secs[k].hi && much(s) > 0 && much(s) >= much(o) / 2 && placed.every(([q, p]) => p + secs[q].length <= s + 1 || p >= s + len - 1);
      const spot = top([o - apart, o - len, o + apart, o + len].filter((s) => Math.abs(apart - len) <= 1.6 && fits(s)).map((s): [number, number] => [s, fitAt(lp, secs[k], s)]), (x) => x[1]);
      if (spot) placed.push([k, spot[0], spot[1]]);
    }
  }
  for (const p of placed) {
    const off: number[] = [], frame = (x: number) => Math.min(Math.trunc(Math.max(x, 0) / FRAME), lp.frames);
    for (const [s, e, t] of secs[p[0]].rel) {
      const a = frame(p[1] + s - PAD), b = frame(p[1] + e + LEAD), heardAt = path(lp, a, b, t)?.[0]?.[0];
      if (heardAt !== undefined && heardAt * FRAME > PAD / 2) off.push((a + heardAt) * FRAME - LEAD - p[1] - s);
    }
    off.sort(asc);
    if (off.length >= 2) p[1] = Math.max(p[1] + clamp((off[(off.length - 1) >> 1] + off[off.length >> 1]) / 2, -0.75, 0.75), 0);
  }
  placed.sort((a, b) => asc(a[1], b[1]));
  const out = placed.map(([k, offset, score]) => ({ section_id: secs[k].id, offset, score }));
  const lettersOf = (id: number) => secs.find((s) => s.id === id)?.letters ?? 0;
  const placedLetters = out.reduce((a, p) => a + lettersOf(p.section_id), 0);
  const score = out.reduce((a, p) => a + p.score * lettersOf(p.section_id), 0) / Math.max(placedLetters, 1);
  const seenIds = new Set(out.filter((p) => p.score > WORST).map((p) => p.section_id));
  const uniqueLetters = [...seenIds].reduce((a, id) => a + lettersOf(id), 0);
  const uniqueOk = force || secs.length < 3 || (seenIds.size >= 2 && uniqueLetters * 5 >= allLetters * 2);
  const writtenFit = (id: number) => {
    const k = secs.findIndex((s) => s.id === id);
    if (k < 0) return FLOOR;
    let best = FLOOR;
    for (const [ok, w] of occ) {
      if (ok === k && curve(secs[k], w + by) !== undefined) best = Math.max(best, fitAt(lp, secs[k], w + by));
    }
    return best;
  };
  const placedRigid = out.reduce((a, p) => a + writtenFit(p.section_id) * lettersOf(p.section_id), 0) / Math.max(placedLetters, 1);
  const baseline = Math.max(rigid, placedRigid);
  const addedHook = out.length > occ.length && out.some((p) => p.score > STRONG && order.filter((o) => o[0] === p.section_id).every((o) => Math.abs(o[1] + by - p.offset) > MOVED));
  const far = out.filter((p) => { const d = Math.min(...order.filter((o) => o[0] === p.section_id).map((o) => Math.abs(o[1] + by - p.offset))); return Number.isFinite(d) && d > MOVED; }).length;
  const moved = score > WORST && score - baseline > BETTER * 0.6 && out.length > 0 && far * 3 >= out.length * 2;
  const reordered = out.length > 0 && placedLetters * 2 >= allLetters && uniqueOk && (force || score - baseline > BETTER || moved || addedHook);
  return { placed: out, reordered, strong: false, rigid, score, moved };
}
// The heaviest set of non-overlapping (start, end, weight) intervals, as indices in time order (align.rs schedule).
function schedule(items: [number, number, number][]) {
  const order = items.map((_, i) => i).filter((i) => items[i][2] > 0).sort((a, b) => asc(items[a][1], items[b][1]));
  const ends = order.map((i) => items[i][1]), best = [0], take: boolean[] = [];
  const prev = order.map((i, k) => { let p = 0; while (p < ends.length && ends[p] <= items[i][0] + 0.25) p++; return Math.min(p, k); });
  for (let k = 0; k < order.length; k++) {
    const withIt = items[order[k]][2] + best[prev[k]];
    take[k] = withIt > best[k];
    best[k + 1] = take[k] ? withIt : best[k];
  }
  const out: number[] = [];
  for (let k = order.length; k > 0; ) if (take[k - 1]) out.push(order[k - 1]), (k = prev[k - 1]); else k--;
  return out.reverse();
}
async function remix(pcm: Float32Array, { lines, sections, order, force }: { lines: Line[]; sections: Section[]; order: [number, number][]; force: boolean }, gen?: number) {
  return resequence(await song(await open(gen), pcm, gen), lines, sections, order, force);
}

// One song at a time, as in the app.
let queue = Promise.resolve();
onmessage = ({ data }: MessageEvent) => {
  if (typeof data?.cancel === "number") {
    latestGen = Math.max(latestGen, data.cancel);
    return;
  }
  const { id, pcm, lines, alt, slideOnly, gen, sampleOnly, maxSlide, reseq, at, since } = data;
  // ponytail: a seek while it's listening isn't followed; send the new place over if slow computers need it.
  const now = () => (at ?? 0) + (since ? (Date.now() - since) / 1000 : 0);
  if (typeof gen === "number") latestGen = Math.max(latestGen, gen);
  queue = queue.then(() => (reseq ? remix(pcm, reseq, gen) : run(pcm, lines, alt, slideOnly, gen, sampleOnly, maxSlide, now, (early) => postMessage({ id, early }))).then((ok) => postMessage({ id, ok }), (e) => postMessage({ id, error: String(e) })));
};

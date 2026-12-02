// Word timings from the song itself on the web: align.rs ported line for line, the same model run by onnxruntime-web
// in a worker (lyrics.ts alignHere), so the music and the page never wait on it. It runs on the graphics card where
// there is one, about 4x faster than the browser's single CPU thread. The model is fetched the first time and cached.
import * as ort from "onnxruntime-web/webgpu";
// Its runtime (a 25 MB file, over what Cloudflare will host) comes from the CDN too, at the version installed;
// vite.config.ts leaves it out of the build.
ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;

const MODEL = "https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/main/onnx/model_quantized.onnx";
const RATE = 16000, BLANK = 0, SPACE = 4, LETTERS = "ETAONIHSRDLUMWCFGYPBVK'XJQZ", WORST = -6, LEAD = 0.18, PAUSE = 0.5, AFTER_PAUSE = 0.10, MAX_SPACE_TAIL = 0.35, GAP = 0.85, PAD = 0.6, PAD_FIT = 0.3, FRAME = 0.02, SLIDE = 8, BETTER = 1, MAX_PATH_CELLS = 1_000_000;
type Line = { start: number; end: number; words: string[] };
type LogProbs = { data: Float32Array; frames: number; vocab: number };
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

async function load() {
  const cache = await caches.open("models");
  let got = await cache.match(MODEL);
  // Kept only once it's all here, so a download cut off midway is never taken for the model.
  if (!got) { const res = await fetch(MODEL); if (!res.ok) throw new Error(`model ${res.status}`); await cache.put(MODEL, res.clone()); got = res; }
  return ort.InferenceSession.create(new Uint8Array(await got.arrayBuffer()), { executionProviders: ["webgpu", "wasm"] });
}

async function run(pcm: Float32Array, lines: Line[], alt?: Line[], slideOnly?: boolean, gen?: number, sampleOnly?: boolean): Promise<[number, ([number, number][] | null)[], boolean]> {
  if (isCancelled(gen)) throw new Error("cancelled");
  const s = await (session ??= load().catch((e) => { session = undefined; throw e; }));
  if (isCancelled(gen)) throw new Error("cancelled");
  const key = hashPcm(pcm);
  let lp = lpCache.find((x) => x.key === key)?.lp;
  if (!lp && slideOnly && sampleOnly) {
    const [sampledLines, sampledLp] = await hearSampled(s, pcm, lines, gen);
    const by = sampledLines.length >= 2 && sampledLp.frames ? slide(sampledLp, sampledLines) : 0;
    return [by, [], false];
  }
  if (!lp) {
    lp = await hearAll(s, pcm, gen);
    if (lp.frames) {
      if (lpCache.length >= 2) lpCache.shift();
      lpCache.push({ key, lp });
    }
  }
  if (isCancelled(gen)) throw new Error("cancelled");
  let by = slide(lp, lines), other = false;
  if (slideOnly) return [by, [], false];
  if (alt) { const altBy = slide(lp, alt); if (perLetter(lp, alt, altBy) - perLetter(lp, lines, by) > BETTER) [lines, by, other] = [alt, altBy, true]; }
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

async function hearAll(s: ort.InferenceSession, pcm: Float32Array, gen?: number): Promise<LogProbs> {
  const step = 20 * RATE, pad = RATE, n = Math.trunc(pcm.length / RATE / FRAME);
  let data: Float32Array | undefined;
  let vocab = 0, frames = 0;
  for (let c = 0; c < pcm.length; c += step) {
    if (isCancelled(gen)) throw new Error("cancelled");
    const a = Math.max(c - pad, 0), b = Math.min(c + step + pad, pcm.length);
    const lp = await hear(s, pcm.subarray(a, b));
    if (!lp.frames) continue;
    if (!data) {
      vocab = lp.vocab;
      data = new Float32Array(n * vocab);
    }
    const per = (b - a) / lp.frames;
    while (frames < n && frames * FRAME * RATE < c + step) {
      const i = Math.min(Math.max(Math.trunc((frames * FRAME * RATE - a) / per), 0), lp.frames - 1);
      data.set(lp.data.subarray(i * vocab, (i + 1) * vocab), frames * vocab);
      frames++;
    }
  }
  return { data: data ?? new Float32Array(0), frames, vocab };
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

function prepareInside(lp: LogProbs, lines: Line[]): PreparedLine[] {
  const end = lp.frames * FRAME;
  return lines
    .filter((l) => Number.isFinite(l.start) && Number.isFinite(l.end) && l.end > l.start && l.start - SLIDE - PAD_FIT >= 0 && l.end + SLIDE + PAD_FIT <= end)
    .map((l) => ({ start: l.start, end: l.end, tokens: spell(l.words)[0] }));
}

let scratchPrev = new Float32Array(0), scratchCurr = new Float32Array(0);
function ensureScratch(S: number) {
  if (scratchPrev.length < S) {
    scratchPrev = new Float32Array(S);
    scratchCurr = new Float32Array(S);
  }
}

function slide(lp: LogProbs, lines: Line[]) {
  const prep = prepareInside(lp, lines);
  if (!prep.length) return 0;
  const coarse: [number, number][] = [];
  for (let i = -SLIDE * 4; i <= SLIDE * 4; i++) { const s = i / 4; coarse.push([s, fitsPrepared(lp, prep, s)]); }
  coarse.sort((a, b) => b[1] - a[1]);
  const peaks: number[] = [];
  for (const [s] of coarse) if (peaks.every((p) => Math.abs(p - s) >= 0.75) && (peaks.push(s), peaks.length >= 2)) break;
  if (peaks.every((p) => Math.abs(p) >= 0.75)) peaks.push(0);
  let by = 0, best = -Infinity;
  for (const center of peaks) {
    for (let i = -7; i <= 7; i++) {
      const s = (Math.round(center * 20) + i) / 20;
      if (Math.abs(s) <= SLIDE) { const f = fitsPrepared(lp, prep, s); if (f > best) [by, best] = [s, f]; }
    }
  }
  return best - fitsPrepared(lp, prep, 0) > 4 ? by : 0;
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
  const a = Math.min(Math.trunc(Math.max(start + by - PAD_FIT, 0) / FRAME), lp.frames);
  const b = Math.min(Math.trunc(Math.max(end + by + PAD_FIT, 0) / FRAME), lp.frames);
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
      const idx = LETTERS.indexOf(word[i]);
      if (idx >= 0) {
        if (!saw && tokens.length && (!hasSpaces || prevSpace)) {
          tokens.push(SPACE);
          owner.push(null);
        }
        saw = true;
        tokens.push(idx + 5);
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
      if (tokens[k] !== SPACE) heardSum += data[(a + t) * vocab + tokens[k]], heardFrames++;
    }
    if (t > 0) s -= back[t * S + s];
  }
  if (!heardFrames || heardSum / heardFrames <= WORST || spans.some((x) => !x)) return null;
  return spans as [number, number][];
}

function align(lp: LogProbs, line: Line, by: number): [number, number][] | null {
  if (!Number.isFinite(line.start) || !Number.isFinite(line.end) || !Number.isFinite(by) || line.end <= line.start) return null;
  const a = Math.min(Math.trunc(Math.max(line.start + by - PAD, 0) / FRAME), lp.frames);
  const b = Math.min(Math.trunc(Math.max(line.end + by + PAD, 0) / FRAME), lp.frames);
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
          const capped = at(eF) - at(sung[prevW]) <= MAX_SPACE_TAIL ? eF : Math.min(sung[prevW] + 6, eF);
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
  return res;
}

// One song at a time, as in the app.
let queue = Promise.resolve();
onmessage = ({ data }: MessageEvent) => {
  if (typeof data?.cancel === "number") {
    latestGen = Math.max(latestGen, data.cancel);
    return;
  }
  const { id, pcm, lines, alt, slideOnly, gen, sampleOnly } = data;
  if (typeof gen === "number") latestGen = Math.max(latestGen, gen);
  queue = queue.then(() => run(pcm, lines, alt, slideOnly, gen, sampleOnly).then((ok) => postMessage({ id, ok }), (e) => postMessage({ id, error: String(e) })));
};

// `tempo` times as fast at the same pitch (WSOLA), ported from Mixtape's web stretch.ts: each 2048-sample frame
// shifts up to ~12 ms to line up with the last, found coarse on a mono mix, then fine. Runs as a worker
// (remix.ts stretch) so a song's second or so of work doesn't freeze the sheet; the tests import it as is.
export function stretch(input: Float32Array[], tempo: number): Float32Array[] {
  const N = 2048, H = N / 2, SEEK = 512, STEP = 8;
  const length = input[0]?.length ?? 0;
  if (Math.abs(tempo - 1) < 0.001 || length < 2 * N) return input;
  const mono = new Float32Array(length);
  for (const ch of input) for (let i = 0; i < length; i++) mono[i] += ch[i] / input.length;
  const coarse = new Float32Array(Math.ceil(length / STEP));
  for (let i = 0; i < length; i++) coarse[(i / STEP) | 0] += mono[i] / STEP;
  const outLength = Math.max(Math.round(length / tempo), 1);
  const output = input.map(() => new Float32Array(outLength)), weight = new Float32Array(outLength);
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  // How well n samples at `at` match the ones at `want`, normalised so loud spots don't win.
  const match = (s: Float32Array, want: number, at: number, n: number) => {
    let dot = 0, energy = 1e-9;
    for (let i = 0; i < n; i++) (dot += s[at + i] * s[want + i]), (energy += s[at + i] * s[at + i]);
    return dot / Math.sqrt(energy);
  };
  const last = length - N;
  let prev = -1;
  for (let o = 0; o < outLength; o += H) {
    let from = Math.min(Math.round(o * tempo), last);
    if (prev >= 0) {
      // The last frame carried on would start at prev + H; the frame near `from` that sounds most like it.
      const want = prev + H, lo = Math.max(0, from - SEEK), hi = Math.min(last, from + SEEK);
      let score = -Infinity;
      for (let c = lo; c <= hi; c += STEP) {
        const s = match(coarse, (want / STEP) | 0, (c / STEP) | 0, H / STEP);
        if (s > score) (score = s), (from = c);
      }
      const near = from;
      score = -Infinity;
      for (let c = Math.max(lo, near - STEP); c <= Math.min(hi, near + STEP); c++) {
        const s = match(mono, want, c, H);
        if (s > score) (score = s), (from = c);
      }
    }
    const n = Math.min(N, outLength - o);
    for (let c = 0; c < input.length; c++) for (let i = 0; i < n; i++) output[c][o + i] += input[c][from + i] * win[i];
    for (let i = 0; i < n; i++) weight[o + i] += win[i];
    prev = from;
  }
  // The ends only get one frame; dividing by the window keeps their level.
  for (const d of output) for (let i = 0; i < outLength; i++) d[i] /= Math.max(weight[i], 0.1);
  return output;
}

// In a worker (no window there), it answers remix.ts.
if (typeof window === "undefined" && typeof self !== "undefined")
  self.onmessage = ({ data }: MessageEvent<{ id: number; channels: Float32Array[]; tempo: number }>) => {
    const channels = stretch(data.channels, data.tempo);
    (self as unknown as Worker).postMessage({ id: data.id, channels }, channels.map((c) => c.buffer as ArrayBuffer));
  };

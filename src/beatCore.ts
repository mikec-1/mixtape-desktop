/** Computes 6 frequency-band beat amplitudes (30 fps) and sound start/end edges from mono audio samples. */
export function analyzeBeats(x: Float32Array, rate: number) {
  const step = Math.max(1, Math.round(rate / 30));
  const n = Math.ceil(x.length / step);
  const cuts = [100, 250, 600, 1500, 4000].map((f) => 1 - Math.exp((-2 * Math.PI * f) / rate));
  const lp = new Float64Array(cuts.length);
  const bands = [...cuts, 0].map(() => new Float32Array(n));
  const all = new Float32Array(n);
  // Six parts, one per bar of the logo: split at 100 Hz, 250 Hz, 600 Hz, 1.5 kHz and 4 kHz with simple
  // low-pass filters, and add up each part's power per frame.
  for (let i = 0; i < x.length; i++) {
    const v = x[i], f = (i / step) | 0;
    let below = 0;
    for (let j = 0; j < cuts.length; j++) {
      lp[j] += cuts[j] * (v - lp[j]);
      bands[j][f] += (lp[j] - below) ** 2;
      below = lp[j];
    }
    bands[cuts.length][f] += (v - below) ** 2;
    all[f] += v * v;
  }
  // Silence is quieter than -50 dB; a fade-out's tail is kept.
  const loud = (p: number) => Math.sqrt(p / step) > 0.003;
  const first = all.findIndex(loud);
  let last = n - 1;
  while (last >= 0 && !loud(all[last])) last--;
  // Each band against its own loud parts, so quiet treble still moves, and peaks stand out.
  for (const band of bands) {
    for (let i = 0; i < band.length; i++) band[i] = Math.sqrt(band[i] / step);
    const sorted = band.slice().sort();
    const top = sorted[Math.floor(n * 0.95)] || 1;
    for (let i = 0; i < band.length; i++) band[i] = Math.min(1, band[i] / top) ** 1.5;
  }
  return {
    bands,
    from: first < 0 ? 0 : first / 30,
    to: last < 0 ? Infinity : (last + 1) / 30,
  };
}

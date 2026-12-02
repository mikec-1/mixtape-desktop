import { analyzeBeats } from "./beatCore";

onmessage = ({ data: { id, samples, rate } }: MessageEvent<{ id: number; samples: Float32Array<ArrayBuffer>; rate: number }>) => {
  try {
    const res = analyzeBeats(samples, rate);
    (self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage({ id, ...res }, res.bands.map((b) => b.buffer));
  } catch (e) {
    (self as unknown as { postMessage(message: unknown): void }).postMessage({ id, error: String(e) });
  }
};

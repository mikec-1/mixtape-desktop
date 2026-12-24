import { expect, it, vi } from "vitest";
vi.mock("onnxruntime-web/webgpu", () => ({ env: { wasm: {}, versions: {} } }));
import { nextChunk } from "./align";

it("hears the part being played first, then what follows, then what came before", () => {
  const order = (at: number) => { const done = [false, false, false, false], out: number[] = []; for (let k; (k = nextChunk(done, at)) >= 0; done[k] = true) out.push(k); return out; };
  expect(order(0)).toEqual([0, 1, 2, 3]);
  expect(order(45)).toEqual([2, 3, 0, 1]);
  expect(order(999)).toEqual([3, 0, 1, 2]);
});

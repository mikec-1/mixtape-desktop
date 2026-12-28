import "./import"; // Initialise the store and its circular provider imports before the playback spies.
import { expect, it, vi } from "vitest";
import { discoverStart, previewLevels, lyricFrame } from "./discover";

it("recognises a returning phrase despite punctuation, a changed ending and repeated ad-libs", () => {
  const lines = ["hey", "hey", "hey", "hey", "here we go", "round again", "one", "Here we go!", "round again", "two"]
    .map((text, i) => ({ text, time: [5, 7, 9, 11, 30, 33, 36, 74, 77, 80][i] }));
  expect(discoverStart(lines, 120)).toBeCloseTo(29.65);
});
it("chooses the sustained entrance over a single peak without lyrics", () => {
  const samples = new Float32Array(10000);
  samples.fill(.4, 4500, 7000);
  samples.fill(1, 1000, 1050);
  const levels = previewLevels({ sampleRate: 100, getChannelData: () => samples });
  expect(discoverStart([], 100, levels)).toBe(45);
});
it("respects the recording boundaries and falls back without useful signals", () => {
  expect(discoverStart([], 180)).toBe(60);
  expect(discoverStart([], 22)).toBe(2);
  expect(discoverStart([], 10)).toBe(0);
  expect(discoverStart([{ text: "line", time: 58 }], 180)).toBeCloseTo(57.65);
});

it("ignores late loads after rapid skips, keeps the queue and continues past ten", async () => {
  const yt = await import("./yt");
  const lyrics = await import("./lyrics");
  const { downloads, startDiscover, stepDiscover, stopPreview, usePreview, useStore } = await import("./store");
  const tracks = Array.from({ length: 12 }, (_, i) => ({ id: "discover-" + i, title: "Test", artists: [] }));
  const { queue, index } = useStore.getState();
  const read = downloads.read;
  const play = vi.spyOn(yt, "playAudio").mockResolvedValue(undefined);
  vi.spyOn(lyrics, "lyricsOf").mockResolvedValue(null);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  downloads.read = async () => ({ chunks: [], mime: "audio/mp4", duration: 120, loudness: 0 });
  try {
    startDiscover([tracks[0], ...tracks]);
    stepDiscover(-1);
    stepDiscover(1);
    stepDiscover(1);
    stepDiscover(-1);
    expect(usePreview.getState()).toMatchObject({ id: tracks[1].id, left: 20 });
    await vi.waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(play.mock.calls[0][2]).toBe(40);
    for (let i = 0; i < 12; i++) stepDiscover(1);
    expect(usePreview.getState()).toMatchObject({ id: tracks[11].id, at: 11 });
    expect(useStore.getState().queue).toBe(queue);
    expect(useStore.getState().index).toBe(index);
  } finally {
    stopPreview(false);
    downloads.read = read;
    vi.restoreAllMocks();
  }
});

it("leaves instrumental gaps clear and follows a looping lyric clock", () => {
  const lines = [{ time: 10, text: "one" }, { time: 12, text: "two", end: 14 }];
  expect([9, 10, 12, 15, 10].map(t => lyricFrame(lines, t))).toEqual([
    { index: -1, rest: true }, { index: 0, rest: false }, { index: 1, rest: false },
    { index: 1, rest: true }, { index: 0, rest: false },
  ]);
});
it("holds short breaths and anticipates the return after an instrumental", () => {
  const lines = [{ time: 1, end: 2, text: "one" }, { time: 3, words: [{ end: 4 }], text: "two" },
    { time: 5, text: "" }, { time: 11, text: "three" }];
  expect(lyricFrame(lines, 2.8)).toEqual({ index: 0, rest: false });
  expect(lyricFrame(lines, 6)).toEqual({ index: 1, rest: true });
  expect(lyricFrame(lines, 10.8)).toEqual({ index: 3, rest: false });
});

import { beforeEach, expect, it, vi } from "vitest";

const song = (id: string, o = {}) => ({ id, title: `Song ${id}`, artists: [{ name: "Artist" }], album: "", duration: "3:00", ...o });
let apple = () => Response.json({ results: [] }), album = "Real Album";
beforeEach(() => {
  vi.resetModules(), vi.useFakeTimers();
  vi.stubGlobal("fetch", async (u: string) => (await new Promise((r) => setTimeout(r, 400)), u.includes("itunes") ? apple() : Response.json({ id: 1, title: "x", album: { title: album, cover_xl: "deezer.jpg" } })));
});
const load = async () => ({ ...(await import("./store")), ...(await import("./deezer")) });

it("draws the covers on screen without waiting for Apple's slow line", async () => {
  const { covers, genreOf, useStore } = await load(), shown = Array.from({ length: 12 }, (_, i) => song(`s${i}`, { isrc: `I${i}` }));
  for (let i = 0; i < 20; i++) void genreOf(`Artist ${i}`);
  covers(Array.from({ length: 40 }, (_, i) => song(`b${i}`)));
  await vi.advanceTimersByTimeAsync(1000);
  useStore.setState({ queue: shown });
  covers(shown, true);
  await vi.advanceTimersByTimeAsync(2500);
  expect(useStore.getState().queue.map((t) => t.thumb)).toEqual(shown.map(() => "deezer.jpg"));
});

it("keeps a compilation's cover when Apple refuses, then takes the song's own but not its album name", async () => {
  album = "Now That's What I Call Music! 80";
  const { covers, isCompilationAlbum, useStore } = await load(), t = song("c", { isrc: "C", album: "My Album" });
  expect(isCompilationAlbum(album)).toBe(true);
  useStore.setState({ queue: [t] });
  apple = () => { throw new TypeError("Failed to fetch"); };
  covers([t], true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(useStore.getState().queue[0].thumb).toBe("deezer.jpg");
  apple = () => Response.json({ results: [{ artworkUrl100: "own/100x100bb.jpg", trackName: "Song c", artistName: "Artist", collectionName: "Other" }] });
  covers([t], true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(useStore.getState().queue[0]).toMatchObject({ thumb: "own/600x600bb.jpg", album: "My Album" });
});

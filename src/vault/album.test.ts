import { expect, it, vi } from "vitest";
import type { Track } from "../yt";
import type { VaultRecord, VaultResolution } from "./types";
import "../import";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { UnreleasedSection } from "./UnreleasedSection";
import { versionScore } from "./versions";
import { useSettings, useStore } from "../store";
import { loadArtistVault, useVault } from "./engine";
import { albumReader, cancelAlbum, playAlbum } from "./album";

// Keep real store subscriptions, but don't start an audio transport.
vi.mock("../store", async original => ({
  ...await original<typeof import("../store")>(),
  play: (queue: Track[], index: number, source: string) => useStore.setState({ queue, index, source }),
  appendVaultTrack: (source: string, t: Track) => useStore.setState(s => s.source === source ? { queue: [...s.queue, t] } : s),
}));

it("starts on the first match, keeps three ahead, and never appends to a different queue", async () => {
  const before = useStore.getState();
  const list: VaultRecord[] = Array.from({ length: 8 }, (_, i) => ({
    recording: String(i), artist: "Example", trackerArtist: "Example", title: "Track " + i,
  }));
  const resolve = vi.spyOn(useVault.getState(), "resolveRecording").mockImplementation(async r => ({
    choice: { source: "yt:" + r.recording.padStart(11, "0") }, mode: "snapshot", verification: null,
  } as VaultResolution));
  try {
    await playAlbum(list);
    await vi.waitFor(() => expect(useStore.getState().queue.length).toBe(4));
    expect(resolve).toHaveBeenCalledTimes(4);
    useStore.setState({ index: 1 });
    await vi.waitFor(() => expect(useStore.getState().queue.length).toBe(5));
    expect(useStore.getState().queue.map(t => t.vault?.recording)).toEqual(["0", "1", "2", "3", "4"]);
    useStore.setState({ index: 2 });
    useStore.setState({ source: "other", queue: [], index: 0 });
    await new Promise(done => setTimeout(done, 0));
    expect(useStore.getState().queue).toEqual([]);
  } finally {
    cancelAlbum();
    resolve.mockRestore();
    useStore.setState(before);
  }
});

it("tries a second demo only on failure and advances after one playable version", async () => {
  const [a,b,c,d] = ["a","b","c","d"].map(recording => ({ recording } as VaultRecord));
  const resolve = vi.fn(async (r: VaultRecord) => r === a ? undefined : { id: r.recording } as Track);
  const read = albumReader([a,c], new AbortController().signal, resolve, new Map([["a",[a,b]],["c",[c,d]]]));
  expect((await read())?.id).toBe("b");
  expect((await read())?.id).toBe("c");
  expect(await read()).toBeUndefined();
  expect(resolve.mock.calls.map(([r]) => r.recording)).toEqual(["a","b","c"]);
});

it("prefers full, good quality versions and rewards confirmed matches", () => {
  const full = { completeness: "Full", quality: "hq", expectedSeconds: 160 } as VaultRecord;
  const verified = { choice: {}, matchTier: "verified" } as VaultResolution;
  expect(versionScore(full)).toBeGreaterThan(versionScore({ ...full, quality: "lq", expectedSeconds: 420 }));
  expect(versionScore(full)).toBeGreaterThan(versionScore(full, verified, ["Snippet"]));
  expect(versionScore(full, verified)).toBeGreaterThan(versionScore(full));
});

it("groups Travis demos, opens without searching and only plays the chosen version", async () => {
  const before = useStore.getState();
  const enabled = useSettings.getState().vault;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const resolve = vi.spyOn(useVault.getState(), "resolveRecording").mockResolvedValue({
    choice: { source: "yt:12345678901" }, mode: "snapshot", verification: null,
  } as VaultResolution);
  try {
    await loadArtistVault("Travis Scott");
    useSettings.setState({ vault: true });
    await act(async () => { root.render(createElement(UnreleasedSection, { artistName: "Travis Scott", openMenu: () => {} })); });
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    for (const [name, count] of [["Don't Play", 4], ["Black Skinhead", 6], ["Nothing But Net", 3]] as const) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, name);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      const buttons = container.querySelectorAll<HTMLButtonElement>(`[aria-label="Choose from ${count} versions of ${name}"]`);
      expect(buttons).toHaveLength(1);
      await act(async () => { buttons[0].click(); });
      expect(container.querySelectorAll("button[aria-current]")).toHaveLength(count);
    }
    expect(resolve).not.toHaveBeenCalled();
    expect(container.textContent).toContain("≈2:41");
    const demo = container.querySelector<HTMLButtonElement>('[aria-label="Play Nothing But Net (Demo 2)"]')!;
    await act(async () => { demo.click(); });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve.mock.calls[0][0].version).toBe("Demo 2");
    expect(useStore.getState().queue).toHaveLength(1);
    expect(useStore.getState().source).toMatch(/^vault:single:/);
    expect(container.textContent).toContain("0:42");
  } finally {
    await act(async () => { root.unmount(); });
    container.remove();
    resolve.mockRestore();
    useStore.setState(before);
    useSettings.setState({ vault: enabled });
  }
});

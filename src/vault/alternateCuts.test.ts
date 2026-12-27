import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import "../import";
import { useSettings } from "../store";
import { alternateCuts } from "./alternateCuts";
import { loadArtistVault } from "./engine";
import { songKey } from "./versions";
import { UnreleasedSection } from "./UnreleasedSection";
import { playAlbum } from "./album";
import type { VaultRecord } from "./types";

vi.mock("./album", () => ({ playAlbum: vi.fn(), cancelAlbum: vi.fn() }));

it("recognizes Trance across lead changes without moving unrelated songs of the same name", async () => {
  for (const [name, expected] of Object.entries({
    Drake: 3, "Travis Scott": 2, "Young Thug": 2, "Destroy Lonely": 0, Future: 0, "Lancey Foux": 0,
  })) {
    const { records, releases } = (await loadArtistVault(name))!;
    const cuts = alternateCuts(records, releases, []);
    const trance = records.filter(r => r.title === "Trance");
    expect(trance.length).toBeGreaterThan(0);
    expect(trance.filter(r => cuts.has(songKey(r))), name).toHaveLength(expected);
  }
});

it("uses release titles and tagged siblings without treating every demo or feature as a cut", () => {
  const demo: VaultRecord = { title: "Still Here", artist: "Example", trackerArtist: "Example", recording: "a", version: "V2" };
  const other = { ...demo, artist: "Other", guests: ["Example"] };
  const tagged = { ...demo, title: "Different", releaseStatus: "alternate_version" };
  const records = [demo, other, tagged, { ...tagged, releaseStatus: undefined, version: "V1" }];
  expect(alternateCuts(records, {}, [])).toEqual(new Set([songKey(tagged)]));
  expect(alternateCuts(records, {}, ["STILL HERE (feat. Guest)"])).toEqual(new Set([songKey(demo), songKey(tagged)]));
});

it.each(["classic", "nonchalant"] as const)("partitions playback and labels search and era results in %s", async look => {
  const { vault, look: previous } = useSettings.getState();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const click = async (label: string) => {
    const button = [...container.querySelectorAll("button")].find(b => b.textContent?.trim().startsWith(label));
    expect(button, label).toBeTruthy();
    await act(async () => { button!.click(); });
  };
  const queue = () => vi.mocked(playAlbum).mock.lastCall![0];
  const rows = () => [...container.querySelectorAll('[role="option"]')].filter(el => el.textContent?.includes("Trance"));
  try {
    useSettings.setState({ vault: true, look });
    const data = (await loadArtistVault("Drake"))!;
    await act(async () => { root.render(createElement(UnreleasedSection, { artistName: "Drake", openMenu: () => {} })); });
    if (look === "nonchalant") await act(async () => { container.querySelector<HTMLButtonElement>(".vi-cover")!.click(); });
    await click("Play all");
    const all = queue();
    expect(all.some(r => r.title === "Trance")).toBe(false);
    expect(all.some(r => r.title === "Vital")).toBe(true);
    await click("Alternate Cuts");
    await act(async () => { container.querySelector<HTMLButtonElement>('[aria-label^="Shuffle unreleased"]')!.click(); });
    const cuts = queue();
    expect(vi.mocked(playAlbum).mock.lastCall![1]).toBe(true);
    expect(cuts.filter(r => r.title === "Trance")).toHaveLength(2);
    expect(cuts.some(r => r.title === "Hotline Bling")).toBe(true);
    expect(cuts.some(r => r.title === "Jaded")).toBe(true);
    expect(new Set([...cuts, ...all].map(songKey)).size).toBe(cuts.length + all.length);
    expect(new Set([...cuts, ...all].map(songKey))).toEqual(new Set(data.records.map(songKey)));
    await click("Honestly, Nevermind");
    await click("Play all");
    expect(queue().some(r => r.title === "Trance")).toBe(true);
    if (!rows().length) await click("Show all");
    expect(rows()[0].textContent).toContain("Alternate Cut");
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Trance");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(rows()).toHaveLength(2);
    for (const row of rows()) expect(row.textContent).toContain("Alternate Cut");
    await click("All Unreleased");
    expect(input.value).toBe("");
    await click("Play all");
    expect(queue()).toEqual(all);
  } finally {
    await act(async () => { root.unmount(); });
    container.remove();
    useSettings.setState({ vault, look: previous });
  }
});

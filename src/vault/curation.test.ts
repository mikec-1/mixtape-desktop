import { expect, it } from "vitest";
import "../import";
import { findCatalogueRecord, loadArtistVault } from "./engine";
import { curateVault } from "./curation";
import { groupVersions } from "./versions";
import type { VaultRecord, VaultResolution } from "./types";
import additions from "./curation-additions.json";

it("partitions the five catalogues without losing or reordering searchable recordings", async () => {
  for (const [artist, count] of Object.entries({
    Drizzy: 10, "Playboi Carti": 12, Ye: 13, JuiceWRLD: 12, "Travi$ Scott": 10,
  })) {
    const data = (await loadArtistVault(artist))!;
    const before = data.records.map(r => r.recording);
    const { popular, unreleased, deepCuts } = data.curation!;
    const groups = [...popular, ...unreleased, ...deepCuts];
    expect(popular, artist).toHaveLength(count);
    expect(new Set(groups.map(g => g.key)).size).toBe(groupVersions(data.records).size);
    expect(groups.flatMap(g => g.versions.map(r => r.recording)).sort()).toEqual([...before].sort());
    expect(data.records.map(r => r.recording)).toEqual(before);
    for (const g of popular) {
      expect(g.selected).toBe(g.versions[0]);
      expect(["Full", "OG File"]).toContain(g.selected.completeness);
    }
    console.info(data.artistKey, popular.length, unreleased.length, deepCuts.length, before.length);
  }
  for (const r of additions) expect(findCatalogueRecord(r.recording)?.title).toBe(r.title);
  expect((await loadArtistVault("Lil Uzi Vert"))!.curation).toBeUndefined();
  expect((await loadArtistVault("Playboi Carti"))!.records.some(r => r.aliases?.includes("24 Songs"))).toBe(true);
  expect((await loadArtistVault("Juice WRLD"))!.curation!.deepCuts.some(g => g.selected.title === "K Like A Russian")).toBe(true);
});

const base: VaultRecord = { trackerArtist: "Drake", artist: "Drake", recording: "a", title: "Vital", quality: "cdq", completeness: "Full" };
const other = {...base, recording: "b", quality: "hq"};
const match: VaultResolution = {
  status: "matched", matchTier: "strict", choice: { source: "sc:1", confidence: "high", outcome: "shortlisted" },
  shortlist: [], decisions: [], verification: null, tags: [], abstainReason: null, failures: [], mode: "live", resolvedAt: 0,
};

it("respects source-specific corrections, expiry and recovery without hiding versions", () => {
  const resolutions = { b: match };
  const pick = (signals: Parameters<typeof curateVault>[2]) => curateVault("Drake", [base, other], { resolutions, ...signals })!.popular[0];
  expect(pick({}).selected).toBe(other);
  for (const tag of ["Snippet", "Poor quality", "Fan edit"]) {
    const group = pick({tags: {"sc:1": [tag]}});
    expect(group.versions).toEqual([base, other]);
  }
  const failedUntil = new Map([["sc:1", 10]]);
  expect(pick({failedUntil, now: 5}).selected).toBe(base);
  expect(pick({failedUntil, now: 11}).selected).toBe(other);
  const localReviews = [{recording: "b", source: "old", boundId: "sc:1", verdict: "rejected", at: 1, reviewerKind: "listener"}] as const;
  expect(pick({localReviews: [...localReviews]}).selected).toBe(base);
  expect(pick({localReviews: [...localReviews], resolutions: {b: {...match, choice: {...match.choice!, source: "sc:2"}}}}).selected).toBe(other);
});

it("keeps weak recordings in Deep Cuts and prevents a guest title collision from entering Popular", () => {
  const records = [base, {...other, artist: "Another Artist"}, {...base, title: "Sketch", recording: "c", completeness: "Snippet"}];
  const result = curateVault("Drake", records, {errors: {a: "failed"}})!;
  expect(result.popular).toHaveLength(0);
  expect(result.unreleased[0].selected.artist).toBe("Another Artist");
  expect(result.deepCuts).toHaveLength(2);
});

import { expect, it } from "vitest";
import "../import";
import { createResolver } from "../../vault/resolver.mjs";
import { finalizeResolution, isPlausibleCandidate, loadArtistVault } from "./engine";
import { needsSearch, rank } from "./ranking";
import type { VaultListing, VaultResolution } from "./types";
import data from "./devSnapshots.json";

// Replay the same saved searches twice. Hold out all review labels from the blind pass.
// An unfamiliar source is unjudged, never counted as correct or incorrect.
it("compares desktop coverage and reviewed first picks against the frozen matcher", async () => {
  const rows = Object.values(data.snapshots).flat() as VaultListing[];
  const listings = new Map(rows.map(row => [row.source, row]));
  const provider = (platform: string) => async (q: string) =>
    rows.filter(l => l.platform === platform && l.query?.toLowerCase() === q.toLowerCase());
  const records = (await Promise.all(["Drake", "Lil Uzi Vert", "Playboi Carti", "Kanye West"].map(loadArtistVault)))
    .flatMap(a => a!.records.filter(r => r.hasSnapshot));
  expect(records.length).toBe(Object.keys(data.snapshots).length);
  for (const blind of [true, false]) {
    const resolver = createResolver({ providers: { yt: provider("yt"), sc: provider("sc") }, reviews: blind ? [] : data.reviews });
    const tally = () => ({ matched: 0, accepted: 0, rejected: 0, unknown: 0, acceptedTop3: 0 });
    const before = tally(), after = tally(), changed = [];
    for (const r of records) {
      const original = finalizeResolution(await resolver.resolve(r), "snapshot", true, r, listings);
      const proposed = needsSearch(original) ? rank(r, original, undefined, [], d => isPlausibleCandidate(d, r, listings.get(d.source))) : original;
      const labels = data.reviews.filter(v => v.recording === r.recording);
      function measure(res: VaultResolution, totals: ReturnType<typeof tally>) {
        const top = [...new Set([res.choice, ...res.shortlist].filter(d => d).map(d => d!.source))].slice(0, 3);
        if (labels.some(v => v.verdict === "accepted" && top.includes(v.source))) totals.acceptedTop3++;
        if (!res.choice) return;
        totals.matched++;
        const label = labels.find(v => v.source === res.choice!.source)?.verdict;
        if (label === "accepted" || label === "rejected") totals[label]++;
        else totals.unknown++;
      }
      measure(original, before);
      measure(proposed, after);
      if (original.choice) expect([proposed.choice, ...proposed.shortlist.slice(0, 3)]).toContainEqual(original.choice);
      if (original.choice?.source !== proposed.choice?.source) {
        changed.push({ id: r.recording, from: original.choice?.source, to: proposed.choice?.source });
        expect(labels.find(v => v.source === original.choice?.source)?.verdict).not.toBe("accepted");
        expect(labels.find(v => v.source === proposed.choice?.source)?.verdict).not.toBe("rejected");
      }
    }
    console.info(JSON.stringify({ blind, recordings: records.length, before, after, changed }));
    expect(after.matched).toBeGreaterThanOrEqual(before.matched);
    expect(after.acceptedTop3).toBeGreaterThanOrEqual(before.acceptedTop3);
    if (!blind) expect(after.matched).toBeGreaterThanOrEqual(30);
  }
});

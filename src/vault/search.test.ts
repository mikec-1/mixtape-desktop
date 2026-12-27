import { expect, it, vi } from "vitest";
import "../import";
import { matchRecording } from "../../vault/match.mjs";
import { albumOrder, albumReader } from "./album";
import { cachedMatch, clearMatches, saveMatch } from "./cache";
import { createDiscovery } from "./discovery";
import { finalizeResolution, isPlausibleCandidate, toVaultTrack } from "./engine";
import { expand } from "./progressive";
import { rank, reputation } from "./ranking";
import type { LocalReview, VaultDecision, VaultListing, VaultRecord, VaultResolution } from "./types";

const r: VaultRecord = { recording: "one", artist: "Example", trackerArtist: "Example", title: "Over Water", era: "2019", expectedSeconds: 180 };
const a: VaultDecision = { source: "sc:11", outcome: "shortlisted", confidence: "medium", seconds: 196, score: 8, uploaderId: "sc:4" };
const b: VaultDecision = { ...a, source: "sc:12", seconds: 182, uploaderId: "sc:9" };
const base: VaultResolution = { choice: a, matchTier: "plausible", status: "matched", shortlist: [a], decisions: [a], verification: null,
  tags: [], failures: [], abstainReason: null, mode: "live", resolvedAt: Date.now() };
const extra = { ...base, choice: b, decisions: [b], shortlist: [b] };
const reviews: LocalReview[] = [1, 2].map(n => ({ source: "sc:" + n, artist: "Example", recording: "other" + n, uploaderId: "sc:9",
  verdict: "accepted", reviewerKind: "listener", confirmed: true, at: n }));

it("limits reputation to explicit artist-specific evidence and distinct provider IDs", () => {
  expect(reputation("Other", reviews).size).toBe(0);
  expect(reputation("Example", reviews.map(v => ({ ...v, confirmed: false }))).size).toBe(0);
  expect(reputation("Example", [reviews[0], reviews[0]]).get("sc:9")?.trusted).toBe(false);
  expect(reputation("Example", reviews).get("sc:9")?.trusted).toBe(true);
  const bad: LocalReview = { ...reviews[0], source: "sc:3", verdict: "rejected", note: "Wrong artist" };
  expect(reputation("Example", [...reviews, bad]).get("sc:9")?.trusted).toBe(false);
  expect(reputation("Example", [...reviews, { ...bad, note: "Wrong version" }]).get("sc:9")?.trusted).toBe(true);
});

it("preserves the original match and respects exclusions, verified and preferred sources", () => {
  const improved = rank(r, base, extra, reviews, () => true);
  expect(improved.choice).toBe(b);
  expect(improved.shortlist[1]).toBe(a);
  expect(rank(r, base, extra, [], () => true).choice).toBe(a);
  expect(rank(r, base, extra, reviews, () => false).choice).toBe(a);
  expect(rank(r, { ...base, verification: "developer" }, extra, reviews, () => true).choice).toBe(a);
  expect(rank(r, base, extra, [...reviews, { ...reviews[0], recording: "one", source: a.source }], () => true).choice).toBe(a);
});

it("discovers a missing title through a trusted account, ignores impostors and still screens junk", async () => {
  const row: VaultListing = { platform: "sc", source: "sc:12", title: "Example - Over Water", uploader: "Same Name", uploaderId: "sc:9", seconds: 180 };
  const read = vi.fn(async () => [row, { ...row, source: "sc:13", uploaderId: "sc:8" },
    { ...row, source: "sc:14", title: row.title + " (Instrumental)" }]);
  const discover = createDiscovery(read);
  const signal = new AbortController().signal;
  const rows = await expand(r, reviews, { yt: async () => { throw Error("offline"); } }, false, signal, discover);
  await expand({ ...r, title: "Another" }, reviews, {}, false, signal, discover);
  expect(read).toHaveBeenCalledTimes(1);
  expect(rows.map(x => x.source)).toEqual(["sc:12", "sc:14"]);
  const map = new Map(rows.map(x => [x.source, x]));
  const more = finalizeResolution(matchRecording(r, rows), "live", true, r, map);
  const missing = finalizeResolution({}, "live", true, r, map);
  expect(rank(r, missing, more, reviews, d => isPlausibleCandidate(d, r, map.get(d.source))).choice?.source).toBe("sc:12");
  expect(more.shortlist.some(d => d.source === "sc:14")).toBe(false);
});

it("keeps slow additional queries bounded and honors cancellation", async () => {
  const controller = new AbortController();
  const pending = expand(r, [], { yt: () => new Promise(() => {}) }, true, controller.signal);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  const queries: string[] = [];
  await expand(r, [], { yt: async q => { queries.push(q); return []; } }, true);
  expect(queries).toEqual(["Example Over Water unreleased", "Example Over Water 2019 leak"]);
});

it("never reuses expired, rejected, failed or changed-recording matches", () => {
  clearMatches();
  saveMatch("one", "v1", base);
  expect(cachedMatch("one", "v1", new Set())?.choice).toEqual(a);
  expect(cachedMatch("one", "v2", new Set())).toBeUndefined();
  expect(cachedMatch("one", "v1", new Set([a.source]))).toBeUndefined();
  saveMatch("one", "v1", { ...base, resolvedAt: 0 });
  expect(cachedMatch("one", "v1", new Set())).toBeUndefined();
  saveMatch("one", "v1", { ...base, failures: [{ platform: "yt", query: "", reason: "offline" }] });
  expect(cachedMatch("one", "v1", new Set())).toBeUndefined();
  clearMatches();
});

it("reads the filtered album lazily, skips duplicates and misses, and stops on cancellation", async () => {
  const list = [r, r, r, r, r];
  const controller = new AbortController();
  const resolve = vi.fn(async () => toVaultTrack(r, a, "live", null));
  resolve.mockRejectedValueOnce(Error("unavailable")).mockResolvedValueOnce(toVaultTrack(r, b, "live", null))
    .mockResolvedValueOnce(toVaultTrack(r, b, "live", null));
  const read = albumReader(albumOrder(list, false), controller.signal, resolve);
  expect((await read())?.id).toBe(b.source);
  expect(resolve).toHaveBeenCalledTimes(2);
  expect((await read())?.id).toBe(a.source);
  controller.abort();
  expect(await read()).toBeUndefined();
  expect(resolve).toHaveBeenCalledTimes(4);
  expect(albumOrder(list, true)).toHaveLength(list.length);
});

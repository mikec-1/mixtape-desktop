import type { ReleaseIndex } from "./releaseMatch";
import expansion from "./expansion.json";
import { create } from "zustand";
import { inApp } from "../http";
import { discardQueued, enqueue, evictCache, notify, patchAll, play, restartVaultTrack, stopVaultTrack, useStore } from "../store";
import { cachedMatch, clearMatches, saveMatch } from "./cache";
import { needsSearch, rank } from "./ranking";
import { expand } from "./progressive";
import { curateVault, type VaultCuration } from "./curation";
import { sourceOf, useSourceTags, type Report } from "./feedback";
import type { Track } from "../yt";
import { createResolver, indexArtists } from "../../vault/resolver.mjs";
import { matchRecording } from "../../vault/match.mjs";
import { groupSongs } from "../../vault/groups.mjs";
import { nativeProviders } from "../../vault/native.mjs";
import { HARD_BLOCK_REASONS, listenerExclusionReason, vocalQualityBonus } from "./filter";
import type { LocalReview, VaultDecision, VaultEraSummary, VaultGroup, VaultListing, VaultMatchTier, VaultMode, VaultRecord, VaultResolution } from "./types";
import { getTestAudioFixtures, type TestAudioFixture } from "./testAudio";

const REVIEWS_KEY = "vault-reviews-v1";

// Canonical artist name normalization for matching Mixtape Artist page names to local Vault catalogue keys.
const batches: Partial<Record<string, () => Promise<VaultRecord[]>>> = import.meta.glob<VaultRecord[]>("./artists/*.json", { import: "default" });
const ARTIST_ALIASES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(expansion).flatMap(([name, aliases]) => [name, ...aliases].map(a => [a.toLowerCase(), name]))),
  drake: "Drake",
  drizzy: "Drake",
  "lil uzi vert": "Lil Uzi Vert",
  "playboi carti": "Playboi Carti",
  "kanye west": "Kanye West",
  ye: "Kanye West",
  "juice wrld": "Juice WRLD",
  juicewrld: "Juice WRLD",
  juicethekidd: "Juice WRLD",
  "juice the kidd": "Juice WRLD",
  "travis scott": "Travis Scott",
  "travi$ scott": "Travis Scott",
};

export function resolveVaultArtistKey(name?: string): string | undefined {
  if (!name) return undefined;
  return ARTIST_ALIASES[name.trim().replace(/\s+/g, " ").toLowerCase()];
}

function readLocalReviews(): LocalReview[] {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(REVIEWS_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalReviews(reviews: LocalReview[]) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(REVIEWS_KEY, JSON.stringify(reviews));
  } catch {
    // ignore storage quota failures in private/test environments
  }
}

type SnapshotData = {
  generatedAt: string;
  snapshots: Record<string, VaultListing[]>;
  reviews: { recording: string; source: string; verdict: "accepted" | "rejected"; reviewerKind: "team" }[];
};

let releasePromise: Promise<ReleaseIndex> | undefined;
let snapPromise: Promise<SnapshotData> | undefined;
const catalogues = new Map<string, Promise<(artist: string) => VaultRecord[]>>();
const byRecording = new Map<string, VaultRecord>();

// Session-only cache of legacy SoundCloud permalink -> numeric sc:<id> bindings resolved on demand via soundcloud.resolve().
const scPermalinkBindings = new Map<string, string>();
// Raw listing metadata captured from providers (title, description, uploader, genre, tags, publisherArtist) for strict instrumental & wrong-artist filtering.
const rawListingsBySource = new Map<string, VaultListing>();

// Keep the large trackers off the initial load, including when a user only visits a pilot artist.
async function ensureCatalogue(artist: string) {
  const batch = batches[`./artists/${artist}.json`];
  const group = artist;
  let pending = catalogues.get(group);
  if (!pending) {
    pending = (async () => {
      const records: VaultRecord[] = batch ? await batch() : group === "Juice WRLD" ? (await import("./juice-wrld.json")).default
        : group === "Travis Scott" ? (await import("./travis-scott.json")).default
        : (await import("./devCatalogue.json")).default.records.filter(r => r.trackerArtist === artist);
      const lookup = indexArtists(records) as (artist: string) => VaultRecord[];
      for (const name of new Set(records.map(r => r.trackerArtist)))
        for (const r of lookup(name)) byRecording.set(r.recording, r);
      return lookup;
    })().catch(error => { catalogues.delete(group); throw error; });
    catalogues.set(group, pending);
  }
  return pending;
}

async function ensureSnapshots(): Promise<SnapshotData> {
  snapPromise ??= import("./devSnapshots.json").then((m) => (m.default ?? m) as SnapshotData);
  return snapPromise;
}

export function formatDuration(seconds?: number | null): string | undefined {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

type ArtistVault = {
  artistKey: string;
  records: VaultRecord[];
  groups: VaultGroup[];
  eras: VaultEraSummary[];
  releases: ReleaseIndex;
  readonly curation: VaultCuration | undefined;
};

// Reuse the parsed spotlight catalogues during navigation. The curation getter
// still reads current feedback each time a new profile mounts.
const recent = new Map<string, ArtistVault>();
export function peekArtistVault(key: string) {
  return recent.get(key);
}

export async function loadArtistVault(artistName: string): Promise<ArtistVault | undefined> {
  const artistKey = resolveVaultArtistKey(artistName);
  if (!artistKey) return undefined;
  const cached = recent.get(artistKey);
  if (cached) return cached;
  releasePromise ??= import("./releaseIndex.json").then(m => m.default).catch(error => { releasePromise = undefined; throw error; });
  const [lookup, releases] = await Promise.all([ensureCatalogue(artistKey), releasePromise]);
  const records = lookup(artistKey);
  if (!records.length) return undefined;

  const groups = groupSongs(records) as VaultGroup[];
  const eraMap = new Map<string, VaultEraSummary>();
  for (const r of records) {
    const name = r.era?.trim() || "Other";
    const entry = eraMap.get(name) ?? { name, count: 0, snapshotCount: 0 };
    entry.count++;
    if (r.hasSnapshot) entry.snapshotCount++;
    eraMap.set(name, entry);
  }
  const eras = [...eraMap.values()].sort((a, b) => b.snapshotCount - a.snapshotCount || b.count - a.count || a.name.localeCompare(b.name));
  const data = {
    artistKey, records, groups, eras, releases,
    // Only compute sections when requested. Re-read source feedback on each access.
    get curation() {
      const { resolutions, errors, localReviews } = useVault.getState();
      return curateVault(artistKey, records, { resolutions, errors, localReviews, failedUntil, now: Date.now(), tags: useSourceTags.getState().bySource });
    },
  };
  recent.set(artistKey, data);
  if (recent.size > 9) recent.delete(recent.keys().next().value!);
  return data;
}

export function findCatalogueRecord(recordingId: string): VaultRecord | undefined {
  return byRecording.get(recordingId);
}

// Check whether a shortlisted decision is a clean, plausible solo/unverified candidate (already passed all hard junk filters + artist/instrumental checks).
export function isPlausibleCandidate(d: VaultDecision, record?: VaultRecord, rawListing?: Partial<VaultListing>): boolean {
  if (d.outcome !== "shortlisted") return false;
  if (d.confidence === "rejected" || d.confidence === "supplemental") return false;
  const sig = d.signals;
  if (!sig?.titleMatch || !sig?.artistMatch) return false;
  // Require artist in title/slug or verified artist (never rely on a description-only artist mention).
  if (!sig.artistInTitleOrSlug && !sig.trustedArtist) return false;
  if (sig.creditConflict || sig.releaseBlocked) return false;
  if (sig.durationStatus === "suspiciously_long") return false;
  if ((d.reasons ?? []).some((r) => HARD_BLOCK_REASONS.has(r))) return false;
  if (record) {
    const extraReason = listenerExclusionReason(record, rawListing ?? rawListingsBySource.get(d.source) ?? {}, d);
    if (extraReason) return false;
  }
  return true;
}

// Prefer sources directly playable in the current runtime (desktop streams both YT and numeric SC; browser only streams YT).
function runtimePlayabilityRank(source: string, desktop: boolean): number {
  if (source.startsWith("yt:")) return 2;
  if (/^sc:\d+$/.test(source)) return desktop ? 2 : 0;
  if (source.startsWith("sc:")) return desktop ? 1 : 0;
  return 0;
}

// Normalize a raw resolver result into a listener-ready VaultResolution.
// Keeps vault/match.mjs strict for "strict" / "verified" tiers, filters out instrumentals/beats/wrong-artist uploads,
// and promotes clean shortlisted solo matches as "plausible" (unverified).
export function finalizeResolution(
  raw: any,
  mode: VaultMode,
  desktop = inApp,
  record?: VaultRecord,
  listingsMap: Map<string, Partial<VaultListing>> = rawListingsBySource,
): VaultResolution {
  const rawDecisions: VaultDecision[] = raw.decisions ?? [];
  const rawShortlist: VaultDecision[] = raw.shortlist ?? [];

  // Enrich decisions with uploader metadata and apply strict instrumental/wrong-artist screening to unverified entries.
  const verifiedSource = raw.verification ? raw.choice?.source : undefined;
  const decisions: VaultDecision[] = rawDecisions.map((d) => {
    const listing = listingsMap.get(d.source);
    const enriched: VaultDecision = listing ? { ...d, uploader: listing.uploader || d.uploader, uploaderId: listing.uploaderId,
      views: listing.views ?? (listing.plays ? String(listing.plays) : undefined) } : d;
    if (!record || enriched.source === verifiedSource || enriched.confidence === "rejected") return enriched;
    const reason = listenerExclusionReason(record, listing ?? {}, enriched);
    if (!reason) return enriched;
    return {
      ...enriched,
      confidence: "rejected",
      outcome: "excluded",
      reasons: [...new Set([...(enriched.reasons ?? []), reason])],
    };
  });

  const decisionBySource = new Map(decisions.map((d) => [d.source, d]));

  // Keep only shortlisted candidates that survived instrumental and wrong-artist screening.
  const shortlist = rawShortlist
    .map((d) => decisionBySource.get(d.source) ?? d)
    .filter((d) => d.outcome === "shortlisted" && d.confidence !== "rejected")
    .sort((a, b) => {
      const la = listingsMap.get(a.source) ?? {};
      const lb = listingsMap.get(b.source) ?? {};
      const rankA = (a.score ?? 0) + vocalQualityBonus(la, a);
      const rankB = (b.score ?? 0) + vocalQualityBonus(lb, b);
      return (
        runtimePlayabilityRank(b.source, desktop) - runtimePlayabilityRank(a.source, desktop) ||
        rankB - rankA
      );
    });

  let choice: VaultDecision | null = raw.choice ? (decisionBySource.get(raw.choice.source) ?? raw.choice) : null;
  let verification: VaultResolution["verification"] = raw.verification ?? null;

  // Drop an unverified auto-choice if our instrumental / wrong-artist filter flagged it.
  if (choice && !verification && (choice.confidence === "rejected" || choice.outcome !== "shortlisted")) {
    choice = null;
  }

  let matchTier: VaultMatchTier = choice ? (verification ? "verified" : "strict") : null;

  // In browser preview (no SC audio), if a strict pick is SoundCloud and there's a clean YouTube candidate in shortlist, prefer the playable YT candidate.
  if (choice && !desktop && choice.source.startsWith("sc:")) {
    const ytAlt = shortlist.find((d) => d.source.startsWith("yt:") && isPlausibleCandidate(d, record, listingsMap.get(d.source)));
    if (ytAlt) {
      choice = ytAlt;
      verification = null;
      matchTier = ytAlt.confidence === "high" ? "strict" : "plausible";
    }
  }

  // If the strict matcher abstained (or its unverified pick was filtered out), pick the cleanest shortlisted candidate as a plausible unverified match.
  if (!choice && shortlist.length) {
    const plausible = shortlist.filter((d) => isPlausibleCandidate(d, record, listingsMap.get(d.source)));
    if (plausible[0]) {
      choice = plausible[0];
      verification = null;
      matchTier = plausible[0].confidence === "high" ? "strict" : "plausible";
    }
  }

  const failures = raw.failures ?? [];
  const status: VaultResolution["status"] = choice ? "matched" : failures.length ? "search_failed" : "unavailable";
  return {
    status,
    matchTier,
    choice,
    autoChoice: raw.autoChoice ?? null,
    shortlist,
    decisions,
    verification,
    tags: raw.tags ?? [],
    abstainReason: choice ? null : (raw.abstainReason ?? (rawDecisions.length ? "all_excluded" : "no_candidates")),
    failures,
    availability: raw.availability ?? "unknown",
    mode,
    resolvedAt: Date.now(),
  };
}

// Active resolver instance, rebuilt only when mode or local reviews reset.
type ResolverInstance = ReturnType<typeof createResolver>;
let activeResolver: { mode: VaultMode; engine: ResolverInstance } | undefined;
let liveProvidersCache: Record<string, (query: string, signal?: AbortSignal) => Promise<any[]>> | undefined;

async function getLiveProviders() {
  if (liveProvidersCache) return liveProvidersCache;
  const [{ searchYouTube }, { scSearchTracks }] = await Promise.all([import("../yt"), import("../soundcloud")]);
  const raw = nativeProviders({ searchYouTube, scSearchTracks });
  const wrap = (platform: "yt" | "sc", fn: (query: string, signal?: AbortSignal) => Promise<any[]>) => async (query: string, signal?: AbortSignal) => {
    const rows: VaultListing[] = await fn(query, signal);
    for (const r of rows) {
      if (r?.source) rawListingsBySource.set(r.source, { ...r, platform, query });
    }
    return rows;
  };
  liveProvidersCache = {
    yt: wrap("yt", raw.yt),
    sc: wrap("sc", raw.sc),
  };
  return liveProvidersCache;
}

// A temporary playback failure isn't a listener report. Allow the upload to recover.
const failedUntil = new Map<string, number>();
const pending = new Map<string, symbol>();
function listenerChoice(id: string) {
  const reviews = useVault.getState().localReviews.filter(r => r.recording === id);
  const excluded = new Set(reviews.filter(r => r.verdict === "rejected").flatMap(r => [r.source, ...(r.boundId ? [r.boundId] : [])]));
  for (const [source, until] of failedUntil) {
    if (until > Date.now()) excluded.add(source);
    else failedUntil.delete(source);
  }
  return { excluded, preferred: reviews.find(r => r.verdict === "accepted")?.source };
}

export function rejectedTrack(t: Track) {
  return !!t.vault && useVault.getState().localReviews.some(r => r.recording === t.vault!.recording && r.verdict === "rejected" &&
    (r.source === sourceOf(t) || r.source === t.id || r.boundId === t.id));
}

async function buildResolver(mode: VaultMode): Promise<ResolverInstance> {
  const snapData = await ensureSnapshots();
  const options = { reviews: snapData.reviews, listenerChoice };

  if (mode === "live") {
    if (!inApp) throw new Error("Live Vault metadata search is only available inside the desktop app.");
    const providers = await getLiveProviders();
    return createResolver({ providers, ...options, timeoutMs: 12_000 });
  }

  // Snapshot replay mode: index saved listings by (platform, normalized query) without touching any external host.
  const byPlatformQuery = new Map<string, VaultListing[]>();
  for (const listings of Object.values(snapData.snapshots)) {
    for (const l of listings) {
      if (l?.source) rawListingsBySource.set(l.source, l);
      const k = `${l.platform}::${String(l.query ?? "").trim().toLowerCase()}`;
      let bucket = byPlatformQuery.get(k);
      if (!bucket) {
        bucket = [];
        byPlatformQuery.set(k, bucket);
      }
      if (!bucket.some((x) => x.source === l.source)) bucket.push(l);
    }
  }
  const replay = (platform: "yt" | "sc") => async (query: string) => {
    const k = `${platform}::${query.trim().toLowerCase()}`;
    return byPlatformQuery.get(k) ?? [];
  };
  return createResolver({
    providers: { yt: replay("yt"), sc: replay("sc") },
    ...options,
    positiveMs: 600_000,
    negativeMs: 30_000,
  });
}

async function getResolver(mode: VaultMode): Promise<ResolverInstance> {
  if (activeResolver?.mode === mode) return activeResolver.engine;
  const engine = await buildResolver(mode);
  activeResolver = { mode, engine };
  return engine;
}

// When standard live queries only returned instrumentals/covers/wrong-artist uploads, run one targeted "<artist> <title> unreleased" round to surface vocal leaks.
async function liveUnreleasedFallback(record: VaultRecord, existingRes: VaultResolution, signal?: AbortSignal): Promise<VaultResolution> {
  if (!inApp) return existingRes;
  const providers = await getLiveProviders();
  const query = `${record.artist} ${record.title} unreleased`.replace(/\s+/g, " ").trim();
  const batches = await Promise.all(
    (["yt", "sc"] as const).map(async (platform) => {
      try {
        const rows = await providers[platform](query, signal);
        return rows.map((row: any, i: number) => ({ ...row, platform, query, rank: i + 1 }));
      } catch {
        return [];
      }
    }),
  );
  const extraListings = batches.flat();
  if (!extraListings.length) return existingRes;

  const snapData = await ensureSnapshots();
  const rejected = new Set([
    ...snapData.reviews.filter((v) => v.verdict === "rejected").map((v) => v.source),
    ...listenerChoice(record.recording).excluded,
  ]);
  const matched = matchRecording(record, extraListings, { rejectedSources: rejected, limits: { yt: 10, sc: 10 } });
  const fallbackRes = finalizeResolution(matched, "live", inApp, record);
  if (fallbackRes.choice) return fallbackRes;
  // Merge diagnostics if still unavailable so Versions/Inspector can display candidates from both rounds.
  const seen = new Set(existingRes.decisions.map((d) => d.source));
  return {
    ...existingRes,
    shortlist: [...existingRes.shortlist, ...fallbackRes.shortlist.filter((d) => !seen.has(d.source))].slice(0, 3),
    decisions: [...existingRes.decisions, ...fallbackRes.decisions.filter((d) => !seen.has(d.source))],
  };
}

export function resetResolverCache() {
  pending.clear();
  activeResolver = undefined;
}

// Resolve a legacy SoundCloud permalink (sc:user/slug) to its exact numeric sc:<id> in the desktop app via soundcloud.resolve().
export async function resolvePlayableSourceId(source: string): Promise<string> {
  if (!source.startsWith("sc:") || /^sc:\d+$/.test(source)) return source;
  const cached = scPermalinkBindings.get(source);
  if (cached) return cached;
  if (!inApp) throw new Error("SoundCloud streaming requires the desktop app (pnpm tauri dev).");
  const slug = source.slice(3).replace(/^\/+/, "");
  const { resolve } = await import("../soundcloud");
  const resolved = await resolve(`https://soundcloud.com/${slug}`);
  if (!resolved || !("song" in resolved) || !/^sc:\d+$/.test(resolved.song.id)) {
    throw new Error("This SoundCloud upload is no longer available.");
  }
  scPermalinkBindings.set(source, resolved.song.id);
  return resolved.song.id;
}

// Convert a resolved Vault recording + chosen candidate into an exact-source Mixtape Track.
export function toVaultTrack(
  record: VaultRecord,
  choice: VaultDecision,
  mode: VaultMode,
  verification: VaultResolution["verification"],
  playableId = choice.source,
): Track {
  const guests = (record.guests ?? []).filter((g) => g.toLowerCase() !== record.artist.toLowerCase());
  const artists = [{ name: record.artist }, ...guests.map((name) => ({ name }))];
  const duration = formatDuration(choice.seconds ?? record.expectedSeconds);
  const title = record.version ? `${record.title} (${record.version})` : record.title;
  return {
    id: playableId,
    title,
    artists,
    album: record.era ? `${record.era} · Unreleased` : "Unreleased",
    duration,
    exact: true,
    vault: {
      recording: record.recording,
      source: choice.source,
      uploaderId: choice.uploaderId,
      artist: record.trackerArtist,
      era: record.era,
      mode,
      verification,
    },
  };
}

export function toTestFixtureTrack(fixture: TestAudioFixture, sourceIndex: number): Track {
  const src = fixture.sources[sourceIndex] ?? fixture.sources[0];
  return {
    id: src.source,
    title: `${fixture.title} — ${src.label}`,
    artists: [{ name: "Vault Audio Test" }],
    album: "Isolated Test Media",
    duration: fixture.duration,
    ...(src.file ? { file: src.file } : {}),
    exact: true,
    vault: {
      recording: fixture.recording,
      artist: "Vault Audio Test",
      era: "Test Fixture",
      mode: "test",
      verification: null,
    },
  };
}

type VaultState = {
  mode: VaultMode;
  inspectorOpen: boolean;
  selectedRecording: string | null;
  resolving: Record<string, boolean>;
  resolutions: Record<string, VaultResolution>;
  errors: Record<string, string>;
  localReviews: LocalReview[];
  testFixtureSource: Record<string, number>;
  setMode: (mode: VaultMode) => void;
  setInspectorOpen: (open: boolean) => void;
  selectRecording: (recordingId: string | null) => void;
  recordLocalReview: (review: LocalReview) => void;
  clearLocalReviews: () => void;
  resolveRecording: (record: VaultRecord, opts?: { force?: boolean; signal?: AbortSignal }) => Promise<VaultResolution | undefined>;
  replaceRecordingSource: (record: VaultRecord, source: string, reason?: "incorrect" | "deleted" | Report, boundId?: string, uploaderId?: string) => Promise<VaultResolution | undefined>;
  pickCandidate: (record: VaultRecord, decision: VaultDecision) => VaultResolution;
  setTestFixtureSource: (recordingId: string, index: number) => void;
};

export const useVault = create<VaultState>((set, get) => ({
  // Default to live native search inside the desktop app (pnpm tauri dev), and offline saved snapshots in browser preview.
  mode: inApp ? "live" : "snapshot",
  inspectorOpen: false,
  selectedRecording: null,
  resolving: {},
  resolutions: {},
  errors: {},
  localReviews: readLocalReviews(),
  testFixtureSource: {},

  setMode: (mode) => {
    if (mode === "live" && !inApp) {
      notify({ warn: true, text: "Live search requires the desktop app", detail: "Run pnpm tauri dev in mixtape-vault for live YouTube + SoundCloud search." });
      return;
    }
    resetResolverCache();
    set({ mode, resolutions: {}, errors: {}, resolving: {} });
  },

  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),

  selectRecording: (selectedRecording) => set({ selectedRecording }),

  recordLocalReview: (review) => {
    const next = [
      ...get().localReviews.filter((r) => !(r.recording === review.recording && (r.source === review.source || (r.verdict === "accepted" && review.verdict === "accepted")))),
      review,
    ];
    activeResolver?.engine.invalidate(review.recording);
    saveMatch(review.recording, "");
    writeLocalReviews(next);
    set({ localReviews: next });
  },

  clearLocalReviews: () => {
    writeLocalReviews([]);
    clearMatches();
    resetResolverCache();
    set({ localReviews: [], resolutions: {}, errors: {}, resolving: {} });
    notify({ text: "Cleared local Vault corrections" });
  },

  resolveRecording: async (record, opts) => {
    const id = record.recording;
    const mode = get().mode;
    const revision = record.canonicalId ?? id;
    const cached = get().resolutions[id];
    if (!cached && !opts?.force && mode === "live") {
      const hit = cachedMatch(id, revision, listenerChoice(id).excluded);
      if (hit) {
        set(s => ({ resolutions: { ...s.resolutions, [id]: hit } }));
        return hit;
      }
    }
    if (opts?.force && mode === "live") saveMatch(id, revision);
    if (!opts?.force && cached?.mode === mode && (!cached.choice || !listenerChoice(id).excluded.has(cached.choice.source)) && Date.now() - cached.resolvedAt < (cached.choice ? 600_000 : 30_000)) return cached;
    const request = Symbol();
    pending.set(id, request);
    set((s) => ({
      resolving: { ...s.resolving, [id]: true },
      errors: Object.fromEntries(Object.entries(s.errors).filter(([k]) => k !== id)),
    }));
    try {
      const engine = await getResolver(mode);
      if (pending.get(id) !== request) return;
      if (opts?.force || cached) engine.invalidate(id);
      const raw = await engine.resolve(record, { signal: opts?.signal });
      if (pending.get(id) !== request) return;
      let resolution = finalizeResolution(raw, mode, inApp, record);
      if (mode === "live" && !resolution.choice && !opts?.signal?.aborted) {
        resolution = await liveUnreleasedFallback(record, resolution, opts?.signal);
      }
      opts?.signal?.throwIfAborted();
      if (pending.get(id) !== request) return;
      const { preferred } = listenerChoice(id);
      const kept = preferred && resolution.decisions.find(d => d.source === preferred && d.outcome === "shortlisted" && d.confidence !== "rejected" && runtimePlayabilityRank(d.source, inApp));
      if (kept && kept.source !== resolution.choice?.source) {
        resolution = { ...resolution, choice: kept, status: "matched", verification: null, matchTier: kept.confidence === "high" ? "strict" : "plausible", abstainReason: null };
      }
      if (!kept && (needsSearch(resolution) || (preferred && !resolution.verification))) {
        let more: VaultResolution | undefined;
        if (mode === "live") try {
          const rows = await expand(record, get().localReviews, await getLiveProviders(), !!resolution.choice, opts?.signal);
          if (pending.get(id) !== request) return;
          if (rows.length) {
            const team = (await ensureSnapshots()).reviews;
            const blocked = new Set([...listenerChoice(id).excluded, ...team.filter(v => v.verdict === "rejected").map(v => v.source)]);
            for (const row of rows) if (!rawListingsBySource.has(row.source)) rawListingsBySource.set(row.source, row);
            const matched = matchRecording(record, rows, { rejectedSources: blocked, limits: { yt: 10, sc: 10 } });
            more = finalizeResolution(matched, mode, inApp, record);
          }
        } catch {
          // Discovery is optional. A malformed feed or unavailable provider must leave the first match intact.
          opts?.signal?.throwIfAborted();
        }
        resolution = rank(record, resolution, more, get().localReviews, d =>
          !!runtimePlayabilityRank(d.source, inApp) && isPlausibleCandidate(d, record));
      }
      if (pending.get(id) !== request) return;
      if (mode === "live") saveMatch(id, revision, resolution);
      set((s) => ({
        resolving: { ...s.resolving, [id]: false },
        resolutions: { ...s.resolutions, [id]: resolution },
      }));
      return resolution;
    } catch (e) {
      if (pending.get(id) !== request) return;
      if ((e as Error)?.name === "AbortError") {
        set((s) => ({ resolving: { ...s.resolving, [id]: false } }));
        return undefined;
      }
      const message = e instanceof Error ? e.message : String(e);
      set((s) => ({
        resolving: { ...s.resolving, [id]: false },
        errors: { ...s.errors, [id]: message },
      }));
      return undefined;
    } finally {
      if (pending.get(id) === request) pending.delete(id);
    }
  },

  replaceRecordingSource: async (record, source, reason = "incorrect", boundId = scPermalinkBindings.get(source), uploaderId) => {
    const id = record.recording;
    const ids = new Set([source, boundId ?? source]);
    const matches = (t: Track) => t.vault?.recording === id && (ids.has(t.id) || ids.has(sourceOf(t)));
    for (const key of ids) evictCache(key);
    if (reason === "deleted") {
      for (const key of ids) failedUntil.set(key, Date.now() + 60_000);
      scPermalinkBindings.delete(source);
    } else {
      get().recordLocalReview({ recording: id, source, boundId, artist: record.trackerArtist,
        uploaderId: get().resolutions[id]?.decisions.find(d => d.source === source)?.uploaderId ?? rawListingsBySource.get(source)?.uploaderId ?? uploaderId,
        verdict: "rejected", reviewerKind: "listener", note: reason, at: Date.now() });
      const { queue, index } = useStore.getState();
      if (queue[index] && matches(queue[index])) stopVaultTrack();
    }
    const rest = { ...get().resolutions };
    delete rest[id];
    set({ resolutions: rest });
    const resolution = await get().resolveRecording(record, { force: true });
    if (get().resolutions[id] !== resolution) return;
    if (!resolution?.choice) {
      if (reason !== "deleted") discardQueued(matches);
      return resolution;
    }
    const choice = resolution.choice;
    const playable = await resolvePlayableSourceId(choice.source).catch(() => undefined);
    if (get().resolutions[id] !== resolution) return;
    if (!playable || ids.has(playable) || !runtimePlayabilityRank(playable, inApp)) {
      if (reason !== "deleted") discardQueued(matches);
      set(s => ({ resolutions: { ...s.resolutions, [id]: { ...resolution, choice: null, status: "unavailable", verification: null, matchTier: null } } }));
      return get().resolutions[id];
    }
    const replacement = toVaultTrack(record, choice, resolution.mode, resolution.verification, playable);
    const st = useStore.getState();
    const current = st.queue[st.index];
    patchAll(new Map([...ids].map(key => [key, replacement])), id);
    if (reason !== "deleted" && current && matches(current) && useStore.getState().queue[st.index]?.id === playable) {
      restartVaultTrack();
    }
    return resolution;
  },

  pickCandidate: (record, decision) => {
    const id = record.recording;
    const prev = get().resolutions[id];
    const mode = prev?.mode ?? get().mode;
    const oldSource = prev?.choice?.source;
    if (prev && (listenerChoice(id).excluded.has(decision.source) || decision.confidence === "rejected")) return prev;
    if (decision.outcome === "shortlisted" && decision.confidence !== "rejected" && runtimePlayabilityRank(decision.source, inApp)) {
      get().recordLocalReview({ recording: id, source: decision.source, artist: record.trackerArtist, uploaderId: decision.uploaderId,
        confirmed: get().localReviews.some(r => r.recording === id && r.source === decision.source && r.confirmed), verdict: "accepted", reviewerKind: "listener", at: Date.now() });
    }
    if (oldSource && oldSource !== decision.source) evictCache(oldSource);

    // Switching to another candidate never inherits the previous source's verification badge.
    const nextVerification = decision.source === prev?.choice?.source ? prev.verification : null;
    const next: VaultResolution = {
      status: "matched",
      matchTier: nextVerification ? "verified" : decision.confidence === "high" ? "strict" : "plausible",
      choice: decision,
      autoChoice: prev?.autoChoice ?? null,
      shortlist: prev?.shortlist ?? [decision],
      decisions: prev?.decisions ?? [decision],
      verification: nextVerification,
      tags: prev?.tags ?? [],
      abstainReason: null,
      failures: prev?.failures ?? [],
      availability: "unknown",
      mode,
      resolvedAt: Date.now(),
    };
    pending.delete(id);
    set((s) => ({ resolving: { ...s.resolving, [id]: false }, resolutions: { ...s.resolutions, [id]: next } }));
    return next;
  },

  setTestFixtureSource: (recordingId, index) => {
    set((s) => ({ testFixtureSource: { ...s.testFixtureSource, [recordingId]: index } }));
  },
}));

// Route "Wrong Version…" from Mixtape's standard Track context menu for Vault tracks.
export async function replaceVaultTrackFromMenu(t: Track, reason: Report = "Wrong version") {
  if (!t.vault) return;
  if (t.vault.mode === "test") {
    const fixture = getTestAudioFixtures().find((f) => f.recording === t.vault!.recording);
    if (!fixture) return;
    const cur = useVault.getState().testFixtureSource[fixture.recording] ?? 0;
    const nextIdx = (cur + 1) % fixture.sources.length;
    useVault.getState().setTestFixtureSource(fixture.recording, nextIdx);
    const replacement = toTestFixtureTrack(fixture, nextIdx);
    const st = useStore.getState();
    const idx = st.queue.findIndex((q) => q.id === t.id);
    if (idx >= 0) {
      const queue = st.queue.map((q, i) => (i === idx ? replacement : q));
      useStore.setState({ queue });
      if (st.index === idx) play(queue, idx, st.source);
    }
    notify({ text: "Switched test fixture source", detail: replacement.title });
    return;
  }
  await ensureCatalogue(t.vault.artist);
  const record = findCatalogueRecord(t.vault.recording);
  if (!record) {
    notify({ warn: true, text: "Couldn't reload Vault metadata", detail: "Open the artist's Unreleased section to choose another version." });
    return;
  }
  notify({ text: `Finding another recording for ${record.title}…`, sticky: true });
  const res = await useVault.getState().replaceRecordingSource(record, sourceOf(t), reason, t.id === sourceOf(t) ? undefined : t.id, t.vault.uploaderId);
  if (res?.choice) {
    notify({
      text: `Switched ${record.title}`,
      detail: `${res.choice.listingTitle ?? res.choice.source} · unverified`,
    });
  } else {
    notify({ warn: true, text: `No other recording found for ${record.title}`, detail: "The previous upload has been excluded locally." });
  }
}

export async function recoverVaultTrack(t: Track) {
  if (!t.vault || t.vault.mode === "test") return false;
  await ensureCatalogue(t.vault.artist);
  const record = findCatalogueRecord(t.vault.recording);
  if (!record) return false;
  const res = await useVault.getState().replaceRecordingSource(record, sourceOf(t), "deleted", t.id);
  return !!res?.choice;
}

export async function playOrQueueVaultTrack(record: VaultRecord, res: VaultResolution, action: "play" | "next" | "queue" = "play", stillSelected?: () => boolean) {
  if (!res.choice) return;
  const source = res.choice.source;
  if (listenerChoice(record.recording).excluded.has(source)) return;
  let playableId = source;

  if (source.startsWith("sc:")) {
    if (!inApp) {
      notify({
        warn: true,
        text: `${record.title} is on SoundCloud`,
        detail: "SoundCloud streaming requires the desktop app (pnpm tauri dev). Try Uploads for a YouTube copy.",
      });
      return;
    }
    if (!/^sc:\d+$/.test(source)) {
      try {
        playableId = await resolvePlayableSourceId(source);
      } catch (e) {
        const reason = e instanceof Error ? e.message : "This SoundCloud link couldn't be resolved.";
        notify({
          warn: true,
          text: `Couldn't open SoundCloud link for ${record.title}`,
          detail: reason,
          action: {
            label: "Try another",
            run: () => void useVault.getState().replaceRecordingSource(record, source, "deleted").then((nextRes) => nextRes?.choice && void playOrQueueVaultTrack(record, nextRes, action)),
          },
        });
        return;
      }
    }
  }

  const track = toVaultTrack(record, res.choice, res.mode, res.verification, playableId);
  if (rejectedTrack(track)) return;
  if (action === "next") {
    enqueue([track], true);
    return;
  }
  if (action === "queue") {
    enqueue([track], false);
    return;
  }
  if (stillSelected && !stillSelected()) return;
  play([track], 0, `vault:single:${record.recording}`, false);
}

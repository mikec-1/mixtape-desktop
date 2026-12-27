import { soundCloudIndex, soundCloudId } from "./soundcloud-ids.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { key } from "./ids.mjs";
import { matchRecording, planQueries } from "./match.mjs";
import { buildCatalogue, DEFAULT_COVERAGE_TARGET, indexReviews, PLAYBACK_STATES, REVIEW_TAGS, REVIEWER_KINDS } from "./catalogue.mjs";

const STORE_VERSION = 1;
const DEFAULT_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export function createStore() {
  return {
    version: STORE_VERSION,
    updatedAt: null,
    records: {},        // recordingId -> normalized tracker record
    listingCache: {},   // recordingId -> { queryHash, fetchedAt, searchFailed, listings }
    matchResults: {},   // recordingId -> latest matchRecording() output
    soundCloudBindings: [],
    reviews: [],        // append-only organic listener verdict log (last review wins per pair)
    playbackChecks: [], // append-only authorized playback checks (last check wins per pair)
    corrections: [],    // persisted deduplicated corrections queue
  };
}

export function loadStore(filePath) {
  if (!existsSync(filePath)) return createStore();
  const parsed = JSON.parse(readFileSync(filePath, "utf8"));
  return { ...createStore(), ...parsed };
}

// Atomic write (temp file + rename) so interrupted runs never corrupt catalogue state.
export function saveStore(filePath, store) {
  mkdirSync(dirname(filePath), { recursive: true });
  store.updatedAt = new Date().toISOString();
  const tmp = `${filePath}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  renameSync(tmp, filePath);
}

const queryPlanHash = plan => createHash("sha256")
  .update(JSON.stringify(plan.queries.map(q => q.query)))
  .digest("hex")
  .slice(0, 12);

const correctionKey = c => JSON.stringify([
  c.kind, c.tracker ?? "", c.sheet ?? "", c.recording ?? "", c.rowHash ?? "", c.field ?? "", c.newSource ?? "",
]);

function mergeCorrections(existing, incoming) {
  const seen = new Set(existing.map(correctionKey));
  const out = [...existing];
  for (const c of incoming) {
    const k = correctionKey(c);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

// Incrementally merge imported tracker records into the store without losing prior
// matches, cached listings, playback authorizations or listener reviews.
export function upsertImport(store, importResult) {
  let added = 0, updated = 0, unchanged = 0;
  for (const rec of importResult.records ?? []) {
    const prev = store.records[rec.recording];
    if (!prev) {
      store.records[rec.recording] = rec;
      added++;
      continue;
    }
    const prevHash = prev.provenance?.rowHash ?? null;
    const nextHash = rec.provenance?.rowHash ?? null;
    if (prevHash && nextHash && prevHash === nextHash) {
      unchanged++;
      continue;
    }
    delete store.matchResults[rec.recording];
    // Preserve artist aliases and merge refreshed tracker metadata cleanly.
    store.records[rec.recording] = {
      ...prev,
      ...rec,
      artistAliases: [...new Set([...(prev.artistAliases ?? []), ...(rec.artistAliases ?? [])])],
    };
    updated++;
  }
  store.corrections = mergeCorrections(store.corrections, importResult.corrections ?? []);
  return { added, updated, unchanged, totalRecords: Object.keys(store.records).length };
}

// Retrieve cached listings for a recording if the query plan matches and TTL has not expired.
// Failed searches are never treated as valid cache hits so they retry automatically on resume.
export function getCachedListings(store, recording, { now = Date.now(), ttlMs = DEFAULT_CACHE_TTL_MS } = {}) {
  const entry = store.listingCache[recording.recording];
  if (!entry || entry.searchFailed) return null;
  const hash = queryPlanHash(planQueries(recording));
  if (entry.queryHash !== hash) return null;
  const age = now - Date.parse(entry.fetchedAt);
  if (!Number.isFinite(age) || age < 0 || age > ttlMs) return null;
  return entry;
}

export function cacheListings(store, recording, { listings = [], searchFailed = false, fetchedAt = new Date().toISOString() }) {
  const hash = queryPlanHash(planQueries(recording));
  store.listingCache[recording.recording] = {
    recording: recording.recording,
    queryHash: hash,
    fetchedAt,
    searchFailed: Boolean(searchFailed),
    listings,
  };
}

// Record an organic listener verification (accepted or rejected) for a specific (recording, source).
// Never modifies other sources or auto-verifies replacement uploads.
export function recordReview(store, review) {
  if (!["accepted", "rejected"].includes(review?.verdict)) throw new Error("Unknown verdict");
  if (!review?.recording || !review?.source) throw new Error("Review requires recording and source");
  if (review.reviewerKind && !REVIEWER_KINDS.has(review.reviewerKind)) throw new Error("Unknown reviewerKind");
  for (const tag of review.tags ?? []) {
    if (!REVIEW_TAGS.has(tag)) throw new Error("Unknown review tag: " + tag);
  }
  const entry = {
    recording: review.recording,
    source: soundCloudId(review.source) ?? review.source,
    verdict: review.verdict,
    tags: [...(review.tags ?? [])],
    reviewerKind: review.reviewerKind ?? null,
    reviewedAt: review.reviewedAt ?? new Date().toISOString(),
    notes: review.notes ?? null,
  };
  store.reviews.push(entry);
  return entry;
}

// Record an explicit authorized playback verification check for a specific (recording, source).
// Metadata matching never populates this; fallbacks or replaced sources must be checked separately.
export function recordPlaybackCheck(store, check) {
  const availability = check?.availability ?? "unknown";
  if (!PLAYBACK_STATES.has(availability)) throw new Error("Unknown playback availability: " + availability);
  if (!check?.recording || !check?.source) throw new Error("Playback check requires recording and source");
  const entry = {
    recording: check.recording,
    source: soundCloudId(check.source) ?? check.source,
    availability,
    checkedAt: check.checkedAt ?? new Date().toISOString(),
    method: check.method ?? null,
    note: check.note ?? null,
  };
  store.playbackChecks.push(entry);
  return entry;
}

// Decide which recordings still need live listing metadata fetched vs can be matched from cache.
export function planIncrementalWork(store, {
  artist = null,
  pilotMap = null,
  now = Date.now(),
  ttlMs = DEFAULT_CACHE_TTL_MS,
  rematchAccepted = false,
  includeSupplemental = false,
} = {}) {
  const { acceptedByRecording } = indexReviews(store.reviews.map(soundCloudIndex(store.soundCloudBindings).reviewed), pilotMap);
  const toFetch = [], fromCache = [], skipped = [];

  for (const rec of Object.values(store.records)) {
    if (artist && key(rec.artist) !== key(artist)) continue;
    const comp = rec.completeness ?? rec.kind ?? "Unknown";
    if (rec.releaseConflict) {
      skipped.push({ recording: rec.recording, reason: "conflicting_release_status" });
      continue;
    }
    if (rec.releaseStatus === "released" || ["Unleaked", "Beat Only"].includes(comp)) {
      skipped.push({ recording: rec.recording, reason: comp === "Unleaked" ? "unleaked" : rec.releaseStatus === "released" ? "released" : "beat_only" });
      continue;
    }
    if (!includeSupplemental && ["Snippet", "Incomplete"].includes(comp)) {
      skipped.push({ recording: rec.recording, reason: "supplemental_deferred" });
      continue;
    }
    if (!rematchAccepted && acceptedByRecording.has(rec.recording)) {
      skipped.push({ recording: rec.recording, reason: "already_accepted" });
      continue;
    }
    if (getCachedListings(store, rec, { now, ttlMs })) fromCache.push(rec);
    else toFetch.push(rec);
  }
  return { toFetch, fromCache, skipped };
}

// Resumable incremental matching pipeline with caching and periodic atomic checkpoints.
// `fetchListings(recording, plan)` is only called for uncached/stale/failed recordings.
export async function runIncrementalMatch(store, {
  fetchListings = null,
  artist = null,
  pilotMap = null,
  filePath = null,
  checkpointEvery = 5,
  maxFetch = Infinity,
  now = Date.now(),
  ttlMs = DEFAULT_CACHE_TTL_MS,
  matchOptions = {},
  rematchAccepted = false,
  includeSupplemental = false,
} = {}) {
  const identities = soundCloudIndex(store.soundCloudBindings);
  const { rejectedByRecording } = indexReviews(store.reviews.map(identities.reviewed), pilotMap);
  const plan = planIncrementalWork(store, { artist, pilotMap, now, ttlMs, rematchAccepted, includeSupplemental });
  let fetched = 0, cacheHits = 0, fetchFailures = 0, processedSinceSave = 0;

  // 1. Re-run matcher offline on all cache-hit recordings (instant, reflects latest screening rules).
  for (const rec of plan.fromCache) {
    const cached = getCachedListings(store, rec, { now, ttlMs });
    store.matchResults[rec.recording] = matchRecording(rec, cached.listings, {
      ...matchOptions, identities,
      rejectedSources: rejectedByRecording.get(rec.recording),
      searchFailed: cached.searchFailed,
    });
    cacheHits++;
  }

  // 2. Fetch and match uncached/stale recordings up to maxFetch, saving checkpoints incrementally.
  const remaining = [];
  if (fetchListings) {
    for (let i = 0; i < plan.toFetch.length; i++) {
      const rec = plan.toFetch[i];
      if (fetched >= maxFetch) {
        remaining.push(rec.recording);
        continue;
      }
      const qPlan = planQueries(rec);
      let res;
      try {
        res = await fetchListings(rec, qPlan);
        if (!Array.isArray(res?.listings)) throw new Error("Missing listings");
      } catch {
        res = { searchFailed: true, listings: [] };
      }
      const listings = res?.listings ?? [];
      const searchFailed = Boolean(res?.searchFailed);
      if (searchFailed) fetchFailures++;
      cacheListings(store, rec, { listings, searchFailed, fetchedAt: new Date(now).toISOString() });
      store.matchResults[rec.recording] = matchRecording(rec, listings, {
        ...matchOptions, identities,
        rejectedSources: rejectedByRecording.get(rec.recording),
        searchFailed,
      });
      fetched++;
      processedSinceSave++;
      if (filePath && processedSinceSave >= checkpointEvery) {
        saveStore(filePath, store);
        processedSinceSave = 0;
      }
    }
  } else {
    remaining.push(...plan.toFetch.map(r => r.recording));
  }

  if (filePath && (processedSinceSave > 0 || cacheHits > 0)) {
    saveStore(filePath, store);
  }

  return {
    fetched,
    cacheHits,
    fetchFailures,
    skipped: plan.skipped.length,
    remainingToFetch: remaining.length + fetchFailures,
  };
}

// Assemble the full catalogue view from the current store state (uncapped by default;
// coverageTarget = 30 is a reporting goal, never a maximum).
export function materializeCatalogue(store, {
  coverageTarget = DEFAULT_COVERAGE_TARGET,
  limit = null,
  pilotMap = null,
  identities = soundCloudIndex(store.soundCloudBindings),
} = {}) {
  return buildCatalogue({
    records: Object.values(store.records),
    matchResults: Object.values(store.matchResults),
    reviews: store.reviews,
    identities,
    playbackChecks: store.playbackChecks,
    corrections: store.corrections,
    coverageTarget,
    limit,
    pilotMap,
  });
}

// Surface pending candidates for organic listener verification as users browse or review.
// Optionally prioritizes artists below the coverage target and supports filtering supplemental tracks.
export function getReviewQueue(state, {
  artist = null,
  size = 20,
  includeSupplemental = false,
  prioritizeBelowTarget = true,
} = {}) {
  const target = state.coverageTarget ?? DEFAULT_COVERAGE_TARGET;
  const verifiedByArtist = new Map();
  for (const a of state.accepted ?? []) {
    const k = key(a.artist);
    verifiedByArtist.set(k, (verifiedByArtist.get(k) ?? 0) + 1);
  }

  let items = [...(state.pending ?? [])];
  if (includeSupplemental) {
    items.push(...(state.supplemental ?? []).filter(s => s.source));
  }
  if (artist) {
    items = items.filter(i => key(i.artist) === key(artist));
  }

  items.sort((a, b) => {
    if (prioritizeBelowTarget) {
      const aBelow = (verifiedByArtist.get(key(a.artist)) ?? 0) < target ? 0 : 1;
      const bBelow = (verifiedByArtist.get(key(b.artist)) ?? 0) < target ? 0 : 1;
      if (aBelow !== bBelow) return aBelow - bBelow;
    }
    const aSupp = a.supplementalCategory ? 1 : 0;
    const bSupp = b.supplementalCategory ? 1 : 0;
    if (aSupp !== bSupp) return aSupp - bSupp;
    return (b.matchScore ?? 0) - (a.matchScore ?? 0) || a.recording.localeCompare(b.recording);
  });

  return items.slice(0, size);
}

import { soundCloudIndex } from "./soundcloud-ids.mjs";
import { canonicalLink } from "./links.mjs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { key } from "./ids.mjs";
import { screenListing } from "./match.mjs";

export const DEFAULT_COVERAGE_TARGET = 30;
export const REVIEW_TAGS = new Set([
  "full", "snippet", "incomplete", "low_quality", "demo", "alternate_take", "guest_verse",
]);
export const REVIEWER_KINDS = new Set(["team", "community"]);
export const PLAYBACK_STATES = new Set(["unknown", "authorized_playable", "unavailable"]);

const required = (text, field) => {
  if (typeof text !== "string" || !text.trim()) throw new Error("Missing " + field);
  return text.trim();
};

// Reviews and playback checks follow a specific (recording, source) pair.
// Never carry a vote or playback authorization to a replacement upload or fallback.
export const reviewKey = row => JSON.stringify([required(row.recording, "recording"), required(row.source, "source")]);

export function indexReviews(reviews = [], pilotMap = null) {
  const byPair = new Map();
  const acceptedByRecording = new Map();
  const rejectedByRecording = new Map();

  for (const r of reviews) {
    if (!["accepted", "rejected"].includes(r.verdict)) throw new Error("Unknown verdict");
    if (r.reviewerKind && !REVIEWER_KINDS.has(r.reviewerKind)) throw new Error("Unknown reviewerKind");
    const tags = (r.tags ?? []).filter(t => {
      if (!REVIEW_TAGS.has(t)) throw new Error("Unknown review tag: " + t);
      return true;
    });
    const rec = required(r.recording, "recording");
    const src = required(r.source, "source");
    const mapped = pilotMap?.resolve(rec);
    const ids = new Set([rec]);
    if (mapped) {
      ids.add(mapped.pilotId);
      ids.add(mapped.recordingId);
    }
    const entry = {
      recording: rec,
      source: src,
      verdict: r.verdict,
      tags,
      reviewerKind: r.reviewerKind ?? null,
      reviewedAt: r.reviewedAt ?? null,
      notes: r.notes ?? null,
    };
    for (const id of ids) {
      byPair.set(JSON.stringify([id, src]), entry);
      if (r.verdict === "accepted") {
        acceptedByRecording.set(id, entry);
        const rej = rejectedByRecording.get(id);
        if (rej) rej.delete(src);
      } else {
        if (!rejectedByRecording.has(id)) rejectedByRecording.set(id, new Set());
        rejectedByRecording.get(id).add(src);
        if (acceptedByRecording.get(id)?.source === src) acceptedByRecording.delete(id);
      }
    }
  }
  return { byPair, acceptedByRecording, rejectedByRecording };
}

// Index explicit authorized playback checks per (recording, source).
// Metadata-only matches stay "unknown" until an explicit authorized check is recorded.
export function indexPlaybackChecks(playbackChecks = [], pilotMap = null) {
  const byPair = new Map();
  for (const check of playbackChecks) {
    const status = check.availability ?? "unknown";
    if (!PLAYBACK_STATES.has(status)) throw new Error("Unknown playback availability: " + status);
    const rec = required(check.recording, "recording");
    const src = required(check.source, "source");
    const mapped = pilotMap?.resolve(rec);
    const ids = new Set([rec]);
    if (mapped) {
      ids.add(mapped.pilotId);
      ids.add(mapped.recordingId);
    }
    const entry = {
      recording: rec,
      source: src,
      availability: status,
      checkedAt: check.checkedAt ?? null,
      method: check.method ?? null,
      note: check.note ?? null,
    };
    for (const id of ids) byPair.set(JSON.stringify([id, src]), entry);
  }
  return byPair;
}

// Backward-compatible row-level catalogue ranker and review replayer.
// Default limit is null (uncapped); pass an explicit integer limit only when capping is requested.
export function catalogue(rows, reviews = [], limit = null) {
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 1)) throw new Error("Invalid artist limit");
  const { byPair } = indexReviews(reviews);
  const accepted = [], pending = [], held = [], overflow = [], supplemental = [];
  const pool = new Map(), seen = new Set();

  for (const row of rows) {
    const artist = required(row.artist, "artist"), title = required(row.title, "title");
    const id = reviewKey(row), group = JSON.stringify([key(artist), row.recording]);
    if (seen.has(id)) continue;
    seen.add(id);
    const review = byPair.get(id);
    const verdict = review?.verdict;
    if (verdict === "rejected") {
      held.push({ ...row, reason: "listener rejected" });
      continue;
    }
    if (verdict !== "accepted") {
      const completeness = row.completeness ?? row.kind;
      if (["Snippet", "Incomplete"].includes(completeness)) {
        const entry = { ...row, reason: "check completeness", disposition: "supplemental" };
        held.push(entry);
        supplemental.push(entry);
        continue;
      }
      if (!["Full", "OG File"].includes(completeness)) {
        held.push({ ...row, reason: "check completeness" });
        continue;
      }
      if (row.released === true || row.releaseStatus === "released") {
        held.push({ ...row, reason: "released counterpart" });
        continue;
      }
      const screened = screenListing(
        { artist, title, aliases: row.aliases, guests: row.guests, producers: row.producers, version: row.version, expectedSeconds: row.expectedSeconds, completeness },
        { source: row.source, title: row.listing ?? title, description: row.description ?? "", uploader: row.uploader ?? "", seconds: row.seconds }
      );
      const listingRedFlag = screened.reasons.some(r =>
        ["muted_or_removed", "instrumental_or_beat", "cover_or_ai", "reaction_or_footage", "speed_or_pitch_edit", "remix_or_edit", "compilation_or_mixtape", "uploader_red_flag"].includes(r)
      );
      if (listingRedFlag) {
        held.push({ ...row, reason: "check listing" });
        continue;
      }
      if (screened.outcome === "supplemental") {
        const entry = { ...row, reason: "snippet listing", disposition: "supplemental" };
        held.push(entry);
        supplemental.push(entry);
        continue;
      }
    }

    // Numbers are ordering hints for human review, never an authenticity score.
    const score = (verdict === "accepted" ? 100 : 0) + (row.creditMatch === true ? 3 : 0)
      + (row.titleMatch === true ? 2 : 0) + ((row.completeness ?? row.kind) === "OG File" ? 1 : 0)
      + (row.seconds > 0 && row.expectedSeconds > 0 && Math.abs(row.seconds - row.expectedSeconds) <= 10 ? 1 : 0);
    const previous = pool.get(group);
    const item = { row, score, id, artist: key(artist), approved: verdict === "accepted" };
    if (!previous || score > previous.score || (score === previous.score && id < previous.id)) {
      if (previous) held.push({ ...previous.row, reason: "alternate source" });
      pool.set(group, item);
    } else held.push({ ...row, reason: "alternate source" });
  }

  const counts = new Map();
  for (const item of [...pool.values()].sort((a, b) => a.artist.localeCompare(b.artist) || b.score - a.score || a.id.localeCompare(b.id))) {
    const n = counts.get(item.artist) ?? 0;
    if (item.approved) accepted.push(item.row);
    else if (limit === null || n < limit) pending.push(item.row);
    else overflow.push(item.row);
    counts.set(item.artist, n + 1);
  }
  return { accepted, pending, held, overflow, supplemental };
}

// Full catalogue assembly joining imported tracker records, matcher outputs, persisted reviews,
// explicit playback authorization checks and corrections.
// coverageTarget (default 30) is a coverage goal per artist, NOT a maximum cap (limit defaults to null).
export function buildCatalogue({
  records = [],
  matchResults = [],
  reviews = [],
  playbackChecks = [],
  corrections = [],
  coverageTarget = DEFAULT_COVERAGE_TARGET,
  limit = null,
  pilotMap = null,
  identities = soundCloudIndex(),
}) {
  if (!Number.isSafeInteger(coverageTarget) || coverageTarget < 1) throw new Error("Invalid coverageTarget");
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 1)) throw new Error("Invalid artist limit");

  const { byPair, acceptedByRecording } = indexReviews(reviews.map(identities.reviewed), pilotMap);
  const playbackByPair = indexPlaybackChecks(playbackChecks, pilotMap);
  const matchByRecording = new Map(matchResults.map(m => [m.recording, m]));

  const accepted = [], pending = [], supplemental = [], abstained = [], held = [], overflow = [];
  const nextCorrections = [...corrections];
  const primaryPool = [];
  const seenRecordings = new Set();

  for (const rec of records) {
    const recId = required(rec.recording, "recording");
    if (seenRecordings.has(recId)) continue;
    seenRecordings.add(recId);

    const completeness = rec.completeness ?? rec.kind ?? "Unknown";
    const quality = rec.quality ?? "unknown";
    const releaseStatus = rec.releaseStatus ?? (rec.released ? "released" : "unknown");
    const match = matchByRecording.get(recId) ?? null;

    const priorAccepted = acceptedByRecording.get(recId) ?? null;
    if (releaseStatus === "released" && !priorAccepted) {
      held.push({
        ...rec,
        reviewStatus: "pending",
        availability: "unknown",
        permissions: rec.permissions ?? "unknown",
        releaseStatus,
        completeness,
        quality,
        reason: "released counterpart",
        disposition: "excluded",
      });
      continue;
    }
    if (["Unleaked", "Beat Only"].includes(completeness) && !priorAccepted) {
      held.push({
        ...rec,
        reviewStatus: "pending",
        availability: "unknown",
        permissions: rec.permissions ?? "unknown",
        releaseStatus,
        completeness,
        quality,
        reason: completeness === "Unleaked" ? "unleaked in tracker" : "beat only",
        disposition: completeness === "Unleaked" ? "unleaked" : "excluded",
      });
      continue;
    }

    // Keep snippets and incomplete recordings categorized separately for future consideration.
    if (["Snippet", "Incomplete"].includes(completeness) && !priorAccepted) {
      supplemental.push({
        ...rec,
        source: match?.autoChoice?.source ?? match?.supplemental?.[0]?.source ?? rec.source ?? null,
        reviewStatus: "pending",
        availability: "unknown",
        permissions: rec.permissions ?? "unknown",
        releaseStatus,
        completeness,
        quality,
        supplementalCategory: completeness === "Snippet" ? "snippet" : "incomplete",
        candidates: match?.supplemental ?? [],
      });
      continue;
    }

    const activeChoice = match?.autoChoice ?? null;
    const candidateSource = activeChoice?.source ?? rec.source ?? null;

    if (!candidateSource) {
      if (priorAccepted) {
        const pb = playbackByPair.get(JSON.stringify([recId, priorAccepted.source])) ?? null;
        primaryPool.push({
          entry: buildEntry(rec, priorAccepted.source, null, priorAccepted, pb, {
            completeness, quality, releaseStatus,
          }),
          artistKey: key(rec.artist),
          score: 1000,
          approved: true,
          sortId: `${recId}\0${priorAccepted.source}`,
        });
        continue;
      }
      if (match?.supplemental?.length) {
        supplemental.push({
          ...rec,
          source: match.supplemental[0].source,
          reviewStatus: "pending",
          availability: "unknown",
          permissions: rec.permissions ?? "unknown",
          releaseStatus,
          completeness,
          quality,
          supplementalCategory: "snippet_listing",
          candidates: match.supplemental,
        });
      } else {
        abstained.push({
          ...rec,
          source: null,
          reviewStatus: "pending",
          availability: "unknown",
          permissions: rec.permissions ?? "unknown",
          releaseStatus,
          completeness,
          quality,
          abstainReason: match?.abstainReason ?? (completeness === "Unknown" ? "unknown_completeness" : "no_candidates"),
          shortlist: match?.shortlist ?? [],
        });
      }
      continue;
    }

    const pairKey = JSON.stringify([recId, candidateSource]);
    const review = byPair.get(pairKey) ?? null;
    const playback = playbackByPair.get(pairKey) ?? null;

    if (review?.verdict === "rejected") {
      held.push({
        ...rec,
        source: candidateSource,
        reviewStatus: "rejected",
        availability: playback?.availability ?? "unknown",
        permissions: rec.permissions ?? "unknown",
        releaseStatus,
        completeness,
        quality,
        reviewTags: review.tags,
        reviewerKind: review.reviewerKind,
        reason: "listener rejected",
        disposition: "listener_rejected",
      });
      continue;
    }

    // Replaced source check: never carry "accepted" or playback authorization to a different source.
    let replacedFrom = null;
    if (!review && priorAccepted && priorAccepted.source !== candidateSource) {
      replacedFrom = priorAccepted.source;
      nextCorrections.push({
        kind: "source_replaced_needs_review",
        recording: recId,
        artist: rec.artist,
        title: rec.title,
        previousSource: priorAccepted.source,
        newSource: candidateSource,
      });
    }

    if (review?.verdict !== "accepted" && !["Full", "OG File"].includes(completeness)) {
      abstained.push({
        ...rec,
        source: candidateSource,
        reviewStatus: "pending",
        availability: playback?.availability ?? "unknown",
        permissions: rec.permissions ?? "unknown",
        releaseStatus,
        completeness,
        quality,
        abstainReason: "unknown_completeness",
      });
      continue;
    }

    const entry = buildEntry(rec, candidateSource, activeChoice, review, playback, {
      completeness,
      quality,
      releaseStatus,
      replacedFrom,
      shortlist: match?.shortlist ?? [],
    });

    const score = (entry.reviewStatus === "accepted" ? 1000 : 0) + (activeChoice?.score ?? 0)
      + (completeness === "OG File" ? 1 : 0);
    primaryPool.push({
      entry,
      artistKey: key(rec.artist),
      score,
      approved: entry.reviewStatus === "accepted",
      sortId: `${recId}\0${candidateSource}`,
    });

    if (match?.excluded?.length) {
      for (const ex of match.excluded) {
        held.push({
          recording: recId,
          artist: rec.artist,
          title: rec.title,
          source: ex.source,
          listingTitle: ex.listingTitle,
          reason: ex.reasons.join(", "),
          disposition: ex.outcome === "rejected_history" ? "listener_rejected" : "excluded",
        });
      }
    }
  }

  const counts = new Map();
  primaryPool.sort((a, b) => a.artistKey.localeCompare(b.artistKey) || b.score - a.score || a.sortId.localeCompare(b.sortId));
  for (const item of primaryPool) {
    const n = counts.get(item.artistKey) ?? 0;
    if (item.approved) accepted.push(item.entry);
    else if (limit === null || n < limit) pending.push(item.entry);
    else overflow.push(item.entry);
    counts.set(item.artistKey, n + 1);
  }

  for (const entry of [...accepted, ...pending, ...overflow]) {
    entry.link = identities.link(entry.source, entry.link);
  }
  return {
    accepted,
    pending,
    supplemental,
    abstained,
    held,
    overflow,
    corrections: nextCorrections,
    coverageTarget,
    limit,
    importedCount: seenRecordings.size,
  };
}

function buildEntry(rec, source, activeChoice, review, playback, meta) {
  return {
    recording: rec.recording,
    canonicalId: rec.canonicalId ?? rec.recording,
    pilotId: rec.pilotId ?? null,
    artist: rec.artist,
    title: rec.title,
    aliases: rec.aliases ?? [],
    version: rec.version ?? "",
    era: rec.era ?? null,
    guests: rec.guests ?? [],
    producers: rec.producers ?? [],
    source,
    platform: activeChoice?.platform ?? source.split(":")[0],
    link: activeChoice?.link ?? canonicalLink(source),
    confidence: activeChoice?.confidence ?? null,
    evidence: activeChoice?.evidence ?? [],
    listingTitle: activeChoice?.listingTitle ?? rec.listing ?? null,
    seconds: activeChoice?.seconds ?? rec.seconds ?? null,
    expectedSeconds: rec.expectedSeconds ?? null,
    matchScore: activeChoice?.score ?? null,
    signals: activeChoice?.signals ?? null,
    shortlist: meta.shortlist ?? [],
    // Strictly separate state dimensions:
    // reviewStatus != playback availability != permissions != releaseStatus != completeness != quality.
    reviewStatus: review?.verdict ?? "pending",
    reviewTags: review?.tags ?? [],
    reviewerKind: review?.reviewerKind ?? null,
    reviewedAt: review?.reviewedAt ?? null,
    replacedFrom: meta.replacedFrom ?? null,
    availability: playback?.availability ?? "unknown",
    playbackCheckedAt: playback?.checkedAt ?? null,
    playbackMethod: playback?.method ?? null,
    permissions: rec.permissions ?? "unknown",
    releaseStatus: meta.releaseStatus,
    releasedAs: rec.releasedAs ?? null,
    completeness: meta.completeness,
    quality: meta.quality,
    provenance: rec.provenance ?? null,
    origins: rec.origins ?? [],
    trackerArtist: rec.trackerArtist ?? null,
    ambiguous: Boolean(rec.ambiguous),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { rows, reviews, limit } = JSON.parse(readFileSync(process.argv[2], "utf8"));
  console.log(JSON.stringify(catalogue(rows, reviews, limit ?? null), null, 2));
}

import { key, songKey } from "./ids.mjs";

// Summarize catalogue state with strictly separated funnel counts:
// 1. importedTrackerEntries  (all imported tracker recordings)
// 2. matchedListingMetadata  (recordings with matched public listing metadata — NOT playable songs)
// 3. authorizedPlaybackSources (active sources explicitly verified as authorized playable)
// 4. listenerVerifiedRecordings (active sources explicitly accepted by a human listener)
// coverageTarget (default 30) is a coverage goal per artist, never a maximum cap.
export function summarizeCatalogue(state) {
  const matched = [...(state.accepted ?? []), ...(state.pending ?? []), ...(state.overflow ?? [])];
  const supplemental = state.supplemental ?? [];
  const abstained = state.abstained ?? [];
  const held = state.held ?? [];

  // Count distinct imported recordings across all non-candidate-level buckets.
  // Note: held contains both tracker-level holds (unleaked, released, beat only, listener rejected)
  // and candidate-level exclusions (which share recording IDs with matched/abstained items).
  const importedRecs = new Map();
  const addImported = item => {
    if (!item?.recording || !item?.artist) return;
    const k = `${key(item.artist)}\0${item.recording}`;
    if (!importedRecs.has(k)) importedRecs.set(k, item);
  };
  for (const r of matched) addImported(r);
  for (const r of supplemental) addImported(r);
  for (const r of abstained) addImported(r);
  for (const h of held) {
    if (["unleaked", "listener_rejected"].includes(h.disposition) || ["released counterpart", "beat only"].includes(h.reason)) {
      addImported(h);
    }
  }

  const distinctSongs = new Set([...importedRecs.values()].map(r => songKey(r.artist, r.title))).size;
  const distinctVersions = importedRecs.size;
  const matchedSongs = new Set(matched.map(r => songKey(r.artist, r.title))).size;
  const matchedVersions = matched.length;
  const authorizedPlayable = matched.filter(r => r.availability === "authorized_playable");
  const listenerVerified = state.accepted ?? [];
  const verifiedAndPlayable = listenerVerified.filter(r => r.availability === "authorized_playable");

  const supplementalByKind = { snippet: 0, incomplete: 0, snippet_listing: 0 };
  for (const s of supplemental) {
    const k = s.supplementalCategory ?? "snippet";
    supplementalByKind[k] = (supplementalByKind[k] ?? 0) + 1;
  }
  const lowQualityFull = [...listenerVerified, ...(state.pending ?? [])]
    .filter(r => ["lq", "recording"].includes(r.quality)).length;

  const abstainedByReason = {};
  for (const a of abstained) {
    const r = a.abstainReason ?? "unknown";
    abstainedByReason[r] = (abstainedByReason[r] ?? 0) + 1;
  }

  const heldByDisposition = {};
  for (const h of held) {
    const d = h.disposition ?? (h.reason === "listener rejected" ? "listener_rejected" : "excluded");
    heldByDisposition[d] = (heldByDisposition[d] ?? 0) + 1;
  }

  const correctionsByKind = {};
  for (const c of state.corrections ?? []) {
    correctionsByKind[c.kind] = (correctionsByKind[c.kind] ?? 0) + 1;
  }

  const target = state.coverageTarget ?? 30;
  const perArtist = Object.create(null);
  const touchArtist = artist => {
    const name = artist || "Unknown";
    if (!perArtist[name]) {
      perArtist[name] = {
        importedSongs: new Set(),
        importedVersions: new Set(),
        matchedSongs: new Set(),
        matchedVersions: 0,
        authorizedPlaybackSources: 0,
        listenerVerifiedRecordings: 0,
        verifiedAndPlayable: 0,
        pending: 0,
        overflow: 0,
        supplemental: 0,
        abstained: 0,
      };
    }
    return perArtist[name];
  };

  for (const r of importedRecs.values()) {
    const a = touchArtist(r.artist);
    a.importedSongs.add(songKey(r.artist, r.title));
    a.importedVersions.add(r.recording);
  }
  for (const r of matched) {
    const a = touchArtist(r.artist);
    a.matchedSongs.add(songKey(r.artist, r.title));
    a.matchedVersions++;
    if (r.availability === "authorized_playable") a.authorizedPlaybackSources++;
  }
  for (const r of listenerVerified) {
    const a = touchArtist(r.artist);
    a.listenerVerifiedRecordings++;
    if (r.availability === "authorized_playable") a.verifiedAndPlayable++;
  }
  for (const r of state.pending ?? []) touchArtist(r.artist).pending++;
  for (const r of state.overflow ?? []) touchArtist(r.artist).overflow++;
  for (const r of supplemental) touchArtist(r.artist).supplemental++;
  for (const r of abstained) touchArtist(r.artist).abstained++;

  const artists = Object.create(null);
  for (const [name, data] of Object.entries(perArtist)) {
    artists[name] = {
      importedTrackerEntries: data.importedVersions.size,
      importedDistinctSongs: data.importedSongs.size,
      matchedListingMetadata: data.matchedVersions,
      matchedDistinctSongs: data.matchedSongs.size,
      authorizedPlaybackSources: data.authorizedPlaybackSources,
      listenerVerifiedRecordings: data.listenerVerifiedRecordings,
      verifiedAndPlayable: data.verifiedAndPlayable,
      pending: data.pending,
      overflow: data.overflow,
      supplemental: data.supplemental,
      abstained: data.abstained,
      coverageTarget: target,
      matchedTargetMet: data.matchedVersions >= target,
      verifiedTargetMet: data.listenerVerifiedRecordings >= target,
      playableTargetMet: data.authorizedPlaybackSources >= target,
    };
  }

  return {
    // Four strictly separated catalogue funnel counts (never conflate metadata with playable songs).
    funnel: {
      importedTrackerEntries: state.importedCount ?? distinctVersions,
      matchedListingMetadata: matchedVersions,
      authorizedPlaybackSources: authorizedPlayable.length,
      listenerVerifiedRecordings: listenerVerified.length,
      verifiedAndPlayable: verifiedAndPlayable.length,
    },
    distinctSongs,
    distinctVersions,
    matchedDistinctSongs: matchedSongs,
    coverageTarget: target,
    limit: state.limit ?? null,
    counts: {
      accepted: listenerVerified.length,
      pending: (state.pending ?? []).length,
      overflow: (state.overflow ?? []).length,
      supplemental: supplemental.length,
      lowQualityFull,
      abstained: abstained.length,
      held: held.length,
      corrections: (state.corrections ?? []).length,
    },
    supplementalByKind,
    abstainedByReason,
    heldByDisposition,
    correctionsByKind,
    artists,
  };
}

// Measure automatic first-choice vs shortlist performance independently of listener acceptance.
// Truth reviews are applied strictly AFTER blind matching.
export function evaluateMatcher(matchResults = [], truthReviews = []) {
  const verdictByPair = new Map();
  for (const r of truthReviews) {
    verdictByPair.set(JSON.stringify([r.recording, r.source]), r.verdict);
  }

  const exclusionReasons = {};
  let autoSelected = 0, abstained = 0, searchFailed = 0, onlySupplemental = 0;
  const autoTop1 = { total: 0, judged: 0, acceptedHits: 0, rejectedFalsePositives: 0, unjudged: 0 };
  const shortlistTopK = { recordingsWithShortlist: 0, judged: 0, acceptedInShortlist: 0, rejectedInShortlist: 0 };

  for (const m of matchResults) {
    for (const d of m.decisions ?? []) {
      if (d.outcome === "excluded") {
        for (const reason of d.reasons ?? []) {
          exclusionReasons[reason] = (exclusionReasons[reason] ?? 0) + 1;
        }
      }
    }

    if (m.autoChoice) {
      autoSelected++;
      autoTop1.total++;
      const v = verdictByPair.get(JSON.stringify([m.recording, m.autoChoice.source]));
      if (v === "accepted") { autoTop1.judged++; autoTop1.acceptedHits++; }
      else if (v === "rejected") { autoTop1.judged++; autoTop1.rejectedFalsePositives++; }
      else autoTop1.unjudged++;
    } else {
      abstained++;
      if (m.abstainReason === "search_failed") searchFailed++;
      if (m.abstainReason === "only_supplemental") onlySupplemental++;
    }

    if (m.shortlist?.length) {
      shortlistTopK.recordingsWithShortlist++;
      const verdicts = m.shortlist.map(c => verdictByPair.get(JSON.stringify([m.recording, c.source]))).filter(Boolean);
      if (verdicts.length) {
        shortlistTopK.judged++;
        if (verdicts.includes("accepted")) shortlistTopK.acceptedInShortlist++;
        if (verdicts.includes("rejected")) shortlistTopK.rejectedInShortlist++;
      }
    }
  }

  const total = matchResults.length;
  return {
    totalRecordings: total,
    autoSelected,
    abstained,
    searchFailed,
    onlySupplemental,
    coverageRate: total ? Number((autoSelected / total).toFixed(3)) : 0,
    autoTop1: {
      ...autoTop1,
      precisionOnJudged: autoTop1.judged ? Number((autoTop1.acceptedHits / autoTop1.judged).toFixed(3)) : null,
    },
    shortlistTopK: {
      ...shortlistTopK,
      hitRateOnJudged: shortlistTopK.judged ? Number((shortlistTopK.acceptedInShortlist / shortlistTopK.judged).toFixed(3)) : null,
    },
    exclusionReasons,
  };
}

// Create a blind listening batch (default 10) from pending items.
// Strips internal scores, match signals and historical verdicts so listening stays unbiased.
export function createBlindBatch(pendingItems = [], { artist = null, size = 10 } = {}) {
  const filtered = artist
    ? pendingItems.filter(item => key(item.artist) === key(artist))
    : pendingItems;
  const chosen = filtered.slice(0, size);
  return {
    blind: true,
    artist: artist ?? "mixed",
    requestedSize: size,
    actualSize: chosen.length,
    tracks: chosen.map((item, idx) => ({
      slot: idx + 1,
      recording: item.recording,
      artist: item.artist,
      title: item.title,
      version: item.version || null,
      era: item.era ?? null,
      source: item.source,
      platform: item.platform ?? (String(item.source ?? "").startsWith("sc:") ? "sc" : "yt"),
      listingTitle: item.listingTitle ?? null,
      seconds: item.seconds ?? null,
      completeness: item.completeness ?? "Unknown",
      quality: item.quality ?? "unknown",
      reviewPrompts: [
        "Is this actually the expected artist and performance?",
        "Is the audio listenable?",
        "Optional tags: full | snippet | incomplete | low_quality | demo | alternate_take | guest_verse",
      ],
    })),
  };
}

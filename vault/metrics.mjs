import { key, songKey } from "./ids.mjs";

export function measure(state, results, searches) {
  const matched = [...state.accepted, ...state.pending].filter(r => r.link);
  const songs = rows => new Set(rows.map(r => songKey(r.artist, r.title))).size;
  const byArtist = Object.values(Object.groupBy(matched, r => key(r.artist)));
  const artists = Object.fromEntries([1, 10, 30, 50].map(n => [n, byArtist.filter(group => new Set(group.map(r => r.source)).size >= n).length]));
  const high = matched.filter(r => r.confidence === "high");
  const playable = high.filter(r => r.availability === "authorized_playable");
  const decisions = results.flatMap(m => m.decisions ?? []);
  const tier = name => decisions.filter(d => d.confidence === name).length;
  const completed = searches.filter(s => s && !s.searchFailed);
  const failed = searches.filter(s => s?.searchFailed).length;
  return {
    artistsWithAtLeastNSources: artists,
    highConfidenceLinks: new Set(high.map(r => r.source)).size,
    highConfidenceSongs: songs(high),
    highConfidenceAuthorizedSongs: songs(playable),
    mediumCandidates: tier("medium"), weakCandidates: tier("weak"), rejectedCandidates: tier("rejected"),
    supplementalListings: tier("supplemental"),
    duplicateListings: results.reduce((n, m) => n + (m.duplicateListings ?? 0), 0),
    sourceConflicts: new Set(state.corrections.filter(c => c.kind === "ambiguous_source").map(c => c.source)).size,
    archiveSearches: { total: searches.length, completed: completed.length, failed,
      remaining: searches.length - completed.length - failed, noResults: completed.filter(s => !s.listings.length).length },
  };
}

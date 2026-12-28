import type { LocalReview, VaultRecord, VaultResolution } from "./types";
import { groupVersions, versionScore } from "./versions";

// Editorial order, keyed by tracker and exact lead/title. Research notes in vault/curation.md.
// A known alias is useful for search but cannot safely select a different song.
const favorites = new Map<string, string[]>([
  ["The Weeknd", [
    "Heavenly Creatures", "For Your Eyes Only", "The Birds Interlude", "Red Eye", "I Don't Need Love",
    "In The 90s", "Airport", "Insomnia", "The Other End Of The Fog", "Outside Pt. 2",
  ]],
  ["Kendrick Lamar", [
    "Cartoon & Cereal", "I'm Better", "Pray", "Abortion Money", "Tranquilizer", "Falsehood",
    "Computer Love", "Organized Madness", "Loved Ones", "Fasting", "Pure",
  ]],
  ["SZA", [
    "Nightbird", "Butterfly Garden", "Canary Yellow", "Brace Yourself", "Exit Wounds",
    "Passport", "Inside Man", "Columbia", "Watermeadow", "Roses",
  ]],
  ["Future", [
    "Pluto's Ballad", "PINK N BLUE", "Walked Into Space", "MONACO", "FERRARI TRUCK",
    "TAN & TEQUILA", "SHOPPIN AFTER HOUR", "MOGUL MODE", "Snow in Skyami", "Evil World",
  ]],
  ["Drake", [
    "Vital", "Pistols", "Neatly", "I Could Never", "Lucky Lefty", "I'm The Problem",
    "You Know, You Know", "Go Out Tonight", "What A Time To Be A Slime", "Real Bad Karma",
  ]],
  ["Playboi Carti", [
    "Cancún", "Not Real", "Made It This Far", "Skeleton", "Buffie the Body", "Goku",
    "Hellcat", "SRT", "No Lie", "I Got", "Free PDE", "Reggie",
  ]],
  ["Kanye West", [
    "See Me Again", "Mama's Boy", "Alien", "Last Name", "Can't Look In My Eyes",
    "I Feel Like That", "God Level", "Law Of Attraction", "Brothers", "Cash To Burn",
    "Awesome", "Wake The Dead", "Fall Out Of Heaven",
  ]],
  ["Juice WRLD", [
    "Rental", "Too Many", "Starstruck", "McLaren Drive", "Purple Moncler", "GoPro",
    "Confide", "Off The Rip", "Spanglish", "Carry It", "High Tide", "Cursed",
  ]],
  ["Travis Scott", [
    "Love It Mane", "The Curse", "Blame", "My Ex Best Friend", "Houdini",
    "Heartbeat", "Gold BlackBerry", "Perfect", "Forgive Me", "Knife",
  ]],
]);

// Keep tracker versions of subsequently issued songs accessible without featuring them.
export const issued = new Map([
  ["Juice WRLD", new Set(["K Like A Russian"])],
  ["Travis Scott", new Set(["Too Many Chances", "Serenade", "Yeah Yeah", "Mo City Flexologist", "Whole Lots Changed"])],
]);

type Signals = {
  resolutions?: Record<string, VaultResolution>;
  errors?: Record<string, string>;
  failedUntil?: ReadonlyMap<string, number>;
  now?: number;
  localReviews?: LocalReview[];
  tags?: Record<string, string[]>;
};

export type CuratedSong = { key: string; selected: VaultRecord; versions: VaultRecord[] };
export type VaultCuration = { popular: CuratedSong[]; unreleased: CuratedSong[]; deepCuts: CuratedSong[] };

// Pure projection of the full catalogue. No lookup, persistence, or mutation of the search index.
export function curateVault(artist: string, records: VaultRecord[], signals: Signals = {}): VaultCuration | undefined {
  const titles = favorites.get(artist);
  if (!titles) return;
  const reviews = new Map<string, LocalReview>();
  for (const review of signals.localReviews ?? []) {
    for (const source of [review.source, review.boundId]) {
      if (!source) continue;
      const id = JSON.stringify([review.recording, source]);
      if ((reviews.get(id)?.at ?? -1) < review.at) reviews.set(id, review);
    }
  }

  function assess(record: VaultRecord) {
    const id = record.recording;
    const res = signals.resolutions?.[id];
    const source = res?.choice?.source;
    const tags = source ? signals.tags?.[source] ?? [] : [];
    const verdict = source && reviews.get(JSON.stringify([id, source]))?.verdict;
    const failed = !!source && (signals.failedUntil?.get(source) ?? 0) > (signals.now ?? 0);
    const unavailable = failed || !!signals.errors?.[id] || !!(res && !source) || verdict === "rejected";
    const low = tags.includes("Poor quality") || tags.includes("Snippet") || tags.includes("Fan edit")
      || (!tags.includes("Studio quality") && ["lq", "recording"].includes(record.quality ?? ""));
    const complete = record.completeness === "Full" || record.completeness === "OG File";
    const eligible = !record.deepCut && !unavailable && complete && !low && res?.choice?.versionIdentity !== "alternative";
    const confidence = verdict === "accepted" || res?.matchTier === "verified" ? 3
      : res?.matchTier === "strict" ? 2 : source ? 1 : 0;
    const score = versionScore(record, res, tags, verdict === "accepted");
    return { record, eligible, confidence, unavailable, score };
  }

  const ranked = Array.from(groupVersions(records), ([key, versions]) => {
    const sorted = versions.map(assess).sort((a,b) =>
      Number(a.unavailable) - Number(b.unavailable) || Number(b.eligible) - Number(a.eligible)
      || b.confidence - a.confidence || b.score - a.score);
    const best = sorted[0];
    const selected = best.record;
    const song = { key, selected, versions: sorted.map(v => v.record) };
    const clean = !/^(?:untitled|unknown|track #?\d+|demo \d+)\b|\[|\b(?:instrumental|voice memo|freestyle session)\b/i.test(selected.title);
    const main = best.eligible && clean && !issued.get(artist)?.has(selected.title)
      && !["released", "renamed_release"].includes(selected.releaseStatus ?? "");
    const rank = main && selected.artist === artist ? titles.indexOf(selected.title) : -1;
    return { song, main, rank, confidence: best.confidence, score: best.score };
  });

  const result: VaultCuration = { popular: [], unreleased: [], deepCuts: [] };
  for (const item of ranked.sort((a,b) => b.confidence - a.confidence || b.score - a.score)) {
    if (item.rank < 0) (item.main ? result.unreleased : result.deepCuts).push(item.song);
  }
  result.popular = ranked.filter(item => item.rank >= 0)
    .sort((a,b) => b.confidence - a.confidence || a.rank - b.rank).map(item => item.song);
  return result;
}

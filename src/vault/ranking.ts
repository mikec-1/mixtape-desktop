import type { LocalReview, VaultDecision, VaultRecord, VaultResolution } from "./types";

// A play or a preview isn't a vote. One upload counts once, even across tracker revisions.
export function reputation(artist: string, reviews: LocalReview[]) {
  const votes = new Map<string, Map<string, number>>();
  for (const r of reviews) {
    if (r.artist !== artist || !r.uploaderId || !r.source.startsWith(r.uploaderId.slice(0, 3))) continue;
    const value = r.verdict === "accepted" && r.confirmed ? 1 :
      r.verdict === "rejected" && ["AI-generated", "Instrumental", "Wrong artist", "Wrong song"].includes(r.note ?? "") ? -1 : 0;
    if (!value) continue;
    const sources = votes.get(r.uploaderId) ?? new Map<string, number>();
    sources.set(r.boundId ?? r.source, value);
    votes.set(r.uploaderId, sources);
  }
  return new Map([...votes].map(([id, sources]) => {
    const good = [...sources.values()].filter(v => v > 0).length, bad = sources.size - good;
    return [id, { good, bad, trusted: good >= 2 && good >= 3 * bad, weight: Math.max(-1, Math.min(1.5, (good - 2 * bad) / 2)) }];
  }));
}

export function needsSearch(res: VaultResolution) {
  return !res.verification && (!res.choice || res.matchTier === "plausible" ||
    res.choice.reasons?.includes("unconfirmed_version") || res.choice.signals?.durationStatus === "different");
}

export function additionalQueries(r: VaultRecord) {
  const base = r.artist + " " + r.title;
  const context = [r.guests?.[0], r.producers?.[0], r.era].filter(Boolean).join(" ");
  return [...new Set([base + " unreleased", context && base + " " + context + " leak"].filter(Boolean))];
}

function unique(rows: VaultDecision[]) {
  const seen = new Set<string>();
  return rows.filter(d => !seen.has(d.source) && seen.add(d.source));
}

// Only compare candidates that already passed the same listener gates as the baseline.
export function rank(record: VaultRecord, base: VaultResolution, extra: VaultResolution | undefined,
  reviews: LocalReview[], eligible: (d: VaultDecision) => boolean) {
  if (base.verification) return base;
  const trust = reputation(record.trackerArtist, reviews);
  const decisions = unique([...base.decisions, ...(extra?.decisions ?? [])]);
  const incumbent = base.choice;
  const choices = unique([...(incumbent ? [incumbent] : []), ...base.shortlist, ...(extra?.shortlist ?? [])]);
  const pool = choices.filter(d => d === incumbent || (eligible(d) && decisions.find(x => x.source === d.source)?.outcome === "shortlisted"));
  const preferred = reviews.find(r => r.recording === record.recording && r.verdict === "accepted");
  const kept = pool.find(d => d.source === preferred?.source);
  const score = (d: VaultDecision) => {
    const delta = record.expectedSeconds && d.seconds ? Math.abs(record.expectedSeconds - d.seconds) : undefined;
    const duration = delta === undefined ? 0 : delta <= 4 ? .55 : delta <= 12 ? .25 : delta > 45 ? -.25 : 0;
    const corroborated = d.uploaderId && d.seconds && pool.some(x => x.uploaderId && x.uploaderId !== d.uploaderId &&
      x.seconds && Math.abs(x.seconds - d.seconds!) <= 3);
    const audience = Number((d.views ?? "").replace(/[, ]/g, "").match(/^\d+/)?.[0] ?? 0);
    return (d.score ?? 0) + duration + (trust.get(d.uploaderId ?? "")?.weight ?? 0) +
      (corroborated ? .4 : 0) + Math.min(.15, Math.log10(1 + audience) * .025);
  };
  const sorted = [...pool].sort((a, b) => score(b) - score(a));
  let choice = kept ?? incumbent;
  const best = sorted[0];
  if (!choice && extra?.choice && pool.includes(extra.choice)) choice = extra.choice;
  if (!kept && best && choice && best !== choice && needsSearch(base) && score(best) >= score(choice) + 1 &&
    (best.confidence === "high" || (trust.get(best.uploaderId ?? "")?.trusted && best.confidence === choice.confidence)) &&
    (choice.confidence !== "high" || best.confidence === "high")) choice = best;
  const shortlist = unique([...(choice ? [choice] : []), ...(incumbent ? [incumbent] : []), ...sorted, ...choices]);
  const result: VaultResolution = { ...base, decisions, shortlist, baseline: incumbent };
  if (choice && choice.source !== incumbent?.source) Object.assign(result, {
    choice, status: "matched", abstainReason: null, verification: null,
    matchTier: choice.confidence === "high" ? "strict" : "plausible",
    rankingReason: kept ? "Saved choice" : !incumbent ? "Additional search" :
      trust.get(choice.uploaderId ?? "")?.trusted ? "Trusted uploader" : "Stronger supporting evidence",
  });
  return result;
}

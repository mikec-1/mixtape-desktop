import { readFileSync } from "node:fs";
import { matchRecording } from "./match.mjs";
import { createResolver } from "./resolver.mjs";
import { tokens } from "./text.mjs";

const read = name => JSON.parse(readFileSync((process.argv[2] ?? "../vault-review") + "/" + name + ".json", "utf8"));
const snapshots = ["pilot-benchmark", "carti-unseen"].flatMap(name => read("research/snapshots/" + name));

function rank({recording: r, listings}) {
  const m = matchRecording(r, listings, { limits: { yt: Infinity, sc: Infinity } });
  const unique = [...new Map(listings.map(l => [l.source, l])).keys()];
  const words = new Set(tokens(r.title));
  const scores = listings.map(l => {
    const title = new Set(tokens(l.title));
    const overlap = [...title].filter(w => words.has(w)).length;
    const similarity = 2 * overlap / (words.size + title.size || 1);
    const runtime = r.expectedSeconds && l.seconds ? 1 / (1 + Math.abs(r.expectedSeconds - l.seconds) / 15) : 0;
    return { source: l.source, similarity, combined: similarity + runtime * 0.25 };
  });
  const best = field => [...new Set(scores.toSorted((a,b) => b[field] - a[field]).map(x => x.source))];
  const ranked = m.shortlist.map(x => x.source);
  return { id: r.recording, artist: r.artist, title: r.title, decisions: m.decisions,
    orders: { first: unique, title: best("similarity"), duration: best("combined"), ranked,
      vault: m.shortlist.filter(x => x.confidence === "high").map(x => x.source) },
    choice: m.autoChoice?.source, reason: m.abstainReason };
}

// Join the truth only after every ranking has been frozen.
const results = snapshots.map(rank);
let calls = 0;
for (const [i, snapshot] of snapshots.entries()) {
  const provider = platform => async query => {
    calls++;
    if (snapshot[platform + "Failed"]) throw Error("snapshot provider failure");
    return snapshot.listings.filter(l => l.platform === platform && l.query === query);
  };
  const resolver = createResolver({providers:{yt:provider("yt"), sc:provider("sc")}});
  const replay = await resolver.resolve(snapshot.recording);
  results[i].orders.lazy = [replay.choice, ...replay.shortlist.slice(1)]
    .filter(d => d?.confidence === "high").map(d => d.source);
}
const {rows, reviews} = read("pilot");
const judged = results.filter(m => reviews.some(v => v.recording === m.id));
function evaluate(pool) {
  const metrics = {};
  for (const name of Object.keys(results[0].orders)) {
    const counts = { available: 0, top1: 0, top3: 0, rejected: 0, unknown: 0, abstain: 0 };
    for (const m of pool) {
      const v = reviews.find(v => v.recording === m.id);
      const order = m.orders[name];
      const pick = name === "vault" ? m.choice : order[0];
      if (v?.verdict === "accepted" && m.orders.first.includes(v.source)) {
        counts.available++;
        if (order.slice(0,3).includes(v.source)) counts.top3++;
      }
      if (!pick) counts.abstain++;
      else if (pick !== v?.source) counts.unknown++;
      else if (v.verdict === "accepted") counts.top1++;
      else counts.rejected++;
    }
    metrics[name] = counts;
  }
  return metrics;
}
const count = decisions => Object.fromEntries(Object.entries(Object.groupBy(decisions, d => d.confidence)).map(([k,v]) => [k,v.length]));
const byBatch = Object.groupBy(rows, r => r.batch);
const breakdown = groups => Object.fromEntries(Object.entries(groups).map(([k,g]) => {
  const subset = judged.filter(m => g.some(r => r.recording === m.id));
  const {vault, ranked, lazy} = evaluate(subset);
  return [k, { total: g.length, snapshots: subset.length, ...vault, shortlistTop3:ranked.top3, lazyTop1:lazy.top1 }];
}));
const details = reviews.map(v => {
  const m = judged.find(x => x.id === v.recording);
  const d = m?.decisions.find(x => x.source === v.source);
  const selected = m?.decisions.find(x => x.source === m.choice);
  return { ...v, title: m?.title, status: !m ? "no snapshot" : !d ? "absent upload" :
    d === selected ? "selected" : d.confidence, reasons: d?.reasons, selected: selected?.source,
    signals: selected?.evidence, abstain: m?.reason };
});
console.log(JSON.stringify({ searches: snapshots.length, lazyCalls:calls, listings: snapshots.flatMap(x => x.listings).length,
  reviewed: evaluate(judged), unreviewed: evaluate(results.filter(r => !judged.includes(r))),
  batch: breakdown(byBatch), artist: breakdown(Object.groupBy(rows, r => r.artist)),
  confidence: count(results.flatMap(m => m.decisions)), shortlistLeaders: count(results.flatMap(m =>
    m.decisions.filter(d => d.source === m.orders.ranked[0]))),
  details, selections: results.map(m => ({id:m.id, source:m.choice, reason:m.reason, top3:m.orders.ranked, lazy:m.orders.lazy[0]})) }, null, 2));

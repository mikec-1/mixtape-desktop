import { discover } from "./discovery";
import { additionalQueries, reputation } from "./ranking";
import type { LocalReview, VaultListing, VaultRecord } from "./types";

type Providers = Record<string, (query: string, signal: AbortSignal) => Promise<VaultListing[]>>;

// Use a shared deadline. A slow provider or channel can't hold up an otherwise playable match.
export async function expand(r: VaultRecord, reviews: LocalReview[], providers: Providers, hasChoice: boolean,
  parent?: AbortSignal, read = discover) {
  const timeout = AbortSignal.timeout(hasChoice ? 1600 : 4000);
  const signal = parent ? AbortSignal.any([parent, timeout]) : timeout;
  signal.throwIfAborted();
  const results: VaultListing[] = [];
  const add = (rows: VaultListing[], query: string) => {
    if (!signal.aborted) rows.forEach((row, i) => results.push({ ...row, query, rank: i + 1 }));
  };
  const trusted = [...reputation(r.trackerArtist, reviews)].filter(([, v]) => v.trusted)
    .sort((a, b) => b[1].weight - a[1].weight || b[1].good - a[1].good).slice(0, 3);
  const queries = additionalQueries(r).slice(hasChoice ? 0 : 1);
  const tasks = [
    ...trusted.map(async ([key]) => add(await read(key), "Uploader " + key)),
    ...Object.entries(providers).map(async ([platform, provider]) => {
      for (const q of queries) {
        signal.throwIfAborted();
        const hits = await provider(q, signal);
        add(hits.map(row => ({ ...row, platform: platform as VaultListing["platform"] })), q);
      }
    }),
  ];
  await Promise.race([Promise.allSettled(tasks), new Promise<void>(done => signal.addEventListener("abort", () => done(), { once: true }))]);
  parent?.throwIfAborted();
  return results;
}

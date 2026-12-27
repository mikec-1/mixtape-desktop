import { key } from "./text.mjs";
import { matchRecording, planQueries } from "./match.mjs";
import { soundCloudIndex } from "./soundcloud-ids.mjs";

export function indexArtists(records) {
  const artists = Map.groupBy(records, r => r.trackerArtist || r.artist);
  const opened = new Set();
  const song = r => JSON.stringify([key(r.artist),key(r.title)]);
  return artist => {
    if (!artists.has(artist)) return [];
    const rows = artists.get(artist);
    if (opened.has(artist)) return rows;
    const groups = Map.groupBy(rows, song);
    const annotated = rows.map(r => {
      const siblings = groups.get(song(r));
      if (siblings.length === 1) return r;
      const own = new Set([r.title,...(r.aliases ?? [])].map(key));
      const aliases = siblings.flatMap(s => s.aliases ?? []).filter(a => !own.has(key(a)) && key(a).length >= 4);
      return aliases.length ? {...r,otherVersionAliases:[...new Set(aliases)]} : r;
    });
    artists.set(artist,annotated);
    opened.add(artist);
    return annotated;
  };
}

export function tags(r, choice) {
  const version = [r.version, r.type, choice?.listingTitle].join(" ");
  return [
    /\bdemo\b/i.test(version) && "demo",
    (r.releaseStatus === "alternate_version" || /\b(?:alternate|alt version|v\d+)\b/i.test(version)) && "alternate_version",
    (/\bguest verse\b/i.test(version) || (r.trackerArtist !== r.artist && r.guests?.includes(r.trackerArtist))) && "guest_verse",
    (r.completeness === "Incomplete" || /\bincomplete\b/i.test(version)) && "incomplete",
    (r.completeness === "Snippet" || /\bsnippet\b/i.test(version)) && "snippet",
    (r.quality === "lq" || choice?.signals?.rough || /\b(?:lq|low quality)\b/i.test(version)) && "low_quality",
  ].filter(Boolean);
}

// Keep a slot until the transport actually settles, even after caller cancellation.
function limiter(limit) {
  const queue = [];
  let active = 0;
  function pump() {
    while (active < limit && queue.length) {
      const {run, resolve, reject, signal} = queue.shift();
      if (signal.aborted) { reject(signal.reason); continue; }
      active++;
      Promise.resolve().then(run).then(resolve, reject).finally(() => { active--; pump(); });
    }
  }
  return (run, signal) => new Promise((resolve, reject) => {
    queue.push({run, signal, resolve, reject});
    pump();
  });
}

function subscribe(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, {once:true});
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

export function createResolver({providers, reviews = [], bindings = [], onReview, listenerChoice, concurrency = 3,
  now = Date.now, positiveMs = 600000, negativeMs = 30000, timeoutMs = 10000}) {
  const searches = Object.entries(providers);
  if (!searches.length || !Number.isInteger(concurrency) || concurrency < 1) throw Error("Invalid search configuration");
  const schedule = limiter(concurrency);
  const active = new Map(), cache = new Map(), missing = new Set();
  const history = soundCloudIndex(bindings);
  const decisions = reviews.map(history.reviewed);
  const rejected = new Set(reviews.filter(v => v.verdict === "rejected").map(v => v.source));
  for (const v of decisions) if (v.verdict === "rejected") rejected.add(v.source);

  async function search(r, signal) {
    const listings = [], failures = [];
    const personal = listenerChoice?.(r.recording);
    const failed = new Set();
    let result;
    for (const {query} of planQueries(r).queries) {
      signal.throwIfAborted();
      const batches = await Promise.all(searches.map(async ([platform, provider]) => {
        if (failed.has(platform)) return [];
        try {
          const request = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
          const rows = await subscribe(schedule(() => provider(query, request), request), request);
          return rows.map((row, i) => ({...row, platform, query, rank:i+1}));
        } catch (error) {
          signal.throwIfAborted();
          failures.push({platform, query, reason:error?.name ?? "Error"});
          failed.add(platform);
          return [];
        }
      }));
      signal.throwIfAborted();
      listings.push(...batches.flat());
      const identities = history.observing(listings);
      // Once a blocked path identifies a numeric track, a rename must not revive it.
      for (const source of identities.blocked(rejected)) rejected.add(source);
      for (const source of identities.blocked(missing)) missing.add(source);
      const unavailable = identities.blocked(missing);
      const candidates = listings.map(l => unavailable.has(identities.listing(l).source) ? {...l, available:false} : l);
      const m = matchRecording(r, candidates, { identities, rejectedSources: personal ? new Set([...rejected, ...identities.blocked(personal.excluded)]) : rejected,
        searchFailed: !!failures.length, limits:{yt:Infinity, sc:Infinity} });
      const approved = decisions.filter(v => v.recording === r.recording && v.verdict === "accepted");
      const verified = approved.map(v => m.decisions.find(d => d.source === v.source && d.outcome === "shortlisted"
        && !d.reasons.some(reason => ["unconfirmed_version","alternative_version","other_version_alias","same_title_collision","alias_without_recording_evidence"].includes(reason)))).find(Boolean);
      const choice = verified ?? m.autoChoice;
      const review = verified && approved.find(v => v.source === verified.source);
      const verification = review?.reviewerKind === "team" ? "developer"
        : review?.reviewerKind === "community" ? "community" : review ? "listener" : null;
      result = { ...m, choice, verification,
        tags:tags(r, choice), failures, abstainReason: choice ? null : m.abstainReason,
        status:choice ? "matched" : failures.length ? "search_failed" : "unavailable" };
      const checkSpelling = !verified && choice?.signals.approximateProducer && choice.evidence.length === 1;
      if ((choice && !checkSpelling && (!personal?.preferred || m.shortlist.some(d => d.source === personal.preferred))) || failed.size === searches.length) break;
    }
    return result;
  }

  async function resolve(r, {signal} = {}) {
    signal?.throwIfAborted();
    const id = r.recording;
    if (!id) throw Error("Missing recording identity");
    const hit = cache.get(id);
    if (hit?.until > now() && !hit.result.decisions.some(d =>
      d.outcome === "shortlisted" && (rejected.has(d.source) || missing.has(d.source)))) return hit.result;
    cache.delete(id);
    let job = active.get(id);
    if (!job || job.controller.signal.aborted) {
      const controller = new AbortController();
      job = {controller, users:0};
      active.set(id, job);
      job.promise = search(r, controller.signal).then(result => {
        controller.signal.throwIfAborted();
        if (!result.failures.length) {
          cache.set(id, {result, until:now() + (result.choice ? positiveMs : negativeMs)});
          if (cache.size > 128) cache.delete(cache.keys().next().value);
        }
        return result;
      }).finally(() => { if (active.get(id) === job) active.delete(id); });
    }
    job.users++;
    try { return await subscribe(job.promise, signal); }
    finally { if (!--job.users && active.get(id) === job) job.controller.abort(); }
  }

  function invalidate(id) {
    cache.delete(id);
    active.get(id)?.controller.abort();
  }
  async function replace(r, source, reason = "incorrect") {
    if (!source || !["incorrect","deleted"].includes(reason)) throw Error("Invalid replacement");
    (reason === "deleted" ? missing : rejected).add(source);
    // A source may also have been returned for another version.
    for (const [id, hit] of cache) {
      if (id === r.recording || hit.result.decisions.some(d => d.source === source)) cache.delete(id);
    }
    active.get(r.recording)?.controller.abort();
    if (reason === "incorrect" && onReview) {
      await onReview({recording:r.recording, source, verdict:"rejected"});
    }
    return resolve(r);
  }
  return {resolve, invalidate, replace};
}

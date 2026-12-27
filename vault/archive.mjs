import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalLink } from "./links.mjs";
import { key } from "./ids.mjs";

const hash = value => createHash("sha256").update(value).digest("hex");
const read = path => JSON.parse(readFileSync(path, "utf8"));
function save(path, value) {
  const tmp = path + ".tmp";
  writeFileSync(tmp, JSON.stringify(value));
  renameSync(tmp, path);
}

export function roundRobin(rows) {
  const groups = Object.values(Object.groupBy(rows, r => key(r.artist)));
  const ordered = [];
  for (let i = 0; groups.length; i++) {
    for (let j = 0; j < groups.length;) {
      ordered.push(groups[j][i]);
      if (groups[j].length === i + 1) groups.splice(j, 1);
      else j++;
    }
  }
  return ordered;
}

const ttl = 14 * 86400000;
const phrase = s => '"' + key(s) + '"';
const clause = r => '(creator:' + phrase(r.artist) + ' AND title:(' +
  [...new Set([r.title, ...r.queries.filter(q => q.kind === "alias").map(q => q.query.slice(r.artist.length + 1))])]
    .filter(key).map(phrase).join(" OR ") + '))';
const cacheId = r => hash("ia-v1:" + clause(r));
export function cachedSearch(root, r, now = Date.now(), includeFailures = false) {
  try {
    const data = read(join(root, "bulk", "archive", cacheId(r) + ".json"));
    if ((includeFailures || !data.searchFailed) && data.at <= now && now - data.at < ttl && Array.isArray(data.listings)) return data;
  } catch { /* Retry missing or interrupted entries. */ }
  return null;
}

function urlFor(batch) {
  const url = new URL("https://archive.org/advancedsearch.php");
  url.searchParams.set("q", "mediatype:audio AND (" + batch.map(clause).join(" OR ") + ")");
  for (const f of ["identifier", "creator", "title", "licenseurl"]) url.searchParams.append("fl[]", f);
  url.searchParams.set("output", "json");
  url.searchParams.set("rows", "200");
  return url;
}

export async function acquire(root, { request = fetch, sleep = delay, now = Date.now, batchSize = 20, rows = null } = {}) {
  const dir = join(root, "bulk", "archive");
  mkdirSync(dir, { recursive: true });
  const queue = roundRobin(rows ?? read(join(root, "bulk", "queries.json")));
  const jobs = [...new Map(queue.map(r => [cacheId(r), r])).values()];
  const todo = jobs.filter(r => !cachedSearch(root, r, now()));
  const progress = { jobs: jobs.length, reused: jobs.length - todo.length, completed: 0, failed: 0, requests: 0, hits: 0 };
  let next = 0, consecutive = 0;
  try { next = Number(read(join(dir, "retry.json")).until) || 0; } catch { /* No prior backoff. */ }
  async function search(batch) {
    const url = urlFor(batch);
    let reason = "network", docs;
    for (let attempt = 0; attempt < 3; attempt++) {
      await sleep(Math.max(0, next - now()));
      progress.requests++;
      let retry = 0;
      try {
        const res = await request(url, {
          headers: { "User-Agent": "MixtapeVault/0.2 (Codex; https://github.com/mikec-1/mixtape-desktop)" },
          signal: AbortSignal.timeout(30000),
        });
        next = now() + 1200;
        if (res.ok) {
          const data = (await res.json()).response;
          if (!Number.isInteger(data?.numFound) || !Array.isArray(data.docs)) throw new Error("shape");
          if (data.numFound > data.docs.length) {
            if (batch.length > 1) {
              const mid = Math.floor(batch.length / 2);
              await search(batch.slice(0, mid));
              await search(batch.slice(mid));
              return;
            }
            reason = "truncated";
            break;
          }
          docs = data.docs;
          break;
        }
        reason = "http_" + res.status;
        const header = res.headers.get("retry-after");
        if (header) retry = Number(header) * 1000 || Date.parse(header) - now() || 0;
        if (res.status < 500 && res.status !== 429) break;
      } catch (e) { reason = e.message === "shape" ? "invalid_response" : "network"; }
      next = now() + Math.max(retry, 2500 * 2 ** attempt);
      save(join(dir, "retry.json"), { until: next });
    }
    consecutive = docs ? 0 : consecutive + 1;
    for (const r of batch) {
      const listings = [];
      for (const d of docs ?? []) {
        const creators = [d.creator].flat().filter(Boolean);
        if (!creators.some(c => key(c).includes(key(r.artist))) || !/^[\w.-]+$/.test(d.identifier) || typeof d.title !== "string") continue;
        if (![r.title, ...r.aliases].some(t => key(t) && key(d.title).includes(key(t)))) continue;
        listings.push({ source: "ia:" + d.identifier, platform: "ia", title: d.title, uploader: creators.join(", "),
          query: clause(r), licenseClaim: d.licenseurl ?? null });
      }
      if (docs) progress.completed++;
      else progress.failed++;
      progress.hits += listings.length;
      save(join(dir, cacheId(r) + ".json"), { at: now(), listings, searchFailed: !docs, error: docs ? null : reason });
    }
    save(join(dir, "progress.json"), progress);
    if (consecutive >= 3 || ["http_401", "http_403", "http_429"].includes(reason) && !docs) throw new Error("Provider paused: " + reason);
  }
  for (let i = 0; i < todo.length;) {
    const batch = [todo[i++]];
    while (i < todo.length && batch.length < batchSize && urlFor([...batch, todo[i]]).href.length < 3700) batch.push(todo[i++]);
    await search(batch);
  }
  if (todo.length) save(join(dir, "progress.json"), progress);
  return progress;
}

// Item-level search can return an album or compilation for a single song.
export function itemEvidence(data) {
  if (!Array.isArray(data?.files)) throw new Error("Invalid item metadata");
  const originals = data.files.filter(f => f.source === "original" && /\.(mp3|flac|ogg|m4a|wav|aiff|opus|aac|wma)$/i.test(f.name));
  const seconds = Number(originals[0]?.length);
  return {
    audioItems: originals.length,
    restricted: ["true", "1"].includes(String(data.metadata?.["access-restricted-item"])) || Boolean(data.is_dark),
    seconds: originals.length === 1 && seconds > 0 ? Math.round(seconds) : null,
  };
}

export function itemCheck(root, source) {
  try {
    const check = read(join(root, "bulk", "items", hash(source) + ".json"));
    if (Date.now() - check.at < ttl) return check;
  } catch { /* No item check yet. */ }
  return null;
}

export async function inspectSelected(root, request = fetch, sleep = delay, albums = []) {
  const dir = join(root, "bulk", "items");
  mkdirSync(dir, { recursive: true });
  const { pending } = read(join(root, "bulk", "catalogue.json"));
  const sources = new Set([...pending.map(r => r.source), ...albums]);
  let inspected = 0;
  for (const source of sources) {
    if (!source.startsWith("ia:") || !canonicalLink(source) || itemCheck(root, source)) continue;
    for (let i = 0; i < 3; i++) {
      await sleep(1200 * 2 ** i);
      try {
        const res = await request("https://archive.org/metadata/" + source.slice(3), {
          signal: AbortSignal.timeout(20000),
          headers: { "User-Agent": "MixtapeVault/0.2 (Codex; https://github.com/mikec-1/mixtape-desktop)" },
        });
        if (res.status === 429 || res.status === 403) {
          const after = res.headers.get("retry-after");
          await sleep(Math.max(10000, Number(after) * 1000 || Date.parse(after) - Date.now() || 0));
          throw new Error("Provider paused: " + res.status);
        }
        if (!res.ok) throw new Error("Item metadata HTTP " + res.status);
        const data = await res.json();
        const info = itemEvidence(data);
        const tracks = data.files.filter(f => f.source === "original" && f.title && Number(f.length) > 0)
          .map(f => ({ title: f.title, artist: f.artist ?? null, seconds: Math.round(Number(f.length)), track: f.track ?? null }));
        save(join(dir, hash(source) + ".json"), { source, at: Date.now(), ...info, tracks,
          collection: data.metadata?.collection, license: data.metadata?.licenseurl });
        inspected++;
        break;
      } catch (error) {
        if (error.message.startsWith("Provider paused:") || i === 2) throw error;
      }
    }
  }
  return inspected;
}

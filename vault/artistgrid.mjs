import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { parseDelimited, detectSchema } from "./import.mjs";
import { key } from "./ids.mjs";

const read = path => JSON.parse(readFileSync(path, "utf8"));
function save(path, data) {
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

export function directory(csv) {
  const [header, ...rows] = parseDelimited(csv);
  if (header[0] !== "name" || header[1] !== "url" || header[3] !== "links_work") throw Error("Directory schema changed");
  const seen = new Set();
  return rows.filter(row => row[3] === "1").map(([name, id, credit]) => {
    const artist = name.trim();
    const unsupported = !/^(?:[\w-]{44}|1[\w-]{32}|2PACX-[\w-]{60,90})$/.test(id) ? "external_or_published" :
      /\[alt|trackerhub|fit pics|music videos|discography|outfits|artwork|fashion|samples tracker/i.test(artist) ? "secondary_or_nonmusic" :
      ["drake", "lil uzi vert", "playboi carti"].includes(key(artist)) ? "existing" :
      seen.has(id) || seen.has(key(artist)) ? "duplicate" : null;
    if (!unsupported) { seen.add(id); seen.add(key(artist)); }
    return { artist, id, credit, unsupported };
  });
}

export function chooseTab(html) {
  const tabs = [...html.matchAll(/items\.push\(\{name:\s*"([^"]+)"[^}]*gid:\s*"(\d+)"/g)]
    .map(m => ({ name: m[1], gid: m[2] }));
  return tabs.find(t => key(t.name) === "unreleased") ??
    tabs.find(t => !/^wip /.test(key(t.name)) && / unreleased tracker$/.test(key(t.name))) ??
    tabs.find(t => /^(unreleased main projects collaborations|studio unreleased open to public living)$/.test(key(t.name))) ??
    tabs.find(t => /^(unreleased (songs|music|tracks|discography|tracker|pillows|wip|list|material|song tracker)|leaks|unreleased leaks)$/.test(key(t.name)));
}

const allowed = new Set(["title", "era", "artist", "aliases", "guests", "producers", "version", "trackLength",
  "quality", "availableLength", "status", "type", "releaseStatus", "fileDate", "leakDate"]);

export function extract(csv) {
  if (/\b(?:no scraping|do not (?:scrape|reupload|redistribute|copy this tracker)|automated access prohibited)\b/i.test(csv)) throw Error("restricted");
  const rows = parseDelimited(csv);
  const headers = rows.slice(0, 25).map((row, i) => ({ ...detectSchema(row, { Songs: "title", "Date Recorded": "fileDate", "Currently Available": "availableLength", "Available Type": "availableLength", Portion: "availableLength" }), i }))
    .filter(h => !h.map.missingRequired.length && h.map.indexByField.size >= 2).sort((a,b) => b.score - a.score)[0];
  if (!headers) throw Error("unknown_headers");
  // Several sheets rename or decorate the completeness column. Require repeated
  // whole-cell status labels before inferring a column from the values.
  const fields = headers.map.indexByField;
  if (fields.has("availableLength") && !fields.has("quality")) {
    const col = fields.get("availableLength");
    if (rows.filter(row => /^(?:CD Quality|High Quality|Lossless|Low Quality|Recording)$/i.test(row[col])).length >= 4) {
      fields.set("quality", col);
      fields.delete("availableLength");
    }
  }
  if (!fields.has("availableLength") && !fields.has("status")) {
    const labels = /^(?:og file|full(?: (?:hq|lq|mq|cdq|lossless))?|partial|(?:hq |lq |mq |cdq )?snippet|confirmed|rumored|beat only|tagged|unleaked|stem bounce|self-bounce|cut|full leaked)$/i;
    const candidates = rows[headers.i].map((name, i) => {
      const cells = rows.slice(headers.i + 1).map(row => row[i]?.trim()).filter(Boolean);
      const hits = cells.filter(v => labels.test(v));
      return { i, name: key(name), count: hits.length, share: hits.length / cells.length, kinds: new Set(hits).size };
    }).filter(c => /^(?:currently available|available type|portion|available portion|length available|leak status|available length)$/.test(c.name)
      || (c.count >= 5 && c.share > 0.7 && c.kinds >= 2 && !["type", "category", "name", "title"].includes(c.name)))
      .sort((a, b) => b.count - a.count);
    if (candidates.length && candidates[0].count > (candidates[1]?.count ?? 0)) fields.set("availableLength", candidates[0].i);
  }
  const columns = [...fields].filter(([name]) => allowed.has(name));
  const data = [];
  for (const row of rows.slice(headers.i + 1)) {
    const entry = {};
    for (const [field, index] of columns) {
      const value = row[index]?.trim();
      if (value && value.length <= 500 && !/(?:https?:|www\.|discord\.gg|@everyone|\.com\/)/i.test(value)) entry[field] = value;
    }
    if (!entry.quality && entry.availableLength) {
      const quality = entry.availableLength.match(/\b(?:hq|lq|mq|cdq|lossless)\b/i);
      if (quality) entry.quality = quality[0];
    }
    if (entry.title &&
        (entry.status || entry.availableLength || entry.trackLength || entry.type || entry.quality)) data.push(entry);
  }
  if (!data.length) throw Error("no_recording_rows");
  return { columns: [...new Set([...columns.map(([name]) => name), "quality"])], data };
}

let nextRequest = 0, paused = false;
async function get(url, format) {
  for (let i = 0; i < 3; i++) {
    if (i) await delay(2000 * 2 ** i);
    const slot = Math.max(Date.now(), nextRequest);
    nextRequest = slot + 850;
    await delay(slot - Date.now());
    if (paused) throw Error("rate_limited");
    const response = await fetch(url, { signal: AbortSignal.timeout(35000), redirect: "follow" });
    if (response.status === 429) {
      paused = true;
      const after = response.headers.get("retry-after");
      await delay(Math.max(30000, Number(after) * 1000 || Date.parse(after) - Date.now() || 0));
      throw Error("rate_limited");
    }
    if (response.status >= 500 && i < 2) continue;
    if (!response.ok) throw Error("http_" + response.status);
    const host = new URL(response.url).hostname;
    if (host !== "docs.google.com" && !host.endsWith(".googleusercontent.com") && host !== "artists.artistgrid.cx") throw Error("not_public");
    if (host !== "artists.artistgrid.cx" && !response.headers.get("content-type")?.includes(format)) throw Error("unexpected_format");
    return response.text();
  }
}

export async function fetchGrid(root, count = Infinity, refresh = false, start = 0, repair = false) {
  const dir = join(root, "artistgrid"), cache = join(dir, "exports");
  mkdirSync(cache, { recursive: true });
  const path = join(dir, "directory.csv");
  if (refresh || !existsSync(path)) {
    const raw = await get("https://artists.artistgrid.cx/artists.csv", "csv");
    if (!directory(raw).length) throw Error("Empty directory");
    writeFileSync(path + ".tmp", raw);
    renameSync(path + ".tmp", path);
  }
  const index = directory(readFileSync(path, "utf8"));
  save(join(dir, "index.json"), index);
  let ok = 0, failed = 0, reused = 0;
  const jobs = index.filter(s => !s.unsupported).slice(start, count).values();
  async function processSheet(source) {
    const file = join(cache, source.id + ".json");
    const prev = existsSync(file) ? read(file) : null;
    const retryTab = ["no_supported_tab", "unknown_headers"].includes(prev?.error) && repair;
    if (repair && !prev?.data && !retryTab) return;
    if (["http_401", "http_403", "restricted", "not_public"].includes(prev?.error)) { reused++; return; }
    const missingStatus = prev?.data && !prev.columns.includes("availableLength") && !prev.columns.includes("status");
    const qualityInstead = prev?.data && prev.data.some(r => /^(?:High Quality|CD Quality)$/i.test(r.availableLength));
    if (repair && prev && !source.id.startsWith("2PACX-") && (missingStatus || qualityInstead)) {
      try {
        const csv = await get("https://docs.google.com/spreadsheets/d/" + source.id + "/export?format=csv&gid=" + prev.tab.gid, "csv");
        save(file, { ...prev, ...extract(csv), schemaVersion: 3 });
        ok++;
      } catch (e) {
        if (e.message === "rate_limited") throw e;
        failed++;
      }
      return;
    }
    if (prev && !retryTab && !refresh && Date.now() - prev.at < (prev.error ? 3600000 : 7 * 86400000)) { reused++; return; }
    const published = source.id.startsWith("2PACX-");
    const base = "https://docs.google.com/spreadsheets/d/" + (published ? "e/" : "") + source.id;
    const at = Date.now();
    try {
      const tab = chooseTab(await get(base + (published ? "/pubhtml" : "/htmlview"), "html"));
      if (!tab) throw Error("no_supported_tab");
      const csv = await get(base + (published ? "/pub?output=csv&gid=" : "/export?format=csv&gid=") + tab.gid, "csv");
      const fields = extract(csv);
      save(file, { at, artist: source.artist, tab, ...fields, schemaVersion: 3 });
      ok++;
    } catch (e) {
      const error = /^[a-z_0-9]+$/.test(e.message) ? e.message : "request_failed";
      save(file, { at, artist: source.artist, error, schemaVersion: 3 });
      failed++;
      if (error === "rate_limited") throw e;
    }
    if ((ok + failed) % 10 === 0) console.log({ ok, failed, reused });
  }
  async function worker() {
    for (const source of jobs) {
      if (paused) return;
      await processSheet(source);
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  return { ok, failed, reused };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [root, end, start] = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
  const stats = await fetchGrid(resolve(root ?? "../vault-review"), Number(end ?? Infinity), process.argv.includes("--refresh"), Number(start ?? 0), process.argv.includes("--repair"));
  console.log(stats);
}

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { key, recordingId } from "./ids.mjs";

// Real-world community tracker schema presets validated against public Drake,
// Lil Uzi Vert and Playboi Carti spreadsheets, plus custom alias overrides.
export const SCHEMAS = {
  // Classic TrackerHub layout (e.g. Drake Unreleased, Playboi Carti Unreleased, Uzi Unreleased):
  // Era | Name | Notes | Track Length | File Date / Date of Recording | Leak Date / Surface Date | [Type] | Available Length / Availability | Quality | Link(s) | [Alternate Links]
  "tracker-classic": {
    name: "tracker-classic",
    required: ["title"],
    columns: {
      era: ["era", "album", "project", "album era", "era / album", "period"],
      title: ["name", "track name", "song", "song name", "title", "track"],
      notes: ["notes", "info", "description", "details", "comments", "context"],
      trackLength: ["track length", "length", "duration", "full length", "runtime"],
      availableLength: ["available length", "avail length", "available", "leaked length", "completeness", "availability"],
      leakDate: ["leak date", "date leaked", "surface date", "date"],
      fileDate: ["file date", "date of recording", "recording date", "session date", "year"],
      type: ["type", "category", "leak type", "format"],
      quality: ["quality", "audio quality", "fidelity", "bitrate"],
      ogFile: ["og file", "og filename", "original filename", "file name", "filename"],
      links: ["links", "link", "link(s)", "url", "urls", "source"],
      altLinks: ["alternate links", "alt links", "old links", "backup links"],
      artist: ["artist", "primary artist", "main artist"],
      aliases: ["aka", "alias", "aliases", "alternate names", "other names", "alt titles"],
      guests: ["features", "featured", "featured artists", "guests", "feat", "featuring"],
      producers: ["producers", "producer", "producer(s)", "prod", "prod."],
      version: ["version", "take", "ver"],
      releaseStatus: ["release status", "released", "released as"],
    },
  },
  // Extended multi-column tracker layout (dedicated alias/artist/credit/status columns,
  // e.g. Drake Alt Leaks sheet or structured TrackerHub v2 exports).
  "tracker-extended": {
    name: "tracker-extended",
    required: ["title"],
    columns: {
      era: ["album era", "era", "era / album", "album", "project"],
      title: ["name", "name / title", "title", "song", "track", "track name"],
      trackCode: ["track code"],
      aliases: ["aka", "alternate names", "alias / other names", "other names", "aliases", "alt titles"],
      artist: ["artist", "primary artist"],
      guests: ["featuring", "features", "featured artists", "feat", "guests", "collaborators"],
      producers: ["producers", "producer(s)", "producer", "prod", "prod."],
      notes: ["notes", "links / notes", "description", "details"],
      fileDate: ["file date", "date of recording", "date / year", "recording date", "year"],
      leakDate: ["leak date", "date leaked", "surface date"],
      trackLength: ["length", "track length", "duration", "runtime"],
      availableLength: ["available length", "avail length"],
      quality: ["quality", "quality / format", "audio quality"],
      status: ["leak status", "status", "availability", "completeness"],
      type: ["type", "category"],
      ogFile: ["og filename", "og file", "original filename", "filename"],
      links: ["link", "links", "link(s)", "url"],
      altLinks: ["alternate links", "old links"],
      version: ["version", "take"],
      releaseStatus: ["release status", "released", "released as"],
    },
  },
};

const UNKNOWN_VAL_RE = /^(?:n\/a|na|none|unknown|\?+|\?+:\?+|info\s+needed|link\s+needed|tbd|tba|-+|—)$/i;
const ERA_STATS_RE = /^\d+\s+(?:total\s+)?(?:og\s*file(?:\(s\))?|full|tagged|partial|snippet(?:\(s\))?|unavailable)/im;
const SECTION_DIVIDER_RE = /^(?:snippets?|unavailable|not\s+available|og\s+versions?(?:\s*\/\s*release\s+ogs?)?|release\s+ogs?|surfaced(?:\s+(?:throwaways|features|tracks|leaks))?|unreleased\s+features|leaked\s+features|og\s+files?|leaks?|full|stems?|extras?|misc|highlights?|released|unreleased|partials?|cut|other|info|credits?|features|throwaways)$/i;
const LEADING_DECOR_RE = /^[\p{Extended_Pictographic}\uFE0F\u200D⭐★☆•·▪︎▫︎→↓↑\s]+/gu;

// RFC-4180 CSV/TSV parser supporting quoted fields, escaped quotes and multiline cells.
export function parseDelimited(text, delimiter = ",") {
  const rows = [];
  let row = [], cell = "", inQuotes = false;
  const src = String(text ?? "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell); cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some(c => c.trim() !== "")) rows.push(row);
      row = []; cell = "";
    } else {
      cell += ch;
    }
  }
  if (inQuotes) throw new Error("Unclosed quoted field");
  row.push(cell);
  if (row.some(c => c.trim() !== "")) rows.push(row);
  return rows;
}

// Parse "M:SS", "H:MM:SS" or numeric seconds; returns { seconds, malformed }.
export function parseDuration(raw) {
  const s = String(raw ?? "").trim();
  if (!s || UNKNOWN_VAL_RE.test(s) || /^(full|og file|snippet|partial|incomplete|unreleased|confirmed|rumored|beat only|tagged|cut|self-bounce|stem bounce|conflicting sources|questionable|full leaked|full released|unfinished full leak|extended snippet)$/i.test(s)) {
    return { seconds: null, malformed: false };
  }
  const hms = s.match(/^(\d+):([0-5]\d):([0-5]\d)$/);
  if (hms) return { seconds: Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]), malformed: false };
  const ms = s.match(/^(\d+):([0-5]\d)$/);
  if (ms) return { seconds: Number(ms[1]) * 60 + Number(ms[2]), malformed: false };
  const bare = s.match(/^(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds)?$/i);
  if (bare) return { seconds: Math.round(Number(bare[1])), malformed: false };
  const embedded = s.match(/\b(\d+):([0-5]\d)\b/);
  if (embedded) return { seconds: Number(embedded[1]) * 60 + Number(embedded[2]), malformed: false };
  return { seconds: null, malformed: true };
}

const cleanList = raw => String(raw ?? "")
  .split(/[,;&/\n]+|\band\b/i)
  .map(x => x.trim().replace(/^["'“”*]+|["'“”*]+$/g, "").trim())
  .filter(x => x && !UNKNOWN_VAL_RE.test(x) && /[\p{L}\p{N}]/u.test(x));

const dedupe = items => {
  const seen = new Set(), out = [];
  for (const item of items) {
    const cleaned = String(item ?? "").trim().replace(/\*+$/g, "").trim();
    const k = key(cleaned);
    if (!k || seen.has(k) || UNKNOWN_VAL_RE.test(cleaned)) continue;
    seen.add(k);
    out.push(cleaned);
  }
  return out;
};

const VERSION_TAG_RE = /^(?:v\d+(?:\.\d+)?(?:\s*[-–]\s*v?\d+)?|og(?:\s+\w+)?|demo|ref(?:erence)?(?:\s+\d+)?|solo(?:\s+version)?|open\s+verse|alt(?:ernate)?(?:\s+(?:mix|verse|take|version|intro|outro|beat|hook|vocals?|cut))?|unreleased\s+verse|session|studio\s+session|rough|early|final|unfinished|unmastered|master(?:\s+file)?|remix|mix\s*\d+|.+\s+(?:verse|version|ref|demo|mix|intro|outro))$/i;

// Extract canonical title, alternate names, guest credits, producer credits and version tags
// from real multiline tracker Name + Notes cells without conflating them.
export function parseTrackFields({ rawTitle = "", rawNotes = "", aliases = [], guests = [], producers = [], version = "" }) {
  const rawLines = String(rawTitle ?? "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let working = (rawLines[0] ?? "").replace(LEADING_DECOR_RE, "").trim();
  let placeholderTitle = false;

  if (/^\*[^*]+\*$/.test(working)) {
    working = working.slice(1, -1).trim();
    placeholderTitle = true;
  } else if (working.endsWith("*") && working.length > 1) {
    working = working.slice(0, -1).trim();
    placeholderTitle = true;
  }

  const foundAliases = [...aliases];
  const foundGuests = [...guests];
  const foundProducers = [...producers];
  const versionParts = version ? [String(version).trim()] : [];

  const handleAnnotation = (inner, fromExtraLine = false) => {
    const trimmed = inner.trim();
    let m;
    if ((m = trimmed.match(/^(?:feat\.?|ft\.?|featuring|w\/|with)\s+(.+)$/i))) {
      foundGuests.push(...cleanList(m[1]));
      return true;
    }
    if ((m = trimmed.match(/^(?:prod\.?(?:\s*by)?|produced\s+by)\s+(.+)$/i))) {
      foundProducers.push(...cleanList(m[1]));
      return true;
    }
    if (/^(?:engineer\.?|mixed\s+by|mastered\s+by|as\s+.+)\b/i.test(trimmed)) {
      return true;
    }
    if ((m = trimmed.match(/^(?:aka|a\.k\.a\.?|also\s+known\s+as|alt[.:])\s+(.+)$/i))) {
      foundAliases.push(...m[1].split(/\s*[/|,;]\s*/).map(s => s.trim()).filter(Boolean));
      return true;
    }
    if (VERSION_TAG_RE.test(trimmed)) {
      versionParts.push(trimmed);
      return true;
    }
    if (fromExtraLine && !UNKNOWN_VAL_RE.test(trimmed) && trimmed.length <= 80) {
      // Bare parenthetical lines below the main title in community trackers list alternate titles.
      foundAliases.push(...trimmed.split(/\s*[,/|;]\s*/).map(s => s.trim()).filter(Boolean));
      return true;
    }
    return false;
  };

  // Process inline annotations on line 0.
  working = working.replace(/\s*[\(\[]([^\(\)\[\]]+)[\)\]]/g, (whole, inner) =>
    handleAnnotation(inner, false) ? "" : whole
  ).trim();

  // Process subsequent lines inside multiline Name cells (e.g. "(prod. X)\n(Alt Title)").
  for (const line of rawLines.slice(1)) {
    const parens = [...line.matchAll(/[\(\[]([^\(\)\[\]]+)[\)\]]/g)];
    if (parens.length) {
      for (const p of parens) handleAnnotation(p[1], true);
    } else {
      handleAnnotation(line, true);
    }
  }

  // Re-strip trailing placeholder asterisk if removing [V1] exposed one (e.g. "Song* [V1]").
  if (working.endsWith("*") && working.length > 1) {
    working = working.slice(0, -1).trim();
    placeholderTitle = true;
  }

  // Handle "Title aka Alt" or "Title / Alt".
  const akaInline = working.match(/^(.*?)\s+(?:aka|a\.k\.a\.?)\s+(.+)$/i);
  if (akaInline) {
    working = akaInline[1].trim();
    foundAliases.push(...akaInline[2].split(/\s*[/|,;]\s*/).map(s => s.trim()).filter(Boolean));
  } else if (/\s+\/\s+/.test(working)) {
    const parts = working.split(/\s+\/\s+/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      working = parts[0];
      foundAliases.push(...parts.slice(1));
    }
  }

  // Mine Notes conservatively for explicit credit, alias and OG Filename cues.
  const notes = String(rawNotes ?? "");
  const ogNoteMatch = notes.match(/\bog\s+filename:\s*([^\n\r]+)/i);
  const notesWithoutFilename = notes.replace(/^\s*og\s+filename:[^\n\r]*$/gim, "");
  for (const m of notesWithoutFilename.matchAll(/\b(?:prod\.?(?:\s*by)?|produced\s+by)\s+([A-Z0-9][^.;\n()]{1,60})/gi)) {
    foundProducers.push(...cleanList(m[1].replace(/\b(?:during|from|for|on|in|before|after)\b.*$/i, "")));
  }
  for (const m of notesWithoutFilename.matchAll(/\b(?:feat\.?|ft\.?|featuring)\s+([A-Z0-9][^.;\n()]{1,60})/gi)) {
    foundGuests.push(...cleanList(m[1].replace(/\b(?:during|from|for|on|in|before|after)\b.*$/i, "")));
  }
  for (const m of notesWithoutFilename.matchAll(/\b(?:aka|a\.k\.a\.?|also\s+known\s+as)\s+["'“]?([^.;\n()"'”]{2,50})["'”]?/gi)) {
    foundAliases.push(...m[1].split(/\s*[/|,;]\s*/).map(s => s.trim()).filter(Boolean));
  }

  return {
    title: working,
    placeholderTitle,
    aliases: dedupe(foundAliases).filter(a => key(a) !== key(working)),
    guests: dedupe(foundGuests),
    producers: dedupe(foundProducers),
    version: dedupe(versionParts).join(" · "),
    ogFilenameFromNotes: ogNoteMatch ? ogNoteMatch[1].trim() : null,
  };
}

// Classify completeness independently of quality and release status.
export function normalizeCompleteness({ availableLength = "", status = "", type = "", ogFile = "", notes = "" }) {
  const avail = [availableLength, status].join(" ").trim();
  const combined = [avail, type].join(" ").trim();
  const hasOgColumn = Boolean(ogFile && !UNKNOWN_VAL_RE.test(String(ogFile).trim()) && !/^(no|false)$/i.test(String(ogFile).trim()));

  if (/\b(beat\s*only|instrumental\s*only)\b/i.test(combined)) return "Beat Only";
  if (/\b(confirmed|rumored|conflicting\s+sources|questionable|unleaked|uncirculated|private|vaulted|lost)\b/i.test(avail)) return "Unleaked";
  if (/\b(snippet|snip|preview|extended\s+snippet)\b/i.test(avail)) return "Snippet";
  if (/\b(partial|incomplete|cut|open\s*verse|half|tagged|stem\s*bounce|self-bounce)\b/i.test(avail)) return "Incomplete";
  if (/\b(?:not leaked|unavailable|not available)\b/i.test(avail)) return "Unleaked";
  if (/\bog\s*file\b/i.test(avail)) return "OG File";
  if (/\b(full|leaked|complete|full\s+leaked|full\s+released|unfinished\s+full\s+leak)\b/i.test(avail)) return "Full";
  if (hasOgColumn || /\bog\s*file\b/i.test(type)) return "OG File";
  if (/^(?:full|complete)$/i.test(type)) return "Full";
  if (/^(?:snippet|preview)$/i.test(type)) return "Snippet";
  if (/^(?:partial|incomplete)$/i.test(type)) return "Incomplete";
  if (/\b(snippet|incomplete)\b/i.test(notes) && !/\bfull\b/i.test(notes)) return "Snippet";
  return "Unknown";
}

// Classify audio fidelity separately so rough recordings stay tagged rather than discarded.
export function normalizeQuality(rawQuality = "", notes = "") {
  const q = String(rawQuality ?? "").trim();
  if (/^not\s+available$/i.test(q)) return "unknown";
  const text = [q, notes].join(" ");
  if (/\b(lossless|flac|wav|aiff|alac)\b/i.test(text)) return "lossless";
  if (/\b(cdq|cd\s*quality|320\s*kbps|studio\s*quality)\b/i.test(text)) return "cdq";
  if (/\b(hq|high\s*quality)\b/i.test(text)) return "hq";
  if (/\b(mq|mid\s*quality)\b/i.test(text)) return "mq";
  if (/\b(recording|performance|inaudible|mic|phone|ig\s*live|instagram\s*live|club\s*rip)\b/i.test(text)) return "recording";
  if (/\b(lq|low\s*quality|rough|demo\s*rip)\b/i.test(text)) return "lq";
  return "unknown";
}

// Never assume tracker presence proves unreleased status; only classify when explicit evidence exists.
export function normalizeReleaseStatus({ releaseStatus = "", availableLength = "", status = "", type = "", notes = "", version = "" }) {
  const explicit = String(releaseStatus ?? "").trim();
  const avail = [availableLength, status].join(" ").trim();
  const notesText = String(notes ?? "");
  const renamedMatch = [explicit, notesText].join(" ").match(/\b(?:later\s+)?released\s+as\s+["'“]?([^.;\n()"'”]{1,60})["'”]?/i);
  if (renamedMatch) {
    const renamed = renamedMatch[1].replace(/\s+(?:on|for|under|in|by|with)\b.*$/i, "").trim();
    if (renamed) return { releaseStatus: "renamed_release", releasedAs: renamed };
  }

  const altCue = /\b(alternate\s+verse|unreleased\s+verse|og\s+version|solo\s+version|demo\s+of|early\s+version|reference\s+track)\b/i;
  if (altCue.test([type, notesText, version].join(" "))) {
    return { releaseStatus: "alternate_version", releasedAs: null };
  }
  if (/^(released|officially\s+released|true)$/i.test(explicit) || /\bfull\s+released\b/i.test(avail) || /^released$/i.test(String(status).trim())) {
    return { releaseStatus: "released", releasedAs: null };
  }
  if (/^unreleased$/i.test(explicit)) return { releaseStatus: "unreleased", releasedAs: null };
  return { releaseStatus: "unknown", releasedAs: null };
}

// Normalize noisy real-world spreadsheet headers (multiline promo notes, parenthetical hints,
// or Google gviz merged banner text in row 0).
function matchHeaderField(rawHeader, colIdx, aliasToField) {
  const raw = String(rawHeader ?? "").trim();
  if (!raw) return null;

  // Exact match on full header or newline-collapsed header (e.g. "Surface\nDate").
  const fullKey = key(raw);
  if (aliasToField.has(fullKey)) return aliasToField.get(fullKey);

  // First line only (strips promo subtitles like "Name\n(Check out the tracker website!)").
  const firstLine = raw.split(/\r?\n/)[0].trim();
  const firstKey = key(firstLine);
  if (aliasToField.has(firstKey)) return aliasToField.get(firstKey);

  // Strip trailing parenthetical on first line (e.g. "Links (pillows.su)").
  const stripped = firstLine.replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (aliasToField.has(key(stripped))) return aliasToField.get(key(stripped));

  // Google gviz merged-header fallback: col 0 contains Era summary stats; other cols start with canonical label.
  if (colIdx === 0 && ERA_STATS_RE.test(raw)) return "era";
  const prefixTokens = key(firstLine).split(" ");
  for (const len of [2, 1]) {
    if (prefixTokens.length > len) {
      const candidate = prefixTokens.slice(0, len).join(" ");
      if (aliasToField.has(candidate) && ["name", "notes", "type", "era", "links", "alternate links", "track length", "available length", "leak date", "file date", "surface date", "quality", "availability"].includes(candidate)) {
        return aliasToField.get(candidate);
      }
    }
  }
  return null;
}

function buildHeaderMap(headers, schema, extraAliases = {}) {
  const aliasToField = new Map();
  for (const [field, names] of Object.entries(schema.columns)) {
    for (const n of names) aliasToField.set(key(n), field);
  }
  for (const [col, field] of Object.entries(extraAliases)) {
    aliasToField.set(key(col), field);
  }
  const indexByField = new Map();
  const unknownHeaders = [];
  const mappedHeaders = {};
  headers.forEach((raw, idx) => {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed) return;
    const field = matchHeaderField(trimmed, idx, aliasToField);
    if (field) {
      if (!indexByField.has(field)) indexByField.set(field, idx);
      mappedHeaders[trimmed.split(/\r?\n/)[0].slice(0, 60)] = field;
    } else {
      unknownHeaders.push(trimmed.split(/\r?\n/)[0].slice(0, 60));
    }
  });
  const missingRequired = (schema.required ?? []).filter(f => !indexByField.has(f));
  return { indexByField, mappedHeaders, unknownHeaders, missingRequired };
}

export function detectSchema(headers, extraAliases = {}) {
  let best = null;
  for (const schema of Object.values(SCHEMAS)) {
    const map = buildHeaderMap(headers, schema, extraAliases);
    const hits = Object.keys(map.mappedHeaders).length;
    const score = hits * 10 - map.missingRequired.length * 100 - map.unknownHeaders.length;
    if (!best || score > best.score) best = { schema, map, score };
  }
  return best;
}

function isUnidentifiableTitle(title) {
  const t = String(title ?? "").trim();
  if (!t || UNKNOWN_VAL_RE.test(t)) return true;
  if (/^\[?\s*unknown\b.*\]?$/i.test(t)) return true;
  if (/^untitled(?:\s+\d+)?$/i.test(t)) return true;
  if (/\s[-–—]\s*\?+$/.test(t)) return true;
  return false;
}

// Import local permitted spreadsheet rows (CSV, TSV, or JSON array of objects).
// Produces normalized recordings plus a separate corrections queue for drift/missing metadata.
export function importTracker(input, options = {}) {
  const {
    artist: defaultArtist = "",
    artistAliases = [],
    tracker = "unknown-tracker",
    sheet = "default",
    schema: schemaOption = "auto",
    headerAliases = {},
    format = "csv",
    importedAt = new Date().toISOString(),
    pilotMap = null,
  } = options;

  let headers = [], matrix = [];
  if (Array.isArray(input)) {
    const headerSet = new Set();
    for (const obj of input) Object.keys(obj ?? {}).forEach(k => headerSet.add(k));
    headers = [...headerSet];
    matrix = input.map(obj => headers.map(h => obj?.[h] ?? ""));
  } else {
    const delim = format === "tsv" ? "\t" : ",";
    const parsed = parseDelimited(String(input ?? ""), delim);
    if (!parsed.length) return { records: [], corrections: [{ kind: "empty_input", tracker, sheet }], schemaReport: null };
    // Some exports put a welcome banner or instructions above the field names.
    const start = parsed.findIndex(row => {
      const map = detectSchema(row, headerAliases).map;
      return !map.missingRequired.length && map.indexByField.size >= 2;
    });
    [headers, ...matrix] = parsed.slice(Math.max(0, start));
  }

  let schema, headerMap;
  if (schemaOption === "auto") {
    const detected = detectSchema(headers, headerAliases);
    schema = detected.schema;
    headerMap = detected.map;
  } else {
    schema = typeof schemaOption === "string" ? SCHEMAS[schemaOption] : schemaOption;
    if (!schema) throw new Error("Unknown tracker schema: " + schemaOption);
    headerMap = buildHeaderMap(headers, schema, headerAliases);
  }

  const corrections = [];
  if (headerMap.missingRequired.length) {
    corrections.push({
      kind: "schema_missing_columns",
      tracker,
      sheet,
      schema: schema.name,
      missing: headerMap.missingRequired,
      headers,
    });
  }
  if (headerMap.unknownHeaders.length) {
    corrections.push({
      kind: "schema_unknown_columns",
      tracker,
      sheet,
      schema: schema.name,
      columns: headerMap.unknownHeaders,
    });
  }

  const cell = (row, field) => {
    const idx = headerMap.indexByField.get(field);
    return idx === undefined ? "" : String(row[idx] ?? "").trim();
  };

  const records = [];
  const seenIds = new Map();
  let currentEra = "";
  let skippedBanners = 0, skippedDividers = 0, skippedFooters = 0, skippedUnidentifiable = 0;

  for (let i = 0; i < matrix.length; i++) {
    const row = matrix[i];
    const eraCell = cell(row, "era");
    const rawTitle = cell(row, "title");
    const rawNotes = cell(row, "notes");
    const availCell = cell(row, "availableLength") || cell(row, "status");
    const qualCell = cell(row, "quality");
    const nonEmptyCells = row.map(c => String(c ?? "").trim()).filter(Boolean);

    // 1. Era summary banner row (Col 0 holds counts like "1 OG File(s)\n13 Full...", Col 1 holds Era name).
    if (key(rawTitle) === key(headers[headerMap.indexByField.get("title")]) && row.some((v, i) => i !== headerMap.indexByField.get("title") && key(v) && key(v) === key(headers[i]))) {
      skippedDividers++;
      continue;
    }
    if (ERA_STATS_RE.test(eraCell) && !availCell && !qualCell) {
      const eraName = rawTitle.split(/\r?\n/)[0].trim();
      if (eraName) currentEra = eraName;
      skippedBanners++;
      continue;
    }

    // 2. Single-cell era banner or sub-section divider row (e.g. "Snippets", "Surfaced Features").
    if (nonEmptyCells.length === 1) {
      if (eraCell && !rawTitle) {
        currentEra = eraCell;
        skippedBanners++;
        continue;
      }
      if (SECTION_DIVIDER_RE.test(nonEmptyCells[0])) {
        skippedDividers++;
        continue;
      }
    }

    // 3. Sub-section divider or sheet footer / FAQ / legend rows with no era and no recognized song metadata.
    if (!eraCell && SECTION_DIVIDER_RE.test(rawTitle) && !availCell && !cell(row, "trackLength")) {
      skippedDividers++;
      continue;
    }
    const knownAvail = normalizeCompleteness({ availableLength: availCell, status: cell(row, "status"), type: cell(row, "type"), ogFile: cell(row, "ogFile") }) !== "Unknown";
    const knownQual = normalizeQuality(qualCell, "") !== "unknown" || /^not\s+available$/i.test(qualCell);
    if (!eraCell && !knownAvail && !knownQual && !cell(row, "artist") && !parseDuration(cell(row, "trackLength")).seconds) {
      skippedFooters++;
      continue;
    }
    if (eraCell) currentEra = eraCell.split(/\r?\n/)[0].trim();

    const rowArtist = cell(row, "artist");
    let artist = rowArtist || defaultArtist;
    const rowHash = createHash("sha256").update(JSON.stringify(row)).digest("hex").slice(0, 10);

    if (!key(artist) || !rawTitle) {
      // Ignore decorative spacer/credit rows that only hold a banner note and no song metadata.
      if (!rawTitle && !availCell && !cell(row, "trackLength") && !cell(row, "links")) {
        skippedDividers++;
        continue;
      }
      corrections.push({
        kind: "missing_required_fields",
        tracker,
        sheet,
        rowHash,
        missing: [!key(artist) && "artist", !rawTitle && "title"].filter(Boolean),
        raw: { era: eraCell || currentEra, title: rawTitle, notes: rawNotes.slice(0, 100) },
      });
      continue;
    }

    const parsed = parseTrackFields({
      rawTitle,
      rawNotes,
      aliases: cleanList(cell(row, "aliases")),
      guests: cleanList(cell(row, "guests")),
      producers: cleanList(cell(row, "producers")),
      version: cell(row, "version"),
    });

    // Only enable this convention for trackers that credit leads in the name column.
    const credit = options.creditPrefix && !rowArtist && parsed.title.match(/^(.{1,70}?)\s+[-–—]\s+(.+)$/);
    if (credit && key(credit[1])) {
      artist = credit[1].trim();
      parsed.title = credit[2].trim();
    }
    if (/\bhub$/i.test(parsed.title) && /contact the editors|server for buys/i.test(rawNotes)) {
      skippedFooters++;
      continue;
    }
    if (!key(parsed.title) || isUnidentifiableTitle(parsed.title)) {
      skippedUnidentifiable++;
      corrections.push({ kind: "placeholder_or_unknown_title", tracker, sheet, rowHash, rawTitle: rawTitle.slice(0, 80) });
      continue;
    }

    const trackDur = parseDuration(cell(row, "trackLength"));
    const availDur = parseDuration(cell(row, "availableLength"));
    if (trackDur.malformed) {
      corrections.push({ kind: "malformed_duration", tracker, sheet, rowHash, field: "trackLength", value: cell(row, "trackLength"), title: parsed.title });
    }
    if (availDur.malformed && !knownAvail) {
      corrections.push({ kind: "malformed_duration", tracker, sheet, rowHash, field: "availableLength", value: cell(row, "availableLength"), title: parsed.title });
    }

    const ogFilename = cell(row, "ogFile") || parsed.ogFilenameFromNotes || null;
    const completeness = normalizeCompleteness({
      availableLength: cell(row, "availableLength"),
      status: cell(row, "status"),
      type: cell(row, "type"),
      ogFile: ogFilename,
      notes: rawNotes,
    });
    const quality = normalizeQuality(qualCell, rawNotes);
    const { releaseStatus, releasedAs } = normalizeReleaseStatus({
      releaseStatus: cell(row, "releaseStatus"),
      availableLength: cell(row, "availableLength"),
      status: cell(row, "status"),
      type: cell(row, "type"),
      notes: rawNotes,
      version: parsed.version,
    });

    const pilotMatch = pilotMap?.resolve({ artist, title: parsed.title, version: parsed.version }) ?? null;
    const id = pilotMatch ? pilotMatch.pilotId : recordingId({ artist, title: parsed.title, version: parsed.version });
    if (seenIds.has(id)) {
      corrections.push({
        kind: "duplicate_recording_id",
        tracker,
        sheet,
        rowHash,
        recording: id,
        title: parsed.title,
        version: parsed.version,
        previousRowHash: seenIds.get(id),
      });
    } else {
      seenIds.set(id, rowHash);
    }

    const links = [...cell(row, "links").split(/\s+/), ...cell(row, "altLinks").split(/\s+/)]
      .map(s => s.trim())
      .filter(s => s && !UNKNOWN_VAL_RE.test(s));

    records.push({
      recording: id,
      canonicalId: recordingId({ artist, title: parsed.title, version: parsed.version }),
      pilotId: pilotMatch?.pilotId ?? null,
      artist,
      trackerArtist: defaultArtist || null,
      artistAliases: key(artist) === key(defaultArtist) ? [...artistAliases] : [],
      title: parsed.title,
      aliases: parsed.aliases,
      placeholderTitle: parsed.placeholderTitle,
      version: parsed.version,
      era: currentEra || null,
      guests: parsed.guests,
      producers: parsed.producers,
      kind: completeness,
      completeness,
      quality,
      expectedSeconds: trackDur.seconds ?? availDur.seconds ?? null,
      availableSeconds: availDur.seconds ?? null,
      releaseStatus,
      releasedAs,
      released: releaseStatus === "released",
      type: cell(row, "type") || null,
      ogFilename,
      leakDate: cell(row, "leakDate") && !UNKNOWN_VAL_RE.test(cell(row, "leakDate")) ? cell(row, "leakDate") : null,
      fileDate: cell(row, "fileDate") && !UNKNOWN_VAL_RE.test(cell(row, "fileDate")) ? cell(row, "fileDate") : null,
      notes: rawNotes || null,
      trackerLinks: links,
      availability: "unknown",
      permissions: "unknown",
      provenance: { tracker, sheet, schema: schema.name, importedAt, rowHash },
    });
  }

  return {
    records,
    corrections,
    schemaReport: {
      schema: schema.name,
      headers: headers.map(h => String(h ?? "").split(/\r?\n/)[0].trim().slice(0, 60)),
      mappedHeaders: headerMap.mappedHeaders,
      unknownHeaders: headerMap.unknownHeaders,
      missingRequired: headerMap.missingRequired,
      totalDataRows: matrix.length,
      importedRows: records.length,
      skippedBanners,
      skippedDividers,
      skippedFooters,
      skippedUnidentifiable,
    },
  };
}

export function importTrackerFile(filePath, options = {}) {
  const text = readFileSync(filePath, "utf8");
  const format = options.format ?? (filePath.endsWith(".tsv") ? "tsv" : filePath.endsWith(".json") ? "json" : "csv");
  const input = format === "json" ? JSON.parse(text) : text;
  return importTracker(input, { ...options, format });
}

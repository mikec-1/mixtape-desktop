import { createHash } from "node:crypto";
import { key, slug } from "./text.mjs";
export * from "./text.mjs";

// Canonical song-level key (groups distinct versions of the same song for metrics).
export function songKey(artist, title) {
  return JSON.stringify([key(artist), key(title)]);
}

// Stable deterministic recording ID scoped to artist, canonical title and version.
// Never depends on spreadsheet row position or raw unnormalized title alone.
export function recordingId({ artist, title, version = "" }) {
  const a = key(artist), t = key(title), v = key(version);
  if (!a) throw new Error("Missing artist");
  if (!t) throw new Error("Missing title");
  const base = `${a}\0${t}\0${v}`;
  const hash = createHash("sha256").update(base).digest("hex").slice(0, 8);
  return v ? `${slug(a)}:${slug(t)}:${slug(v)}:${hash}` : `${slug(a)}:${slug(t)}:${hash}`;
}

// Explicit mapping for historical pilot:1..40 IDs so existing verdicts replay without
// leaking pilot source IDs into blind matching.
export function buildPilotMap(pilotRows = []) {
  const byPilotId = new Map();
  const byCanonicalId = new Map();
  const byExact = new Map();
  const byRawTitle = new Map();
  for (const row of pilotRows) {
    if (!row?.recording || !row?.artist || !row?.title) continue;
    const { title, version } = splitInlineVersion(row.title);
    const canonical = recordingId({ artist: row.artist, title, version });
    const entry = {
      pilotId: row.recording,
      recordingId: canonical,
      artist: row.artist,
      title,
      version,
      rawTitle: row.title,
      batch: row.batch ?? null,
    };
    byPilotId.set(row.recording, entry);
    byCanonicalId.set(canonical, entry);
    byExact.set(JSON.stringify([key(row.artist), key(title), key(version)]), entry);
    byRawTitle.set(JSON.stringify([key(row.artist), key(row.title)]), entry);
  }
  return {
    byPilotId,
    byCanonicalId,
    resolve(ref) {
      if (typeof ref === "string") return byPilotId.get(ref) ?? byCanonicalId.get(ref) ?? null;
      if (!ref) return null;
      if (ref.recording && byPilotId.has(ref.recording)) return byPilotId.get(ref.recording);
      if (ref.recording && byCanonicalId.has(ref.recording)) return byCanonicalId.get(ref.recording);
      const artistKey = key(ref.artist);
      const titleKey = key(ref.title);
      if (!artistKey || !titleKey) return null;
      const versionKey = key(ref.version ?? "");
      if (versionKey) {
        // Explicit version must match the pilot entry's exact version; never fall back to title-only.
        return byExact.get(JSON.stringify([artistKey, titleKey, versionKey])) ?? null;
      }
      const unversioned = byExact.get(JSON.stringify([artistKey, titleKey, ""]));
      if (unversioned) return unversioned;
      return byRawTitle.get(JSON.stringify([artistKey, titleKey])) ?? null;
    },
  };
}

// Splits a trailing parenthetical version qualifier like "Trance (Drake verse)" or
// "What's Next (Baby Keem)" while keeping plain titles intact.
export function splitInlineVersion(rawTitle) {
  const text = String(rawTitle ?? "").trim();
  const match = text.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (!match) return { title: text, version: "" };
  const base = match[1].trim(), inner = match[2].trim();
  if (!base || !inner) return { title: text, version: "" };
  return { title: base, version: inner };
}

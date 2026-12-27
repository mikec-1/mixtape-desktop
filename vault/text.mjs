// Shared generic prefixes that are too common on their own to identify an artist in a listing title.
const GENERIC_ARTIST_TOKENS = new Set([
  "the", "a", "an", "of", "and", "lil", "little", "young", "yung", "big", "dj", "mc",
  "dr", "mr", "ms", "mrs", "st", "da", "el", "la", "los", "las", "le", "les", "de",
  "baby", "king", "sir", "kid", "boy", "boyz", "boys", "girl", "girls", "prod", "by",
]);

// Normalized space-separated text for general comparison.
export const key = text => String(text ?? "")
  .normalize("NFKC")
  .toLowerCase()
  .replace(/[’'`]/gu, "")
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim();

// Compact alphanumeric form matching the screening rule in SELECTION.md (a-z and 0-9 only).
export const compact = text => String(text ?? "")
  .normalize("NFKD")
  .replace(/\p{Diacritic}/gu, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "");

export const tokens = text => {
  const k = key(text);
  return k ? k.split(" ") : [];
};

export const slug = text => key(text).replace(/\s+/g, "-").slice(0, 40) || "unknown";

// Derive identifying tokens from an artist name plus any data-driven aliases (no artist hardcoding).
export function artistTokens(artist, aliases = []) {
  const out = new Set();
  for (const name of [artist, ...(aliases ?? [])]) {
    const k = key(name);
    if (!k) continue;
    out.add(k);
    const c = compact(name);
    if (c.length >= 3) out.add(c);
    const parts = k.split(" ");
    if (parts.length > 1) {
      for (const part of parts) {
        if (part.length >= 3 && !GENERIC_ARTIST_TOKENS.has(part)) out.add(part);
      }
    }
  }
  return [...out];
}

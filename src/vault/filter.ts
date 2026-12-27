import type { VaultDecision, VaultListing, VaultRecord } from "./types";

const norm = (s = "") =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const wordSet = (s = "") => new Set(norm(s).split(" ").filter(Boolean));

// Instrumental, type-beat, lease, open-verse, and stem cues across title/description/tags/slug.
const INSTRUMENTAL_PATTERNS: { code: string; re: RegExp; guard?: string[]; titleOnly?: boolean }[] = [
  { code: "instrumental_or_beat", re: /\b(?:instrumentals?|instru|inst\.?|no\s+vocals?|without\s+vocals?|vocals?\s+removed|beat\s+only|backing\s+track|karaoke|type\s*beats?|free\s+beats?|free\s+for\s+profit|beatstars|traktrain|airbit|wav\s+lease|mp3\s+lease|buy\s+1\s+get\s+1|purchase\s+(?:this\s+)?beat|lease\s+(?:this\s+)?beat|open\s+verse|hook\s+only|no\s+hook|acapella|a\s+capella|stems?\s+pack|drum\s+kit|loop\s+kit|sample\s+pack|beat\s+remake|reprod\.?|reproduced\s+by|piano\s+(?:cover|version|tutorial)|guitar\s+(?:cover|version|tutorial)|violin\s+(?:cover|version)|orchestral\s+version|8[- ]?bit\s+version)\b/i },
  { code: "instrumental_or_beat", re: /^[\[(]\s*free(?:\s+for\s+profit)?\s*[\])]/i, titleOnly: true },
  { code: "instrumental_or_beat", re: /[\[(]\s*(?:beat|beats|inst|instru|loop|prod\.?|open\s+verse)\s*[\])]/i, titleOnly: true },
  { code: "instrumental_or_beat", re: /\b\d{2,3}\s*bpm\b/i },
  { code: "instrumental_or_beat", re: /\b(?:key\s+of\s+[a-g][#b]?\s*(?:maj|min|major|minor)|[a-g][#b]?\s*(?:minor|major)\s*\|\s*\d{2,3}\s*bpm)\b/i },
  { code: "instrumental_or_beat", re: /\b(?:remake|beat)\b/i, guard: ["beat", "beats", "remake"], titleOnly: true },
];

// AI voice clones, covers, parodies, and heavy edits.
const FAKE_OR_EDIT_PATTERNS: { code: string; re: RegExp; guard?: string[] }[] = [
  { code: "cover_or_ai", re: /\b(?:a\.?i\.?\s*(?:cover|song|track|version|voice|model|remake|vocals?|generated)|rvc\b|so-?vits|weights\.gg|kits\.ai|voice\s*(?:clone|model|conversion|filter)|deepfake|impersonat(?:or|ion|ing)|soundalike|parody|tribute|cover\s+by|sung\s+by|performed\s+by|fan[- ]?made)\b/i },
  { code: "cover_or_ai", re: /\bcover\b/i, guard: ["cover", "covers"] },
  { code: "speed_or_pitch_edit", re: /\b(?:slowed|sped\s*up|speed\s*up|nightcore|8d\s+audio|432\s*hz|bass\s*boost(?:ed)?|chopped\s*(?:and|&|\+)\s*screwed|reverb\s+version|tiktok\s+(?:version|edit))\b/i, guard: ["slowed", "reverb"] },
];

// Beatmaker / instrumental / cover uploader channel patterns (matches both spaced and concatenated YouTube/SC handles like "ProdBy808Beats", "JohnBeats", "DrakeInstrumentals").
const BEATMAKER_UPLOADER_RE = /(?:(?:^|[\s._-]|(?<=[a-z0-9]))(?:beats?|beatz|type\s*beats?|beatstars|instrumentals?|karaoke|remakes?|ai\s*covers?)\b|\b(?:covers?|808s?|loops?|samples?|backing\s*tracks?|productions?)\b)/i;
const PROD_PREFIX_UPLOADER_RE = /^(?:prod\.?\s*by|beats?\s*by|produced\s*by)/i;

// SoundCloud genres that strongly indicate an instrumental / non-vocal upload for vocal hip-hop/R&B requests.
const INSTRUMENTAL_GENRE_RE = /\b(?:instrumental|beats?|karaoke|piano|classical)\b/i;

// Generic leak/archive labels allowed in the lead slot before "-" (e.g. "Unreleased - Drake - Vital").
const ARCHIVE_LEAD_RE = /\b(?:unreleased|leaks?|leaked|vault|archive|ovo|exclusive|full|og|hq|cdq|audio|music|new|rare|snippet|demo|session|tracks?|songs?)\b/i;

// Reasons from match.mjs that must always block listener auto-selection.
export const HARD_BLOCK_REASONS = new Set([
  "alternative_version",
  "other_version_alias",
  "same_title_collision",
  "alias_without_recording_evidence",
  "version_only_runtime_conflict",
  "unresolved_identity",
  "prior_rejected_source",
  "source_identity_conflict",
  "indirect_artist",
  "indirect_title",
  "conflicting_publisher_artist",
  "unconfirmed_guest_verse",
]);

function matchesAnyName(haystack: string, names: string[]): boolean {
  const h = norm(haystack);
  if (!h) return false;
  const hWords = wordSet(h);
  const hCompact = h.replace(/\s+/g, "");
  for (const raw of names) {
    const n = norm(raw);
    if (!n) continue;
    const parts = n.split(" ");
    if (parts.length === 1) {
      if (hWords.has(n)) return true;
    } else if (h.includes(n) || (n.replace(/\s+/g, "").length >= 6 && hCompact.includes(n.replace(/\s+/g, "")))) {
      return true;
    }
  }
  return false;
}

// Detect "OtherArtist - Song Title (Drake ...)" where the primary lead artist before the separator is NOT the requested artist, expected guest, or song title.
export function hasConflictingLeadArtist(record: VaultRecord, listingTitle: string): boolean {
  const sep = /\s+[-–—|]\s+/.exec(listingTitle);
  if (!sep || sep.index < 2) return false;
  const lead = listingTitle.slice(0, sep.index).replace(/^[\[(][^)\]]*[\])]\s*/g, "").trim();
  if (!lead || lead.length > 48) return false;

  const allowedArtists = [
    record.artist,
    record.trackerArtist,
    ...(record.artistAliases ?? []),
    ...(record.guests ?? []),
  ].filter(Boolean);

  if (matchesAnyName(lead, allowedArtists)) return false;
  // Also allow reversed "Song Title - Artist" format where the left side IS the song title or alias.
  const allowedTitles = [record.title, ...(record.aliases ?? [])].filter(Boolean);
  if (matchesAnyName(lead, allowedTitles)) return false;
  // Allow archive prefixes like "Unreleased - Drake - Vital" or "OVO Vault - Vital".
  if (ARCHIVE_LEAD_RE.test(lead)) return false;

  return true;
}

export function isBeatmakerUploader(record: VaultRecord, uploader = ""): boolean {
  const clean = uploader.trim();
  if (!clean) return false;
  // Never penalize an uploader whose name is literally the artist or one of the recording's known tracker producers.
  const knownCredits = [
    record.artist,
    record.trackerArtist,
    ...(record.artistAliases ?? []),
    ...(record.producers ?? []),
    ...(record.guests ?? []),
  ].filter(Boolean);
  if (matchesAnyName(clean, knownCredits)) return false;
  return BEATMAKER_UPLOADER_RE.test(clean) || PROD_PREFIX_UPLOADER_RE.test(clean);
}

// Strict listener-side exclusion check across title, description, uploader, SoundCloud genre/tags, and slug.
// Returns an exclusion reason string if the upload should be rejected, or null if clean.
export function listenerExclusionReason(
  record: VaultRecord,
  listing: Partial<VaultListing>,
  decision?: VaultDecision,
): string | null {
  const title = String(listing.title ?? decision?.listingTitle ?? "").trim();
  const desc = String(listing.description ?? "").trim();
  const uploader = String(listing.uploader ?? decision?.uploader ?? "").trim();
  const genre = String(listing.genre ?? "").trim();
  const tags = String(listing.tags ?? "").trim();
  const slug = String(listing.source ?? decision?.source ?? "").startsWith("sc:")
    ? String(listing.source ?? decision?.source ?? "").slice(3).replace(/[/_-]+/g, " ")
    : "";

  const ownWords = wordSet([record.title, ...(record.aliases ?? []), record.version ?? ""].join(" "));
  const fullText = [title, desc, tags, slug].filter(Boolean).join(" ");

  for (const rule of INSTRUMENTAL_PATTERNS) {
    if (rule.guard && rule.guard.some((w) => ownWords.has(w))) continue;
    const target = rule.titleOnly ? title : fullText;
    if (rule.re.test(target)) return rule.code;
  }

  for (const rule of FAKE_OR_EDIT_PATTERNS) {
    if (rule.guard && rule.guard.some((w) => ownWords.has(w))) continue;
    if (rule.re.test(fullText)) return rule.code;
  }

  if (genre && INSTRUMENTAL_GENRE_RE.test(genre) && !ownWords.has("instrumental") && !ownWords.has("beat")) {
    return "instrumental_genre";
  }

  if (tags && /\b(?:beats?|typebeat|instrumental)\b/i.test(tags) && !ownWords.has("beat") && !ownWords.has("instrumental")) {
    return "instrumental_tag";
  }

  if (isBeatmakerUploader(record, uploader)) {
    return "beatmaker_uploader";
  }

  if (title && hasConflictingLeadArtist(record, title)) {
    return "different_lead_artist";
  }

  // Publisher artist metadata (SoundCloud) contradicting the requested artist or guests.
  if (listing.publisherArtist) {
    const allowed = [record.artist, record.trackerArtist, ...(record.artistAliases ?? []), ...(record.guests ?? [])].filter(Boolean);
    if (!matchesAnyName(listing.publisherArtist, allowed)) return "conflicting_publisher_artist";
  }

  return null;
}

// Positive ranking boost for authentic vocal-leak cues vs generic/uncorroborated uploads.
export function vocalQualityBonus(listing: Partial<VaultListing>, decision: VaultDecision): number {
  const text = [listing.title ?? decision.listingTitle ?? "", listing.description ?? "", listing.tags ?? ""].join(" ");
  let bonus = 0;
  if (/\b(?:unreleased|leak(?:ed)?|og\s+file|cdq|full\s+song|studio\s+session|with\s+vocals?)\b/i.test(text)) bonus += 1.5;
  if (decision.signals?.artistInTitleOrSlug) bonus += 1.5;
  if (decision.signals?.trustedArtist) bonus += 2;
  if (decision.signals?.durationStatus === "close") bonus += 1;
  if (decision.signals?.creditMatch) bonus += 2;
  if (/\b(?:prod\.?\s*by|produced\s+by)\b/i.test(listing.title ?? decision.listingTitle ?? "") && !decision.signals?.creditMatch) {
    // Unknown producer advertised in the title is often a type-beat or fan remake.
    bonus -= 1.5;
  }
  return bonus;
}

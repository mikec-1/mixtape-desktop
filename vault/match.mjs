import { soundCloudIndex } from "./soundcloud-ids.mjs";
import { canonicalLink } from "./links.mjs";
import { artistTokens, compact, key, tokens } from "./text.mjs";

// Default screening windows reproducing SELECTION.md (top 3 YT, top 2 SC per query).
export const DEFAULT_LIMITS = { yt: 3, sc: 2 };

// Single-word generic format labels that are too ambiguous to serve as standalone aliases.
const GENERIC_ALIASES = new Set([
  "freestyle", "intro", "outro", "interlude", "skit", "demo", "remix", "unreleased",
  "leak", "snippet", "song", "track", "audio", "version", "original", "og", "full",
]);

const isDistinctiveAlias = alias => {
  const toks = tokens(alias);
  if (!toks.length) return false;
  if (toks.length === 1 && (GENERIC_ALIASES.has(toks[0]) || toks[0].length < 4)) return false;
  return true;
};

// Context-aware exclusion patterns. Single-word triggers carry a `guard` word so a song whose
// own title contains that word (e.g. "Cover Girl" or "Slowed Down") is not falsely excluded.
const HARD_EXCLUSIONS = [
  { code: "cover_or_ai", re: /\b(?:a\.?i\.?\s+(?:model|version|remix|voice)|voice\s+conversion|deepfake|voice imitation|impersonation|fan[- ]made)\b/i },
  { code: "muted_or_removed", re: /\b(?:silenced|no sound|vocals? (?:removed|muted)|audio (?:blocked|disabled))\b/i },
  { code: "instrumental_or_beat", re: /\b(?:type[- ]?beats?|instruments? only|backing track|without vocals?)\b/i },
  { code: "reaction_or_footage", re: /\b(?:reacting to|explained|analysis|tutorial|music review|how to play)\b/i },
  { code: "muted_or_removed", re: /\b(?:audio\s+(?:is\s+)?muted|video\s+(?:is\s+)?muted|copyright\s+muted|muted\s+audio|song\s+(?:is\s+)?muted|audio\s+removed|track\s+removed|no\s+audio)\b/i },
  { code: "muted_or_removed", re: /\b(?:muted|removed)\b/i, guard: ["muted", "removed"] },
  { code: "instrumental_or_beat", re: /\b(?:type\s+beat|official\s+instrumental|no\s+vocals|beat\s+only|karaoke\s+version)\b/i },
  { code: "instrumental_or_beat", re: /\b(?:instrumentals?|karaoke)\b/i, guard: ["instrumental", "instrumentals", "karaoke"] },
  { code: "cover_or_ai", re: /\b(?:fake\s+vocals?|voice\s+clone|ai\s+cover|ai\s+vocals?|ai\s+generated|vocal\s+cover|acoustic\s+cover|guitar\s+cover|piano\s+cover|beat\s+remake|reprod\.?\s+by)\b/i },
  { code: "cover_or_ai", re: /\b(?:cover|remake)\b/i, guard: ["cover", "remake"] },
  { code: "reaction_or_footage", re: /\b(?:commentary|first\s+listen|studio\s+footage|behind\s+the\s+scenes|dance\s+(?:video|choreography|cover)|track\s+review|song\s+breakdown|working\s+on\s+(?:unreleased|new))\b/i },
  { code: "reaction_or_footage", re: /\b(?:reactions?|reacts|interview|podcast)\b/i, guard: ["reaction", "reactions", "reacts", "interview", "podcast"] },
  { code: "speed_or_pitch_edit", re: /\b(?:sped\s+up|speed\s*(?:\+|&|up|version|edit)|slowed\s*(?:\+|&|and)\s*reverb|bass\s*boost(?:ed)?|pitch\s+(?:edit|shift(?:ed)?)|432\s*hz|8d\s+audio|nightcore|chopped\s*(?:\+|&|and)\s*screwed)\b/i },
  { code: "speed_or_pitch_edit", re: /\b(?:slowed|pitched|reverb)\b/i, guard: ["slowed", "pitched", "reverb"] },
  { code: "remix_or_edit", re: /\b(?:fan\s+edit|stem\s+edit|extended\s+(?:version|edit|snippet)|unofficial\s+remix|replaced\s+the\s+beat|beat\s+swap|custom\s+beat)\b/i },
  { code: "remix_or_edit", re: /\b(?:remix|mashup|remaster(?:ed)?|extended)\b/i, guard: ["remix", "mashup", "remaster", "remastered", "extended"] },
  { code: "remix_or_edit", re: /\bedit\b/i, guard: ["edit", "edited"], titleOnly: true },
  { code: "compilation_or_mixtape", re: /\b(?:full\s+(?:album|mixtape|ep|tape)|compilation|album\s+compilation|unreleased\s+compilation|(?:skip|jump)(?:\s+to)?\s+(?:\d+(?::\d{2}|\s*min(?:ute)?s?)|(?:five|ten)\s+min(?:ute)?s?)|(?:song|track)\s+starts?\s+at\s+\d+:\d{2})\b/i },
];

// Soft category: snippets and previews are categorized separately for future consideration,
// never permanently discarded as broken or wrong-artist uploads.
const SUPPLEMENTAL_PATTERNS = [
  { code: "snippet_or_preview", re: /\b(?:lq\s+snippet|cdq\s+snippet|clip|teaser|preview|incomplete|partial upload)\b/i },
  { code: "snippet_or_preview", re: /\bsnippets?\b/i, guard: ["snippet", "snippets"] },
];

const UPLOADER_EXCLUSION_RE = /\b(?:type\s+beats?|karaoke|instrumentals?|ai\s+covers?)\b/i;

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[b.length];
}

function hasWord(haystackTokens, needle) {
  const n = tokens(needle);
  if (!n.length) return false;
  if (n.length === 1) return haystackTokens.includes(n[0]);
  for (let i = 0; i <= haystackTokens.length - n.length; i++) {
    if (n.every((tok, j) => haystackTokens[i + j] === tok)) return true;
  }
  return false;
}

function matchCompactOrBoundary(haystackText, phrase) {
  const c = compact(phrase);
  if (!c) return hasWord(tokens(haystackText), phrase);
  if (c.length <= 3 || (tokens(phrase).length === 1 && c.length <= 6 && !/\d/.test(c))) return hasWord(tokens(haystackText), phrase);
  return compact(haystackText).includes(c);
}

// Allow a minor spelling variant (e.g. "Triumph Tower" vs "Trump Tower") when at least one
// distinctive title word matches exactly and the remaining words are within edit distance <= 2.
function matchFuzzyTitle(listingTitle, targetTitle) {
  const targetToks = tokens(targetTitle).filter(t => t.length >= 3);
  if (targetToks.length < 2) return false;
  const hayToks = tokens(listingTitle);
  let exactHits = 0, fuzzyHits = 0;
  for (const tok of targetToks) {
    if (hayToks.includes(tok)) {
      exactHits++;
    } else if (tok.length >= 5 && hayToks.some(h => h.length >= 5 && levenshtein(h, tok) <= 2)) {
      fuzzyHits++;
    } else {
      return false;
    }
  }
  return exactHits >= 1 && fuzzyHits >= 1;
}

// Extract explicit producer and feature mentions from a listing title/description so we can
// spot conflicting producer credits (e.g. 150 Freestyle / Say Less Mami).
export function extractListingCredits(text) {
  const src = String(text ?? "");
  const producers = [], guests = [];
  const splitNames = raw => raw
    .split(/\s+[-|•·]\s+/)[0]
    .split(/[,;&+/]|\band\b|\bx\b/i)
    .map(s => s.replace(/\b(?:unreleased|full|song|leak|audio|official|hq|cdq|og|version|v\d+)\b.*$/i, "").trim())
    .filter(s => s.length >= 2 && s.length <= 40);

  for (const m of src.matchAll(/\b(?:prod\.?(?:\s*by)?|produced\s+by)\s+@?([\p{L}\d$][\p{L}\p{M}\d$. &’'+/-]{1,45})/giu)) {
    producers.push(...splitNames(m[1]));
  }
  for (const m of src.matchAll(/\b(?:feat\.?|ft\.?|featuring)\s+([\p{L}\d$][\p{L}\p{M}\d$. &’'+/-]{1,45})/giu)) {
    guests.push(...splitNames(m[1]));
  }
  return { producers, guests };
}

function sourceSlugText(source = "") {
  const s = String(source ?? "");
  if (s.startsWith("sc:")) return s.slice(3).replace(/[/_-]+/g, " ");
  return "";
}

// Plan ordered search queries for any artist/recording without blanket "unreleased" suffixes.
export function planQueries(recording) {
  const artist = String(recording.artist ?? "").trim();
  const title = String(recording.title ?? "").trim();
  if (!artist || !title) throw new Error("Recording requires artist and title");

  const guests = recording.guests ?? [];
  const producers = recording.producers ?? [];
  const aliases = recording.aliases ?? [];
  const targetGuest = guests.find(n => key(n) === key(recording.trackerArtist) && key(n) !== key(artist));
  const distinctiveCredit = targetGuest ?? [...guests, ...producers].find(n => key(n) !== key(artist)) ?? "";
  const queries = [];
  const seen = new Set();
  const add = (query, kind, keyTerm = title) => {
    const clean = query.replace(/\s+/g, " ").trim();
    const k = key(clean);
    if (!k || seen.has(k)) return;
    seen.add(k);
    queries.push({ query: clean, kind, titleKey: compact(keyTerm) });
  };

  if (recording.version && !/^(?:unknown|other)$/i.test(recording.version)) {
    add(`${artist} ${title} ${targetGuest ?? ""} ${recording.version}`, "specific_version");
  }
  if (distinctiveCredit) add(`${artist} ${title} ${distinctiveCredit}`, "primary_with_credit", title);
  add(`${artist} ${title}`, distinctiveCredit ? "credit_fallback" : "primary", title);
  for (const alias of aliases.filter(isDistinctiveAlias).slice(0, 2)) add(`${artist} ${alias}`, "alias", alias);

  // Targeted "unreleased" suffix only when a released track is likely to bury an alternate version.
  const collisionLikely = recording.releaseStatus === "alternate_version"
    || recording.releaseStatus === "renamed_release"
    || Boolean(recording.version && (distinctiveCredit || /verse|version|og|demo|solo/i.test(recording.version)));
  if (collisionLikely) {
    const qualifier = distinctiveCredit || recording.version || "";
    add(`${artist} ${title} ${qualifier} unreleased`, "release_collision_fallback", qualifier || title);
  }

  return {
    recording: recording.recording ?? null,
    artist,
    title,
    artistTokens: artistTokens(artist, recording.artistAliases),
    titleKeys: [compact(title), ...aliases.map(compact)].filter(Boolean),
    queries,
  };
}

// Screen a single candidate listing against a normalized recording.
// Returns structured signals, exclusion reasons, supplemental flags and an ordering score.
export function screenListing(recording, listing, options = {}) {
  const { descriptionLimit = null } = options;
  const platform = listing.platform ?? (String(listing.source ?? "").startsWith("sc:") ? "sc" : "yt");
  const listingTitle = String(listing.title ?? listing.listing ?? "").trim();
  const rawDesc = String(listing.description ?? "").trim();
  const desc = descriptionLimit && descriptionLimit > 0 ? rawDesc.slice(0, descriptionLimit) : rawDesc;
  const uploader = String(listing.uploader ?? "").trim();
  const slugText = String(listing.slug ?? sourceSlugText(listing.source)).trim();

  const ownWords = new Set(tokens([recording.title, ...(recording.aliases ?? []), recording.version ?? ""].join(" ")));
  const titleAndDesc = [listingTitle, desc].filter(Boolean).join(" ");

  const hardReasons = [];
  const supplementalReasons = [];
  if (listing.deleted || listing.available === false) hardReasons.push("unavailable");
  if (/\b(?:voice imitation|imitating|soundalike|fake feature|different song|unrelated audio|not the real|fake performance|voice filter|free for profit|medley)\b/i.test(titleAndDesc))
    hardReasons.push("substitute_performance");
  if (listing.restricted) hardReasons.push("restricted_item");
  if (listing.audioItems != null && listing.audioItems !== 1) hardReasons.push("not_single_recording");

  for (const rule of HARD_EXCLUSIONS) {
    if (rule.guard && rule.guard.some(w => ownWords.has(w))) continue;
    const target = rule.titleOnly ? listingTitle : titleAndDesc;
    if (rule.re.test(target) && !hardReasons.includes(rule.code)) hardReasons.push(rule.code);
  }
  if (uploader && UPLOADER_EXCLUSION_RE.test(uploader) && !hardReasons.includes("instrumental_or_beat")) {
    hardReasons.push("uploader_red_flag");
  }
  for (const rule of SUPPLEMENTAL_PATTERNS) {
    if (rule.guard && rule.guard.some(w => ownWords.has(w))) continue;
    if (rule.re.test(titleAndDesc) && !supplementalReasons.includes(rule.code)) {
      supplementalReasons.push(rule.code);
    }
  }

  if (listing.previewOnly || listing.policy === "SNIP" || listing.policy === "BLOCK") {
    if (!supplementalReasons.includes("preview_only")) supplementalReasons.push("preview_only");
  }

  // Runtime checks: never a hard authenticity proof, but flags full mixtapes/loops or tiny clips.
  const seconds = typeof listing.seconds === "number" && listing.seconds > 0 ? listing.seconds : null;
  const expected = typeof recording.expectedSeconds === "number" && recording.expectedSeconds > 0 ? recording.expectedSeconds : null;
  if (seconds !== null && ((seconds > 900 && (!expected || expected < 600)) || (expected && expected >= 90 && seconds > expected * 2.5 && seconds > 360))) {
    if (!hardReasons.includes("compilation_or_mixtape")) hardReasons.push("compilation_or_mixtape");
  }
  if (seconds !== null && seconds < 45 && (!expected || expected >= 75) && !["Snippet", "Incomplete"].includes(recording.completeness ?? recording.kind)) {
    if (!supplementalReasons.includes("short_clip")) supplementalReasons.push("short_clip");
  }

  // Title and alias matching (skip ambiguous single-word format aliases like "Freestyle").
  const titleExact = matchCompactOrBoundary(listingTitle, recording.title)
    || (platform === "sc" && slugText && matchCompactOrBoundary(slugText, recording.title));
  const titleFuzzy = !titleExact && matchFuzzyTitle(listingTitle, recording.title);
  const matchedAliases = (recording.aliases ?? []).filter(isDistinctiveAlias).filter(a =>
    matchCompactOrBoundary(listingTitle, a) || (slugText && matchCompactOrBoundary(slugText, a))
  );
  const titleMatch = Boolean(titleExact || titleFuzzy);
  const aliasMatch = matchedAliases.length > 0;

  // Generic artist token matching: enforce word boundaries for single-word tokens so
  // e.g. "Drake" never matches "Drakeo The Ruler", while still allowing compact forms of
  // multi-word artist names (e.g. "playboicarti" or "liluzivert").
  const aTokens = artistTokens(recording.artist, recording.artistAliases);
  const multiWordCompacts = new Set(
    [recording.artist, ...(recording.artistAliases ?? [])]
      .filter(n => tokens(n).length >= 2)
      .map(compact)
      .filter(c => c.length >= 6)
  );
  const titleSlugTokens = tokens([listingTitle, slugText].join(" "));
  const metaTokens = tokens([uploader, desc].join(" "));
  const titleSlugCompact = compact(listingTitle + " " + slugText);
  const artistInTitleOrSlug = aTokens.some(t =>
    hasWord(titleSlugTokens, t) || (multiWordCompacts.has(t) && titleSlugCompact.includes(t))
  );
  const artistInMeta = aTokens.some(t => hasWord(metaTokens, t));
  const publisher = tokens(listing.publisherArtist);
  const publisherMatch = [recording.artist,...(recording.artistAliases??[])].some(n=>hasWord(publisher,n));
  const artistMatch = artistInTitleOrSlug || artistInMeta || publisherMatch;

  // Credit matching and conflict detection.
  const expectedGuests = recording.guests ?? [];
  const expectedProducers = recording.producers ?? [];
  // An artist or title repeated in a credit column cannot corroborate itself.
  const independent = value => key(value) && ![recording.artist, recording.title, ...(recording.artistAliases ?? [])]
    .some(field => hasWord(tokens(field), value)) && !/^(?:unknown|various|none|uncredited|other|tbd|n a)$/i.test(key(value));
  const supportsCredit = name => independent(name) && (hasWord(tokens(listingTitle), name)
    || desc.split(/[\n;.!?]+/).some(line => /\b(?:prod(?:uced|uction)?|by|feat(?:uring)?|ft|verse|vocals?|with|featuring)\b/i.test(line)
      && hasWord(tokens(line), name)));
  // Allow a doubled letter only in an explicit multi-word production credit.
  const listingCredits = extractListingCredits(listingTitle);
  const doubled = name => key(name).replace(/([a-z])\1+/g, "$1");
  const producerVariant = (a, b) => tokens(a).length >= 2 && compact(a).length >= 8
    && doubled(a) === doubled(b) && levenshtein(key(a), key(b)) === 1;
  const matchedGuests = expectedGuests.filter(supportsCredit);
  const matchedProducers = expectedProducers.filter(name => supportsCredit(name)
    || (independent(name) && listingCredits.producers.some(p => producerVariant(name, p))));
  const creditMatch = matchedGuests.length > 0 || matchedProducers.length > 0;

  for (const line of desc.split(/[\n;!?]+/)) {
    const extra = extractListingCredits(line);
    listingCredits.producers.push(...extra.producers);
    listingCredits.guests.push(...extra.guests);
  }
  const conflicts = [];
  if (expectedProducers.length > 0 && listingCredits.producers.length > 0) {
    const allowed = [...expectedProducers, recording.artist, ...(recording.artistAliases ?? [])];
    // Only flag a producer conflict when none of the listing's credited producers match expected credits
    // (avoids penalizing valid co-producer credits like "Prod. Boi-1da & Vinylz").
    const anyMatches = listingCredits.producers.some(lp =>
      allowed.some(a => producerVariant(a, lp) || matchCompactOrBoundary(lp, a) || matchCompactOrBoundary(a, lp))
    );
    if (!anyMatches) conflicts.push(`conflicting_producer:${listingCredits.producers.join(", ")}`);
  }
  if (expectedGuests.length && listingCredits.guests.length && !listingCredits.guests.some(g =>
    [...expectedGuests, recording.artist].some(a => hasWord(tokens(g), a)))) conflicts.push("conflicting_guest");
  const expectsSolo = /\bsolo\b/i.test(recording.version ?? "");
  if (expectsSolo && listingCredits.guests.length > 0) {
    conflicts.push(`solo_version_has_feature:${listingCredits.guests[0]}`);
  }
  const creditConflict = conflicts.length > 0;

  // Version context match (solo, OG intro, guest verse, episode context, etc.).
  const versionText = String(recording.version ?? "").trim();
  const versionKey = text => key(text).replace(/\b(?:v|ver|version) (\d+)\b/g, "v$1");
  const versionTokens = tokens(versionKey(versionText)).filter(t => t.length >= 2 && !["version", "ver", "the", "and"].includes(t));
  // An era in a description (e.g. "WLR V1") is not a recording version.
  const versionMatch = versionTokens.length > 0 && hasWord(tokens(versionKey(listingTitle)), versionTokens.join(" "));
  const requiresSpecificGuest = recording.releaseStatus === "alternate_version" && expectedGuests.length > 0;
  const missingAlternateGuest = requiresSpecificGuest && matchedGuests.length === 0;

  // Duration proximity: small tie-breaker only, never a hard cutoff, unknown when absent.
  let durationStatus = "unknown", durationDelta = null;
  if (seconds !== null && expected !== null) {
    durationDelta = Math.abs(seconds - expected);
    if (durationDelta <= 15) durationStatus = "close";
    else if (durationDelta <= 45) durationStatus = "loose";
    else if (seconds > expected * 2 && seconds > 480) durationStatus = "suspiciously_long";
    else durationStatus = "different";
  }

  // Identity requirements:
  // - Must match title or known alias.
  // Artist evidence is required on every platform.
  const identityReasons = [];
  if (!titleMatch && !aliasMatch) identityReasons.push("title_mismatch");
  if (!artistMatch) identityReasons.push("artist_mismatch");

  const numbered = versionKey(versionText).match(/\bv\d+\b/i)?.[0];
  const advertised = versionKey(listingTitle).match(/\bv\d+\b/i)?.[0];
  const differentNumber = !!(numbered && advertised && key(numbered)!==key(advertised));
  const alternateCue = /\b(?:demo|alternate (?:take|intro|verse|mix)|original (?:intro|verse)|rough mix|early take|og intro)\b/i.test(listingTitle);
  const productionChange = alternateCue && matchedGuests.length > 0 && conflicts.length > 0
    && conflicts.every(reason=>reason.startsWith("conflicting_producer:"));
  if (creditConflict && !productionChange) identityReasons.push("credit_conflict");
  const alternateVerse = matchedGuests.length > 0 && /\b(?:alternate|unreleased|original|extra) verse\b/i.test(listingTitle);
  const explicitAlternate = alternateCue || alternateVerse || (Boolean(advertised) && !listing.released);
  const officialCut = /\b(?:official (?:music |lyric )?(?:video|audio|release|visualizer)|album version|released version|provided to youtube by)\b/i.test(titleAndDesc);
  const collision = ["alternate_version", "renamed_release"].includes(recording.releaseStatus) || Boolean(recording.releasedAs);
  if (missingAlternateGuest) identityReasons.push("version_mismatch");
  if (differentNumber && !creditMatch) identityReasons.push("version_mismatch");

  const rough = /\b(?:low quality|lq)\b/i.test(titleAndDesc);
  if (rough && !creditMatch && !versionMatch && !listing.verifiedArtist) supplementalReasons.push("low_quality");

  const trustedArtist = listing.verifiedArtist === true && [recording.artist, ...(recording.artistAliases ?? [])]
    .some(name => key(name) === key(uploader));
  const releaseRisk = officialCut || listing.released || recording.released || recording.releaseStatus === "released"
    || (trustedArtist && !!versionText) || collision;
  const releaseBlocked = Boolean(listing.released || (officialCut && !alternateCue && !alternateVerse) || (releaseRisk && !explicitAlternate));
  if (releaseBlocked) hardReasons.push("likely_released_cut");

  let outcome = "shortlisted";
  let reasons = [];
  if (hardReasons.length || identityReasons.length) {
    outcome = "excluded";
    reasons = [...hardReasons, ...identityReasons];
  } else if (supplementalReasons.length) {
    outcome = "supplemental";
    reasons = [...supplementalReasons];
  }

  const evidence = [];
  if (matchedGuests.length) evidence.push("guest");
  if (matchedProducers.length) evidence.push("producer");
  if (versionMatch && independent(versionText)
    && !hasWord(tokens(versionKey(recording.title)),versionTokens.join(" "))) evidence.push("version");
  if (titleExact && matchedAliases.some(a => independent(a) && hasWord(tokens(listingTitle), a)
    && !hasWord(tokens(a), recording.title))) evidence.push("second_title");
  if (trustedArtist) evidence.push("verified_artist_uploader");
  const directArtist = publisherMatch || (platform === "ia" && key(uploader) === key(recording.artist)) || [recording.artist, ...(recording.artistAliases ?? [])].some(name =>
    hasWord(tokens(listingTitle), name) || trustedArtist || hasWord(tokens(slugText), name));
  const titleWords = " " + key(listingTitle) + " ";
  const withoutArtist = titleWords.replace(" " + key(recording.artist) + " ", " ");
  const explicitTitle = [recording.title, ...matchedAliases].some(t => hasWord(tokens(withoutArtist), t)
    || (key(uploader) === key(recording.artist) && key(listingTitle) === key(t)));
  const needsVersion = Boolean(versionText) && !versionMatch;
  const uncertainty = [];
  if (/\b(?:unrelated to|different (?:track|song) (?:of|with))\b.*\bsame (?:name|title)\b/i.test(recording.notes ?? "")
    && !creditMatch && !versionMatch) uncertainty.push("same_title_collision");
  // A released title can share artist and feature credits with its earlier cut.
  if (aliasMatch && !titleExact && !versionMatch && !matchedProducers.length && !trustedArtist)
    uncertainty.push("alias_without_recording_evidence");
  if ((recording.otherVersionAliases ?? []).some(a => hasWord(tokens(listingTitle),a)))
    uncertainty.push("other_version_alias");
  if (recording.released || recording.releaseStatus === "released") uncertainty.push("released_recording");
  if (publisher.length && !publisherMatch) uncertainty.push("conflicting_publisher_artist");
  if (!directArtist) uncertainty.push("indirect_artist");
  if (!explicitTitle) uncertainty.push("indirect_title");
  if (recording.trackerArtist && key(recording.trackerArtist) !== key(recording.artist) && expectedGuests.some(g => key(g) === key(recording.trackerArtist))
    && !matchedGuests.some(g => key(g) === key(recording.trackerArtist))) uncertainty.push("unconfirmed_guest_verse");
  const revisionOnly = /^v\d+$/.test(versionKey(versionText));
  const alternative = differentNumber || (!versionMatch && alternateCue);
  const versionIdentity = productionChange || alternative ? "alternative" : versionMatch ? "exact" : "unconfirmed";
  // Missing a numbered revision is different from missing a requested performance.
  if (needsVersion && !revisionOnly && !alternative) uncertainty.push("unconfirmed_performance");
  if (needsVersion && !alternative && tokens(recording.title).length===1 && evidence.length===1
    && !/\b(?:unreleased|studio session|leak)\b/i.test(titleAndDesc) && !trustedArtist)
    uncertainty.push("ambiguous_single_word");
  if (recording.ambiguous || recording.releaseConflict) uncertainty.push("unresolved_identity");
  if (durationStatus === "different" && evidence.length === 1 && evidence[0] === "version") uncertainty.push("version_only_runtime_conflict");
  if (!evidence.length) uncertainty.push("no_independent_evidence");
  const rejectedSong = [...hardReasons,...identityReasons].some(reason =>
    !["likely_released_cut","version_mismatch"].includes(reason));
  const songUncertainty = uncertainty.filter(reason => reason !== "unconfirmed_performance");
  const songIdentity = rejectedSong ? "rejected" : !songUncertainty.length ? "high"
    : evidence.length || aliasMatch || durationStatus === "close" ? "medium" : "weak";
  const confidence = outcome === "excluded" ? "rejected" : outcome === "supplemental" ? "supplemental"
    : uncertainty.length && songIdentity==="high" ? "medium" : songIdentity;
  if (outcome === "shortlisted") {
    reasons.push(...uncertainty);
    if (versionIdentity === "alternative") reasons.push("alternative_version");
    else if (needsVersion) reasons.push("unconfirmed_version");
  }

  // Transparent ordering score for human review (never an authenticity score).
  let score = 0;
  if (outcome === "shortlisted") {
    score += titleExact ? 3 : aliasMatch ? 3 : titleFuzzy ? 2 : 0;
    if (titleExact && aliasMatch) score += 1;
    score += artistInTitleOrSlug ? 2 : artistInMeta ? 1 : 0;
    if (creditMatch) score += 4 + Math.min(2, matchedGuests.length + matchedProducers.length - 1);
    if (versionIdentity === "exact") score += 2;
    if (productionChange) score -= 2;
    if (durationStatus === "close") score += 1;
    if (durationStatus === "suspiciously_long") score -= 2;
    if (trustedArtist) score += 3;
    if (matchedGuests.length) score += 2;
    // Repeated context breaks ties, never supplies independent evidence.
    if (creditMatch && hasWord(tokens(desc), recording.title)
      && [...matchedProducers, ...matchedGuests].some(n => hasWord(tokens(desc), n)
        || extractListingCredits(desc).producers.some(p => producerVariant(n, p)))) score += 0.25;
    if (titleExact && hasWord(tokens(withoutArtist), recording.title)) score += 1;
    if (tokens(recording.era).length >= 2 && hasWord(tokens(titleAndDesc), recording.era)) score += 0.5;
    if (/\b(?:lyrics|visualizer|music video)\b/i.test(listingTitle) && !trustedArtist) score -= 0.5;
  }

  return {
    source: listing.source,
    link: canonicalLink(listing.source),
    confidence, songIdentity, versionIdentity, evidence,
    engagement: listing.plays > 0 && listing.likes > 0 ? Math.min(1, listing.likes / listing.plays) : null,
    platform,
    query: listing.query ?? null,
    rank: listing.rank ?? null,
    listingTitle,
    seconds,
    outcome,
    reasons,
    conflicts,
    score,
    signals: {
      rough,
      trustedArtist,
      titleMatch,
      titleExact,
      titleFuzzy,
      aliasMatch,
      matchedAliases,
      artistMatch,
      artistInTitleOrSlug,
      creditMatch,
      matchedGuests,
      matchedProducers,
      approximateProducer: matchedProducers.some(name => !supportsCredit(name)),
      creditConflict,
      versionMatch, releaseBlocked,
      durationStatus,
      durationDelta,
    },
  };
}

// Match one recording against supplied public listing metadata from one or more queries.
// Preserves full audit log, respects prior rejected sources and abstains on weak evidence.
export function matchRecording(recording, listings = [], options = {}) {
  const {
    rejectedSources = new Set(),
    limits = DEFAULT_LIMITS,
    minAutoScore = 4,
    shortlistSize = 3,
    searchFailed = false,
    descriptionLimit = null,
  } = options;

  const identities = (options.identities ?? soundCloudIndex()).observing(listings);
  const rejected = identities.blocked(rejectedSources);
  const perQuerySeen = new Map();
  const seenSources = new Set();
  const decisions = [];

  for (const raw of listings) {
    if (!raw) continue;
    const listing = identities.listing(raw);
    const source = String(listing?.source ?? "").trim();
    if (!source || seenSources.has(source)) continue;
    seenSources.add(source);

    const platform = listing.platform ?? (source.startsWith("sc:") ? "sc" : "yt");

    if (rejected.has(source) || rejected.has(listing.scPath) || listing.identityConflict) {
      decisions.push({
        source,
        platform,
        query: listing.query ?? null,
        rank: listing.rank ?? null,
        listingTitle: listing.title ?? listing.listing ?? "",
        confidence: "rejected",
        outcome: listing.identityConflict ? "excluded" : "rejected_history",
        reasons: [listing.identityConflict ? "source_identity_conflict" : "prior_rejected_source"],
        score: 0,
        signals: null,
      });
      continue;
    }

    const screened = screenListing(recording, { ...listing, source }, { descriptionLimit });

    screened.link = identities.link(source);
    decisions.push(screened);
  }

  const tier = { high: 3, medium: 2, weak: 1 };
  const shortlisted = decisions
    .filter(d => d.outcome === "shortlisted")
    .sort((a, b) => tier[b.confidence] - tier[a.confidence] || b.score - a.score || (a.rank ?? 999) - (b.rank ?? 999) || (b.engagement ?? 0) - (a.engagement ?? 0))
    .filter(d => {
      const query = JSON.stringify([d.platform, d.query]);
      const used = perQuerySeen.get(query) ?? 0;
      if (used >= (limits[d.platform] ?? 3)) {
        d.outcome = "window_trimmed";
        d.reasons.push("exceeded_query_window");
        return false;
      }
      perQuerySeen.set(query, used + 1);
      return true;
    });
  const supplemental = decisions.filter(d => d.outcome === "supplemental");
  const excluded = decisions.filter(d => d.outcome === "excluded" || d.outcome === "rejected_history");

  let autoChoice = null;
  let abstainReason = null;
  if (searchFailed && !listings.length) {
    abstainReason = "search_failed";
  } else if (!listings.length) {
    abstainReason = "no_candidates";
  } else if (!shortlisted.length) {
    abstainReason = supplemental.length ? "only_supplemental" : "all_excluded";
  } else if (shortlisted[0].confidence !== "high" || shortlisted[0].score < minAutoScore) {
    abstainReason = "weak_evidence";
  } else {
    autoChoice = shortlisted[0];
  }

  return {
    recording: recording.recording,
    artist: recording.artist,
    title: recording.title,
    version: recording.version ?? "",
    availability: "unknown",
    duplicateListings: Math.max(0, listings.filter(l => l?.source || l?.id || l?.urn || l?.trackId).length - seenSources.size),
    autoChoice,
    abstainReason,
    shortlist: shortlisted.slice(0, shortlistSize),
    supplemental,
    excluded,
    decisions,
  };
}

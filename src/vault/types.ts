export type VaultMode = "snapshot" | "live";

export type VaultMatchTier = "verified" | "strict" | "plausible" | null;

export type VaultRecord = {
  recording: string;
  canonicalId?: string;
  trackerArtist: string;
  artist: string;
  artistAliases?: string[];
  title: string;
  aliases?: string[];
  version?: string;
  era?: string;
  guests?: string[];
  producers?: string[];
  completeness?: string;
  quality?: string;
  expectedSeconds?: number;
  releaseStatus?: string;
  releasedAs?: string;
  type?: string;
  leakDate?: string;
  hasSnapshot?: boolean;
  deepCut?: boolean;
  otherVersionAliases?: string[];
};

export type VaultListing = {
  platform: "yt" | "sc";
  source: string;
  url?: string;
  query?: string;
  rank?: number;
  title: string;
  description?: string;
  uploader?: string;
  uploaderId?: string;
  views?: string;
  publisherArtist?: string;
  genre?: string;
  tags?: string;
  seconds?: number;
  verifiedArtist?: boolean;
  available?: boolean;
  plays?: number;
  likes?: number;
};

export type VaultDecision = {
  source: string;
  platform?: string;
  listingTitle?: string;
  uploader?: string;
  uploaderId?: string;
  views?: string;
  link?: string;
  seconds?: number | null;
  confidence: "high" | "medium" | "weak" | "supplemental" | "rejected";
  outcome: string;
  score?: number;
  songIdentity?: string;
  versionIdentity?: string;
  evidence?: string[];
  reasons?: string[];
  signals?: {
    rough?: boolean;
    trustedArtist?: boolean;
    titleMatch?: boolean;
    titleExact?: boolean;
    titleFuzzy?: boolean;
    aliasMatch?: boolean;
    artistMatch?: boolean;
    artistInTitleOrSlug?: boolean;
    creditMatch?: boolean;
    creditConflict?: boolean;
    versionMatch?: boolean;
    releaseBlocked?: boolean;
    durationStatus?: string;
    durationDelta?: number | null;
  } | null;
};

export type VaultResolution = {
  status: "matched" | "unavailable" | "search_failed";
  matchTier: VaultMatchTier;
  choice: VaultDecision | null;
  baseline?: VaultDecision | null;
  rankingReason?: string;
  autoChoice?: VaultDecision | null;
  shortlist: VaultDecision[];
  decisions: VaultDecision[];
  verification: "developer" | "community" | "listener" | null;
  tags: string[];
  abstainReason: string | null;
  failures: { platform: string; query: string; reason: string }[];
  availability?: string;
  mode: VaultMode;
  resolvedAt: number;
};

export type LocalReview = {
  recording: string;
  source: string;
  verdict: "accepted" | "rejected";
  reviewerKind: "listener";
  at: number;
  note?: string;
  uploaderId?: string;
  artist?: string;
  confirmed?: boolean;
  boundId?: string;
};

export type VaultEraSummary = {
  name: string;
  count: number;
  snapshotCount: number;
};

export type VaultGroup = {
  id: string;
  artist: string;
  era?: string;
  title: string;
  variants: VaultRecord[];
};

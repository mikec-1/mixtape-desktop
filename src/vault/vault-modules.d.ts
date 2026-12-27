declare module "*vault/resolver.mjs" {
  export function indexArtists(records: any[]): (artist: string) => any[];
  export function tags(r: any, choice: any): string[];
  export function createResolver(options: {
    providers: Record<string, (query: string, signal?: AbortSignal) => Promise<any[]>>;
    reviews?: any[];
    bindings?: any[];
    listenerChoice?: (id: string) => { preferred?: string; excluded: Set<string> };
    onReview?: (review: { recording: string; source: string; verdict: "accepted" | "rejected" }) => Promise<void> | void;
    concurrency?: number;
    now?: () => number;
    positiveMs?: number;
    negativeMs?: number;
    timeoutMs?: number;
  }): {
    resolve: (r: any, opts?: { signal?: AbortSignal }) => Promise<any>;
    invalidate: (id: string) => void;
    replace: (r: any, source: string, reason?: "incorrect" | "deleted") => Promise<any>;
  };
}

declare module "*vault/match.mjs" {
  export function matchRecording(recording: any, listings?: any[], options?: any): any;
  export function planQueries(recording: any): any;
}

declare module "*vault/groups.mjs" {
  export function groupSongs(records: any[]): {
    id: string;
    artist: string;
    era?: string;
    title: string;
    variants: any[];
  }[];
}

declare module "*vault/native.mjs" {
  export function soundCloudListing(t: any): any;
  export function nativeProviders(options: {
    searchYouTube?: (query: string, observe?: (video: any) => void) => Promise<any[]>;
    scSearchTracks?: (query: string, limit?: number, observe?: (track: any) => void) => Promise<any[]>;
    onSearch?: (event: any) => void;
  }): Record<string, (query: string, signal?: AbortSignal) => Promise<any[]>>;
}

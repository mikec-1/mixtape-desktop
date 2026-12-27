import { nativeProviders } from "./native.mjs";
import { createResolver } from "./resolver.mjs";

// There is no default live provider. Enable only permitted metadata searches.
export async function mixtapeResolver({ youtube = false, soundcloud = false, onSearch, ...options } = {}) {
  const providers = nativeProviders({
    onSearch,
    searchYouTube: youtube && (await import("../src/yt.ts")).searchYouTube,
    scSearchTracks: soundcloud && (await import("../src/soundcloud.ts")).scSearchTracks,
  });
  return createResolver({...options, providers});
}

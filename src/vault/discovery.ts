import { soundCloudListing } from "../../vault/native.mjs";
import type { VaultListing } from "./types";

async function uploads(key: string, signal: AbortSignal): Promise<VaultListing[]> {
  const id = key.slice(3);
  if (key.startsWith("yt:")) {
    const { vaultChannelUploads } = await import("../yt");
    return (await vaultChannelUploads(id, signal)).map(row => ({ ...row, uploaderId: key, platform: "yt" }));
  }
  if (key.startsWith("sc:")) {
    const { vaultUserUploads } = await import("../soundcloud");
    return (await vaultUserUploads(id, signal)).map((t: any) => ({ ...soundCloudListing(t), plays: t.playback_count, platform: "sc" }));
  }
  return [];
}

// Reuse an uploader's metadata across the artist's whole catalogue. Never infer identity from display names.
export function createDiscovery(read = uploads) {
  const cache = new Map<string, { until: number; rows: Promise<VaultListing[]> }>();
  return async (key: string) => {
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.rows;
    const signal = AbortSignal.timeout(6000);
    const rows = read(key, signal).then(list => list.filter(row => row.uploaderId === key && row.title && row.source.startsWith(key.slice(0, 3))))
      .catch(() => { cache.delete(key); return []; });
    if (cache.size >= 24) cache.delete(cache.keys().next().value!);
    cache.set(key, { rows, until: Date.now() + 30 * 60_000 });
    return rows;
  };
}

export const discover = createDiscovery();

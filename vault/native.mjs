// Pass only searches cleared for this use. Observers run before display cleanup.
export function nativeProviders({ searchYouTube, scSearchTracks, onSearch }) {
  const providers = {};
  if (searchYouTube) providers.yt = async query => {
    const metadata = new Map();
    const tracks = await searchYouTube(query, v => metadata.set(v.video_id, {
      title: v.title?.toString?.() ?? String(v.title ?? ""),
      description: v.description || v.description_snippet?.toString?.() || "",
      available: v.is_upcoming || v.is_live ? false : undefined,
      uploader: v.author?.name ?? "", uploaderId: v.author?.id ? "yt:" + v.author.id : undefined,
      verifiedArtist: !!v.author?.is_verified_artist,
      seconds: v.duration?.seconds || null,
      views: v.view_count?.toString?.(),
    }));
    return tracks.map(t => ({ source: "yt:" + t.id, artists:t.artists?.map(a=>a.name), ...metadata.get(t.id) }));
  };
  if (scSearchTracks) providers.sc = async query => {
    const rows = [];
    const hits = await scSearchTracks(query, 25, t => rows.push(soundCloudListing(t)));
    const stats = new Map(hits.map(({ track, plays, likes, followers }) => [track.id, {plays, likes, followers, artists:track.artists.map(a=>a.name)}]));
    return rows.map(row => ({...row, ...stats.get(row.source)}));
  };
  if (onSearch) for (const [platform,search] of Object.entries(providers)) {
    providers[platform] = async query => {
      const start=performance.now();
      const event={platform};
      try {
        const rows=await search(query);
        event.count=rows.length;
        event.fields=Object.fromEntries(["description","uploader","publisherArtist","artists","seconds","verifiedArtist"].map(field=>
          [field,rows.filter(row=>Array.isArray(row[field]) ? row[field].length : Boolean(row[field])).length]));
        return rows;
      } catch (error) {
        event.error=error?.name ?? "Error";
        throw error;
      } finally {
        onSearch({...event,ms:performance.now()-start});
      }
    };
  }
  return providers;
}

export const soundCloudListing = t => ({
      source: "sc:" + t.id, trackId: t.id, urn: t.urn, permalink_url: t.permalink_url,
      uploaderId: t.user?.id ? "sc:" + t.user.id : undefined, title: t.title, publisherArtist:t.publisher_metadata?.artist, uploader: t.user?.username, description: t.description,
      genre: t.genre || "", tags: t.tag_list || "",
      seconds: (t.full_duration ?? t.duration) / 1000 || null, policy: t.policy,
      previewOnly: Boolean(t.full_duration && t.duration < t.full_duration - 5000),
      available: t.streamable === false || t.policy === "BLOCK" ? false : undefined,
    });

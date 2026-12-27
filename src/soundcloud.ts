import { fetch, finalUrl } from "./http";
import { t as tr } from "./i18n";
import { credits, type Track } from "./yt";
import { length } from "./deezer";

// SoundCloud through the API its own site uses (api-v2), with the client_id its scripts carry: read once a launch,
// and again when it's refused (it changes now and then). No sign-in: likes and playlists are public on a profile.
// ponytail: found by a pattern in its scripts; if SoundCloud reshapes them, the pattern in clientId is the knob.
const API = "https://api-v2.soundcloud.com";
const UA = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15" };
let client: Promise<string> | undefined;
async function clientId() {
  const html = await (await fetch("https://soundcloud.com/", { headers: UA })).text();
  // The id sits in one of the last scripts the page loads.
  for (const src of [...html.matchAll(/<script[^>]+src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map((m) => m[1]).reverse()) {
    const id = (await (await fetch(src, { headers: UA })).text()).match(/client_id[:=]\s*"?([A-Za-z0-9]{32})/)?.[1];
    if (id) return id;
  }
  throw new Error(tr("soundcloud.noAnswer"));
}
async function get(path: string, q: Record<string, string> = {}, again = true, retries = 0): Promise<any> {
  const url = new URL(path.startsWith("https://") ? path : API + path);
  for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
  url.searchParams.set("client_id", await (client ??= clientId().catch((e) => ((client = undefined), Promise.reject(e)))));
  const r = await fetch(url, { headers: UA });
  if ((r.status === 401 || r.status === 403) && again) return (client = undefined), get(path, q, false, retries);
  if ((r.status === 429 || r.status >= 500) && retries < 2) {
    const ra = Number(r.headers.get("Retry-After"));
    const waitMs = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 10_000) : 1000 * 2 ** retries;
    await new Promise((ok) => setTimeout(ok, waitMs));
    return get(path, q, again, retries + 1);
  }
  if (r.status === 404) throw new Error(tr("soundcloud.notFoundOrPrivate"));
  if (!r.ok) throw new Error(tr("soundcloud.answeredStatus", { status: r.status }));
  return r.json();
}
// Every page of a list (next_href until there's none or cap reached).
async function all(path: string, stopped = () => false): Promise<any[]> {
  const out: any[] = [];
  for (let page = await get(path, { limit: "200", linked_partitioning: "1" }), n = 0; n < 50 && !stopped(); n++) {
    out.push(...(page.collection ?? []));
    if (!page.next_href || stopped()) break;
    page = await get(page.next_href);
  }
  return out;
}

// A song as Mixtape keeps it. A label's upload says its artist and album (publisher_metadata); anyone else's is
// "Artist - Title" (or "~", as OVO writes it) in the title, or else theirs.
// A cover at 500px. Ones from before ~2012 (artworks-000…) only come in the small "large" size.
const big = (u: string) => (/artworks-000/.test(u) ? u : u.replace("-large.", "-t500x500."));
const FEAT = /(?<=\S)\s*\(?\b(?:feat\.?|ft\.|featuring)\s+([^()[\]]+?)\)?(?=\s*[([]|$)/i;
const SUBTITLE_HEAD = /^(?:part|pt\.?)\s*\d+\b|^chapter\s+\d+\b|^vol\.?\s*\d+\b/i;
export const isSoundCloud = (id: string) => id.startsWith("sc:");
// A song as SoundCloud has it now (Edit Song Info's reset).
export const scFresh = async (id: string) => scTrack(await get(`/tracks/${id.slice(3)}`));
export function scTrack(t: any): Track {
  // "Artist - Title" (or – — ~); a label's own artist wins, and its name comes off the title when the head names them.
  const m = t.publisher_metadata ?? {}, split = t.title.match(/^(.+?)\s+[-–—~]\s+(.+)$/), lc = (s: string) => s.toLowerCase().trim();
  const realSplit = split && !( !m.artist && SUBTITLE_HEAD.test(split[2]) && t.user?.username && !lc(split[1]).includes(lc(t.user.username)) );
  const [by, named]: string[] = m.artist ? [m.artist, split && (lc(split[1]).includes(lc(m.artist)) || lc(m.artist).includes(lc(split[1]))) ? split[2] : t.title] : realSplit ? [split[1], split[2]] : [t.user?.username ?? "", t.title];
  // SoundCloud's grey person stands in when there's no picture; none is better (a cover is looked up instead).
  const art = [t.artwork_url, t.user?.avatar_url].find((u) => u && !/default_avatar/.test(u));
  return {
    id: `sc:${t.id}`,
    // "Song Feat. Drake (Remix)" is Song (Remix) with Drake among its artists, as the stores write it, so lyrics and YouTube find it.
    title: named.replace(FEAT, "").trim(),
    artists: [...new Set([...credits(by), ...credits(named.match(FEAT)?.[1] ?? "")])].map((name) => ({ name })),
    album: m.album_title ?? "",
    ...(art && { thumb: big(art) }),
    duration: length(Math.round((t.full_duration ?? t.duration) / 1000)),
    ...(m.explicit && { explicit: true as const }),
    ...(m.isrc && { isrc: m.isrc }),
  };
}
// A playlist's songs past its first few come as ids only; the rest are read 50 at a time.
async function songs(ts: any[]) {
  const ids = ts.filter((t) => !t.title).map((t) => t.id), got = new Map<number, any>();
  for (let i = 0; i < ids.length; i += 50) for (const t of await get("/tracks", { ids: ids.slice(i, i + 50).join(",") })) got.set(t.id, t);
  return ts.map((t) => (t.title ? t : got.get(t.id))).filter(Boolean).map(scTrack);
}
export const playlist = async (p: any) => {
  const full = p.tracks?.length === p.track_count ? p : await get(`/playlists/${p.id}`);
  return { name: full.title as string, cover: (full.artwork_url ?? full.tracks?.[0]?.artwork_url) && big(full.artwork_url ?? full.tracks[0].artwork_url), tracks: await songs(full.tracks ?? []) };
};

export async function vaultUserUploads(id: string, signal: AbortSignal) {
  if (!/^\d+$/.test(id)) return [];
  const result = await get("/users/" + id + "/tracks", { limit: "200" });
  signal.throwIfAborted();
  return (result.collection ?? []).filter((t: any) => t.kind === "track" && String(t.user?.id) === id);
}

export type ScSearchHit = { track: Track; plays: number; likes: number; followers: number };
/** Searches public SoundCloud tracks and keeps playable full-length songs with engagement stats. */
export async function scSearchTracks(query: string, limit = 25, observe?: (track: any) => void): Promise<ScSearchHit[]> {
  const res = await get("/search/tracks", { q: query, limit: String(limit) });
  const rows: any[] = res?.collection ?? [];
  if (observe) for (const t of rows) if (t?.kind === "track") observe(t);
  return rows
    .filter((t) => {
      const ms = Number(t.full_duration ?? t.duration ?? 0);
      return (
        t?.kind === "track" &&
        t.policy !== "SNIP" &&
        t.policy !== "BLOCK" &&
        !(t.full_duration && t.duration < t.full_duration - 5000) &&
        ms >= 90_000 &&
        ms <= 15 * 60_000
      );
    })
    .map((t) => ({
      track: scTrack(t),
      plays: Number(t.playback_count ?? 0),
      likes: Number(t.likes_count ?? 0),
      followers: Number(t.user?.followers_count ?? 0),
    }));
}

// What a soundcloud.com link is: a song, a playlist or album (/sets/), or someone's profile.
export async function resolve(link: string): Promise<{ song: Track } | { name: string; cover?: string; tracks: Track[] } | { user: { id: number; name: string } } | undefined> {
  let url = link.trim().replace(/^https:\/\/m\./, "https://");
  if (/^https:\/\/on\.soundcloud\.com\//.test(url)) url = finalUrl(await fetch(url, { headers: UA })); // a share link goes to the real page
  const r = await get("/resolve", { url: url.replace(/\/(likes|tracks|sets|albums|popular-tracks|reposts)\/?$/, "").split("?")[0] });
  if (r.kind === "track") return { song: scTrack(r) };
  if (r.kind === "playlist") return playlist(r);
  if (r.kind === "user") return { user: { id: r.id, name: r.username } };
}
// Someone's liked songs, and their playlists and albums: their own and the ones they liked.
export async function profile(user: number, stopped = () => false) {
  const [likes, own, albums] = await Promise.all([all(`/users/${user}/likes`, stopped), all(`/users/${user}/playlists_without_albums`, stopped), all(`/users/${user}/albums`, stopped)]);
  return { liked: likes.flatMap((l) => (l.track ? [scTrack(l.track)] : [])), lists: [...own, ...albums, ...likes.flatMap((l) => (l.playlist ? [l.playlist] : []))] };
}

// A song's sound, straight from SoundCloud, in the shape fetchAudio gives (yt.ts). The MP3 file first, then HLS (its parts
// joined into one file); playAudio plays a sound MediaSource won't take (MP3 in WebKit) whole, once it's here. A Go+
// song is a 30-second preview here, and a blocked one has none, so both are found on YouTube instead (store.ts fetchCached).
const rank = (x: { format: { protocol: string; mime_type: string } }) => (x.format.protocol === "progressive" ? 0 : 2) + (x.format.mime_type.startsWith("audio/mpeg") ? 0 : 1);
export async function scAudio(t: Track) {
  const s = await get(`/tracks/${t.id.slice(3)}`);
  if (s.policy === "SNIP" || s.policy === "BLOCK" || (s.full_duration && s.duration < s.full_duration - 5000)) throw new Error(tr("soundcloud.previewOnly"));
  type Tc = { url: string; snipped?: boolean; format: { protocol: string; mime_type: string } };
  const can = new Audio();
  const ok: Tc[] = (s.media?.transcodings ?? []).filter((x: Tc) => !x.snipped && /^(hls|progressive)$/.test(x.format.protocol) && !/mpegurl/.test(x.format.mime_type) && can.canPlayType(x.format.mime_type)).sort((a: Tc, b: Tc) => rank(a) - rank(b));
  const pick = ok[0];
  if (!pick) throw new Error(tr("soundcloud.noPlayableStream"));
  const { url } = await get(pick.url, s.track_authorization ? { track_authorization: s.track_authorization } : {});
  const bytes = (u: string) => fetch(u, { headers: UA }).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(tr("soundcloud.streamAnsweredStatus", { status: r.status })))));
  const shape = (chunks: Promise<ArrayBuffer>[]) => ({ chunks, mime: pick.format.mime_type, duration: (s.full_duration ?? s.duration) / 1000, loudness: 0, origin: "soundcloud" as const });
  if (pick.format.protocol === "progressive") return shape([bytes(url)]);
  let at = url, list = await (await fetch(at, { headers: UA })).text();
  const variant = list.match(/#EXT-X-STREAM-INF[^\n]*\n\s*([^#\s]\S*)/)?.[1]; // a list of lists: its first one
  if (variant) (at = new URL(variant, at).href), (list = await (await fetch(at, { headers: UA })).text());
  if (/#EXT-X-KEY:METHOD=(?!NONE)/.test(list)) throw new Error(tr("soundcloud.lockedStream"));
  const abs = (u: string) => new URL(u, at).href, init = list.match(/#EXT-X-MAP:URI="([^"]+)"/)?.[1];
  // Four parts in flight at once, in order: each starts when the one four back has landed (all ~20 at once froze the app).
  const chunks: Promise<ArrayBuffer>[] = [];
  // The header (init) rides with the first part: playAudio plays once the first chunk is in, and a header alone has no sound, so it waited forever.
  const head = (l: string, i: number) => (init && !i ? Promise.all([bytes(abs(init)), bytes(abs(l))]).then(([a, b]) => new Blob([a, b]).arrayBuffer()) : bytes(abs(l)));
  for (const [i, l] of list.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).entries()) chunks.push((chunks[i - 4] ?? Promise.resolve()).catch(() => {}).then(() => head(l, i)));
  chunks.forEach((c) => c.catch(() => {})); // surfaced when playAudio awaits them
  return shape(chunks);
}

// After startup: store.ts → here → deezer.ts → store.ts is a loop, so length isn't there yet while modules load.
if (import.meta.env.DEV) setTimeout(() => {
  const a = scTrack({ id: 1, title: "Fred again.. - Delilah (pull me out of this)", duration: 240000, user: { username: "someone" }, artwork_url: "https://i1.sndcdn.com/artworks-x-large.jpg" });
  const b = scTrack({ id: 2, title: "Untitled demo", duration: 61000, user: { username: "maker" }, publisher_metadata: {} });
  console.assert(a.title === "Delilah (pull me out of this)" && a.artists[0]?.name === "Fred again.." && a.thumb?.endsWith("-t500x500.jpg") && a.duration === "4:00", "soundcloud title split");
  const c = scTrack({ id: 3, title: "Drake - 0-100", duration: 1000, publisher_metadata: { artist: "Drake" } });
  console.assert(c.title === "0-100", "soundcloud label title without its artist");
  const f = scTrack({ id: 6, title: "drake  -  0-100 (real quick) REMIX", duration: 1000, publisher_metadata: { artist: "Drake" }, user: { avatar_url: "https://a1.sndcdn.com/images/default_avatar_large.png" } });
  console.assert(f.title === "0-100 (real quick) REMIX" && !f.thumb, "soundcloud label prefix in any case, no default avatar");
  const d = scTrack({ id: 4, title: "Lil Wayne ~ She Will Feat. Drake", duration: 1000, user: { username: "octobersveryown" } });
  console.assert(d.artists.map((a) => a.name).join() === "Lil Wayne,Drake" && d.title === "She Will", "soundcloud tilde split, feat. out of the title");
  const e = scTrack({ id: 5, title: "Lil Wayne ~ She Will Feat. Drake (Rick Ross Remix)", duration: 1000 });
  console.assert(e.title === "She Will (Rick Ross Remix)" && e.artists[1]?.name === "Drake", "soundcloud feat. before a remix");
  console.assert(b.title === "Untitled demo" && b.artists[0]?.name === "maker" && b.id === "sc:2", "soundcloud uploader as artist");
});

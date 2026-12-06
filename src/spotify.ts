import { invoke } from "@tauri-apps/api/core";
import { fetch as appFetch, inApp } from "./http";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { land, mergeList, table, useAccount } from "./account";
import { addPlays, addToPlaylist, begin, follow, idb, likedAs, newPlaylist, notify, seeIt, setTwin, useLibrary, useSettings, type Play } from "./store";
import { getLang, t as tr, tc } from "./i18n";
import { bareTitle, importRows, latin, matches, pool, readLink, readSpotifyProfile, rowOf, rowsToTracks, songOf } from "./import";
import { length } from "./deezer";
import { readZipEntries } from "./zip";
import { parseSecs, searchKind, type Album, type Track } from "./yt";

// Signing in to Spotify (PKCE, back to account.rs on the one port registered with Spotify) to bring over
// your playlists, Liked Songs, albums and artists, and your recent plays into History. Spotify only tells
// apps your last 50 plays, so while you're signed in new ones are fetched at launch and every half hour,
// and with an account the server fetches them too, even while Mixtape is closed (spotify_history).
const CLIENT = "0e312a528cc34744b92021bed3f6edc9";
const PORT = 43821;
// The web build comes back to its own page instead, in a popup (main.tsx draws nothing there), and Spotify
// answers browsers directly, so no proxy.
const REDIRECT = inApp ? `http://127.0.0.1:${PORT}/callback` : `${location.origin}/spotify/callback`;
const fetch = inApp ? appFetch : globalThis.fetch;
// Asked for at sign-in: playlists, Liked Songs and albums. Followed artists and recent plays are asked for
// only when you want them (Spotify can't add to a grant, only replace it, so what's held is asked again).
const SCOPES = "playlist-read-private playlist-read-collaborative user-library-read";
export const FOLLOW = "user-follow-read", HISTORY = "user-read-recently-played";
// Whether Spotify gave this sign-in a scope. Unknown (signed in before scopes were kept) counts as yes.
export const holds = (x: string, scope = useSpotify.getState().scope) => !scope || scope.split(" ").includes(x);

// lastPlay: the newest play brought over, in ms. at: when this refresh token was handed out. linked: the
// account it's kept with. photo and id: your profile picture and username, for Linked Accounts. paused: your plays stop coming into History (Settings → Linked Accounts). scope: what Spotify allowed.
// mode: "profile" when linked via a public profile URL without OAuth; "oauth" when signed in via Spotify OAuth.
type Auth = { mode?: "profile" | "oauth"; clientId?: string; refresh?: string; scope?: string; access?: string; expires?: number; name?: string; photo?: string; id?: string; lastPlay?: number; at?: number; linked?: string; paused?: boolean };
export const useSpotify = create<Auth>()(persist(() => ({}), { name: "spotify", storage: createJSONStorage(() => idb) }));
const clientId = () => useSpotify.getState().clientId?.trim() || CLIENT;
export const setClientId = (id: string) => useSpotify.setState({ clientId: id.trim() || undefined });
export const hasSpotifyOAuth = (s = useSpotify.getState()) => !!s.refresh;
export const isSpotifyProfile = (s = useSpotify.getState()) => s.mode === "profile" && !!s.id && !s.refresh;

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

async function grant(body: Record<string, string>) {
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", body: new URLSearchParams({ client_id: clientId(), ...body }) });
  const d = await r.json().catch(() => ({}));
  // Spent: another device (or the server) refreshed it and got a newer one, kept with your account. Or
  // signed out on Spotify's side (access removed): sign out here too. Offline just fails.
  if (d.error === "invalid_grant" && body.refresh_token) {
    if (await link().then(() => useSpotify.getState().refresh !== body.refresh_token, () => false)) return grant({ ...body, refresh_token: useSpotify.getState().refresh! });
    await new Promise((r) => setTimeout(r, 600));
    if (await link().then(() => useSpotify.getState().refresh !== body.refresh_token, () => false)) return grant({ ...body, refresh_token: useSpotify.getState().refresh! });
    disconnect();
  }
  if (!r.ok) throw new Error(d.error_description ?? tr("spotify.answeredStatus", { status: r.status }));
  const fresh = d.refresh_token && d.refresh_token !== useSpotify.getState().refresh;
  useSpotify.setState((s) => ({ access: d.access_token, expires: Date.now() + d.expires_in * 1000 - 60_000, refresh: d.refresh_token ?? s.refresh, scope: d.scope ?? s.scope, ...(fresh && { at: Date.now() }) }));
  if (fresh) void link().catch(() => {});
}

export async function connect(extra: string[] = []) {
  const held = useSpotify.getState().scope?.split(" ") ?? [];
  const scope = [...new Set([...SCOPES.split(" "), ...held, ...extra])].join(" ");
  const verifier = random(), state = random();
  const popup = inApp ? undefined : openPopup();
  const challenge = b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const url = `https://accounts.spotify.com/authorize?${new URLSearchParams({ client_id: clientId(), response_type: "code", redirect_uri: REDIRECT, code_challenge_method: "S256", code_challenge: challenge, scope, state })}`;
  let back: URLSearchParams;
  if (popup) back = await cameBack(popup, url);
  else {
    await invoke("oauth_start", { port: PORT });
    try {
      await (await import("@tauri-apps/plugin-opener")).openUrl(url);
      back = new URLSearchParams(await invoke<string>("oauth_wait", { state }));
    } catch (e) {
      void invoke("oauth_cancel").catch(() => {});
      throw e;
    }
    void (await import("@tauri-apps/api/window")).getCurrentWindow().setFocus().catch(() => {});
  }
  await land("spotify/connected", async () => {
    const code = back.get("code");
    if (!code || back.get("state") !== state) throw new Error(back.get("error") === "access_denied" ? tr("spotify.denied") : tr("account.signInIncomplete"));
    await grant({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier });
  });
  // Plays from before signing in come over with the import, if you pick them.
  // Spotify lets this app's sign-in in only for the accounts listed in its dashboard; anyone else gets a 403 that says
  // "the user may not be registered". Other 403s keep Spotify's own reason, since they need a different fix.
  const me = await api("/me").catch((e: Error) => {
    if (/not be registered|not registered/i.test(e.message)) {
      disconnect();
      throw new Error(tr("spotify.notOnTesterList"));
    }
    if ((e as { status?: number }).status === 401 || (e as { status?: number }).status === 403 || /invalid/i.test(e.message)) disconnect();
    throw e;
  });
  useSpotify.setState({ mode: "oauth", ...who(me), lastPlay: Date.now(), at: Date.now() });
  void link().catch(() => {});
}
// Connect via a public Spotify profile link (no OAuth, no 5-user developer cap).
export async function connectProfile(input: string) {
  const p = await readSpotifyProfile(input);
  useSpotify.setState((s) => ({ ...(s.clientId ? { clientId: s.clientId } : {}), mode: "profile", id: p.id, name: p.name, photo: p.photo ?? "", at: Date.now() }), true);
  return p;
}
export async function profilePlaylists() {
  const id = useSpotify.getState().id;
  if (!id) throw new Error(tr("spotify.connectProfileFirst"));
  const p = await readSpotifyProfile(id);
  useSpotify.setState({ name: p.name, photo: p.photo ?? "" });
  return p.playlists;
}
// Web: opened on the click itself (later, the browser blocks it), then pointed at Spotify. Back on our own
// page, its address carries the answer.
export const openPopup = () => {
  const w = window.open("", "spotify", "popup,width=480,height=720");
  if (!w) throw new Error(tr("spotify.allowPopups"));
  return w;
};
const cameBack = (w: Window, url: string) => new Promise<URLSearchParams>((done, fail) => {
  w.location.href = url;
  const deadline = Date.now() + 600_000;
  const look = setInterval(() => {
    let at = "";
    try { at = w.location.origin === location.origin ? w.location.search : ""; } catch {}
    if (at || w.closed || Date.now() >= deadline) {
      clearInterval(look);
      try { if (!w.closed) w.close(); } catch {}
      at ? done(new URLSearchParams(at)) : fail(new Error(tr("account.signInIncomplete")));
    }
  }, 300);
});
// Who you're signed in as. whoAmI fills in the picture for a sign-in from before it was kept.
const who = (me: { display_name?: string; id?: string } & Pics) => ({ name: me.display_name, id: me.id, photo: pic(me) ?? "" });
export const whoAmI = () => api("/me").then((me) => useSpotify.setState(who(me)));
// Everywhere: it's taken off your account too.
export function disconnect() {
  const { linked, clientId: cid } = useSpotify.getState();
  if (linked && linked === useAccount.getState().user?.id) void table(`spotify_connections?user_id=eq.${linked}`, { method: "DELETE" }).catch(() => {});
  useSpotify.setState(cid ? { clientId: cid } : {}, true);
}

// Spotify follows your account, as in Mixtape: whichever device signed in (or refreshed) last keeps its
// sign-in with your account, so another device picks it up, and the server brings your plays into History
// every half hour (supabase/functions/spotify_history). Gone from the account: disconnected elsewhere.
async function link() {
  const user = useAccount.getState().user?.id;
  if (!user) return;
  const s = useSpotify.getState();
  if (s.mode === "profile" && !s.refresh) return;
  const [row] = await table<{ refresh_token: string; updated_at: string; scope?: string; history_sync?: boolean }[]>("spotify_connections?select=refresh_token,updated_at,scope,history_sync");
  if (row && row.refresh_token !== s.refresh && (!s.refresh || Date.parse(row.updated_at) > (s.at ?? 0))) {
    useSpotify.setState({ refresh: row.refresh_token, scope: row.scope, ...(row.history_sync !== undefined && { paused: !row.history_sync }), access: undefined, expires: 0, at: Date.parse(row.updated_at), linked: user });
    if (!s.refresh) useSpotify.setState(who(await api("/me")));
  } else if (!row && s.linked === user) disconnect();
  else if (s.refresh && row?.refresh_token !== s.refresh) {
    await table("spotify_connections", { method: "POST", headers: { prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id: user, refresh_token: s.refresh, scope: s.scope ?? `${SCOPES} ${FOLLOW} ${HISTORY}`, history_sync: !s.paused, updated_at: new Date(s.at ?? Date.now()).toISOString() }) });
    useSpotify.setState({ linked: user });
  } else if (s.refresh && s.linked !== user) useSpotify.setState({ linked: user });
}

// One refresh at a time: Spotify may hand back a new refresh token, and the old one stops working.
let refreshing: Promise<void> | undefined;
// Spotify said slow down: every Spotify call (import, history sync) waits until then together, and it's
// said once. A wait over 10 minutes fails instead, so an import doesn't hang for hours.
let until = 0;
const clock = (t: number) => new Date(t).toLocaleTimeString(getLang(), { hour: "2-digit", minute: "2-digit" });
async function api(path: string, send?: { method: string; body?: unknown }, tries = 0): Promise<any> {
  const { refresh, expires = 0 } = useSpotify.getState();
  if (!refresh) throw new Error(tr("spotify.signInFirst"));
  if (until > Date.now()) {
    if (until - Date.now() > 600_000) {
      const at = clock(until);
      throw Object.assign(new Error(tr("spotify.waitUntil", { time: at })), { retryAt: at });
    }
    await new Promise((ok) => setTimeout(ok, until - Date.now()));
  }
  if (Date.now() > expires) await (refreshing ??= grant({ grant_type: "refresh_token", refresh_token: refresh }).finally(() => (refreshing = undefined)));
  const r = await fetch(path.startsWith("https:") ? path : `https://api.spotify.com/v1${path}`, { method: send?.method, body: send?.body === undefined ? undefined : JSON.stringify(send.body), headers: { Authorization: `Bearer ${useSpotify.getState().access}`, ...(send?.body !== undefined && { "Content-Type": "application/json" }) } });
  if (r.status === 429) {
    if (tries >= 4) throw new Error(tr("spotify.rateLimitExceeded"));
    const raw = Number(r.headers.get("Retry-After")), waitMs = (Number.isFinite(raw) && raw > 0 ? raw : 2) * 1000;
    const was = until > Date.now();
    until = Math.max(until, Date.now() + waitMs);
    if (until - Date.now() > 600_000) {
      const at = clock(until);
      throw Object.assign(new Error(tr("spotify.waitUntil", { time: at })), { retryAt: at });
    }
    if (!was) notify({ text: tr("spotify.askedToWait"), detail: tr("spotify.tryingAgainAt", { time: clock(until) }) });
    return api(path, send, tries + 1);
  }
  if (r.status === 401 && tries === 0) {
    useSpotify.setState({ expires: 0 });
    return api(path, send, 1);
  }
  const d = await r.json().catch(() => undefined);
  if (!r.ok) throw Object.assign(new Error(d?.error?.message ?? tr("spotify.answeredStatus", { status: r.status })), { status: r.status });
  return d;
}
// Every page of a list, six at a time; key: where the list sits in the answer (followed artists come under
// "artists", and page by cursor, so one after another).
async function all<T>(path: string, key?: string) {
  const list = (d: any) => (key ? d[key] : d);
  const first = list(await api(path)), out: T[] = first.items;
  if (first.next?.includes("offset=")) {
    const offsets = Array.from({ length: Math.ceil(first.total / first.limit) - 1 }, (_, i) => (i + 1) * first.limit);
    out.push(...(await pool(offsets, (o) => api(first.next.replace(/offset=\d+/, `offset=${o}`)).then((d) => list(d).items as T[]), () => {})).flat());
  } else for (let next = first.next; next; ) {
    const page = list(await api(next));
    out.push(...page.items), (next = page.next);
  }
  return out.filter(Boolean);
}

type Pics = { images?: { url: string }[] | null };
const pic = (x?: Pics) => x?.images?.[0]?.url;
type SpTrack = { id: string | null; uri: string; name: string; type?: string; explicit?: boolean; artists: { name: string }[]; album?: { name: string } & Pics; duration_ms: number; external_ids?: { isrc?: string } };
// A song as Spotify has it, so a whole library comes over at once. Like Mixtape, it's found on YouTube the
// first time it's played (deezer.ts youtubeId). A file on Spotify has no id, only its uri.
const track = (t: SpTrack): Track => ({
  id: `sp:${t.id ?? t.uri}`,
  title: t.name,
  artists: t.artists.map((a) => ({ name: a.name })),
  album: t.album?.name ?? "",
  thumb: pic(t.album),
  duration: length(Math.round(t.duration_ms / 1000)),
  ...(t.explicit && { explicit: true as const }),
  ...(t.external_ids?.isrc && { isrc: t.external_ids.isrc }),
  ...(t.uri.startsWith("spotify:local:") && { local: true as const }),
});
// Every song of a playlist you own or collaborate on (Spotify's March 2026 rules: /tracks is gone, and /items
// refuses anyone else's). Needs you signed in; anyone else's comes from its page, the first 100.
type Entry = { item?: SpTrack | null; track?: SpTrack | null };
const songsOf = (id: string) => all<Entry>(`/playlists/${id}/items?limit=100`).then((es) => es.flatMap((e) => (real(e.item ?? e.track) ? [track((e.item ?? e.track)!)] : [])));
export const wholePlaylist = (id: string) => (useSpotify.getState().refresh ? songsOf(id).catch(() => undefined) : Promise.resolve(undefined));
export async function wholePlaylistMeta(id: string) {
  if (!useSpotify.getState().refresh) return undefined;
  try {
    const [meta, tracks] = await Promise.all([api(`/playlists/${id}?fields=name,images`), songsOf(id)]);
    return { name: (meta?.name as string) || undefined, cover: pic(meta ?? {}), tracks };
  } catch { return undefined; }
}
// Spotify blanks a song it no longer has: no name, artist or length, only its cover. Those stay behind.
const real = (t?: SpTrack | null): t is SpTrack => t?.type === "track" && !!t.name;
const squash = (s: string) => latin(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export type SpPlaylist = { id: string; name: string; images?: { url: string }[] | null; items?: { total: number }; tracks?: { total: number }; owner?: { id: string; display_name?: string } };
// What there is to bring over, for the sheet to list.
export async function contents() {
  const [playlists, liked, albums, artists] = await Promise.all([all<SpPlaylist>("/me/playlists?limit=50"), api("/me/tracks?limit=1"), api("/me/albums?limit=1"), holds(FOLLOW) ? api("/me/following?type=artist&limit=1") : undefined]);
  return { playlists, liked: liked.total as number, albums: albums.total as number, artists: artists?.artists.total as number | undefined };
}

// The last 50 plays (or those since after), put in History.
async function recent(after?: number) {
  const items: { track: SpTrack; played_at: string }[] = (await api(`/me/player/recently-played?limit=50${after ? `&after=${after}` : ""}`)).items.filter((p: { track?: SpTrack }) => real(p.track));
  const plays = items.map((p) => ({ t: track(p.track), at: Date.parse(p.played_at) }));
  await addPlays(plays);
  if (plays.length) useSpotify.setState((s) => ({ lastPlay: Math.max(s.lastPlay ?? 0, ...plays.map((p) => p.at)) }));
  return plays;
}
// The plays the server kept since the newest one here (it may have caught more than Spotify's last 50
// while Mixtape was closed), then Spotify's latest.
async function fromAccount(after = 0) {
  const rows = await table<{ played_at: string; track: SpTrack }[]>(`spotify_plays?select=played_at,track&played_at=gt.${encodeURIComponent(new Date(after).toISOString())}&order=played_at`);
  const plays = rows.filter((r) => r.track?.name).map((r) => ({ t: track(r.track), at: Date.parse(r.played_at) }));
  await addPlays(plays);
  if (plays.length) useSpotify.setState((s) => ({ lastPlay: Math.max(s.lastPlay ?? 0, ...plays.map((p) => p.at)) }));
}
// Turned back on: only plays from now on, so the paused ones stay out. The first time, Spotify asks for your plays.
export const syncPlays = async (on: boolean) => {
  if (on && !holds(HISTORY)) await connect([HISTORY]);
  useSpotify.setState({ paused: !on, ...(on && { lastPlay: Date.now() }) });
  const { linked } = useSpotify.getState();
  if (linked && linked === useAccount.getState().user?.id) void table(`spotify_connections?user_id=eq.${linked}`, { method: "PATCH", body: JSON.stringify({ history_sync: on }) }).catch(() => {});
};
const syncRecent = async () => {
  if (useAccount.getState().user) await link().catch(() => {});
  if (!useSpotify.getState().refresh || useSpotify.getState().paused || !holds(HISTORY)) return;
  if (useSpotify.getState().linked) await fromAccount(useSpotify.getState().lastPlay).catch(() => {});
  await recent(useSpotify.getState().lastPlay).catch(() => {});
};
if (typeof window !== "undefined") {
  const sync = () => void syncRecent().then(() => syncLinked().catch(() => {}));
  setTimeout(() => (sync(), setInterval(sync, 30 * 60_000)), 15_000);
  useAccount.subscribe((a, was) => a.user?.id !== was.user?.id && a.user && void syncRecent());
}

// Artists and albums by their exact name on YouTube Music; ones it doesn't have are left out.
const findArtists = (names: string[], each: (done: number) => unknown, stopped: () => boolean) =>
  pool(names, async (n) => (await searchKind(n, "artist").catch(() => [])).find((x) => squash(x.name) === squash(n)), each, stopped).then((f) => f.filter((a) => !!a));
const findAlbums = (albums: { name: string; by: string; at?: number }[], each: (done: number) => unknown, stopped: () => boolean) =>
  pool(albums, async (a) => {
    const hit = (await searchKind(`${a.name} ${a.by}`, "album").catch(() => [])).find((x) => squash(bareTitle(x.title)) === squash(bareTitle(a.name)) && squash(x.by ?? "").includes(squash(a.by)));
    return hit && { ...hit, ...(a.at && { at: a.at }) };
  }, each, stopped).then((f): Album[] => f.filter((a) => !!a));
const save = (got: Album[]) => useLibrary.setState((s) => ({ saved: [...got.filter((a) => !s.saved.some((x) => x.id === a.id)), ...s.saved] }));

// Your whole library from Spotify's own data download (Account → Privacy → Download your data), with no
// sign-in: Playlist1.json and on (every playlist, every song), YourLibrary.json (liked songs, saved albums,
// followed artists), and both Extended (Streaming_History_Audio_*.json) and standard (StreamingHistory_music_*.json)
// play history (plays under 30 s don't count, as on Spotify). Works from raw JSON files or a .zip archive directly.
type Stream = {
  ts?: string;
  ms_played?: number;
  master_metadata_track_name?: string | null;
  master_metadata_album_artist_name?: string | null;
  master_metadata_album_album_name?: string | null;
  spotify_track_uri?: string | null;
  endTime?: string;
  artistName?: string;
  trackName?: string;
  msPlayed?: number;
};
type DataSong = { trackName?: string; artistName?: string; albumName?: string; trackUri?: string };
type DataFile = {
  playlists?: { name: string; items?: { track?: DataSong | null }[] }[];
  tracks?: { track: string; artist: string; album?: string; uri?: string }[];
  albums?: { album: string; artist: string }[];
  artists?: { name: string }[];
};
const row = (title: string, artist: string, album?: string, uri?: string) => ({ title, artist, album: album || undefined, ...(uri?.startsWith("spotify:track:") && { id: `sp:${uri.slice(14)}` }) });
const streamPlay = (p: Stream): Play | undefined => {
  if (typeof p.ms_played === "number" && p.ms_played >= 30_000 && p.master_metadata_track_name && p.master_metadata_album_artist_name && p.spotify_track_uri?.startsWith("spotify:track:") && p.ts) {
    const at = Date.parse(p.ts);
    if (Number.isFinite(at)) return { t: { id: `sp:${p.spotify_track_uri.slice(14)}`, title: p.master_metadata_track_name, artists: [{ name: p.master_metadata_album_artist_name }], album: p.master_metadata_album_album_name ?? "" }, at };
  }
  if (typeof p.msPlayed === "number" && p.msPlayed >= 30_000 && p.trackName && p.artistName && p.endTime) {
    const iso = p.endTime.trim().replace(" ", "T") + (/[Zz]|[+-]\d\d:?\d\d$/.test(p.endTime.trim()) ? "" : "Z");
    const at = Date.parse(iso);
    if (Number.isFinite(at)) return { t: { id: `csv:${squash(p.trackName)}:${squash(p.artistName)}`, title: p.trackName, artists: [{ name: p.artistName }], album: "" }, at };
  }
};
export function readSpotifyData(files: (DataFile | Stream[])[]) {
  const plays = files.filter((f) => Array.isArray(f)).flat().flatMap((p) => { const hit = streamPlay(p); return hit ? [hit] : []; });
  files = files.filter((f) => !Array.isArray(f));
  const lists = (files as DataFile[]).flatMap((f) => f.playlists ?? []).map((p) => ({ name: p.name, rows: (p.items ?? []).flatMap(({ track: t }) => (t?.trackName && t.artistName ? [row(t.trackName, t.artistName, t.albumName, t.trackUri)] : [])) })).filter((p) => p.rows.length);
  const lib = (files as DataFile[]).find((f) => f.tracks || f.albums || f.artists);
  return { plays, lists, liked: (lib?.tracks ?? []).map((t) => row(t.track, t.artist, t.album, t.uri)), albums: lib?.albums ?? [], artists: (lib?.artists ?? []).map((a) => a.name) };
}
if (import.meta.env.DEV) console.assert((({ plays, lists, liked, albums, artists }) => lists.length === 1 && lists[0].rows.length === 1 && lists[0].rows[0].id === "sp:4uLU6hMCjMI75M1A2tKUQC" && liked[0].title === "B" && albums.length === 1 && artists[0] === "C" && plays.length === 1 && plays[0].t.id === "sp:4uLU6hMCjMI75M1A2tKUQC")(readSpotifyData([[{ ts: "2024-01-01T00:00:00Z", ms_played: 40_000, master_metadata_track_name: "A", master_metadata_album_artist_name: "X", spotify_track_uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC" }, { ts: "2024-01-01T00:01:00Z", ms_played: 5_000, master_metadata_track_name: "A", master_metadata_album_artist_name: "X", spotify_track_uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC" }], { playlists: [{ name: "P", items: [{ track: { trackName: "A", artistName: "X", trackUri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC" } }, { track: null }] }, { name: "Empty", items: [] }] }, { tracks: [{ track: "B", artist: "Y" }], albums: [{ album: "Al", artist: "Z" }], artists: [{ name: "C" }] }])), "readSpotifyData");
export async function importSpotifyData(paths: (string | File)[]) {
  const files: (DataFile | Stream[])[] = [];
  for (const p of paths) {
    const name = typeof p === "string" ? p : p.name;
    if (/\.zip$/i.test(name)) {
      await (typeof p === "string" ? invoke<ArrayBuffer>("read_zip_bytes", { path: p }) : p.arrayBuffer())
        .then((buf) => readZipEntries(buf, /\.json$/i))
        .then(async (entries) => {
          for (const e of entries) await e.text().then((t) => files.push(JSON.parse(t)), () => {});
        }, () => {});
    } else {
      await (typeof p === "string" ? invoke<string>("read_text", { path: p }) : p.text()).then((t) => files.push(JSON.parse(t)), () => {});
    }
  }
  const { plays, lists, liked, albums, artists } = readSpotifyData(files);
  if (!plays.length && !lists.length && !liked.length && !albums.length && !artists.length) return void notify({ text: tr("import.nothingToImport"), detail: tr("spotify.dataNothingDetail") });
  const brought: string[] = [], run = begin("Spotify Data");
  if (plays.length && useSettings.getState().history) await addPlays(plays), brought.push(tc("play", plays.length));
  if (liked.length) importRows("Liked Songs", liked, undefined, true), brought.push(tc("likedSong", liked.length));
  for (const l of lists) importRows(l.name, l.rows);
  if (lists.length) brought.push(tc("playlist", lists.length));
  await bringOver("Spotify", albums.map((a) => ({ name: a.album, by: a.artist })), artists, brought, run);
  return true;
}
// Followed artists and saved albums, found by name on YouTube Music, then one toast for all that came over.
// Cancel takes back the whole run, songs and playlists too.
export async function bringOver(from: string, albums: { name: string; by: string }[], artists: string[], brought: string[], run: ReturnType<typeof begin>) {
  let stopped = false;
  const step = (text: string, of: number) => (done: number) => notify({ text, detail: tr("common.ofCount", { done, total: of }), sticky: true, action: { label: tr("common.cancel"), run: () => (stopped = true) } });
  if (artists.length) {
    const got = await findArtists(artists, step(tr("spotify.importingArtists"), artists.length), () => stopped);
    follow(got), brought.push(tc("artist", got.length));
  }
  if (albums.length && !stopped) {
    const got = await findAlbums(albums, step(tr("spotify.importingAlbums"), albums.length), () => stopped);
    save(got), brought.push(tc("album", got.length));
  }
  if (stopped) return run.back(), notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") });
  run.done(`${from} Library`), notify({ text: tr("spotify.importedFrom", { from }), detail: brought.join(", "), action: seeIt({ name: "library" }) });
}

export const pickSpotifyData = () => invoke<string[]>("pick_text_files", { title: tr("spotify.pickDataTitle"), filterName: tr("spotify.pickDataFilter"), extensions: ["json", "zip"], multiple: true }).then((ps) => !!ps?.length && importSpotifyData(ps).then((ok) => !!ok), () => false); // true once something came in

export async function importPublicPlaylists(playlists: SpPlaylist[]): Promise<"done" | "cancelled" | "failed"> {
  let stopped = false, first: string | undefined;
  const say = (text: string, thumb?: string) => ((first ??= thumb), !stopped && notify({ text, sticky: true, thumb, action: { label: tr("common.cancel"), run: () => (stopped = true) } }));
  const run = begin("Spotify");
  let count = 0;
  try {
    for (const p of playlists) {
      if (stopped) break;
      say(tr("spotify.importingName", { name: p.name }), pic(p));
      const l = await readLink(`https://open.spotify.com/playlist/${p.id}`).catch(() => undefined);
      const songs = l && "tracks" in l ? l.tracks : l && "rows" in l ? rowsToTracks(l.rows) : [];
      if (!songs.length) continue;
      count++;
      const had = useLibrary.getState().playlists.find((x) => !x.saved && (x.spotify?.id === p.id || x.name === p.name));
      if (had) {
        const have = new Set(had.tracks.map(songOf)), fresh = songs.filter((t) => !have.has(songOf(t)));
        if (fresh.length) addToPlaylist(had.id, fresh);
        if (!had.spotify) setTwin(had.id, { spotify: { id: p.id, pull: true, base: songs.map(songOf) } });
      } else setTwin(newPlaylist(songs, undefined, p.name, pic(p)), { spotify: { id: p.id, pull: true, base: songs.map(songOf) } });
    }
    if (stopped) return run.back(), notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") }), "cancelled";
    run.done(playlists.length === 1 ? playlists[0].name : "Spotify Playlists");
    notify({ text: tr("spotify.imported"), detail: count ? tc("playlist", count) : tr("spotify.noPlayableSongs"), thumb: first, action: count ? seeIt({ name: "library" }) : undefined });
    return "done";
  } catch (e) {
    run.done("Spotify Playlists");
    notify({ text: tr("spotify.couldntImport"), detail: String(e instanceof Error ? e.message : e) });
    return "failed";
  }
}

export type Pick = { playlists: SpPlaylist[]; liked: boolean; albums: boolean; artists: boolean; recent: boolean };
export async function importSpotify(pick: Pick): Promise<"done" | "cancelled" | "failed"> {
  // Each step shows the cover of the first thing in it, and the last toast the first one shown.
  let stopped = false, shown = 0, first: string | undefined;
  const say = (text: string, thumb?: string) => ((first ??= thumb), !stopped && notify({ text, sticky: true, thumb, action: { label: tr("common.cancel"), run: () => (stopped = true) } }));
  const step = (text: string, of: number, thumb?: string) => (first ??= thumb, (done: number) =>
    Date.now() - shown > 250 && !stopped && ((shown = Date.now()), notify({ text, detail: tr("common.ofCount", { done, total: of }), sticky: true, thumb, action: { label: tr("common.cancel"), run: () => (stopped = true) } })));
  const brought: string[] = [], run = begin("Spotify");
  try {
    // Songs first, since they come over as they are; then artists and albums, which are looked up.
    if (pick.recent && !stopped) {
      say(tr("import.importingRecent"));
      const plays = await recent();
      (first ??= plays[0]?.t.thumb), brought.push(tc("play", plays.length));
    }
    if (pick.liked && !stopped) {
      say(tr("import.importingLiked"));
      const liked = (await all<{ added_at: string; track: SpTrack }>("/me/tracks?limit=50")).filter((s) => real(s.track)).map((s) => ({ ...track(s.track), at: Date.parse(s.added_at) }));
      useLibrary.setState((s) => ({ liked: [...liked.filter((t) => !likedAs(t, s.liked)), ...s.liked] }));
      (first ??= liked[0]?.thumb), brought.push(tc("likedSong", liked.length));
    }
    // A playlist neither address will read comes from its page (the first 100 songs), matched like a CSV.
    for (const p of pick.playlists) {
      if (stopped) break;
      say(tr("spotify.importingName", { name: p.name }), pic(p));
      const songs = await songsOf(p.id).catch(() => undefined);
      const had = useLibrary.getState().playlists.find((x) => !x.saved && (x.spotify?.id === p.id || x.name === p.name));
      // Yours or one you collaborate on: it stays linked, so what's added there later comes here too.
      if (songs) {
        if (had) {
          const have = new Set(had.tracks.map(songOf)), fresh = songs.filter((t) => !have.has(songOf(t)));
          if (fresh.length) addToPlaylist(had.id, fresh);
          if (!had.spotify) setTwin(had.id, { spotify: { id: p.id, pull: true, base: songs.map(songOf) } });
        } else if (songs.length) setTwin(newPlaylist(songs, undefined, p.name, pic(p)), { spotify: { id: p.id, pull: true, base: songs.map(songOf) } });
      } else {
        const l = await readLink(`https://open.spotify.com/playlist/${p.id}`).catch(() => undefined);
        if (l && "tracks" in l && l.tracks.length) {
          if (had) {
            const have = new Set(had.tracks.map(songOf)), fresh = l.tracks.filter((t) => !have.has(songOf(t)));
            if (fresh.length) addToPlaylist(had.id, fresh);
          } else newPlaylist(l.tracks, undefined, p.name, pic(p));
        } else if (l && "rows" in l && l.rows.length) importRows(p.name, l.rows, pic(p));
      }
    }
    if (pick.playlists.length && !stopped) brought.push(tc("playlist", pick.playlists.length));
    if (pick.artists && !stopped) {
      const artists = await all<{ name: string } & Pics>("/me/following?type=artist&limit=50", "artists");
      const each = step(tr("spotify.importingArtists"), artists.length, pic(artists[0]));
      each(0);
      const got = await findArtists(artists.map((a) => a.name), each, () => stopped);
      follow(got), brought.push(tc("artist", got.length));
    }
    if (pick.albums && !stopped) {
      const albums = (await all<{ added_at: string; album: { name: string; artists: { name: string }[] } & Pics }>("/me/albums?limit=50")).map((s) => ({ ...s.album, at: Date.parse(s.added_at) }));
      const each = step(tr("spotify.importingAlbums"), albums.length, pic(albums[0]));
      each(0);
      const got = await findAlbums(albums.map((a) => ({ name: a.name, by: a.artists[0]?.name ?? "", at: a.at })), each, () => stopped);
      save(got), brought.push(tc("album", got.length));
    }
    if (stopped) return run.back(), notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") }), "cancelled";
    run.done(pick.playlists.length === 1 && !pick.liked && !pick.albums && !pick.artists ? pick.playlists[0].name : "Spotify Library");
    notify({ text: tr("spotify.imported"), detail: brought.join(", ") || undefined, thumb: first, action: brought.length ? seeIt({ name: "library" }) : undefined });
    return "done";
  } catch (e) {
    run.done("Spotify Library"); // what came before it failed stays, and can be undone
    notify({ text: tr("spotify.couldntImport"), detail: String(e instanceof Error ? e.message : e) });
    return "failed";
  }
}

// Sending to Spotify (Mixtape §15): every song is looked up first and you review the plan. It only ever makes
// one new playlist or adds to your Liked Songs; nothing on Spotify is changed or deleted. Asked for the first
// time you send something, never at sign-in. An unknown grant (from before scopes were kept) asks again.
export const WRITE = "playlist-modify-private user-library-modify";
export const canWrite = () => { const s = useSpotify.getState().scope; return !!s && WRITE.split(" ").every((x) => holds(x, s)); };
// hits: what passed the identity rules, closest length first; the first is sent. sure: lengths within 3 s.
// No hits: not on Spotify. A song that came from Spotify is itself (a file on Spotify has only a uri, so it's looked up).
export type Match = { t: Track; hits: Track[]; sure: boolean };
export const uri = (t: Track) => `spotify:track:${t.id.slice(3)}`;
const missCache = new Set<string>();
async function lookUp(t: Track): Promise<Match> {
  if (t.id.startsWith("sp:") && !t.id.startsWith("sp:spotify:")) return { t, hits: [t], sure: true };
  const row = rowOf(t), off = (c: Track) => Math.abs((parseSecs(c.duration) ?? 0) - (row.secs ?? 0));
  const ask = (q: string) => api(`/search?type=track&limit=10&q=${encodeURIComponent(q)}`).then((d) => ((d.tracks?.items ?? []) as SpTrack[]).filter(real).map(track).filter((c) => matches(row, c)));
  let hits = t.isrc ? await ask(`isrc:${t.isrc}`).catch(() => []) : [];
  if (!hits.length) hits = await ask(`track:${bareTitle(t.title)} artist:${t.artists[0]?.name ?? ""}`);
  if (!hits.length) hits = await ask(`${bareTitle(t.title)} ${t.artists[0]?.name ?? ""}`);
  hits.sort((a, b) => off(a) - off(b));
  return { t, hits: [...new Map(hits.map((h) => [h.id, h])).values()], sure: !!hits[0] && row.secs !== undefined && off(hits[0]) <= 3 };
}
export const plan = (ts: Track[], each: (done: number) => unknown) => pool(ts, lookUp, each);
// Your likes Spotify doesn't have yet: the same song, or one whose match is already saved there, is left out.
export async function missingLikes(liked: Track[], each: (done: number) => unknown) {
  const have = await all<{ track: SpTrack }>("/me/tracks?limit=50").then((s) => s.filter((x) => real(x.track)).map((x) => track(x.track)));
  const ids = new Set(have.map((t) => t.id)), keys = new Set(have.map(songOf));
  const p = await plan(liked.filter((t) => !ids.has(t.id) && !keys.has(songOf(t))), each);
  return p.filter((m) => !m.hits[0] || !ids.has(m.hits[0].id));
}
// The new playlist (private), filled 100 at a time; its link on Spotify back. It stays linked to the one here,
// with syncing off until you turn it on (its ⋯ menu), since what you left out would be sent then.
export async function sendPlaylist(from: string, name: string, songs: Track[]) {
  const p = await api("/me/playlists", { method: "POST", body: { name, public: false } });
  await add(p.id, songs.map(uri));
  setTwin(from, { spotify: { id: p.id, base: songs.map(songOf) } });
  return p.external_urls?.spotify as string | undefined;
}
const add = async (id: string, uris: string[]) => { for (let i = 0; i < uris.length; i += 100) await api(`/playlists/${id}/items`, { method: "POST", body: { uris: uris.slice(i, i + 100) } }); };

// Linked playlists, at launch and every half hour: both sides merged three ways since the last sync (what
// either added stays, what either took out goes). Pull takes the result here; push sends it there, songs from
// elsewhere looked up first (one Spotify doesn't have stays here only).
// ponytail: a song Spotify doesn't have is searched again each sync; remember misses if that gets slow.
export async function syncLinked(only?: string) {
  const oauth = !!useSpotify.getState().refresh;
  for (const { id } of useLibrary.getState().playlists.filter((p) => p.spotify && (p.spotify.pull || (p.spotify.push && oauth)) && (!only || p.id === only))) {
    const spId = useLibrary.getState().playlists.find((p) => p.id === id)!.spotify!.id;
    const there = oauth
      ? await songsOf(spId).catch(() => undefined)
      : await readLink(`https://open.spotify.com/playlist/${spId}`).then((l) => (l && "tracks" in l ? l.tracks : l && "rows" in l ? rowsToTracks(l.rows) : undefined), () => undefined);
    const p = useLibrary.getState().playlists.find((p) => p.id === id); // as it is now, after the wait
    if (!there || !p?.spotify) continue;
    const l = p.spotify, key = (x: Track | string) => (typeof x === "string" ? x : songOf(x));
    const merged = l.pull ? (mergeList<Track | string>(l.base, p.tracks, there, true, key) as Track[]) : p.tracks; // base's keys never come out
    let now = there, pushOk = true;
    if (oauth && l.push && canWrite()) {
      const want = new Set(merged.map(songOf)), had = new Set(there.map(songOf)), baseSet = new Set(l.base);
      const gone = there.filter((t) => !want.has(songOf(t)) && (l.pull || baseSet.has(songOf(t))) && !t.id.startsWith("sp:spotify:"));
      const missing = merged.filter((t) => !had.has(songOf(t)) && !missCache.has(songOf(t)));
      const planned = missing.length ? await plan(missing, () => {}).catch(() => ((pushOk = false), [])) : [];
      for (const m of planned) if (!m.hits.length) missCache.add(songOf(m.t));
      const found = planned.flatMap((m) => m.hits.slice(0, 1));
      const goneUris = [...new Set(gone.map(uri))];
      for (let i = 0; i < goneUris.length; i += 100) await api(`/playlists/${l.id}/items`, { method: "DELETE", body: { items: goneUris.slice(i, i + 100).map((u) => ({ uri: u })) } }).catch(() => (pushOk = false));
      if (found.length) await add(l.id, found.map(uri)).catch(() => (pushOk = false));
      const goneKeys = new Set(gone.map(songOf));
      now = [...there.filter((t) => !goneKeys.has(songOf(t))), ...found];
      if (!l.pull) {
        const tracked = new Set([...want, ...baseSet]);
        now = now.filter((t) => tracked.has(songOf(t)));
      }
    }
    const changed = l.pull && merged.map(songOf).join() !== p.tracks.map(songOf).join();
    if (pushOk || changed) setTwin(id, { ...(pushOk && { spotify: { ...l, base: now.map(songOf) } }), ...(changed && { tracks: merged }) });
  }
}
// Into your Liked Songs, 40 at a time (Spotify's 2026 /me/library takes uris, comma-separated).
export async function sendLikes(uris: string[]) {
  for (let i = 0; i < uris.length; i += 40) await api(`/me/library?uris=${encodeURIComponent(uris.slice(i, i + 40).join(","))}`, { method: "PUT" });
}

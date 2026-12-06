import { fetch, inApp, web, webHeaders } from "./http";
import { md5 } from "js-md5";
import { addPlays, begin, idbGet, idbPut, notify, seeIt, usePrivate, useSettings, type Play } from "./store";
import { t as tr, tc } from "./i18n";
import type { Track } from "./yt";
import type { CsvTrack } from "./import";

// Sends what you play to Last.fm and ListenBrainz, and shows it on Discord. Scrobbles that fail (offline)
// wait in IndexedDB and go with the next one that gets through.
const KEY = import.meta.env.VITE_LASTFM_KEY || "";
const SECRET = import.meta.env.VITE_LASTFM_SECRET || "";
const LASTFM = "https://ws.audioscrobbler.com/2.0/";
const proxyLastfm = !SECRET && !!import.meta.env.VITE_SUPABASE_URL;
const canLastfm = !!(KEY && SECRET) || proxyLastfm;

const by = (t: Track) => t.artists.map((a) => a.name).join(", ") || "Unknown Artist";

// Last.fm signs every call: the params sorted and run together, then the secret, md5'd (or via the web function when no client secret is bundled).
function signed(params: Record<string, string>) {
  const sig = md5(Object.keys(params).sort().map((k) => k + params[k]).join("") + SECRET);
  return new URLSearchParams({ ...params, api_key: KEY, api_sig: sig, format: "json" });
}
async function lastfm(params: Record<string, string>, post = true) {
  const bearer = proxyLastfm ? await import("./account").then((a) => a.token()).catch(() => undefined) : undefined;
  const r = proxyLastfm
    ? await globalThis.fetch(`${web}?lastfm=1`, { method: "POST", headers: { ...webHeaders(bearer), "Content-Type": "application/json" }, body: JSON.stringify({ params, post }) })
    : await (post ? fetch(LASTFM, { method: "POST", body: signed({ ...params, api_key: KEY }) }) : fetch(`${LASTFM}?${signed({ ...params, api_key: KEY })}`));
  const data = await r.json();
  if (!r.ok || data.error) throw Object.assign(new Error(data.message || `Last.fm: ${r.status}`), { code: data.error });
  return data;
}

// Sign-in: Last.fm's desktop flow. Start opens its page in the browser; finish is asked every few seconds
// until you allow it there (false while Last.fm still says the token isn't allowed, error 14).
export async function lastfmAuthStart() {
  if (!canLastfm) throw new Error(tr("scrobble.lastfmNotSetup"));
  // Web: a tab opened on the click itself, or the browser blocks it.
  const tab = inApp ? undefined : window.open("", "_blank");
  if (!inApp && !tab) throw new Error(tr("scrobble.lastfmPopupBlocked"));
  if (tab) tab.opener = null;
  const { token, api_key } = await lastfm({ method: "auth.getToken" }, false).catch((e) => (tab?.close(), Promise.reject(e)));
  const url = `https://www.last.fm/api/auth?api_key=${api_key ?? KEY}&token=${token}`;
  if (tab) tab.location.href = url;
  else await (await import("@tauri-apps/plugin-opener")).openUrl(url);
  return token as string;
}
export async function lastfmAuthFinish(token: string) {
  const got = await lastfm({ method: "auth.getSession", token }, false).catch((e) => (e.code === 14 ? null : Promise.reject(e)));
  if (!got) return false;
  const { session } = got;
  useSettings.setState({ lastfmSessionKey: session.key, lastfmUsername: session.name });
  notify({ text: tr("scrobble.lastfmConnected", { name: session.name }) });
  return true;
}
export function lastfmSignOut() {
  useSettings.setState({ lastfmSessionKey: "", lastfmUsername: "" });
}

type Listen = { track: Track; at: number; secs?: number }; // at: when it started, in ms
const toLastfm = ({ track, at, secs }: Listen) => ({
  artist: by(track), track: track.title, timestamp: String(Math.floor(at / 1000)),
  ...(track.album && { album: track.album }), ...(secs && { duration: String(Math.round(secs)) }),
});
const toBrainz = ({ track, at }: Partial<Listen> & { track: Track }) => ({
  ...(at && { listened_at: Math.floor(at / 1000) }),
  track_metadata: { artist_name: by(track), track_name: track.title, release_name: track.album, additional_info: { media_player: "Mixtape" } },
});
async function brainz(token: string, listen_type: "playing_now" | "single" | "import", payload: object[]) {
  const r = await fetch("https://api.listenbrainz.org/1/submit-listens", {
    method: "POST",
    headers: { Authorization: `Token ${token.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ listen_type, payload }),
  });
  if (!r.ok) throw new Error(`ListenBrainz: ${r.status}`);
}

export function sendNowPlaying(track: Track, secs?: number, at = 0) {
  if (usePrivate.getState().on) return;
  const { listenBrainzToken: lb, lastfmSessionKey: sk, discordRpc } = useSettings.getState();
  if (lb) brainz(lb, "playing_now", [toBrainz({ track })]).catch(() => {});
  if (sk && canLastfm) {
    const { timestamp: _, ...p } = toLastfm({ track, at: 0, secs });
    lastfm({ method: "track.updateNowPlaying", sk, ...p }).catch(() => {});
  }
  if (discordRpc) showDiscord(track, secs, at);
}

// Each service keeps its own waiting list, so one being down doesn't hold up the other.
const chains = { lastfm: Promise.resolve(), brainz: Promise.resolve() };
function send(service: "lastfm" | "brainz", listen?: Listen) {
  return (chains[service] = chains[service].then(async () => {
    const { listenBrainzToken: lb, lastfmSessionKey: sk } = useSettings.getState();
    const idb = `scrobbles-${service}`;
    const queue = [...((await idbGet<Listen[]>(idb)) ?? []), ...(listen ? [listen] : [])];
    if (!queue.length) return;
    let sent = 0;
    try {
      if (service === "brainz") {
        await brainz(lb, queue.length > 1 ? "import" : "single", queue.map(toBrainz));
        sent = queue.length;
      // Last.fm takes up to 50 in one call, as track[0], artist[0]…
      } else for (let i = 0; i < queue.length; i += 50) {
        const chunk = queue.slice(i, i + 50);
        const batch = Object.assign({}, ...chunk.map((l, n) => Object.fromEntries(Object.entries(toLastfm(l)).map(([k, v]) => [`${k}[${n}]`, v]))));
        await lastfm({ method: "track.scrobble", sk, ...batch });
        sent += chunk.length;
      }
      await idbPut(idb, []);
    } catch {
      await idbPut(idb, queue.slice(sent).slice(-1000)); // ponytail: oldest dropped past 1000; Last.fm refuses >2 weeks old anyway
    }
  }).catch(() => {}));
}
export function sendScrobble(track: Track, at: number, secs?: number) {
  if (usePrivate.getState().on) return;
  const { listenBrainzToken, lastfmSessionKey } = useSettings.getState();
  if (listenBrainzToken) void send("brainz", { track, at, secs });
  if (lastfmSessionKey && canLastfm) void send("lastfm", { track, at, secs });
}

const squash = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const importedTrack = (title: string, artist: string, album = ""): Track => ({
  id: `csv:${squash(title)}:${squash(artist)}`,
  title,
  artists: [{ name: artist }],
  album,
});

export async function importLastfm() {
  const { lastfmUsername: user, history } = useSettings.getState();
  if (!user || !canLastfm) return void notify({ text: tr("scrobble.lastfmConnectFirst"), detail: tr("scrobble.lastfmConnectFirstDetail") });
  let stopped = false;
  const say = (text: string, detail?: string) => notify({ text, detail, sticky: true, action: { label: tr("common.cancel"), run: () => (stopped = true) } });
  const run = begin("Last.fm");
  try {
    const { importRows } = await import("./import");
    const loved: CsvTrack[] = [];
    for (let page = 1; page <= 5 && !stopped; page++) {
      say(tr("scrobble.lastfmImportingLoved"), page > 1 ? tr("scrobble.pageN", { page }) : undefined);
      const d = await lastfm({ method: "user.getLovedTracks", user, limit: "200", page: String(page) }, false);
      const batch = [d.lovedtracks?.track ?? []].flat() as { name?: string; artist?: { name?: string } }[];
      for (const t of batch) if (t.name && t.artist?.name) loved.push({ title: t.name, artist: t.artist.name });
      const totalPages = Number(d.lovedtracks?.["@attr"]?.totalPages ?? 1);
      if (!batch.length || page >= totalPages) break;
    }
    const plays: Play[] = [];
    if (history && !stopped) {
      for (let page = 1; page <= 5 && !stopped; page++) {
        say(tr("scrobble.lastfmImportingScrobbles"), page > 1 ? tr("scrobble.pageN", { page }) : undefined);
        const d = await lastfm({ method: "user.getRecentTracks", user, limit: "200", page: String(page) }, false);
        const batch = [d.recenttracks?.track ?? []].flat() as { name?: string; artist?: { "#text"?: string; name?: string }; album?: { "#text"?: string }; date?: { uts?: string }; "@attr"?: { nowplaying?: string } }[];
        for (const t of batch) {
          if (t["@attr"]?.nowplaying === "true" || !t.date?.uts) continue;
          const artist = t.artist?.["#text"] ?? t.artist?.name ?? "", at = Number(t.date.uts) * 1000;
          if (t.name && artist && Number.isFinite(at)) plays.push({ t: importedTrack(t.name, artist, t.album?.["#text"] ?? ""), at });
        }
        const totalPages = Number(d.recenttracks?.["@attr"]?.totalPages ?? 1);
        if (!batch.length || page >= totalPages) break;
      }
    }
    if (stopped) return run.back(), void notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") });
    const brought: string[] = [];
    if (loved.length) importRows("Liked Songs", loved, undefined, true), brought.push(tc("lovedTrack", loved.length));
    if (plays.length) await addPlays(plays), brought.push(tc("scrobble", plays.length));
    if (!brought.length) return run.done("Last.fm"), void notify({ text: tr("import.nothingToImport"), detail: tr("scrobble.lastfmNothingFound", { user }) });
    run.done("Last.fm Library");
    notify({ text: tr("scrobble.lastfmImported"), detail: brought.join(", "), action: seeIt({ name: "library" }) });
  } catch (e) {
    run.done("Last.fm Library");
    notify({ text: tr("scrobble.lastfmImportFailed"), detail: String(e instanceof Error ? e.message : e) });
  }
}

export async function importListenBrainz() {
  const { listenBrainzToken: rawToken, history } = useSettings.getState();
  const token = rawToken.trim();
  if (!token) return void notify({ text: tr("scrobble.lbConnectFirst"), detail: tr("scrobble.lbConnectFirstDetail") });
  let stopped = false;
  const say = (text: string, detail?: string) => notify({ text, detail, sticky: true, action: { label: tr("common.cancel"), run: () => (stopped = true) } });
  const lb = async (path: string) => {
    const r = await fetch(`https://api.listenbrainz.org/1${path}`, { headers: { Authorization: `Token ${token}` } });
    if (!r.ok) throw new Error(tr("scrobble.lbAnsweredStatus", { status: r.status }));
    return r.json();
  };
  const run = begin("ListenBrainz");
  try {
    say(tr("scrobble.lbConnecting"));
    const who = await lb("/validate-token");
    const user: string | undefined = who?.user_name;
    if (!who?.valid || !user) throw new Error(tr("scrobble.lbInvalidToken"));

    const { importRows } = await import("./import");
    const loved: CsvTrack[] = [];
    for (let page = 0; page < 10 && !stopped; page++) {
      say(tr("scrobble.lbImportingLoved"), page > 0 ? tr("scrobble.loadedCount", { count: loved.length }) : undefined);
      const d = await lb(`/feedback/user/${encodeURIComponent(user)}/get-feedback?score=1&metadata=true&count=100&offset=${page * 100}`);
      const batch = (d?.feedback ?? []) as { track_metadata?: { track_name?: string; artist_name?: string; release_name?: string; additional_info?: { duration_ms?: number } } }[];
      for (const f of batch) {
        const m = f.track_metadata;
        if (m?.track_name && m.artist_name) {
          loved.push({
            title: m.track_name,
            artist: m.artist_name,
            ...(m.release_name && { album: m.release_name }),
            ...(m.additional_info?.duration_ms && { secs: Math.round(m.additional_info.duration_ms / 1000) }),
          });
        }
      }
      if (batch.length < 100) break;
    }

    const lists: { name: string; rows: CsvTrack[] }[] = [];
    if (!stopped) {
      say(tr("scrobble.lbReadingPlaylists"));
      const pd = await lb(`/user/${encodeURIComponent(user)}/playlists?count=50`).catch(() => ({ playlists: [] }));
      const rawLists = (pd?.playlists ?? []) as { playlist?: { identifier?: string; title?: string } }[];
      for (const [i, item] of rawLists.entries()) {
        if (stopped) break;
        const mbid = item.playlist?.identifier?.split("/").pop();
        if (!mbid) continue;
        say(tr("scrobble.lbReadingPlaylists"), tr("common.ofCount", { done: i + 1, total: rawLists.length }));
        const detail = await lb(`/playlist/${encodeURIComponent(mbid)}`).catch(() => undefined);
        const pl = detail?.playlist;
        const rows: CsvTrack[] = (pl?.track ?? []).filter((t: any) => t?.title).map((t: any) => ({
          title: String(t.title),
          artist: String(t.creator ?? ""),
          ...(t.album && { album: String(t.album) }),
          ...(Number.isFinite(t.duration) && t.duration > 0 && { secs: Math.round(t.duration / 1000) }),
        }));
        if (rows.length) lists.push({ name: String(pl?.title || item.playlist?.title || tr("scrobble.lbDefaultPlaylist")), rows });
      }
    }

    const plays: Play[] = [];
    if (history && !stopped) {
      let maxTs: number | undefined;
      for (let page = 0; page < 10 && !stopped; page++) {
        say(tr("scrobble.lbImportingHistory"), page > 0 ? tc("listen", plays.length) : undefined);
        const d = await lb(`/user/${encodeURIComponent(user)}/listens?count=100${maxTs ? `&max_ts=${maxTs}` : ""}`);
        const batch = (d?.payload?.listens ?? []) as { listened_at?: number; track_metadata?: { track_name?: string; artist_name?: string; release_name?: string } }[];
        for (const l of batch) {
          const m = l.track_metadata;
          if (m?.track_name && m.artist_name && typeof l.listened_at === "number") {
            plays.push({ t: importedTrack(m.track_name, m.artist_name, m.release_name ?? ""), at: l.listened_at * 1000 });
          }
        }
        const oldest = batch[batch.length - 1]?.listened_at;
        if (batch.length < 100 || typeof oldest !== "number" || oldest === maxTs) break;
        maxTs = oldest;
      }
    }

    if (stopped) return run.back(), void notify({ text: tr("import.cancelled"), detail: tr("import.nothingAdded") });
    const brought: string[] = [];
    if (loved.length) importRows("Liked Songs", loved, undefined, true), brought.push(tc("lovedTrack", loved.length));
    for (const pl of lists) importRows(pl.name, pl.rows);
    if (lists.length) brought.push(tc("playlist", lists.length));
    if (plays.length) await addPlays(plays), brought.push(tc("listen", plays.length));
    if (!brought.length) return run.done("ListenBrainz"), void notify({ text: tr("import.nothingToImport"), detail: tr("scrobble.lbNothingFound", { user }) });
    run.done("ListenBrainz Library");
    notify({ text: tr("scrobble.lbImported"), detail: brought.join(", "), action: seeIt({ name: "library" }) });
  } catch (e) {
    run.done("ListenBrainz Library");
    notify({ text: tr("scrobble.lbImportFailed"), detail: String(e instanceof Error ? e.message : e) });
  }
}

// Discord: at is how far into the song you are, so its elapsed timer matches after a resume.
async function showDiscord(t: Track, secs: number | undefined, at: number) {
  if (!("__TAURI_INTERNALS__" in window)) return;
  const { invoke } = await import("@tauri-apps/api/core");
  const start = Date.now() - at * 1000;
  invoke("discord_set", { title: t.title, artist: by(t), art: t.thumb, start, end: secs ? start + secs * 1000 : undefined }).catch(() => {});
}
export async function clearDiscordRpc() {
  if (!("__TAURI_INTERNALS__" in window)) return;
  (await import("@tauri-apps/api/core")).invoke("discord_clear").catch(() => {});
}

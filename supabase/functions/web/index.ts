// web: what the browser build can't do itself. ?u=<url> passes a call to one of the sites the app talks to
// (the browser blocks them cross-origin; the desktop app goes through Rust instead). ?play=<video id> fetches
// a signed link to the song for a signed-in user, and ?stream= plays it through the resolver
// (resolver.mixtaped.tech), as mixtape-web does, without waiting for the resolver's download (live=1): <audio> can't send a sign-in, so the link is good for
// that one song for 6 hours. Secrets: RESOLVER_URL, RESOLVER_TOKEN (the token never leaves here).

import { md5 } from "npm:js-md5@0.8.3";

const HOSTS = /(^|\.)(youtube\.com|ytimg\.com|deezer\.com|deezer\.page\.link|itunes\.apple\.com|music\.apple\.com|rss\.marketingtools\.apple\.com|lrclib\.net|genius\.com|lrc\.red|music\.163\.com|shazam\.com|listenbrainz\.org|musicbrainz\.org|audioscrobbler\.com|open\.spotify\.com|api\.spotify\.com|api-partner\.spotify\.com|spotify\.link|soundcloud\.com|sndcdn\.com)$|^((www|accounts|oauth2|translate)\.googleapis\.com|(www|accounts)\.google\.com|lyrics-api\.binimum\.org)$/;
const CF_SUB = Deno.env.get("CF_WORKERS_SUBDOMAIN");
const ORIGINS = new RegExp(
  `^https:\\/\\/(www\\.)?mixtaped\\.tech$${CF_SUB ? `|^https:\\/\\/[a-z0-9-]+\\.mixtape-desktop\\.${CF_SUB.replace(/[^a-z0-9-]/gi, "")}\\.workers\\.dev$` : ""}|^http:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$|^tauri:\\/\\/localhost$|^https?:\\/\\/tauri\\.localhost$`,
  "i",
);
const LASTFM_METHODS = new Set(["auth.getToken", "auth.getSession", "track.updateNowPlaying", "track.scrobble", "user.getLovedTracks", "user.getRecentTracks"]);
const FORWARD_HEADERS = /^(accept|accept-language|content-type|range|x-youtube-.*|x-goog-.*|x-origin|x-client-version|client-token|app-platform)$/i;
const MAX_BODY = 256 * 1024;

let keyPromise: Promise<CryptoKey> | undefined;
function getKey() {
  const secret = Deno.env.get("RESOLVER_TOKEN");
  if (!secret) throw new Error("RESOLVER_TOKEN not configured");
  return (keyPromise ??= crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]));
}
const sign = async (vid: string, exp: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", await getKey(), new TextEncoder().encode(`${vid}.${exp}`))))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
// Compared in constant time, so how long a wrong signature takes says nothing about the right one.
const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
const resolver = () => ({ base: (Deno.env.get("RESOLVER_URL") ?? "").replace(/\/+$/, ""), auth: { Authorization: `Bearer ${Deno.env.get("RESOLVER_TOKEN") ?? ""}` } });
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
// Apple's charts change once a day but its feed hangs at times, so each is kept for an hour and the last good copy answers when Apple doesn't.
const charts = new Map<string, { at: number; body: string; type: string }>();

async function verifyUser(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
    headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, Authorization: authHeader },
  }).catch(() => null);
  if (!r?.ok) {
    await r?.body?.cancel();
    return null;
  }
  const data = await r.json().catch(() => null) as { id?: string } | null;
  return typeof data?.id === "string" ? data.id : null;
}

// Follow redirects by hand so an allowlisted shortener can't bounce to an internal or disallowed host, and drop auth across hosts.
async function safeFetch(start: URL, init: RequestInit, hops = 5): Promise<{ res: Response; url: string }> {
  let cur = start, method = init.method ?? "GET", body = init.body;
  const headers = new Headers(init.headers);
  for (let i = 0; i <= hops; i++) {
    const res = await fetch(cur, { ...init, method, headers, body, redirect: "manual" });
    if (![301, 302, 303, 307, 308].includes(res.status)) return { res, url: cur.href };
    const loc = res.headers.get("location");
    await res.body?.cancel();
    if (!loc) return { res: new Response("bad redirect", { status: 502 }), url: cur.href };
    const next = new URL(loc, cur);
    if (next.protocol !== "https:" || !HOSTS.test(next.hostname)) return { res: new Response("not allowed", { status: 403 }), url: cur.href };
    if (next.hostname !== cur.hostname) headers.delete("authorization");
    if (res.status <= 303) (method = "GET"), (body = undefined);
    cur = next;
  }
  return { res: new Response("too many redirects", { status: 502 }), url: cur.href };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (origin && !ORIGINS.test(origin)) return new Response("not allowed", { status: 403 });
  const cors: Record<string, string> = {
    "Access-Control-Allow-Origin": origin ?? "https://www.mixtaped.tech",
    Vary: "Origin",
    "Access-Control-Allow-Headers": req.headers.get("access-control-request-headers") ?? "authorization, apikey, content-type, x-client-info, x-authorization, range",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    "Access-Control-Expose-Headers": "x-final-url",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    const q = new URL(req.url).searchParams;

    if (q.get("lastfm") && req.method === "POST") {
      if (!(await verifyUser(req))) return new Response("sign in first", { status: 401, headers: cors });
      const lkey = Deno.env.get("LASTFM_KEY"), lsecret = Deno.env.get("LASTFM_SECRET");
      if (!lkey || !lsecret) return new Response("Last.fm not configured", { status: 503, headers: cors });
      const bodyJson = await req.json().catch(() => null) as { params?: unknown; post?: boolean } | null;
      const params = bodyJson?.params && typeof bodyJson.params === "object" && !Array.isArray(bodyJson.params) ? (bodyJson.params as Record<string, unknown>) : null;
      if (!params || typeof params.method !== "string" || !LASTFM_METHODS.has(params.method)) return new Response("not allowed", { status: 403, headers: cors });
      const signed: Record<string, string> = { ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), api_key: lkey };
      const sig = md5(Object.keys(signed).sort().map((k) => k + signed[k]).join("") + lsecret);
      const body = new URLSearchParams({ ...signed, api_sig: sig, format: "json" });
      const r = await (bodyJson?.post !== false ? fetch("https://ws.audioscrobbler.com/2.0/", { method: "POST", body }) : fetch(`https://ws.audioscrobbler.com/2.0/?${body}`));
      const data = await r.json().catch(() => ({}));
      if (params.method === "auth.getToken" && r.ok && !data.error) data.api_key = lkey;
      return Response.json(data, { status: r.status, headers: cors });
    }

    const pass = q.get("pass");
    if (pass) {
      const uid = await verifyUser(req);
      if (!uid) return new Response("sign in to play", { status: 401, headers: cors });
      const { base } = resolver();
      if (!base) return new Response("resolver not configured", { status: 503, headers: cors });
      const exp = String(Math.floor(Date.now() / 1000) + 2 * 3600);
      return Response.json({ base, uid, exp: Number(exp), sig: await sign(`pass.${uid}`, exp) }, { headers: cors });
    }

    const vid = q.get("play");
    if (vid) {
      if (!/^[\w-]{11}$/.test(vid)) return new Response("bad id", { status: 400, headers: cors });
      if (!(await verifyUser(req))) return new Response("sign in to play", { status: 401, headers: cors });
      const { base } = resolver();
      if (!base) return new Response("resolver not configured", { status: 503, headers: cors });
      const exp = String(Math.floor(Date.now() / 1000) + 6 * 3600);
      const url = `${base}/web/${vid}?${new URLSearchParams({ fmt: "mp4", exp, sig: await sign(vid, exp) })}`;
      return Response.json({ url, duration: 0 }, { headers: cors });
    }

    const stream = q.get("stream"), exp = q.get("exp") ?? "";
    if (stream) {
      if (!/^[\w-]{11}$/.test(stream) || !/^\d+$/.test(exp) || Number(exp) * 1000 <= Date.now() || !same(q.get("sig") ?? "", await sign(stream, exp))) {
        return new Response("expired", { status: 403, headers: cors });
      }
      const { base, auth } = resolver(), range = req.headers.get("range");
      if (!base) return new Response("resolver not configured", { status: 503, headers: cors });
      const get = (path: string) => fetch(`${base}/${path}/${stream}.m4a`, { headers: range ? { ...auth, range } : auth });
      let audio = await get("stream");
      if (audio.status === 404) {
        await audio.body?.cancel();
        audio = await get("live");
      }
      const out = new Headers(cors);
      for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) audio.headers.get(h) && out.set(h, audio.headers.get(h)!);
      if (!out.has("content-type")) out.set("content-type", "audio/mp4");
      return new Response(audio.body, { status: audio.status, headers: out });
    }

    if (!["GET", "HEAD", "POST"].includes(req.method)) return new Response("method not allowed", { status: 405, headers: cors });
    const target = q.get("u");
    const to = URL.canParse(target ?? "") ? new URL(target!) : null;
    if (!to || to.protocol !== "https:" || !HOSTS.test(to.hostname)) return new Response("not allowed", { status: 403, headers: cors });
    const chart = to.hostname === "rss.marketingtools.apple.com" && req.method === "GET" ? charts.get(target!) : undefined;
    if (chart && Date.now() - chart.at < 3600_000) return new Response(chart.body, { headers: { ...cors, "content-type": chart.type, "x-content-type-options": "nosniff" } });
    if (to.hostname === "rss.marketingtools.apple.com" && req.method === "GET") {
      const fetched = await safeFetch(to, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(3000) }).catch(() => null);
      const res = fetched?.res;
      if (res?.ok) {
        const body = await res.text(), type = res.headers.get("content-type") ?? "application/json";
        if (charts.size >= 100) charts.clear();
        charts.set(target!, { at: Date.now(), body, type });
        return new Response(body, { headers: { ...cors, "content-type": type, "x-content-type-options": "nosniff" } });
      }
      await res?.body?.cancel();
      if (chart) return new Response(chart.body, { headers: { ...cors, "content-type": chart.type, "x-content-type-options": "nosniff" } });
      return new Response("Apple's chart didn't answer", { status: res?.status ?? 504, headers: cors });
    }

    let bodyBuf: ArrayBuffer | undefined;
    if (req.method === "POST") {
      const cl = Number(req.headers.get("content-length") ?? "0");
      if (Number.isFinite(cl) && cl > MAX_BODY) return new Response("payload too large", { status: 413, headers: cors });
      bodyBuf = await req.arrayBuffer();
      if (bodyBuf.byteLength > MAX_BODY) return new Response("payload too large", { status: 413, headers: cors });
    }

    const headers = new Headers();
    for (const [k, v] of req.headers.entries()) {
      if (FORWARD_HEADERS.test(k)) headers.set(k, v);
    }
    const own = req.headers.get("x-authorization");
    if (own && /(^|\.)youtube\.com$|^api(?:-partner)?\.spotify\.com$|^api\.listenbrainz\.org$/.test(to.hostname)) headers.set("authorization", own);
    headers.set("user-agent", to.hostname === "www.youtube.com" && to.pathname === "/tv" ? "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version" : to.hostname === "open.spotify.com" && /^\/(?:intl-[\w-]+\/)?(?:user|artist)\//.test(to.pathname) ? "Mixtape/1.0" : UA);
    const { res, url: finalUrl } = await safeFetch(to, { method: req.method, headers, body: bodyBuf }).catch((e) => ({ res: new Response(String(e), { status: 502 }), url: to.href }));
    const out = new Headers({ ...cors, "x-content-type-options": "nosniff", "x-final-url": finalUrl });
    for (const h of ["content-type", "cache-control"]) res.headers.get(h) && out.set(h, res.headers.get(h)!);
    return new Response(res.body, { status: res.status, headers: out });
  } catch {
    return new Response("upstream error", { status: 502, headers: cors });
  }
});

// web: what the browser build can't do itself. ?u=<url> passes a call to one of the sites the app talks to
// (the browser blocks them cross-origin; the desktop app goes through Rust instead). ?play=<video id> fetches
// a signed link to the song for a signed-in user, and ?stream= plays it through the resolver
// (resolver.mixtaped.tech), as mixtape-web does, without waiting for the resolver's download (live=1): <audio> can't send a sign-in, so the link is good for
// that one song for 6 hours. Secrets: RESOLVER_URL, RESOLVER_TOKEN (the token never leaves here).

const HOSTS = /(^|\.)(youtube\.com|google\.com|googleapis\.com|ytimg\.com|deezer\.com|itunes\.apple\.com|music\.apple\.com|rss\.marketingtools\.apple\.com|lrclib\.net|genius\.com|lrc\.red|binimum\.org|music\.163\.com|shazam\.com|listenbrainz\.org|musicbrainz\.org|audioscrobbler\.com|open\.spotify\.com|api-partner\.spotify\.com|spotify\.link|soundcloud\.com|sndcdn\.com)$/;
const key = crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("RESOLVER_TOKEN")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
const sign = async (vid: string, exp: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", await key, new TextEncoder().encode(`${vid}.${exp}`))))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]!);
// Compared in constant time, so how long a wrong signature takes says nothing about the right one.
const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
const resolver = () => ({ base: Deno.env.get("RESOLVER_URL")!.replace(/\/+$/, ""), auth: { Authorization: `Bearer ${Deno.env.get("RESOLVER_TOKEN")}` } });
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
// Apple's charts change once a day but its feed hangs at times, so each is kept for an hour and the last good copy answers when Apple doesn't.
// ponytail: per-instance memory, lost when the function sleeps; a table if that's not enough.
const charts = new Map<string, { at: number; body: string; type: string }>();
const DROP = ["host", "origin", "referer", "authorization", "apikey", "x-client-info", "cookie", "content-length"];

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": req.headers.get("access-control-request-headers") ?? "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Expose-Headers": "x-duration" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const q = new URL(req.url).searchParams;

  const pass = q.get("pass");
  if (pass) {
    const user = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, Authorization: req.headers.get("authorization") ?? "" } });
    if (!user.ok) return new Response("sign in to play", { status: 401, headers: cors });
    const { id: uid } = await user.json(), exp = String(Math.floor(Date.now() / 1000) + 2 * 3600);
    return Response.json({ base: resolver().base, uid, exp: Number(exp), sig: await sign(`pass.${uid}`, exp) }, { headers: cors });
  }

  const vid = q.get("play");
  if (vid) {
    if (!/^[\w-]{11}$/.test(vid)) return new Response("bad id", { status: 400, headers: cors });
    const user = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: Deno.env.get("SUPABASE_ANON_KEY")!, Authorization: req.headers.get("authorization") ?? "" } });
    if (!user.ok) return new Response("sign in to play", { status: 401, headers: cors });
    const { base } = resolver(), exp = String(Math.floor(Date.now() / 1000) + 6 * 3600);
    const url = `${base}/web/${vid}?${new URLSearchParams({ fmt: "mp4", exp, sig: await sign(vid, exp) })}`;
    return Response.json({ url, duration: 0 }, { headers: cors });
  }

  const stream = q.get("stream"), exp = q.get("exp") ?? "";
  if (stream) {
    if (!/^[\w-]{11}$/.test(stream) || Number(exp) * 1000 < Date.now() || !same(q.get("sig") ?? "", await sign(stream, exp))) return new Response("expired", { status: 403, headers: cors });
    const { base, auth } = resolver(), range = req.headers.get("range");
    // A song played before comes from the resolver's cache; a new one straight from YouTube while it's cached behind.
    const get = (path: string) => fetch(`${base}/${path}/${stream}.m4a`, { headers: range ? { ...auth, range } : auth });
    let audio = await get("stream");
    if (audio.status === 404) audio = await get("live");
    const out = new Headers(cors);
    for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) audio.headers.get(h) && out.set(h, audio.headers.get(h)!);
    if (!out.has("content-type")) out.set("content-type", "audio/mp4");
    return new Response(audio.body, { status: audio.status, headers: out });
  }

  const target = q.get("u");
  const to = URL.canParse(target ?? "") ? new URL(target!) : null;
  if (!to || to.protocol !== "https:" || !HOSTS.test(to.hostname)) return new Response("not allowed", { status: 403, headers: cors });
  const chart = to.hostname === "rss.marketingtools.apple.com" && req.method === "GET" ? charts.get(target!) : undefined;
  if (chart && Date.now() - chart.at < 3600_000) return new Response(chart.body, { headers: { ...cors, "content-type": chart.type } });
  if (to.hostname === "rss.marketingtools.apple.com" && req.method === "GET") {
    const res = await fetch(target!, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(3000) }).catch(() => null);
    if (res?.ok) { const body = await res.text(), type = res.headers.get("content-type") ?? "application/json"; charts.set(target!, { at: Date.now(), body, type }); return new Response(body, { headers: { ...cors, "content-type": type } }); }
    if (chart) return new Response(chart.body, { headers: { ...cors, "content-type": chart.type } });
    return new Response("Apple's chart didn't answer", { status: res?.status ?? 504, headers: cors });
  }
  const headers = new Headers(req.headers);
  for (const h of DROP) headers.delete(h);
  // The web app's YouTube Music sign-in, put back for YouTube only, and Spotify's guest pass for its web player's API
  // (import.ts). They pass through and are never kept or logged.
  const own = req.headers.get("x-authorization");
  headers.delete("x-authorization");
  if (own && /(^|\.)youtube\.com$|^api-partner\.spotify\.com$/.test(to.hostname)) headers.set("authorization", own);
  // YouTube's pages fail from here for Chrome 152 and up, so every call goes out as one known browser, like the desktop app's.
  // ponytail: a pinned version; bump it if YouTube starts turning it away.
  // YouTube's TV page (where the TV sign-in's client is read, yt.ts) only names its script for a TV.
  headers.set("user-agent", to.hostname === "www.youtube.com" && to.pathname === "/tv" ? "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version" : UA);
  // A failed call answers with the reason (and CORS), so the browser sees it instead of a bare "Failed to fetch".
  const res = await fetch(target, { method: req.method, headers, body: req.method === "GET" ? undefined : await req.arrayBuffer() }).catch((e) => new Response(String(e), { status: 502 }));
  const out = new Headers(cors);
  for (const h of ["content-type", "cache-control"]) res.headers.get(h) && out.set(h, res.headers.get(h)!);
  return new Response(res.body, { status: res.status, headers: out });
});

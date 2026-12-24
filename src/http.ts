import { fetch as tauriFetch } from "@tauri-apps/plugin-http";

// The desktop app fetches through Rust (no CORS). In a browser, calls go through the "web" Supabase function.
export const inApp = "__TAURI_INTERNALS__" in window;
export const finalUrl = (r: Response) => r.headers.get("x-final-url") || r.url;
export const web = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/web`;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
export const webHeaders = (bearer = anon) => ({ apikey: anon, authorization: `Bearer ${bearer}` });

// Calls back on each Supabase Realtime broadcast on a public topic, until the returned function stops it.
// ponytail: a bare Phoenix socket with no reconnect; @supabase/realtime-js if more than the connect sheet needs it.
export function onBroadcast(topic: string, then: () => void) {
  const ws = new WebSocket(`${(import.meta.env.VITE_SUPABASE_URL as string).replace(/^http/, "ws")}/realtime/v1/websocket?apikey=${anon}&vsn=1.0.0`), send = (o: object) => ws.send(JSON.stringify(o));
  let beat = 0;
  ws.onopen = () => (send({ topic: `realtime:${topic}`, event: "phx_join", payload: { config: { broadcast: { self: false }, presence: { key: "" }, private: false } }, ref: "1" }), beat = window.setInterval(() => send({ topic: "phoenix", event: "heartbeat", payload: {}, ref: "b" }), 25000));
  ws.onmessage = (m) => JSON.parse(m.data).event === "broadcast" && then();
  return () => (clearInterval(beat), ws.close());
}

// Sites that let browsers ask them directly, so the call costs no function run. Many also limit each address,
// and through the function every listener shares one (LRCLIB turned them away as busy). A call with its own
// sign-in still goes through the function, since the browser would have to ask first.
const DIRECT = /^https:\/\/(lrclib\.net|itunes\.apple\.com|(api\.)?listenbrainz\.org|musicbrainz\.org|ws\.audioscrobbler\.com|translate\.googleapis\.com|lyrics-api\.binimum\.org|api\.genius\.com|i\.ytimg\.com|cdn-images\.dzcdn\.net)\//;

// The rest go through the function, which is paid per run, and most are asked again soon (the same search,
// album, chart or lyrics), so an answer is kept for an hour and the same call in flight is made once. Nothing
// signed in is kept, nor YouTube's player (its links expire).
// ponytail: one hour for everything; per-host ages if something shows stale.
const KEEP = 3600_000;
const kept = "caches" in window ? caches.open("web-1").catch(() => undefined) : Promise.resolve(undefined);
const flying = new Map<string, Promise<Response>>();
const hex = async (b: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest("SHA-1", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
const waitFor = (p: Promise<Response>, signal: AbortSignal) => (signal.throwIfAborted(), new Promise<Response>((ok, no) => { signal.addEventListener("abort", () => no(signal.reason), { once: true }); p.then((r) => ok(r.clone()), no); }));

// YouTube turns away whole server addresses (403 "Sorry…"), Frankfurt's among them, which is where the function
// runs for much of Europe. So its calls name a region, and a refused one is asked again from the next, which then sticks.
// ponytail: three regions known to work; add more here if YouTube turns these away too.
const REGIONS = ["eu-west-2", "eu-west-1", "eu-west-3"];
let region = 0;

export const fetch: typeof globalThis.fetch = inApp ? tauriFetch : async (input, init) => {
  const req = new Request(input, init);
  const own = req.headers.get("authorization");
  if (DIRECT.test(req.url) && !own) {
    const headers = new Headers(req.headers);
    headers.delete("user-agent"); // the browser sends its own; setting one makes it ask the site first
    return globalThis.fetch(req.url, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(), signal: req.signal });
  }
  const headers = new Headers(req.headers);
  // A call's own sign-in (YouTube Music's Google token) rides as x-authorization, since the function's takes authorization.
  if (own) headers.set("x-authorization", own);
  for (const [k, v] of Object.entries(webHeaders())) headers.set(k, v);
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
  const go = (signal?: AbortSignal) => globalThis.fetch(`${web}?u=${encodeURIComponent(req.url)}`, { method: req.method, headers, body, signal });
  const send = !/^https:\/\/([\w-]+\.)*youtube\.com\//.test(req.url) ? go : async (signal?: AbortSignal) => {
    for (let tries = 1; ; tries++) {
      const at = region;
      headers.set("x-region", REGIONS[at]);
      const r = await go(signal);
      if (r.status !== 403 || tries === REGIONS.length) return r;
      if (region === at) region = (at + 1) % REGIONS.length;
    }
  };
  if (own || req.method === "HEAD" || /youtube\.com\/(youtubei\/v1\/player|tv)/.test(req.url)) return send(req.signal);
  const key = `https://kept.invalid/${req.method}?${encodeURIComponent(req.url)}&${body ? await hex(body) : ""}&${req.headers.get("accept-language") ?? ""}`; // Deezer answers by language
  const box = await kept;
  const hit = await box?.match(key).catch(() => undefined);
  if (hit && Date.now() - Number(hit.headers.get("x-kept")) < KEEP) return hit;
  let p = flying.get(key);
  if (!p) {
    p = send().then(async (r) => {
      if (r.ok && box) {
        const h = new Headers(r.headers);
        h.set("x-kept", String(Date.now()));
        await box.put(key, new Response(await r.clone().arrayBuffer(), { status: r.status, headers: h })).catch(() => {});
      }
      return r;
    }).finally(() => flying.delete(key));
    flying.set(key, p);
  }
  return waitFor(p, req.signal);
};

// Apple Music's search, one call every 3 s at most (it allows ~20 a minute), in the GB store unless asked. A call
// a page is waiting on (soon: an artist's name, asked once ever) goes straight away, ahead of the queue.
let appleNext: Promise<unknown> = Promise.resolve();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export function itunes(path: string, q: Record<string, string>, soon = false): Promise<any[]> {
  if (soon) return fetch(`https://itunes.apple.com/${path}?${new URLSearchParams({ country: "gb", ...q })}`).then((r) => r.json()).then((d) => d.results ?? []);
  const r = appleNext.then(() => fetch(`https://itunes.apple.com/${path}?${new URLSearchParams({ country: "gb", ...q })}`)).then((r) => r.json()).then((d) => d.results ?? []);
  appleNext = r.then(() => sleep(3000), () => sleep(3000));
  return r;
}

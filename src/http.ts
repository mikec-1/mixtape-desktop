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

export const fetch: typeof globalThis.fetch = inApp ? tauriFetch : async (input, init) => {
  const req = new Request(input, init);
  // LRCLIB lets browsers ask it directly, and limits each address: through the function every listener
  // shares one address, and it turns them away as busy.
  if (req.url.startsWith("https://lrclib.net/")) return globalThis.fetch(req);
  const headers = new Headers(req.headers);
  // A call's own sign-in (YouTube Music's Google token) rides as x-authorization, since the function's takes authorization.
  const own = headers.get("authorization");
  if (own) headers.set("x-authorization", own);
  for (const [k, v] of Object.entries(webHeaders())) headers.set(k, v);
  return globalThis.fetch(`${web}?u=${encodeURIComponent(req.url)}`, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(), signal: req.signal });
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

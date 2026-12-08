// Link previews (iMessage, WhatsApp, Discord…): they don't run the app, so a shared playlist's or profile's
// page gets its name, a line about it and its picture as tags here, from the same public rpcs the app uses.
// Runs only on /p/*, /@*, /connect/* and /resolver.json (wrangler.jsonc), which are the app's page (it opens what the path is for); everything
// else is the plain web build, served as it is.
import { fromCode } from "../src/short";

type Lang = "en" | "de" | "ru";
type Env = { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string; RESOLVER?: string; ASSETS: { fetch: (r: Request) => Promise<Response> } };
type Track = { title?: unknown; thumb?: unknown };

const str = (v: unknown) => (typeof v === "string" ? v : "");
const esc = (s: unknown) => str(s).replace(/[&<>"]/g, (c) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[c]};`);
function detectLang(header: string | null): Lang {
  if (!header) return "en";
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? 1);
      return { base: tag.split("-")[0], q: Number.isFinite(q) ? q : 0 };
    })
    .filter((r) => r.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { base } of ranked) if (base === "de" || base === "ru" || base === "en") return base;
  return "en";
}
const rules = { en: new Intl.PluralRules("en"), de: new Intl.PluralRules("de"), ru: new Intl.PluralRules("ru") };
const WORKER_COPY = {
  en: {
    playlistFallback: "Mixtape Playlist",
    ownerFallback: "someone on Mixtape",
    playlistBy: (name: string) => `Playlist by ${name}`,
    profileAbout: (handle: string, playlists: string) => `@${handle} on Mixtape · ${playlists}`,
    jamTitle: "Join a Jam",
    jamAbout: "Listen together in real time on Mixtape.",
    songs: { one: "{n} song", other: "{n} songs" } as Record<string, string>,
    publicPlaylists: { one: "{n} public playlist", other: "{n} public playlists" } as Record<string, string>,
  },
  de: {
    playlistFallback: "Mixtape-Playlist",
    ownerFallback: "jemandem auf Mixtape",
    playlistBy: (name: string) => `Playlist von ${name}`,
    profileAbout: (handle: string, playlists: string) => `@${handle} auf Mixtape · ${playlists}`,
    jamTitle: "Jam beitreten",
    jamAbout: "Zusammen in Echtzeit Musik hören auf Mixtape.",
    songs: { one: "{n} Song", other: "{n} Songs" } as Record<string, string>,
    publicPlaylists: { one: "{n} öffentliche Playlist", other: "{n} öffentliche Playlists" } as Record<string, string>,
  },
  ru: {
    playlistFallback: "Плейлист Mixtape",
    ownerFallback: "пользователя Mixtape",
    playlistBy: (name: string) => `Плейлист от ${name}`,
    profileAbout: (handle: string, playlists: string) => `@${handle} в Mixtape · ${playlists}`,
    jamTitle: "Присоединиться к Джему",
    jamAbout: "Слушай музыку вместе в реальном времени в Mixtape.",
    songs: { one: "{n} трек", few: "{n} трека", many: "{n} треков", other: "{n} треков" } as Record<string, string>,
    publicPlaylists: { one: "{n} публичный плейлист", few: "{n} публичных плейлиста", many: "{n} публичных плейлистов", other: "{n} публичных плейлистов" } as Record<string, string>,
  },
};
const countForm = (lang: Lang, forms: Record<string, string>, n: number) => (forms[rules[lang].select(n)] ?? forms.other).replace("{n}", String(n));
// Pictures crawlers can fetch (not ones kept in the app), as big as YouTube Music, Deezer and Spotify give them.
const big = (url?: unknown) => (typeof url === "string" && /^https:/.test(url) ? url.replace(/=(w\d+-h\d+|s\d+)[^/]*$/, "=w1200-h1200-l90-rj").replace(/\/\d+x\d+-/, "/1000x1000-").replace("ab67616d00001e02", "ab67616d0000b273") : undefined);

async function describe(path: string, env: Env, lang: Lang) {
  const copy = WORKER_COPY[lang];
  const rpc = async (fn: string, args: object) => {
    const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: env.VITE_SUPABASE_ANON_KEY!, "content-type": "application/json" }, body: JSON.stringify(args) });
    return r.ok ? r.json() : null;
  };
  const code = /^\/p\/([0-9A-Za-z]{11})\/?$/.exec(path)?.[1], prefix = code && fromCode(code);
  if (prefix) {
    const s = await rpc("shared_by_prefix", { prefix });
    if (!s?.playlist || typeof s.playlist !== "object") return;
    const p = s.playlist, tracks: Track[] = Array.isArray(p.tracks) ? p.tracks : [];
    const title = str(p.name) || copy.playlistFallback;
    return { type: "music.playlist", title, about: [copy.playlistBy(str(s.owner?.name) || copy.ownerFallback), countForm(lang, copy.songs, tracks.length)].join(" · "), image: big(p.cover) ?? tracks.map((t) => big(t?.thumb)).find(Boolean) };
  }
  const handle = /^\/@([a-z0-9_.]{3,24})\/?$/i.exec(path)?.[1]?.toLowerCase();
  if (handle) {
    const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/handles?select=user_id&handle=eq.${encodeURIComponent(handle)}`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY! } });
    const owner = r.ok ? (await r.json())[0]?.user_id : undefined, u = owner && (await rpc("public_profile", { owner }));
    if (!u) return;
    const playlists = Array.isArray(u.playlists) ? u.playlists : [];
    const n = playlists.length;
    const title = str(u.profile?.name) || `@${handle}`;
    return { type: "profile", title, about: copy.profileAbout(handle, countForm(lang, copy.publicPlaylists, n)), image: big(u.profile?.avatar) ?? playlists.map((p: { cover?: unknown; thumbs?: unknown[] }) => big(p?.cover) ?? big(Array.isArray(p?.thumbs) ? p.thumbs[0] : undefined)).find(Boolean) };
  }
  if (/^\/jam\/([A-Za-z0-9]{6})\/?$/i.test(path)) {
    return { type: "website", title: copy.jamTitle, about: copy.jamAbout };
  }
}

export default { async fetch(request: Request, env: Env) {
  const url = new URL(request.url);
  // The desktop app's resolver values (yt.ts tune): the RESOLVER variable in Cloudflare, a JSON object of just the
  // values to change ({"signedIn": true}), live as soon as it's saved there. Unset, the app keeps its built-in ones.
  if (url.pathname === "/resolver.json") return new Response(env.RESOLVER || "{}", { headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "max-age=60" } });
  // /connect/<code>: the YouTube Music connect sheet's QR. Tells the sheet a phone opened it (a Realtime broadcast it
  // listens for on qr:<code>), then goes on to Google's page for the code.
  const yt = /^\/connect\/([A-Z0-9-]{4,20})$/i.exec(url.pathname)?.[1];
  if (yt) {
    await fetch(`${env.VITE_SUPABASE_URL}/realtime/v1/api/broadcast`, { method: "POST", headers: { apikey: env.VITE_SUPABASE_ANON_KEY!, "content-type": "application/json" }, body: JSON.stringify({ messages: [{ topic: `qr:${yt.toUpperCase()}`, event: "scan", payload: {} }] }) }).catch(() => {});
    return Response.redirect("https://www.google.com/device", 302);
  }
  if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(new Request(new URL("/", url), { method: request.method }));
  const lang = detectLang(request.headers.get("accept-language"));
  const [page, about] = await Promise.all([env.ASSETS.fetch(new Request(new URL("/", url), request)), describe(url.pathname, env, lang).catch(() => undefined)]);
  if (!about || !page.headers.get("content-type")?.includes("text/html")) return page;
  try {
    const tags = [["og:site_name", "Mixtape"], ["og:type", about.type], ["og:url", `${url.origin}${url.pathname}`], ["og:title", about.title], ["og:description", about.about], ["og:image", about.image], ["twitter:card", about.image ? "summary_large_image" : "summary"]]
      .filter(([, v]) => v).map(([k, v]) => `<meta ${k.startsWith("og:") ? "property" : "name"}="${k}" content="${esc(v)}">`).join("");
    // @ts-expect-error HTMLRewriter is Cloudflare's, not in the app's types
    return new HTMLRewriter().on("title", { element: (t: any) => t.setInnerContent(`${esc(about.title)} · Mixtape`) }).on('meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]', { element: (m: any) => m.remove() }).on("head", { element: (h: any) => h.append(`<meta name="description" content="${esc(about.about)}">${tags}`, { html: true }) }).transform(page);
  } catch {
    return page;
  }
} };

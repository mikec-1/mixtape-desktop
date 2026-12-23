// Edge router & metadata rewriter for www.mixtaped.tech:
// - Serves /resolver.json and /connect/<code> QR handoffs.
// - Injects static landing HTML into / so crawlers see an <h1> and copy without running JS.
// - Rewrites metadata & canonicals for /privacy, /terms, /p/*, /@*, /u/*, /list/*, /jam/*, /song/*, /album/*, /artist/*, /playlist/*.
// - Marks /app, callbacks, /jam/*, and unknown routes as noindex, and returns real HTTP 404s.
import { CANONICAL_ORIGIN, classifyPath, itemOf, normalizePath, type Item } from "../src/routes";
import { fromCode } from "../src/short";
import { version } from "../package.json";

type Lang = "en" | "de" | "ru";
type Env = { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string; RESOLVER?: string; ASSETS: { fetch: (r: Request) => Promise<Response> } };
type Server = { url: string; key: string };
type Track = { title?: unknown; thumb?: unknown };
type MetaDescription = {
  type: string;
  title: string;
  about: string;
  image?: string;
  drawn?: boolean; // the picture is a 1200×630 card the app drew (src/card.ts)
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const esc = (s: unknown) => str(s).replace(/[&<>"]/g, (c) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[c]};`);
const DEFAULT_IMAGE = `${CANONICAL_ORIGIN}/site/share.jpg`; // 1200×630, the size every app's link preview is cut to; index.html names it too
const card = (n: string) => `${CANONICAL_ORIGIN}/site/share-${n}.jpg`; // the same size, for a link with no picture of its own: "jam", "profile"
const RELEASE_BASE = "https://github.com/mikec-1/mixtape-desktop/releases";
const BOT_UA = /bot|crawl|spider|slurp|bingpreview|duckduck|applebot|yandex|baidu|google-inspectiontool|facebookexternalhit|twitterbot|discordbot|whatsapp|telegrambot|slackbot|linkedinbot/i;

function detectOs(ua: string): string {
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/android/i.test(ua)) return "android";
  if (/macintosh|mac os x/i.test(ua)) return "mac";
  if (/windows/i.test(ua)) return "win";
  if (/linux|x11/i.test(ua)) return "linux";
  return "other";
}

function detectSource(url: URL, referer: string | null): string {
  const utm = url.searchParams.get("utm_source")?.trim().toLowerCase() ?? "";
  if (/^[a-z0-9._-]{1,32}$/.test(utm)) return utm;
  if (!referer) return "direct";
  try {
    const host = new URL(referer).hostname.toLowerCase().replace(/^www\./, "");
    if (!host || host === "mixtaped.tech" || host.endsWith(".mixtaped.tech")) return "direct";
    const clipped = host.slice(0, 32);
    return /^[a-z0-9._-]{1,32}$/.test(clipped) ? clipped : "direct";
  } catch {
    return "direct";
  }
}

function detectCountry(request: Request): string {
  const raw = (request as Request & { cf?: { country?: unknown } }).cf?.country ?? request.headers.get("cf-ipcountry");
  const cc = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return /^[A-Z]{2}$/.test(cc) && cc !== "XX" && cc !== "T1" ? cc : "XX";
}

function isPrefetch(request: Request): boolean {
  const sec = (request.headers.get("sec-purpose") ?? "").toLowerCase();
  if (sec.includes("prefetch") || sec.includes("prerender")) return true;
  if ((request.headers.get("purpose") ?? "").toLowerCase() === "prefetch") return true;
  return (request.headers.get("x-moz") ?? "").toLowerCase() === "prefetch";
}

// The account server's address and public key: the ones the build has (vite.config.ts writes worker-env.json), else Cloudflare's variables.
let server: Promise<Server | undefined> | undefined;
const serverOf = (env: Env) => (server ??= (async () => {
  const built = await env.ASSETS.fetch(new Request(`${CANONICAL_ORIGIN}/worker-env.json`)).then((r) => (r.ok ? r.json() : {}), () => ({})) as Partial<Server>;
  const url = built.url || env.VITE_SUPABASE_URL?.trim(), key = built.key || env.VITE_SUPABASE_ANON_KEY?.trim();
  return url && key ? { url: url.replace(/\/+$/, ""), key } : void (server = undefined); // asked again next time
})());

async function bumpSite(env: Env, ev: string, request: Request, url: URL): Promise<unknown> {
  const at = await serverOf(env);
  if (!at) return;
  return fetch(`${at.url}/rest/v1/rpc/bump_site`, {
    method: "POST",
    headers: {
      apikey: at.key,
      authorization: `Bearer ${at.key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      ev,
      src: detectSource(url, request.headers.get("referer")),
      os_name: detectOs(request.headers.get("user-agent") ?? ""),
      cc: detectCountry(request),
    }),
  }).catch(() => {});
}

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
    profileAbout: (handle: string, playlists: string) => `@${handle} on Mixtape${playlists && ` · ${playlists}`}`,
    jamTitle: "Join a Jam",
    jamAbout: "Listen together in real time on Mixtape.",
    kinds: { song: "Song", album: "Album", artist: "Artist on Mixtape", playlist: "Playlist" },
    songs: { one: "{n} song", other: "{n} songs" } as Record<string, string>,
    publicPlaylists: { one: "{n} public playlist", other: "{n} public playlists" } as Record<string, string>,
    legal: {
      "/privacy": {
        title: "Privacy Policy",
        about: "How Mixtape handles your account, synced library, music services, crash reports, and privacy — no ads and no tracking.",
      },
      "/terms": {
        title: "Terms of Use",
        about: "Terms of use for Mixtape, the free music player for macOS, Windows, and the web.",
      },
    },
    notFoundPageTitle: "Page not found · Mixtape",
    notFoundHeading: "This page isn’t here.",
    notFoundBody: "The link may be outdated, or the address might have a typo.",
    notFoundBack: "Back to Mixtape",
  },
  de: {
    playlistFallback: "Mixtape-Playlist",
    ownerFallback: "jemandem auf Mixtape",
    playlistBy: (name: string) => `Playlist von ${name}`,
    profileAbout: (handle: string, playlists: string) => `@${handle} auf Mixtape${playlists && ` · ${playlists}`}`,
    jamTitle: "Jam beitreten",
    jamAbout: "Zusammen in Echtzeit Musik hören auf Mixtape.",
    kinds: { song: "Song", album: "Album", artist: "Künstler auf Mixtape", playlist: "Playlist" },
    songs: { one: "{n} Song", other: "{n} Songs" } as Record<string, string>,
    publicPlaylists: { one: "{n} öffentliche Playlist", other: "{n} öffentliche Playlists" } as Record<string, string>,
    legal: {
      "/privacy": {
        title: "Datenschutz",
        about: "Wie Mixtape mit deinem Account, deiner Mediathek, Musikdiensten und Absturzberichten umgeht — ohne Werbung und ohne Tracking.",
      },
      "/terms": {
        title: "Nutzungsbedingungen",
        about: "Nutzungsbedingungen für Mixtape, den kostenlosen Musikplayer für macOS, Windows und das Web.",
      },
    },
    notFoundPageTitle: "Seite nicht gefunden · Mixtape",
    notFoundHeading: "Diese Seite gibt’s nicht.",
    notFoundBody: "Der Link ist vielleicht veraltet oder die Adresse enthält einen Tippfehler.",
    notFoundBack: "Zur Startseite",
  },
  ru: {
    playlistFallback: "Плейлист Mixtape",
    ownerFallback: "пользователя Mixtape",
    playlistBy: (name: string) => `Плейлист от ${name}`,
    profileAbout: (handle: string, playlists: string) => `@${handle} в Mixtape${playlists && ` · ${playlists}`}`,
    jamTitle: "Присоединиться к Джему",
    jamAbout: "Слушай музыку вместе в реальном времени в Mixtape.",
    kinds: { song: "Трек", album: "Альбом", artist: "Исполнитель в Mixtape", playlist: "Плейлист" },
    songs: { one: "{n} трек", few: "{n} трека", many: "{n} треков", other: "{n} треков" } as Record<string, string>,
    publicPlaylists: { one: "{n} публичный плейлист", few: "{n} публичных плейлиста", many: "{n} публичных плейлистов", other: "{n} публичных плейлистов" } as Record<string, string>,
    legal: {
      "/privacy": {
        title: "Политика конфиденциальности",
        about: "Как Mixtape обрабатывает аккаунт, медиатеку, музыкальные сервисы и отчёты о сбоях — без рекламы и трекинга.",
      },
      "/terms": {
        title: "Условия использования",
        about: "Условия использования Mixtape — бесплатного музыкального плеера для macOS, Windows и веба.",
      },
    },
    notFoundPageTitle: "Страница не найдена · Mixtape",
    notFoundHeading: "Такой страницы нет.",
    notFoundBody: "Возможно, ссылка устарела или в адресе есть опечатка.",
    notFoundBack: "На главную",
  },
};

const countForm = (lang: Lang, forms: Record<string, string>, n: number) => (forms[rules[lang].select(n)] ?? forms.other).replace("{n}", String(n));
// Pictures crawlers can fetch (not ones kept in the app), as big as YouTube Music, Deezer and Spotify give them.
const big = (url?: unknown) => (typeof url === "string" && /^https:/.test(url) ? url.replace(/=(w\d+-h\d+|s\d+)[^/]*$/, "=w1200-h1200-l90-rj").replace(/\/\d+x\d+-/, "/1000x1000-").replace("ab67616d00001e02", "ab67616d0000b273") : undefined);
// One you uploaded is kept as data, which crawlers can't fetch: the link itself serves it as a file, at ?picture.
const PICTURE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i;
const own = (url?: unknown) => (typeof url === "string" && PICTURE.test(url) ? url : big(url));

// Static semantic shell for GET / so non-JS crawlers (Bing, DuckDuckGo, AI search) read real <h1> & links; React replaces #root on mount.
const CF_BEACON = '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon=\'{"token": "4480300a972949489c94e5920e97b07a"}\'></script>';
const LANDING_FALLBACK = `<main style="min-height:100vh;background:#0b0b0c;color:#f5f5f7;font-family:system-ui,-apple-system,sans-serif;padding:56px 24px;line-height:1.6"><div style="max-width:760px;margin:0 auto"><h1 style="font-size:44px;line-height:1.05;margin:0 0 18px;font-weight:800;letter-spacing:-0.03em">Mixtape — All your music. Free.</h1><p style="font-size:18px;color:#b8b8c2;margin:0 0 28px">Mixtape is a free, ad-free music player for macOS, Windows &amp; Web: syllable-synced lyrics, a built-in song editor (slowed + reverb, nightcore, 8D, pitch, speed, trim &amp; fades), live Jams, and playlist import.</p><nav style="display:flex;flex-wrap:wrap;gap:14px;margin-bottom:40px"><a href="/app" style="background:#ff6b00;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">Open Mixtape in browser</a><a href="https://github.com/mikec-1/mixtape-desktop/releases/latest" style="border:1px solid rgba(255,255,255,0.18);color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">Download for macOS &amp; Windows</a></nav><footer style="display:flex;gap:20px;font-size:14px;color:#8e8e98"><a href="/privacy" style="color:inherit">Privacy Policy</a><a href="/terms" style="color:inherit">Terms of Use</a></footer></div></main>`;

const notFoundFallback = (lang: Lang) => {
  const c = WORKER_COPY[lang];
  return `<main style="min-height:100vh;background:#0b0b0c;color:#f5f5f7;font-family:system-ui,-apple-system,sans-serif;padding:64px 24px;line-height:1.6"><div style="max-width:640px;margin:0 auto"><p style="color:#ff6b00;font-family:monospace;font-size:13px;font-weight:700;letter-spacing:0.12em;margin:0 0 12px">404</p><h1 style="font-size:44px;line-height:1.05;margin:0 0 14px;font-weight:800;letter-spacing:-0.03em">${esc(c.notFoundHeading)}</h1><p style="font-size:17px;color:#a0a0ab;margin:0 0 28px">${esc(c.notFoundBody)}</p><a href="/" style="display:inline-block;background:#ff6b00;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">${esc(c.notFoundBack)}</a></div></main>`;
};

// A song's, album's, artist's or YouTube playlist's name, artists and picture, from wherever its id is from. A slow answer is given up on.
async function lookUp({ kind, id }: Item): Promise<{ title?: string; by?: string; image?: string }> {
  const ask = async (url: string, init?: RequestInit) => {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(3000) });
    if (!r.ok) throw new Error(`${r.status}`);
    return r;
  };
  const [from, n] = [id.split(":")[0], id.split(":").at(-1)];
  if (from === "dz") {
    const d: any = await (await ask(`https://api.deezer.com/${kind === "album" ? "album" : "track"}/${n}`)).json();
    return { title: d.title, by: d.artist?.name, image: d.cover_xl ?? d.album?.cover_xl };
  }
  if (from === "sp") {
    const html = await (await ask(`https://open.spotify.com/embed/track/${n}`)).text();
    const d = JSON.parse(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(html)?.[1] ?? "{}").props?.pageProps?.state?.data?.entity;
    return { title: d?.title, by: d?.artists?.map((a: { name?: string }) => a.name).join(", "), image: d?.visualIdentity?.image?.[0]?.url };
  }
  if (from === "sc") {
    const d: any = await (await ask(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(`https://api.soundcloud.com/tracks/${n}`)}`)).json();
    const by = str(d.author_name), title = str(d.title); // "Song by Artist"
    return { title: by && title.endsWith(` by ${by}`) ? title.slice(0, -by.length - 4) : title, by, image: d.thumbnail_url };
  }
  const music = async (what: string, body: object): Promise<any> => (await ask(`https://music.youtube.com/youtubei/v1/${what}?prettyPrint=false`, { method: "POST", headers: { "content-type": "application/json", origin: "https://music.youtube.com" }, body: JSON.stringify({ context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20260101.01.00", hl: "en", gl: "US" } }, ...body }) })).json();
  if (kind === "song") {
    const d = await music("next", { videoId: id });
    const v = d.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents?.[0]?.playlistPanelVideoRenderer;
    return { title: v?.title?.runs?.[0]?.text, by: v?.longBylineText?.runs?.map((r: { text?: string }) => r.text).join("").split(" • ")[0], image: v?.thumbnail?.thumbnails?.at(-1)?.url };
  }
  const m = (await music("browse", { browseId: id })).microformat?.microformatDataRenderer;
  return { title: m?.title, by: kind === "artist" ? undefined : str(m?.description).split(" • ")[1], image: m?.thumbnail?.thumbnails?.at(-1)?.url };
}

async function describe(path: string, env: Env, lang: Lang): Promise<MetaDescription | undefined> {
  const copy = WORKER_COPY[lang];
  if (path === "/privacy" || path === "/terms") {
    const l = copy.legal[path];
    return { type: "website", title: l.title, about: l.about, image: DEFAULT_IMAGE };
  }
  const at = await serverOf(env);
  const rpc = async (fn: string, args: object) => {
    if (!at) return null;
    const r = await fetch(`${at.url}/rest/v1/rpc/${fn}`, { method: "POST", signal: AbortSignal.timeout(4000), headers: { apikey: at.key, "content-type": "application/json" }, body: JSON.stringify(args) });
    return r.ok ? r.json() : null;
  };
  const item = itemOf(path);
  if (item) {
    // A short link's id is the server's to say.
    const id = item.id.startsWith("~") ? str(await rpc("link_target", { prefix: fromCode(item.id.slice(1)) })) : item.id;
    if (!id) return;
    const d = await lookUp({ ...item, id });
    if (!str(d.title)) return;
    return { type: { song: "music.song", album: "music.album", artist: "profile", playlist: "music.playlist" }[item.kind], title: d.title!, about: [copy.kinds[item.kind], str(d.by)].filter(Boolean).join(" · "), image: big(d.image) ?? DEFAULT_IMAGE };
  }
  const code = /^\/p\/([0-9A-Za-z]{11})$/.exec(path)?.[1], prefix = code && fromCode(code);
  const [, listOwner, list] = /^\/list\/([0-9a-f-]{36})\/([\w-]+)$/i.exec(path) ?? [];
  if (prefix || list) {
    const s = await (prefix ? rpc("shared_by_prefix", { prefix }) : rpc("shared_playlist", { owner: listOwner, list }));
    if (!s?.playlist || typeof s.playlist !== "object") return;
    const p = s.playlist, tracks: Track[] = Array.isArray(p.tracks) ? p.tracks : [];
    const title = str(p.name) || copy.playlistFallback;
    return { type: "music.playlist", title, about: [copy.playlistBy(str(s.owner?.name) || copy.ownerFallback), countForm(lang, copy.songs, tracks.length)].join(" · "), image: own(p.cover) ?? tracks.map((t) => big(t?.thumb)).find(Boolean) ?? DEFAULT_IMAGE };
  }
  const handle = /^\/@([a-z0-9_.]{3,24})$/i.exec(path)?.[1]?.toLowerCase();
  const user = /^\/u\/([0-9a-f-]{36})$/i.exec(path)?.[1];
  if (handle || user) {
    const r = handle && at && await fetch(`${at.url}/rest/v1/handles?select=user_id&handle=eq.${encodeURIComponent(handle)}`, { signal: AbortSignal.timeout(4000), headers: { apikey: at.key } });
    const owner = !r ? user : r.ok ? (await r.json())[0]?.user_id : undefined, [u, drawn] = owner ? await Promise.all([rpc("public_profile", { owner }), rpc("profile_card", { owner }).catch(() => null)]) : [];
    if (!u) return;
    const playlists = Array.isArray(u.playlists) ? u.playlists : [];
    const n = playlists.length;
    const name = handle ?? str(u.profile?.handle);
    const title = str(u.profile?.name) || (name ? `@${name}` : "Mixtape");
    return { type: "profile", title, about: name ? copy.profileAbout(name, n ? countForm(lang, copy.publicPlaylists, n) : "") : countForm(lang, copy.publicPlaylists, n), image: PICTURE.test(str(drawn)) ? drawn : own(u.profile?.avatar) ?? card("profile"), drawn: PICTURE.test(str(drawn)) };
  }
  const jam = /^\/jam\/([A-Z0-9]{6})$/i.exec(path)?.[1];
  if (jam) return { type: "website", title: `${copy.jamTitle} · ${jam.toUpperCase()}`, about: copy.jamAbout, image: card("jam") };
}

function buildMetaTags(canonicalUrl: string, about: MetaDescription): string {
  const kept = about.image?.startsWith("data:"), small = kept && about.type === "profile" && !about.drawn; // a profile's own is 256 px: too small for a large card
  if (kept) about = { ...about, image: `${canonicalUrl}?picture=${about.image!.length}` }; // the length, so apps fetch a new picture again
  const tags: [string, string | undefined][] = [
    ["og:site_name", "Mixtape"],
    ["og:type", about.type],
    ["og:url", canonicalUrl],
    ["og:title", about.title],
    ["og:description", about.about],
    ["og:image", about.image],
    ...(about.drawn || about.image?.startsWith(`${CANONICAL_ORIGIN}/site/share`) ? ([["og:image:type", "image/jpeg"], ["og:image:width", "1200"], ["og:image:height", "630"]] as [string, string][]) : []),
    ["og:image:alt", about.image && about.title],
    ["twitter:card", about.image && !small ? "summary_large_image" : "summary"],
    ["twitter:title", about.title],
    ["twitter:description", about.about],
    ["twitter:image", about.image],
  ];
  return `<meta name="description" content="${esc(about.about)}">` + tags.filter(([, v]) => v).map(([k, v]) => `<meta ${k.startsWith("og:") ? "property" : "name"}="${k}" content="${esc(v)}">`).join("");
}

function finishResponse(source: Response, status: number, method: string, noindex: boolean): Response {
  const headers = new Headers(source.headers);
  headers.delete("content-length");
  if (noindex) headers.set("x-robots-tag", "noindex, nofollow");
  if (status === 404) headers.set("cache-control", "no-store");
  return new Response(method === "HEAD" ? null : source.body, { status, headers });
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil: (p: Promise<unknown>) => void }) {
    const url = new URL(request.url);
    // The desktop app's resolver values (yt.ts tune): the RESOLVER variable in Cloudflare, a JSON object of just the
    // values to change ({"signedIn": true}), live as soon as it's saved there. Unset, the app keeps its built-in ones.
    if (url.pathname === "/resolver.json") {
      return new Response(env.RESOLVER || "{}", { headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "max-age=60" } });
    }
    // /connect/<code>: the YouTube Music connect sheet's QR. Tells the sheet a phone opened it (a Realtime broadcast it
    // listens for on qr:<code>), then goes on to Google's page for the code.
    const yt = /^\/connect\/([A-Z0-9-]{4,20})$/i.exec(url.pathname)?.[1];
    if (yt) {
      const at = await serverOf(env);
      if (at) await fetch(`${at.url}/realtime/v1/api/broadcast`, { method: "POST", headers: { apikey: at.key, "content-type": "application/json" }, body: JSON.stringify({ messages: [{ topic: `qr:${yt.toUpperCase()}`, event: "scan", payload: {} }] }) }).catch(() => {});
      return Response.redirect("https://www.google.com/device", 302);
    }
    if (url.pathname === "/index.html") {
      return Response.redirect(`${CANONICAL_ORIGIN}/${url.search}`, 301);
    }
    if (url.pathname.startsWith("/assets/")) {
      return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex, nofollow" } });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return env.ASSETS.fetch(new Request(new URL("/", url), { method: request.method }));
    }

    const clean = normalizePath(url.pathname);
    const kind = classifyPath(clean);
    const bot = BOT_UA.test(request.headers.get("user-agent") ?? "");
    const record = (ev: string) => {
      if (request.method !== "GET" || bot || isPrefetch(request)) return;
      const p = bumpSite(env, ev, request, url);
      if (ctx?.waitUntil) ctx.waitUntil(p);
      else void p;
    };

    if (kind === "download") {
      const platform = clean.toLowerCase().endsWith("/mac") ? "mac" : "win";
      const file = platform === "mac" ? `Mixtape_${version}_universal.dmg` : `Mixtape_${version}_x64-setup.exe`;
      const target = `${RELEASE_BASE}/download/v${version}/${file}`;
      record(platform === "mac" ? "dl_mac" : "dl_win");
      return new Response(null, {
        status: 302,
        headers: {
          location: target,
          "cache-control": "no-store",
          "x-robots-tag": "noindex, nofollow",
        },
      });
    }

    const lang = detectLang(request.headers.get("accept-language"));
    if (url.searchParams.has("picture") && (kind === "profile" || kind === "shared")) {
      const [, type, data] = PICTURE.exec((await describe(clean, env, lang).catch(() => undefined))?.image ?? "") ?? [];
      if (!data) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
      return new Response(request.method === "HEAD" ? null : Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { headers: { "content-type": type, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
    }
    const needsDescribe = kind === "legal" || kind === "shared" || kind === "profile" || kind === "jam" ||
      // A browser opening one of these needn't wait for the look-up (it says what it's after; a link preview doesn't).
      ((kind === "song" || kind === "album" || kind === "artist" || kind === "playlist") && (bot || !request.headers.has("sec-fetch-dest")));

    const [page, about] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" })),
      needsDescribe ? describe(clean, env, lang).catch(() => undefined) : undefined,
    ]);
    if (!page.headers.get("content-type")?.includes("text/html")) return page;

    const pageEvent =
      kind === "landing" ? "landing" :
      kind === "app" ? "app_open" :
      kind === "shared" ? "share_playlist" :
      kind === "profile" ? "share_profile" :
      kind === "jam" ? "share_jam" :
      undefined;
    if (pageEvent) record(pageEvent);

    const noindex = kind === "not-found" || kind === "app" || kind === "done" || kind === "callback" || kind === "jam";
    const status = kind === "not-found" ? 404 : 200;
    const canonicalUrl = `${CANONICAL_ORIGIN}${clean}`;

    if (kind === "landing") {
      try {
        const shell = bot ? LANDING_FALLBACK : `<noscript>${LANDING_FALLBACK}</noscript>`;
        // @ts-expect-error HTMLRewriter is Cloudflare's global, not in the app's types
        let rw = new HTMLRewriter()
          .on("#root", { element: (el: any) => el.setInnerContent(shell, { html: true }) })
          .on("body", { element: (b: any) => b.append(CF_BEACON, { html: true }) });
        if (bot) {
          rw = rw.on('link[rel="icon"]', {
            element: (l: any) => {
              l.setAttribute("type", "image/jpeg");
              l.setAttribute("sizes", "96x96");
              l.setAttribute("href", "/favicon-96.png?v=3");
            },
          });
        }
        return finishResponse(rw.transform(page), 200, request.method, false);
      } catch {
        return finishResponse(page, 200, request.method, false);
      }
    }

    try {
      // @ts-expect-error HTMLRewriter is Cloudflare's global, not in the app's types
      let rw = new HTMLRewriter();
      if (kind === "not-found") {
        rw = rw
          .on("title", { element: (t: any) => t.setInnerContent(esc(WORKER_COPY[lang].notFoundPageTitle)) })
          .on('meta[name="description"], meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], script[type="application/ld+json"]', { element: (m: any) => m.remove() })
          .on("head", { element: (h: any) => h.append('<meta name="robots" content="noindex, nofollow">', { html: true }) })
          .on("#root", { element: (el: any) => el.setInnerContent(`<noscript>${notFoundFallback(lang)}</noscript>`, { html: true }) });
      } else {
        // Strip homepage JSON-LD on all non-landing routes; update or remove canonical as appropriate.
        rw = rw.on('script[type="application/ld+json"]', { element: (s: any) => s.remove() });
        if (kind !== "callback") {
          rw = rw.on("body", { element: (b: any) => b.append(CF_BEACON, { html: true }) });
        }
        if (noindex) {
          rw = rw
            .on('link[rel="canonical"]', { element: (l: any) => l.remove() })
            .on("head", { element: (h: any) => h.append('<meta name="robots" content="noindex, nofollow">', { html: true }) });
        } else {
          rw = rw.on('link[rel="canonical"]', { element: (l: any) => l.setAttribute("href", canonicalUrl) });
        }
        if (about) {
          rw = rw
            .on("title", { element: (t: any) => t.setInnerContent(`${esc(about.title)} · Mixtape`) })
            .on('meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]', { element: (m: any) => m.remove() })
            .on("head", { element: (h: any) => h.append(buildMetaTags(canonicalUrl, about), { html: true }) });
        }
      }
      return finishResponse(rw.transform(page), status, request.method, noindex);
    } catch {
      return finishResponse(page, status, request.method, noindex);
    }
  },
};

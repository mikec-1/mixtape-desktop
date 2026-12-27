import { Innertube, Misc, Parser, Platform, YTMusic, YTNodes } from "youtubei.js/web";
import { fetch, inApp, itunes, web, webHeaders } from "./http";
import { t as tr } from "./i18n";
import { create } from "zustand";
import { safeJson, safeLsSet } from "./storage";
import { emitTo, listen } from "@tauri-apps/api/event";

// youtubei.js needs a JS evaluator to decipher stream URLs; the webview is one.
Platform.shim.eval = (data) => new Function(data.output)();

// Requests go through Rust (plugin-http): no CORS, and they come from the user's own IP.
// plugin-http adds the webview's Origin (localhost:1420) which YouTube 403s; an empty Origin
// removes it (needs the "unsafe-headers" feature). A plain Headers object keeps forbidden names.
// Now and then YouTube holds calls ~9 s and answers with its "Sorry…" page, while the same call sent again
// mostly comes back at once. So a call to its API goes again every 2 s it hasn't answered, four goes at
// most: the first good answer wins, and a bad one counts only once none are still out.
// origin: none for everyone's calls; www.youtube.com for signed-in ones, which their SAPISIDHASH is worked out for.
const fetchAs = (origin: string): typeof globalThis.fetch => (input, init) => {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set("origin", origin);
  if (origin) headers.set("x-origin", origin);
  const go = (signal?: AbortSignal) => fetch(input, { ...init, headers, signal: signal ?? init?.signal });
  if (!String(input instanceof Request ? input.url : input).includes("/youtubei/")) return go();
  if (init?.signal?.aborted) return Promise.reject(init.signal.reason);
  return new Promise((done, fail) => {
    let sent = 0, out = 0, over = false, timer: ReturnType<typeof setTimeout>;
    const ctrls: AbortController[] = [], caps: ReturnType<typeof setTimeout>[] = [];
    const onCallerAbort = () => end(() => fail(init!.signal!.reason));
    init?.signal?.addEventListener("abort", onCallerAbort, { once: true });
    const end = (then: () => void, winner?: AbortController) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      caps.forEach(clearTimeout);
      init?.signal?.removeEventListener("abort", onCallerAbort);
      for (const c of ctrls) if (c !== winner) c.abort();
      then();
    };
    const send = () => {
      if (over) return;
      sent++, out++;
      if (sent < 4) timer = setTimeout(send, 2000);
      const ctrl = new AbortController();
      ctrls.push(ctrl);
      const cap = setTimeout(() => ctrl.abort(), 15_000);
      caps.push(cap);
      go(ctrl.signal).then(
        (r) => (clearTimeout(cap), --out, (r.ok || !out) && end(() => done(r), r.ok ? ctrl : undefined)),
        (e) => (clearTimeout(cap), --out || end(() => fail(e))),
      );
    };
    send();
  });
};
const ytFetch = fetchAs("");

// Made on first use, so the mini and menu bar players, which only borrow helpers from here and can't fetch,
// never try to reach YouTube. Browse/search/home skip the ~2 MB player JS; only playback deciphering loads it.
let made: ReturnType<typeof Innertube.create> | undefined;
let madePlayer: ReturnType<typeof Innertube.create> | undefined;
const yt = { then: (ok, no) => (made ??= Innertube.create({ fetch: ytFetch, retrieve_player: false }).catch((e) => { made = undefined; throw e; })).then(ok, no) } as PromiseLike<Innertube>;
const ytPlayer = { then: (ok, no) => (madePlayer ??= Innertube.create({ fetch: ytFetch, retrieve_player: true }).catch((e) => { madePlayer = undefined; throw e; })).then(ok, no) } as PromiseLike<Innertube>;

export type Artist = { id?: string; name: string };

// YouTube Music keeps some artists' old names ("Santan Dave", now "Dave"; "Digga D", now "Digga"). Apple Music
// has the new name and keeps the old one as an older artist of its own, so a name changes only when Apple's
// top artist for it is a shorter form of it (its first or last words) and Apple lists the old name too: an
// artist Apple doesn't know stays as it is. Only names of two words or more are asked, each once ever (kept).
// ponytail: renames that aren't a shorter form ("Kanye West" to "Ye") stay old; a list could cover those.
export const useNames = create<Record<string, string>>(() => safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("names") : null, {}));
// An artist from Deezer is kept by id instead, spelled as they spell it themselves (deezer.ts original).
export const nameOf = (name: string, id = "") => useNames.getState()[id] || useNames.getState()[name] || name;
export const keepNames = (found: Record<string, string>) => (useNames.setState(found), safeLsSet("names", JSON.stringify(useNames.getState())));
const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);
export function newName(name: string, apple: string[]) {
  const w = words(name), t = words(apple[0] ?? ""), n = t.length;
  const shorter = n > 0 && n < w.length && (t.every((x, i) => x === w[i]) || t.every((x, i) => x === w[w.length - n + i]));
  return shorter && apple.some((a) => a.toLowerCase() === name.toLowerCase()) ? apple[0] : name;
}
if (import.meta.env.DEV) console.assert(([["Santan Dave", ["Dave", "Santan Dave", "Dave Santana"], "Dave"], ["Digga D", ["Digga", "Digga D", "Special D."], "Digga"], ["Pashanim", ["Pashanim", "seller pashanim"], "Pashanim"], ["Lil Baby", ["Lil Baby", "Lil Baby"], "Lil Baby"], ["Dave Smith", ["Dave", "Dave Smith"], "Dave"], ["Dave Smith", ["Dave Smith", "Dave"], "Dave Smith"], ["Nobody Known", [], "Nobody Known"], ["Lanco Da Cartel", ["Lanco"], "Lanco Da Cartel"]] as const).every(([n, a, want]) => newName(n, [...a]) === want), "newName");
const asked = new Map<string, Promise<void>>();
export const checkNames = (names: string[]) =>
  Promise.all([...new Set(names)].filter((n) => !(n in useNames.getState()) && words(n).length > 1).map((n) => {
    if (!asked.has(n)) asked.set(n, itunes("search", { term: n, entity: "musicArtist", limit: "5" }, true).then((r) => {
      const now = newName(n, r.map((a) => a.artistName));
      keepNames({ [n]: now === n ? "" : now });
    }, () => void asked.delete(n)));
    return asked.get(n);
  })).then(() => {});
// A page waits this long at most for names it hasn't checked yet; the rest arrive for next time.
const within = (p: Promise<unknown>, ms = 1500) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);
// rec: added by Smart Shuffle. at: when it was added to the list it's in (a playlist, Liked Songs).
// file: a song on this computer (local.ts), by its path; it plays from disk and isn't on YouTube.
// albumId opens its album; album "" means it was looked for and there's none (store.ts fill).
export type VaultMeta = { uploaderId?: string; source?: string; recording: string; artist: string; era?: string; mode: "snapshot" | "live" | "test"; verification?: "developer" | "community" | "listener" | null };
export type Track = { id: string; title: string; artists: Artist[]; album?: string; albumId?: string; thumb?: string; duration?: string; explicit?: true; rec?: true; auto?: true; fresh?: true; at?: number; file?: string; isrc?: string; local?: true; stranger?: true; mixtape?: true; exact?: true; vault?: VaultMeta; via?: { title: string; by: string } }; // via: a mix's new find, and the song of yours whose radio found it (Now Playing's "You and This Song"); rec: a Smart Shuffle pick; auto: added by Autoplay; fresh: queued as new-to-you on a Nonstop station; stranger: a YouTube upload by a channel YouTube hasn't verified, whatever it's named; isrc: a Spotify song's (or a file Shazam heard), to find it on YouTube by; mixtape: boosted by Mixtape community plays; exact/vault: exact-source recording that must never be substituted by clean-copy, released-cut, or cross-provider fallback
export type Album = { id: string; title: string; year?: string; by?: string; thumb?: string; kind?: string; at?: number }; // at: when you saved it

// YT Music image URLs end in a size spec (=w60-h60-l90-rj, =s120…); ask for the size we draw at. A
// downloaded song's artwork (offline.ts sets covers.local) comes from disk instead, at any size.
export const covers: { local?: (url: string, w: number) => string | undefined } = {};
export const artBase = (url: string) => url.replace(/=(w\d+-h\d+|s\d+)[^/]*$/, "");
// Deezer's covers take any size in the path (/1000x1000-000000-80-0-0.jpg); Spotify's come at 640, 300
// and 64 (the code before the picture's id).
export const sizedArt = (url: string, w: number, h = w) => (url.includes("dzcdn.net") ? url.replace(/\/\d+x\d+-/, `/${w}x${h}-`) : url.includes("i.scdn.co") ? (w <= 300 ? url.replace("ab67616d0000b273", "ab67616d00001e02") : url) : url.replace(/=(w\d+-h\d+|s\d+)[^/]*$/, `=w${w}-h${h}-l90-rj`));
export const art = (url: string | undefined, w: number, h = w) => url && (covers.local?.(url, w) ?? sizedArt(url, w, h));

// YT Music links only the artists it has a page for; the rest are plain text in the same line ("Jazeek &
// Luciano" with only Jazeek linked). Every name in text becomes an artist, in the order written: a linked
// one with its page, the others split at , & + x feat. ft. with vs., and given a page by search when
// opened (artistByName). A linked name is never split ("Mumford & Sons").
export const SEP = /\s*(?:,|&|\+|\s+x\s+|\bfeat\.?(?=\s)|\bft\.?(?=\s)|\bfeaturing\b|\bwith\b|\bvs\.?(?=\s))\s*/i;
// Bands with a , & + or "and" in their name, kept whole wherever a credit is split.
const BANDS = "earth, wind & fire|tyler, the creator|crosby, stills(?:, nash)? & (?:nash|young)|emerson, lake & palmer|blood, sweat & tears|peter, paul and mary|florence \\+ the machine|simon & garfunkel|hall & oates|kool & the gang|sam & dave|mumford & sons|echo & the bunnymen|chase & status|above & beyond|years & years|king gizzard (?:&|and) the lizard wizard|tom petty (?:&|and) the heartbreakers|bob marley (?:&|and) the wailers|marina (?:&|and) the diamonds|hootie (?:&|and) the blowfish|huey lewis (?:&|and) the news|joan jett (?:&|and) the blackhearts|nick cave (?:&|and) the bad seeds|edward sharpe (?:&|and) the magnetic zeros|siouxsie (?:&|and) the banshees|sly (?:&|and) the family stone|the mamas (?:&|and) the papas|kc (?:&|and) the sunshine band|florence (?:&|and) the machine";
// Plus the ones found since (local.ts wholeActs), kept.
const learnt: string[] = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("acts") : null, []);
const actsRe = () => new RegExp(`(?<![\\p{L}\\p{N}])(?:${[BANDS, ...learnt.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))].join("|")})(?![\\p{L}\\p{N}])`, "giu");
let ACTS = actsRe();
export const learnAct = (name: string) => void (learnt.includes(name) || (learnt.push(name), safeLsSet("acts", JSON.stringify(learnt)), (ACTS = actsRe())));
// A credit's artists in order: "Drake, 21 Savage & Future" is three, "Tyler, The Creator" one.
export function credits(text: string) {
  const acts: string[] = [];
  return text.replace(ACTS, (m) => `\0${acts.push(m) - 1}\0`).split(SEP).map((x) => x.replace(/\0(\d+)\0/g, (_, i) => acts[+i]).trim()).filter(Boolean);
}
export function withUnlinked(linked: Artist[], text = ""): Artist[] {
  const marks: [number, Artist][] = [];
  let left = text;
  for (const a of linked) {
    const at = left.indexOf(a.name);
    if (at >= 0) left = left.slice(0, at) + "\0".repeat(a.name.length) + left.slice(at + a.name.length);
    marks.push([at < 0 ? text.length : at, a]);
  }
  for (const m of left.matchAll(/[^\0]+/g)) for (const name of splits(m[0])) marks.push([m.index + m[0].indexOf(name), { name }]);
  return marks.sort((a, b) => a[0] - b[0]).map(([, a]) => ({ ...a, name: nameOf(a.name) }));
}
const splits = (text: string) => credits(text).filter((x) => !STAT.test(x));
// Not names: a count ("1.2M plays"), a year, a length.
const STAT = /^([\d.,]+[KMB]?\s+\w+|\d{4}|\d+:\d\d(:\d\d)?)$/i;
// The part of a list item's second line that holds its artists ("Jazeek & Luciano • STARBOYZ • 2:38"):
// the first, after any word for what the item is ("Song • …").
const KINDS = /^(song|video|single|ep|album|episode|podcast|playlist)$/i;
const artistLine = (text = "") => text.split(" • ").find((p) => !KINDS.test(p.trim())) ?? "";

// Parses a length string ("3:45" or "1:02:15") into seconds.
export function parseSecs(d?: string): number | undefined {
  if (!d) return undefined;
  const parts = d.trim().split(":").map(Number);
  if (parts.some(isNaN)) return undefined;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return undefined;
}

// YT Music marks explicit songs with a small badge beside the title.
const explicit = (badges?: Iterable<unknown> | null) =>
  [...(badges ?? [])].some((b) => (b as YTNodes.MusicInlineBadge).icon_type === "MUSIC_EXPLICIT_BADGE") ? { explicit: true as const } : {};
// A song's plays as YouTube Music last showed them ("308M plays" in a search row), by id, to rank search by.
const playsOf = new Map<string, number>();
const notePlays = (id: string, text = "") => { const m = /^([\d.]+)([KMB]?) plays?$/i.exec(text.trim()); if (m) playsOf.set(id, +m[1] * ({ K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()] ?? 1)); };
// YT Music often credits only the main artist and names the rest in the title ("CONNECTED (feat. reezy)"): like Spotify,
// they move to the artists, after the credited ones.
const FEAT = /\s*[([]\s*(?:feat|ft|featuring)\b\.?\s+([^)\]]+)[)\]]/i;
export function featured<T extends { title: string; artists: Artist[] }>(t: T): T {
  const m = FEAT.exec(t.title), have = new Set(t.artists.map((a) => a.name.toLowerCase()));
  return m ? { ...t, title: t.title.replace(FEAT, "").trim(), artists: [...t.artists, ...credits(m[1]).filter((n) => !have.has(n.toLowerCase())).map((name) => ({ name: nameOf(name) }))] } : t;
}
// youtubei.js only reads s.album from earlier flex columns, missing albums shifted into flex_columns[3] when YT Music inserts a plays column ("1.3B plays").
export function itemAlbum(s: { album?: { name?: string; id?: string }; flex_columns?: { title?: { runs?: unknown[] } }[] }): { name: string; id?: string } | undefined {
  if (s.album?.name) return { name: s.album.name, id: s.album.id };
  for (const col of s.flex_columns?.slice(1) ?? []) {
    for (const run of col.title?.runs ?? []) {
      const r = run as { text?: string; endpoint?: { payload?: { browseId?: string } } };
      const browseId = r.endpoint?.payload?.browseId;
      if (r.text && typeof browseId === "string" && browseId.startsWith("MPRE")) {
        return { name: r.text, id: browseId };
      }
    }
  }
  return undefined;
}
const toTracks = (items: YTNodes.MusicResponsiveListItem[] = [], feat = featured): Track[] =>
  items.flatMap((s) => {
    const al = itemAlbum(s);
    // Search and chart lists mix in artists and albums; only songs and videos play.
    return (s.id && notePlays(s.id, s.flex_columns?.[2]?.title?.text), s.id) && (s.item_type === "song" || s.item_type === "video" || s.item_type === "non_music_track" || !s.item_type)
      ? [feat({
          id: s.id,
          title: s.title ?? "",
          // Videos have authors.
          artists: withUnlinked((s.artists ?? s.authors ?? (s.author && [s.author]))?.map((a) => ({ name: a.name, id: a.channel_id })) ?? [], artistLine(s.flex_columns?.[1]?.title?.text)),
          album: al?.name,
          albumId: al?.id,
          thumb: s.thumbnails?.[0]?.url,
          duration: s.duration?.text,
          ...explicit(s.badges),
        })]
      : [];
  });

// Albums, singles and playlists come as cards (MusicTwoRowItem) on pages and as rows in search.
type Item = YTNodes.MusicTwoRowItem | YTNodes.MusicResponsiveListItem;
const thumbOf = (a: Item) => (a.is(YTNodes.MusicTwoRowItem) ? a.thumbnail : a.thumbnails)?.[0]?.url;
const KIND = /^(Single|EP|Album|Playlist)$/i;

const toAlbums = (items: Item[] = []): Album[] =>
  items.flatMap((a) => {
    if (!a.id) return [];
    // The subtitle reads "Album • Artist • 2021"; its first part says which kind.
    const parts = a.subtitle?.toString().split(" • ") ?? [];
    const kind = parts.find((p) => KIND.test(p));
    const title = a.is(YTNodes.MusicTwoRowItem) ? a.title.toString() : (a.title ?? "");
    const by = (a.artists ?? (a.author && [a.author]))?.map((x) => nameOf(x.name)).join(", ") || parts.map((n) => nameOf(n)).find((p) => !KIND.test(p) && !/^\d{4}$/.test(p));
    return [{ id: a.id, title, year: a.year, by, thumb: thumbOf(a), kind }];
  });

export type SearchArtist = { id: string; name: string; thumb?: string };
const toArtists = (items: Item[] = []): SearchArtist[] =>
  items.flatMap((a) => {
    const name = a.is(YTNodes.MusicTwoRowItem) ? a.title.toString() : (a.name ?? a.title);
    return a.id?.startsWith("UC") && name ? [{ id: a.id, name: nameOf(name), thumb: thumbOf(a) }] : [];
  });

// An artist page's Videos shelf: cards, without lengths.
const toVideos = (items: YTNodes.MusicTwoRowItem[] = []): Track[] =>
  items.flatMap((v) => (v.id ? [featured({ id: v.id, title: v.title.toString(), artists: (v.artists ?? (v.author ? [v.author] : [])).map((a) => ({ name: nameOf(a.name), id: a.channel_id })), thumb: v.thumbnail[0]?.url })] : []));

// A search reply's list, and one shelf (Albums, Artists…) of an "all kinds" reply.
const searchItems = (r: YTMusic.Search) => r.contents?.filterType(YTNodes.MusicShelf).flatMap((x) => x.contents.filterType(YTNodes.MusicResponsiveListItem)) ?? [];
// The "All" search's results of one kind. YouTube Music used to group them in titled shelves and now sends one
// flat list of single items, so both are read and sorted by kind (the top result's related uploads are left out).
const ofKind = (r: YTMusic.Search, kind: string) =>
  [...(r.contents?.filterType(YTNodes.MusicShelf) ?? []), ...(r.contents?.filterType(YTNodes.ItemSection) ?? [])].flatMap((x) => x.contents?.filterType(YTNodes.MusicResponsiveListItem) ?? []).filter((x) => x.item_type === kind);

// Something a search found, to open (an artist or album) or play (a song): the top result and the suggestions.
export type Hit = { id: string; title: string; sub: string; thumb?: string; track?: Track };
const toHits = (items: YTNodes.MusicResponsiveListItem[]): Hit[] =>
  items.flatMap((x) =>
    x.item_type === "artist" ? toArtists([x]).map((a) => ({ id: a.id, title: a.name, sub: "Artist", thumb: a.thumb }))
    : x.item_type === "album" || x.item_type === "playlist" ? toAlbums([x]).map((a) => ({ id: a.id, title: a.title, sub: [a.kind ?? "Album", a.by].filter(Boolean).join(" • "), thumb: a.thumb }))
    : toTracks([x]).map((t) => ({ id: t.id, title: t.title, sub: [x.item_type === "video" ? "Video" : "Song", t.artists.map((a) => a.name).join(", ")].join(" • "), thumb: t.thumb, track: t })),
  );

// YT Music sometimes credits a single's other artists only on its release ("BLACK": four on the song, four more on the single).
// The release's artists the song is missing, each release asked once a launch.
const releaseBy = new Map<string, Promise<Artist[]>>();
export async function releaseArtists(t: Track): Promise<Artist[]> {
  if (!t.albumId || t.album?.toLowerCase() !== t.title.toLowerCase()) return [];
  if (!releaseBy.has(t.albumId)) releaseBy.set(t.albumId, collection(t.albumId).then((c) => c.by, () => []));
  return (await releaseBy.get(t.albumId)!).filter((a) => !t.artists.some((b) => b.name.toLowerCase() === a.name.toLowerCase()));
}
const popular = (query: string): Promise<Track[]> => itunes("search", { term: query, entity: "song", limit: "3" }, true).then((r) => Promise.all(r.map((a: any) => onYT(a.trackName, a.artistName))), (): (Track | undefined)[] => []).then((ys) => ys.filter((y): y is Track => !!y));
// Like Spotify, the songs that match every word go first, most played first; the rest follow in YouTube's order.
const ranked = (query: string, ts: Track[]) => {
  const want = words(bare(query)), fits = (t: Track) => { const all = bare(`${t.title} ${t.artists.map((a) => a.name).join(" ")}`); return want.every((w) => all.includes(w)); };
  const plays = (t: Track) => playsOf.get(t.id) ?? 0;
  return [...new Map(ts.map((t) => [t.id, t])).values()].map((t, i) => [t, i] as const).sort(([a, i], [b, j]) => +fits(b) - +fits(a) || (fits(a) ? plays(b) - plays(a) : 0) || i - j).map(([t]) => t);
};
// The Songs tab: the same popular matches first, waited for 1.5 s at most once YouTube's list is in.
export async function searchSongs(query: string) {
  const apple = popular(query), ys = await searchKind(query, "song"), hits = await Promise.race([apple, new Promise<Track[]>((ok) => setTimeout(ok, 1500, []))]);
  return ranked(query, [...hits, ...ys]);
}
export async function search(query: string) {
  // YouTube Music ranks a song's exact name above popular ones ("friends" leaves Chase Atlantic out of its 20),
  // so Apple Music's three most popular matches go first, found on YouTube Music, when they arrive in time.
  const apple = popular(query);
  const music = (await yt).music;
  const [songs, all] = await Promise.all([music.search(query, { type: "song" }), music.search(query)]);
  const card = all.contents?.firstOfType(YTNodes.MusicCardShelf);
  const linked = card?.subtitle.runs?.flatMap((r) => { const id = (r as { endpoint?: { payload?: { browseId?: string } } }).endpoint?.payload?.browseId; return id?.startsWith("UC") ? [{ name: r.text, id }] : []; }) ?? [];
  // Only the names on top (the top result's, the first songs'), so a page opened next isn't left waiting behind them.
  const first = toTracks(searchItems(songs)).slice(0, 4), more: Artist[][] = [];
  let hits: Track[] = [];
  await within(Promise.all([apple.then((ys) => void (hits = ys)), checkNames([...(card?.on_tap?.payload as { browseId?: string } | undefined)?.browseId?.startsWith("UC") ? [card!.title.toString()] : [], ...linked.map((a) => a.name), ...toTracks(searchItems(songs)).slice(0, 3).flatMap((t) => t.artists.map((a) => a.name))]), ...first.map((t, i) => releaseArtists(t).then((a) => (more[i] = a)))]));
  const yts = toTracks(searchItems(songs)).map((t, i) => (more[i]?.length ? { ...t, artists: [...t.artists, ...more[i]] } : t)), found = ranked(query, [...hits, ...yts]);
  // The "top result" card: an artist or album opens, a song or video plays. Its subtitle reads "Song • Drake • Views • 2:53".
  const { browseId, videoId } = (card?.on_tap?.payload ?? {}) as { browseId?: string; videoId?: string };
  const sub = card?.subtitle.toString().split(" • ").map((n) => nameOf(n)).join(" • ") ?? "";
  const thumb = card?.thumbnail?.contents?.[0]?.url;
  // A video on top gives way to its released song from the songs list: the song's title in the video's, and its lead artist in the title or channel.
  // A song on top gives way to the most played match when that has ten times its plays ("friends": 502K against 308M).
  const said = bare(`${card?.title.toString()} ${sub}`), is = (t: Track) => said.includes(bare(t.title)) && said.includes(bare(t.artists[0]?.name ?? "\0"));
  const song = videoId && found[0] && found[0].id !== videoId && (playsOf.get(found[0].id) ?? 0) > 10 * (playsOf.get(videoId) ?? 0) ? found[0] : videoId && !found.some((t) => t.id === videoId) ? found.find(is) : undefined;
  const track: Track | undefined = videoId ? (found.find((t) => t.id === videoId) ?? featured({ id: videoId, title: card!.title.toString(), artists: withUnlinked(linked.map((a) => ({ ...a, name: nameOf(a.name) })), artistLine(sub)), thumb, duration: sub.split(" • ").find((p) => /^\d+:\d\d/.test(p)) })) : undefined;
  const top: Hit | undefined = song ? { id: song.id, title: song.title, sub: ["Song", ...song.artists.map((a) => a.name)].join(" • "), thumb: song.thumb, track: song } : card && (browseId || videoId) ? { id: (browseId ?? videoId)!, title: browseId?.startsWith("UC") ? nameOf(card.title.toString()) : card.title.toString(), sub, thumb, track } : undefined;
  return {
    top,
    songs: found,
    albums: toAlbums(ofKind(all, "album")),
    artists: toArtists(ofKind(all, "artist")),
    playlists: toAlbums(ofKind(all, "playlist")),
  };
}

type Kinds = { song: Track[]; video: Track[]; album: Album[]; playlist: Album[]; artist: SearchArtist[] };
export async function searchKind<K extends keyof Kinds>(query: string, type: K): Promise<Kinds[K]> {
  const items = searchItems(await (await yt).music.search(query, { type }));
  if (type !== "artist") return (type === "song" || type === "video" ? toTracks(items) : toAlbums(items)) as Kinds[K];
  // YouTube Music finds only a few artists by name, so the first one's "Fans might also like" follow, as on Spotify.
  const found = toArtists(items), fans = found[0] ? (await artist(found[0].id).catch(() => undefined))?.fans ?? [] : [];
  return [...found, ...fans.filter((f) => !found.some((a) => a.id === f.id))] as Kinds[K];
}

const UPLOAD_NOISE = /\b(?:official(?:\s+music|\s+lyric)?\s*(?:video|audio|visuali[sz]er)|lyric\s*video|lyrics?|audio|video|visuali[sz]er|hd|hq|4k|full\s*(?:song|audio))\b/i;
const UPLOAD_KEEP = /\b(?:remix|rmx|tiktok|tik\s*tok|edit|slowed|sped\s*up|speed\s*up|nightcore|live|acoustic|reverb|bass|hardstyle|club|mix|version|flip|rework|vip|mashup|extended|feat|ft|featuring)\b/i;

// Extract artist credits and a clean song title from fan uploads like "Summer Cem & JURI - DRINNE (TIKTOK REMIX)(Lyrics) 🎧 \"...\"".
export function parseUploadMeta(rawTitle: string, _uploader = ""): { title: string; artists: Artist[] } | undefined {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(rawTitle.trim());
  if (!m) return undefined;
  const left = m[1].trim(), right = m[2].trim();
  if (left.length < 2 || left.length > 70 || /^[([#]/.test(left)) return undefined;
  if (/^(official|lyrics?|audio|video|full|remix|tiktok|tik\s*tok|edit|prod\.?)\b/i.test(left)) return undefined;
  const preEmoji = right.replace(/\s*[\p{Extended_Pictographic}].*$/u, "").trim();
  let cleanTitle = (preEmoji || right)
    .replace(/\s*["„“][^"“”]{3,}["“”]?\s*$/, "")
    .replace(/\s*[([]([^)\]]+)[)\]]/g, (full, inner: string) => (UPLOAD_NOISE.test(inner) && !UPLOAD_KEEP.test(inner) ? "" : full))
    .replace(/(?:\s*[|/]{1,2}\s*|\s+[-–—]\s+)(?:official(?:\s+music|\s+lyric)?\s*(?:video|audio)|lyric\s*video|lyrics?|audio|video|hd|hq|4k)\b.*$/i, "")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleanTitle) return undefined;
  const artists = credits(left).map((name) => ({ name: nameOf(name) }));
  if (!artists.length) return undefined;
  return featured({ title: cleanTitle, artists });
}

// Plain YouTube, for uploads that aren't on YouTube Music (remixes, sped-up versions, live sets). Anyone can name a
// channel "Drake" or "Drake - Topic" (AI songs and instrumentals under his name), so only a badge says it's theirs.
export async function searchYouTube(query: string, observe?: (video: YTNodes.Video) => void): Promise<Track[]> {
  const { results } = await (await yt).search(query, { type: "video" });
  return results.filterType(YTNodes.Video).map((v) => {
    observe?.(v);
    const raw = v.title.toString();
    const parsed = !v.author.is_verified_artist ? parseUploadMeta(raw, v.author.name) : undefined;
    return {
      id: v.video_id,
      title: parsed ? parsed.title : raw,
      artists: parsed ? parsed.artists : [{ name: v.author.name, id: v.author.id }],
      duration: v.duration.text,
      thumb: v.thumbnails[0]?.url,
      ...(!v.author.is_verified && !v.author.is_verified_artist && { stranger: true as const }),
    };
  });
}

// Read public upload metadata only. Keep channel identity even when the feed omits the byline.
export async function vaultChannelUploads(id: string, signal: AbortSignal) {
  if (!/^UC[\w-]{22}$/.test(id)) return [];
  const channel = await (await yt).getChannel(id);
  signal.throwIfAborted();
  const first = await channel.getVideos();
  let page: typeof first | Awaited<ReturnType<typeof first.getContinuation>> = first;
  const rows = [];
  for (let n = 0; n < 3; n++) {
    for (const v of page.videos) {
      if (v instanceof YTNodes.Video) {
        if (v.author?.id?.startsWith("UC") && v.author.id !== id) continue;
        rows.push({ source: "yt:" + v.video_id, title: v.title.toString(), uploader: v.author?.name,
          seconds: v.duration?.seconds, description: v.description_snippet?.toString(), views: v.view_count?.toString(),
          available: v.is_live || v.is_upcoming ? false : undefined });
      } else if (v instanceof YTNodes.LockupView && v.content_type === "VIDEO" && v.metadata?.title) {
        rows.push({ source: "yt:" + v.content_id, title: v.metadata.title.toString() });
      }
    }
    if (n === 2 || !page.has_continuation || signal.aborted) break;
    const next = await page.getContinuation().catch(() => undefined);
    if (!next) break;
    page = next;
  }
  return rows;
}

// A song and its music video are one song here (Mixtape plays no video): the video gives way to the song, and a
// video with no song beside it shows as a song.
const oneEach = (hs: Hit[]) => {
  const same = (a: Track, b: Track) => bare(a.title) === bare(b.title) && a.artists.some((x) => b.artists.some((y) => bare(x.name) === bare(y.name)));
  const video = (h: Hit) => h.sub.startsWith("Video");
  return hs.filter((h) => !(video(h) && hs.some((o) => !video(o) && o.track && same(o.track, h.track!)))).map((h) => (video(h) ? { ...h, sub: h.sub.replace(/^Video/, "Song") } : h));
};
// What the search box suggests as you type: a few artists, albums and songs, then completed searches.
export async function suggestions(query: string): Promise<{ hits: Hit[]; text: string[] }> {
  const sections = await (await yt).music.getSearchSuggestions(query).catch(() => []);
  const all = sections.flatMap((s) => [...s.contents]);
  return {
    hits: oneEach(toHits(all.filter((c): c is YTNodes.MusicResponsiveListItem => c.is(YTNodes.MusicResponsiveListItem)))),
    text: [...new Set(all.flatMap((c) => (c.is(YTNodes.SearchSuggestion) ? [c.suggestion.toString()] : [])))],
  };
}

export type Shelf = { title: string; tracks: Track[]; albums: Album[]; artists?: SearchArtist[] };

// The YT Music start page: its home shelves (two pages of them) followed by Explore's.
let homeFeed: ReturnType<typeof loadHome> | undefined;
// Fetched once per launch, so going back Home is instant. A failed load is retried next time.
export const home = () =>
  (homeFeed ??= loadHome().then(
    (s) => (safeLsSet("home", JSON.stringify(s)), s),
    (e) => ((homeFeed = undefined), Promise.reject(e)),
  ));
// Last launch's Home: drawn instantly, and all there is when offline.
export let lastHome: Shelf[] | undefined = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("home") : null, undefined);

async function loadHome(): Promise<Shelf[]> {
  const music = (await yt).music;
  const [feed, explore, mine] = await Promise.all([
    music.getHomeFeed(),
    music.getExplore(),
    ytOn("personal") ? myHome().catch((e) => (console.warn("Your own Home didn't load:", String(e)), [])) : [],
  ]);
  // Connected: your own Home's shelves come first, then Explore's (everyone's home shelves only if yours had none).
  const raw = [...(mine.length ? [] : feed.sections ?? []), ...(explore.sections ?? [])];
  const parse = (s: (typeof raw)[number]): Shelf[] => {
    if (!s.is(YTNodes.MusicCarouselShelf)) return [];
    const shelf = {
      title: s.header?.title?.text ?? "",
      tracks: toTracks(s.contents.filterType(YTNodes.MusicResponsiveListItem)),
      // Only things with a page of tracks: no artists, music videos or genre buttons.
      albums: toAlbums(s.contents.filterType(YTNodes.MusicTwoRowItem).filter((i) => i.item_type === "album" || i.item_type === "playlist")),
    };
    return shelf.tracks.length || shelf.albums.length ? [shelf] : [];
  };
  const first = raw.flatMap(parse);
  // Skip the extra sequential continuation round-trip when Home already has enough playlist shelves.
  const ready = first.filter((s) => s.albums.filter((a) => !a.id.startsWith("MPRE")).length >= 4).length >= 3;
  const extra = !mine.length && !ready && feed.has_continuation ? await feed.getContinuation().then((c) => (c?.sections ?? []).flatMap(parse), () => []) : [];
  return [...mine, ...first, ...extra];
}
// Your own Home, as the TV app's Music page shows it ("Recommended", "Artist mixes for you"): shelves of tiles, songs and
// playlists. The TV app has no FEmusic_home.
async function myHome(): Promise<Shelf[]> {
  return dig(await tv({ browseId: "FEtopics_music" }), "shelfRenderer").flatMap((s) => {
    const tiles = dig(s, "tileRenderer");
    const shelf = {
      title: said(dig(s, "avatarLockupRenderer")[0]?.title) || said(s.title),
      tracks: tiles.filter((t) => t.contentType === "TILE_CONTENT_TYPE_VIDEO" && t.contentId && said(t.metadata?.tileMetadataRenderer?.title)).map(tileTrack),
      albums: tiles.filter((t) => /PLAYLIST|ALBUM/.test(t.contentType)).flatMap((t): Album[] => { const id = t.onSelectCommand?.browseEndpoint?.browseId; return id ? [{ id, title: said(t.metadata?.tileMetadataRenderer?.title), by: said(dig(t.metadata, "lineItemRenderer")[0]?.text) || undefined, thumb: t.header?.tileHeaderRenderer?.thumbnail?.thumbnails?.at(-1)?.url }] : []; }),
    };
    return shelf.title && (shelf.tracks.length || shelf.albums.length) ? [shelf] : [];
  });
}

const browse = async (body: Record<string, unknown>) => Parser.parseResponse((await (await yt).actions.execute("/browse", { ...body, client: "YTMUSIC" })).data);
const titleOf = (s: YTNodes.MusicShelf | YTNodes.MusicCarouselShelf) => (s.is(YTNodes.MusicShelf) ? s.title : s.header?.title)?.toString() ?? "";

// Chart lists are music videos, many of them uploads. Only ones from an artist's own channel stay, with no live
// cuts or edits, titled as the song is: "Future ft. Drake - Ya Hit (Official Music Video)" is "Ya Hit".
const TAGS = /\s*[([][^)\]]*\b(?:official|oficial|video|audio|lyrics?|visuali[sz]er|mv)\b[^)\]]*[)\]]/gi;
const official = (ts: Track[]) =>
  ts.flatMap((t) => {
    let title = t.title.replace(TAGS, "").replace(/\s+/g, " ").trim();
    if (!t.artists.some((a) => a.id) || /[([]live\b|\blive (?:at|from|on|in|session)\b|\b(?:cover|performance|reaction)\b/i.test(title) || stripVersion(title) !== title) return [];
    const [by, ...rest] = title.split(/\s+[-–—]\s+/);
    if (rest.length && t.artists.some((a) => by.toLowerCase().includes(a.name.toLowerCase()))) title = rest.join(" - ");
    return [{ ...t, title: title.replace(/^["“](.+)["”]$/, "$1") }];
  });
// Each one swapped for the song as released (with an album page), by the same artist under the same name once
// brackets and versions are off; left out when YouTube Music has no such song.
const bare = (s: string) => stripVersion(s).replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/[’‘]/g, "'").toLowerCase().trim();
const released = async (ts: Track[]) => {
  const ys = await Promise.all(official(ts).map(async (t) => t.albumId ? t : (await searchKind(`${t.artists[0].name} ${bare(t.title)}`, "song").catch(() => [])).find((y) => y.albumId && bare(y.title) === bare(t.title) && y.artists.some((a) => t.artists.some((b) => bare(a.name) === bare(b.name))))));
  return [...new Map(ys.flatMap((y) => (y ? [[y.id, y] as const] : []))).values()];
};
// A music video's song, as YT Music has it on its album: "LEA - Was denkst du wer du bist (Official Video)" is LEA's
// "Was denkst du wer du bist". The title's "Artist - " goes into the search, and the match is that title by the channel
// or one of those artists, or an artist a channel is named after ("KSI The Musical" is KSI), the same title exactly
// first ("Little Boy" over a compilation's "Little Boy (W2S DissTrack)"). A song already on an album, or a video with no song, stays as it is.
export const isAlternateVersion = (title: string) =>
  /\b(remix|rmx|tiktok|tik\s*tok|edit|slowed|sped\s*up|speed\s*up|nightcore|reverb|bass\s*boosted|hardstyle|jersey\s*club|mashup|bootleg|flip|rework|vip|live|acoustic|unplugged|instrumental|karaoke|cover|8d|extended|pitched|dub|club\s*mix|radio\s*edit|demo|reprise|session)\b/i.test(title);
const asSong = new Map<string, Promise<Track>>();
// The song each video turned out to be, so every list and the player show it the same: its name, artists, album
// and cover, on the video's own id and sound.
// Kept, so old plays and mixes show it at once next launch. ponytail: grows with every video played; prune if localStorage fills.
export const useSwaps = create<Record<string, Track>>(() => safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("swaps") : null, {}));
useSwaps.subscribe((s) => safeLsSet("swaps", JSON.stringify(s)));
const COMP_RE = /\b(various artists|now that'?s what i call|ministry of sound|filtr|digster|topsify|rap caviar)\b|^100%\s|\b(party|workout|gym|running|summer|winter|spring|autumn|top|hot|chart|viral|biggest|ultimate|essential|pure|clean|driving|club|throwback|late night|chill|uk rap|hip[- ]?hop|r&b|pop|rock|dance|rap)\s+(hits|bangers|anthems|vibes|jams|mix|classics|playlist)\b|\bfriday night\s+(?!lights\b)\w+|\bsaturday night\s+(hits|party|vibes|bangers|anthems|mix)\b|\b(best of|hits|anthems|bangers)\s+(19|20)\d{2}\b/i;
export const isCompilationAlbum = (album?: string) => !!album && COMP_RE.test(album);

export const shownAs = (t: Track, s?: Track): Track => (!s || isAlternateVersion(t.title) ? t : { ...t, title: s.title, artists: s.artists, album: s.album, thumb: s.thumb || t.thumb, explicit: s.explicit });
export function songOf(t: Track): Promise<Track> {
  if (t.albumId || t.file) return Promise.resolve(t);
  if (isAlternateVersion(t.title)) {
    if (useSwaps.getState()[t.id]) {
      useSwaps.setState((s) => {
        const next = { ...s };
        delete next[t.id];
        return next;
      }, true);
    }
    return Promise.resolve(t);
  }
  if (useSwaps.getState()[t.id]) return Promise.resolve(useSwaps.getState()[t.id]);
  if (!asSong.has(t.id)) {
    const [who, name] = / [-–] /.test(t.title) ? t.title.split(/ [-–] (.*)/s) : [t.artists[0]?.name ?? "", t.title];
    const by = [...who.split(SEP), ...t.artists.map((a) => a.name)].map((a) => bare(channel(a))).filter(Boolean);
    const look = (q: string) => searchKind(q, "song").then((ys) => { const hits = ys.filter((y) => y.albumId && bare(y.title) === bare(name) && y.artists.some((a) => by.some((b) => b === bare(a.name) || b.startsWith(`${bare(a.name)} `)))); const officialHits = hits.filter((y) => !isCompilationAlbum(y.album)); const pool = officialHits.length ? officialHits : hits; return pool.find((y) => y.title.toLowerCase() === name.trim().toLowerCase()) ?? pool[0]; }, () => undefined);
    // Without its brackets first, then with its round ones, since a feature can be what finds it ("Keep Up [Clean] (feat. JME)").
    asSong.set(t.id, look(`${who} ${bare(name)}`).then((y) => y ?? look(`${who} ${name.replace(/\s*\[[^\]]*\]/g, "")}`)).then((y) => (y && useSwaps.setState({ [t.id]: y }), y ?? t)));
  }
  return asSong.get(t.id)!;
}
// A playlist with its videos swapped for their songs, six searches at a time.
export async function asSongs(ts: Track[], stopped = () => false) {
  const out = [...ts];
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (i < out.length && !stopped()) { const j = i++; out[j] = await songOf(out[j]); } }));
  return out;
}
// Apple Music's 50 most-played songs in a country. The feed often answers 502/504 or hangs for half a minute,
// so each ask gets 4 s, a second ask, then the last chart it gave.
type AppleRow = { id: string; name: string; artistName: string };
const appleFeed = (cc: string, tries = 2, ms = 4000): Promise<AppleRow[]> => fetch(`https://rss.marketingtools.apple.com/api/v2/${cc}/music/most-played/50/songs.json`, { signal: AbortSignal.timeout(ms) }).then((r) => r.json()).then((d) => (safeLsSet(`apple-top-${cc}`, JSON.stringify(d.feed.results)), d.feed.results), () => (tries > 1 ? appleFeed(cc, tries - 1, ms) : safeJson(typeof localStorage !== "undefined" ? localStorage.getItem(`apple-top-${cc}`) : null, [])));
// Apple has no global chart, so global is the biggest markets' charts summed: 50 points for a number one, 1 for a fiftieth.
const MARKETS = ["us", "gb", "de", "fr", "br", "mx", "jp", "in", "au", "ca"];
let globalFeed: Promise<AppleRow[]> | undefined;
const appleGlobal = () => (globalFeed ??= (async () => {
  const score = new Map<string, [AppleRow, number]>();
  for (const rows of await Promise.all(MARKETS.map((cc) => appleFeed(cc, 1, 2200)))) rows.forEach((r, i) => score.set(r.id, [r, (score.get(r.id)?.[1] ?? 0) + 50 - i]));
  const out = [...score.values()].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([r]) => r);
  if (!out.length) globalFeed = undefined;
  return out;
})());
// An Apple Music song found on YouTube Music as released: the same name by the same lead artist, else that
// artist's album song whose name starts the same. Cached per visit so Home and Charts share results.
const ytSongCache = new Map<string, Promise<Track | undefined>>();
const onYT = (name: string, artistName: string) => {
  const key = `${bare(artistName.split(SEP)[0])}\0${bare(name)}`;
  const hit = ytSongCache.get(key);
  if (hit) return hit;
  const p = (async () => {
    const by = bare(artistName.split(SEP)[0]), hits = (await searchKind(`${artistName.split(SEP)[0]} ${bare(name)}`, "song").catch(() => [])).filter((y) => y.albumId && y.artists.some((a) => bare(a.name) === by));
    return hits.find((y) => bare(y.title) === bare(name)) ?? hits.find((y) => bare(y.title).startsWith(bare(name)));
  })().then((r) => {
    if (!r) ytSongCache.delete(key);
    return r;
  });
  ytSongCache.set(key, p);
  return p;
};
// That chart, each song found on YouTube Music as released: the same name by the same lead artist, else that
// artist's album song whose name starts the same. Empty when the feed fails.
const appleTop = async (country: string, limit = 50) => {
  const rows = (await (country === "ZZ" ? appleGlobal() : appleFeed(country.toLowerCase()))).slice(0, limit);
  const ys = await Promise.all(rows.map(({ name, artistName }) => onYT(name, artistName)));
  return [...new Map(ys.flatMap((y) => (y ? [[y.id, y] as const] : []))).values()];
};
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const TRENDING_THUMB = /^https:\/\/(lh3\.googleusercontent\.com|yt3\.googleusercontent\.com|i\.ytimg\.com|cdn-images\.dzcdn\.net)\//;
export function sanitizeTrendingTrack(t: Track): Track | undefined {
  if (t.file || !/^[A-Za-z0-9_-]{11}$/.test(t.id)) return undefined;
  const title = t.title.trim().slice(0, 200);
  const artists = t.artists
    .slice(0, 15)
    .map((a) => ({ name: a.name.trim().slice(0, 120), ...(a.id && a.id.trim().length <= 64 ? { id: a.id.trim() } : {}) }))
    .filter((a) => a.name.length > 0);
  if (!title || !artists.length) return undefined;
  const thumb = t.thumb && t.thumb.length <= 500 && TRENDING_THUMB.test(t.thumb) ? t.thumb : undefined;
  const album = t.album?.trim().slice(0, 200) || undefined;
  const albumId = t.albumId?.trim() && t.albumId.trim().length <= 64 ? t.albumId.trim() : undefined;
  const duration = t.duration && /^\d{1,2}:\d{2}(:\d{2})?$/.test(t.duration.trim()) ? t.duration.trim() : undefined;
  return {
    id: t.id,
    title,
    artists,
    ...(album ? { album } : {}),
    ...(albumId ? { albumId } : {}),
    ...(thumb ? { thumb } : {}),
    ...(duration ? { duration } : {}),
    ...(t.explicit ? { explicit: true as const } : {}),
  };
}
export async function recordTrendingPlay(t: Track) {
  if (!SUPABASE_URL || !navigator.onLine) return;
  const clean = sanitizeTrendingTrack(t);
  if (!clean) return;
  try {
    const { useAccount, token } = await import("./account");
    if (!useAccount.getState().user) return;
    const bearer = await token().catch(() => undefined);
    if (!bearer) return;
    await globalThis.fetch(`${SUPABASE_URL}/rest/v1/rpc/record_trending_play`, {
      method: "POST",
      headers: { ...webHeaders(bearer), "content-type": "application/json" },
      body: JSON.stringify({ p_track: clean }),
      keepalive: true,
    });
  } catch {}
}
const fetchServerTrending = async (country = "ZZ"): Promise<{ tracks: Track[]; stale: boolean } | undefined> => {
  if (!SUPABASE_URL) return undefined;
  try {
    const r = await globalThis.fetch(`${SUPABASE_URL}/rest/v1/rpc/get_trending`, {
      method: "POST",
      headers: { ...webHeaders(), "content-type": "application/json" },
      body: JSON.stringify({ p_country: country }),
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return undefined;
    const d = (await r.json()) as { tracks?: Track[]; stale?: boolean };
    return Array.isArray(d?.tracks) ? { tracks: d.tracks, stale: !!d.stale } : undefined;
  } catch {
    return undefined;
  }
};
const pushServerTrending = async (country: string, tracks: Track[]) => {
  if (!SUPABASE_URL || !tracks.length) return;
  const clean = tracks.slice(0, 20).map(sanitizeTrendingTrack).filter((x): x is Track => !!x);
  if (clean.length < 5) return;
  try {
    const { useAccount, token } = await import("./account");
    if (!useAccount.getState().user) return;
    const bearer = await token().catch(() => undefined);
    if (!bearer) return;
    await globalThis.fetch(`${SUPABASE_URL}/rest/v1/rpc/set_trending_global`, {
      method: "POST",
      headers: { ...webHeaders(bearer), "content-type": "application/json" },
      body: JSON.stringify({ p_country: country, p_tracks: clean }),
    });
  } catch {}
};
const refreshGlobalTrending = () =>
  appleTop("ZZ", 14)
    .then((ts) => (ts.length ? ts : exploreTrending()))
    .then((ts) => {
      if (ts.length) pushServerTrending("ZZ", ts);
      return ts;
    });
// Home's Trending Now: uses the server-cached + Mixtape-blended chart first, falling back to resolving the top 14 songs directly.
export let lastTrending: Track[] | undefined = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("trending-zz") : null, undefined);
let quickTrending: Promise<Track[]> | undefined;
export const trendingQuick = () =>
  (quickTrending ??= (async () => {
    const server = await fetchServerTrending("ZZ");
    if (server && server.tracks.length >= 6) {
      safeLsSet("trending-zz", JSON.stringify((lastTrending = server.tracks)));
      if (server.stale) void refreshGlobalTrending().catch(() => {});
      return server.tracks;
    }
    const ts = await refreshGlobalTrending();
    if (ts.length) safeLsSet("trending-zz", JSON.stringify((lastTrending = ts)));
    else quickTrending = undefined;
    return ts;
  })().catch((e) => {
    quickTrending = undefined;
    throw e;
  }));
const chartPages = new Map<string, ReturnType<typeof browse>>();
const chartPage = (country: string) =>
  (chartPages.get(country) ?? (() => {
    const p = browse({ browseId: "FEmusic_charts", formData: { selectedValues: [country] } }).catch((e) => (chartPages.delete(country), Promise.reject(e)));
    chartPages.set(country, p);
    return p;
  })());
export let lastTopArtists: SearchArtist[] | undefined = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("top-artists") : null, undefined);
export async function topArtists(country = "US"): Promise<SearchArtist[]> {
  const page = await chartPage(country);
  const shelves = [...(page.contents_memo?.getType(YTNodes.MusicCarouselShelf) ?? []), ...(page.contents_memo?.getType(YTNodes.MusicShelf) ?? [])];
  const artists = shelves.find((s) => /artist/i.test(titleOf(s)))?.contents;
  const out = toArtists([...(artists?.filterType(YTNodes.MusicResponsiveListItem) ?? []), ...(artists?.filterType(YTNodes.MusicTwoRowItem) ?? [])]);
  if (out.length) safeLsSet("top-artists", JSON.stringify((lastTopArtists = out)));
  return out;
}
// A country's charts ("ZZ" is global): its trending and top-video playlists opened up, top artists, then the other chart playlists.
export async function charts(country = "US"): Promise<Shelf[]> {
  const apple = appleTop(country);
  const page = await chartPage(country);
  const shelves = [...(page.contents_memo?.getType(YTNodes.MusicCarouselShelf) ?? []), ...(page.contents_memo?.getType(YTNodes.MusicShelf) ?? [])];
  const find = (title: RegExp) => shelves.find((s) => title.test(titleOf(s)))?.contents;
  const lists = find(/video chart/i)?.filterType(YTNodes.MusicTwoRowItem) ?? [];
  const trending = lists.find((i) => /trend/i.test(i.title.toString()));
  const top = lists.find((i) => /daily top|top 100 music video/i.test(i.title.toString()));
  const music = (await yt).music;
  const open = (i?: YTNodes.MusicTwoRowItem) => (i?.id ? music.getPlaylist(i.id).then((p) => toTracks(p.items.filterType(YTNodes.MusicResponsiveListItem)), () => []) : Promise.resolve([]));
  const artists = find(/artist/i);
  const shelf = (title: string, tracks: Track[], albums: Album[] = [], artistList?: SearchArtist[]) => ({ title, tracks, albums, artists: artistList });
  const [trendTracks, topVideos] = await Promise.all([
    apple.then(async (ts) => (ts.length ? ts : released(trending ? await open(trending) : await exploreTrending()))),
    open(top),
  ]);
  return [
    shelf("Trending", trendTracks),
    shelf("Top Artists", [], [], toArtists([...(artists?.filterType(YTNodes.MusicResponsiveListItem) ?? []), ...(artists?.filterType(YTNodes.MusicTwoRowItem) ?? [])])),
    shelf("Top Music Videos", official(topVideos).slice(0, 50)),
    shelf("Video Charts", [], toAlbums(lists.filter((i) => i !== trending && i !== top))),
    shelf("Genres", [], toAlbums(find(/genre/i)?.filterType(YTNodes.MusicTwoRowItem))),
  ].filter((s) => s.tracks.length || s.albums.length || s.artists?.length);
}

// Global charts have no trending playlist; Explore's trending shelf stands in.
const exploreTrending = async () => {
  const explore = await (await yt).music.getExplore().catch(() => undefined);
  const s = explore?.sections?.filterType(YTNodes.MusicCarouselShelf).find((s) => /trend/i.test(titleOf(s)) && !/podcast|episode|show/i.test(titleOf(s)));
  return toTracks(s?.contents.filterType(YTNodes.MusicResponsiveListItem));
};

// A genre's own page from YouTube Music's Moods & genres: its shelves of playlists and songs, found by the
// genre's first word ("R&B" finds "R&B & soul", "Electronic" finds "Dance & electronic").
export async function genre(name: string): Promise<Shelf[]> {
  const word = name.toLowerCase().split(/[^a-z&]+/)[0];
  const button = (await browse({ browseId: "FEmusic_moods_and_genres" })).contents_memo?.getType(YTNodes.MusicNavigationButton).find((b) => b.button_text.toLowerCase().split(/[^a-z&]+/).includes(word));
  const to = button?.endpoint?.payload;
  return to?.browseId ? shelvesAt(to) : [];
}
// YouTube Music's moods & genres, as its Explore page lists them; each one's page is shelvesAt it.
export type Mood = { title: string; browseId: string; params?: string };
export const moods = async (): Promise<Mood[]> => ((await browse({ browseId: "FEmusic_moods_and_genres" })).contents_memo?.getType(YTNodes.MusicNavigationButton) ?? []).flatMap((b) => (b.endpoint?.payload?.browseId ? [{ title: b.button_text, browseId: b.endpoint.payload.browseId, params: b.endpoint.payload.params }] : []));
// A mood's playlists, every shelf's in one list: YouTube Music's own.
export const moodLists = async (m: Mood) => unique((await shelvesAt(m)).flatMap((s) => s.albums));
async function shelvesAt(to: { browseId: string; params?: string }): Promise<Shelf[]> {
  const page = await browse({ browseId: to.browseId, params: to.params });
  return [...(page.contents_memo?.getType(YTNodes.MusicCarouselShelf) ?? []), ...(page.contents_memo?.getType(YTNodes.Grid) ?? [])].flatMap((s) => {
    const items = s.is(YTNodes.Grid) ? s.items : s.contents;
    const shelf = { title: s.is(YTNodes.Grid) ? ((s.header as { title?: { toString(): string } } | undefined)?.title?.toString() ?? "") : titleOf(s), tracks: toTracks(items.filterType(YTNodes.MusicResponsiveListItem)), albums: toAlbums(items.filterType(YTNodes.MusicTwoRowItem).filter((i) => i.item_type === "album" || i.item_type === "playlist")) };
    // Fewer than 4 makes a thin row, so it stays out, as Home's playlists do.
    return shelf.tracks.length >= 4 || shelf.albums.length >= 4 ? [shelf] : [];
  });
}

export const newReleases = async () => {
  const page = await browse({ browseId: "FEmusic_new_releases" });
  return unique(toAlbums([...(page.contents_memo?.getType(YTNodes.MusicTwoRowItem) ?? []), ...(page.contents_memo?.getType(YTNodes.MusicResponsiveListItem) ?? [])]));
};

// The counts YouTube Music shows under an artist's name, from its reply as sent (youtubei.js drops
// them): monthly audience ("75.1M monthly audience") and subscribers ("36.1M"). An artist with their own
// official channel has a header with a subscribe button; that's what verified means here.
type Raw = { runs?: { text?: string }[] };
const runs = (t?: Raw) => t?.runs?.map((r) => r.text).join("") || undefined;
// A shelf's "More" link: its whole list, as a page of its own (discography).
const moreOf = (s?: YTNodes.MusicShelf | YTNodes.MusicCarouselShelf) => {
  const p = (s?.is(YTNodes.MusicCarouselShelf) ? s.header?.more_content : s?.as(YTNodes.MusicShelf).bottom_button)?.endpoint?.payload;
  return p?.browseId ? { browseId: p.browseId as string, params: p.params as string | undefined } : undefined;
};

export async function artist(id: string) {
  const client = await yt;
  const reply = await client.actions.execute("/browse", { browseId: id, client: "YTMUSIC" });
  const a = new YTMusic.Artist(reply, client.actions);
  const h = reply.data as { header?: { musicImmersiveHeaderRenderer?: { monthlyListenerCount?: Raw; subscriptionButton?: { subscribeButtonRenderer?: { subscriberCountText?: Raw; longSubscriberCountText?: Raw } } }; musicVisualHeaderRenderer?: { monthlyListenerCount?: Raw; subscriptionButton?: { subscribeButtonRenderer?: { subscriberCountText?: Raw; longSubscriberCountText?: Raw } } } } };
  const raw = h.header?.musicImmersiveHeaderRenderer ?? h.header?.musicVisualHeaderRenderer;
  const subs = raw?.subscriptionButton?.subscribeButtonRenderer;
  const listeners = runs(raw?.monthlyListenerCount)?.replace(/\s*monthly (audience|listeners?)$/i, "");
  const subscribers = runs(subs?.subscriberCountText)?.replace(/\s*subscribers?$/i, "");
  const header = a.header?.as(YTNodes.MusicImmersiveHeader, YTNodes.MusicVisualHeader);
  // Shelves by title; YouTube Music renames them now and then ("Fans might also like").
  const section = (title: RegExp) => a.sections.find((s) => title.test((s.is(YTNodes.MusicShelf) ? s.title : s.header?.title)?.toString() ?? ""));
  const cards = (title: RegExp) => section(title)?.contents.filterType(YTNodes.MusicTwoRowItem);
  const top = section(/^top songs/i);
  const more = top?.is(YTNodes.MusicShelf) ? (top.endpoint ?? top.bottom_button?.endpoint)?.payload?.browseId : undefined;
  await within(checkNames([header?.title.text ?? ""]));
  return {
    name: nameOf(header?.title.text ?? ""),
    listeners,
    subscribers,
    verified: !!subs,
    about: header?.is(YTNodes.MusicImmersiveHeader) ? header.description?.text : undefined,
    banner: (Array.isArray(header?.thumbnail) ? header.thumbnail : header?.thumbnail?.contents)?.[0]?.url,
    // The page lists five, without their lengths; more is the whole list's playlist (topSongs).
    songs: toTracks(top?.contents.filterType(YTNodes.MusicResponsiveListItem)),
    more: more as string | undefined,
    albums: toAlbums(cards(/^albums/i)),
    albumsMore: moreOf(section(/^albums/i)),
    singles: toAlbums(cards(/^singles/i)),
    singlesMore: moreOf(section(/^singles/i)),
    videos: toVideos(cards(/^videos/i)),
    featured: toAlbums(cards(/^featured on/i)),
    appearsOn: toAlbums(cards(/^appears on/i)),
    fans: toArtists(cards(/^fans (might )?also like/i)),
  };
}

// All of an artist's albums, or singles: the page behind a shelf's More.
export async function discography(browseId: string, params?: string): Promise<Album[]> {
  const client = await yt;
  const reply = await client.actions.execute("/browse", { browseId, params, client: "YTMUSIC" });
  return unique(toAlbums(Parser.parseResponse(reply.data).contents_memo?.getType(YTNodes.MusicTwoRowItem)));
}
const unique = (albums: Album[]) => [...new Map(albums.map((a) => [a.id, a])).values()];

// An artist's most played songs, with their lengths and albums: the first page of their top songs list.
export async function topSongs(id: string, limit = 10) {
  const p = await (await yt).music.getPlaylist(id);
  return toTracks(p.items?.filterType(YTNodes.MusicResponsiveListItem)).slice(0, limit);
}

export type Collection = { title: string; by: Artist[]; kind?: string; meta: string[]; about?: string; thumb?: string; tracks: Track[] };

// An album (MPRE… ids) or a playlist (VL…/PL… ids): both pages share YT Music's responsive header.
export async function collection(id: string, as: PromiseLike<Innertube> = yt): Promise<Collection> {
  const music = (await as).music;
  const album = id.startsWith("MPRE") ? await music.getAlbum(id) : undefined;
  const page = album ?? (await music.getPlaylist(id));
  const header = page.header?.as(YTNodes.MusicResponsiveHeader);
  const runs = (header?.strapline_text_one?.runs ?? []) as Misc.TextRun[];
  const linked = runs.flatMap((r) => (r.endpoint?.payload?.browseId?.startsWith("UC") ? [{ name: r.text, id: r.endpoint.payload.browseId as string }] : []));
  const by = withUnlinked(linked, header?.strapline_text_one?.text);
  const thumb = header?.thumbnail?.contents?.[0]?.url;
  const [kind, year] = header?.subtitle?.text?.split(" • ") ?? [];
  let tracks: Track[];
  if (album) {
    // Album tracks carry neither artwork nor artists; both come from the header.
    tracks = toTracks(album.contents?.filterType(YTNodes.MusicResponsiveListItem), (t) => t).map((t) => featured({ ...t, artists: t.artists.length ? t.artists : by, album: header?.title.text, albumId: id, thumb }));
  } else {
    // ponytail: first 5 pages (~500 tracks); page in on scroll if huge playlists matter.
    let p = page as Awaited<ReturnType<typeof music.getPlaylist>>;
    tracks = toTracks(p.items?.filterType(YTNodes.MusicResponsiveListItem));
    for (let i = 0; i < 4 && p.has_continuation; i++) {
      p = await p.getContinuation();
      tracks.push(...toTracks(p.items?.filterType(YTNodes.MusicResponsiveListItem)));
    }
  }
  return {
    title: header?.title.text ?? "",
    by,
    kind,
    meta: [year, header?.second_subtitle?.text].filter((x): x is string => !!x),
    about: header?.description?.description?.text,
    thumb,
    tracks,
  };
}

// Without a proof-of-origin token googlevideo only serves the first ~1 MB of a stream. Tokens are bound
// to the video ID and minted by BotGuard in a hidden youtube.com window (src-tauri/src/potoken.js), since
// it rejects attestations from localhost. Only the YTMUSIC (web) client honours them.
// Re-run scripts/yt-check.mjs when YouTube changes something.
let requests = 0;

const poToken = async (videoId: string, fresh = false) => (await mint("po-mint", { videoId, ...(fresh && { fresh: true }) })).token;
type Minted = { token: string; expires: number };
async function mint(event: string, payload: object): Promise<Minted> {
  const reply = `po-token-${++requests}`;
  let done!: (r: Partial<Minted> & { error?: string }) => void;
  const result = new Promise<Partial<Minted> & { error?: string }>((r) => (done = r));
  const unlisten = await listen<Partial<Minted> & { error?: string }>(reply, (e) => done(e.payload));
  try {
    // The hidden window may still be loading right after launch; resend until it answers.
    for (let i = 0; i < R.poTries; i++) {
      await emitTo("potoken", event, { ...payload, reply });
      const r = await Promise.race([result, new Promise<undefined>((ok) => setTimeout(ok, R.poWait))]);
      if (r?.token) return r as Minted;
      if (r) throw new Error(`PO token: ${r.error}`);
    }
    throw new Error("PO token window not responding");
  } finally {
    unlisten();
  }
}

// The values YouTube changes under us, as built in. mixtaped.tech/resolver.json (the worker's RESOLVER variable in
// Cloudflare) overrides any of them without a release: fetched at start (startup.ts tune), used at once and kept for
// the next launch. signedIn: try your own account's stream first; tvPlay: the Samsung TV version used for it.
// personal and heard: the radio fallbacks. chunk: bytes per range request; tries and wait: its retries.
// spPlaylist and spTracks: the Spotify web player's query ids (import.ts), which change when Spotify ships.
// notice: a message everyone sees once in a box of its own (an outage, say), under noticeTitle if set; a new text shows again, "" shows nothing.
const BUILT = { tv: "7.20260311.12.00", tvPlay: "5.20260707", remix: "1.20260311.01.00", signedIn: true, personal: true, heard: true, chunk: 1 << 20, tries: 2, wait: 500, poTries: 15, poWait: 2000, spPlaylist: "21ea11a6ac75a5f3e01fd365d29c18e0a4a8b7dc09f89bbb5d73910190c6acaf", spTracks: "383de00240775c39a6afe0b1055dc562b2a3930894201f9762f3fc32a74971c7", notice: "", noticeTitle: "" };
const R = { ...BUILT };
// Only known keys of the right type, so a typo in the JSON can't break playback.
const take = (j: unknown) => j && typeof j === "object" && Object.assign(R, Object.fromEntries(Object.entries(j).filter(([k, v]) => typeof v === typeof BUILT[k as keyof typeof BUILT])));
try { take(JSON.parse(localStorage.resolver ?? "{}")); } catch {}
export const knob = <K extends keyof typeof BUILT>(k: K) => R[k];
export const tune = () => globalThis.fetch("https://www.mixtaped.tech/resolver.json", { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : undefined)).then((j) => j && (localStorage.resolver = JSON.stringify(j), Object.assign(R, BUILT), take(j), R.notice && R.notice !== localStorage.noticeSeen && (localStorage.noticeSeen = R.notice, void import("./store").then((s) => s.useStore.setState({ dialog: { kind: "notice", title: R.noticeTitle || tr("yt.noticeDefaultTitle"), text: R.notice } }))))).catch(() => {});

// How many of the last 20 songs failed to resolve (no ids or names kept). Half of them failing, with you online,
// tells Sentry once a launch (only with crash reports on), so a YouTube change shows before anyone writes in.
const lately: boolean[] = [];
let told = false;
const tally = (ok: boolean) => {
  if (!navigator.onLine) return;
  void import("./stats").then((s) => s.track(ok ? "play_ok" : "play_fail"));
  lately.push(ok), lately.length > 20 && lately.shift();
  const bad = lately.filter((x) => !x).length;
  if (!told && lately.length >= 6 && bad * 2 >= lately.length) told = true, void import("./crash").then((c) => c.spike(bad, lately.length));
};

// high: the best stream this player can handle (Opus ~160 kbps on native macOS / WebM MSE, else AAC 128); low: AAC ~48 kbps.
export type Quality = "high" | "low";
export type StreamOrigin = "account" | "anonymous" | "download" | "soundcloud" | "web";
const nativeMac = inApp && typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);
export const canPlayFormat = (mime: string) =>
  nativeMac
    ? /^audio\/(mp4|webm|ogg|mpeg|flac|wav|aac)/i.test(mime)
    : typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(mime);
const REFUSE_MS = 5 * 60_000;
let refusedUntil = 0, nonPremium = false, musicHostRejected = false;
async function stream(id: string, quality: Quality, opts?: { fresh?: boolean; skipAccount?: boolean; mp4Only?: boolean }) {
  if (opts?.fresh) madePlayer = undefined;
  let fallbackNote: string | undefined;
  // Without Premium, YouTube gates TV streams behind a pre-roll ad timer; skip straight to anonymous after one, except on account-only tracks.
  if (!opts?.skipAccount && ytOn("play") && R.signedIn) {
    if (nonPremium) fallbackNote = "YouTube Premium needed for 256 kbps";
    else if (Date.now() < refusedUntil) fallbackNote = "Signed-in stream temporarily unavailable; using anonymous";
    else try {
      const s = await myStream(id, quality, false);
      refusedUntil = 0;
      return s;
    } catch (e) {
      if (e instanceof Error && e.message === "ad-gated") (nonPremium = true), (fallbackNote = "YouTube Premium needed for 256 kbps");
      else (refusedUntil = Date.now() + REFUSE_MS), (fallbackNote = `Signed-in stream unavailable (${e instanceof Error ? e.message : e}); using anonymous`);
      if (import.meta.env.DEV) console.warn(`Signed-in stream skipped (${e instanceof Error ? e.message : e}), using anonymous`);
    }
  }
  const y = await ytPlayer;
  const [info, pot] = await Promise.all([y.getBasicInfo(id, { client: "YTMUSIC" }), poToken(id, !!opts?.fresh)]);
  // YouTube's own reason ("Sign in to confirm your age"), which store.ts load turns into a sign-in ask.
  if (info.playability_status?.status && info.playability_status.status !== "OK") {
    if (!opts?.skipAccount && ytOn("play") && R.signedIn && Date.now() >= refusedUntil) try { return await myStream(id, quality, true); } catch {}
    throw new Error(info.playability_status.reason || `YouTube says ${info.playability_status.status}`);
  }
  const best = quality === "high" && !opts?.mp4Only ? info.chooseFormat({ type: "audio", quality: "best", format: "any" }) : undefined;
  const format = best && canPlayFormat(best.mime_type) ? best : info.chooseFormat({ type: "audio", quality: quality === "high" ? "best" : "bestefficiency", format: "mp4" });
  if (!format.content_length) throw new Error("Unknown stream size");
  const url = new URL(await format.decipher(y.session.player));
  url.searchParams.set("pot", pot);
  // How much louder than YouTube's reference level this track is, in dB, for normalisation.
  const loudness = format.loudness_db ?? info.player_config?.audio_config.loudness_db ?? 0;
  const duration = info.basic_info.duration;
  const kbps = Math.round((format.bitrate || (format.content_length && duration ? (format.content_length * 8) / duration : 0)) / 1000) || undefined;
  const note = fallbackNote ?? (quality === "high" && best && !canPlayFormat(best.mime_type) && (kbps ?? 0) < 180 ? "WebKit doesn't support Opus MSE" : undefined);
  return { url: url.toString(), mime: format.mime_type, size: format.content_length, duration, loudness, kbps, itag: format.itag, origin: "anonymous" as StreamOrigin, ...(note && { note }) };
}

// Fire all 1 MB range requests in parallel; playback starts as soon as the first one lands.
// A long song is dozens of requests at once and googlevideo drops the odd one, so each gets R.tries retries.
const rangeChunks = (get: (range: string) => Promise<Response>, from: number, size: number) => {
  const chunks: Promise<ArrayBuffer>[] = [];
  // googlevideo 403s ranges much bigger than ~1 MB.
  for (let start = from, CHUNK = R.chunk; start < size; start += CHUNK) {
    const range = `bytes=${start}-${Math.min(start + CHUNK, size) - 1}`;
    const grab = (n: number): Promise<ArrayBuffer> => get(range).then((r) => {
      if (!r.ok) throw new Error(`Stream request failed: ${r.status}`);
      return r.arrayBuffer();
    }).catch((e) => (n ? new Promise((ok) => setTimeout(ok, R.wait)).then(() => grab(n - 1)) : Promise.reject(e)));
    const chunk = grab(R.tries);
    chunk.catch(() => {}); // surfaced when awaited in playAudio; silences abandoned tracks
    chunks.push(chunk);
  }
  return chunks;
};
type ProbeResult = { ok: true; chunks: Promise<ArrayBuffer>[] } | { ok: false; status: number };
async function probeAndStream(url: string, size: number): Promise<ProbeResult> {
  const firstEnd = Math.min(R.chunk, size) - 1;
  const secondEnd = Math.min(2 * R.chunk, size) - 1;
  const [r0, r1] = await Promise.all([
    ytFetch(url, { headers: { range: `bytes=0-${firstEnd}` } }),
    size > R.chunk ? ytFetch(url, { headers: { range: `bytes=${R.chunk}-${secondEnd}` } }) : Promise.resolve(undefined),
  ]);
  if (r0.ok && (!r1 || r1.ok)) {
    const c0 = r0.arrayBuffer();
    c0.catch(() => {});
    const tail = [c0];
    if (r1) {
      const c1 = r1.arrayBuffer();
      c1.catch(() => {});
      tail.push(c1);
    }
    if (size > 2 * R.chunk) tail.push(...rangeChunks((range) => ytFetch(url, { headers: { range } }), 2 * R.chunk, size));
    return { ok: true, chunks: tail };
  }
  r0.body?.cancel?.().catch(() => {});
  r1?.body?.cancel?.().catch(() => {});
  return { ok: false, status: !r0.ok ? r0.status : r1!.status };
}
export async function fetchAudio(id: string, quality: Quality = "high"): Promise<{ chunks: Promise<ArrayBuffer>[]; mime: string; duration?: number; loudness: number; kbps?: number; itag?: number; origin?: StreamOrigin; note?: string }> {
  if (!inApp) return webAudio(id, quality);
  try {
    let s = await stream(id, quality);
    if ("chunks" in s) { tally(true); return s; }
    let probed = await probeAndStream(s.url, s.size);
    if (!probed.ok && probed.status === 403) {
      if (import.meta.env.DEV) console.warn(`Anonymous stream 403 for ${id} (itag ${s.itag}); refreshing PO token and player`);
      const sFresh = await stream(id, quality, { fresh: true, skipAccount: true });
      if ("chunks" in sFresh) { tally(true); return sFresh; }
      s = sFresh;
      probed = await probeAndStream(s.url, s.size);
      if (!probed.ok && probed.status === 403 && s.itag !== 140) {
        if (import.meta.env.DEV) console.warn(`Fresh stream still 403 for ${id} (itag ${s.itag}); falling back to MP4`);
        const sMp4 = await stream(id, quality, { skipAccount: true, mp4Only: true });
        if ("chunks" in sMp4) { tally(true); return sMp4; }
        s = sMp4;
        probed = await probeAndStream(s.url, s.size);
      }
    }
    if (!probed.ok) throw new Error(`Stream request failed: ${probed.status}`);
    tally(true);
    const { mime, duration, loudness, kbps, itag, origin, note } = s;
    return { chunks: probed.chunks, mime, duration, loudness, kbps, itag, origin, ...(note && { note }) };
  } catch (e) {
    tally(false);
    throw e;
  }
}

// "slowed", "sped up", "remix" and the like, as in a title (local.ts uses it to find the song an edit is of).
const VERSION = /[([]?\s*\b(?:slowed(?:\s*(?:\+|&|and)?\s*(?:reverb|down))?|sped\s*up|speed\s*up|reverb|nightcore|lo-?fi|bass\s*boost(?:ed)?|8d(?:\s*audio)?|chopped(?:\s*(?:and|&)\s*screwed)?|super\s*slowed|ultra\s*slowed|tik\s*tok(?:\s*(?:edit|remix|version))?|(?:hardstyle|phonk|jersey|drill|techno)(?:\s*(?:edit|remix|version))?|(?:extended|radio|official)?\s*(?:edit|remix|version|mix)|remaster(?:ed)?|acoustic|instrumental)\b\s*[)\]]?/gi;
export const stripVersion = (t: string) => t.replace(VERSION, " ").replace(/\s*[-–|]\s*$|\(\s*\)|\[\s*\]/g, "").replace(/\s+/g, " ").trim() || t;

// Song radio: YT Music's automix "watch next" for a track (the seed itself comes first). Only songs as released:
// no fan uploads (no album: "Artik & Asti - Она не я 3Dwawe" by whoever posted it) and no edits or remixes.
// ponytail: also drops official music videos, the songs themselves still come.
// A video with no released songs around it (a small channel's upload) gets the radio of the song YouTube heard in it,
// or failing that its mix as it is, videos and all.
export async function radio(id: string): Promise<Track[]> {
  if (ytOn("personal") && R.personal) { const mine = await myRadio(id).catch((e) => (console.warn("Your own radio didn't load:", String(e)), [])); if (mine.length > 1) return mine; }
  const panel = await (await yt).music.getUpNext(id, true);
  const all = panel.contents.map((v) => (v.is(YTNodes.PlaylistPanelVideoWrapper) ? v.primary : v)).filter((v): v is YTNodes.PlaylistPanelVideo => !!v?.is(YTNodes.PlaylistPanelVideo));
  const songs = all.filter((v) => v.video_id === id || (v.album && stripVersion(v.title.toString()) === v.title.toString().replace(/\s+/g, " ").trim()));
  if (songs.length <= 1 && R.heard) { const h = await heardIn(id).catch(() => undefined); if (h?.id && h.id !== id) return [...songs.map(track), ...(await radio(h.id))]; }
  return (songs.length > 1 ? songs : all).map(track);
}
// Connected: the radio YouTube makes for you, from your account's automix, songs and videos as it gives them.
async function myRadio(id: string): Promise<Track[]> {
  const j = await tv({ videoId: id, playlistId: `RDAMVM${id}` }, "next"), vs = dig(j, "playlistPanelVideoRenderer");
  // With no mix, the TV app answers with its "Up next" shelf instead: YouTube's own picks from your watching (gaming videos, vlogs), not music.
  // So none from here, and YT Music's song mix below takes over.
  return vs.filter((v) => v.videoId && said(v.title)).map((v) => ({ id: v.videoId, title: visible(said(v.title)) ? said(v.title) : untitled(v.videoId), artists: credits(said(v.shortBylineText)).map((name) => ({ name })), thumb: v.thumbnail?.thumbnails?.at(-1)?.url, duration: said(v.lengthText) || undefined }));
}
const track = (v: YTNodes.PlaylistPanelVideo) => featured({
      id: v.video_id,
      title: visible(v.title.toString()) ? v.title.toString() : untitled(v.video_id),
      artists: withUnlinked(v.artists?.map((a) => ({ name: a.name, id: a.channel_id })) ?? [], artistLine(v.author)),
      album: v.album?.name,
      albumId: v.album?.id,
      thumb: v.thumbnail[0]?.url,
      duration: v.duration.text,
      ...explicit(v.badges),
    });
// The song YouTube heard in a video (its Music card, Shazam-style): what to call one whose title is invisible,
// and what its radio starts from when the video has no released songs around it.
export const heardIn = (id: string) => aboutVideo(id).then((a) => a.heard);
// A video's page: the song heard in it, who uploaded it, when ("Aug 5, 2026") and its description.
export async function aboutVideo(id: string) {
  const data = (await (await yt).actions.execute("/next", { videoId: id, parse: false })).data, c = dig(data, "videoAttributeViewModel")[0], by = said(dig(data, "videoOwnerRenderer")[0]?.title);
  const heard = c?.title ? { title: String(c.title), artist: String(c.subtitle ?? ""), id: dig(c, "videoId")[0] as string | undefined, by } : undefined;
  return { heard, by, title: said(dig(data, "videoPrimaryInfoRenderer")[0]?.title), date: said(dig(data, "dateText")[0]), about: String(dig(data, "attributedDescription")[0]?.content ?? "") };
}

// What a song's own entry on YT Music says, for one that came without it (store.ts fill): its album and
// length. A music video has no album of its own; its song version (the counterpart) does.
export async function details(id: string) {
  const panel = await (await yt).music.getUpNext(id, false);
  for (const v of panel.contents) {
    const both = v.is(YTNodes.PlaylistPanelVideoWrapper) ? [v.primary, ...(v.counterpart ?? [])] : [v];
    const all = both.filter((x): x is YTNodes.PlaylistPanelVideo => !!x?.is(YTNodes.PlaylistPanelVideo));
    const me = all.find((x) => x.video_id === id);
    if (!me) continue;
    const album = me.album ?? all.find((x) => x.album)?.album;
    const artists = withUnlinked(me.artists?.map((x) => ({ name: x.name, id: x.channel_id })) ?? [], artistLine(me.author));
    return featured({ title: me.title.toString(), album: album?.name, albumId: album?.id, duration: me.duration?.text || undefined, artists });
  }
}

// An artist by name, for one YT Music didn't link (and the artists to pick from on first launch): the
// artist search finds by that name.
const named = new Map<string, Promise<{ id: string; name: string; thumb?: string } | undefined>>();
export function findArtist(name: string) {
  const key = name.toLocaleLowerCase();
  if (!named.has(key))
    named.set(key, (async () => {
      const list = (await (await yt).music.search(name, { type: "artist" })).artists?.contents?.filterType(YTNodes.MusicResponsiveListItem) ?? [];
      const a = list.find((x) => x.name?.toLocaleLowerCase() === key) ?? list[0];
      return a?.id ? { id: a.id, name: a.name ?? name, thumb: a.thumbnail?.contents?.[0]?.url } : undefined;
    })().catch((e) => (named.delete(key), Promise.reject(e))));
  return named.get(key)!;
}
export const artistByName = (name: string) => findArtist(name).then((a) => a?.id);

// An album's page by its name and artist, for a song kept without the link (albumId): the album search,
// the result with that name (by that artist, if there's more than one).
const albums = new Map<string, Promise<string | undefined>>();
export function albumByName(name: string, artist = "") {
  const key = `${name}\u0000${artist}`.toLocaleLowerCase();
  // Letters and digits only, without "(Deluxe)" and the like: Apple's "Pink Friday … Roman Reloaded" is YT Music's "Pink Friday ... Roman Reloaded (Deluxe)".
  const bare = (s = "") => s.replace(/\(.*?\)|\[.*?\]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const same = (a = "", b = "") => bare(a) === bare(b) && !!bare(a);
  if (!albums.has(key))
    albums.set(key, (async () => {
      const list = (await (await yt).music.search(`${name} ${artist}`.trim(), { type: "album" })).albums?.contents?.filterType(YTNodes.MusicResponsiveListItem) ?? [];
      const named = list.filter((a) => same(a.title, name));
      return (named.find((a) => same(a.author?.name, artist)) ?? named[0])?.id;
    })().catch((e) => (albums.delete(key), Promise.reject(e))));
  return albums.get(key)!;
}
// The album of the song itself: by that artist, the same title once "slowed", "hardstyle" and the like are taken
// off, and within 3 s of its length. A file's album tag ("… (Ultra Slowed)") often names no album here, and
// its artist may be the channel it came from ("prodArvee - Topic"). A sped-up or slowed file never runs as long as the song, so its length isn't checked.
const channel = (s: string) => s.replace(/\s*-\s*topic$|vevo$/i, "");
export function albumOf(ys: Track[], title: string, artist: string, secs?: number) {
  const same = (a: string, b: string) => stripVersion(channel(a)).toLocaleLowerCase() === stripVersion(channel(b)).toLocaleLowerCase(), near = (y: Track) => !secs || stripVersion(title) !== title || Math.abs((parseSecs(y.duration) ?? secs) - secs) <= 3;
  return ys.find((y) => y.albumId && same(y.title, title) && y.artists.some((a) => same(a.name, artist)) && near(y))?.albumId;
}
export const albumBySong = (title: string, artist: string, secs?: number) => searchKind(`${stripVersion(channel(artist))} ${stripVersion(title)}`, "song").then((ys) => albumOf(ys, title, artist, secs));

// The menu-bar bars (startup.ts): how loud the bass, low mids, high mids and treble are, 30 times a second through
// a song, worked out once it's all here. WebKit hands streamed songs to Web Audio as silence, so it can't listen live.
// Also where the sound starts and stops (seconds), so silence at either end can be skipped, as Mixtape trims it.
export const beats = new WeakMap<object, { src: string; bands: Float32Array[]; from: number; to: number }>();
// Where each recording's sound starts and stops, kept so it plays trimmed from the first second next time.
export const edges: Record<string, { from: number; to: number }> = safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("edges") : null, {});
// Where a song's sound starts, from the 1 MB after any ID3 tag (which holds the cover, so can be big): a tenth
// of the time it takes to hear the whole song. 0 if it's all silence. Throws if that much of the file won't decode.
export async function soundStart(data: ArrayBuffer) {
  const b = new Uint8Array(data), tag = b[0] === 73 && b[1] === 68 && b[2] === 51 ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0;
  const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data.slice(tag, tag + (1 << 20)));
  const x = buf.getChannelData(0), step = Math.round(buf.sampleRate / 30);
  for (let f = 0; (f + 1) * step <= x.length; f++) {
    let p = 0;
    for (let i = f * step; i < (f + 1) * step; i++) p += x[i] * x[i];
    if (Math.sqrt(p / step) > 0.003) return f / 30;
  }
  return 0;
}
import { analyzeBeats } from "./beatCore";

let beatWorker: Worker | undefined, beatAsked = 0;
const beatAnswers = new Map<number, (r: { bands?: ReturnType<typeof analyzeBeats>["bands"]; from?: number; to?: number; error?: string }) => void>();
function analyzeBeatsAsync(samples: Float32Array<ArrayBuffer>, rate: number): Promise<ReturnType<typeof analyzeBeats>> {
  if (typeof Worker === "undefined") return Promise.resolve(analyzeBeats(samples, rate));
  return new Promise((ok) => {
    if (!beatWorker) {
      const w = (beatWorker = new Worker(new URL("./beat.worker.ts", import.meta.url), { type: "module" }));
      const fail = () => {
        for (const cb of beatAnswers.values()) cb({ error: "worker failed" });
        beatAnswers.clear();
        if (beatWorker === w) beatWorker = undefined;
      };
      w.onmessage = ({ data }) => (beatAnswers.get(data.id)?.(data), beatAnswers.delete(data.id));
      w.onerror = fail;
      w.onmessageerror = fail;
    }
    const id = ++beatAsked;
    const copy = samples.slice();
    beatAnswers.set(id, (r) => {
      if (r.bands) ok({ bands: r.bands, from: r.from ?? 0, to: r.to ?? Infinity });
      else ok(analyzeBeats(samples, rate));
    });
    beatWorker.postMessage({ id, samples: copy, rate }, [copy.buffer]);
  });
}

export async function hear(audio: { src: string }, data: ArrayBuffer | AudioBuffer, key?: string) {
  const src = audio.src, buf = data instanceof AudioBuffer ? data : await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
  const { bands, from, to } = await analyzeBeatsAsync(buf.getChannelData(0), buf.sampleRate);
  const sound = { from, to };
  if (audio.src === src) beats.set(audio, { src, bands, ...sound });
  if (key && Number.isFinite(to)) (edges[key] = sound), safeLsSet("edges", JSON.stringify(edges));
}

// YouTube serves fragmented (DASH) MP4, which WebKit can't play from a plain src, so feed it via MSE.
// start resumes partway in (after a relaunch). autoplay false only buffers it (the next track, for gapless).
// The browser build: a signed session pass lets the browser fetch ranged chunks straight from the resolver
// and feed MSE like desktop (or fall back to <audio src> where MSE isn't available).
type WebPass = { base: string; uid: string; exp: number; sig: string };
let pass: Promise<WebPass> | undefined, passExp = 0;
function getWebPass(fresh = false): Promise<WebPass> {
  if (!fresh && pass && Date.now() < (passExp - 300) * 1000) return pass;
  pass = (async () => {
    const { token } = await import("./account");
    const r = await globalThis.fetch(`${web}?pass=1`, { headers: webHeaders(await token()) });
    if (!r.ok) throw Object.assign(new Error(r.status === 401 ? tr("yt.signInWeb") : tr("yt.couldntPlayStatus", { status: r.status })), { ...(r.status === 401 && { needsSignIn: true }), ...((r.status === 429 || r.status >= 500) && { retryable: true }) });
    const d: WebPass = await r.json();
    passExp = d.exp;
    return d;
  })().catch((e) => { pass = undefined; passExp = 0; throw e; });
  return pass;
}
export const warmWebPass = () => { if (!inApp) void getWebPass().catch(() => {}); };
export const clearWebPass = () => { pass = undefined; passExp = 0; };
async function webAudio(id: string, quality: Quality) {
  const canMse = typeof MediaSource !== "undefined";
  const fmt = !canMse ? "mp4" : quality === "low" ? "low" : MediaSource.isTypeSupported('audio/webm; codecs="opus"') ? "any" : "mp4";
  const urlOf = (p: WebPass) => `${p.base}/web/${id}?${new URLSearchParams({ fmt, uid: p.uid, exp: String(p.exp), sig: p.sig })}`;
  let url = urlOf(await getWebPass());
  if (!canMse) return { chunks: [] as Promise<ArrayBuffer>[], mime: "audio/mp4", duration: 0, loudness: 0, url, origin: "web" as StreamOrigin };
  const FIRST = 1 << 18;
  let r0 = await globalThis.fetch(url, { headers: { range: `bytes=0-${FIRST - 1}` } });
  if (r0.status === 403) (url = urlOf(await getWebPass(true))), (r0 = await globalThis.fetch(url, { headers: { range: `bytes=0-${FIRST - 1}` } }));
  if (!r0.ok) throw Object.assign(new Error(r0.status === 401 || r0.status === 403 ? tr("yt.signInWeb") : tr("yt.couldntPlayStatus", { status: r0.status })), { ...((r0.status === 401 || r0.status === 403) && { needsSignIn: true }), ...((r0.status === 429 || r0.status >= 500) && { retryable: true }) });
  const cr = r0.headers.get("content-range"), size = Number(cr?.split("/")[1] || r0.headers.get("x-audio-size") || r0.headers.get("content-length") || 0);
  const crEnd = /^bytes \d+-(\d+)\//.exec(cr ?? "")?.[1];
  const nextFrom = crEnd ? Number(crEnd) + 1 : FIRST;
  const mime = r0.headers.get("content-type") || (fmt === "any" ? 'audio/webm; codecs="opus"' : 'audio/mp4; codecs="mp4a.40.2"');
  const duration = Number(r0.headers.get("x-duration") || 0), loudness = Number(r0.headers.get("x-loudness") || 0);
  const kbps = size && duration ? Math.round((size * 8) / duration / 1000) : undefined;
  if (!MediaSource.isTypeSupported(mime)) { void r0.body?.cancel(); return { chunks: [] as Promise<ArrayBuffer>[], mime, duration, loudness, url, kbps, origin: "web" as StreamOrigin }; }
  const first = r0.arrayBuffer();
  first.catch(() => {});
  let refreshing: Promise<string> | undefined;
  const getChunk = async (range: string) => {
    const r = await globalThis.fetch(url, { headers: { range } });
    if (r.status !== 403) return r;
    void r.body?.cancel();
    url = await (refreshing ??= getWebPass(true).then(urlOf));
    return globalThis.fetch(url, { headers: { range } });
  };
  const chunks = [first, ...(r0.status === 206 && size > nextFrom ? rangeChunks(getChunk, nextFrom, size) : [])];
  return { chunks, mime, duration, loudness, kbps, origin: "web" as StreamOrigin };
}

// A stream decoded whole as 16-bit WAV, for the equalizer (store.ts whole): WebKit plays it like a file,
// and its sound reaches Web Audio. ponytail: ~40 MB a song in memory; fine for two players.
export const decoded = new WeakMap<object, string>();
// The last two songs decoded are kept (the one playing and the one buffered next), each with its last two
// renders, so the EQ switch flips between ready files at once and an EQ change only re-renders.
// ponytail: about 200 MB a song at most; drop the renders first if memory matters.
const songs = new Map<unknown, { buf: Promise<AudioBuffer>; out: Map<string, Promise<Blob>> }>();
export async function wav(chunks: Promise<ArrayBuffer>[], eq: number[] = [], key: unknown = chunks) {
  // At Opus's own 48 kHz, so it isn't resampled: about a second for a song.
  let song = songs.get(key);
  if (!song) song = { buf: Promise.all(chunks).then((c) => new Blob(c).arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 48000).decodeAudioData(b)), out: new Map() };
  songs.delete(key), songs.set(key, song);
  if (songs.size > 2) songs.delete(songs.keys().next().value);
  const id = eq.some((g) => g) ? eq.join() : "", made = song.out.get(id) ?? render(song.buf, eq);
  song.out.delete(id), song.out.set(id, made);
  if (song.out.size > 2) song.out.delete(song.out.keys().next().value!);
  return { url: URL.createObjectURL(await made), buf: await song.buf };
}
async function render(from: Promise<AudioBuffer>, eq: number[]) {
  const buf = await from;
  // The equalizer (dB per EQ_BANDS) is rendered into the song: WebKit plays a sped-up song through Web Audio
  // twice over and loops its last moment on pause, so on a Mac the EQ lives in the file. buf stays as heard.
  // Eight pieces render at once (each on its own thread: 2 s in one go, a third of a second like this), each
  // from a second early so its filters have settled where it starts.
  const n = buf.length, rate = buf.sampleRate, ch = Math.min(2, buf.numberOfChannels), k = eq.some((g) => g) ? 8 : 1, len = Math.ceil(n / k);
  const pieces = k === 1 ? [{ b: buf, from: 0 }] : await Promise.all(Array.from({ length: k }, async (_, j) => {
    const from = Math.max(0, j * len - rate), ctx = new OfflineAudioContext(ch, Math.min(n, (j + 1) * len) - from, rate), src = ctx.createBufferSource();
    src.buffer = buf;
    eq.reduce<AudioNode>((a, g, i) => { const b = ctx.createBiquadFilter(); b.type = i === 0 ? "lowshelf" : i === 9 ? "highshelf" : "peaking", b.frequency.value = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000][i]; if (b.type === "peaking") b.Q.value = 1.41; b.gain.value = g; return a.connect(b); }, src).connect(ctx.destination);
    src.start(0, from / rate);
    return { b: await ctx.startRendering(), from };
  }));
  const out = new ArrayBuffer(44 + n * ch * 2), h = new DataView(out), pcm = new Int16Array(out, 44);
  const w = (o: number, s: string) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"), h.setUint32(4, 36 + n * ch * 2, true), w(8, "WAVEfmt "), h.setUint32(16, 16, true), h.setUint16(20, 1, true), h.setUint16(22, ch, true);
  h.setUint32(24, rate, true), h.setUint32(28, rate * ch * 2, true), h.setUint16(32, ch * 2, true), h.setUint16(34, 16, true), w(36, "data"), h.setUint32(40, n * ch * 2, true);
  for (let c = 0; c < ch; c++) pieces.forEach(({ b, from }, j) => {
    const x = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
    for (let i = j * len, end = Math.min(n, (j + 1) * len); i < end; i++) pcm[i * ch + c] = Math.max(-1, Math.min(1, x[i - from])) * 32767;
  });
  return new Blob([out], { type: "audio/wav" });
}

const settle = (sb: SourceBuffer) => new Promise<void>((resolve, reject) => {
  const onEnd = () => { cleanup(); resolve(); };
  const onErr = () => { cleanup(); reject(new Error("SourceBuffer decode error")); };
  const cleanup = () => { sb.removeEventListener("updateend", onEnd); sb.removeEventListener("error", onErr); };
  sb.addEventListener("updateend", onEnd, { once: true });
  sb.addEventListener("error", onErr, { once: true });
});
export async function playAudio(audio: HTMLAudioElement, { chunks, mime, duration, url }: Awaited<ReturnType<typeof fetchAudio>> & { url?: string }, start = 0, autoplay = true, key?: string, whole?: Awaited<ReturnType<typeof wav>>, isStale: () => boolean = () => false) {
  if (isStale()) return;
  URL.revokeObjectURL(audio.src); // each player's own last one
  decoded.delete(audio);
  if (whole) {
    audio.src = whole.url;
    decoded.set(audio, whole.url);
    audio.currentTime = start;
    if (autoplay) await audio.play();
    return void hear(audio, whole.buf, key).catch((e) => console.warn("Couldn't read the beat", e));
  }
  // A sound MediaSource won't take (SoundCloud's MP3 in WebKit) plays whole, once it's all here.
  if (!url && chunks.length && (typeof MediaSource === "undefined" || !MediaSource.isTypeSupported(mime))) {
    const built = URL.createObjectURL(new Blob(await Promise.all(chunks), { type: mime }));
    if (isStale()) return void URL.revokeObjectURL(built);
    url = built;
  }
  if (url) {
    if (isStale()) return;
    audio.src = url;
    audio.currentTime = start;
    if (autoplay) await audio.play();
    if (isStale()) return;
    // Blob URLs (SoundCloud MP3s already in memory) read their beat here; remote https streams skip a second full-file download.
    if (!url.startsWith("blob:")) return;
    return void globalThis.fetch(url).then((r) => r.arrayBuffer()).then((b) => hear(audio, b, key)).catch((e) => console.warn("Couldn't read the beat", e));
  }
  const ms = new MediaSource();
  const msUrl = URL.createObjectURL(ms);
  audio.src = msUrl;
  const opened = await new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => { ms.removeEventListener("sourceopen", onOpen); audio.removeEventListener("emptied", onEmptied); audio.removeEventListener("error", onAbort); resolve(ok); };
    const onOpen = () => done(!isStale());
    // Setting src on a player that had a song fires emptied for the old one: only another src means it was taken over.
    const onAbort = () => done(false), onEmptied = () => audio.src !== msUrl && done(false);
    ms.addEventListener("sourceopen", onOpen, { once: true });
    audio.addEventListener("emptied", onEmptied);
    audio.addEventListener("error", onAbort, { once: true });
  });
  if (!opened || isStale() || ms.readyState !== "open") return void URL.revokeObjectURL(msUrl);
  const sb = ms.addSourceBuffer(mime);
  if (duration) ms.duration = duration; // fragmented MP4 doesn't say, and the scrubber needs it
  for (const [i, chunk] of chunks.entries()) {
    const data = await chunk;
    if (isStale() || ms.readyState !== "open") return; // another track took over the player
    // WebKit holds ~12 minutes of a song at once: a longer one (a 22-minute mix) fills it, so what played over
    // half a minute ago makes room and the rest goes in as the song gets there.
    // ponytail: seeking back into the cleared part stalls; re-append from chunks if long mixes get used a lot.
    for (;;) {
      try { sb.appendBuffer(data); break; } catch (e) {
        if ((e as DOMException).name !== "QuotaExceededError") throw e;
        await new Promise((r) => setTimeout(r, 2000));
        if (isStale() || ms.readyState !== "open") return;
        const upTo = audio.currentTime - 30;
        if (sb.buffered.length && upTo > sb.buffered.start(0)) sb.remove(0, upTo), await settle(sb);
        if (isStale() || ms.readyState !== "open") return;
      }
    }
    await settle(sb);
    if (isStale() || ms.readyState !== "open") return;
    if (i === 0 && !autoplay) {
      audio.currentTime = start; // buffered to start where the sound does
      continue;
    }
    if (i === 0 && !start) await audio.play();
    // Seeking past the first chunk makes play() wait for data that this loop hasn't appended yet.
    else if (i === 0) (audio.currentTime = start), audio.play().catch(() => {});
    if (isStale() || ms.readyState !== "open") return;
  }
  if (ms.readyState === "open" && !isStale()) ms.endOfStream();
  void Promise.all(chunks).then((all) => new Blob(all).arrayBuffer()).then((b) => hear(audio, b, key)).catch((e) => console.warn("Couldn't read the beat", e));
}
if (import.meta.env.DEV) { playsOf.set("a", 5e5).set("b", 3e8).set("c", 9e9); console.assert(ranked("friends", [{ id: "a", title: "Friends", artists: [] }, { id: "c", title: "Hello", artists: [] }, { id: "b", title: "FRIENDS", artists: [{ name: "X" }] }]).map((t) => t.id).join() === "b,a,c", "ranked"); ["a", "b", "c"].forEach((k) => playsOf.delete(k)); }

// Signed in to YouTube Music (Settings → Library → Import from YouTube Music) as YouTube's own TV app: a code you
// enter at google.com/device in your own browser, so passkeys and saved accounts work, and Google shows its own
// "YouTube on TV" rather than an unverified-app warning. (An older sign-in window's Cookie header still reads, ytmusic.rs.)
// It stays on this computer; Disconnect forgets it. In a browser the TV sign-in only passes through Mixtape's
// web function on its way to YouTube (http.ts), never kept there.
type Auth = { token: string; refresh: string; until: number };
export const useYtMusic = create<{ cookie?: string; auth?: Auth }>(() => ({
  cookie: (typeof localStorage !== "undefined" && localStorage.getItem("ytCookie")) || undefined,
  auth: safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("ytAuth") : null, undefined),
}));
let mine: Promise<Innertube> | undefined;
useYtMusic.subscribe((s, was) => {
  if (s.cookie !== was.cookie || s.auth?.refresh !== was.auth?.refresh) (mine = undefined), (refusedUntil = 0), (nonPremium = false), (musicHostRejected = false); // a fresh token is the same account
  // Another YouTube account (or none): its Home, made for it, isn't shown to the next.
  if (s.cookie !== was.cookie || !s.auth !== !was.auth) {
    (homeFeed = lastHome = undefined);
    try { localStorage.removeItem("home"); } catch {}
  }
  try { s.cookie ? localStorage.setItem("ytCookie", s.cookie) : localStorage.removeItem("ytCookie"); } catch {}
  try { s.auth ? localStorage.setItem("ytAuth", JSON.stringify(s.auth)) : localStorage.removeItem("ytAuth"); } catch {}
});
// The TV app's client, read off YouTube's TV page as youtubei.js does (its OAuth2.getClientID), once per launch.
// ponytail: the same two patterns as youtubei.js; when sign-in breaks, compare them with its newest Constants.OAUTH.
let tvClient: Promise<{ client_id: string; client_secret: string }> | undefined;
const client = () => (tvClient ??= (async () => {
  const page = await (await fetch("https://www.youtube.com/tv", { headers: { "user-agent": "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version" } })).text();
  const src = page.match(/<script\s+id="base-js"\s+src="([^"]+)"/)?.[1];
  const id = src && (await (await fetch(new URL(src, "https://www.youtube.com"))).text()).match(/clientId:"(?<client_id>[^"]+)",[^"]*?:"(?<client_secret>[^"]+)"/)?.groups;
  if (!id) throw new Error(tr("yt.signInDidntLoad"));
  return id as { client_id: string; client_secret: string };
})().catch((e) => ((tvClient = undefined), Promise.reject(e))));
const google = async (path: string, body: Record<string, string>) => fetch(`https://www.youtube.com/o/oauth2/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(await client()), ...body }) }).then((r) => r.json());
const signedIn = (r: { access_token?: string; refresh_token?: string; expires_in?: number }, refresh = r.refresh_token): Auth | undefined => (r.access_token && refresh ? { token: r.access_token, refresh, until: Date.now() + (r.expires_in ?? 3600) * 1000 } : undefined);
// YouTube's TV sign-in: show() gets the code and the page to enter it on; resolves true once you've approved it in the
// browser, "denied" if you said no, and false if it ran out or stop() turned true.
export async function ytSignIn(show: (code: string, url: string) => void, stop: () => boolean) {
  const d = await google("device/code", { scope: "http://gdata.youtube.com https://www.googleapis.com/auth/youtube-paid-content", device_id: crypto.randomUUID(), device_model: "ytlr::" });
  if (!d.device_code) throw new Error(d.error_description ?? d.error ?? tr("yt.googleNoAnswer"));
  show(d.user_code, d.verification_url);
  let wait = Number(d.interval) > 0 ? Number(d.interval) : 5;
  for (const end = Date.now() + (Number(d.expires_in) || 600) * 1000; Date.now() < end && !stop(); ) {
    await new Promise((r) => setTimeout(r, wait * 1000));
    if (stop()) break;
    const r = await google("token", { code: d.device_code, grant_type: "http://oauth.net/grant_type/device/1.0" }).catch(() => ({ error: "authorization_pending" }));
    const auth = signedIn(r);
    if (auth) return useYtMusic.setState({ auth }), true;
    if (r.error === "access_denied") return "denied" as const;
    if (r.error === "slow_down") wait += 5;
    else if (r.error !== "authorization_pending") return false;
  }
  return false; // the code ran out
}
// The access token lasts an hour; the refresh token gets another.
let refreshingBearer: Promise<string> | undefined;
async function bearer(a: Auth) {
  const cur = useYtMusic.getState().auth ?? a;
  if (Date.now() < cur.until - 60_000) return cur.token;
  return (refreshingBearer ??= (async () => {
    const latest = useYtMusic.getState().auth;
    if (latest && Date.now() < latest.until - 60_000) return latest.token;
    const res = await google("token", { refresh_token: cur.refresh, grant_type: "refresh_token" });
    const auth = signedIn(res, cur.refresh);
    if (!auth) {
      if (res?.error === "invalid_grant" || res?.error === "unauthorized_client") useYtMusic.setState({ auth: undefined });
      throw Object.assign(new Error(tr("yt.signInAgain")), { needsSignIn: true });
    }
    return useYtMusic.setState({ auth }), auth.token;
  })().finally(() => (refreshingBearer = undefined)));
}
// YouTube takes a TV sign-in's token only from its TV app (every other app answers 400), so a connected
// library is read off the TV app's pages: tiles, 15 to a page.
const asMe = fetchAs("https://music.youtube.com");
async function tv(body: object, path = "browse") {
  const r = await asMe(`https://music.youtube.com/youtubei/v1/${path}?prettyPrint=false`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await bearer(useYtMusic.getState().auth!)}` }, body: JSON.stringify({ ...body, context: { client: { clientName: "TVHTML5", clientVersion: R.tv, hl: "en" }, user: {} } }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message ?? tr("yt.answeredStatus", { status: r.status }));
  return j;
}
// Every value under key k, however deep: the TV pages nest their tiles differently on each page.
const dig = (o: any, k: string, out: any[] = []): any[] => (o && typeof o === "object" && Object.entries(o).forEach(([kk, v]) => (kk === k && out.push(v), dig(v, k, out))), out);
const said = (t: any): string => t?.simpleText ?? t?.runs?.map((r: { text: string }) => r.text).join("") ?? "";
// Who you're signed in as, for Linked Accounts: the name, email, @handle and picture YouTube's account switcher shows.
// The email is wherever the answer has one (the account's byline or its header), since its place isn't fixed.
// Asked again each time the page opens, so a changed name or picture shows; undefined until it answers.
export type YtWho = { name: string; email?: string; handle?: string; photo?: string };
export async function ytWho(): Promise<YtWho | undefined> {
  if (!useYtMusic.getState().auth) return;
  const j = await tv({ accountReadMask: { returnOwner: true } }, "account/accounts_list"), a = dig(j, "accountItem")[0] ?? dig(j, "accountItemRenderer")[0];
  const email = JSON.stringify(j).match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0];
  if (import.meta.env.DEV && (!a || !email)) console.warn("ytWho: no account or email in", JSON.stringify(j).slice(0, 1500));
  return a && { name: said(a.accountName), email, handle: said(a.channelHandle) || said(a.accountByline) || undefined, photo: (a.accountPhoto?.thumbnails ?? dig(a, "thumbnails")[0])?.at(-1)?.url };
}
// Linked Accounts' YouTube Music switches, each doing something only while you're connected (ask: only while you aren't).
// Kept here rather than in Settings, since store.ts reads this file.
export type YtPrefs = { play: boolean; ask: boolean; sync: boolean; plays: boolean; likes: boolean; personal: boolean; separate: boolean };
export const ytPrefsAtFirst: YtPrefs = { play: true, ask: true, sync: true, plays: true, likes: true, personal: true, separate: false };
export const useYtPrefs = create<YtPrefs>(() => ({ ...ytPrefsAtFirst, ...safeJson(typeof localStorage !== "undefined" ? localStorage.getItem("ytPrefs") : null, {}) }));
useYtPrefs.subscribe((s, was) => { safeLsSet("ytPrefs", JSON.stringify(s)); if (s.personal !== was.personal) homeFeed = undefined; if (s.play !== was.play) (refusedUntil = 0), (nonPremium = false), (musicHostRejected = false); }); // Home asks again next time
export const ytOn = (k: Exclude<keyof YtPrefs, "ask">) => !!useYtMusic.getState().auth && useYtPrefs.getState()[k];
// A song played through your own account: YouTube's TV app, the only one that takes its sign-in, plays what it holds
// back from strangers (age-restricted songs, some countries) and, with Premium, its 256 kbps audio, the best bitrate
// being picked. It needs no proof-of-origin token. Its play-report link is kept for ytPlayed.
const tracking = new Map<string, any>();
// ytPlayed still reports plays against the current TV player's 8-digit signatureTimestamp (from tv-player-ias-tcl.js).
let tvSts: Promise<number> | undefined;
const TV_UA = "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/25.lts.30.1034943-gold (unlike Gecko), Unknown_TV_Unknown_0/Unknown (Unknown, Unknown)";
// The TV pages are fetched as a real TV (their ~24 KB of headers are why HTTP/2 is off in Cargo.toml).
const asTv = (url: string) => ytFetch(url, { headers: { "user-agent": TV_UA } }).then((r) => r.text());
const tvStamp = () => (tvSts ??= (async () => {
  const page = await asTv("https://www.youtube.com/tv"), player = /\/s\/player\/(\w+)\//.exec(page)?.[1];
  const sts = /signatureTimestamp:(\d+)/.exec(await (await ytFetch(`https://www.youtube.com/s/player/${player}/tv-player-ias-tcl.vflset/tv-player-ias-tcl.js`)).text())?.[1];
  if (!sts) throw new Error("Couldn't read the TV player's timestamp");
  return +sts;
})().catch((e) => ((tvSts = undefined), Promise.reject(e))));
const TV_SAMSUNG_UA = "Mozilla/5.0 (SMART-TV; Linux; Tizen 2.4.0) AppleWebKit/538.1 (KHTML, like Gecko) Version/2.4.0 TV Safari/538.1";
const asWww = fetchAs("https://www.youtube.com");
// Non-Premium accounts get a pre-roll ad timer in player responses; googlevideo 403s until that time elapses.
const adWait = (j: any) => {
  const ads = [
    ...(j.adPlacements ?? []).flatMap((p: any) => (p?.adPlacementRenderer?.config?.adPlacementConfig?.kind === "AD_PLACEMENT_KIND_START" ? [p.adPlacementRenderer.renderer?.instreamVideoAdRenderer] : [])),
    ...(j.adSlots ?? []).flatMap((s: any) => (s?.adSlotRenderer?.adSlotMetadata?.triggerEvent === "SLOT_TRIGGER_EVENT_BEFORE_CONTENT" ? dig(s.adSlotRenderer.fulfillmentContent, "instreamVideoAdRenderer") : [])),
  ];
  return ads.reduce((sum: number, r: any) => {
    const skip = Number(r?.skipOffsetMilliseconds) / 1000;
    const len = Number.isFinite(skip) && skip > 0 ? skip : Number(new URLSearchParams(r?.playerVars ?? "").get("length_seconds") || 0);
    return sum + (Number.isFinite(len) && len > 0 ? len : 0);
  }, 0);
};
function pickSignedInFormat(adaptive: Misc.Format[], quality: Quality) {
  const playable = adaptive.filter((f) => f.has_audio && !f.has_video && f.content_length && (f.url || f.signature_cipher || f.cipher) && !f.is_drc && (!f.audio_track || f.audio_track.audio_is_default));
  const stereo = playable.filter((f) => (f.audio_channels ?? 2) <= 2);
  const pool = stereo.length ? stereo : playable;
  const ok = pool.filter((f) => (quality === "high" ? canPlayFormat(f.mime_type) : f.mime_type.startsWith("audio/mp4")));
  const format = ok.sort((a, b) => (quality === "high" ? b.bitrate - a.bitrate : a.bitrate - b.bitrate))[0];
  const unsupportedHigh = quality === "high" && pool.some((f) => f.bitrate > 180_000 && !canPlayFormat(f.mime_type));
  return { format, unsupportedHigh };
}
async function myStream(id: string, quality: Quality, waitAds: boolean) {
  const y = await ytPlayer, sts = y.session.player?.signature_timestamp;
  if (!sts) throw new Error("No player timestamp");
  const cpn = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b & 63]).join("");
  const authHeader = `Bearer ${await bearer(useYtMusic.getState().auth!)}`;
  const body = JSON.stringify({ videoId: id, cpn, racyCheckOk: true, contentCheckOk: true, context: { client: { clientName: "TVHTML5", clientVersion: R.tvPlay, hl: "en", deviceMake: "Samsung", deviceModel: "UKS9800", osName: "Tizen", osVersion: "2.4.0", userAgent: TV_SAMSUNG_UA }, user: { lockedSafetyMode: false } }, playbackContext: { contentPlaybackContext: { html5Preference: "HTML5_PREF_WANTS", signatureTimestamp: sts } } });
  const request = async (host: "music" | "www") => {
    const base = host === "music" ? "https://music.youtube.com" : "https://www.youtube.com";
    const send = host === "music" ? asMe : asWww;
    const res = await send(`${base}/youtubei/v1/player?prettyPrint=false`, { method: "POST", headers: { "content-type": "application/json", authorization: authHeader, "user-agent": TV_SAMSUNG_UA, "x-youtube-client-name": "7", "x-youtube-client-version": R.tvPlay }, body });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error?.message ?? `YouTube answered ${res.status}`);
    const r = Parser.parseResponse(j);
    if (r.playability_status?.status !== "OK") throw new Error(r.playability_status?.reason || `YouTube says ${r.playability_status?.status}`);
    return { j, r };
  };
  let j: any, r: ReturnType<typeof Parser.parseResponse>, picked: ReturnType<typeof pickSignedInFormat>, hostUsed: "music" | "www" = "www";
  if (!musicHostRejected) {
    try {
      ({ j, r } = await request("music"));
      picked = pickSignedInFormat(r.streaming_data?.adaptive_formats ?? [], quality);
      if (!picked.format) throw new Error("No direct audio format on music host");
      hostUsed = "music";
    } catch (e) {
      if (import.meta.env.DEV) console.warn(`Signed-in music host fallback for ${id}:`, e instanceof Error ? e.message : e);
      musicHostRejected = true;
      ({ j, r } = await request("www"));
      picked = pickSignedInFormat(r.streaming_data?.adaptive_formats ?? [], quality);
    }
  } else {
    ({ j, r } = await request("www"));
    picked = pickSignedInFormat(r.streaming_data?.adaptive_formats ?? [], quality);
  }
  if (j.playbackTracking) tracking.set(id, j.playbackTracking);
  const wait = adWait(j);
  const { format, unsupportedHigh } = picked;
  if (import.meta.env.DEV) {
    const allAudio = (r.streaming_data?.adaptive_formats ?? []).filter((f) => f.has_audio && !f.has_video).map((f) => ({ itag: f.itag, mime: f.mime_type, kbps: Math.round(f.bitrate / 1000), ch: f.audio_channels ?? 2, ok: canPlayFormat(f.mime_type) }));
    console.warn(`Signed-in player ${id} (${hostUsed}): adWait=${wait}s`, allAudio);
  }
  if (!format) throw new Error("No stream this player can play");
  const u = new URL(await format.decipher(y.session.player));
  u.searchParams.set("cver", R.tvPlay);
  const url = u.toString(), size = format.content_length!, firstEnd = Math.min(R.chunk, size) - 1;
  // Probe chunk 0 before treating adWait as ad-gated: if googlevideo serves 206, play straight away.
  const grab0 = () => ytFetch(url, { headers: { range: `bytes=0-${firstEnd}` } });
  let r0 = await grab0();
  if (r0.status === 403 && wait > 0) {
    if (!waitAds) throw new Error("ad-gated");
    if (wait > 15) throw new Error(`Ad wait too long (${wait}s)`);
    await new Promise((ok) => setTimeout(ok, (wait + 0.5) * 1000));
    r0 = await grab0();
  } else if (r0.status === 403 && waitAds) {
    await new Promise((ok) => setTimeout(ok, 1500));
    r0 = await grab0();
  }
  if (!r0.ok) throw new Error(`Signed-in stream refused: ${r0.status} (${hostUsed})`);
  const first = r0.arrayBuffer();
  first.catch(() => {});
  const chunks = [first];
  if (size > R.chunk) {
    const secondEnd = Math.min(2 * R.chunk, size) - 1;
    const r1 = await ytFetch(url, { headers: { range: `bytes=${R.chunk}-${secondEnd}` } });
    if (!r1.ok) {
      r1.body?.cancel?.().catch(() => {});
      throw new Error(`Signed-in stream refused: ${r1.status} (${hostUsed} chunk 1)`);
    }
    const second = r1.arrayBuffer();
    second.catch(() => {});
    chunks.push(second);
    if (size > 2 * R.chunk) chunks.push(...rangeChunks((range) => ytFetch(url, { headers: { range } }), 2 * R.chunk, size));
  }
  const duration = r.video_details?.duration ?? 0;
  const kbps = Math.round((format.bitrate || (size && duration ? (size * 8) / duration : 0)) / 1000) || undefined;
  const note = unsupportedHigh && (kbps ?? 0) < 180 ? "WebKit doesn't support Opus MSE" : undefined;
  if (import.meta.env.DEV) console.warn(`Signed-in stream ${id} (${hostUsed}): itag ${format.itag}, ${kbps ?? "?"} kbps`);
  return { chunks, mime: format.mime_type, duration, loudness: format.loudness_db ?? r.player_config?.audio_config.loudness_db ?? 0, kbps, itag: format.itag, origin: "account" as StreamOrigin, ...(note && { note }) };
}
// A play of 30 seconds or more lands in your YouTube history, as the TV app reports one.
export async function ytPlayed(id: string) {
  if (!ytOn("plays") || !/^[\w-]{11}$/.test(id)) return;
  const t = tracking.get(id) ?? (await tv({ videoId: id, playbackContext: { contentPlaybackContext: { signatureTimestamp: await tvStamp() } } }, "player")).playbackTracking;
  if (!t?.videostatsPlaybackUrl?.baseUrl) throw new Error("YouTube gave no play-report link");
  // A real player says it started (playback) and then how far it got (watchtime), both under one random playback id.
  // They name YouTube Music's web player, so the play shows in YouTube Music's history and not only in YouTube's.
  const cpn = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"[b & 63]).join("");
  const send = async (url: string | undefined, extra: Record<string, string>) => {
    if (!url) return;
    const u = new URL(url);
    for (const [k, v] of Object.entries({ ver: "2", c: "WEB_REMIX", cver: R.remix, cpn, ...extra })) u.searchParams.set(k, v);
    const r = await asMe(u.toString(), { headers: { authorization: `Bearer ${await bearer(useYtMusic.getState().auth!)}` } });
    if (!r.ok) throw new Error(`YouTube answered ${r.status}`);
    if (import.meta.env.DEV) console.warn(`Play sent to YouTube: ${id}, ${r.status}, ${u.pathname}, c=${u.searchParams.get("c")}`);
  };
  await send(t.videostatsPlaybackUrl.baseUrl, {});
  await send(t.videostatsWatchtimeUrl?.baseUrl, { st: "0", et: "30", cmt: "30", el: "detailpage" });
}
// A like or unlike in Mixtape, on YouTube Music too.
export async function ytLike(id: string, on: boolean) {
  if (ytOn("likes") && /^[\w-]{11}$/.test(id)) await tv({ target: { videoId: id } }, on ? "like/like" : "like/removelike");
}
// A page's tiles and the pages after it (up to ~3,000 at most), with the page's title.
async function tvTiles(browseId: string) {
  let j = await tv({ browseId });
  const title = said(dig(j, "entityMetadataRenderer")[0]?.title), tiles: any[] = [];
  for (let i = 0; i < 200; i++) {
    tiles.push(...dig(j, "tileRenderer"));
    const next = dig(j, "nextContinuationData")[0]?.continuation ?? dig(j, "continuationCommand").find((c) => c?.token)?.token;
    if (!next) break;
    j = await tv({ continuation: next });
  }
  return { title, tiles };
}
// A song tile: its title, the channel or artist on the first line, and the length on the picture. A title only in
// invisible characters is "Untitled"; a tile with no title at all is a deleted or private video, left out.
export const visible = (s: string) => s.replace(/[\s\u200b-\u200f\u2060-\u2064\u3164\ufeff]/g, "") !== "";
// Names for those videos, found by import.ts swapVideos or given in Edit Song Info, kept so a list fetched again shows them too.
export const names: Record<string, string> = (() => {
  if (typeof localStorage === "undefined") return {};
  const raw = localStorage.getItem("videoNames");
  if (raw !== null) return safeJson(raw, {});
  const old = safeJson<Record<string, string>>(localStorage.getItem("names"), {});
  const migrated = Object.fromEntries(Object.entries(old).filter(([k, v]) => /^[\w-]{11}$/.test(k) && typeof v === "string"));
  if (Object.keys(migrated).length) safeLsSet("videoNames", JSON.stringify(migrated));
  return migrated;
})();
export const nameVideo = (id: string, title: string) => ((names[id] = title), safeLsSet("videoNames", JSON.stringify(names)));
const untitled = (id: string) => names[id] ?? "Untitled";
const tileTrack = (t: any): Track => {
  const m = t.metadata?.tileMetadataRenderer, by = said(m?.lines?.[0]?.lineRenderer?.items?.[0]?.lineItemRenderer?.text), title = said(m?.title);
  return { id: t.contentId, title: visible(title) ? title : untitled(t.contentId), artists: credits(by).map((name) => ({ name })), thumb: t.header?.tileHeaderRenderer?.thumbnail?.thumbnails?.at(-1)?.url, duration: said(dig(t, "thumbnailOverlayTimeStatusRenderer")[0]?.text) || undefined };
};
// No player: it only reads your library, and YouTube answers the player page 400 from music.youtube.com.
const me = () => (mine ??= Innertube.create({ fetch: fetchAs("https://www.youtube.com"), cookie: useYtMusic.getState().cookie, retrieve_player: false }).catch((e) => { mine = undefined; throw e; }));
const myPage = async (browseId: string) => { const it = await me(); return new YTMusic.Library(await it.actions.execute("/browse", { browseId, client: "YTMUSIC" }), it.actions); };
export async function myCollection(id: string): Promise<Collection> {
  if (!useYtMusic.getState().auth) return collection(id, me());
  const { title, tiles } = await tvTiles(id);
  const tracks = tiles.filter((t) => t.contentType === "TILE_CONTENT_TYPE_VIDEO" && t.contentId && said(t.metadata?.tileMetadataRenderer?.title)).map(tileTrack);
  // The TV pages give no header, so the line under the title is worked out here: count and running time, like any playlist.
  const mins = Math.round(tracks.reduce((n, t) => n + (parseSecs(t.duration) ?? 0), 0) / 60), h = Math.floor(mins / 60);
  return { title, by: [], kind: "Playlist", meta: [`${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`, h ? `${h} hr ${mins % 60} min` : `${mins} min`], tracks };
}
// Your playlists, as Library → Playlists lists them, less Liked Music (brought over as likes) and Episodes for Later:
// each one's id, name, cover and song count where YouTube gives one.
export type MyList = { id: string; title: string; thumb?: string; count?: number };
const counted = (s: string) => { const n = /([\d,.]+)\s*(song|track|video|episode)/i.exec(s)?.[1]; return n ? +n.replace(/\D/g, "") : undefined; };
export async function myPlaylists(): Promise<MyList[]> {
  const lists: MyList[] = [], add = (l: MyList) => l.id.startsWith("VL") && !/^VL(LM|SE)$/.test(l.id) && !lists.some((x) => x.id === l.id) && lists.push(l);
  if (useYtMusic.getState().auth) {
    for (const t of (await tvTiles("FEmusic_liked_playlists")).tiles) {
      const m = t.metadata?.tileMetadataRenderer;
      add({ id: t.onSelectCommand?.browseEndpoint?.browseId ?? "", title: said(m?.title), thumb: t.header?.tileHeaderRenderer?.thumbnail?.thumbnails?.at(-1)?.url, count: counted(dig(m?.lines, "lineItemRenderer").map((x: any) => said(x.text)).join(" ")) });
    }
    return lists;
  }
  let page: YTMusic.Library | YTMusic.LibraryContinuation = await myPage("FEmusic_liked_playlists");
  for (let i = 0; i < 20; i++) {
    for (const x of (page.page.contents_memo ?? page.page.continuation_contents_memo)?.getType(YTNodes.MusicTwoRowItem) ?? []) if (x.item_type === "playlist" && x.id) add({ id: x.id, title: x.title?.toString() ?? "", thumb: x.thumbnail?.at(-1)?.url, count: counted(x.subtitle?.toString() ?? "") });
    if (!page.has_continuation) break;
    page = await page.getContinuation();
  }
  return lists;
}
// What you played lately, newest first. YouTube Music only says which day ("Today", "Yesterday", "Last week"), so
// each day's plays get a minute apart from its start, in the order it lists them.
// ponytail: older days than yesterday are counted a day apart; good enough for History's order.
export async function myHistory() {
  const shelves = (await myPage("FEmusic_history")).page.contents_memo?.getType(YTNodes.MusicShelf) ?? [];
  const day = new Date().setHours(0, 0, 0, 0);
  return shelves.flatMap((s, d) => {
    const at = /today/i.test(s.title?.toString() ?? "") ? Date.now() : day - (d - (/today/i.test(shelves[0]?.title?.toString() ?? "") ? 1 : 0)) * 86_400_000;
    return toTracks(s.contents?.filterType(YTNodes.MusicResponsiveListItem)).map((t, i) => ({ t, at: at - (i + 1) * 60_000 }));
  });
}

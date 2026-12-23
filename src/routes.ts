import { isCode } from "./short";

export const CANONICAL_ORIGIN = "https://www.mixtaped.tech";

export type RouteKind =
  | "landing"
  | "app"
  | "legal"
  | "done"
  | "callback"
  | "shared"
  | "profile"
  | "song"
  | "album"
  | "artist"
  | "playlist"
  | "jam"
  | "connect"
  | "download"
  | "resolver"
  | "not-found";

// A song's, album's, artist's or YouTube playlist's own Mixtape address, from the id the app knows it by, and back, as short as other
// services' are: Deezer's number alone (/song/3135556), YouTube's 11 characters or Spotify's 22, sc- and SoundCloud's number, an artist's
// channel without its UC. YouTube's albums, artists and playlists also have a code of 11 letters ("~<code>" here), which the account's
// server knows the id of (account.ts shorter). Addresses written the older way (dz:, sp:, sc:, UC…) still open. Your own Liked Music (LM) opens for nobody else.
export type Item = { kind: "song" | "album" | "artist" | "playlist"; id: string };
const ITEM = String.raw`(?:(song)/(sc-\d+|[\w-]{11}|\d{1,10}|[0-9A-Za-z]{22}|(?:dz|sc):\d+|sp:[0-9A-Za-z]{22})|(album)/(MPRE[\w-]+|\d{1,10}|dz:\d+|[0-9A-Za-z]{11})|(artist)/(UC[\w-]{22}|[\w-]{22}|[0-9A-Za-z]{11})|(playlist)/([\w-]{11,}))(?![\w:-])`;
const ITEM_PATH = new RegExp(`^/${ITEM}$`), ITEM_LINK = new RegExp(`^(?:/|mixtape:|(?:https?://)?(?:www\\.)?mixtaped\\.tech/)${ITEM}`);
const idOf = (kind: string, s: string) =>
  kind === "song" ? (/^sc-\d+$/.test(s) ? s.replace("-", ":") : /^\d{1,10}$/.test(s) ? `dz:${s}` : /^\w{22}$/.test(s) ? `sp:${s}` : s)
  : kind === "album" && /^(dz:)?\d+$/.test(s) && !isCode(s) ? `dz:album:${s.replace("dz:", "")}`
  : isCode(s) ? `~${s}`
  : kind === "artist" ? s.replace(/^(?=.{22}$)/, "UC") : kind === "playlist" ? `VL${s}` : s;
const read = (re: RegExp, text: string): Item | undefined => {
  const [kind, id] = re.exec(text.trim().replace(/%3A/gi, ":"))?.slice(1).filter(Boolean) ?? [];
  return kind ? { kind: kind as Item["kind"], id: idOf(kind, id) } : undefined;
};
export const itemOf = (link: string) => read(ITEM_LINK, link);
export function itemPath(kind: Item["kind"], id: string): string | undefined {
  const short = { song: /^(?:dz:(?=\d{1,10}$)|sp:(?=\w{22}$))/, album: /^dz:album:(?=\d{1,10}$)/, artist: /^UC(?=.{22}$)/, playlist: /^VL/ }[kind];
  const path = `${kind}/${id.replace(short, "").replace(/^sc:/, "sc-").replace(/^dz:album:/, "dz:").replace(/^~/, "")}`;
  // Only an address that leads back to the same thing: an id of a kind we don't know gets none.
  return read(ITEM_PATH, `/${path}`)?.id === id ? path : undefined;
}

/** Normalize a URL pathname by collapsing trailing slashes while preserving "/". */
export function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "");
  return clean === "" ? "/" : clean;
}

/** Classify a web pathname into its Mixtape route kind without DOM dependencies. */
export function classifyPath(pathname: string): RouteKind {
  const p = normalizePath(pathname);
  if (p === "/") return "landing";
  if (p === "/app") return "app";
  if (p === "/privacy" || p === "/terms") return "legal";
  if (p === "/signed-in" || p === "/signed-up" || p === "/spotify/connected") return "done";
  if (p === "/spotify/callback") return "callback";
  if (p === "/resolver.json") return "resolver";
  if (/^\/p\/[0-9A-Za-z]{11}$/.test(p)) return "shared";
  if (/^\/list\/[0-9a-f-]{36}\/[\w-]+$/i.test(p)) return "shared";
  if (/^\/@[a-z0-9_.]{3,24}$/i.test(p)) return "profile";
  if (/^\/u\/[0-9a-f-]{36}$/i.test(p)) return "profile";
  if (/^\/jam\/[A-Z0-9]{6}$/i.test(p)) return "jam";
  if (/^\/connect\/[A-Z0-9-]{4,20}$/i.test(p)) return "connect";
  if (/^\/dl\/(?:mac|win)$/i.test(p)) return "download";
  return read(ITEM_PATH, p)?.kind ?? "not-found";
}

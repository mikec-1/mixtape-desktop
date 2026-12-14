export const CANONICAL_ORIGIN = "https://www.mixtaped.tech";

export type RouteKind =
  | "landing"
  | "app"
  | "legal"
  | "done"
  | "callback"
  | "shared"
  | "profile"
  | "jam"
  | "connect"
  | "download"
  | "resolver"
  | "not-found";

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
  return "not-found";
}

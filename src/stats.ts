import { version } from "../package.json";
import { inApp, webHeaders } from "./http";

export type UsageEvent =
  | "app_open"
  | "play_ok"
  | "play_fail"
  | "import_spotify"
  | "import_apple"
  | "import_ytm"
  | "import_deezer"
  | "import_soundcloud"
  | "import_file"
  | "jam_host"
  | "jam_join"
  | "lyrics_open"
  | "search";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const plat = (): "mac" | "windows" | "linux" | "web" =>
  !inApp ? "web" : /Mac/.test(navigator.userAgent) ? "mac" : /Win/.test(navigator.userAgent) ? "windows" : "linux";

let enabled = inApp;
let timer = 0;
const pending = new Map<UsageEvent, number>();

export function setUsageEnabled(on: boolean) {
  enabled = on;
  if (!on) {
    pending.clear();
    clearTimeout(timer);
    timer = 0;
  }
}

export function consentPending(): boolean {
  if (inApp) return false;
  try {
    return !localStorage.consentAsked;
  } catch {
    return false;
  }
}

export function flushUsage() {
  clearTimeout(timer);
  timer = 0;
  if (!enabled || !SUPABASE_URL || !pending.size || !navigator.onLine) return;
  const events: Record<string, number> = {};
  for (const [k, v] of pending) events[k] = Math.min(500, v);
  pending.clear();
  void globalThis
    .fetch(`${SUPABASE_URL}/rest/v1/rpc/bump_usage`, {
      method: "POST",
      headers: { ...webHeaders(), "content-type": "application/json" },
      body: JSON.stringify({ events, plat: plat(), ver: version.slice(0, 24) }),
      keepalive: true,
    })
    .catch(() => {});
}

export function track(event: UsageEvent) {
  if (!enabled || !SUPABASE_URL) return;
  pending.set(event, Math.min(500, (pending.get(event) ?? 0) + 1));
  if (!timer) timer = window.setTimeout(flushUsage, 60_000);
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushUsage();
  });
}

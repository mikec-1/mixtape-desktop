import { Check, Copy, Gauge, Globe, Moon, Pause, Play, Radio, Repeat, Shuffle, SkipBack, SkipForward, SlidersVertical, Sun, Volume2, Wind } from "lucide-react";
import type React from "react";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { version } from "../package.json";
import { analyticsConsentPending, setAnalyticsConsent, trackEvent } from "./analytics";
import { blobAvatar } from "./avatar";
import { Logo } from "./done";
import { LangMenu } from "./flag";
import { useLang } from "./i18n";
import { LANDING } from "./locales/landing";
import { Wall } from "./wall";

// The website's front page on /: what Mixtape is, why switch, and the download for your computer.
// Ad/campaign URLs (?utm_*, ?fbclid, #lyrics...) still land here; /app (plus OAuth callbacks and shared links) opens the web app.
// Already signed in on the web: / opens the app directly unless ?site or a section #hash asks for the site.
// Drawn without the app, so it paints at once.
export const isLanding = () => {
  try {
    if (location.pathname !== "/" || sessionStorage.handoff) return false;
    const q = new URLSearchParams(location.search);
    if (import.meta.env.DEV && q.has("unreleased")) return false;
    if (q.has("code") || q.has("error") || q.has("token_hash") || (q.has("app") && q.has("state"))) return false;
    if (/^#(?:\/|@|p\/|jam\/|access_token=|error=)/i.test(location.hash)) return false;
    if (q.has("site") || location.hash.length > 1) return true;
    const auth = localStorage.getItem("sleeve-auth");
    if (auth && auth !== "null") return false;
    const acc = localStorage.getItem("account");
    if (acc && JSON.parse(acc)?.state?.user?.id) return false;
    return true;
  } catch {
    return false; // storage blocked: just the app
  }
};

const open = (where?: unknown) => {
  trackEvent("open_web_app", { location: typeof where === "string" ? where : "landing" });
  location.assign("/app");
};

const REPO = "https://github.com/mikec-1/mixtape-desktop";
const REL = `${REPO}/releases`;
const DISCORD = "https://discord.gg/G8uNegkJc3";
// An iPad says it's a Mac, but it has a touch screen.
const os = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints < 2 ? "mac" : /Windows/.test(navigator.userAgent) ? "win" : "web";
type Pick = "mac" | "win" | "web";
const PICK_FILES: Record<Pick, string | undefined> = {
  mac: `Mixtape_${version}_universal.dmg`,
  win: `Mixtape_${version}_x64-setup.exe`,
  web: undefined,
};
const file = (p: Pick) => {
  if (p === "web") return "/app";
  if (import.meta.env.DEV) return `${REL}/download/v${version}/${PICK_FILES[p]}`;
  const utm = new URLSearchParams(location.search).get("utm_source");
  return `/dl/${p}${utm ? `?utm_source=${encodeURIComponent(utm)}` : ""}`;
};

const FOLDER = "M3.5 7A1.5 1.5 0 0 1 5 5.5h4.5l2 2.5H19a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z";
const WinIcon = () => <svg viewBox="0 0 24 24" width={14} height={14} fill="currentColor" aria-hidden><path d="M3 5.2 10.8 4v7.3H3V5.2Zm8.8-1.4L21 2.4v8.9h-9.2V3.8ZM3 12.7h7.8V20L3 18.8v-6.1Zm8.8 0H21v8.9l-9.2-1.4v-7.5Z" /></svg>;
const GlobeSm = () => <Globe size={15} strokeWidth={1.9} aria-hidden />;
const AppleIcon = () => <svg viewBox="0 0 24 24" width={15} height={15} fill="currentColor" aria-hidden><path d="M16.36 12.76c-.02-2.1 1.72-3.12 1.8-3.17-.98-1.44-2.51-1.63-3.05-1.66-1.28-.13-2.53.77-3.19.77-.67 0-1.68-.75-2.77-.73-1.41.02-2.73.83-3.45 2.09-1.49 2.58-.38 6.38 1.05 8.47.72 1.02 1.55 2.16 2.65 2.12 1.07-.04 1.48-.68 2.77-.68 1.28 0 1.66.68 2.78.66 1.15-.02 1.88-1.03 2.57-2.06.83-1.19 1.16-2.36 1.18-2.42-.03-.01-2.25-.86-2.27-3.49ZM14.27 6.57c.58-.72.98-1.7.87-2.7-.84.04-1.89.57-2.49 1.27-.53.62-1.01 1.63-.89 2.59.95.07 1.92-.47 2.51-1.16Z" /></svg>;
const Caret = () => <svg viewBox="0 0 10 10" width={10} height={10} fill="currentColor" aria-hidden><path d="M2 3.5h6L5 7.2Z" /></svg>;
const GitHubIcon = () => <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" aria-hidden><path d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-1.04-.01-1.89-2.78.62-3.37-1.21-3.37-1.21-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.37-2.22-.26-4.55-1.14-4.55-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.81 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.25C22 6.59 17.52 2 12 2Z" /></svg>;
const DiscordIcon = () => <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" aria-hidden><path d="M20.32 4.37a19.8 19.8 0 0 0-4.9-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.26a18.3 18.3 0 0 0-5.46 0 12.6 12.6 0 0 0-.62-1.26.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.05 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.22-2a.08.08 0 0 0-.04-.1 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.12c.13-.1.25-.19.37-.29a.08.08 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.08.08 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.1c.36.7.77 1.37 1.22 2a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.68-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z" /></svg>;
const Quote = () => <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden><path d="M10 7H6a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2v2a2 2 0 0 1-2 2H5v2h1a4 4 0 0 0 4-4V7Zm10 0h-4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h2v2a2 2 0 0 1-2 2h-1v2h1a4 4 0 0 0 4-4V7Z" /></svg>;

// The page's own look: Nonchalant's squarer 8px controls, concentric 14px/6px/8px menus, and clean neutral canvas matching hello.tsx.
const CSS = `
.lp { overflow-x: clip; scroll-behavior: smooth; --a: light-dark(#c24e00, #ff7a1a); --fill: #ff6b00; --b: oklch(from #ff6b00 calc(l + 0.08) c calc(h + 40));
  --dim: light-dark(#585860, #a39d96); --win: light-dark(#f2f2f5, #0b0b0c); --surface: light-dark(#ffffff, #141416);
  --raise: light-dark(rgb(24 24 27 / 0.045), rgb(255 250 245 / 0.055)); --ring: light-dark(rgb(24 24 27 / 0.1), rgb(255 250 245 / 0.1)); --menu: light-dark(rgb(255 255 255 / 0.94), rgb(24 23 21 / 0.88));
  font-family: var(--font-display); font-stretch: 125%; color: var(--color-ink);
  background: var(--win); }
.lp ::selection { background: color-mix(in oklab, var(--fill) 32%, transparent); }
.lp :is(.font-bold, .font-extrabold, .font-black) { font-stretch: 125%; }
.lp h1, .lp h2 { font-weight: 800; letter-spacing: -0.03em; line-height: 0.92; text-wrap: balance; }
.lp .dim { color: var(--dim); }
.lp .mono { font: 600 12px/1.4 var(--font-mono); font-variant-numeric: tabular-nums; font-stretch: 100%; color: var(--dim); }
.lp .txt { font-weight: 600; color: var(--dim); transition: color .15s; } .lp .txt:hover { color: var(--color-ink); }
.lp .ghost { height: 44px; align-items: center; gap: 8px; padding: 0 15px; border-radius: 8px; font-size: 14px; font-weight: 600; white-space: nowrap; background: var(--raise); box-shadow: inset 0 0 0 1px var(--ring); transition: background .15s, color .15s, transform .15s var(--ease-out); }
.lp .ghost:hover { background: color-mix(in oklab, var(--color-ink) 8%, transparent); } .lp .ghost:active { transform: scale(.98); }
.lp .word { display: inline-block; animation: lp-up .85s var(--ease-out) both; } @keyframes lp-up { from { opacity: 0; transform: translateY(.35em); } }
.lp .hero { min-height: clamp(480px, 74dvh, 720px); display: flex; flex-direction: column; justify-content: center; padding-block: clamp(56px, 9vh, 112px); }
.lp .dl { display: inline-flex; height: 44px; align-items: stretch; border-radius: 8px; background: var(--color-ink); color: var(--color-paper); font-size: 14.5px; font-weight: 700; white-space: nowrap; box-shadow: 0 1px 2px rgb(0 0 0 / .15), 0 10px 24px -12px rgb(0 0 0 / .35); transition: transform .15s var(--ease-out), opacity .15s; }
.lp .dl > * { display: flex; align-items: center; gap: 8px; transition: background .15s; }
.lp .dl > *:hover { background: color-mix(in oklab, var(--color-paper) 10%, transparent); }
.lp .dl > *:active { transform: scale(.98); }
.lp .dl > :first-child { padding: 0 16px; border-radius: 8px 0 0 8px; }
.lp .dl > :last-child { width: 36px; justify-content: center; border-radius: 0 8px 8px 0; border-left: 1px solid color-mix(in oklab, var(--color-paper) 16%, transparent); }
.lp .dl > :last-child svg { transition: transform .2s var(--ease-out); }
.lp .dl > :last-child[aria-expanded="true"] svg { transform: rotate(180deg); }
.lp-pop { position: fixed; z-index: 9999; width: min(300px, calc(100vw - 32px)); padding: 6px; border-radius: 14px;
  --a: light-dark(#c24e00, #ff7a1a); --dim: light-dark(#585860, #a39d96); --raise: light-dark(rgb(24 24 27 / 0.045), rgb(255 250 245 / 0.055)); --ring: light-dark(rgb(24 24 27 / 0.1), rgb(255 250 245 / 0.1)); --menu: light-dark(rgb(255 255 255 / 0.94), rgb(24 23 21 / 0.92));
  font-family: var(--font-display); font-stretch: 125%; color: var(--color-ink);
  background: var(--menu); -webkit-backdrop-filter: blur(24px) saturate(1.6); backdrop-filter: blur(24px) saturate(1.6);
  box-shadow: inset 0 0 0 1px var(--ring), inset 0 1px 0 light-dark(rgb(255 255 255 / .7), rgb(255 255 255 / .08)), 0 20px 48px -16px rgb(0 0 0 / .45);
  animation: var(--animate-menu); }
.lp-pop .dim { color: var(--dim); }
.lp-pop .mono { font: 600 12px/1.4 var(--font-mono); font-variant-numeric: tabular-nums; font-stretch: 100%; color: var(--dim); }
.lp .shot { position: relative; } .lp .shot > img { position: relative; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--ring), 0 40px 80px -32px rgb(0 0 0 / .55); }
/* A picture's light on the page behind it: the picture a few pixels small, stretched. A real blur this size is redrawn on every scrolled frame. */
.lp .shot > .glow { position: absolute; inset: -9% -8% -13%; width: 116%; max-width: none; height: 122%; opacity: .42; pointer-events: none; mask-image: radial-gradient(closest-side, #000 45%, transparent); }
html[data-theme="light"] .lp .glow { opacity: .3; }
@media (prefers-color-scheme: light) { html:not([data-theme="dark"]) .lp .glow { opacity: .3; } }
/* Off screen (Landing's observer), the endless loops stop; one-off entrances still play, so nothing waits to appear. */
.lp .off :is(.room, .record > i, .spin, .unspin, .fly, .ping, .slide, .bob, .animate-\\[wall_linear_infinite\\]) { animation-play-state: paused !important; }
/* The room a cover lights: the cover 8 pixels small, stretched past the edges and drifting. */
.lp .room { position: absolute; inset: -30%; width: 160%; max-width: none; height: 160%; pointer-events: none; animation: lp-drift 16s ease-in-out infinite alternate; }
@keyframes lp-drift { from { transform: translate(-7%, -5%); } to { transform: translate(7%, 6%); } }
.lp nav .sec a { display: flex; height: 32px; align-items: center; padding: 0 8px; border-radius: 6px; font-size: 13px; font-weight: 600; white-space: nowrap; color: var(--dim); transition: color .15s, background .15s; } .lp nav .sec a:hover { color: var(--color-ink); } .lp nav .sec a.on { color: var(--color-ink); background: var(--surface); box-shadow: inset 0 0 0 1px var(--ring); }
.lp .seg button { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 6px; color: var(--dim); transition: color .15s, background .15s; } .lp .seg button:hover { color: var(--color-ink); } .lp .seg button[aria-pressed="true"] { color: var(--a); background: var(--surface); box-shadow: inset 0 0 0 1px var(--ring); }
.lp .card { display: flex; flex-direction: column; overflow: hidden; border-radius: 12px; background: var(--surface); box-shadow: inset 0 0 0 1px var(--ring), 0 18px 40px -28px rgb(0 0 0 / .35); padding: clamp(20px, 2.4vw, 28px); }
.lp .grow { transform: scaleX(0); transform-origin: left; transition: transform 1.2s var(--ease-out); } .lp .rise.in .grow { transform: none; }
.lp .row { animation: lp-row .45s var(--ease-out) both; } @keyframes lp-row { from { opacity: 0; transform: translateY(10px); } }
.lp .fade { animation: lp-fade .35s var(--ease-out) both; } @keyframes lp-fade { from { opacity: 0; transform: translateY(4px); } }
.lp .orbit { container-type: inline-size; } .lp .orbit .track { position: absolute; left: 50%; top: 50%; translate: -50% -50%; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--ring); }
.lp .spin { position: absolute; inset: 0; animation: lp-turn 80s linear infinite; } .lp .unspin { animation: lp-turn 80s linear infinite reverse; }
@keyframes lp-turn { to { rotate: 360deg; } }
.lp .orbit .src { position: absolute; display: grid; width: 15%; height: 15%; place-items: center; border-radius: 12px; translate: -50% -50%; background: var(--bg); color: var(--k); box-shadow: 0 12px 28px -12px rgb(0 0 0 / .45); transition: scale .5s var(--ease-out), box-shadow .5s var(--ease-out); }
.lp .orbit .src:hover { scale: 1.06; } .lp .orbit .src.on { scale: 1.14; box-shadow: 0 0 0 3px var(--win), 0 0 0 5px var(--c), 0 16px 40px -10px var(--c); }
.lp .lane { position: absolute; left: 50%; top: 50%; width: 0; height: 0; opacity: 0; transition: opacity .5s; } .lp .lane.on { opacity: 1; }
.lp .fly { position: absolute; width: 8cqw; height: 8cqw; margin: -4cqw 0 0 -4cqw; animation: lp-fly 2.7s cubic-bezier(.55, 0, .75, .4) infinite both; }
.lp .fly img { width: 100%; height: 100%; border-radius: 6px; box-shadow: 0 6px 16px -6px rgb(0 0 0 / .5); }
@keyframes lp-fly { from { translate: 33cqw 0; opacity: 0; scale: .6; } 18% { opacity: 1; scale: 1; } to { translate: 9cqw 0; opacity: 1; scale: .55; } }
.lp .ping { position: absolute; inset: -6%; border-radius: 50%; box-shadow: 0 0 0 1.5px var(--c); animation: lp-ping 2.7s var(--ease-out) infinite; } @keyframes lp-ping { from { opacity: .7; } to { scale: 1.9; opacity: 0; } }
.lp .bar-fill { animation: lp-fill 5.5s linear forwards; transform-origin: left; } @keyframes lp-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.lp .lyr { transition: transform .7s var(--ease-out); } .lp .lyr p { transition: opacity .5s; }
.lp .slide { animation: lp-slide 40s linear infinite; } .lp .slide:hover { animation-play-state: paused; } @keyframes lp-slide { to { translate: -50% 0; } }
.lp .bob { animation: lp-bob 3.6s ease-in-out infinite alternate; } @keyframes lp-bob { to { translate: 0 -6px; } }
.lp details summary { list-style: none; cursor: pointer; display: flex; min-height: 56px; align-items: center; justify-content: space-between; gap: 16px; padding: 0 14px; border-radius: 8px; font-family: var(--font-display); font-stretch: 125%; font-size: 16px; font-weight: 700; transition: background .15s; }
.lp details summary::-webkit-details-marker { display: none; } .lp details summary:hover { background: var(--raise); }
.lp details summary i { font-style: normal; color: var(--dim); transition: transform .2s var(--ease-out); } .lp details[open] summary i { transform: rotate(45deg); color: var(--a); }
:root[data-motion="reduce"] .lp :is(.spin, .unspin, .fly, .ping, .bob, .slide, .room, .bar-fill, .row, .fade, .animate-pulse) { animation: none !important; }
:root[data-motion="reduce"] .lp :is(.fly, .ping) { display: none; }
:root[data-motion="reduce"] .lp .word { animation: none; opacity: 1; transform: none; }
@supports not (color: light-dark(#000, #fff)) {
  .lp, .lp-pop { --a: #c24e00; --dim: #585860; --win: #f2f2f5; --surface: #ffffff; --raise: rgb(24 24 27 / 0.045); --ring: rgb(24 24 27 / 0.1); --menu: rgb(255 255 255 / 0.94); }
  html[data-theme="dark"] .lp, html[data-theme="dark"] .lp-pop { --a: #ff7a1a; --dim: #a39d96; --win: #0b0b0c; --surface: #141416; --raise: rgb(255 250 245 / 0.055); --ring: rgb(255 250 245 / 0.1); --menu: rgb(24 23 21 / 0.92); }
  @media (prefers-color-scheme: dark) {
    html:not([data-theme="light"]) .lp, html:not([data-theme="light"]) .lp-pop { --a: #ff7a1a; --dim: #a39d96; --win: #0b0b0c; --surface: #141416; --raise: rgb(255 250 245 / 0.055); --ring: rgb(255 250 245 / 0.1); --menu: rgb(24 23 21 / 0.92); }
  }
}
@supports not (color: oklch(from red l c h)) {
  .lp { --b: #ff9233; }
}
`;

// Fades a block up the first time it scrolls into view.
function Rise({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, io = new IntersectionObserver(([e]) => e.isIntersecting && (el.classList.add("in"), io.disconnect()), { rootMargin: "0px 0px -6% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`rise ${className}`}>{children}</div>;
}

const GitHubBtn = () => (
  <a href={REPO} target="_blank" rel="noopener" onClick={() => trackEvent("outbound_click", { target: "github" })} className="txt inline-flex h-11 items-center gap-2 px-2 text-[14px]">
    <GitHubIcon />
    <span>GitHub</span>
  </a>
);

const DiscordBtn = () => (
  <a href={DISCORD} target="_blank" rel="noopener" onClick={() => trackEvent("outbound_click", { target: "discord" })} className="txt inline-flex h-11 items-center gap-2 px-2 text-[14px]">
    <DiscordIcon />
    <span>Discord</span>
  </a>
);

// The download: Liner-inspired split ink control with a concentric frosted platform menu and GitHub beside it.
function Get({ center, extra }: { center?: boolean; extra?: React.ReactNode }) {
  const copy = LANDING[useLang()];
  const [pick, setPick] = useState<Pick>(os), [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; origin: string } | null>(null), [got, setGot] = useState(false);
  const ref = useRef<HTMLDivElement>(null), pop = useRef<HTMLDivElement>(null);
  const toggleMenu = () => {
    if (pos) return setPos(null);
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(300, window.innerWidth - 32);
    const left = Math.max(16, Math.min(window.innerWidth - w - 16, center ? r.left + r.width / 2 - w / 2 : r.left));
    const flip = window.innerHeight - r.bottom < 220 && r.top > 220;
    setPos(flip ? { left, bottom: window.innerHeight - r.top + 6, origin: "bottom left" } : { left, top: r.bottom + 6, origin: "top left" });
  };
  useEffect(() => {
    if (!pos) return;
    const off = (e: Event) => {
      if (e instanceof KeyboardEvent) return e.key === "Escape" && setPos(null);
      const t = e.target as Node | null;
      if (t && (ref.current?.contains(t) || pop.current?.contains(t))) return;
      setPos(null);
    };
    const close = () => setPos(null);
    addEventListener("pointerdown", off);
    addEventListener("keydown", off);
    addEventListener("scroll", close, true);
    addEventListener("resize", close);
    return () => (removeEventListener("pointerdown", off), removeEventListener("keydown", off), removeEventListener("scroll", close, true), removeEventListener("resize", close));
  }, [pos]);
  const p = copy.get.picks[pick];
  return (
    <div className={center ? "flex flex-col items-center" : ""}>
      <div className={`flex flex-wrap items-center gap-2.5 ${center ? "justify-center" : ""}`}>
        <div ref={ref} className="relative">
          <div className="dl">
            {pick === "web" ? <button onClick={() => open(center ? "cta" : "hero")}>{copy.get.openMixtape}</button> : <a href={file(pick)} onClick={() => (setGot(true), trackEvent("download_click", { platform: pick, location: center ? "cta" : "hero" }))}>{copy.get.downloadFor(p.name)}</a>}
            <button aria-label={copy.get.choosePlatform} aria-expanded={!!pos} onClick={toggleMenu}><Caret /></button>
          </div>
          {pos && createPortal(
            <div ref={pop} className="lp-pop" role="menu" style={{ left: pos.left, top: pos.top, bottom: pos.bottom, transformOrigin: pos.origin }}>
              {(Object.keys(PICK_FILES) as Pick[]).map((k, idx) => {
                const I = { mac: AppleIcon, win: WinIcon, web: GlobeSm }[k], go = () => (setPick(k), setGot(k !== "web"), setPos(null)), body = (
                  <>
                    <span className="grid w-4 flex-none place-items-center text-(--a)">{k === pick && <Check size={14} strokeWidth={2.2} />}</span>
                    <span className="dim grid w-4 flex-none place-items-center"><I /></span>
                    <span className="min-w-0 flex-1 truncate">{copy.get.picks[k].label}</span>
                    <span className="mono flex-none">{copy.get.picks[k].kind}</span>
                  </>
                );
                return (
                  <div key={k}>
                    {idx > 0 && <div className="my-1 h-px bg-(--ring)" />}
                    {k === "web"
                      ? <button role="menuitem" className="flex w-full min-h-9 items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13.5px] font-semibold transition-colors hover:bg-(--raise)" onClick={() => (go(), open(center ? "cta_menu" : "hero_menu"))}>{body}</button>
                      : <a role="menuitem" className="flex w-full min-h-9 items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13.5px] font-semibold transition-colors hover:bg-(--raise)" href={file(k)} onClick={() => (go(), trackEvent("download_click", { platform: k, location: center ? "cta_menu" : "hero_menu" }))}>{body}</a>}
                  </div>
                );
              })}
              <div className="my-1 h-px bg-(--ring)" />
              <a href={REL} role="menuitem" className="flex w-full min-h-9 items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13.5px] font-semibold transition-colors hover:bg-(--raise)">
                <span className="w-4 flex-none" />
                <span className="dim grid w-4 flex-none place-items-center text-[13px]">↗</span>
                <span className="min-w-0 flex-1">{copy.get.allReleases}</span>
                <span className="mono flex-none">v{version}</span>
              </a>
            </div>,
            document.body,
          )}
        </div>
        {extra}
        <div className={`flex ${center ? "" : "max-sm:-ml-2 max-sm:basis-full lg:max-xl:-ml-2 lg:max-xl:basis-full"}`}><GitHubBtn /><DiscordBtn /></div>
      </div>
      {got && pick !== "web" ? (
        <p className={`dim mt-4 max-w-[52ch] text-[14px] leading-relaxed ${center ? "text-center" : ""}`} role="status">
          <b className="font-semibold text-ink">{copy.get.almostThere}</b> {pick === "mac" ? <>{copy.get.macInstructionsBefore}<b className="font-semibold text-ink">{copy.get.macInstructionsBold}</b>{copy.get.macInstructionsAfter}</> : <>{copy.get.winInstructionsBefore}<b className="font-semibold text-ink">{copy.get.winInstructionsBold1}</b>{copy.get.winInstructionsMid}<b className="font-semibold text-ink">{copy.get.winInstructionsBold2}</b>{copy.get.winInstructionsAfter}</>}
        </p>
      ) : <p className="dim mt-3.5 text-[13px]">{p.needs}</p>}
    </div>
  );
}

function Head({ title, says }: { title: React.ReactNode; says: string }) {
  return (
    <Rise>
      <h2 className="text-[clamp(32px,4.4vw,60px)] text-ink">{title}</h2>
      <p className="dim mt-4 max-w-[50ch] text-[clamp(16px,1.25vw,18px)] leading-relaxed">{says}</p>
    </Rise>
  );
}

// A real song's shape (150 levels in base 36, measured by the app), for every waveform on the page.
const WAVE = [..."899aaaaa8cccfcc9bkljhlkljnlklljknmkjkmmmopqwuuuvuuvutuuutuutvxvuxwsgqyxzyxxzzl65445555deekjgkggiggekifeommljkommojlnmoqqrpoomqookmkjjjkjkornqnnqqqa444"].map((c) => parseInt(c, 36) / 35);
const Bars = memo(({ n, w = 2, className = "" }: { n: number; w?: number; className?: string }) => (
  <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" aria-hidden className={`absolute inset-0 size-full ${className}`}>
    <path fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" vectorEffect="non-scaling-stroke" d={Array.from({ length: n }, (_, i) => { const h = Math.max(3, WAVE[Math.floor(((i + 0.5) * 150) / n)] * 84); return `M${i + 0.5} ${50 - h / 2}v${h}`; }).join("")} />
  </svg>
));
// A waveform you can seek. The playing part moves by setBar, straight on the page: a clock that re-rendered React 60 times a second is what made scrolling stutter.
function WaveBar({ at, n, label, onSeek, className = "", lit = "text-[#e9b663]" }: { at: React.RefObject<HTMLDivElement | null>; n: number; label: string; onSeek: (q: number) => void; className?: string; lit?: string }) {
  return (
    <div ref={at} className={`relative min-w-0 flex-1 rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-current ${className}`}>
      <Bars n={n} className="opacity-25" />
      <div className={`absolute inset-0 ${lit}`} style={{ clipPath: "inset(0 100% 0 0)" }}><Bars n={n} /></div>
      <input type="range" min={0} max={1000} defaultValue={0} aria-label={label} onChange={(e) => onSeek(+e.target.value / 1000)} className="absolute inset-0 m-0 h-full! w-full cursor-pointer opacity-0" />
    </div>
  );
}
function setBar(el: HTMLDivElement | null, q: number, says: string) {
  if (!el) return;
  (el.children[1] as HTMLElement).style.clipPath = `inset(0 ${(1 - clamp01(q)) * 100}% 0 0)`;
  const input = el.children[2] as HTMLInputElement;
  input.value = String(Math.round(q * 1000));
  input.setAttribute("aria-valuetext", says);
}

function LiveLyricsWindow({ reduced }: { reduced: boolean }) {
  const copy = LANDING[useLang()];
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), time = useRef<HTMLSpanElement>(null), clock = useRef(0), now = useRef(-1);
  const [seen, setSeen] = useState(false), [play, setPlay] = useState(() => !reduced), [at, setAt] = useState(0);
  useEffect(() => { setPlay(!reduced); }, [reduced]);
  const [lines, setLines] = useState<L[]>(), [failed, setFailed] = useState(false), [story, setStory] = useState(false);
  const [mode, setMode] = useState<"word" | "line">("word");
  const load = (retry?: boolean) => {
    if (retry) got = undefined;
    setFailed(false);
    verse().then((ls) => ls.length ? (setLines(ls), (clock.current = ls[0].s - 1.5)) : setFailed(true)).catch(() => setFailed(true));
  };
  useEffect(() => {
    load();
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.15 });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  const a0 = lines ? lines[0].s - 1.5 : 0, b0 = lines ? lines.at(-1)!.w.at(-1)!.e + 2 : LEN;
  // Everything that moves with the clock: the words of the line being sung (and the one before, whose last note may still ring), the time and the waveform.
  const draw = () => {
    if (!lines) return;
    const t = clock.current;
    let k = 0;
    lines.forEach((l, i) => l.s - 0.35 <= t && (k = i));
    const turned = k !== now.current;
    if (turned) setAt((now.current = k));
    lines.forEach((l, i) => (turned || i === k || i === k - 1) && list.current!.children[i]?.querySelectorAll<HTMLElement>("[data-w]").forEach((el, j) => {
      const { s, e } = l.w[j], p = i < k ? 1 : i > k ? 0 : clamp01((t - s) / Math.max(0.05, e - s)), n = el.children.length;
      if (n) [...el.children].forEach((c, m) => Object.assign((c as HTMLElement).style, fill(clamp01(p * n - m)), i === k || i === k - 1 ? swell(m, n, s, e, t) : { transform: "", filter: "" }));
      else Object.assign(el.style, fill(p), { transform: i === k && t >= s ? "translateY(-3px)" : "" });
    }));
    time.current!.textContent = mm(Math.max(0, t));
    setBar(bar.current, (t - a0) / Math.max(1, b0 - a0), mm(t));
  };
  useLayoutEffect(() => { now.current = -1; draw(); }, [lines, mode]);
  useEffect(() => {
    if (!seen || !play || !lines) return;
    let f = 0, last = performance.now();
    const step = (t: number) => {
      f = requestAnimationFrame(step);
      if (t - last < 15) return; // 60 a second is smooth enough for the fill, and halves the work on 120 Hz screens
      clock.current += (t - last) / 1000; last = t;
      if (clock.current > b0 || clock.current < a0) clock.current = a0;
      draw();
    };
    f = requestAnimationFrame(step);
    return () => cancelAnimationFrame(f);
  }, [seen, play, lines]);
  const seek = (k: number) => { if (lines) { clock.current = lines[Math.max(0, Math.min(lines.length - 1, k))].s - 0.3; draw(); } };
  const y = (list.current?.children[at] as HTMLElement | undefined)?.offsetTop ?? 0;
  return (
    <div ref={box} className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[10px] bg-[#16120e] text-white shadow-[inset_0_0_0_1px_var(--ring),0_40px_80px_-32px_rgb(0_0_0/.55)]">
      <img src={dz(SONG.self[2], "cover", 8)} alt="" className="room" />
      <div className="absolute inset-0 bg-black/45" />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 sm:px-5 sm:pt-4">
        <div className="flex items-center gap-2" aria-hidden>
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-[8px] bg-black/45 p-1 shadow-[inset_0_0_0_1px_rgb(255_255_255/.18)]">
          {(["word", "line"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={`h-7 rounded-[4px] px-2.5 text-[11.5px] font-semibold transition-colors ${mode === m ? "bg-white/16 text-white" : "text-white/60 hover:text-white"}`}>{m === "word" ? copy.live.wordByWord : copy.live.lineByLine}</button>
          ))}
          <span className="h-4 w-px bg-white/15" aria-hidden />
          <button aria-pressed={story} onClick={() => setStory(!story)} className={`flex h-7 items-center gap-1.5 rounded-[4px] pl-1 pr-2.5 text-[11.5px] font-semibold transition-colors ${story ? "text-white" : "text-white/65 hover:text-white"}`}>
            <span className="spark-chip"><Quote /></span>Genius
          </button>
        </div>
      </div>

      {story && (
        <div role="note" className="fade absolute top-14 right-4 z-20 w-[min(320px,calc(100%-32px))] rounded-[18px] bg-[rgb(32_32_36/0.97)] p-4 text-[13.5px] leading-[1.5] text-white/90 shadow-[inset_0_0_0_1px_rgb(255_255_255/.12),0_18px_50px_-12px_rgb(0_0_0/.6)] sm:right-5">
          <p className="mb-2 flex items-center gap-2 text-[11px] font-bold tracking-[0.05em] text-white/60 uppercase">
            <span className="grid size-5 flex-none place-items-center rounded-[50%_50%_50%_14%] bg-[linear-gradient(135deg,#fff27a,#ffb35c)] text-[#1a1a1a] [&_svg]:size-2.5" aria-hidden><Quote /></span>
            {copy.live.aboutThisSong}
            <span className="ml-auto font-semibold tracking-normal text-white/45 normal-case">Genius</span>
          </p>
          <p className="font-medium text-white/90">{copy.live.geniusNote}</p>
        </div>
      )}

      {/* The lyrics, as the app sets them: wide and heavy, dim until they're sung. */}
      <div className="relative flex-1 overflow-hidden [mask-image:linear-gradient(transparent_4%,#000_18%,#000_78%,transparent_98%)]">
        <div ref={list} className="lyr absolute inset-x-[clamp(24px,8%,96px)] top-[22%]" style={{ transform: `translateY(${-y}px)` }}>
          {lines ? lines.map((l, k) => (
            <p key={k} onClick={() => seek(k)} className="disp cursor-pointer pb-[.42em] text-[clamp(25px,3.9vw,54px)] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance" style={{ opacity: k === at ? 1 : 0.38 }}>
              {mode === "line"
                ? <span className={k === at ? "text-white" : "text-white/55"}>{l.w.map((w) => w.x).join(" ")}</span>
                : l.w.map(({ x, s, e }, j) => (
                  <span key={`${mode}${j}`}>{j > 0 && " "}{e - s >= 1 && [...x].length <= 7
                    ? <span data-w className="inline-block whitespace-nowrap">{[...x].map((c, i) => <span key={i} className="inline-block origin-[50%_80%] bg-clip-text text-transparent">{c}</span>)}</span>
                    : <span data-w className="inline-block bg-clip-text text-transparent transition-transform duration-1000">{x}</span>}</span>
                ))}
            </p>
          )) : failed ? (
            <div className="space-y-3">
              <p className="text-[16px] font-semibold text-white/75">{copy.live.lrclibError}</p>
              <button onClick={() => load(true)} className="rounded-[8px] bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-white/25">{copy.live.tryAgain}</button>
            </div>
          ) : (
            <div className="space-y-4" aria-label={copy.live.loadingLyrics}>
              {["68%", "54%", "78%", "60%"].map((w, i) => <div key={i} className="h-8 animate-pulse rounded-[8px] bg-white/15" style={{ width: w, animationDelay: `${i * 120}ms` }} />)}
            </div>
          )}
        </div>
      </div>

      {/* The player bar. On a phone the waveform gets a row of its own. */}
      <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 bg-linear-to-t from-black/45 to-transparent px-3.5 pt-3 pb-3 [grid-template-areas:'song_ctl''wave_wave'] sm:px-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)_minmax(0,1fr)] md:[grid-template-areas:'song_ctl_more''song_wave_more']">
        <div className="flex min-w-0 items-center gap-3 [grid-area:song]">
          <img src={dz(SONG.self[2], "cover", 120)} alt="" className="size-12 flex-none rounded-[6px] shadow-md shadow-black/40" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[14.5px] font-bold text-white">{SONG.self[0]}</p>
            <p className="truncate text-[12.5px] font-medium text-white/65">{SONG.self[1]}</p>
          </div>
          <span className="ml-1 grid size-4.5 flex-none place-items-center rounded-full bg-[#e9b663] text-[#0d0d0f]" aria-hidden><Check size={11} strokeWidth={3} /></span>
        </div>
        <div className="flex items-center justify-center gap-3.5 [grid-area:ctl]">
          <span className="text-white/50 max-sm:hidden" aria-hidden><Shuffle size={15} /></span>
          <button onClick={() => seek(at - 1)} aria-label={copy.live.prevLine} className="text-white/80 transition-colors hover:text-white"><SkipBack size={16} className="fill-current" /></button>
          <button onClick={() => setPlay(!play)} aria-label={play ? copy.live.pause : copy.live.play} className="grid size-9 flex-none place-items-center rounded-full bg-[#e9b663] text-[#0d0d0f] transition-transform active:scale-95">{play ? <Pause size={15} fill="currentColor" strokeWidth={1.8} /> : <Play size={15} fill="currentColor" strokeWidth={1.8} className="ml-0.5" />}</button>
          <button onClick={() => seek(at + 1)} aria-label={copy.live.nextLine} className="text-white/80 transition-colors hover:text-white"><SkipForward size={16} className="fill-current" /></button>
          <span className="text-white/50 max-sm:hidden" aria-hidden><Repeat size={15} /></span>
        </div>
        <div className="flex items-center gap-2.5 [grid-area:wave]">
          <span ref={time} className="mono w-9 text-right !text-[11px] !text-white/60">{mm(Math.max(0, a0))}</span>
          <WaveBar at={bar} n={90} label={copy.live.seek} onSeek={(q) => { if (lines) { clock.current = a0 + q * (b0 - a0); draw(); } }} className="h-6" />
          <span className="mono w-9 !text-[11px] !text-white/60">{mm(LEN)}</span>
        </div>
        <div className="hidden items-center justify-end gap-3 text-white/55 [grid-area:more] md:flex" aria-hidden>
          <SlidersVertical size={15} />
          <Gauge size={15} />
          <Moon size={15} />
          <Volume2 size={15} />
          <span className="h-[3px] w-16 rounded-full bg-white/85" />
        </div>
      </div>
    </div>
  );
}

// The screenshots, 12 pixels wide, for the light behind them.
const GLOW: Record<string, string> = Object.fromEntries(Object.entries({
  home: "UklGRn4AAABXRUJQVlA4WAoAAAAQAAAACwAABwAAQUxQSBQAAAABD3D//4iIICQgaP6PtiGi/2msAVZQOCBEAAAA8AEAnQEqDAAIAAKAQiUAToAekdBTofYAAP76mZEDTV32AWZHj4bbuTUwkpPxUBGfknX9zHmVv33sR62pPTT9SZmAAAA=",
  album: "UklGRmoAAABXRUJQVlA4WAoAAAAQAAAACwAABwAAQUxQSBIAAAABD9D/iAgICQia/6NtiOh/GmtWUDggMgAAANABAJ0BKgwACAACgEIllAJ0AQtkXF7AAP77GIGqyHfuT507qqOPWd/bB0INtXeIoAAA",
  nowplaying: "UklGRnwAAABXRUJQVlA4WAoAAAAQAAAACwAABwAAQUxQSBIAAAABD9D/iAgICQia/6NtiOh/GmtWUDggRAAAAPABAJ0BKgwACAACgEIliAJ0AMd0q9ERAAD++m3wWVuewxl6V575C3+VnlMHagxkzgo/dOF3F7g1v1Yuv/x8YL9NkeAA",
  queue: "UklGRmoAAABXRUJQVlA4WAoAAAAQAAAACwAABwAAQUxQSBIAAAABD9D/iAgICQia/6NtiOh/GmtWUDggMgAAABACAJ0BKgwACAACgEIllAJ0AR9x+r/1YoAA/vqSntbGJFNvZQTulPnrI/U29e6zspAA",
  profile: "UklGRnYAAABXRUJQVlA4WAoAAAAQAAAACwAABwAAQUxQSBIAAAABD9D/iAgICQia/6NtiOh/GmtWUDggPgAAAPABAJ0BKgwACAACgEIllAJ0AR+F6AHAAAD+76wrRcy8euPMTYcfRY/qD6MkPutvC+epGCDBG3LTJ1F2PAAA",
}).map(([k, v]) => [k, `data:image/webp;base64,${v}`]));

function Showcase({ reduced }: { reduced: boolean }) {
  const copy = LANDING[useLang()];
  const [at, setAt] = useState(0);
  const { id: name, cap, alt } = copy.views[at];
  const src = `${import.meta.env.BASE_URL}site/${name}.webp`;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setAt((at + 1) % copy.views.length);
    else if (e.key === "ArrowLeft") setAt((at - 1 + copy.views.length) % copy.views.length);
  };
  return (
    <section id="lyrics" className="mt-[clamp(48px,7vw,96px)] scroll-mt-24">
      <Head title={copy.showcaseTitle} says={copy.showcaseSays} />
      <Rise className="mt-[clamp(28px,4vw,44px)]">
        <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-(--ring)">
          <div role="tablist" aria-label={copy.viewsAria} onKeyDown={onKey} className="flex w-fit max-w-full flex-wrap gap-x-5 gap-y-1">
            {copy.views.map((v, i) => (
              <button key={v.id} role="tab" aria-selected={at === i} tabIndex={at === i ? 0 : -1} onClick={() => setAt(i)} className={`-mb-px flex-none whitespace-nowrap pb-2.5 text-[13.5px] font-semibold transition-colors ${at === i ? "text-ink shadow-[inset_0_-2px_0_var(--fill)]" : "dim hover:text-ink"}`}>{v.label}</button>
            ))}
          </div>
          <p className="dim pb-2 text-[13px]">{cap}</p>
        </div>
        <div className="shot">
          <img src={GLOW[name] ?? dz(SONG.self[2], "cover", 8)} alt="" className="glow" />
          <div className={`relative w-full overflow-hidden rounded-[10px] ${name === "lyrics" ? "max-md:h-[480px] md:aspect-[2400/1507]" : "aspect-[2400/1507] bg-[#141210] shadow-[inset_0_0_0_1px_var(--ring),0_40px_80px_-32px_rgb(0_0_0/.55)]"}`}>
            {name === "lyrics"
              ? <LiveLyricsWindow reduced={reduced} />
              : <img key={name} src={src} alt={alt} width={2400} height={1507} loading="eager" fetchPriority="high" decoding="async" className="fade size-full object-cover object-top" />}
          </div>
        </div>
        <div className="mt-7 grid divide-y divide-(--ring) border-t border-(--ring) pt-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {copy.highlights.map(({ title, desc }, idx) => (
            <div key={idx} className="py-4 first:pt-0 last:pb-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:last:pr-0">
              <h3 className="text-[16px] font-bold tracking-[-0.015em] text-ink">{title}</h3>
              <p className="dim mt-1.5 text-[14.5px] leading-snug">{desc}</p>
            </div>
          ))}
        </div>
      </Rise>
    </section>
  );
}

// Why switch: Mixtape's column is one solid orange block. Phones show it against one rival at a time.
function WhySwitch() {
  const copy = LANDING[useLang()];
  const [vs, setVs] = useState(0);
  const row = "grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] items-stretch text-[13px] sm:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))] sm:text-[14.5px]";
  const cell = "flex items-center justify-center px-2 py-4 text-center leading-tight text-balance sm:px-3";
  const us = `${cell} bg-(--fill) font-bold text-black`;
  return (
    <section id="why" className="scroll-mt-24">
      <Head title={copy.whyTitle} says={copy.whySays} />
      <Rise className="mt-8">
        <div role="group" aria-label={copy.compareWith} className="mb-5 flex flex-wrap gap-x-3 gap-y-1 sm:hidden">
          {copy.rivals.map((t, i) => <button key={t} onClick={() => setVs(i)} aria-pressed={vs === i} className={`disp -mb-px pb-2 text-[12px] font-semibold transition-colors ${vs === i ? "text-ink shadow-[inset_0_-2px_0_var(--fill)]" : "dim hover:text-ink"}`}>{t}</button>)}
        </div>
        <div role="table" aria-label={copy.whyTitle}>
          <div role="row" className={row}>
            <span role="columnheader" />
            <span role="columnheader" className={`${us} disp gap-1.5 rounded-t-[14px] text-[15px] font-extrabold sm:text-[18px]`}>Mixtape</span>
            {copy.rivals.map((t, i) => <span key={t} role="columnheader" className={`${cell} font-semibold text-ink ${vs === i ? "" : "max-sm:hidden"}`}>{t}</span>)}
          </div>
          {copy.compare.map(([feat, mt, ...them], n) => (
            <div key={feat} role="row" className={row}>
              <span role="rowheader" className="flex items-center border-t border-(--ring) py-4 pr-3 font-semibold text-ink">{feat}</span>
              <span role="cell" className={`${us} border-t border-black/12 ${n === copy.compare.length - 1 ? "rounded-b-[14px]" : ""}`}>{mt}</span>
              {them.map((t, i) => <span key={i} role="cell" className={`${cell} dim border-t border-(--ring) ${vs === i ? "" : "max-sm:hidden"}`}>{t}</span>)}
            </div>
          ))}
        </div>
      </Rise>
    </section>
  );
}

// Real songs from a real library (mikey's, the profile further down), with Deezer's covers and artist photos.
const dz = (h: string, k = "cover", px = 250) => `https://cdn-images.dzcdn.net/images/${k}/${h}/${px}x${px}-000000-80-0-0.jpg`;
type S = readonly [title: string, artist: string, cover: string];
const SONG = {
  better: ["Better Now", "Post Malone", "c000a4d39f31f3716bf3f11aa5fab080"],
  thiago: ["Thiago Silva", "Dave, AJ Tracey", "b26a2e30de85e307c31be626c825871c"],
  she: ["She Will", "Lil Wayne, Drake", "9cd3050aedcb4324e6ffc4477929f2db"],
  swim: ["Swim", "Chase Atlantic", "9cce2a097bb4e8e7300e3830a4fd6361"],
  self: ["Self Control", "Frank Ocean", "f798a866107715dd6dc1049e498ce21f"],
  fein: ["FE!N", "Travis Scott", "6d7164fecb39ddee0cb15952e750d907"],
} satisfies Record<string, S>;
const ART = { chase: "2e427a2e26a088f3717b092a01506289", drake: "eb0ed5b21d1ea5af021fc074ded0e91f", post: "a5a8cca44e7eab2db7d44e039bed2574", pashanim: "1082883fffbee1688e1b12fe1e69ba80", dave: "eb2c8952b7328fdf32b3546d5ffab8c2" };
// The covers that stream into the logo, a few for each service.
const FLY = ["9cce2a097bb4e8e7300e3830a4fd6361", "b69d3bcbd130ad4cc9259de543889e30", "c000a4d39f31f3716bf3f11aa5fab080", "05ff4ebb64ccb837a771aca759c8956a", "134778e4c4f19ea71c82408300925a9a", "328d68300e654b21831b261e413780e0", "da5256ff8cacfe9ad90521f6e3792259", "a7a16b8f63b1ec0e9fbd327619966737", "5d284b31cb9ddeb1a0c79aede5a94e1c", "282e45bef1995c2c6f2901e34c4ab560", "1f0b4e65bf07d2b1cc62c0e6a2ce7a9f", "853ec53d2c47f7c0170530db2ccc9353", "8508be30ca355ef44597e9be0f834232", "742aba8510ba803bea51d304cf2ca786", "0b08015216f975dc7fb5be3d5dcc4d88", "d1efd9562706fbc4facf4e86cbe78be4", "d8cd79f825f1a87ec86443c934556df7", "8f0187ad83cdd1f47f1c55420f9df227"];

// Lyrics, live: Self Control, fetched from LRCLIB (the app's own lyrics source) when the page opens, never kept here.
// One verse plays on its own clock while the card is on screen, every word filling as it's sung, and a word
// held a second or more swells and glows letter by letter, as the app does (views.tsx letter()). Toggle to compare against line-by-line.
const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
type W = { x: string; s: number; e: number };
type L = { s: number; w: W[] };
// From the twelfth line, where nearly every line holds a note.
const LEN = 249, FROM = 11, VERSE = 10;
async function sung(): Promise<L[]> {
  const r = await (await fetch("https://lrclib.net/api/get?track_name=Self%20Control&artist_name=Frank%20Ocean", { headers: { "Lrclib-Client": `Mixtape v${version} (${REPO})` } })).json() as { lyricsfile?: string; syncedLyrics?: string };
  type Doc = { metadata?: { offset_ms?: number }; lines?: { end_ms?: number; words?: { text: string; start_ms: number; end_ms?: number }[] }[] };
  try { // word by word, from its Lyricsfile
    const doc = (await import("yaml")).parse(r.lyricsfile!) as Doc, off = doc.metadata?.offset_ms ?? 0, sec = (ms: number) => (ms - off) / 1000;
    const ls = (doc.lines ?? []).filter((l) => l.words?.length).slice(FROM, FROM + VERSE).map((l) => ({ s: sec(l.words![0].start_ms), w: l.words!.map((w, j, ws) => ({ x: String(w.text).trim(), s: sec(w.start_ms), e: sec(w.end_ms ?? ws[j + 1]?.start_ms ?? l.end_ms ?? w.start_ms + 400) })) }));
    if (ls.length) return ls;
  } catch {}
  // Line by line only: each line's words share the time until the next.
  const rows = [...(r.syncedLyrics ?? "").matchAll(/\[(\d+):(\d+(?:\.\d+)?)\] *(\S.*)/g)].map((m) => ({ s: +m[1] * 60 + +m[2], t: m[3] }));
  return rows.slice(FROM, FROM + VERSE).map((l, i) => {
    i += FROM;
    const xs = l.t.split(" "), d = (Math.min(rows[i + 1]?.s ?? l.s + 4, l.s + 4) - 0.2 - l.s) / xs.length;
    return { s: l.s, w: xs.map((x, j) => ({ x, s: l.s + j * d, e: l.s + (j + 1) * d })) };
  });
}
// The app's held-word swell (lyrics.ts springProgress, views.tsx letter()): letter i of n in a word sung from s to e.
const spring = (t: number, r: number) => (t <= 0 ? 0 : ((p) => 1 - (1 + p) * Math.exp(-p))((2 * Math.PI * t) / r));
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
function swell(i: number, n: number, s: number, e: number, t: number): React.CSSProperties {
  const d = e - s, hold = (2 * d) / n, r = Math.min(3, d), str = clamp01(d - 1), span = hold + r * 2, x0 = t - s - (i + 1) * Math.min((d / n) * 0.35, 0.35);
  if (x0 <= 0 || x0 >= span) return { transform: x0 <= 0 ? "" : "translateY(-3px)" };
  const up = spring(x0, r), sw = up * (1 - spring(x0 - hold, r)), x = x0 / span, k = x < 0.15 ? (x / 0.15) * 0.8 : x < 0.3 ? 0.8 + ((x - 0.15) / 0.15) * 0.2 : x < 0.6 ? 1 - ((x - 0.3) / 0.3) * 0.7 : 0.3 * (1 - (x - 0.6) / 0.4);
  return { transform: `translate(${(i - (n - 1) / 2) * 0.05 * str * sw}em, ${-3 * up - 2.5 * str * sw}px) scale(${1 + 0.1 * str * sw})`, filter: `drop-shadow(0 0 .3em rgb(255 255 255 / ${0.45 * clamp01((d - 1) / 0.5) * k}))` };
}
// Fetched once, for the lyrics view and the Lyric Card both.
let got: Promise<L[]> | undefined;
const verse = () => (got ??= sung());
const fill = (q: number) => ({ backgroundImage: `linear-gradient(90deg, #fff ${q * 116 - 16}%, rgb(255 255 255 / .42) ${q * 116}%)` });

// Moving in: the services circle Mixtape like the app's old Orbit welcome, and the one you pick streams its
// songs in. Each wears its own mark on its own colours (Spotify and YouTube Music as the app draws them, the rest
// from Simple Icons); c is the colour its glow and ring take.
const mark = (d: string, s = "58%") => <svg viewBox="0 0 24 24" style={{ width: s, height: s }} aria-hidden><path d={d} fill="currentColor" fillRule="evenodd" /></svg>;
const SPOTIFY = "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.020-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.160 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z";
const NOTE = "M17.571 10.114v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.045-1.773-.6-1.943-1.536a1.88 1.88 0 011.038-2.022c.323-.16.67-.25 1.018-.324.378-.082.758-.153 1.134-.24.274-.063.457-.23.51-.516a.904.904 0 00.02-.193c0-1.815 0-3.63-.002-5.443a.725.725 0 00-.026-.185c-.04-.15-.15-.243-.304-.234-.16.01-.318.035-.475.066-.76.15-1.52.303-2.28.456l-2.325.47-1.374.278c-.016.003-.032.01-.048.013-.277.077-.377.203-.39.49-.002.042 0 .086 0 .13-.002 2.602 0 5.204-.003 7.805 0 .42-.047.836-.215 1.227-.278.64-.77 1.04-1.434 1.233-.35.1-.71.16-1.075.172-.96.036-1.755-.6-1.920-1.544-.14-.812.23-1.685 1.154-2.075.357-.15.73-.232 1.108-.31.287-.06.575-.116.86-.177.383-.083.583-.323.6-.714v-.15c0-2.96 0-5.922.002-8.882 0-.123.013-.25.042-.37.07-.285.273-.448.546-.518.255-.066.515-.112.774-.165.733-.15 1.466-.296 2.2-.444l2.27-.46c.67-.134 1.34-.27 2.01-.403.22-.043.442-.088.663-.106.31-.025.523.17.554.482.008.073.012.148.012.223.002 1.91.002 3.822 0 5.732z";
const YTM = "M12 5.4a6.6 6.6 0 1 1 0 13.2 6.6 6.6 0 0 1 0-13.2Zm0 1.2a5.4 5.4 0 1 0 0 10.8 5.4 5.4 0 0 0 0-10.8ZM10.1 8.9v6.2l5.3-3.1Z";
const DEEZER = "M18.81 4.16v3.03H24V4.16h-5.19zM6.27 8.38v3.027h5.189V8.38h-5.19zm12.54 0v3.027H24V8.38h-5.19zM6.27 12.594v3.027h5.189v-3.027h-5.19zm6.271 0v3.027h5.19v-3.027h-5.19zm6.27 0v3.027H24v-3.027h-5.19zM0 16.81v3.029h5.19v-3.03H0zm6.27 0v3.029h5.189v-3.03h-5.19zm6.271 0v3.029h5.19v-3.03h-5.19zm6.27 0v3.029H24v-3.03h-5.19Z";
const CLOUD = "M23.999 14.165c-.052 1.796-1.612 3.169-3.4 3.169h-8.18a.68.68 0 0 1-.675-.683V7.862a.747.747 0 0 1 .452-.724s.75-.513 2.333-.513a5.364 5.364 0 0 1 2.763.755 5.433 5.433 0 0 1 2.57 3.54c.282-.08.574-.121.868-.12.884 0 1.73.358 2.347.992s.948 1.49.922 2.373ZM10.721 8.421c.247 2.98.427 5.697 0 8.672a.264.264 0 0 1-.53 0c-.395-2.946-.22-5.718 0-8.672a.264.264 0 0 1 .53 0ZM9.072 9.448c.285 2.659.37 4.986-.006 7.655a.277.277 0 0 1-.55 0c-.331-2.63-.256-5.02 0-7.655a.277.277 0 0 1 .556 0Zm-1.663-.257c.27 2.726.39 5.171 0 7.904a.266.266 0 0 1-.532 0c-.38-2.690-.257-5.210 0-7.904a.266.266 0 0 1 .532 0Zm-1.647.77a26.108 26.108 0 0 1-.008 7.147.272.272 0 0 1-.542 0 27.955 27.955 0 0 1 0-7.147.275.275 0 0 1 .55 0Zm-1.67 1.769c.421 1.865.228 3.5-.029 5.388a.257.257 0 0 1-.514 0c-.21-1.858-.398-3.549 0-5.389a.272.272 0 0 1 .543 0Zm-1.655-.273c.388 1.897.26 3.508-.01 5.412-.026.28-.514.283-.54 0-.244-1.878-.347-3.540-.01-5.412a.283.283 0 0 1 .56 0Zm-1.668.911c.4 1.268.257 2.292-.026 3.572a.257.257 0 0 1-.514 0c-.241-1.262-.354-2.312-.023-3.572a.283.283 0 0 1 .563 0Z";
const SOURCES = [
  { c: "#1ed760", bg: "#121212", k: "#1ed760", g: mark(SPOTIFY, "62%") },
  { c: "#fa2d48", bg: "linear-gradient(#fb5c74, #fa233b)", k: "#fff", g: mark(NOTE, "92%") },
  { c: "#ff0000", bg: "#ff0000", k: "#fff", g: mark(YTM, "100%") },
  { c: "#a238ff", bg: "#a238ff", k: "#fff", g: mark(DEEZER, "56%") },
  { c: "#ff5500", bg: "linear-gradient(#ff8800, #ff3300)", k: "#fff", g: mark(CLOUD, "64%") },
  { c: "var(--color-ink)", bg: "var(--color-ink)", k: "var(--win)", g: mark(FOLDER) },
] as const;

const MIXED_SONGS = [SONG.better, SONG.thiago, SONG.fein, SONG.she, SONG.swim, SONG.self] as const;
const MIXED_STATIC_TAGS = ["Spotify", "Apple Music", "YouTube Music", "Deezer", "SoundCloud"] as const;

function Import({ reduced }: { reduced: boolean }) {
  const copy = LANDING[useLang()];
  const [at, setAt] = useState(0), [held, setHeld] = useState(false), [hover, setHover] = useState(false), s = SOURCES[at], sText = copy.sources[at], deg = (i: number) => (i / SOURCES.length) * 360 - 90;
  const pick = (i: number) => (setAt(i), setHeld(true));
  useEffect(() => {
    if (held || hover || reduced) return;
    const t = setTimeout(() => setAt((at + 1) % SOURCES.length), 5500);
    return () => clearTimeout(t);
  }, [at, held, hover, reduced]);
  return (
    <section id="import" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} className="grid scroll-mt-24 items-center gap-[clamp(32px,5vw,72px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" style={{ "--c": s.c, "--k": s.k } as React.CSSProperties}>
      <div>
        <Head title={copy.importTitle} says={copy.importSays} />
        <Rise className="mt-7">
          <div className="card relative !p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="disp text-[15px] font-bold">{copy.oneLibrary}</span>
              <span className="mono">{copy.sixSources}</span>
            </div>
            <div className="grid gap-1">
              {MIXED_SONGS.map((song, i) => (
                <button key={song[0]} onClick={() => pick(i)} aria-pressed={at === i} className={`w-full rounded-[8px] px-2.5 py-2 text-left transition-colors ${at === i ? "bg-(--raise) shadow-[inset_0_0_0_1px_var(--ring)]" : "hover:bg-(--raise)"}`}>
                  <Song s={song} size="size-10">
                    <span className="mono flex flex-none items-center gap-1.5">
                      <i className="size-1.5 rounded-full" style={{ background: SOURCES[i].c }} aria-hidden />
                      {MIXED_STATIC_TAGS[i] ?? copy.localFlacTag}
                    </span>
                  </Song>
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-(--ring) pt-3 text-[12.5px]">
              <span className="font-semibold text-ink">{sText.name}</span>
              <span className="dim">{sText.how}</span>
            </div>
            {!held && !hover && !reduced && <span key={at} className="bar-fill absolute inset-x-0 bottom-0 h-[2px] bg-(--fill)" />}
          </div>
        </Rise>
      </div>
      <Rise>
        <div className="orbit relative mx-auto aspect-square w-full max-w-[560px]" role="tablist" aria-label={copy.sourcesAria}>
          <div className="pointer-events-none absolute inset-[8%] rounded-full opacity-25" style={{ background: `radial-gradient(closest-side, ${s.c}, transparent)` }} />
          <span className="track size-[80%]" />
          <div className="spin">
            {/* Every service has its lane of covers, all running in step with the spin; the picked one shows. */}
            {SOURCES.map((_x, i) => (
              <div key={i} className={`lane ${at === i ? "on" : ""}`} style={{ rotate: `${deg(i)}deg` }} aria-hidden>
                {[0, 1, 2].map((j) => <span key={j} className="fly" style={{ animationDelay: `${-j * 0.9}s` }}><span className="block size-full" style={{ rotate: `${-deg(i)}deg` }}><img src={dz(FLY[(i * 3 + j) % FLY.length], "cover", 120)} alt="" className="unspin" /></span></span>)}
              </div>
            ))}
            {SOURCES.map((x, i) => (
              <button key={i} role="tab" aria-selected={at === i} aria-label={copy.sources[i].name} title={copy.sources[i].name} onClick={() => pick(i)} className={`src unspin ${at === i ? "on" : ""}`} style={{ left: `${50 + 40 * Math.cos((deg(i) * Math.PI) / 180)}%`, top: `${50 + 40 * Math.sin((deg(i) * Math.PI) / 180)}%`, "--c": x.c, "--bg": x.bg, "--k": x.k } as React.CSSProperties}>{x.g}</button>
            ))}
          </div>
          <div className="absolute top-1/2 left-1/2 grid aspect-square w-[24%] -translate-1/2 place-items-center rounded-[20px] bg-[#0d0d0f] shadow-[0_24px_48px_-16px_rgb(0_0_0/.5)]">
            <i className="ping" /><i className="ping" style={{ animationDelay: "-1.35s" }} />
            <Logo className="w-[58%]" />
          </div>
        </div>
      </Rise>
    </section>
  );
}

// The rest worth switching for, drawn from a real library: mikey's, the profile further down.
function Card({ title, says, className = "", children }: { title: string; says: string; className?: string; children: React.ReactNode }) {
  return (
    <Rise className={`card ${className}`}>
      <h3 className="text-[22px] font-extrabold tracking-[-0.02em]">{title}</h3>
      <p className="mt-2 max-w-[46ch] text-[15.5px] leading-relaxed text-(--dim)">{says}</p>
      <div className="mt-auto pt-6">{children}</div>
    </Rise>
  );
}
const Song = ({ s, size = "size-10", children }: { s: S; size?: string; children?: React.ReactNode }) => (
  <div className="flex items-center gap-3">
    <img src={dz(s[2])} alt="" className={`${size} flex-none rounded-md bg-(--ring)`} loading="lazy" />
    <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-[15px] font-semibold">{s[0]}</span><span className="dim block truncate text-[13px]">{s[1]}</span></span>
    {children}
  </div>
);
// Each Daily Mix wears its first artist's photo, like the app's; the colour is its stripe.
const MIX_ASSETS = [[dz(ART.chase, "artist", 500), "#b89cff"], [dz(ART.drake, "artist", 500), "#c6f26b"], [dz(ART.pashanim, "artist", 500), "#7cc8ff"], [dz(ART.dave, "artist", 500), "#ff8fc8"], [dz(SONG.fein[2], "cover", 500), "#ff6a4d"], [dz(SONG.better[2], "cover", 500), "#ffd25c"]] as const;

const WRAPPED = {
  "7d": { artists: [["Chase Atlantic", ART.chase], ["Drake", ART.drake], ["Post Malone", ART.post], ["Pashanim", ART.pashanim]] as const, genres: [["hipHop", 88], ["germanRap", 46], ["ukRap", 31], ["rnb", 19]] as const },
  "90d": { artists: [["Drake", ART.drake], ["Chase Atlantic", ART.chase], ["Pashanim", ART.pashanim], ["Dave", ART.dave]] as const, genres: [["hipHop", 82], ["ukRap", 58], ["germanRap", 41], ["rnb", 29]] as const },
  "All": { artists: [["Post Malone", ART.post], ["Chase Atlantic", ART.chase], ["Drake", ART.drake], ["Dave", ART.dave]] as const, genres: [["hipHop", 91], ["rnb", 64], ["germanRap", 44], ["ukRap", 35]] as const },
};

// The app's own presets (src/remix.ts). No pitch means it follows the speed, like a record does.
type Edit = { speed: number; pitch: number | null; reverb: number; bass: number; muffle: number; pan: number };
const PLAIN: Edit = { speed: 1, pitch: null, reverb: 0, bass: 0, muffle: 0, pan: 0 };
const EDITS: { sound: Edit; cut: [number, number]; fade: [number, number] }[] = [
  { sound: PLAIN, cut: [0, 1], fade: [0, 0] },
  { sound: { ...PLAIN, speed: 0.85, reverb: 35 }, cut: [0.08, 0.9], fade: [0.05, 0.1] },
  { sound: { ...PLAIN, speed: 1.35 }, cut: [0.05, 0.93], fade: [0.02, 0.05] },
  { sound: { ...PLAIN, reverb: 20, pan: 80 }, cut: [0, 1], fade: [0.04, 0.06] },
  { sound: { ...PLAIN, bass: 60 }, cut: [0.06, 0.9], fade: [0.02, 0.05] },
  { sound: { ...PLAIN, speed: 0.75 }, cut: [0.1, 0.86], fade: [0.06, 0.1] },
];
const tenths = (s: number) => { const n = Math.max(0, Math.round(s * 10)); return `${Math.floor(n / 600)}:${String(Math.floor(n / 10) % 60).padStart(2, "0")}.${n % 10}`; };

function Knob({ label, says, min, max, step, value, onChange }: { label: string; says: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[7.25rem_minmax(0,1fr)_4rem] items-center gap-3 text-[14px]">
      <span className="truncate font-semibold">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={says} onChange={(e) => onChange(+e.target.value)} className="w-full min-w-0" style={{ "--p": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} />
      <span className="text-right font-mono text-[12.5px] text-(--dim) tabular-nums">{says}</span>
    </label>
  );
}

// The song editor as it is in the app, and it works: presets, sliders, trim handles and Hear Original. The record turns at the speed you set.
function EditorSection({ reduced }: { reduced: boolean }) {
  const copy = LANDING[useLang()], t = copy.editor;
  const [at, setAt] = useState(1), [snd, setSnd] = useState(EDITS[1].sound), [cut, setCut] = useState(EDITS[1].cut), [fade, setFade] = useState(EDITS[1].fade);
  const [play, setPlay] = useState(true), [original, setOriginal] = useState(false);
  const pos = useRef(0.34), wave = useRef<HTMLDivElement>(null), lit = useRef<HTMLDivElement>(null), head = useRef<HTMLSpanElement>(null), clock = useRef<HTMLSpanElement>(null), seek = useRef<HTMLInputElement>(null);
  const speed = original ? 1 : snd.speed, [from, to] = original ? [0, 1] : cut, pitch = snd.pitch ?? 12 * Math.log2(snd.speed);
  const draw = () => {
    const q = (pos.current = Math.min(to, Math.max(from, pos.current)));
    if (!lit.current || !head.current || !clock.current || !seek.current) return;
    lit.current.style.clipPath = `inset(0 ${(1 - q) * 100}% 0 ${from * 100}%)`;
    head.current.style.left = `${q * 100}%`;
    clock.current.textContent = tenths(((q - from) * LEN) / speed);
    seek.current.value = String(Math.round(q * 1000));
  };
  useLayoutEffect(draw);
  useEffect(() => {
    if (!play || reduced) return;
    let id = 0, last = performance.now();
    const tick = (now: number) => {
      if (!document.getElementById("editor")?.classList.contains("off")) {
        pos.current += ((now - last) / 1000) * (speed / LEN);
        if (pos.current >= to) pos.current = from;
        draw();
      }
      last = now;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [play, reduced, speed, from, to]);

  const pick = (i: number) => { setAt(i); setSnd(EDITS[i].sound); setCut(EDITS[i].cut); setFade(EDITS[i].fade); setOriginal(false); trackEvent("editor_preset", { preset: t.presets[i] }); };
  const set = (p: Partial<Edit>) => { setSnd((s) => ({ ...s, ...p })); setAt(-1); setOriginal(false); };
  const trim = (i: number, q: number) => { setCut(([a, b]) => (i ? [a, Math.min(1, Math.max(a + 0.12, q))] : [Math.max(0, Math.min(b - 0.12, q)), b])); setOriginal(false); };
  const name = original ? t.presets[0] : at < 0 ? t.yours : t.presets[at];
  const pct = (v: number) => `${v}%`;
  return (
    <section id="editor" className="scroll-mt-24">
      <Head title={t.title} says={t.says} />
      <Rise className="mt-[clamp(28px,4vw,44px)]">
        <div className="overflow-hidden rounded-[22px] bg-[#ff6b00] p-2.5 text-[#160b02]">
          <div className="flex flex-col gap-6 px-[clamp(14px,3vw,38px)] pt-[clamp(24px,3.4vw,44px)] pb-[clamp(26px,3.4vw,44px)] sm:flex-row sm:items-center sm:gap-[clamp(70px,9vw,124px)]">
            <div className="sleeve -rotate-6" data-paused={play && !reduced ? undefined : ""} style={{ "--accent-raw": "#1c1410", "--w": "clamp(116px, 15vw, 190px)" } as React.CSSProperties}>
              <span className="record" aria-hidden><i style={{ animationDuration: `${3 / speed}s` }}><img src={dz(SONG.self[2], "cover", 120)} alt="" /></i></span>
              <img src={dz(SONG.self[2], "cover", 500)} alt="" loading="lazy" className="relative size-full rounded-[10px] object-cover shadow-[0_22px_40px_-18px_rgb(60_20_0/.75)]" />
            </div>
            <div className="min-w-0">
              <p className="disp text-[clamp(32px,5.6vw,76px)] leading-[.95] font-extrabold tracking-[-0.04em] text-balance">{SONG.self[0]}</p>
              <p key={name} className="fade disp mt-1.5 text-[clamp(22px,3.5vw,46px)] leading-[1.05] font-extrabold tracking-[-0.035em] opacity-60">{name}</p>
            </div>
          </div>

          <div className="rounded-[12px] bg-(--surface) text-ink">
            <div className="px-4 pt-5 pb-4 sm:px-6">
              <div aria-hidden className="relative mb-2 h-4 font-mono text-[11px] text-(--dim) tabular-nums">
                {[0, 60, 120, 180, 240].map((s) => <span key={s} className={`absolute top-0 ${s ? "-translate-x-1/2" : ""}`} style={{ left: `${(s / LEN) * 100}%` }}>{mm(s)}</span>)}
              </div>
              <div ref={wave} className="relative h-28 rounded-sm select-none has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-(--a) sm:h-40">
                <Bars n={150} w={3} className="text-ink/15" />
                <div className="absolute inset-0 text-ink/45" style={{ clipPath: `inset(0 ${(1 - to) * 100}% 0 ${from * 100}%)` }}><Bars n={150} w={3} /></div>
                <div ref={lit} className="absolute inset-0 text-(--fill)"><Bars n={150} w={3} /></div>
                {!original && <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full text-(--a)"><polyline points={`${from * 100},100 ${(from + fade[0]) * 100},2 ${(to - fade[1]) * 100},2 ${to * 100},100`} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeDasharray="4 4" opacity={0.7} /></svg>}
                <span ref={head} aria-hidden className="absolute inset-y-0 w-px bg-ink" />
                <input ref={seek} type="range" min={0} max={1000} defaultValue={340} aria-label={t.seek} onChange={(e) => { pos.current = +e.target.value / 1000; draw(); }} className="absolute inset-0 m-0 h-full! w-full opacity-0" />
                {!original && cut.map((x, i) => (
                  <button key={i} type="button" role="slider" aria-label={i ? t.end : t.start} aria-valuemin={0} aria-valuemax={LEN} aria-valuenow={Math.round(x * LEN)} aria-valuetext={tenths(x * LEN)} style={{ left: `${x * 100}%` }}
                    onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                    onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = wave.current!.getBoundingClientRect(); trim(i, (e.clientX - r.left) / r.width); }}
                    onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); trim(i, x + d / LEN); } }}
                    className="absolute inset-y-0 grid w-6 -translate-x-1/2 cursor-ew-resize touch-none place-items-center before:absolute before:inset-y-0 before:w-0.5 before:bg-(--fill)"><span className="relative h-7 w-2 rounded-full bg-(--fill) shadow-[0_1px_4px_rgb(0_0_0/.35)]" /></button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button type="button" onClick={() => setPlay(!play)} aria-label={play ? t.pauseAria : t.playAria} className="grid size-10 flex-none place-items-center rounded-full bg-ink text-paper transition-transform active:scale-95">{play ? <Pause size={16} fill="currentColor" strokeWidth={1.8} /> : <Play size={16} fill="currentColor" strokeWidth={1.8} className="ml-0.5" />}</button>
                <span className="font-mono text-[13px] tabular-nums"><span ref={clock} /> <span className="dim">/ {tenths(((to - from) * LEN) / speed)}</span></span>
                <button type="button" aria-pressed={original} onClick={() => setOriginal(!original)} className={`ml-auto h-10 text-[14px] font-semibold transition-colors ${original ? "text-(--a)" : "dim hover:text-ink"}`}>{t.hear}</button>
              </div>
            </div>
            <div className="grid border-t border-(--ring) md:grid-cols-[15rem_minmax(0,1fr)]">
              <div className="border-b border-(--ring) p-3 sm:px-4 md:border-r md:border-b-0">
                <p className="dim px-2 pt-1 pb-2 text-[13px] font-semibold">{t.presetsHead}</p>
                <div role="group" aria-label={t.presetsAria} className="grid grid-cols-2 gap-0.5 md:grid-cols-1">
                  {t.presets.map((label, i) => (
                    <button key={label} type="button" aria-pressed={at === i} onClick={() => pick(i)} className={`flex min-h-10 min-w-0 items-center gap-2 rounded-lg px-2 text-left text-[14px] font-semibold transition-colors hover:bg-(--raise) md:min-h-9 ${at === i ? "text-(--a)" : ""}`}>
                      <span className="min-w-0 flex-1 truncate">{label}</span><span className="hidden font-mono text-[12px] text-(--dim) tabular-nums sm:inline">{EDITS[i].sound.speed.toFixed(2)}×</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className={`grid gap-x-10 gap-y-7 p-5 transition-opacity sm:px-6 lg:grid-cols-2 ${original ? "opacity-40" : ""}`}>
                <div className="grid content-start gap-3">
                  <p className="dim text-[13px] font-semibold">{t.speedPitch}</p>
                  <Knob label={t.speedLabel} says={`${snd.speed.toFixed(2)}×`} min={0.5} max={2} step={0.05} value={snd.speed} onChange={(v) => set({ speed: v })} />
                  <Knob label={t.pitchLabel} says={`${pitch > 0.05 ? "+" : pitch < -0.05 ? "−" : ""}${Math.abs(pitch).toFixed(1)} ${t.st}`} min={-12} max={12} step={0.5} value={pitch} onChange={(v) => set({ pitch: v })} />
                  <button type="button" role="switch" aria-checked={snd.pitch == null} onClick={() => set({ pitch: snd.pitch == null ? Math.round(pitch * 2) / 2 : null })} className="flex min-h-9 items-center justify-between text-left text-[14px] font-semibold">{t.follows}<span className={`flex h-[22px] w-9 items-center rounded-full p-0.5 transition-colors ${snd.pitch == null ? "bg-(--fill)" : "bg-ink/20"}`}><span className={`size-[18px] rounded-full bg-white shadow-sm transition-transform ${snd.pitch == null ? "translate-x-3.5" : ""}`} /></span></button>
                </div>
                <div className="grid content-start gap-3">
                  <p className="dim text-[13px] font-semibold">{t.spaceTone}</p>
                  <Knob label={t.reverbLabel} says={pct(snd.reverb)} min={0} max={100} step={5} value={snd.reverb} onChange={(v) => set({ reverb: v })} />
                  <Knob label={t.bassLabel} says={pct(snd.bass)} min={0} max={100} step={5} value={snd.bass} onChange={(v) => set({ bass: v })} />
                  <Knob label={t.muffleLabel} says={pct(snd.muffle)} min={0} max={100} step={5} value={snd.muffle} onChange={(v) => set({ muffle: v })} />
                  <Knob label="8D" says={pct(snd.pan)} min={0} max={100} step={5} value={snd.pan} onChange={(v) => set({ pan: v })} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-3 sm:gap-8">
          {t.highlights.map(([title, desc]) => <div key={title}><h3 className="text-[16px] font-bold tracking-[-0.015em]">{title}</h3><p className="dim mt-1.5 text-[14.5px] leading-snug">{desc}</p></div>)}
        </div>
      </Rise>
    </section>
  );
}

// The Jam popover from the app: what's on, the wave everyone shares, the room and the queue. Skip, seek or pick a song and it moves.
const JAM: [s: S, len: number, by: string][] = [[SONG.thiago, 201, "Ade"], [SONG.fein, 191, "Sasha"], [SONG.swim, 228, "Mikey"]];
function JamCard({ reduced }: { reduced: boolean }) {
  const copy = LANDING[useLang()], t = copy.jam;
  const [cur, setCur] = useState(0), [play, setPlay] = useState(true);
  const pos = useRef(74), bar = useRef<HTMLDivElement>(null), time = useRef<HTMLSpanElement>(null);
  const [s, len, by] = JAM[cur];
  const draw = () => { setBar(bar.current, pos.current / len, mm(pos.current)); if (time.current) time.current.textContent = mm(pos.current); };
  const go = (i: number) => { pos.current = 0; setCur((i + JAM.length) % JAM.length); };
  useLayoutEffect(draw);
  useEffect(() => {
    if (!play || reduced) return;
    const id = setInterval(() => {
      if (document.getElementById("features")?.classList.contains("off")) return;
      pos.current += 0.25;
      if (pos.current >= len) go(cur + 1); else draw();
    }, 250);
    return () => clearInterval(id);
  }, [play, reduced, cur]);
  const icon = "grid size-8 flex-none place-items-center rounded-full transition-transform active:scale-90";
  return (
    <Card title={copy.jamTitle} says={copy.jamSays}>
      <div className="overflow-hidden rounded-[14px] bg-(--raise) shadow-[inset_0_0_0_1px_var(--ring)]">
        <div className="flex h-11 items-center gap-2 px-3.5"><Radio size={16} className="text-(--a)" aria-hidden /><span className="text-[15px] font-bold">Jam</span><span className="dim text-[12px]">{t.host}</span><span className="ml-auto flex items-center gap-1.5 text-[12px] font-bold text-(--a)"><i className="size-1.5 animate-pulse rounded-full bg-(--fill)" />{copy.jamListening}</span></div>
        <div className="px-3.5 pt-1 pb-3">
          <div className="flex items-center gap-3">
            <img src={dz(s[2])} alt="" loading="lazy" className="size-14 flex-none rounded-[10px] bg-(--ring)" />
            <span className="min-w-0 flex-1 leading-tight"><span className="disp block truncate text-[18px] font-extrabold tracking-[-0.02em]">{s[0]}</span><span className="dim block truncate text-[13px]">{s[1]}</span><span className="dim block truncate text-[12px]">{t.by.replace("{name}", by)}</span></span>
          </div>
          <div className="mt-2.5 flex items-center gap-1">
            <button type="button" onClick={() => go(cur - 1)} aria-label={t.prev} className={`${icon} -ml-2`}><SkipBack size={15} fill="currentColor" strokeWidth={1.8} /></button>
            <button type="button" onClick={() => setPlay(!play)} aria-label={play ? copy.jamPauseAria : copy.jamPlayAria} className={icon}>{play ? <Pause size={17} fill="currentColor" strokeWidth={1.8} /> : <Play size={17} fill="currentColor" strokeWidth={1.8} />}</button>
            <button type="button" onClick={() => go(cur + 1)} aria-label={t.next} className={icon}><SkipForward size={15} fill="currentColor" strokeWidth={1.8} /></button>
            <span ref={time} className="dim ml-1 w-8 text-[11.5px] tabular-nums" />
            <WaveBar at={bar} n={34} label={copy.editor.seek} onSeek={(q) => { pos.current = q * len; draw(); }} className="h-6" lit="text-(--fill)" />
            <span className="dim w-8 text-right text-[11.5px] tabular-nums">{mm(len)}</span>
          </div>
        </div>
        <div className="flex h-11 items-center gap-2 border-t border-(--ring) px-3.5"><span className="dim text-[12px]">{t.code}</span><span className="font-mono text-[13px] font-bold tracking-widest">K4P9QX</span><span className="ml-auto flex">{[`${import.meta.env.BASE_URL}site/mikey.jpg`, blobAvatar("sasha"), blobAvatar("ade")].map((src) => <img key={src} src={src} alt="" className="-ml-1.5 size-6 rounded-full object-cover shadow-[0_0_0_2px_var(--surface)]" />)}</span></div>
        <div className="border-t border-(--ring) p-1.5">
          <p className="dim px-2 pt-1.5 pb-1 text-[12px] font-bold">{t.queue}</p>
          {JAM.map(([q, , who], i) => (
            <button key={q[0]} type="button" onClick={() => go(i)} aria-current={i === cur || undefined} className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${i === cur ? "bg-(--fill)/10" : "hover:bg-(--raise)"}`}>
              <img src={dz(q[2])} alt="" loading="lazy" className="size-9 flex-none rounded-md bg-(--ring)" />
              <span className="min-w-0 flex-1 leading-tight"><span className={`block truncate text-[13.5px] font-semibold ${i === cur ? "text-(--a)" : ""}`}>{q[0]}</span><span className="dim block truncate text-[12px]">{q[1]} · {t.by.replace("{name}", who)}</span></span>
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}

function Features({ reduced }: { reduced: boolean }) {
  const copy = LANDING[useLang()];
  const [span, setSpan] = useState<keyof typeof WRAPPED>("7d");
  const w = WRAPPED[span], mixes = [...copy.mixes, ...copy.mixes];
  return (
    <section id="features" className="min-w-0 scroll-mt-24">
      <Head title={copy.featuresTitle} says={copy.featuresSays} />
      <Rise className="mt-[clamp(28px,4vw,48px)]">
        <div className="flex items-baseline justify-between gap-4"><h3 className="text-[22px] font-extrabold tracking-[-0.02em]">{copy.madeForYou}</h3><span className="dim text-[14px] font-semibold">{copy.newEveryMonday}</span></div>
        <div className="-mx-[clamp(16px,4vw,32px)] mt-4 overflow-hidden px-[clamp(16px,4vw,32px)] [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]">
          <div className="slide flex w-max">
            {[...MIX_ASSETS, ...MIX_ASSETS].map(([img, c], i) => (
              <div key={i} className="group w-[clamp(150px,17vw,210px)] pr-4 whitespace-normal">
                <div className="relative aspect-square overflow-hidden rounded-xl bg-(--ring)">
                  <img src={img} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pt-10 pb-3 text-[17px] leading-none font-extrabold tracking-[-0.01em] text-white disp">{mixes[i].title}</span>
                  <span className="absolute right-2.5 bottom-3 grid size-9 translate-y-2 place-items-center rounded-full bg-black/60 text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100" aria-hidden><Play size={16} fill="currentColor" strokeWidth={1.8} /></span>
                  <span className="absolute inset-x-0 bottom-0 h-1" style={{ background: c }} />
                </div>
                <p className="dim mt-2 line-clamp-2 text-[13px] leading-snug">{mixes[i].about}</p>
              </div>
            ))}
          </div>
        </div>
      </Rise>
      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <JamCard reduced={reduced} />
        <Card title={copy.wrappedTitle} says={copy.wrappedSays}>
          <div className="mb-4 flex items-end justify-between border-b border-(--ring)">
            <div role="group" aria-label={copy.timeframeAria} className="flex gap-4">
              {(["7d", "90d", "All"] as const).map((k) => <button key={k} onClick={() => setSpan(k)} aria-pressed={span === k} className={`disp -mb-px pb-2 text-[13px] font-semibold transition-colors ${span === k ? "text-ink shadow-[inset_0_-2px_0_var(--fill)]" : "dim hover:text-ink"}`}>{copy.spans[k].label}</button>)}
            </div>
          </div>
          <p className="mb-5 flex flex-wrap items-baseline gap-x-2.5"><span key={span} className="fade disp text-[clamp(48px,4.6vw,64px)] leading-none font-extrabold whitespace-nowrap tracking-[-0.045em]">{copy.spans[span].hours}</span><span className="dim text-[15px] font-semibold">{copy.listened}</span></p>
          <div className="flex justify-between">
            {w.artists.map(([n, h], i) => (
              <span key={n} className="grid w-[23%] justify-items-center gap-1.5 text-center"><img src={dz(h, "artist")} alt="" loading="lazy" className="aspect-square w-full rounded-full bg-(--ring) object-cover" /><span className="line-clamp-2 text-[12px] leading-tight font-semibold"><span className="text-(--a)">{i + 1}</span> {n}</span></span>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-[minmax(5.5rem,auto)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-[13px] font-semibold">
            {w.genres.map(([g, pct], i) => (
              <div key={g} className="contents">
                <span className="dim whitespace-nowrap">{copy.genres[g]}</span>
                <span className="h-2 rounded-sm bg-(--ring)"><span className="grow block h-full rounded-sm bg-(--fill) transition-[width] duration-500 ease-out" style={{ width: `${pct}%`, transitionDelay: `${i * 50}ms` }} /></span>
              </div>
            ))}
          </div>
        </Card>
        <Card title={copy.diaryTitle} says={copy.diarySays} className="md:col-span-2 lg:col-span-1">
          <div className="grid gap-3">
            {([[copy.today, [["21:14", SONG.better], ["20:31", SONG.thiago], ["20:28", SONG.fein]]], [copy.yesterday, [["23:02", SONG.she], ["22:48", SONG.swim], ["22:44", SONG.self]]]] as const).map(([day, rows], idx) => (
              <div key={idx}>
                <p className="dim text-[13px] font-semibold">{day}</p>
                <div className="mt-1.5 grid gap-1.5 border-l-2 border-(--ring) pl-3">
                  {rows.map(([at, s]) => <div key={at} className="flex items-center gap-3 rounded-lg px-1.5 py-1 transition-colors hover:bg-(--raise)"><span className="mono w-10 tabular-nums">{at}</span><div className="min-w-0 flex-1"><Song s={s} size="size-8" /></div></div>)}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Rise className="mt-10 border-t border-(--ring) pt-8">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {copy.builtin.map(([t, d], idx) => (
            <div key={idx}><p className="disp text-[15px] font-bold">{t}</p><p className="dim mt-1 text-[13.5px] leading-snug">{d}</p></div>
          ))}
        </div>
      </Rise>
    </section>
  );
}

// Profiles & Share: the real thing, interactive hotspots, and the links Mixtape creates.
const NOTE_COORDS = [["64%", "9%"], ["54%", "34.5%"], ["39%", "46%"], ["37%", "56.5%"]] as const;

const Url = ({ path, className = "", onCopy, copied, copyText = "Copy", copiedText = "Copied!" }: { path: string; className?: string; onCopy?: () => void; copied?: boolean; copyText?: string; copiedText?: string }) => {
  const Tag = onCopy ? "button" : "span";
  return (
    <Tag onClick={onCopy} className={`mono flex w-full min-w-0 items-center justify-between gap-2 rounded-lg bg-(--win) px-3 py-2 text-left !text-(--color-ink) shadow-[inset_0_0_0_1px_var(--ring)] ${onCopy ? "transition-colors hover:bg-(--raise)" : ""} ${className}`}>
      <span className="truncate"><span className="opacity-50">mixtaped.tech/</span>{path}</span>
      {onCopy && <span className="flex flex-none items-center gap-1 text-[11px] font-semibold text-(--a)">{copied ? <><Check size={14} strokeWidth={2.2} />{copiedText}</> : <><Copy size={14} strokeWidth={2} />{copyText}</>}</span>}
    </Tag>
  );
};
// A QR code's look (the app draws the real one, social.tsx JamQr): three eyes and a fixed scatter.
const QR = (() => { let r = 11; const out: number[][] = []; for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) { r = (r * 16807) % 2147483647; if (!((x < 8 || x > 12) && y < 8) && !(x < 8 && y > 12) && r % 2) out.push([x, y]); } return out; })();
const Qr = () => (
  <svg viewBox="-1.5 -1.5 24 24" className="size-[104px] flex-none rounded-lg bg-white text-[#0d0d0f]" aria-hidden>
    {QR.map(([x, y]) => <rect key={x * 21 + y} x={x} y={y} width="1.02" height="1.02" fill="currentColor" />)}
    {[[0, 0], [14, 0], [0, 14]].map(([x, y]) => <g key={x + y * 21}><rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.2" fill="none" stroke="currentColor" /><rect x={x + 2} y={y + 2} width="3" height="3" rx=".6" fill="currentColor" /></g>)}
  </svg>
);

const CARD_SONGS = [
  { s: SONG.self, bg: "#1a1512", lineIdx: 2 },
  { s: SONG.swim, bg: "#14111d", lineIdx: 5 },
  { s: SONG.better, bg: "#1c180f", lineIdx: 8 },
] as const;
const snippetCache = new Map<string, string>();
async function fetchSnippet(title: string, artist: string): Promise<string> {
  const key = `${title}|${artist}`;
  if (snippetCache.has(key)) return snippetCache.get(key)!;
  const r = await (await fetch(`https://lrclib.net/api/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`, { headers: { "Lrclib-Client": `Mixtape v${version} (${REPO})` } })).json() as { syncedLyrics?: string; plainLyrics?: string };
  const rows = [...(r.syncedLyrics ?? "").matchAll(/\] *(\S.*)/g)].map((m) => m[1].trim());
  const pick = rows[6] || rows[2] || r.plainLyrics?.split("\n").map((x) => x.trim()).find((x) => x.length > 18) || "♪";
  snippetCache.set(key, pick);
  return pick;
}

function LyricCard({ pick }: { pick: number }) {
  const preset = CARD_SONGS[pick];
  const [line, setLine] = useState<string>();
  useEffect(() => {
    let dead = false;
    setLine(undefined);
    if (pick === 0) verse().then((ls) => !dead && setLine(ls[2]?.w.map((w) => w.x).join(" "))).catch(() => {});
    else fetchSnippet(preset.s[0], preset.s[1]).then((txt) => !dead && setLine(txt)).catch(() => {});
    return () => { dead = true; };
  }, [pick]);
  return (
    <div className="bob relative aspect-[4/5] w-[clamp(180px,22vw,230px)] flex-none overflow-hidden rounded-xl text-white shadow-[0_24px_48px_-20px_rgb(0_0_0/.55)] transition-colors duration-500 [rotate:3deg]" style={{ background: preset.bg }}>
      <img src={dz(preset.s[2], "cover", 8)} alt="" className="room" />
      <div className="absolute inset-0 grid grid-rows-[1fr_auto] bg-black/28 p-4">
        <p className="disp self-center text-[clamp(18px,1.8vw,22px)] leading-[1.12] font-extrabold tracking-[-0.02em] text-balance">{line ?? "♪"}</p>
        <div className="flex items-center gap-2"><img src={dz(preset.s[2], "cover", 120)} alt="" className="size-8 rounded-md" /><span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-[13px] font-semibold">{preset.s[0]}</span><span className="block truncate text-[11px] text-white/65">{preset.s[1]}</span></span><Logo className="size-4 !fill-white" /></div>
      </div>
    </div>
  );
}

function Profiles() {
  const copy = LANDING[useLang()];
  const [pin, setPin] = useState(0);
  const src = `${import.meta.env.BASE_URL}site/profile.webp`;
  const me = `${import.meta.env.BASE_URL}site/mikey.jpg`, list = [SONG.swim, SONG.fein, SONG.better, SONG.she];
  const [saved, setSaved] = useState(false), [copied, setCopied] = useState(false), [cardPick, setCardPick] = useState(0);
  const copyJam = () => {
    try { void navigator.clipboard?.writeText("https://mixtaped.tech/jam/K4P9QX"); } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <section id="profiles" className="scroll-mt-24">
      <Head title={copy.profilesTitle} says={copy.profilesSays} />
      <Rise className="relative mt-[clamp(28px,4vw,48px)]">
        <div className="shot relative">
          <img src={GLOW.profile} alt="" className="glow" />
          <img src={src} alt={copy.profileAlt} width={2400} height={1506} loading="lazy" decoding="async" className="w-full" />
          {copy.notes.map(([t], i) => {
            const [x, y] = NOTE_COORDS[i];
            return (
              <button key={i} onMouseEnter={() => setPin(i)} onClick={() => setPin(i)} className={`absolute flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-all max-md:hidden ${pin === i ? "z-10 bg-(--surface) text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink),0_12px_28px_-10px_rgb(0_0_0/.5)]" : "bg-[color-mix(in_oklab,var(--menu)_96%,transparent)] text-ink shadow-[inset_0_0_0_1px_var(--ring),0_10px_24px_-12px_rgb(0_0_0/.45)]"}`} style={{ left: x, top: y }}>
                <i className={`size-1.5 flex-none rounded-full ${pin === i ? "bg-(--fill)" : "bg-(--dim)"}`} />
                <span className="mono !text-(--color-ink)">{t}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 hidden items-baseline justify-between gap-4 border-t border-(--ring) pt-4 md:flex">
          <span className="disp text-[15px] font-bold">{copy.notes[pin][0]}</span>
          <span className="dim text-[14px]">{copy.notes[pin][1]}</span>
        </div>
        <div className="mt-4 md:hidden">
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-(--ring)">
            {copy.notes.map(([t], i) => (
              <button key={i} onClick={() => setPin(i)} className={`disp -mb-px pb-2 text-[12.5px] font-semibold transition-colors ${pin === i ? "text-ink shadow-[inset_0_-2px_0_var(--fill)]" : "dim hover:text-ink"}`}>{t}</button>
            ))}
          </div>
          <p className="dim mt-2.5 text-[13.5px] leading-snug">{copy.notes[pin][1]}</p>
        </div>
      </Rise>
      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card title={copy.playlistsTitle} says={copy.playlistsSays} className="lg:row-span-2">
          <Url path="p/7Kq2xRm9TbA" />
          <div className="mt-3 rounded-xl bg-(--win) p-4 shadow-[inset_0_0_0_1px_var(--ring)]">
            <div className="flex items-end gap-4">
              <div className="grid size-24 flex-none grid-cols-2 overflow-hidden rounded-lg">{list.map((s) => <img key={s[0]} src={dz(s[2], "cover", 120)} alt="" loading="lazy" className="size-full object-cover" />)}</div>
              <span className="min-w-0 leading-tight"><span className="dim block text-[12px] font-semibold">{copy.publicPlaylist}</span><span className="disp block truncate text-[24px] font-extrabold tracking-[-0.02em]">Late nights</span><span className="dim mt-1 flex items-center gap-1.5 text-[13px] font-semibold"><img src={me} alt="" className="size-4 rounded-full object-cover" />{copy.playlistMeta}</span></span>
            </div>
            <div className="mt-4 grid gap-2.5">{list.map((s) => <Song key={s[0]} s={s} size="size-9" />)}</div>
            <button onClick={() => setSaved(!saved)} aria-pressed={saved} className={`mt-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px] font-semibold transition-all active:scale-95 ${saved ? "bg-[color-mix(in_oklab,var(--fill)_16%,transparent)] text-(--a)" : "bg-(--raise) text-(--a) hover:bg-(--surface)"}`}>{saved ? <><Check size={14} strokeWidth={2.2} />{copy.savedToLibrary}</> : copy.saveToLibrary}</button>
          </div>
        </Card>
        <Card title={copy.yourProfileTitle} says={copy.yourProfileSays}>
          <Url path="@mikey" />
          <div className="mt-3 flex items-center gap-3"><img src={me} alt="" className="size-12 rounded-full object-cover" /><span className="leading-tight"><span className="disp block text-[17px] font-extrabold">mikey</span><span className="dim block text-[13px] font-semibold">{copy.publicPlaylistsCount}</span></span></div>
        </Card>
        <Card title={copy.jamInvitesTitle} says={copy.jamInvitesSays}>
          <div className="flex items-center gap-4"><Qr /><span className="grid gap-1"><span className="dim text-[13px] font-semibold">{copy.jamCode}</span><button onClick={copyJam} title={copy.copyJamLink} className="mono text-left !text-[24px] tracking-[.12em] !text-(--color-ink) transition-colors hover:!text-(--a)">K4P9QX</button></span></div>
          <Url path="jam/K4P9QX" className="mt-3" onCopy={copyJam} copied={copied} copyText={copy.copy} copiedText={copy.copied} />
        </Card>
        <Rise className="card !grid items-center gap-6 sm:grid-cols-[minmax(0,1fr)_auto] md:col-span-2">
          <div>
            <h3 className="text-[22px] font-extrabold tracking-[-0.02em]">{copy.lyricCardsTitle}</h3>
            <p className="mt-2 max-w-[40ch] text-[15.5px] leading-relaxed text-(--dim)">{copy.lyricCardsSays}</p>
            <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 border-b border-(--ring)" role="group" aria-label={copy.lyricCardPresetAria}>
              {CARD_SONGS.map((c, i) => (
                <button key={c.s[0]} onClick={() => setCardPick(i)} aria-pressed={cardPick === i} className={`disp -mb-px pb-2 text-[13px] font-semibold transition-colors ${cardPick === i ? "text-ink shadow-[inset_0_-2px_0_var(--fill)]" : "dim hover:text-ink"}`}>{c.s[0]}</button>
              ))}
            </div>
          </div>
          <div className="justify-self-center py-5 sm:pr-4"><LyricCard pick={cardPick} /></div>
        </Rise>
      </div>
    </section>
  );
}

// Light, dark or the system's: kept for the site only, so it never fights the app's own setting.
function Theme() {
  const copy = LANDING[useLang()];
  const dark = () => (document.documentElement.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
  const [on, setOn] = useState(dark);
  const set = (d: boolean) => { document.documentElement.dataset.theme = d ? "dark" : "light"; try { localStorage.siteTheme = d ? "dark" : "light"; } catch {} setOn(d); };
  return (
    <>
      <div role="group" aria-label={copy.nav.themeAria} className="seg flex rounded-lg bg-(--raise) p-0.5 shadow-[inset_0_0_0_1px_var(--ring)] max-sm:hidden">
        <button aria-label={copy.nav.lightTheme} aria-pressed={!on} onClick={() => set(false)}><Sun size={16} strokeWidth={1.9} /></button>
        <button aria-label={copy.nav.darkTheme} aria-pressed={on} onClick={() => set(true)}><Moon size={16} strokeWidth={1.9} /></button>
      </div>
      <div className="seg flex rounded-lg bg-(--raise) p-0.5 shadow-[inset_0_0_0_1px_var(--ring)] sm:hidden">
        <button aria-label={on ? copy.nav.lightTheme : copy.nav.darkTheme} onClick={() => set(!on)}>{on ? <Sun size={16} strokeWidth={1.9} /> : <Moon size={16} strokeWidth={1.9} />}</button>
      </div>
    </>
  );
}
try { if (localStorage.siteTheme) document.documentElement.dataset.theme = localStorage.siteTheme; } catch {}

// Animations on by default; clicking the toggle reduces motion.
const siteCalm = () => {
  try {
    return localStorage.siteMotion === "reduce";
  } catch {
    return false;
  }
};
try { document.documentElement.dataset.motion = siteCalm() ? "reduce" : ""; } catch {}
function Motion({ reduced, onToggle }: { reduced: boolean; onToggle: () => void }) {
  const copy = LANDING[useLang()];
  return (
    <div role="group" aria-label={copy.nav.animationsAria} className="seg flex rounded-lg bg-(--raise) p-0.5 shadow-[inset_0_0_0_1px_var(--ring)] max-sm:hidden">
      <button aria-label={reduced ? copy.nav.enableAnimations : copy.nav.reduceAnimations} aria-pressed={!reduced} title={reduced ? copy.nav.animationsOffTitle : copy.nav.animationsOnTitle} onClick={onToggle}><Wind size={15} strokeWidth={1.9} /></button>
    </div>
  );
}

function SiteConsentBar({ onDone }: { onDone: () => void }) {
  const copy = LANDING[useLang()];
  const pick = (allow: boolean) => {
    setAnalyticsConsent(allow);
    onDone();
  };
  return (
    <div
      role="region"
      aria-label={copy.consent.aria}
      className="fixed bottom-3 left-1/2 z-40 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-[12px] bg-(--surface) py-1.5 pr-1.5 pl-4 max-sm:gap-1 max-sm:pl-3 text-ink shadow-[0_20px_48px_-14px_rgb(0_0_0/.45),inset_0_0_0_1px_var(--ring)]"
    >
      <p className="min-w-0 text-[13px] leading-snug text-(--dim) max-sm:text-[12.5px]">
        {copy.consent.body}{" "}
        <a href="/privacy" className="font-semibold text-ink/80 hover:text-ink hover:underline">{copy.consent.privacy}</a>
      </p>
      <div className="flex shrink-0 items-center gap-0.5">
        <button type="button" onClick={() => pick(false)} className="h-8 rounded-[6px] px-2.5 text-[13px] font-semibold text-(--dim) transition-colors hover:text-ink">
          {copy.consent.decline}
        </button>
        <button type="button" onClick={() => pick(true)} className="disp h-8 rounded-[6px] bg-ink px-3.5 text-[13px] font-bold text-paper transition-opacity hover:opacity-90">
          {copy.consent.allow}
        </button>
      </div>
    </div>
  );
}

// The bar on top keeps its own state, so scrolling only ever redraws the bar.
function Nav({ main, reduced, toggleMotion }: { main: React.RefObject<HTMLElement | null>; reduced: boolean; toggleMotion: () => void }) {
  const copy = LANDING[useLang()];
  const [here, setHere] = useState(""), [down, setDown] = useState(false), [stickyCta, setStickyCta] = useState(false);
  useEffect(() => {
    const el = main.current!, on = () => { const t = el.scrollTop; setDown(t > 8); setStickyCta(t > 420); if (t < 200) setHere(""); };
    el.addEventListener("scroll", on, { passive: true });
    // It lights the section you're in.
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setHere(e.target.id)), { root: el, rootMargin: "-45% 0px -50% 0px" });
    copy.sections.forEach(([id]) => { const s = document.getElementById(id); if (s) io.observe(s); });
    return () => (el.removeEventListener("scroll", on), io.disconnect());
  }, []);
  return (
    <nav className={`sticky top-0 z-30 transition-[background,box-shadow] duration-200 ${down ? "bg-[color-mix(in_oklab,var(--win)_96%,transparent)] shadow-[0_1px_var(--ring)]" : ""}`}>
      <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-2 px-[clamp(12px,3.5vw,28px)] sm:gap-3">
        <a href="#" onClick={(e) => (e.preventDefault(), main.current!.scrollTo({ top: 0, behavior: "smooth" }))} className="disp flex shrink-0 items-center gap-2 whitespace-nowrap text-[16px] font-extrabold tracking-[-0.02em] sm:gap-2.5 sm:text-[18px]"><Logo className="size-7" />Mixtape</a>
        <div className="sec mx-auto flex shrink-0 gap-0.5 rounded-lg bg-(--raise) p-0.5 shadow-[inset_0_0_0_1px_var(--ring)] max-lg:hidden">
          {copy.sections.map(([id, t]) => <a key={id} href={`#${id}`} className={here === id ? "on" : ""}>{t}</a>)}
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 max-lg:ml-auto">
          <LangMenu label={copy.nav.switchLanguage} variant="landing" />
          <Motion reduced={reduced} onToggle={toggleMotion} />
          <Theme />
          <button onClick={() => open("nav")} className="disp h-9 whitespace-nowrap rounded-[8px] bg-ink px-2.5 text-[12.5px] font-bold text-paper sm:hidden">{copy.nav.openApp}</button>
          {os === "web" ? (
            <button
              onClick={() => open("nav")}
              aria-hidden={!stickyCta}
              tabIndex={stickyCta ? 0 : -1}
              className={`disp h-9 whitespace-nowrap rounded-[8px] bg-ink px-3.5 text-[13px] font-bold text-paper transition-[opacity,transform] duration-200 max-lg:hidden ${stickyCta ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0"}`}
            >
              {copy.nav.openApp}
            </button>
          ) : (
            <a
              href={file(os)}
              aria-hidden={!stickyCta}
              tabIndex={stickyCta ? 0 : -1}
              onClick={() => trackEvent("download_click", { platform: os, location: "nav" })}
              className={`disp inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-ink px-3.5 text-[13px] font-bold text-paper transition-[opacity,transform] duration-200 max-lg:hidden ${stickyCta ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0"}`}
            >
              {copy.nav.download}
            </a>
          )}
        </div>
      </div>
    </nav>
  );
}

export default function Landing() {
  const copy = LANDING[useLang()];
  useEffect(() => { document.title = copy.pageTitle; }, [copy.pageTitle]);
  const main = useRef<HTMLElement>(null);
  const [askConsent, setAskConsent] = useState(analyticsConsentPending);
  const [reduced, setReduced] = useState(() => {
    const r = siteCalm();
    document.documentElement.dataset.motion = r ? "reduce" : "";
    return r;
  });
  const toggleMotion = () => {
    const next = !reduced;
    document.documentElement.dataset.motion = next ? "reduce" : "";
    try { localStorage.siteMotion = next ? "reduce" : "full"; } catch {}
    setReduced(next);
  };
  useEffect(() => { // what moves rests while it's off screen
    const off = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("off", !e.isIntersecting)), { root: main.current, rootMargin: "100px 0px" });
    main.current!.querySelectorAll(".lp-top, section").forEach((el) => off.observe(el));
    return () => off.disconnect();
  }, []);
  return (
    <main ref={main} className="lp h-dvh overflow-x-clip overflow-y-auto select-text">
      <style>{CSS}</style>
      <Nav main={main} reduced={reduced} toggleMotion={toggleMotion} />

      <div className="lp-top relative z-20 -mt-16 pt-16">
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-90 max-lg:opacity-30">
          <Wall />
          <div aria-hidden className="absolute inset-0 bg-linear-to-r from-(--win) from-28% via-(--win)/82 via-50% to-(--win)/10" />
          <div aria-hidden className="absolute inset-0 bg-linear-to-t from-(--win) via-(--win)/40 via-20% to-transparent" />
        </div>
        <header className="hero relative mx-auto w-full max-w-[1200px] px-[clamp(16px,4vw,32px)]">
          <div className="shot rise in absolute! top-1/2 left-[60%] w-[clamp(760px,62vw,980px)] -translate-y-1/2 max-lg:hidden"><img src={`${import.meta.env.BASE_URL}site/album.webp`} width={2400} height={1507} alt={copy.views[3].alt} fetchPriority="high" /></div>
          <h1 className="text-[clamp(44px,7.2vw,104px)] lg:max-w-[58%]">
            {copy.heroWords.map((w, i) => <span key={i} className="word" style={{ animationDelay: `${i * 70}ms` }}>{w}&nbsp;</span>)}<br />
            <span className="word text-(--a)" style={{ animationDelay: "240ms" }}>{copy.heroAccent}</span>
          </h1>
          <p className="dim mt-6 max-w-[46ch] text-[clamp(17px,1.45vw,20px)] lg:max-w-[min(38ch,56%)] leading-snug">{copy.heroLead} <b className="font-semibold whitespace-nowrap text-ink">{copy.heroBold}</b></p>
          <div className="mt-8 lg:max-w-[58%]">
            <Get extra={os !== "web" && <button onClick={() => open("hero")} className="inline-flex h-11 items-center px-2 text-[14px] font-semibold text-ink hover:underline">{copy.nav.openInBrowser}</button>} />
          </div>
        </header>
      </div>

      <div className="mx-auto max-w-[1200px] overflow-x-clip px-[clamp(16px,4vw,32px)]">
        <Showcase reduced={reduced} />

        <div className="mt-[clamp(88px,12vw,160px)] grid gap-[clamp(88px,12vw,160px)]">
          <Import reduced={reduced} />
          <EditorSection reduced={reduced} />
          <WhySwitch />
          <Features reduced={reduced} />
          <Profiles />

          <section id="faq" className="grid scroll-mt-24 gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
            <Rise>
              <h2 className="text-[clamp(32px,4.4vw,60px)] text-ink">{copy.faqTitle}</h2>
              <p className="dim mt-4 text-[clamp(16px,1.25vw,18px)] leading-relaxed">
                {copy.faqPromptBefore}
                <a href={DISCORD} target="_blank" rel="noopener" className="font-semibold text-(--a) hover:underline">{copy.faqJoinDiscord}</a>
                {copy.faqOr}
                <a href={`${REPO}/issues`} target="_blank" rel="noopener" className="font-semibold text-(--a) hover:underline">{copy.faqAskGithub}</a>
                {copy.faqPromptAfter}
              </p>
            </Rise>
            <Rise className="grid content-start gap-1">
              {copy.faq.map(([q, a], idx) => (
                <details key={idx} name="faq" className="border-b border-(--ring) pb-1 last:border-0">
                  <summary>{q}<i aria-hidden>+</i></summary>
                  <p className="max-w-[60ch] px-3.5 pt-1 pb-5 text-[16px] leading-relaxed text-(--dim)">{a}</p>
                </details>
              ))}
            </Rise>
          </section>

          <section id="download" className="relative scroll-mt-24 pb-[clamp(64px,10vw,128px)] text-center">
            <Rise>
              <Logo className="mx-auto size-16" />
              <h2 className="mt-7 text-[clamp(48px,8vw,112px)] text-ink">{copy.ctaTitle}</h2>
              <p className="dim mt-5 text-[clamp(16px,1.3vw,18px)]">{copy.ctaSays}</p>
              <div className="mt-10">
                <Get center />
                <p className="mono mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                  <a href={file("mac")} onClick={() => trackEvent("download_click", { platform: "mac", location: "cta_links" })} className="hover:text-ink">{copy.macDmg}</a><span>·</span>
                  <a href={file("win")} onClick={() => trackEvent("download_click", { platform: "win", location: "cta_links" })} className="hover:text-ink">{copy.winExe}</a><span>·</span>
                  <a href={REL} className="hover:text-ink">{copy.get.allReleases}</a>
                </p>
              </div>
            </Rise>
          </section>
        </div>
      </div>

      <footer className="border-t border-(--ring)">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-2 px-[clamp(16px,4vw,32px)] py-8 text-sm">
          <span className="disp flex items-center gap-2 font-extrabold"><Logo className="size-5" />Mixtape</span>
          <a href="/privacy" className="txt">{copy.footerPrivacy}</a>
          <a href="/terms" className="txt">{copy.footerTerms}</a>
          <button type="button" onClick={() => setAskConsent(true)} className="txt">{copy.consent.footerTrigger}</button>
          <a href={REPO} className="txt">GitHub</a>
          <a href={DISCORD} target="_blank" rel="noopener" className="txt">Discord</a>
          <a href={REL} className="txt">{copy.footerAllDownloads}</a>
          <span className="mono ml-auto">v{version}</span>
        </div>
      </footer>
      {askConsent && <SiteConsentBar onDone={() => setAskConsent(false)} />}
    </main>
  );
}

import { type Profile, type Snap, useAccount, canSignIn, publicProfile, syncSoon, setProfile, sharedPlaylist, playlistLink, sharedLink, profileLink, claimHandle, cleanHandle } from "../account";
import { avatarSrc, safeImageUrl } from "../avatar";
import { type LucideIcon, Moon, Sunrise, Heart, Compass, Flame, Disc3, Music2, Flag, Ban, Sprout, ListMusic, Sparkles, Play, ListStart, ListEnd, Link, PinOff, Pin, Lock, Globe, Copy, Trash2, Pencil, UserCheck, UserPlus, Ellipsis, GripVertical, ChevronRight, ImagePlus, ImageOff, Plus, MapPin, CalendarDays, EyeOff, X, Palette, CaseSensitive, Sparkle, UserRound, LayoutGrid } from "lucide-react";
import { open, useSettings, plays, useOnline, useLibrary, hueOf, notify, report, libraryKey, enqueue, setPublic, duplicatePlaylist, deletePlaylist, showLibrary, play, useStore, usePaused, toggle } from "../store";
import { type CSSProperties, useState, useEffect, useId, type ReactNode, useRef, useLayoutEffect } from "react";
import { type Track, art } from "../yt";
import { slimTrack } from "../jam";
import { useFriends, reportUser, unblockUser, blockUser, unfollowUser, followUser } from "../friends";
import { FollowsDialog } from "../social";
import { useFree } from "../signin";
import { rude } from "../rude";
import { openLink, Switch } from "./settings";
import { readTaste, genreFor, useAsync, Lost, PageLoader, pick, warn, popup, playList, listItems, copyLink, PlaylistCover, Section, type Crop, pickImage, Cropper, trackMenu, SongName, Artists, ago, loadArtist, Eq } from "./core";
import { Modal } from "./dialogs";
import { fmtDate, fmtNumber, fmtTime, tc, tcWord, useLang, useT, type PlainKey } from "../i18n";

type T = ReturnType<typeof useT>;

// A picture, or a deterministic blob avatar made from your @handle (Mixtape §16).
export function Avatar({ profile, className }: { profile?: Profile; className: string }) {
  return <img src={avatarSrc(profile)} alt="" className={`shrink-0 rounded-full bg-ink/[0.06] object-cover ${className}`} />;
}
// Someone's profile: their name, picture and bio, and the playlists they've made public. Your own shows all your
// playlists, public ones first, and Edit Profile opens Discord's kind of editor: choices on the left, your page live on the right.
// Before Mixtape 1.0 (22 Dec 2026), everyone here is early.
const ONE_POINT_OH = Date.UTC(2026, 11, 22);
// Theme pairs for the banner and animated profile artwork. "Auto" takes the picture's colour.
export type ThemeScene = "solar" | "nebula" | "aurora" | "cosmos" | "canopy" | "solstice" | "starlight" | "daybreak";
const THEMES: { key: PlainKey; scene: ThemeScene; colors: [string, string] }[] = [
  { key: "profile.theme.solar", scene: "solar", colors: ["#e8480c", "#f5a623"] },
  { key: "profile.theme.nebula", scene: "nebula", colors: ["#d91b74", "#5c2de6"] },
  { key: "profile.theme.aurora", scene: "aurora", colors: ["#0099e6", "#10c48a"] },
  { key: "profile.theme.cosmos", scene: "cosmos", colors: ["#6b47ff", "#111233"] },
  { key: "profile.theme.canopy", scene: "canopy", colors: ["#0ea85a", "#b4e028"] },
  { key: "profile.theme.solstice", scene: "solstice", colors: ["#f0a830", "#d92b60"] },
  { key: "profile.theme.starlight", scene: "starlight", colors: ["#141622", "#47506b"] },
  { key: "profile.theme.daybreak", scene: "daybreak", colors: ["#d9c5a8", "#8f6d48"] },
];
const LEGACY_SCENES: Record<string, ThemeScene> = {
  "#ff5e1a,#ffc13b": "solar",
  "#ff2e88,#6f42ff": "nebula",
  "#00c2ff,#1ee8a8": "aurora",
  "#7c5cff,#131438": "cosmos",
  "#10c96e,#d8f948": "canopy",
  "#ffcf56,#ff477e": "solstice",
  "#14151c,#4b5166": "starlight",
  "#f5efe6,#d4b795": "daybreak",
  "#ff5a1f,#ffb020": "solar",
  "#ff3d7f,#7a5cff": "nebula",
  "#2fb5ff,#20e3b2": "aurora",
  "#7a5cff,#1b1b3a": "cosmos",
  "#20c46b,#d6f25c": "canopy",
  "#ffd166,#ef476f": "solstice",
  "#111114,#4a4a52": "starlight",
  "#f2efe9,#c9b8a6": "daybreak",
};
export function hexToHsv(hex: string): [number, number, number] {
  if (!HEX.test(hex)) return [16, 0.9, 0.9];
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = !d ? 0 : max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return [h % 360, max ? d / max : 0, max];
}
export function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const byte = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, "0");
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}
function hexToHsl(hex: string): [number, number, number] | undefined {
  if (!HEX.test(hex)) return undefined;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60) % 360, s, l];
}
export function sceneForTheme(colors?: [string, string], hue?: string): ThemeScene {
  const c0 = colors?.[0]?.toLowerCase(), c1 = colors?.[1]?.toLowerCase();
  if (c0 && c1) {
    const exact = THEMES.find((t) => t.colors[0] === c0 && t.colors[1] === c1);
    if (exact) return exact.scene;
    const legacy = LEGACY_SCENES[`${c0},${c1}`];
    if (legacy) return legacy;
  }
  const hsl = hexToHsl(c0 ?? hue ?? "");
  if (!hsl) return "solar";
  const [h, s, l] = hsl;
  if (l < 0.24 || (s < 0.14 && l < 0.45)) return "starlight";
  if (l > 0.78 || (s < 0.2 && l >= 0.72)) return "daybreak";
  if (h >= 14 && h < 66) return "solar";
  if (h >= 335 || h < 14) return "solstice";
  if (h >= 66 && h < 158) return "canopy";
  if (h >= 158 && h < 222) return "aurora";
  if (h >= 222 && h < 268) return "cosmos";
  return "nebula";
}
// Deterministic coordinates for living profile theme artworks (parallax starfields, sparkles, embers, fireflies, sun motes).
const STARS_FAR: readonly [number, number, number, number, number, boolean][] = [
  [6, 8, 1.5, 4.2, 0.2, false], [14, 19, 1.5, 5.1, 1.1, false], [21, 6, 2, 3.8, 2.4, true], [28, 28, 1.5, 4.9, 0.7, false],
  [35, 13, 1.5, 4.4, 1.9, false], [42, 23, 2, 3.9, 0.4, true], [48, 7, 1.5, 5.3, 2.8, false], [55, 18, 1.5, 3.6, 1.4, false],
  [62, 10, 2, 4.7, 0.9, true], [69, 27, 1.5, 5.4, 2.1, false], [74, 6, 1.5, 3.5, 3.1, false], [81, 17, 2, 4.3, 0.6, true],
  [87, 9, 1.5, 5.0, 1.7, false], [93, 25, 1.5, 4.0, 2.5, false], [11, 43, 1.5, 4.8, 2.2, false], [26, 49, 1.5, 3.9, 0.8, false],
  [40, 39, 2, 5.2, 1.5, true], [58, 42, 1.5, 4.3, 2.9, false], [76, 47, 2, 3.7, 0.5, true], [90, 41, 1.5, 4.8, 1.8, false],
  [18, 63, 1.5, 5.0, 1.2, false], [37, 69, 1.5, 4.2, 2.6, false], [64, 66, 1.5, 4.6, 0.9, false], [83, 61, 2, 3.8, 2.0, true],
];
const STARS_NEAR: readonly [number, number, number, number, number, boolean][] = [
  [10, 14, 2.5, 3.1, 0.5, true], [24, 34, 2, 3.8, 1.6, false], [38, 11, 3, 2.9, 2.2, true], [51, 30, 2.5, 3.4, 0.3, true],
  [65, 20, 2.5, 3.6, 1.9, true], [79, 32, 2, 4.1, 0.8, false], [92, 15, 3, 3.2, 2.7, true], [16, 54, 2.5, 3.7, 1.3, true],
  [46, 53, 2, 4.0, 2.4, false], [71, 56, 2.5, 3.3, 0.9, true], [31, 74, 2, 3.9, 1.7, false], [86, 72, 2.5, 3.5, 0.4, true],
];
const SPARKLES: readonly [number, number, number, number, number][] = [
  [18, 16, 11, 4.6, 0.4], [52, 12, 13, 5.2, 1.9], [77, 26, 10, 4.1, 2.8], [34, 46, 9, 5.6, 1.1], [67, 58, 11, 4.8, 0.7],
];
const EMBERS: readonly [number, number, number, number, number, string][] = [
  [14, 78, 3, 7.5, 0.3, "18px"], [22, 86, 4, 8.8, 1.9, "-22px"], [31, 72, 2.5, 6.9, 3.2, "14px"], [39, 88, 3.5, 9.4, 0.8, "-16px"],
  [47, 80, 3, 7.8, 2.5, "24px"], [56, 90, 4, 8.2, 1.1, "-18px"], [64, 74, 3, 6.6, 3.7, "12px"], [71, 84, 4.5, 9.1, 0.5, "-26px"],
  [78, 76, 3, 7.2, 2.2, "16px"], [85, 88, 3.5, 8.5, 1.4, "-14px"], [91, 79, 2.5, 7.4, 3.0, "20px"], [19, 64, 3, 8.0, 4.1, "-15px"],
  [43, 62, 3.5, 9.6, 2.8, "19px"], [68, 66, 3, 7.1, 1.6, "-20px"], [82, 60, 4, 8.4, 0.2, "15px"], [53, 68, 2.5, 7.9, 3.5, "-12px"],
];
const MOTES: readonly [number, number, number, number, number][] = [
  [12, 22, 4, 9, 0.4], [24, 38, 3, 11, 2.1], [36, 18, 5, 10, 1.2], [48, 44, 3, 12, 3.5],
  [58, 28, 4, 8.5, 0.9], [68, 15, 6, 11.5, 2.7], [77, 34, 4, 9.5, 1.8], [86, 22, 5, 10.5, 0.2],
  [92, 42, 3, 12.5, 3.1], [20, 62, 4, 11, 1.4], [43, 66, 3, 9.8, 2.4], [64, 58, 5, 10.2, 0.6],
  [81, 68, 4, 12, 2.9], [31, 78, 3, 11.2, 1.7],
];
const FIREFLIES: readonly [number, number, number, number, number, string, string][] = [
  [10, 32, 5, 7.5, 0.3, "34px", "-28px"], [18, 54, 4, 9.2, 1.8, "-28px", "-22px"], [27, 24, 6, 8.4, 3.1, "24px", "26px"],
  [35, 64, 4, 10.1, 0.9, "-32px", "-24px"], [44, 40, 5, 8.8, 2.4, "30px", "20px"], [53, 72, 4, 9.6, 1.2, "-24px", "-32px"],
  [61, 26, 6, 7.8, 2.9, "26px", "-18px"], [69, 52, 5, 10.4, 0.5, "-36px", "22px"], [76, 36, 4, 8.2, 1.9, "28px", "-26px"],
  [84, 62, 6, 9.0, 3.4, "-22px", "-30px"], [91, 28, 4, 9.8, 1.1, "-30px", "18px"], [22, 78, 5, 8.6, 2.2, "32px", "-24px"],
  [49, 16, 4, 10.6, 0.7, "-20px", "28px"], [79, 80, 5, 9.4, 2.6, "-28px", "-22px"], [14, 70, 5, 8.1, 1.5, "22px", "-20px"],
  [39, 28, 4, 9.5, 3.0, "-26px", "24px"], [66, 74, 5, 8.7, 0.6, "28px", "-26px"], [88, 46, 4, 10.2, 2.1, "-24px", "-18px"],
];
function ProfileScene({ scene }: { scene: ThemeScene }) {
  const showSky = scene === "starlight" || scene === "cosmos" || scene === "aurora" || scene === "nebula";
  const farStars = scene === "aurora" || scene === "nebula" ? STARS_FAR.slice(0, 14) : STARS_FAR;
  const nearStars = scene === "aurora" || scene === "nebula" ? STARS_NEAR.slice(0, 6) : STARS_NEAR;
  return (
    <div aria-hidden className="ps-scene">
      <div className="ps-orb ps-orb-a" />
      <div className="ps-orb ps-orb-b" />
      {(scene === "solar" || scene === "solstice" || scene === "daybreak") && (
        <>
          {scene === "solar" && <>
            <div className="ps-rays" />
            <div className="ps-rays ps-rays-2" />
          </>}
          {scene === "solstice" && <div className="ps-horizon" />}
          {scene === "daybreak" && <>
            <div className="ps-silk ps-silk-a" />
            <div className="ps-silk ps-silk-b" />
          </>}
          <div className={`ps-sun ${scene === "solstice" ? "ps-sun-low" : scene === "daybreak" ? "ps-sun-soft" : ""}`}>
            <i className="ps-sun-halo" />
            {scene !== "daybreak" && <i className="ps-sun-ring" />}
            <i className="ps-sun-corona" />
            <i className="ps-sun-core" />
          </div>
          {scene === "solar" ? EMBERS.map(([x, y, sz, d, w, dx], i) => (
            <span key={i} className="ps-ember" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz, "--d": `${d}s`, "--w": `${w}s`, "--dx": dx } as CSSProperties} />
          )) : MOTES.map(([x, y, sz, d, w], i) => (
            <span key={i} className="ps-mote" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz, "--d": `${d}s`, "--w": `${w}s` } as CSSProperties} />
          ))}
        </>
      )}
      {showSky && (
        <>
          {scene === "aurora" && <>
            <div className="ps-aurora ps-aurora-1" />
            <div className="ps-aurora ps-aurora-2" />
            <div className="ps-aurora ps-aurora-3" />
          </>}
          {(scene === "cosmos" || scene === "nebula") && <div className="ps-nebula" />}
          {scene === "starlight" && (
            <svg className="ps-constellation" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMin slice">
              <path d="M680 96 L745 138 L818 112 L884 166 L936 128 M745 138 L762 204 M130 144 L198 116 L256 154 L318 124" />
            </svg>
          )}
          {scene === "cosmos" && (
            <div className="ps-moon">
              <svg viewBox="0 0 120 120" className="size-full overflow-visible">
                <defs>
                  <radialGradient id="ps-moon-glow" cx="35%" cy="35%" r="70%">
                    <stop offset="0%" stopColor="#fff" stopOpacity="0.95" />
                    <stop offset="55%" stopColor="var(--profile-tone2)" stopOpacity="0.6" />
                    <stop offset="100%" stopColor="var(--profile-tone)" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="60" cy="60" r="52" fill="url(#ps-moon-glow)" opacity="0.32" />
                <ellipse cx="60" cy="60" rx="50" ry="18" transform="rotate(-22 60 60)" fill="none" stroke="rgb(255 255 255 / 0.16)" strokeWidth="1" strokeDasharray="3 4" />
                <path d="M72 26A30 30 0 1 0 92 78A24 24 0 1 1 72 26Z" fill="rgb(255 255 255 / 0.88)" />
              </svg>
              <span className="ps-orbit"><i className="ps-orbit-dot" /></span>
            </div>
          )}
          <div className="ps-sky-far">
            {farStars.map(([x, y, sz, d, w, bright], i) => (
              <span key={i} data-bright={bright || undefined} className="ps-star" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz, "--d": `${d}s`, "--w": `${w}s` } as CSSProperties} />
            ))}
          </div>
          <div className="ps-sky-near">
            {nearStars.map(([x, y, sz, d, w, bright], i) => (
              <span key={i} data-bright={bright || undefined} className="ps-star" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz, "--d": `${d}s`, "--w": `${w}s` } as CSSProperties} />
            ))}
            {(scene === "starlight" || scene === "cosmos" || scene === "nebula") && SPARKLES.map(([x, y, sz, d, w], i) => (
              <span key={i} className="ps-sparkle" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz, "--d": `${d}s`, "--w": `${w}s` } as CSSProperties} />
            ))}
          </div>
          <span className="ps-shoot ps-shoot-1" />
          {(scene === "starlight" || scene === "cosmos") && <span className="ps-shoot ps-shoot-2" />}
          {scene === "starlight" && <span className="ps-shoot ps-shoot-3" />}
        </>
      )}
      {scene === "canopy" && (
        <>
          <div className="ps-canopy" />
          {FIREFLIES.map(([x, y, sz, d, w, dx, dy], i) => (
            <span key={i} className="ps-firefly" style={{ left: `${x}%`, top: `${y}%`, width: sz, height: sz, "--d": `${d}s`, "--w": `${w}s`, "--dx": dx, "--dy": dy } as CSSProperties} />
          ))}
        </>
      )}
    </div>
  );
}
// Name styles (Discord's Display Name Style), from the app's own display font stretched and squeezed, plus a serif and a mono.
const FONTS: [string, PlainKey][] = [["", "profile.font.bold"], ["wide", "profile.font.wide"], ["tall", "profile.font.tall"], ["serif", "profile.font.serif"], ["mono", "profile.font.mono"], ["fade", "profile.font.gradient"]];
// Name colours: your theme's first, then a few bright ones. The theme one follows your theme as it changes.
const INKS = ["var(--profile-tone)", "#ff5a1f", "#ff3d7f", "#7a5cff", "#2fb5ff", "#20c46b", "#ffd166"];
// Frames around your picture (Discord's avatar decoration): a ring in your theme turning, a soft glow, or a ring of ticks beating like a speaker.
const FRAMES: [string, PlainKey][] = [["", "profile.frame.none"], ["halo", "profile.frame.halo"], ["glow", "profile.frame.glow"], ["wave", "profile.frame.beat"]];
// Flair your listening earns, worked out from your plays (snapOf) and shown beside your badges once you pick it.
const FLAIR: Record<string, [PlainKey, PlainKey, LucideIcon]> = {
  night: ["profile.flair.night", "profile.flair.nightWhy", Moon],
  early: ["profile.flair.early", "profile.flair.earlyWhy", Sunrise],
  fan: ["profile.flair.fan", "profile.flair.fanWhy", Heart],
  explorer: ["profile.flair.explorer", "profile.flair.explorerWhy", Compass],
  marathon: ["profile.flair.marathon", "profile.flair.marathonWhy", Flame],
  digger: ["profile.flair.digger", "profile.flair.diggerWhy", Disc3],
  genre: ["profile.flair.genre", "profile.flair.genreWhy", Music2],
};
// Flair that names something: the artist you're a superfan of, or your genre.
const flairName = (k: string, snap: Snap | undefined, t: T) => k === "fan" && snap?.fan ? t("profile.flair.fanNamed", { artist: snap.fan }) : k === "genre" && snap?.genre ? snap.genre : t(FLAIR[k][0]);
// Widgets: cards made from your listening, off until you switch them on.
const WIDGETS: [string, PlainKey, PlainKey][] = [["stats", "profile.widget.stats", "profile.widget.statsAbout"], ["top", "profile.widget.top", "profile.widget.topAbout"], ["repeat", "profile.widget.repeat", "profile.widget.repeatAbout"], ["recent", "profile.widget.recent", "profile.widget.recentAbout"]];
const REASONS: [string, PlainKey][] = [
  ["Offensive name or picture", "profile.reason.offensiveIdentity"],
  ["Offensive playlists", "profile.reason.offensivePlaylists"],
  ["Spam", "profile.reason.spam"],
  ["Pretending to be someone", "profile.reason.impersonation"],
  ["Something else", "profile.reason.other"],
];
// The bio links what it can: web addresses open in the browser, and @someone opens their profile.
const richBio = (text: string) => text.split(/(https?:\/\/[^\s]+|@[a-z0-9_.]{3,30})/gi).map((s, i) =>
  i % 2 === 0 ? s : s.startsWith("@") ? <button key={i} onClick={() => open({ name: "profile", id: s.toLowerCase() })} className="profile-link">{s}</button> : <button key={i} onClick={() => openLink(s)} className="profile-link">{s.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</button>);
const HEX = /^#[0-9a-f]{6}$/i;
const safeColor = (c?: string, allowTone = false) => (c && (HEX.test(c) || (allowTone && c === "var(--profile-tone)")) ? c : undefined);
const safeBanner = (u?: string) => safeImageUrl(u, { maxData: 1_000_000, allowHttps: false });
const toneOf = (p: Profile, hue?: string) => { const tone = safeColor(p.colors?.[0]) ?? hue ?? "var(--color-accent)"; return { "--profile-tone": tone, "--profile-tone2": safeColor(p.colors?.[1]) ?? tone } as CSSProperties; };
// Your widgets' and flair's numbers, from the plays Home reads (readTaste). Nothing when history is off.
async function snapOf(): Promise<Snap | undefined> {
  if (!useSettings.getState().history) return;
  const t = await readTaste(), genre = (await genreFor(t).catch(() => undefined))?.name, n = Math.max(1, t.total), h = t.hours, peak = Math.max(1, ...h), at = (hs: number[]) => hs.reduce((s, i) => s + h[i], 0) / n, enough = t.total >= 20;
  const earned = Object.keys(FLAIR).filter((k) => ({ night: enough && at([22, 23, 0, 1, 2, 3]) >= 1 / 3, early: enough && at([5, 6, 7, 8]) >= 0.2, fan: enough && (t.top[0]?.n ?? 0) / n >= 0.25, explorer: t.artists >= 50, marathon: t.week >= 36e3, digger: t.local >= 5, genre: !!genre })[k]);
  // The last five different songs, newest first, with when each was played.
  const recent: { t: Track; at: number }[] = [];
  let looked = 0;
  await plays((p) => (!recent.some((r) => r.t.id === p.t.id) && recent.push({ t: slimTrack(p.t), at: p.at }), recent.length < 5 && ++looked < 200)).catch(() => {});
  return { genre, recent, top: t.top.slice(0, 5).map((a) => ({ name: a.name, id: a.id, thumb: a.tracks[0]?.thumb })), repeat: (t.repeat.length ? t.repeat : t.most).slice(0, 5).map(slimTrack), week: Math.round(t.week / 60), songs: t.played.size, artists: t.artists, hours: h.map((x) => Math.round((x / peak) * 100)), earned, ...(earned.includes("fan") && { fan: t.top[0].name }) };
}
type Badge = [string, string, LucideIcon];
export function ProfilePage({ id }: { id: string }) {
  const t = useT(), lang = useLang();
  const online = useOnline(), ns = useSettings((s) => s.look) === "nonchalant";
  const me = useAccount((s) => s.user?.id);
  const mine = useAccount((s) => s.user?.id === id || (!!s.profile?.handle && id === `@${s.profile.handle}`));
  const synced = useAccount((s) => (mine ? s.synced : 0)); // your own: as it is after each sync
  const own = useAccount((s) => (mine ? s.profile : undefined)), playlists = useLibrary((s) => s.playlists);
  const followingMap = useFriends((s) => s.following);
  const { data, error } = useAsync(() => (canSignIn ? publicProfile(id) : Promise.reject(new Error(t("profile.accountsNotSetUp")))), [id, online, synced]);
  const profile = own ?? data?.profile;
  const pic = profile && avatarSrc(profile), { data: hue } = useAsync(() => (pic ? hueOf(pic) : Promise.resolve(undefined)), [pic]);
  // What they're playing now: yours from the player, a friend's from their shared activity.
  const friendNow = useFriends((s) => s.items.find((f) => f.id === data?.id && f.playing && !!f.updated_at && Date.now() - Date.parse(f.updated_at) < 3 * 60e3)?.track);
  // On someone else's profile: which of the people you follow follow them too, computed server-side.
  const mutuals = !mine ? data?.mutuals : undefined;
  const mutual = !mutuals?.count || !mutuals.names.length
    ? undefined
    : mutuals.count === 1
      ? t("profile.mutual1", { a: mutuals.names[0] })
      : mutuals.count === 2
        ? t("profile.mutual2", { a: mutuals.names[0], b: mutuals.names[1] })
        : t("profile.mutualMany", { a: mutuals.names[0], b: mutuals.names[1], others: tc("otherPerson", mutuals.count - 2, lang) });
  const [editing, setEditing] = useState(false), [blockedNow, setBlocked] = useState<boolean>(), [follows, setFollows] = useState<"followers" | "following">();
  // Your widgets and flair keep up with your listening: worked out again each visit, published only when they changed.
  const showing = !!(own?.widgets?.length || own?.flair?.length);
  useEffect(() => void (mine && showing && snapOf().then((snap) => JSON.stringify(snap) !== JSON.stringify(useAccount.getState().profile?.snap) && setProfile({ snap }))), [mine, showing]);
  if (data === null) return <Lost title={t("profile.notFoundTitle")} text={t("profile.notFoundText")} />;
  if (!data && error) return <Lost why={error} title={t("profile.loadErrTitle")} text={t("profile.loadErrText")} />;
  if (!data || !profile) return <PageLoader say={t("profile.loading")} />;
  const name = profile.name || t("profile.defaultName");
  const uid = data.id;
  const isFollowing = uid ? (followingMap[uid] ?? !!data.is_following) : false;
  const followerCount = (data.followers ?? 0) + (uid && followingMap[uid] !== undefined && followingMap[uid] !== !!data.is_following ? (followingMap[uid] ? 1 : -1) : 0);
  const blocked = blockedNow ?? !!data.blocked, failed = (e: unknown) => notify({ text: e instanceof Error ? e.message : t("profile.somethingWrong"), warn: true });
  // Block asks first; Report picks a reason and sends it, nothing more.
  const more = (e: { currentTarget: HTMLElement }) => uid && pick([
    { text: t("profile.reportEllipsis"), icon: Flag, items: REASONS.map(([raw, key]) => ({ text: t(key), action: () => void reportUser(uid, raw).catch(failed) })) },
    blocked ? { text: t("profile.unblockName", { name }), icon: Ban, action: () => void unblockUser(uid, name).then(() => setBlocked(false), failed) }
      : { text: t("profile.blockName", { name }), icon: Ban, action: () => warn(t("profile.blockAsk", { name }), t("profile.block"), () => void blockUser(uid, name).then(() => setBlocked(true), failed), t("profile.blockDetail")) },
  ], e.currentTarget);
  const toggleFollowPerson = () => {
    if (!uid) return;
    void (isFollowing ? unfollowUser(uid, name) : followUser(uid, name)).catch((e) => notify({ text: e instanceof Error ? e.message : t("social.followErr"), warn: true }));
  };
  // Yours: every playlist, split into public and private. Theirs: only what they've made public.
  type Tile = { id: string; name: string; cover?: string; count: number; tracks: Track[]; public: boolean };
  const shown: Tile[] = mine ? playlists.map((p) => ({ id: p.id, name: p.name, cover: p.cover, count: p.tracks.length, tracks: p.tracks, public: !!p.public })) : data.playlists.map((p) => ({ ...p, tracks: p.thumbs.map((thumb, i) => ({ id: `${i}`, title: "", artists: [], thumb: thumb ?? undefined })), public: true }));
  const pub = shown.filter((p) => p.public), priv = shown.filter((p) => !p.public);
  // Pinned, like Liner's: up to three public playlists shown big above the rest.
  const pins = (profile.pinned ?? []).map((k) => pub.find((p) => p.id === k)).filter((p): p is Tile => !!p), rest = pub.filter((p) => !pins.includes(p));
  const pin = (p: Tile) => { const now = profile.pinned ?? []; setProfile({ pinned: now.includes(p.id) ? now.filter((k) => k !== p.id) : [...now.filter((k) => pub.some((q) => q.id === k)), p.id].slice(-3) }); };
  const stats: [string, number][] = [[pub.length === 1 ? t("profile.publicPlaylistStatOne") : t("profile.publicPlaylistsStat"), pub.length], [followerCount === 1 ? t("profile.followerStatOne") : t("profile.followersStat"), Math.max(0, followerCount)], [t("profile.followingStat"), data.following ?? 0]];
  // Badges come from what anyone can see, so they mean the same on every profile.
  const badges = ([
    profile.since && profile.since < ONE_POINT_OH && [t("profile.badge.early"), t("profile.badge.earlyWhy"), Sprout],
    pub.length >= 5 && [t("profile.badge.curator"), t("profile.badge.curatorWhy"), ListMusic],
    followerCount >= 10 && [t("profile.badge.crowd"), t("profile.badge.crowdWhy"), Sparkles],
  ].filter(Boolean)) as Badge[];
  const go = (p: { id: string }) => open(mine ? { name: "playlist", id: p.id } : { name: "shared", id: `${uid ?? id}/${p.id}` });
  // Like the playlist's own ⋯ menu, cut down: play it, queue it, share it, and for yours, show or hide it here.
  const theirs = (p: Tile, use: (ts: Track[]) => void) => () => void sharedPlaylist(`${uid ?? id}/${p.id}`).then((d) => d && use(d.playlist.tracks), report);
  const menu = (p: Tile) => {
    const from = libraryKey("playlist", p.id), link = mine ? playlistLink(p.id) : sharedLink(`${uid ?? id}/${p.id}`);
    popup([
      { text: t("common.play"), icon: Play, action: mine ? () => playList(p.tracks, from) : theirs(p, (ts) => playList(ts)) },
      ...(mine ? listItems(p.tracks, from, p.id) : [{ text: t("profile.playNext"), icon: ListStart, action: theirs(p, (ts) => enqueue(ts, true)) }, { text: t("profile.addToQueue"), icon: ListEnd, action: theirs(p, (ts) => enqueue(ts, false)) }]),
      { item: "Separator" as const },
      ...(p.public ? [{ text: t("profile.copyLink"), icon: Link, action: () => copyLink(link) }] : []),
      ...(mine && p.public ? [pins.includes(p) ? { text: t("profile.unpinFromProfile"), icon: PinOff, action: () => pin(p) } : { text: t("profile.pinToProfile"), icon: Pin, action: () => pin(p) }] : []),
      ...(mine ? [
        p.public ? { text: t("profile.makePrivate"), icon: Lock, action: () => setPublic(p.id, false) } : { text: t("profile.makePublic"), icon: Globe, action: () => (setPublic(p.id, true), syncSoon(0)) },
        { text: t("profile.duplicate"), icon: Copy, action: () => open({ name: "playlist", id: duplicatePlaylist(p.id)! }) },
        { item: "Separator" as const },
        { text: t("profile.deletePlaylist"), icon: Trash2, action: () => warn(t("profile.deleteAsk", { name: p.name }), t("profile.delete"), () => deletePlaylist(p.id), t("profile.deleteDetail")) },
      ] : []),
    ]);
  };
  const grid = (list: Tile[]) => (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-6">
      {list.map((p) => (
        <li key={p.id} className="relative" onContextMenu={(e) => (e.preventDefault(), menu(p))}>
          <button onClick={() => go(p)} aria-label={t("profile.openName", { name: p.name })} className="hit" />
          <div className="pointer-events-none relative aspect-square w-full overflow-hidden rounded-xl bg-ink/[0.06] shadow-sm"><PlaylistCover id={p.id} cover={p.cover} tracks={p.tracks} /></div>
          <div className="sys pointer-events-none mt-2.5 truncate text-[16px] font-semibold tracking-[-0.01em]">{p.name}</div>
          <div className="sys pointer-events-none truncate text-[14px] text-muted">{tc("song", p.count, lang)}</div>
        </li>
      ))}
    </ul>
  );
  const scene = sceneForTheme(profile.colors, hue);
  const hasBanner = !!safeBanner(profile.banner);
  return (
    <div className={`profile-page animate-enter ${ns ? "ns-page" : ""}`} data-scene={scene} data-banner={hasBanner ? "" : undefined} style={toneOf(profile, hue)}>
      <ProfileScene scene={scene} />
      <ProfileFace profile={profile} stats={stats} badges={badges} mine={mine} mutual={mutual} onCounts={me && uid ? setFollows : undefined} onEdit={() => setEditing(true)} now={mine ? <MyNow /> : friendNow && <NowCard t={friendNow} paused={false} />} pinned={pins.length > 0 && (
        // Pinned playlists like Liner's: big covers with the name on them, a card of their own beside the rest.
        <section key="pins" className="profile-card profile-pinned">
          <h2>{t("profile.pinnedPlaylists")}</h2>
          <ul>{pins.map((p) => (
            <li key={p.id} onContextMenu={(e) => (e.preventDefault(), menu(p))}>
              <button onClick={() => go(p)} aria-label={t("profile.openName", { name: p.name })}>
                <PlaylistCover id={p.id} cover={p.cover} tracks={p.tracks} bare />
                <span className="profile-pin" aria-hidden="true"><Pin size={13} className="fill-current" /></span>
                <span className="profile-pin-name"><b>{p.name}</b><small>{tc("song", p.count, lang)}</small></span>
              </button>
            </li>
          ))}</ul>
        </section>
      )} actions={<>
        {mine && <button onClick={() => setEditing(true)}><Pencil size={15} />{t("profile.editProfile")}</button>}
        {!mine && me && uid && (blocked ? <button onClick={() => void unblockUser(uid, name).then(() => setBlocked(false), failed)}><Ban size={15} />{t("profile.unblock")}</button>
          : <button onClick={toggleFollowPerson} aria-pressed={isFollowing}>{isFollowing ? <UserCheck size={16} /> : <UserPlus size={16} />}{isFollowing ? t("social.following") : t("social.follow")}</button>)}
        <button onClick={() => copyLink(profileLink(id, profile.handle))}><Link size={15} />{t("profile.copyLinkLower")}</button>
        {!mine && me && uid && <button onClick={more} aria-label={t("nonstop.more")} title={t("nonstop.more")}><Ellipsis size={16} /></button>}
        {mine && <span className="profile-tip"><GripVertical size={14} aria-hidden /><b>{t("profile.tip")}</b> {t("profile.tipDrag")}</span>}
      </>} />
      <div className="profile-collection">
        {(rest.length > 0 || !pins.length) && <Section title={t("profile.publicPlaylists")}>
          {rest.length ? grid(rest) : (
            <div className="profile-empty">
              <span className="profile-sleeve" aria-hidden="true"><Disc3 size={32} strokeWidth={1.2} /></span>
              <div><p className="font-semibold">{!mine ? t("profile.noPublicOthers") : shown.length ? t("profile.noPublicMine") : t("profile.noPlaylistsMine")}</p>
                {mine && <><p className="mt-1 text-sm text-muted">{shown.length ? t("profile.noPublicHint") : t("profile.noPlaylistsHint")}</p>
                {!shown.length && <button onClick={() => showLibrary("playlists")} className="press mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent">{t("profile.openLibrary")} <ChevronRight size={14} /></button>}</>}
              </div>
            </div>
          )}
        </Section>}
        {mine && priv.length > 0 && <Section title={t("profile.privatePlaylists")}>{grid(priv)}</Section>}
      </div>
      {follows && uid && <FollowsDialog id={uid} name={name} start={follows} counts={[stats[1][1], stats[2][1]]} onClose={() => setFollows(undefined)} />}
      {editing && <ProfileSheet profile={profile} lists={pub} hue={hue} stats={stats} badges={badges} ns={ns} onClose={() => setEditing(false)} />}
    </div>
  );
}
// The top of a profile: banner, picture and status, name and badges, then the cards. The page and Edit Profile's
// live preview both draw it; mine adds the edit buttons, which the preview leaves out.
// The Beat frame: 48 bars round the picture, each with its own tempo and start so they never move as one.
const BEAT = Array.from({ length: 48 }, (_, i) => [i * 7.5, .38 + ((i * 37) % 29) / 40, -((i * 53) % 41) / 30]);
function Beat() {
  const id = useId();
  return <svg className="profile-beat" viewBox="0 0 100 100" aria-hidden>
    <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--profile-tone)" /><stop offset="1" stopColor="var(--profile-tone2)" /></linearGradient></defs>
    <g fill={`url(#${id})`}>{BEAT.map(([a, d, w]) => <g key={a} transform={`rotate(${a} 50 50)`}><rect x="49.1" y="1.5" width="1.8" height="10" rx=".9" style={{ "--d": `${d}s`, "--w": `${w}s` } as CSSProperties} /></g>)}</g>
  </svg>;
}
// Their local time, kept current to the minute.
function LocalTime({ tz }: { tz: string }) {
  const lang = useLang();
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 3e4); return () => clearInterval(timer); }, []);
  try { return <>{fmtTime(new Date(), { hour: "numeric", minute: "2-digit", timeZone: tz }, lang)}</>; } catch { return null; }
}
function ProfileFace({ profile, stats, badges, mine, onEdit, actions, now, pinned, mutual, onCounts }: { profile: Profile; stats: [string, number][]; badges: Badge[]; mine?: boolean; mutual?: string; onEdit?: () => void; onCounts?: (which: "followers" | "following") => void; actions?: ReactNode; now?: ReactNode; pinned?: ReactNode }) {
  const t = useT(), lang = useLang();
  const song = profile.song, { data: songHue } = useAsync(() => { const src = song && art(song.thumb, 120); return src ? hueOf(src) : Promise.resolve(undefined); }, [song?.thumb]);
  const [crop, setCrop] = useState<Crop>(), cropPicture = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => setProfile({ avatar }) }), cropBanner = (image: Blob) => setCrop({ image, wide: 3, size: 960, use: (banner) => setProfile({ banner }) });
  const picture = useRef<HTMLInputElement>(null), choosePicture = () => pickImage(picture.current, cropPicture);
  const banner = useRef<HTMLInputElement>(null), chooseBanner = () => pickImage(banner.current, cropBanner);
  const snap = profile.snap, [statusing, setStatusing] = useState(false);
  const hide = (w: string, name: string): ProfileCard[3] => mine && [t("profile.hideWidget", { name }), () => setProfile({ widgets: profile.widgets?.filter((x) => x !== w) })];
  const flair = (profile.flair ?? []).filter((f) => FLAIR[f] && snap?.earned.includes(f));
  const safeProfileBanner = safeBanner(profile.banner), safeInk = safeColor(profile.ink, true);
  return <>
    {/* The banner: your picture, or your theme's two colours, fading into the page. */}
    <div className="profile-banner group/banner" style={safeProfileBanner ? { backgroundImage: `url("${safeProfileBanner}")` } : undefined}>
      {mine && <>
        <button onClick={() => (profile.banner ? popup([{ text: t("profile.chooseBanner"), icon: ImagePlus, action: chooseBanner }, { text: t("profile.removeBanner"), icon: ImageOff, action: () => setProfile({ banner: undefined }) }]) : chooseBanner())} className="profile-banner-edit"><ImagePlus size={15} />{profile.banner ? t("profile.changeBanner") : t("profile.addBanner")}</button>
        <input ref={banner} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && cropBanner(e.target.files[0]), (e.target.value = ""))} />
        {crop && <Cropper {...crop} onClose={() => setCrop(undefined)} />}
      </>}
    </div>
    <header className="profile-mast">
      <div className="profile-avatar" data-frame={profile.frame || undefined}>
        {profile.frame === "wave" && <Beat />}
        {mine ? <>
          {/* Yours: hover shows it's changeable, as in Account. */}
          <button onClick={() => (profile.avatar ? popup([{ text: t("profile.choosePicture"), icon: ImagePlus, action: choosePicture }, { text: t("profile.removePicture"), icon: ImageOff, action: () => warn(t("profile.removePictureAsk"), t("profile.remove"), () => setProfile({ avatar: undefined })) }]) : choosePicture())} aria-label={t("profile.changePicture")} title={t("profile.changePicture")} className="press group/avatar relative rounded-full">
            <Avatar profile={profile} className="profile-portrait" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100"><ImagePlus size={26} /></span>
          </button>
          <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && cropPicture(e.target.files[0]), (e.target.value = ""))} />
        </> : <Avatar profile={profile} className="profile-portrait" />}
        {/* The status bubble, as Discord's: what's on your mind, or for you an invitation to set one. */}
        {(profile.status || (mine && onEdit)) && (mine
          ? <button onClick={() => setStatusing(true)} className={`profile-status ${profile.status ? "" : "profile-status-empty"}`}>{profile.status || <><Plus size={13} />{t("profile.songOfTheDay")}</>}</button>
          : <p className="profile-status">{profile.status}</p>)}
        {statusing && <StatusSheet profile={profile} onClose={() => setStatusing(false)} />}
      </div>
      <div className="profile-identity">
        <div className="profile-namerow">
          <h1 data-font={profile.font || undefined} style={safeInk ? { "--name-ink": safeInk } as CSSProperties : undefined}>{profile.name || t("profile.defaultName")}</h1>
          {/* The profile song, MySpace-style, right by your name: the whole chip plays it (only when asked). */}
          {song && <ProfileTune song={song} hue={songHue} />}
        </div>
        <div className="profile-line">
          {profile.handle && <span className="profile-handle"><i>@</i>{profile.handle}</span>}
          {profile.pronouns && <span className="profile-pronouns">{profile.pronouns}</span>}
          <span>{onCounts ? <button onClick={() => onCounts("followers")} className="profile-count"><b>{fmtNumber(stats[1][1], undefined, lang)}</b> {tcWord("follower", stats[1][1], lang)}</button> : <><b>{fmtNumber(stats[1][1], undefined, lang)}</b> {tcWord("follower", stats[1][1], lang)}</>}</span>
          {profile.place && <span className="profile-place"><MapPin size={13} />{profile.place}{profile.tz && <> · <LocalTime tz={profile.tz} /></>}</span>}
          {profile.since && <span>{t("profile.joinedDate", { date: fmtDate(profile.since, { month: "short", year: "numeric" }, lang) })}</span>}
        </div>
        {/* Badges and the flair you chose, on a row of their own under the facts. */}
        {badges.length + flair.length > 0 && <ul className="profile-badges">
            {badges.map(([label, why, Icon]) => <li key={label} title={`${label}: ${why}`}><Icon size={13} strokeWidth={2.25} /><span>{label}</span></li>)}
            {flair.map((f) => { const [, whyKey, Icon] = FLAIR[f]; return <li key={f} className="profile-flair" title={f === "fan" && snap?.fan ? t("profile.flair.fanOf", { artist: snap.fan }) : t(whyKey)}><Icon size={13} strokeWidth={2.25} /><span>{flairName(f, snap, t)}</span></li>; })}
        </ul>}
        {mutual && <p className="profile-mutual">{mutual}</p>}
        {actions && <div className="profile-actions">{actions}</div>}
      </div>
    </header>
    {/* Two columns, each card dropped into the shorter one by a rough height, so the tops line up and nothing overlaps. */}
    <ProfileCards order={profile.order} onOrder={mine ? (order) => setProfile({ order }) : undefined} list={[
      ["about", <section key="about" className="profile-card profile-about">
        <h2>{t("profile.aboutMe")}</h2>
        {mine ? <BioField bio={profile.bio} /> : profile.bio ? <p className="profile-bio">{richBio(profile.bio)}</p> : <p className="profile-bio text-muted">{t("profile.noBioYet")}</p>}
        <dl className="profile-stats">{stats.map(([label, n], i) => <div key={label} className={i && onCounts ? "profile-count relative" : undefined}>{i > 0 && onCounts && <button onClick={() => onCounts(i === 1 ? "followers" : "following")} aria-label={`${fmtNumber(n, undefined, lang)} ${label}`} className="hit" />}<dt>{label}</dt><dd>{fmtNumber(n, undefined, lang)}</dd></div>)}</dl>
        {profile.since && <p className="profile-since"><CalendarDays size={14} />{t("profile.memberSince", { date: fmtDate(profile.since, { month: "short", year: "numeric" }, lang) })}</p>}
      </section>, 220],
      !!pinned && ["pinned", pinned, 280, mine && [t("profile.unpinAll"), () => setProfile({ pinned: [] })]],
      !!now && ["now", now, 140],
      /* Widgets, like Liner's modules: in the order you switched them on. */
      ...(snap ? profile.widgets ?? [] : []).map((w): ProfileCard | false | null => !snap ? null : w === "stats" ? snap.songs > 0 && [w, <ClockCard key={w} snap={snap} />, 260, hide(w, t("profile.widget.stats"))]
        : w === "top" && snap.top.length ? [w,
        <section key={w} className="profile-card">
          <h2>{t("profile.topArtistsHeading")}</h2>
          <ol className="profile-top">{snap.top.map((a, i) => <li key={a.name}><button onClick={() => a.id && open({ name: "artist", id: a.id, by: a.name })} title={a.name}><ArtistPic a={a} /><b>{i + 1}</b><span>{a.name}</span></button></li>)}</ol>
        </section>, 250, hide(w, t("profile.widget.top"))] : w === "repeat" && snap.repeat.length ? [w,
        <section key={w} className="profile-card">
          <h2>{t("profile.onRepeatHeading")}</h2>
          <ol className="profile-repeat">{snap.repeat.map((trk, i) => <li key={trk.id}><button onClick={() => play(snap.repeat, i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(trk))}><b>{i + 1}</b><span className="profile-repeat-art"><img src={art(trk.thumb, i ? 80 : 160)} alt="" /><Play size={i ? 14 : 18} className="fill-current" /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold"><SongName t={trk} /></span><span className="block truncate text-[13px] text-muted"><Artists list={trk.artists} /></span></span></button></li>)}</ol>
        </section>, 90 + 52 * snap.repeat.length, hide(w, t("profile.widget.repeat"))] : w === "recent" && snap.recent?.length ? [w,
        <section key={w} className="profile-card">
          <h2>{t("profile.recentlyPlayedHeading")}</h2>
          <ol className="profile-repeat profile-recent">{snap.recent.map(({ t: trk, at }, i, all) => <li key={trk.id}><button onClick={() => play(all.map((r) => r.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(trk))}><span className="profile-repeat-art"><img src={art(trk.thumb, 80)} alt="" /><Play size={14} className="fill-current" /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold"><SongName t={trk} /></span><span className="block truncate text-[13px] text-muted"><Artists list={trk.artists} /></span></span><time className="text-[12px] text-muted tabular-nums">{ago(at)}</time></button></li>)}</ol>
        </section>, 70 + 50 * snap.recent.length, hide(w, t("profile.widget.recent"))] : null),
      /* Yours with no widgets yet: Discord's nudge to show off a bit more. */
      mine && !!onEdit && !profile.widgets?.length && ["nudge",
        <button key="nudge" onClick={onEdit} className="profile-card profile-song-empty profile-nudge">
          <span className="profile-nudge-art" aria-hidden="true"><i /><i /><i /></span>
          <span className="font-semibold text-ink">{t("profile.nudgeTitle")}</span>
          <span className="text-sm text-muted">{t("profile.nudgeSub")}</span>
        </button>, 130],
    ]} />
  </>;
}
// A card can carry a way to hide it, offered on right-click (a song or artist inside keeps its own menu).
type ProfileCard = [string, ReactNode, number, ([string, () => void] | false)?];
// Yours can be dragged into a new order: the card lifts and follows the pointer, a dashed outline holds the slot it
// would land in, and the others slide aside (FLIP), as Home's cards do. order: the keys as you last left them.
function ProfileCards({ list, order, onOrder }: { list: (false | null | undefined | 0 | ProfileCard)[]; order?: string[]; onOrder?: (order: string[]) => void }) {
  const cards = list.filter((c): c is ProfileCard => !!c), rank = (k: string, i: number) => { const n = order?.indexOf(k) ?? -1; return n < 0 ? 1e3 + i : n; };
  const [drag, setDrag] = useState<{ k: string; keys: string[]; x: number; y: number; w: number; h: number }>();
  const box = useRef<HTMLDivElement>(null), moved = useRef(false), flipFrom = useRef<Map<string, DOMRect>>(undefined);
  const sorted = drag ? drag.keys.flatMap((k) => cards.filter((c) => c[0] === k)) : cards.map((c, i) => [c, rank(c[0], i)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c);
  // The lifted card's slide home starts from where it hangs, not from its outline.
  const snap = (home?: boolean) => (flipFrom.current = new Map([...box.current!.querySelectorAll("[data-card]")].map((el) => [el.getAttribute("data-card")!, (home && el.querySelector(".profile-slot") && box.current!.querySelector(".profile-lift") || el).getBoundingClientRect()])));
  useLayoutEffect(() => {
    const m = flipFrom.current;
    flipFrom.current = undefined;
    box.current?.querySelectorAll("[data-card]").forEach((el) => { const r = m?.get(el.getAttribute("data-card")!), n = el.getBoundingClientRect(), dx = r ? r.left - n.left : 0, dy = r ? r.top - n.top : 0; if (dx || dy) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { id: "flip", duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }); });
  });
  const grab = (k: string) => (e: React.PointerEvent<HTMLElement>) => {
    moved.current = false;
    if (e.button || e.pointerType === "touch" || (e.target as Element).closest("input, textarea, [contenteditable]")) return; // a finger scrolls
    const r = e.currentTarget.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, dx = x0 - r.left, dy = y0 - r.top;
    let keys = sorted.map((c) => c[0]), last: string | null | undefined;
    // Placed against the cards' box, which holds absolutely placed things (its container query contains it).
    const go = (ev: PointerEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moved.current = true;
      document.documentElement.classList.add("dragging");
      const b = box.current!.getBoundingClientRect(), still = (n: Element) => !n.getAnimations().some((a) => a.id === "flip"); // a card still sliding aside doesn't count yet
      const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n.hasAttribute("data-card") && still(n))?.getAttribute("data-card");
      // One swap per card you move onto: after it, the pointer has to leave that card first, or the two trade places back and forth.
      if (over !== last && (last = over) && over !== k) { const to = keys.indexOf(over), from = keys.indexOf(k); keys = keys.filter((x) => x !== k); keys.splice(from < to ? keys.indexOf(over) + 1 : keys.indexOf(over), 0, k); snap(); }
      setDrag({ k, keys, x: ev.clientX - b.left - dx, y: ev.clientY - b.top - dy, w: r.width, h: r.height });
    };
    const end = () => {
      removeEventListener("pointermove", go), removeEventListener("pointerup", end), removeEventListener("pointercancel", end);
      if (!moved.current) return;
      document.documentElement.classList.remove("dragging");
      snap(true), setDrag(undefined), onOrder?.(keys);
    };
    addEventListener("pointermove", go), addEventListener("pointerup", end), addEventListener("pointercancel", end);
  };
  const cols: ReactNode[][] = [[], []], h = [0, 0];
  sorted.forEach(([key, node, height, hide], i) => {
    const k = h[1] < h[0] ? 1 : 0, lifted = drag?.k === key;
    h[k] += height + 14;
    cols[k].push(<div key={key} data-card={key} style={{ order: i }} onPointerDown={onOrder && grab(key)} onClickCapture={(e) => moved.current && (e.stopPropagation(), (moved.current = false))} onContextMenu={hide ? (e) => void (!e.defaultPrevented && (e.preventDefault(), popup([{ text: hide[0], icon: EyeOff, action: hide[1] }]))) : undefined}>
      {lifted ? <div className="profile-slot" style={{ height: drag.h }} /> : node}
    </div>);
  });
  // The lifted card sits outside the columns, so the cards sliding aside never carry it or paint over it.
  const held = drag && cards.find((c) => c[0] === drag.k)?.[1];
  return <div ref={box} className="profile-cards"><div className="profile-grid">{cols.map((c, i) => <div key={i} className="profile-col">{c}</div>)}</div>{held && <div className="profile-lift" style={{ left: drag.x, top: drag.y, width: drag.w }}>{held}</div>}</div>;
}
// Listening Clock: a day as 24 bars, the busiest hour lit in your theme, with this week's hours above.
function ClockCard({ snap }: { snap: Snap }) {
  const t = useT(), lang = useLang();
  const peak = snap.hours.indexOf(Math.max(...snap.hours)), when = t(peak >= 22 || peak < 4 ? "profile.whenAfterDark" : peak < 9 ? "profile.whenMorning" : peak < 17 ? "profile.whenDaytime" : "profile.whenEvening");
  const hour = (h: number) => fmtTime(new Date(2000, 0, 1, h), { hour: "numeric" }, lang);
  return (
    <section className="profile-card profile-clock">
      <h2>{t("profile.listeningClockHeading")}</h2>
      <dl className="profile-stats !mt-0 !border-0 !pt-0">
        <div><dt>{t("profile.thisWeek")}</dt><dd>{snap.week >= 60 ? t("profile.hoursShort", { n: fmtNumber(Math.round(snap.week / 6) / 10, undefined, lang) }) : t("profile.minutesShort", { n: fmtNumber(snap.week, undefined, lang) })}</dd></div>
        <div><dt>{t("profile.songs90Days")}</dt><dd>{fmtNumber(snap.songs, undefined, lang)}</dd></div>
        <div><dt>{t("profile.artists")}</dt><dd>{fmtNumber(snap.artists, undefined, lang)}</dd></div>
      </dl>
      <div className="profile-bars" role="img" aria-label={t("profile.listensMostAria", { when, hour: hour(peak) })}>{snap.hours.map((v, h) => <i key={h} data-peak={h === peak || undefined} style={{ height: `${Math.max(6, v)}%` }} />)}</div>
      <p className="profile-bars-axis" aria-hidden="true"><span>{hour(0)}</span><span>{hour(6)}</span><span>{hour(12)}</span><span>{hour(18)}</span></p>
      <p className="mt-2 text-[13px] text-muted">{t("profile.mostlyAround", { when, hour: hour(peak) })}</p>
    </section>
  );
}
// An artist's photo when YouTube Music has one, else the cover of their song you play most.
function ArtistPic({ a }: { a: Snap["top"][number] }) {
  const { data: p } = useAsync(() => (a.id?.startsWith("UC") ? loadArtist(a.id, a.name).page : Promise.resolve(undefined)), [a.id]);
  const src = p?.banner ? art(p.banner, 160) : a.thumb && art(a.thumb, 160);
  return src ? <img src={src} alt="" /> : <span className="profile-top-none" />;
}
// The profile song in a rounded box as tall as your name: cover, title and artist, tinted by the cover. Click to
// play or pause; the cover shows an EQ while it plays. It reads the player itself, so ticks don't redraw the page.
function ProfileTune({ song, hue }: { song: Track; hue?: string }) {
  const t = useT();
  const on = useStore((s) => s.queue[s.index]?.id === song.id), paused = usePaused(), spin = on && !paused;
  return <button onClick={() => (on ? toggle() : play([song], 0))} onContextMenu={(e) => (e.preventDefault(), trackMenu(song))} aria-label={spin ? t("nonstop.pauseName", { name: song.title }) : t("nonstop.playName", { name: song.title })} title={t("profile.profileSong")} data-on={spin || undefined} className="profile-tune" style={hue ? { "--song-tone": hue } as CSSProperties : undefined}>
    {/* A record with the cover as its label, always turning; the label shows Play, or the EQ while it plays. */}
    <span className="profile-disc"><i><img src={art(song.thumb, 160)} alt="" /></i><span>{spin ? <Eq paused={false} /> : <Play size={14} className="fill-current" />}</span></span>
    <span className="min-w-0"><b className="block truncate"><SongName t={song} /></b><span className="block truncate"><Artists list={song.artists} /></span></span>
  </button>;
}
// Listening Now: the song playing, with the EQ moving. Yours reads the player in its own component, so its ticks don't redraw the page.
const NowCard = ({ t: trk, paused }: { t: Track; paused: boolean }) => {
  const t = useT();
  return <section className="profile-card profile-now" onContextMenu={(e) => (e.preventDefault(), trackMenu(trk))}>
    <h2>{t("profile.listeningNow")}<Eq paused={paused} /></h2>
    <div className="flex items-center gap-3">
      <img src={art(trk.thumb, 120)} alt="" className="size-12 shrink-0 rounded-md bg-disc object-cover" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold"><SongName t={trk} /></div>
        <div className="truncate text-sm text-muted"><Artists list={trk.artists} /></div>
      </div>
    </div>
  </section>;
};
function MyNow() {
  const t = useStore((s) => s.queue[s.index]), paused = usePaused();
  return t && !paused ? <NowCard t={t} paused={paused} /> : null;
}
// Set Status, as Discord's: its own little sheet with your picture and the bubble changing as you type, so it
// doesn't send you scrolling through Edit Profile. One tap fills in what's playing.
// Your own bio edits in place: click the prompt (or the pencil once there's a bio) and it becomes a box right there. Enter or clicking away saves, Esc backs out.
function BioField({ bio }: { bio?: string }) {
  const t = useT();
  const [on, setOn] = useState(false), [text, setText] = useState(""), openEdit = () => (setText(bio ?? ""), setOn(true));
  if (!on) return bio ? <div className="profile-bio-view"><p className="profile-bio">{richBio(bio)}</p><button onClick={openEdit} aria-label={t("profile.editBio")} title={t("profile.editBio")}><Pencil size={14} /></button></div> : <button onClick={openEdit} className="profile-bio text-left text-muted hover:text-ink">{t("profile.bioPrompt")}</button>;
  const done = (keep: boolean) => (setOn(false), keep && text.trim() !== (bio ?? "") && setProfile({ bio: text.trim() || undefined }));
  return <div className="profile-bio-edit"><textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === "Escape") (e.stopPropagation(), done(false)); else if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), done(true)); }} maxLength={190} rows={3} placeholder={t("profile.bioPlaceholder")} aria-label={t("profile.bio")} className="profile-bio" /><span>{t("profile.bioCountHint", { count: text.length })}</span></div>;
}
function StatusSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState(profile.status ?? ""), trk = useStore((s) => s.queue[s.index]);
  const save = (status = text.trim()) => (setProfile({ status: status || undefined }), onClose());
  return <Modal label={t("profile.setStatusTitle")} onClose={onClose} className="w-[420px] p-6">
    <h2 className="text-[19px] font-bold tracking-[-0.01em]">{t("profile.setStatusTitle")}</h2>
    <div className="status-preview"><Avatar profile={profile} className="size-16 rounded-full" /><p className={`profile-status ${text.trim() ? "" : "profile-status-empty"}`}>{text.trim() || t("profile.songOfTheDay")}</p></div>
    <form onSubmit={(e) => (e.preventDefault(), save())}>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder={t("profile.statusPlaceholder")} aria-label={t("profile.status")} autoComplete="off" className="h-11 w-full rounded-xl bg-ink/[0.07] px-4 text-[14px] outline-none ring-accent focus:ring-2" />
      {trk && <button type="button" onClick={() => setText(`🎧 ${trk.title} – ${trk.artists.map((a) => a.name).join(", ")}`.slice(0, 60))} className="press mt-2 flex max-w-full items-center gap-2 rounded-full bg-ink/[0.06] py-1 pr-3 pl-1 text-[12px] font-medium text-muted hover:text-ink"><img src={art(trk.thumb, 60)} alt="" className="size-5 rounded-full object-cover" /><span className="truncate">{t("profile.useWhatsPlaying", { title: trk.title })}</span></button>}
      <div className="mt-6 flex justify-end gap-2">
        {profile.status && <button type="button" onClick={() => save("")} className="press mr-auto rounded-full px-4 py-2 text-[13px] font-semibold text-muted hover:text-ink">{t("profile.clearStatus")}</button>}
        <button type="button" onClick={onClose} className="press rounded-full bg-ink/[0.07] px-5 py-2 text-[13px] font-semibold hover:bg-ink/[0.12]">{t("common.cancel")}</button>
        <button className="press rounded-full bg-accent px-5 py-2 text-[13px] font-semibold text-paper">{t("profile.save")}</button>
      </div>
    </form>
  </Modal>;
}
// In-app HSV + hex colour picker (native <input type="color"> is unreliable inside WKWebView).
function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const t = useT();
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value));
  const [hexText, setHexText] = useState(value);
  useEffect(() => {
    setHexText(value);
    if (HEX.test(value) && value.toLowerCase() !== hsvToHex(hsv[0], hsv[1], hsv[2])) {
      const next = hexToHsv(value);
      setHsv(([oldH]) => [next[1] === 0 ? oldH : next[0], next[1], next[2]]);
    }
  }, [value]);
  const commit = (h: number, s: number, v: number) => {
    setHsv([h, s, v]);
    const hex = hsvToHex(h, s, v);
    setHexText(hex);
    onChange(hex);
  };
  const dragSV = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const v = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height));
    commit(hsv[0], s, v);
  };
  const dragHue = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const h = Math.min(359.9, Math.max(0, ((e.clientX - r.left) / r.width) * 360));
    commit(h, hsv[1], hsv[2]);
  };
  const pureHue = hsvToHex(hsv[0], 1, 1);
  return (
    <div className="pe-picker">
      <div
        role="slider"
        aria-label={t("profile.saturationBrightness")}
        className="pe-sv"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pureHue})` }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragSV(e); }}
        onPointerMove={(e) => e.buttons === 1 && dragSV(e)}
      >
        <span className="pe-thumb" style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`, background: hsvToHex(hsv[0], hsv[1], hsv[2]) }} />
      </div>
      <div
        role="slider"
        aria-label={t("profile.hue")}
        className="pe-hue"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragHue(e); }}
        onPointerMove={(e) => e.buttons === 1 && dragHue(e)}
      >
        <span className="pe-thumb" style={{ left: `${(hsv[0] / 360) * 100}%`, top: "50%", background: pureHue }} />
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <span className="size-6 shrink-0 rounded-md ring-1 ring-ink/15" style={{ background: value }} />
        <input
          value={hexText}
          onChange={(e) => {
            const raw = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
            setHexText(raw.slice(0, 7));
            if (HEX.test(raw)) onChange(raw.toLowerCase());
          }}
          maxLength={7}
          spellCheck={false}
          aria-label={t("profile.hexColor")}
          className="h-7 min-w-0 flex-1 rounded-md bg-ink/[0.06] px-2 font-mono text-[12px] outline-none focus:ring-1 focus:ring-accent"
        />
      </div>
    </div>
  );
}
// Edit Profile, as Discord's: every choice down the left, and on the right your page as everyone will see it,
// changing as you go. Nothing is saved until Save.
function ProfileSheet({ profile, lists, hue, stats, badges, ns, onClose }: { profile: Profile; lists: { id: string; name: string }[]; hue?: string; stats: [string, number][]; badges: Badge[]; ns: boolean; onClose: () => void }) {
  const t = useT();
  const [edit, setEdit] = useState({ name: profile.name, handle: profile.handle ?? "", pronouns: profile.pronouns ?? "", place: profile.place ?? "", status: profile.status ?? "", bio: profile.bio ?? "", avatar: profile.avatar, banner: profile.banner, colors: profile.colors, song: profile.song, font: profile.font ?? "", ink: profile.ink, frame: profile.frame ?? "", widgets: profile.widgets ?? [], flair: profile.flair ?? [], pinned: (profile.pinned ?? []).filter((k) => lists.some((l) => l.id === k)) });
  const [customTheme, setCustomTheme] = useState<0 | 1 | false>(false);
  const [customInkOpen, setCustomInkOpen] = useState(false);
  const set = (p: Partial<typeof edit>) => setEdit((e) => ({ ...e, ...p }));
  const { data: snap } = useAsync(() => snapOf(), []);
  const picture = useRef<HTMLInputElement>(null), banner = useRef<HTMLInputElement>(null);
  const handleChanged = edit.handle !== (profile.handle ?? ""), free = useFree(handleChanged ? edit.handle : "");
  const bad = handleChanged && (edit.handle.length < 3 || free === false);
  const [busy, setBusy] = useState(false), rudeField = [edit.name, edit.handle, edit.bio, edit.status, edit.pronouns, edit.place].some(rude);
  const [crop, setCrop] = useState<Crop>(), picked = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => set({ avatar }) }), pickedBanner = (image: Blob) => setCrop({ image, wide: 3, size: 960, use: (banner) => set({ banner }) });
  const showing = !!(edit.widgets.length || edit.flair.length);
  const next: Profile = { ...profile, name: edit.name.trim() || profile.name, handle: edit.handle || profile.handle, pronouns: edit.pronouns.trim() || undefined, place: edit.place.trim() || undefined, tz: edit.place.trim() ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined, status: edit.status.trim() || undefined, bio: edit.bio.trim() || undefined, avatar: edit.avatar, banner: edit.banner, colors: edit.colors, song: edit.song, font: edit.font || undefined, ink: edit.ink, frame: edit.frame || undefined, widgets: edit.widgets.length ? edit.widgets : undefined, flair: edit.flair.length ? edit.flair : undefined, pinned: edit.pinned.length ? edit.pinned : undefined, snap: showing ? (snap ?? profile.snap) : undefined };
  const save = () => {
    if (bad || busy || (handleChanged && free === undefined)) return;
    const { handle: _, ...rest } = next;
    setProfile(rest);
    if (!handleChanged) return onClose();
    setBusy(true);
    void claimHandle(edit.handle).then(() => {
      if (profile.handle) {
        const prev = `@${profile.handle.toLowerCase()}`;
        useStore.setState((s) => ({
          stack: s.stack.map((v, i) => (i === s.stack.length - 1 && v.name === "profile" && v.id.toLowerCase() === prev ? { ...v, id: `@${edit.handle}` } : v)),
        }));
      }
      onClose();
    }, report).finally(() => setBusy(false));
  };
  const tone = edit.colors?.[0] ?? hue ?? "var(--color-accent)", tone2 = edit.colors?.[1] ?? tone;
  const setColor = (i: 0 | 1, c: string) => setEdit((e) => { const base = safeColor(hue) ?? "#e8480c"; const pair: [string, string] = [...(e.colors ?? [base, "#f5a623"])] as [string, string]; pair[i] = c; return { ...e, colors: pair }; });
  const toggle = (k: "widgets" | "flair" | "pinned", v: string) => setEdit((e) => ({ ...e, [k]: e[k].includes(v) ? e[k].filter((x) => x !== v) : [...e[k], v] }));
  const previewScene = sceneForTheme(edit.colors, hue);
  const previewBanner = !!safeBanner(edit.banner);
  const matchedTheme = edit.colors ? THEMES.find((thm) => thm.colors[0] === edit.colors![0].toLowerCase() && thm.colors[1] === edit.colors![1].toLowerCase()) : undefined;
  const isCustom = !!edit.colors && !matchedTheme;
  const activeTheme = !edit.colors ? t("profile.theme.auto") : matchedTheme ? t(matchedTheme.key) : t("profile.theme.custom");
  const row = "flex items-center gap-3 px-3.5 focus-within:bg-ink/[0.03]", field = "min-w-0 flex-1 bg-transparent py-2.5 outline-none placeholder:text-muted/60", key = "w-[4.5rem] shrink-0 text-[13px] text-muted";
  return (
    <Modal label={t("profile.editProfileTitle")} onClose={onClose} className="h-[min(820px,100%)] w-[min(1120px,100%)]">
      <div className="flex min-h-0 flex-1" style={{ "--profile-tone": tone, "--profile-tone2": tone2 } as CSSProperties}>
        <div className="pe-side">
          <header className="flex items-center gap-2 px-5 pt-5 pb-3">
            <h2 className="flex-1 text-[22px] font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">{t("profile.editProfileTitle")}</h2>
            <button onClick={onClose} aria-label={t("common.close")} className="press grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.08] hover:bg-ink/[0.14]"><X size={16} /></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            <section className="pe-sec">
              <h3>{t("profile.pictureAndBanner")}</h3>
              <div className="grid grid-cols-[96px_1fr] gap-2.5">
                <button onClick={() => (edit.avatar ? popup([{ text: t("profile.choosePicture"), icon: ImagePlus, action: () => pickImage(picture.current, picked) }, { text: t("profile.removePicture"), icon: ImageOff, action: () => set({ avatar: undefined }) }]) : pickImage(picture.current, picked))} className="pe-tile group/t" aria-label={edit.avatar ? t("profile.changePicture") : t("profile.addPicture")}>
                  <Avatar profile={{ ...profile, avatar: edit.avatar }} className="size-16" />
                  <span className="pe-tile-over"><ImagePlus size={18} /></span>
                </button>
                <button onClick={() => (edit.banner ? popup([{ text: t("profile.chooseBanner"), icon: ImagePlus, action: () => pickImage(banner.current, pickedBanner) }, { text: t("profile.removeBanner"), icon: ImageOff, action: () => set({ banner: undefined }) }]) : pickImage(banner.current, pickedBanner))} className="pe-tile pe-banner group/t" style={safeBanner(edit.banner) ? { backgroundImage: `url("${safeBanner(edit.banner)}")` } : undefined} aria-label={edit.banner ? t("profile.changeBanner") : t("profile.addBanner")}>
                  <span className="pe-tile-over"><ImagePlus size={18} />{edit.banner ? t("profile.changeBanner") : t("profile.addBanner")}</span>
                </button>
              </div>
              <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && picked(e.target.files[0]), (e.target.value = ""))} />
              <input ref={banner} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && pickedBanner(e.target.files[0]), (e.target.value = ""))} />
              {crop && <Cropper {...crop} onClose={() => setCrop(undefined)} />}
            </section>
            <section className="pe-sec">
              <h3 className="justify-between"><span className="inline-flex items-center gap-1.5"><Palette size={14} />{t("profile.theme")}</span><span className="font-medium tracking-normal text-ink/70 normal-case">{activeTheme}</span></h3>
              <p className="pe-hint">{t("profile.themeHint")}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button onClick={() => (set({ colors: undefined }), setCustomTheme(false))} aria-pressed={!edit.colors} className="profile-swatch grid place-items-center text-[10px] font-semibold" style={{ background: hue ?? "var(--color-accent)" }}>{t("profile.theme.auto")}</button>
                {THEMES.map((thm) => <button key={thm.scene} onClick={() => (set({ colors: thm.colors }), setCustomTheme(false))} aria-pressed={edit.colors?.join().toLowerCase() === thm.colors.join()} title={t(thm.key)} aria-label={t(thm.key)} className="profile-swatch" style={{ background: `linear-gradient(135deg, ${thm.colors[0]} 50%, ${thm.colors[1]} 50%)` }} />)}
                <button
                  type="button"
                  onClick={() => setCustomTheme((c) => (c === false ? 0 : false))}
                  aria-expanded={customTheme !== false}
                  aria-pressed={isCustom}
                  title={t("profile.customColorsTitle")}
                  aria-label={t("profile.customThemeColors")}
                  className="profile-swatch"
                  style={{ background: isCustom ? `linear-gradient(135deg, ${tone} 50%, ${tone2} 50%)` : "conic-gradient(from 45deg, #e8480c, #f5a623, #10c48a, #6b47ff, #d91b74, #e8480c)" }}
                />
              </div>
              {customTheme !== false && (
                <div className="mt-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {([0, 1] as const).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setCustomTheme(slot)}
                        className={`press flex items-center justify-center gap-2 rounded-lg py-1.5 text-[12px] font-semibold transition-colors ${customTheme === slot ? "bg-ink/[0.12] text-ink ring-1 ring-ink/15" : "bg-ink/[0.04] text-muted hover:text-ink"}`}
                      >
                        <span className="size-3 rounded-full ring-1 ring-black/25" style={{ background: edit.colors?.[slot] ?? (slot === 0 ? safeColor(hue) ?? "#e8480c" : "#f5a623") }} />
                        <span>{slot === 0 ? t("profile.primary") : t("profile.secondary")}</span>
                      </button>
                    ))}
                  </div>
                  <ColorPicker
                    value={edit.colors?.[customTheme] ?? (customTheme === 0 ? safeColor(hue) ?? "#e8480c" : "#f5a623")}
                    onChange={(c) => setColor(customTheme, c)}
                  />
                </div>
              )}
            </section>
            <section className="pe-sec">
              <h3><CaseSensitive size={15} />{t("profile.nameAndStyle")}</h3>
              <div className="mb-3 divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04] text-[14px]">
                <label className={row}><span className={key}>{t("profile.name")}</span><input value={edit.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} placeholder={t("profile.yourNamePlaceholder")} name="profile-name" autoComplete="off" className={field} /></label>
                <label className={row}>
                  <span className={key}>{t("profile.username")}</span>
                  <span className="-mr-2.5 text-muted">@</span>
                  <input value={edit.handle} onChange={(e) => set({ handle: cleanHandle(e.target.value) })} placeholder={t("profile.usernamePlaceholder")} name="username" autoComplete="off" spellCheck={false} className={field} />
                  {handleChanged && <span className={`shrink-0 text-[12px] ${bad ? "text-tomato-ink" : "text-muted"}`}>{edit.handle.length < 3 ? t("profile.handleShort") : free === false ? t("profile.handleTaken") : free === true ? t("profile.handleAvailable") : free === "error" ? t("profile.handleTrySaving") : t("signin.checking")}</span>}
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">{FONTS.map(([k, labelKey]) => <button key={k} onClick={() => set({ font: k })} aria-pressed={edit.font === k} className="pe-choice"><span className="pe-name" data-font={k || undefined} style={edit.ink ? { "--name-ink": edit.ink } as CSSProperties : undefined}>{(edit.name || profile.name || "Aa").split(" ")[0]}</span><small>{t(labelKey)}</small></button>)}</div>
              {/* The name's colour: plain ink, your theme's, a few bright ones, or your own. */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button onClick={() => (set({ ink: undefined }), setCustomInkOpen(false))} aria-pressed={!edit.ink} aria-label={t("profile.defaultColor")} className="profile-swatch grid place-items-center text-[10px] font-semibold text-paper" style={{ background: "var(--color-ink)" }}>Aa</button>
                {INKS.map((c) => <button key={c} onClick={() => (set({ ink: c }), setCustomInkOpen(false))} aria-pressed={edit.ink === c} aria-label={c === INKS[0] ? t("profile.themeColor") : t("profile.nameColorAria", { color: c })} className="profile-swatch" style={{ background: c }} />)}
                <button
                  type="button"
                  onClick={() => setCustomInkOpen((o) => !o)}
                  aria-expanded={customInkOpen}
                  aria-pressed={!!edit.ink && !INKS.includes(edit.ink)}
                  title={t("profile.customNameColor")}
                  aria-label={t("profile.customNameColor")}
                  className="profile-swatch"
                  style={{ background: edit.ink && !INKS.includes(edit.ink) ? edit.ink : "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}
                />
              </div>
              {customInkOpen && (
                <ColorPicker
                  value={edit.ink?.startsWith("#") ? edit.ink : "#ff5a1f"}
                  onChange={(c) => set({ ink: c })}
                />
              )}
            </section>
            <section className="pe-sec">
              <h3><Sparkle size={14} />{t("profile.pictureFrame")}</h3>
              <div className="grid grid-cols-4 gap-2">{FRAMES.map(([k, labelKey]) => <button key={k} onClick={() => set({ frame: k })} aria-pressed={edit.frame === k} className="pe-choice"><span className="profile-avatar block" data-frame={k || undefined}><Avatar profile={{ ...profile, avatar: edit.avatar }} className="size-10" />{k === "wave" && <Beat />}</span><small>{t(labelKey)}</small></button>)}</div>
            </section>
            <section className="pe-sec">
              <h3><UserRound size={14} />{t("profile.aboutYou")}</h3>
              <div className="divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04] text-[14px]">
                <label className={row}><span className={key}>{t("profile.pronouns")}</span><input value={edit.pronouns} onChange={(e) => set({ pronouns: e.target.value })} maxLength={24} placeholder={t("profile.pronounsPlaceholder")} name="pronouns" autoComplete="off" className={field} /></label>
                <label className={row}><span className={key}>{t("profile.location")}</span><input value={edit.place} onChange={(e) => set({ place: e.target.value })} maxLength={32} placeholder={t("profile.locationPlaceholder")} name="place" autoComplete="address-level2" className={field} /></label>
                <label className={row}><span className={key}>{t("profile.status")}</span><input value={edit.status} onChange={(e) => set({ status: e.target.value })} maxLength={60} placeholder={t("profile.statusPlaceholder")} name="status" autoComplete="off" className={field} /></label>
                <label className="flex items-start gap-3 px-3.5 focus-within:bg-ink/[0.03]">
                  <span className={`${key} py-2.5`}>{t("profile.bio")}</span>
                  <span className="min-w-0 flex-1">
                    <textarea value={edit.bio} onChange={(e) => set({ bio: e.target.value })} onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && save()} maxLength={190} rows={4} placeholder={t("profile.bioPlaceholder")} name="bio" className={`${field} w-full resize-none`} />
                    <span className="block pb-2 text-right text-[11px] text-muted tabular-nums">{edit.bio.length}/190</span>
                  </span>
                </label>
                <div className={row}>
                  <span className={`${key} py-2.5`}>{t("profile.song")}</span>
                  {edit.song ? <>
                    <img src={art(edit.song.thumb, 80)} alt="" className="size-7 shrink-0 rounded bg-disc object-cover" />
                    <span className="min-w-0 flex-1 truncate py-2.5">{edit.song.title}</span>
                    <button onClick={() => set({ song: undefined })} aria-label={t("profile.removeProfileSong")} className="press shrink-0 text-muted hover:text-ink"><X size={15} /></button>
                  </> : <span className="min-w-0 flex-1 py-2.5 text-[13px] text-muted">{t("profile.songHint")}</span>}
                </div>
              </div>
            </section>
            <section className="pe-sec">
              <h3><Sparkles size={14} />{t("profile.flairHeading")}</h3>
              <p className="pe-hint">{t("profile.flairHint")}</p>
              <ul className="flex flex-wrap gap-1.5">{Object.entries(FLAIR).map(([k, [, whyKey, Icon]]) => {
                const earned = !!snap?.earned.includes(k), on = edit.flair.includes(k), why = t(whyKey);
                return <li key={k}><button onClick={() => earned && (on || edit.flair.length < 3) && toggle("flair", k)} disabled={!earned} aria-pressed={on} title={earned ? why : t("profile.flairLocked", { reason: why })} className="pe-flair">{earned ? <Icon size={13} strokeWidth={2.25} /> : <Lock size={12} />}{flairName(k, snap, t)}</button></li>;
              })}</ul>
            </section>
            <section className="pe-sec">
              <h3><Pin size={14} />{t("profile.pinnedPlaylists")}</h3>
              <p className="pe-hint">{lists.length ? t("profile.pinnedHintHasLists") : t("profile.pinnedHintEmpty")}</p>
              {lists.length > 0 && <ul className="flex flex-wrap gap-1.5">{lists.map((l) => { const on = edit.pinned.includes(l.id); return <li key={l.id}><button onClick={() => (on || edit.pinned.length < 3) && toggle("pinned", l.id)} aria-pressed={on} className="pe-flair">{on && <Pin size={12} strokeWidth={2.25} />}{l.name}</button></li>; })}</ul>}
            </section>
            <section className="pe-sec">
              <h3><LayoutGrid size={14} />{t("profile.widgetsHeading")}</h3>
              <p className="pe-hint">{useSettings.getState().history ? t("profile.widgetsHintHistoryOn") : t("profile.widgetsHintHistoryOff")}</p>
              <div className="divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]">{WIDGETS.map(([k, labelKey, aboutKey]) => { const label = t(labelKey); return <div key={k} className="flex items-center gap-3 px-3.5 py-2.5"><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{label}</span><span className="block text-[12px] text-muted">{t(aboutKey)}</span></span><Switch label={label} on={edit.widgets.includes(k)} onChange={() => snap && toggle("widgets", k)} /></div>; })}</div>
            </section>
          </div>
          <footer className="flex items-center justify-end gap-2 border-t border-ink/10 px-5 py-3">
            <button onClick={onClose} className="press rounded-full px-5 py-2 font-semibold hover:bg-ink/[0.06]">{t("common.cancel")}</button>
            {rudeField && <p className="mr-auto text-[12.5px] text-red-400">{t("common.rudeBlocked")}</p>}
            <button onClick={save} disabled={bad || busy || rudeField} className="press rounded-full bg-accent px-6 py-2 font-semibold text-paper disabled:opacity-50">{busy ? t("profile.savingEllipsis") : t("profile.save")}</button>
          </footer>
        </div>
        {/* The live preview: your page as others see it, at this size. */}
        <div className="pe-stage">
          <p className="pe-stage-label">{t("profile.preview")}</p>
          <div className={`profile-page pe-page ${ns ? "ns-page" : ""}`} data-scene={previewScene} data-banner={previewBanner ? "" : undefined} inert>
            <ProfileScene scene={previewScene} />
            <ProfileFace profile={next} stats={stats} badges={badges} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

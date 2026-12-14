// The notch player's sizes (notch.tsx), in points, apart from the window so they can be tested.
// What lib.rs notch_geometry measures: the screen with a camera notch (else the main one) and the notch's size;
// without a notch the height is the menu bar's and the width 0.
export type NotchGeometry = {
  hasNotch: boolean;
  notchWidth: number;
  notchHeight: number;
  screenX: number;
  screenY: number;
  screenWidth: number;
  scale: number;
  leftRoom?: number;
  rightRoom?: number;
};
export type NotchTab = "player" | "lyrics" | "queue";
export const CORNER = 10; // the inverted corners where the shape meets the top bezel on hardware-notch Macs
export const IDLE = 5 * 60_000; // paused this long, it goes away (as the menu bar's song does, startup.ts), unless Settings says otherwise
// Settings → Notch: Canopy-inspired Dynamic Island controls & layout.
// lines: sung lines under the closed notch (0, 1, 2); words: word-by-word highlight; cover: mini art in closed left ear;
// bars: live equaliser colour ("accent" | "brand" | "white" | "off"); open: "hover" | "click"; wait: hover delay (ms);
// tab: default view when opened ("player" | "lyrics" | "queue"); peek: drop song banner on track change;
// glow: ambient artwork glow behind open island; remaining: countdown (-2:14); swipe: two-finger skip; hide: pause timeout (min, -1 never).
export type NotchPrefs = {
  lines: 0 | 1 | 2;
  words: boolean;
  cover: boolean;
  bars: "accent" | "brand" | "white" | "off";
  open: "hover" | "click";
  wait: number;
  tab: NotchTab;
  peek: boolean;
  glow: boolean;
  remaining: boolean;
  swipe: boolean;
  hide: number;
};
export const NOTCH: NotchPrefs = {
  lines: 1,
  words: true,
  cover: true,
  bars: "accent",
  open: "hover",
  wait: 100,
  tab: "player",
  peek: true,
  glow: true,
  remaining: false,
  swipe: true,
  hide: 5,
};
const PILL = 136; // the closed pill's middle width on a screen without a notch
export const CARD = { width: 460, playerHeight: 168, panelHeight: 204 }; // Canopy-inspired compact island (player vs lyrics/queue view)
export const STACK = { width: 300, line: 17, peek: 44 }; // synced lines or song-change banner under the closed notch
// Before the first measure, and off a Mac: a floating pill the menu bar's height.
export const FALLBACK: NotchGeometry = { hasNotch: false, notchWidth: 0, notchHeight: 24, screenX: 0, screenY: 0, screenWidth: 1440, scale: 2, leftRoom: 999, rightRoom: 999 };

// The island's shape & static window frame: band is the notch's (or pill's) height, with icon-safe ears either side.
// Menu bar status icons live beside the hardware notch, so closed ears & closed under-notch width clamp strictly within
// (leftRoom, rightRoom) while expanding to CARD.width when hovered/opened. The native window stays at its open dimensions
// + shadow margin so expanding and switching tabs never resizes the Tauri window.
export function notchFrame(g: NotchGeometry, open: boolean, lines = 0, tab: NotchTab = "player", peek = false) {
  const band = Math.max(g.notchHeight, 24), topGap = g.hasNotch ? 0 : 6;
  const room = g.hasNotch ? Math.min(g.leftRoom ?? 999, g.rightRoom ?? 999) : 999;
  const closedCorner = g.hasNotch ? Math.min(6, Math.max(3, Math.floor(room / 5))) : 0;
  const desiredEar = g.hasNotch ? Math.min(band + 4, 36) : band + 8;
  const safeEar = g.hasNotch ? Math.max(0, Math.floor(room - closedCorner - 4)) : desiredEar;
  const rawEar = Math.min(desiredEar, safeEar);
  const ear = g.hasNotch && rawEar < 20 ? 0 : rawEar;
  const closedWidth = (g.hasNotch ? g.notchWidth : PILL) + 2 * ear;
  const safeCap = g.hasNotch ? Math.max(g.notchWidth, g.notchWidth + 2 * Math.max(0, Math.floor(room - closedCorner - 4))) : STACK.width;
  const fit = (w: number) => Math.max(0, Math.min(w, g.screenWidth - 2 * CORNER - 16));
  const openH = tab === "player" ? CARD.playerHeight : CARD.panelHeight;
  const width = fit(open ? Math.max(closedWidth, CARD.width) : lines || peek ? Math.max(closedWidth, Math.min(STACK.width, safeCap)) : closedWidth);
  const height = band + (open ? openH : peek ? STACK.peek : lines ? lines * STACK.line + 12 : 0);
  const corner = open ? CORNER : closedCorner;
  const padX = g.hasNotch ? CORNER : 24, padY = g.hasNotch ? 12 : 28;
  return {
    topGap,
    band,
    ear,
    corner,
    width,
    height,
    window: {
      width: Math.min(g.screenWidth, fit(Math.max(closedWidth, CARD.width)) + 2 * padX),
      height: topGap + band + Math.max(CARD.playerHeight, CARD.panelHeight) + padY,
    },
  };
}

export type LyricWord = [number, number, string];
export type LyricPiece = { text: string; words?: LyricWord[]; start: number; end: number };

// Breaks a long lyric line into balanced word-boundary pieces (matching mini/menu-bar lyric chunking) so closed
// notch lyrics show cleanly without '...' ellipsis truncation while preserving per-word highlight timing.
export function splitLyricPieces(text: string, words: LyricWord[] | undefined, time: [number, number] | undefined, maxChars: number): LyricPiece[] {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length <= maxChars) {
    return [{ text: trimmed || text, words, start: words?.[0]?.[0] ?? time?.[0] ?? 0, end: words?.at(-1)?.[1] ?? time?.[1] ?? 0 }];
  }
  const size = trimmed.length / Math.ceil(trimmed.length / maxChars);
  if (words?.length) {
    const groups: { tuples: LyricWord[]; raw: string; clean: string }[] = [];
    let buf: LyricWord[] = [];
    for (const tuple of words) {
      buf.push(tuple);
      if (/\s$/.test(tuple[2])) {
        const raw = buf.map((t) => t[2]).join("");
        groups.push({ tuples: buf, raw, clean: raw.trimEnd() });
        buf = [];
      }
    }
    if (buf.length) {
      const raw = buf.map((t) => t[2]).join("");
      groups.push({ tuples: buf, raw, clean: raw.trimEnd() });
    }
    const pieces: LyricPiece[] = [];
    let cur: typeof groups = [];
    let curLen = 0;
    const flush = () => {
      if (!cur.length) return;
      const flat = cur.flatMap((g) => g.tuples).map((t, idx, arr) => (idx === arr.length - 1 ? ([t[0], t[1], t[2].trimEnd()] as LyricWord) : t));
      const pieceText = flat.map((t) => t[2]).join("").trim();
      pieces.push({ text: pieceText, words: flat, start: flat[0][0], end: flat.at(-1)![1] });
      cur = [];
      curLen = 0;
    };
    for (const g of groups) {
      const addLen = cur.length ? 1 + g.clean.length : g.clean.length;
      if (cur.length && (curLen + addLen > maxChars || curLen >= size)) flush();
      cur.push(g);
      curLen = cur.map((x) => x.raw).join("").trimEnd().length;
    }
    flush();
    if (pieces.length) return pieces;
  }
  const rawWords = trimmed.split(/\s+/);
  const parts = [""];
  for (const w of rawWords) {
    const p = parts.at(-1)!;
    if (p && (p.length + 1 + w.length > maxChars || p.length >= size)) parts.push(w);
    else parts[parts.length - 1] = p ? `${p} ${w}` : w;
  }
  const lineStart = time?.[0] ?? 0, lineEnd = Math.max(lineStart + 0.1, time?.[1] ?? lineStart + 4);
  const total = parts.reduce((n, p) => n + p.length, 0) || 1;
  let passed = 0;
  return parts.map((p) => {
    const start = lineStart + ((lineEnd - lineStart) * passed) / total;
    passed += p.length;
    const end = lineStart + ((lineEnd - lineStart) * passed) / total;
    return { text: p, start, end };
  });
}

export function pieceIndex(pieces: LyricPiece[], heard: number): number {
  let at = 0;
  for (let i = 1; i < pieces.length; i++) {
    if (pieces[i].start <= heard) at = i;
    else break;
  }
  return at;
}

export function chunkNear(
  near: { at: number; lines: string[]; words: (LyricWord[] | undefined)[]; times?: ([number, number] | undefined)[] },
  heard: number,
  maxChars: number,
) {
  const prev = splitLyricPieces(near.lines[0] ?? "", near.words[0], near.times?.[0], maxChars);
  const cur = splitLyricPieces(near.lines[1] ?? "", near.words[1], near.times?.[1], maxChars);
  const next = splitLyricPieces(near.lines[2] ?? "", near.words[2], near.times?.[2], maxChars);
  const ci = pieceIndex(cur, heard);
  const s0 = ci > 0 ? { key: `${near.at}:${ci - 1}`, piece: cur[ci - 1] } : { key: `${near.at - 1}:end`, piece: prev.at(-1)! };
  const s1 = { key: `${near.at}:${ci}`, piece: cur[ci] };
  const s2 = ci + 1 < cur.length ? { key: `${near.at}:${ci + 1}`, piece: cur[ci + 1] } : { key: `${near.at + 1}:0`, piece: next[0] };
  return {
    keys: [s0.key, s1.key, s2.key],
    lines: [s0.piece.text, s1.piece.text, s2.piece.text],
    words: [s0.piece.words, s1.piece.words, s2.piece.words] as (LyricWord[] | undefined)[],
    pieceAt: ci,
  };
}

// Shows while a song plays (or loads), and for idle ms after it's paused. A song restored at launch shows until it's first
// played, whatever the wait, so it's there to hover and play.
export const notchShows = (hasTrack: boolean, paused: boolean, pausedAt: number | undefined, now: number, idle = IDLE, fresh = false) => hasTrack && (!paused || fresh || (pausedAt !== undefined && now - pausedAt < idle));

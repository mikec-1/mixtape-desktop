// Deterministic blob avatars generated from a user's @handle (Mixtape §16).
// Same handle always produces the same vibrant layered colour-blob SVG, cached as a data URL.

const PALETTES: [string, string, string, string][] = [
  ["#ff5722", "#ffb74d", "#ff1744", "#210b12"], // tangerine / coral
  ["#ff3b6b", "#ff9e80", "#8e24aa", "#1c0918"], // bubblegum / berry
  ["#6c5ce7", "#00cec9", "#fd79a8", "#120e24"], // lilac / mint
  ["#00b894", "#55efc4", "#0984e3", "#071f1c"], // seafoam / sky
  ["#f9a825", "#ff7043", "#ec407a", "#211508"], // butter / flame
  ["#2979ff", "#00e5ff", "#7c4dff", "#081426"], // electric sky
  ["#e040fb", "#ff4081", "#ffd740", "#1e0924"], // orchid / gold
  ["#ff6d00", "#ffd600", "#00e676", "#1e1606"], // citrus / lime
];

const cache = new Map<string, string>();

// FNV-1a 32-bit hash + Mulberry32 PRNG so every @handle maps to a stable, distinct blob.
function seeded(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function blobAvatar(seed: string): string {
  const key = seed.trim().replace(/^@/, "").toLowerCase() || "mixtape";
  const hit = cache.get(key);
  if (hit) return hit;

  const rand = seeded(key);
  const [c1, c2, c3, bg] = PALETTES[Math.floor(rand() * PALETTES.length)];
  const r1 = 36 + rand() * 20, x1 = 18 + rand() * 34, y1 = 18 + rand() * 34;
  const r2 = 34 + rand() * 22, x2 = 48 + rand() * 34, y2 = 42 + rand() * 36;
  const r3 = 28 + rand() * 18, x3 = 24 + rand() * 52, y3 = 52 + rand() * 32;
  const rot = Math.round(rand() * 360);

  // The Modern radio covers sample their glow on a grid. Keep the marks upright as the blob rotates.
  const angle = rot * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const cells = 48, bars: string[] = [];
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = (col + .5) * 100 / cells - 50, y = (row + .5) * 100 / cells - 50;
      const u = 50 + x * cos + y * sin, v = 50 - x * sin + y * cos;
      const glow = Math.max(0, 1 - ((u - x2) ** 2 + (v - y2) ** 2) / r2 ** 2)
        + .55 * Math.max(0, 1 - ((u - x3) ** 2 + (v - y3) ** 2) / r3 ** 2);
      const height = Math.min(9, Math.round(glow * 8));
      if (height >= 2) bars.push(`M${col * 10 + 5} ${row * 10 + 5 - height / 2}v${height}`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <defs>
      <radialGradient id="g0" cx="30%" cy="25%" r="85%"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${bg}"/></radialGradient>
      <filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="11"/></filter>
    </defs>
    <rect width="100" height="100" fill="url(#g0)"/><g filter="url(#b)" transform="rotate(${rot} 50 50)"><circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="${r1.toFixed(1)}" fill="${c1}" opacity="0.92"/><circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="${r2.toFixed(1)}" fill="${c2}" opacity="0.88"/><circle cx="${x3.toFixed(1)}" cy="${y3.toFixed(1)}" r="${r3.toFixed(1)}" fill="${c3}" opacity="0.82"/></g><circle cx="34" cy="24" r="22" fill="#fff" opacity="0.16" filter="url(#b)"/>
    <svg width="100" height="100" viewBox="0 0 ${cells * 10} ${cells * 10}">
      <defs><path id="bars" d="${bars.join('')}" fill="none"/></defs>
      <use href="#bars" stroke="${bg}" stroke-width="3.8" opacity=".18" transform="translate(.7 1)"/>
      <use href="#bars" stroke="white" stroke-width="3.8" opacity=".48"/>
    </svg>
  </svg>`;
  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  if (cache.size >= 200) cache.clear();
  cache.set(key, uri);
  return uri;
}

const DATA_IMG = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)$/i;

export function safeImageUrl(url?: string, { allowData = true, maxData = 200_000, allowHttps = true } = {}): string | undefined {
  if (typeof url !== "string" || !url) return;
  if (allowData && url.length <= maxData && DATA_IMG.test(url)) return url;
  if (allowHttps && url.startsWith("https://")) {
    try {
      const u = new URL(url);
      if (u.protocol === "https:" && !u.username && !u.password && !LOCAL_HOST.test(u.hostname)) return url;
    } catch {}
  }
}

export function avatarSrc(profile?: { avatar?: string; handle?: string; name?: string }): string {
  return safeImageUrl(profile?.avatar) ?? blobAvatar(profile?.handle || profile?.name || "mixtape");
}

import { type Profile } from "./account";
import { safeImageUrl } from "./avatar";
import { MARK } from "./done";

// The large card your profile's link shows in a chat: your picture on a record and your name, in the look of
// public/site/share-profile.jpg (which a profile without a picture shows). 1200 × 630, the size every app cuts previews to.
const W = 1200, H = 630, INK = "#0f110f";
const nameOf = (p: Profile) => p.name || (p.handle ? `@${p.handle}` : "");

// What a card was drawn from, so the server can tell one that's out of date (profile_card in supabase/migrations works out the
// same). Empty for a profile that gets no card.
export async function cardOf(p: Profile) {
  if (!safeImageUrl(p.avatar) || !nameOf(p).trim()) return "";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${nameOf(p)}\n${p.avatar}`));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// A name on one or two lines, as big as fits: down from the "Good taste." size, then cut short with an ellipsis.
export function fitName(name: string, max: number, width: (text: string, px: number) => number): { px: number; lines: string[] } {
  const words = name.trim().split(/\s+/), ways = [[words.join(" ")], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])];
  const wide = (lines: string[], px: number) => Math.max(...lines.map((l) => width(l, px)));
  for (let px = 118; px >= 56; px -= 2) {
    const fits = ways.filter((l) => wide(l, px) <= max).sort((a, b) => wide(a, px) - wide(b, px));
    if (fits.length) return { px, lines: fits[0] };
  }
  // Too long at the smallest: the first line takes the words that fit, and the last one is cut.
  let first = "";
  while (words.length > 1 && width(`${first} ${words[0]}`.trim(), 56) <= max) first = `${first} ${words.shift()}`.trim();
  const last = [...words.join(" ")];
  while (last.length && width(`${last.join("").trimEnd()}…`, 56) > max) last.pop();
  return { px: 56, lines: [first, `${last.join("").trimEnd()}…`].filter(Boolean) };
}

export async function drawProfileCard(p: Profile): Promise<string> {
  const img = new Image(), name = nameOf(p), font = (px: number) => `800 expanded ${px}px ${getComputedStyle(document.documentElement).getPropertyValue("--font-display")}`;
  img.crossOrigin = "anonymous";
  img.src = safeImageUrl(p.avatar)!;
  await Promise.all([img.decode(), document.fonts.load(font(118), `Mixtape${name}`)]);
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  (c.width = W), (c.height = H);
  g.fillStyle = "#e7dbfb";
  g.fillRect(0, 0, W, H);
  // The logo.
  g.fillStyle = INK;
  g.save(), g.translate(67, 85), g.scale(0.83, 0.83), g.translate(-21.3, -50), g.fill(new Path2D(MARK)), g.restore();
  g.font = font(37);
  g.fillText("Mixtape", 133, 98);
  // A record with your picture as its label: round, as it is everywhere else in Mixtape.
  const disc = (r: number) => (g.beginPath(), g.arc(0, 0, r, 0, 7)), label = 182, edge = Math.min(img.naturalWidth, img.naturalHeight);
  g.save(), g.translate(872, 315);
  (g.shadowColor = "rgb(40 20 80 / 0.34)"), (g.shadowBlur = 48), (g.shadowOffsetY = 20);
  disc(262), (g.fillStyle = "#0b0b0c"), g.fill(), (g.shadowColor = "transparent");
  g.strokeStyle = "rgb(255 255 255 / 0.1)";
  for (let r = 254; r > label + 8; r -= 7) disc(r), g.stroke();
  disc(label), g.clip(), (g.imageSmoothingQuality = "high");
  g.drawImage(img, (img.naturalWidth - edge) / 2, (img.naturalHeight - edge) / 2, edge, edge, -label, -label, label * 2, label * 2);
  g.restore();
  // Your name.
  const { px, lines } = fitName(name, 520, (text, size) => ((g.font = font(size)), g.measureText(text).width));
  (g.font = font(px)), (g.fillStyle = INK);
  lines.forEach((line, i) => g.fillText(line, 64, 556 - (lines.length - 1 - i) * px * 0.9));
  return c.toDataURL("image/jpeg", 0.86);
}

// A public playlist's link code: the first half of its id (64 bits, so no two meet in practice) in base 62,
// 11 letters, as YouTube's video ids. The link page's preview (worker/index.ts) reads it too.
const ABC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const isCode = (code: string) => /^[0-9A-Za-z]{11}$/.test(code);
export function toCode(id: string) {
  let n = BigInt("0x" + id.replace(/-/g, "").slice(0, 16)), s = "";
  for (let i = 0; i < 11; i++) (s = ABC[Number(n % 62n)] + s), (n /= 62n);
  return s;
}
// Back to the start of the id ("07bd9ac1-0f39-4155"), which Supabase finds the playlist by. Undefined if it isn't one.
export function fromCode(code: string) {
  if (!isCode(code)) return;
  let n = 0n;
  for (const c of code) n = n * 62n + BigInt(ABC.indexOf(c));
  const h = n.toString(16).padStart(16, "0");
  return h.length === 16 ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12)}` : undefined;
}

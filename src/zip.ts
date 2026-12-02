// Minimal zero-dependency ZIP reader for browser and desktop (method 0 store + method 8 deflate-raw).
// Intended for user data exports (e.g. Spotify my_spotify_data.zip) without shipping a zip dependency.

export type ZipEntry = { name: string; size: number; text: () => Promise<string> };

const MAX_ENTRY_BYTES = 50_000_000;
const MAX_TOTAL_BYTES = 200_000_000;
const MAX_ENTRIES = 500;

const isSafePath = (name: string) => {
  if (!name || name.endsWith("/") || name.startsWith("/") || /^[A-Za-z]:/.test(name)) return false;
  const parts = name.split("/");
  return !parts.some((p) => !p || p === "." || p === ".." || p === "__MACOSX" || p.startsWith("."));
};

async function inflateRaw(compressed: Uint8Array, limit = MAX_ENTRY_BYTES): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  void writer.write(copy).then(() => writer.close(), () => {});
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      void reader.cancel();
      throw new Error("ZIP entry exceeds size limit");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) out.set(c, off), (off += c.byteLength);
  return out;
}

export async function readZipEntries(input: ArrayBuffer | Uint8Array | number[], wantExt?: RegExp): Promise<ZipEntry[]> {
  const bytes = input instanceof Uint8Array ? input : input instanceof ArrayBuffer ? new Uint8Array(input) : new Uint8Array(input);
  if (bytes.byteLength < 22) throw new Error("Not a valid ZIP archive");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const floor = Math.max(0, bytes.byteLength - 65_557);
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= floor; i--) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) <= bytes.byteLength) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("ZIP central directory not found");

  const cdCount = view.getUint16(eocd + 10, true);
  const cdSize = view.getUint32(eocd + 12, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  if (cdCount === 0xffff || cdOffset === 0xffffffff || cdOffset + cdSize > eocd) {
    throw new Error("Unsupported ZIP64 or truncated archive");
  }

  const decoder = new TextDecoder("utf-8", { fatal: false });
  const entries: ZipEntry[] = [];
  let pos = cdOffset;
  let totalSize = 0;

  for (let i = 0; i < cdCount && pos + 46 <= cdOffset + cdSize; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const flags = view.getUint16(pos + 8, true);
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const uncompSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen)).replace(/\\/g, "/");
    pos += 46 + nameLen + extraLen + commentLen;

    if ((flags & 1) !== 0 || (method !== 0 && method !== 8)) continue;
    if (!isSafePath(name) || (wantExt && !wantExt.test(name))) continue;
    if (uncompSize > MAX_ENTRY_BYTES || compSize > MAX_ENTRY_BYTES) continue;
    if (totalSize + uncompSize > MAX_TOTAL_BYTES || entries.length >= MAX_ENTRIES) break;
    if (localOffset + 30 > cdOffset || view.getUint32(localOffset, true) !== 0x04034b50) continue;

    const lfhName = view.getUint16(localOffset + 26, true);
    const lfhExtra = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + lfhName + lfhExtra;
    const end = start + compSize;
    if (end > cdOffset) continue;

    totalSize += uncompSize;
    const raw = bytes.subarray(start, end);
    entries.push({
      name,
      size: uncompSize,
      text: async () => {
        const out = method === 0 ? raw : await inflateRaw(raw, MAX_ENTRY_BYTES);
        if (out.byteLength > MAX_ENTRY_BYTES) throw new Error("ZIP entry exceeds size limit");
        return decoder.decode(out);
      },
    });
  }
  return entries;
}

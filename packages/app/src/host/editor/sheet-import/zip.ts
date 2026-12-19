// TABLICA-XLSX-CSV-UVOZ-WEB: a minimal read-only ZIP reader for the few parts of an .xlsx the import needs. No library:
// the usual ones are dual-licensed with a GPL part. Entries are found through the central directory; stored (0) and
// deflated (8) parts are read; the sizes the file claims are checked before inflating and the inflated size is
// counted while it streams, so a small file cannot expand without a bound.

export type ZipLimits = { readonly maxEntries: number; readonly maxEntryBytes: number; readonly maxTotalBytes: number };
export const XLSX_ZIP_LIMITS: ZipLimits = { maxEntries: 2000, maxEntryBytes: 8 * 1024 * 1024, maxTotalBytes: 24 * 1024 * 1024 };

export type ZipFailure = "not_zip" | "too_many_entries" | "too_large" | "unsupported" | "encrypted" | "corrupt";
export class ZipError extends Error {
  constructor(readonly code: ZipFailure) { super(code); }
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

type Entry = { name: string; method: number; flags: number; compressedSize: number; size: number; localOffset: number };

export type ZipArchive = {
  readonly names: readonly string[];
  /** The part as bytes, or null when the archive has no such part. Counts against the total bound. */
  read(name: string): Promise<Uint8Array | null>;
};

async function inflateRaw(data: Uint8Array, limit: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new ZipError("unsupported");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel(); throw new ZipError("too_large"); }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ZipError) throw error;
    throw new ZipError("corrupt");
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.byteLength; }
  return out;
}

export function openZip(bytes: Uint8Array, limits: ZipLimits = XLSX_ZIP_LIMITS): ZipArchive {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 22 - 0xffff); i -= 1) {
    if (view.getUint32(i, true) === EOCD) { end = i; break; }
  }
  if (end < 0) throw new ZipError("not_zip");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count === 0xffff || at === 0xffffffff) throw new ZipError("unsupported");
  if (count > limits.maxEntries) throw new ZipError("too_many_entries");
  const entries = new Map<string, Entry>();
  const decoder = new TextDecoder("utf-8");
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > bytes.byteLength || view.getUint32(at, true) !== CENTRAL) throw new ZipError("corrupt");
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const compressedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    if (at + 46 + nameLength > bytes.byteLength) throw new ZipError("corrupt");
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, { name, method, flags, compressedSize, size, localOffset });
    at += 46 + nameLength + extraLength + commentLength;
  }
  let total = 0;
  return {
    names: [...entries.keys()],
    async read(name) {
      const entry = entries.get(name);
      if (entry === undefined) return null;
      if ((entry.flags & 1) !== 0) throw new ZipError("encrypted");
      if (entry.size > limits.maxEntryBytes) throw new ZipError("too_large");
      if (entry.localOffset + 30 > bytes.byteLength || view.getUint32(entry.localOffset, true) !== LOCAL) throw new ZipError("corrupt");
      const start = entry.localOffset + 30 + view.getUint16(entry.localOffset + 26, true) + view.getUint16(entry.localOffset + 28, true);
      if (start + entry.compressedSize > bytes.byteLength) throw new ZipError("corrupt");
      const raw = bytes.subarray(start, start + entry.compressedSize);
      let out: Uint8Array;
      if (entry.method === 0) out = raw;
      else if (entry.method === 8) out = await inflateRaw(raw, Math.min(limits.maxEntryBytes, entry.size + 1024));
      else throw new ZipError("unsupported");
      if (out.byteLength !== entry.size) throw new ZipError("corrupt");
      total += out.byteLength;
      if (total > limits.maxTotalBytes) throw new ZipError("too_large");
      return out;
    },
  };
}

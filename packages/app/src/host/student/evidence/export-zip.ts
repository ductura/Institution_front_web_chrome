// NF-S-EVID-IZVOZ-WEB: the files of an evidence export ZIP (evidencija-rada.zip), read in the browser. The server
// writes it deterministically with stored entries only (Institution_server server/downloads/export/zip.ts), so this
// reader takes exactly that: no compression, no encryption, no folders, no ZIP64, one entry per name, each one's
// CRC-32 and both sizes as the central directory names them. Anything else is not an export, never a partial read.

/** The most bytes an export may hold (MAX_EVIDENCE_EXPORT_BYTES of the server) plus its ZIP records. */
export const MAX_EXPORT_ZIP_BYTES = 256 * 1024 * 1024 + 8 * 1024 * 1024;
/** Segments and receipts (10 000 each, MAX_EVIDENCE_EXPORT_SEGMENTS) and the five required files, optional starting document and event disputes. */
export const MAX_EXPORT_ZIP_ENTRIES = 2 * 10_000 + 7;

const NAME = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,128}$/;
const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Every file of the ZIP by name, or null when the bytes are not a stored ZIP of plain, unique, intact files.
 * `maxEntries` is the most files the caller's format holds. No content is read before every entry is known
 * to be a stretch of the archive of its own.
 */
export function readStoredZip(bytes: Uint8Array, maxEntries: number = MAX_EXPORT_ZIP_ENTRIES): Map<string, Uint8Array> | null {
  if (bytes.byteLength < 22 || bytes.byteLength > MAX_EXPORT_ZIP_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The server writes no archive comment, so the end record is the last 22 bytes.
  const end = bytes.byteLength - 22;
  if (view.getUint32(end, true) !== EOCD || view.getUint16(end + 20, true) !== 0) return null;
  const count = view.getUint16(end + 10, true);
  const size = view.getUint32(end + 12, true);
  const start = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 6, true) !== 0 || view.getUint16(end + 8, true) !== count) return null;
  if (count === 0 || count > maxEntries || start + size !== end) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const files = new Map<string, Uint8Array>();
  const entries: { offset: number; to: number; crc: number; data: Uint8Array }[] = [];
  let at = start;
  try {
    for (let i = 0; i < count; i += 1) {
      if (at + 46 > end || view.getUint32(at, true) !== CENTRAL) return null;
      const flags = view.getUint16(at + 8, true);
      const method = view.getUint16(at + 10, true);
      const crc = view.getUint32(at + 16, true);
      const packed = view.getUint32(at + 20, true);
      const plain = view.getUint32(at + 24, true);
      const nameLength = view.getUint16(at + 28, true);
      const extraLength = view.getUint16(at + 30, true);
      const commentLength = view.getUint16(at + 32, true);
      const offset = view.getUint32(at + 42, true);
      // Bit 0 encryption, bit 3 a data descriptor: the server writes neither, and stores (method 0) every file.
      if ((flags & 0x0009) !== 0 || method !== 0 || packed !== plain || extraLength !== 0 || commentLength !== 0) return null;
      const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
      if (!NAME.test(name) || files.has(name)) return null;
      at += 46 + nameLength;
      if (offset + 30 > start || view.getUint32(offset, true) !== LOCAL) return null;
      const localName = view.getUint16(offset + 26, true);
      const localExtra = view.getUint16(offset + 28, true);
      // The local header must say what the central directory says: the same flags (so no encryption or data
      // descriptor hides there), stored, and the same CRC-32 and sizes.
      if (localName !== nameLength || view.getUint16(offset + 6, true) !== flags || view.getUint16(offset + 8, true) !== 0
        || view.getUint32(offset + 14, true) !== crc
        || view.getUint32(offset + 18, true) !== packed || view.getUint32(offset + 22, true) !== plain) return null;
      if (decoder.decode(bytes.subarray(offset + 30, offset + 30 + localName)) !== name) return null;
      const from = offset + 30 + localName + localExtra;
      if (from + plain > start) return null;
      const data = bytes.subarray(from, from + plain);
      entries.push({ offset, to: from + plain, crc, data });
      files.set(name, data);
    }
    entries.sort((a, b) => a.offset - b.offset);
    if (entries.some((entry, i) => i > 0 && entry.offset < entries[i - 1]!.to)) return null;
    if (entries.some((entry) => crc32(entry.data) !== entry.crc)) return null;
  } catch {
    return null;
  }
  return at === end ? files : null;
}

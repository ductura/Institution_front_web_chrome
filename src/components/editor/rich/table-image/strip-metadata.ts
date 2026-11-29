/**
 * Removes the metadata the server removes from a stored image (Institution_server #692,
 * server/http/attachments/metadata.ts), so the SHA-256 the client computes is the one of the
 * bytes the server keeps. Same rules: JPEG drops APP1 (Exif, XMP), APP13 (IPTC), COM and data
 * after the first EOI, keeping only an Exif Orientation 2-8 in a minimal APP1; PNG drops
 * eXIf, tEXt, zTXt, iTXt and tIME. Broken structure gives `undefined`; the caller then sends
 * the original bytes and the server decides.
 */

const JPEG_DROPPED = new Set([0xe1, 0xed, 0xfe]);
const PNG_DROPPED = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
const PNG_HEADER_BYTES = 8;
const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0, 0]; // "Exif\0\0"
const ORIENTATION_TAG = 0x0112;
const TIFF_SHORT = 3;

function latin1(bytes: Uint8Array, from: number, to: number): string {
  let text = "";
  for (let i = from; i < to; i++) text += String.fromCharCode(bytes[i]!);
  return text;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function keptParts(bytes: Uint8Array) {
  const parts: Uint8Array[] = [];
  let start = 0;
  let end = 0;
  const flush = () => {
    if (end > start) parts.push(bytes.subarray(start, end));
  };
  return {
    keep(from: number, to: number) {
      if (from !== end) {
        flush();
        start = from;
      }
      end = to;
    },
    insert(extra: Uint8Array) {
      flush();
      parts.push(extra);
      start = end;
    },
    join() {
      flush();
      return concat(parts);
    },
  };
}

const isExif = (payload: Uint8Array) => EXIF_HEADER.every((b, i) => payload[i] === b);

function exifOrientation(tiff: Uint8Array): number | undefined {
  if (tiff.length < 8) return;
  const order = latin1(tiff, 0, 2);
  if (order !== "II" && order !== "MM") return;
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const le = order === "II";
  const read16 = (at: number) => view.getUint16(at, le);
  const read32 = (at: number) => view.getUint32(at, le);
  if (read16(2) !== 42) return;
  const ifd = read32(4);
  if (ifd < 8 || ifd + 2 > tiff.length) return;
  const count = read16(ifd);
  if (ifd + 2 + count * 12 > tiff.length) return;
  for (let entry = ifd + 2; entry < ifd + 2 + count * 12; entry += 12) {
    if (read16(entry) !== ORIENTATION_TAG) continue;
    if (read16(entry + 2) !== TIFF_SHORT || read32(entry + 4) !== 1) return;
    const value = read16(entry + 8);
    return value >= 2 && value <= 8 ? value : undefined;
  }
}

function orientationSegment(value: number): Uint8Array {
  const tiff = new Uint8Array(26);
  const view = new DataView(tiff.buffer);
  tiff.set([0x4d, 0x4d, 0, 0x2a], 0); // "MM\0*"
  view.setUint32(4, 8);
  view.setUint16(8, 1);
  view.setUint16(10, ORIENTATION_TAG);
  view.setUint16(12, TIFF_SHORT);
  view.setUint32(14, 1);
  view.setUint16(18, value);
  const header = new Uint8Array([0xff, 0xe1, 0, 0]);
  new DataView(header.buffer).setUint16(2, 2 + EXIF_HEADER.length + tiff.length);
  return concat([header, new Uint8Array(EXIF_HEADER), tiff]);
}

function entropyEnd(bytes: Uint8Array, offset: number): number {
  for (let position = offset; position < bytes.length; position++) {
    if (bytes[position] !== 0xff) continue;
    let next = position + 1;
    while (bytes[next] === 0xff) next++;
    const marker = bytes[next];
    if (marker !== 0x00 && (marker === undefined || marker < 0xd0 || marker > 0xd7)) return position;
    position = next;
  }
  return bytes.length;
}

function jpegWithoutMetadata(bytes: Uint8Array): Uint8Array | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept = keptParts(bytes);
  kept.keep(0, 2);
  let exifSeen = false;
  let scanSeen = false;
  let offset = 2;
  while (offset < bytes.length) {
    const start = offset;
    if (bytes[offset] !== 0xff) return;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === undefined) return;
    if (marker === 0xd9) {
      kept.keep(start, offset);
      return kept.join();
    }
    if (offset + 2 > bytes.length) return;
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) return;
    const payload = bytes.subarray(offset + 2, offset + length);
    offset += length;
    if (marker === 0xda) {
      scanSeen = true;
      offset = entropyEnd(bytes, offset);
    }
    if (!JPEG_DROPPED.has(marker)) {
      kept.keep(start, offset);
    } else if (marker === 0xe1 && !exifSeen && !scanSeen && isExif(payload)) {
      exifSeen = true;
      const orientation = exifOrientation(payload.subarray(EXIF_HEADER.length));
      if (orientation !== undefined) kept.insert(orientationSegment(orientation));
    }
  }
}

function pngWithoutMetadata(bytes: Uint8Array): Uint8Array | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept = keptParts(bytes);
  kept.keep(0, PNG_HEADER_BYTES);
  for (let offset = PNG_HEADER_BYTES; offset < bytes.length; ) {
    if (bytes.length - offset < 12) return;
    const end = offset + 12 + view.getUint32(offset);
    if (end > bytes.length) return;
    if (!PNG_DROPPED.has(latin1(bytes, offset + 4, offset + 8))) kept.keep(offset, end);
    offset = end;
  }
  return kept.join();
}

export function withoutMetadata(bytes: Uint8Array, type: string): Uint8Array | undefined {
  return type === "image/png" ? pngWithoutMetadata(bytes) : jpegWithoutMetadata(bytes);
}

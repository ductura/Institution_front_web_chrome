// SLIKA-LATEX-IZVOZ-WEB: the ZIP of a LaTeX export (rad.zip): `rad.tex` and the pictures of the work under
// `slike/`. Stored entries only, a fixed time stamp and the given order, so the same work always gives the same
// bytes. Pure and without a browser API; the caller names the files (plain ASCII names, checked here).

export type ZipFile = { readonly name: string; readonly bytes: Uint8Array };

/** The most files and bytes one export package may hold; more is refused, never cut short. */
export const MAX_ZIP_FILES = 500;
export const MAX_ZIP_BYTES = 200 * 1024 * 1024;

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;
// 1980-01-01 00:00:00, the earliest time a ZIP can hold.
const DOS_TIME = 0;
const DOS_DATE = 0x0021;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipBuild = { readonly ok: true; readonly bytes: Uint8Array } | { readonly ok: false; readonly reason: "name" | "duplicate" | "empty" | "too-many" | "too-big" };

export function buildStoredZip(files: readonly ZipFile[]): ZipBuild {
  if (files.length === 0) return { ok: false, reason: "empty" };
  if (files.length > MAX_ZIP_FILES) return { ok: false, reason: "too-many" };
  const names = new Set<string>();
  let total = 0;
  for (const f of files) {
    if (!NAME.test(f.name) || f.name.length > 128) return { ok: false, reason: "name" };
    if (names.has(f.name)) return { ok: false, reason: "duplicate" };
    names.add(f.name);
    total += f.bytes.length;
  }
  if (total > MAX_ZIP_BYTES) return { ok: false, reason: "too-big" };

  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = encoder.encode(f.name);
    const crc = crc32(f.bytes);
    const head = new Uint8Array(30 + name.length);
    const h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 0x0800, true); // UTF-8 names
    h.setUint16(8, 0, true); // stored
    h.setUint16(10, DOS_TIME, true);
    h.setUint16(12, DOS_DATE, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, f.bytes.length, true);
    h.setUint32(22, f.bytes.length, true);
    h.setUint16(26, name.length, true);
    head.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    const e = new DataView(entry.buffer);
    e.setUint32(0, 0x02014b50, true);
    e.setUint16(4, 20, true);
    e.setUint16(6, 20, true);
    e.setUint16(8, 0x0800, true);
    e.setUint16(12, DOS_TIME, true);
    e.setUint16(14, DOS_DATE, true);
    e.setUint32(16, crc, true);
    e.setUint32(20, f.bytes.length, true);
    e.setUint32(24, f.bytes.length, true);
    e.setUint16(28, name.length, true);
    e.setUint32(42, offset, true);
    entry.set(name, 46);
    local.push(head, f.bytes);
    central.push(entry);
    offset += head.length + f.bytes.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, files.length, true);
  v.setUint16(10, files.length, true);
  v.setUint32(12, centralSize, true);
  v.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + 22);
  let at = 0;
  for (const part of [...local, ...central, end]) { out.set(part, at); at += part.length; }
  return { ok: true, bytes: out };
}

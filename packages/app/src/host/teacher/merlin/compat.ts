/** Offline feedback file packaging for a Moodle assignment. No grade storage or network calls.
 * Names come from the original Moodle export, never Ductura IDs or a name-only match.
 * First implementation candidate: individual file submissions, folder exports, non-ZIP64.
 */
export const MAX_ZIP_BYTES = 64 * 1024 * 1024;
export const MAX_ENTRIES = 4096;
export type Destination = Readonly<{ id: string; folder: string; label: string }>;
export type FeedbackFile = Readonly<{ participantId: string; name: string; data: Uint8Array }>;
export type CompatErrorCode = "template" | "limit" | "path" | "ambiguous" | "mapping" | "file" | "duplicate" | "empty";
export class CompatError extends Error {
  readonly code: CompatErrorCode;
  constructor(code: CompatErrorCode) { super(code); this.code = code; }
}
const fail = (code: CompatErrorCode): never => { throw new CompatError(code); };
const UTF8 = new TextDecoder("utf-8", { fatal: true });
const encoder = new TextEncoder();
const safePart = (s: string) => s.length > 0 && s !== "." && s !== ".." && !/[\\/:*?"<>|\u0000-\u001f\u007f]/u.test(s) && !/^[.~]/u.test(s) && !/[. ]$/u.test(s);
const folderPattern = /^(.+)_([1-9][0-9]*)_assignsubmission_file_?$/u;

/** Read only central-directory names from a Moodle ZIP. Never decompress student files. */
export function readDestinations(bytes: Uint8Array): Destination[] {
  try { return readDestinationsUnsafe(bytes); } catch (e) {
    if (e instanceof RangeError) throw new CompatError("template");
    throw e;
  }
}

function readDestinationsUnsafe(bytes: Uint8Array): Destination[] {
  if (bytes.length > MAX_ZIP_BYTES) fail("limit");
  if (bytes.length < 22) fail("template");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 65535); at--) {
    if (u32(at) === 0x06054b50 && at + 22 + u16(at + 20) === bytes.length) { end = at; break; }
  }
  if (end < 0 || u16(end + 4) !== 0 || u16(end + 6) !== 0) fail("template");
  const count = u16(end + 10);
  const size = u32(end + 12);
  const start = u32(end + 16);
  if (count === 0 || count > MAX_ENTRIES) fail(count === 0 ? "empty" : "limit");
  if (u16(end + 8) !== count || start + size !== end) fail("template");
  const destinations = new Map<string, Destination>();
  const paths = new Set<string>();
  let at = start;
  for (let index = 0; index < count; index++) {
    if (at + 46 > end || u32(at) !== 0x02014b50 || u16(at + 34) !== 0 || (u16(at + 8) & 1) !== 0) fail("template");
    const nameSize = u16(at + 28);
    const next = at + 46 + nameSize + u16(at + 30) + u16(at + 32);
    const local = u32(at + 42);
    if (!nameSize || next > end || local + 30 > start || u32(local) !== 0x04034b50) fail("template");
    const localNameSize = u16(local + 26);
    if (localNameSize !== nameSize || local + 30 + localNameSize + u16(local + 28) > start || (u16(local + 6) & 1) !== 0) fail("template");
    for (let i = 0; i < nameSize; i++) if (bytes[local + 30 + i] !== bytes[at + 46 + i]) fail("template");
    // Reject ZIP64; this candidate deliberately supports bounded conventional archives.
    if (u32(at + 20) === 0xffffffff || u32(at + 24) === 0xffffffff) fail("template");
    let path: string;
    try { path = UTF8.decode(bytes.subarray(at + 46, at + 46 + nameSize)); } catch { return fail("template"); }
    at = next;
    if (paths.has(path)) fail("duplicate");
    paths.add(path);
    const parts = (path.endsWith("/") ? path.slice(0, -1) : path).split("/");
    if (!parts.every(safePart)) fail("path");
    const folder = parts[0] ?? "";
    const match = folderPattern.exec(folder);
    if (!match || (parts.length === 1 && !path.endsWith("/"))) return fail("template");
    const id = match[2] ?? "";
    if (id.length > 15) fail("template");
    const old = destinations.get(id);
    if (old && old.folder !== folder) fail("ambiguous");
    destinations.set(id, { id, folder, label: match[1] ?? "" });
  }
  if (at !== end || destinations.size === 0) fail("template");
  return [...destinations.values()];
}

// Deterministic stored ZIP writer, adapted from Institution_server/server/downloads/export/zip.ts
// blob ddf94cda7077bd0e4432f73dd2eb40f812426042. Names and lengths checked by the adapter.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
type Entry = Readonly<{ name: string; data: Uint8Array }>;
export function writeStoredZip(entries: readonly Entry[]): Uint8Array {
  if (entries.length > MAX_ENTRIES) fail("limit");
  const prepared = entries.map(e => ({ ...e, encoded: encoder.encode(e.name) }));
  const total = prepared.reduce((n, e) => n + 76 + 2 * e.encoded.length + e.data.length, 22);
  if (total > MAX_ZIP_BYTES || prepared.some(e => !e.encoded.length || e.encoded.length > 65535)) fail("limit");
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  const u16 = (at: number, value: number) => view.setUint16(at, value, true);
  const u32 = (at: number, value: number) => view.setUint32(at, value, true);
  const directoryStart = prepared.reduce((n, e) => n + 30 + e.encoded.length + e.data.length, 0);
  let pos = 0, central = directoryStart;
  for (const e of prepared) {
    const crc = crc32(e.data), len = e.data.length, nameLen = e.encoded.length;
    u32(pos, 0x04034b50); u16(pos + 4, 20); u16(pos + 6, 0x0800); u16(pos + 12, 33);
    u32(pos + 14, crc); u32(pos + 18, len); u32(pos + 22, len); u16(pos + 26, nameLen);
    out.set(e.encoded, pos + 30); out.set(e.data, pos + 30 + nameLen);
    u32(central, 0x02014b50); u16(central + 4, 20); u16(central + 6, 20); u16(central + 8, 0x0800); u16(central + 14, 33);
    u32(central + 16, crc); u32(central + 20, len); u32(central + 24, len); u16(central + 28, nameLen); u32(central + 42, pos);
    out.set(e.encoded, central + 46);
    pos += 30 + nameLen + len; central += 46 + nameLen;
  }
  u32(central, 0x06054b50); u16(central + 8, entries.length); u16(central + 10, entries.length);
  u32(central + 12, central - directoryStart); u32(central + 16, directoryStart);
  return out;
}

/** Map feedback by explicit participant selection. Re-read the original archive for membership. */
export function buildFeedbackZip(template: Uint8Array, files: readonly FeedbackFile[]): Uint8Array {
  const destinations = new Map(readDestinations(template).map(d => [d.id, d]));
  if (!files.length) fail("empty");
  if (files.length > MAX_ENTRIES) fail("limit");
  const used = new Set<string>();
  const entries = files.map(file => {
    const destination = destinations.get(file.participantId);
    if (!destination) return fail("mapping");
    if (!safePart(file.name) || encoder.encode(file.name).length > 255 || !/\.(pdf|docx)$/iu.test(file.name)) fail("file");
    if (file.data.length === 0) fail("file");
    // Signature checks are not complete PDF/DOCX validation; the teacher supplies the marked file.
    if (/\.pdf$/iu.test(file.name) && (file.data.length < 5 || new TextDecoder().decode(file.data.subarray(0, 5)) !== "%PDF-")) fail("file");
    if (/\.docx$/iu.test(file.name) && (file.data[0] !== 0x50 || file.data[1] !== 0x4b || file.data[2] !== 0x03 || file.data[3] !== 0x04)) fail("file");
    const name = `${destination.folder}/${file.name}`;
    const folded = name.normalize("NFC").toLowerCase();
    if (used.has(folded)) fail("duplicate");
    used.add(folded);
    return { name, data: file.data };
  });
  return writeStoredZip(entries);
}

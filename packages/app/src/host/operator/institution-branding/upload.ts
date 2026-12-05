/** Client-side check of a logo before it is sent: the server checks again and decides (institution.branding.put). */
export const LOGO_MAX_BYTES = 262_144;
export const LOGO_MAX_PIXELS = 4096;

export type LogoMediaType = "image/png" | "image/webp";
export type LogoProblem = "type" | "size" | "empty" | "dimensions" | "unreadable";
export type LogoCheck =
  | { readonly ok: true; readonly mediaType: LogoMediaType; readonly bytes: Uint8Array; readonly width: number; readonly height: number }
  | { readonly ok: false; readonly problem: LogoProblem };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ascii = (bytes: Uint8Array, at: number, text: string) => [...text].every((ch, i) => bytes[at + i] === ch.charCodeAt(0));

/** The file's real type from its first bytes; the declared type of the file is never trusted alone. */
export function sniffLogoType(bytes: Uint8Array): LogoMediaType | null {
  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return "image/png";
  if (bytes.length >= 12 && ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) return "image/webp";
  return null;
}

/** Width and height from the header alone, without decoding the picture; null when the header is not one of the known forms. */
export function logoDimensions(bytes: Uint8Array, mediaType: LogoMediaType): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (mediaType === "image/png") {
    if (bytes.length < 24 || !ascii(bytes, 12, "IHDR")) return null;
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length < 30) return null;
  const chunk = String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!);
  if (chunk === "VP8X") {
    return { width: 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)), height: 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)) };
  }
  if (chunk === "VP8L") {
    if (bytes[20] !== 0x2f) return null;
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8 ") {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }
  return null;
}

/**
 * Type, size and header of a chosen file. The size is judged before the bytes are read, so a huge
 * file is refused without loading it; the declared type and the file signature must agree.
 */
export async function checkLogoFile(file: Pick<File, "size" | "type" | "arrayBuffer">): Promise<LogoCheck> {
  if (file.size === 0) return { ok: false, problem: "empty" };
  if (file.size > LOGO_MAX_BYTES) return { ok: false, problem: "size" };
  if (file.type !== "image/png" && file.type !== "image/webp") return { ok: false, problem: "type" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > LOGO_MAX_BYTES) return { ok: false, problem: "size" };
  const mediaType = sniffLogoType(bytes);
  if (mediaType === null || mediaType !== file.type) return { ok: false, problem: "type" };
  const size = logoDimensions(bytes, mediaType);
  if (size === null || size.width < 1 || size.height < 1) return { ok: false, problem: "unreadable" };
  if (size.width > LOGO_MAX_PIXELS || size.height > LOGO_MAX_PIXELS) return { ok: false, problem: "dimensions" };
  return { ok: true, mediaType, bytes, width: size.width, height: size.height };
}

/** Canonical Base64 of the bytes, as institution.branding.put requires. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

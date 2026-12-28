import { withoutMetadata } from "./strip-metadata";

/**
 * ED-OGL-4: a picked image is made fit for the server in the browser, so the contract (png or jpeg, up to 5 MiB)
 * needs no change. PNG, JPEG and WebP up to 12 MB are accepted as the picked file; the longer edge is scaled down to
 * 2000 px (never up) and the picture is drawn on a canvas and encoded again, as JPEG (quality 0.85, then 0.75 and
 * 0.65 while it is over the limit) or as PNG when it has transparency or is a PNG that is smaller as PNG. The
 * encoding drops Exif/GPS and text metadata. The size, type and quality choices are pure functions; the browser
 * (decode, canvas) sits behind `ImageIO` so tests can supply their own.
 *
 * SL-2: a PNG or JPEG already within the limits is encoded again too, and that version goes only when it is smaller
 * than the original without its metadata (a JPEG by at least 15 %, so a little gain never costs a second round of
 * loss). A screenshot or a chart stays lossless, a picture with transparency stays as it came.
 */

export const MAX_PICKED_BYTES = 12 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_EDGE = 2000;
export const JPEG_QUALITIES = [0.85, 0.75, 0.65] as const;
/** A JPEG is encoded again only when that saves at least this share of it. */
const JPEG_WORTH = 0.85;
/** At least this share of pixels equal to their neighbour means flat areas: a screenshot or a chart, not a photograph. */
const FLAT_SHARE = 0.35;
/** The largest picture kept as it came when the scaled one would be bigger (the server's and the editor's limits). */
const KEPT_PIXELS = 50_000_000;
const KEPT_SIDE = 20_000;
export type UploadType = "image/png" | "image/jpeg";

/** The size with the longer edge at most `maxEdge`, the proportions kept; a smaller image keeps its size. */
export function scaledSize(width: number, height: number, maxEdge: number = MAX_EDGE): { width: number; height: number } {
  const longer = Math.max(width, height);
  if (!(longer > maxEdge)) return { width, height };
  const k = maxEdge / longer;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** PNG when the picture has transparency, or when it came as a PNG and is not larger as PNG; otherwise JPEG. */
export function chooseType(input: { hasAlpha: boolean; sourceIsPng: boolean; pngBytes?: number; jpegBytes?: number }): UploadType {
  if (input.hasAlpha) return "image/png";
  if (input.sourceIsPng && input.pngBytes !== undefined && (input.jpegBytes === undefined || input.pngBytes <= input.jpegBytes)) return "image/png";
  return "image/jpeg";
}

/** A picture drawn at its final size: whether any pixel is not opaque, and its encoding. */
export type Rendered = { hasAlpha(): boolean; isGraphic?(): boolean; encode(type: UploadType, quality?: number): Promise<Blob | null> };
export type Decoded = { width: number; height: number; render(width: number, height: number): Rendered; close(): void };
export type ImageIO = { decode(file: Blob): Promise<Decoded | null> };

/** The smallest sensible encoding of the picture within `maxBytes`, stepping the JPEG quality down; null when none fits. */
export async function encodeWithin(rendered: Rendered, sourceIsPng: boolean, maxBytes: number = MAX_UPLOAD_BYTES, mayBeGraphic: boolean = sourceIsPng): Promise<Blob | null> {
  if (rendered.hasAlpha()) {
    const png = await rendered.encode("image/png");
    return png !== null && png.size <= maxBytes ? png : null;
  }
  if (mayBeGraphic && rendered.isGraphic?.() === true) {
    // Lossless while it fits the server; only a picture too heavy for it falls to JPEG.
    const png = await rendered.encode("image/png");
    if (png !== null && png.size <= maxBytes) return png;
  }
  const first = await rendered.encode("image/jpeg", JPEG_QUALITIES[0]);
  const png = sourceIsPng ? await rendered.encode("image/png") : null;
  const type = chooseType({ hasAlpha: false, sourceIsPng, pngBytes: png?.size, jpegBytes: first?.size });
  const chosen = type === "image/png" ? png : first;
  if (chosen !== null && chosen.size <= maxBytes) return chosen;
  for (const quality of JPEG_QUALITIES.slice(1)) {
    const next = await rendered.encode("image/jpeg", quality);
    if (next !== null && next.size <= maxBytes) return next;
  }
  return null;
}

export type Prepared =
  | { kind: "original" }
  | { kind: "encoded"; bytes: Uint8Array; type: UploadType }
  | { kind: "failed"; reason: "decode" | "size" };

/**
 * What goes to the server: the picked bytes as they are (a PNG or JPEG within the limits that encoding again would not
 * make smaller; the caller still strips its metadata), or the scaled and encoded picture. A file the browser cannot
 * decode goes on only when it is a PNG or JPEG the server takes as it is.
 */
export async function prepareImage(file: Blob, io: ImageIO = browserImageIO): Promise<Prepared> {
  const sourceIsPng = file.type === "image/png";
  const serverTakes = (sourceIsPng || file.type === "image/jpeg") && file.size <= MAX_UPLOAD_BYTES;
  let decoded: Decoded | null = null;
  try { decoded = await io.decode(file); } catch { decoded = null; }
  if (decoded === null) return serverTakes ? { kind: "original" } : { kind: "failed", reason: "decode" };
  try {
    const target = scaledSize(decoded.width, decoded.height);
    const sameSize = target.width === decoded.width && target.height === decoded.height;
    const rendered = decoded.render(target.width, target.height);
    // The canvas multiplies colour by alpha and back, so a transparent picture of the same size is not drawn again.
    if (serverTakes && sameSize && rendered.hasAlpha()) return { kind: "original" };
    const blob = await encodeWithin(rendered, sourceIsPng, MAX_UPLOAD_BYTES, file.type !== "image/jpeg");
    if (blob === null) return serverTakes && sameSize ? { kind: "original" } : { kind: "failed", reason: "size" };
    const type = blob.type === "image/png" ? "image/png" : "image/jpeg";
    const keepable = serverTakes && decoded.width <= KEPT_SIDE && decoded.height <= KEPT_SIDE && decoded.width * decoded.height <= KEPT_PIXELS;
    if (keepable) {
      // Never a heavier file than the one picked.
      const original = new Uint8Array(await file.arrayBuffer());
      const kept = (withoutMetadata(original, file.type) ?? original).length;
      const worth = sameSize && file.type === "image/jpeg" ? kept * JPEG_WORTH : kept - 1;
      if (blob.size > worth) return { kind: "original" };
    }
    return { kind: "encoded", bytes: new Uint8Array(await blob.arrayBuffer()), type };
  } catch {
    return serverTakes ? { kind: "original" } : { kind: "failed", reason: "decode" };
  } finally {
    decoded.close();
  }
}

/** The longer edges tried for the smaller version of a picture that no longer fits the work. */
const SMALLER_EDGES = [1600, 1240, 1000, 800, 640] as const;
export type Smaller = { bytes: Uint8Array; type: UploadType; width: number };

/** SL-1: the largest smaller version of the picture within `maxBytes`, a screenshot or chart still as PNG; null when none fits. */
export async function prepareSmaller(file: Blob, maxBytes: number, io: ImageIO = browserImageIO): Promise<Smaller | null> {
  let decoded: Decoded | null = null;
  try {
    decoded = await io.decode(file);
    if (decoded === null) return null;
    for (const edge of SMALLER_EDGES) {
      const target = scaledSize(decoded.width, decoded.height, edge);
      const rendered = decoded.render(target.width, target.height);
      const lossless = rendered.hasAlpha() || (file.type !== "image/jpeg" && rendered.isGraphic?.() === true);
      for (const quality of lossless ? [undefined] : JPEG_QUALITIES) {
        const blob = await rendered.encode(lossless ? "image/png" : "image/jpeg", quality);
        if (blob !== null && blob.size <= Math.min(maxBytes, MAX_UPLOAD_BYTES)) {
          return { bytes: new Uint8Array(await blob.arrayBuffer()), type: lossless ? "image/png" : "image/jpeg", width: target.width };
        }
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    decoded?.close();
  }
}

type Source = { source: CanvasImageSource; width: number; height: number; close(): void };

async function decodeSource(file: Blob): Promise<Source | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch { return null; }
  }
  // Every browser the app supports has createImageBitmap; without it the image cannot be read here.
  return null;
}

/** True when any pixel is not fully opaque (every fourth byte of the RGBA data is the alpha). */
export function hasTransparency(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i]! < 255) return true;
  return false;
}

/** True when many pixels equal the one to their left: flat areas, as in a screenshot or a chart. Every fourth row is read. */
export function looksLikeGraphic(rgba: Uint8ClampedArray, width: number): boolean {
  let same = 0;
  let all = 0;
  for (let row = 0; row < rgba.length / 4 / width; row += 4) {
    for (let at = (row * width + 1) * 4; at < (row + 1) * width * 4; at += 4) {
      all += 1;
      if (rgba[at] === rgba[at - 4] && rgba[at + 1] === rgba[at - 3] && rgba[at + 2] === rgba[at - 2]) same += 1;
    }
  }
  return all > 0 && same / all >= FLAT_SHARE;
}

export const browserImageIO: ImageIO = {
  async decode(file) {
    const source = await decodeSource(file);
    if (source === null || source.width < 1 || source.height < 1) { source?.close(); return null; }
    return {
      width: source.width,
      height: source.height,
      close: source.close,
      render(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (context === null) throw new Error("no_canvas");
        context.drawImage(source.source, 0, 0, width, height);
        // JPEG has no alpha, so only a PNG or WebP can need the PNG branch.
        const canTransparent = file.type !== "image/jpeg";
        let data: Uint8ClampedArray | null = null;
        const pixels = () => (data ??= context.getImageData(0, 0, width, height).data);
        return {
          hasAlpha: () => canTransparent && hasTransparency(pixels()),
          isGraphic: () => looksLikeGraphic(pixels(), width),
          encode: (type, quality) => new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality)),
        };
      },
    };
  },
};

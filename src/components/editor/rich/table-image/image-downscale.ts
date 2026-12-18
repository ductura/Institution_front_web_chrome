/**
 * ED-OGL-4: a picked image is made fit for the server in the browser, so the contract (png or jpeg, up to 5 MiB)
 * needs no change. PNG, JPEG and WebP up to 12 MB are accepted as the picked file; the longer edge is scaled down to
 * 2000 px (never up) and the picture is drawn on a canvas and encoded again, as JPEG (quality 0.85, then 0.75 and
 * 0.65 while it is over the limit) or as PNG when it has transparency or is a PNG that is smaller as PNG. The
 * encoding drops Exif/GPS and text metadata. The size, type and quality choices are pure functions; the browser
 * (decode, canvas) sits behind `ImageIO` so tests can supply their own.
 */

export const MAX_PICKED_BYTES = 12 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_EDGE = 2000;
export const JPEG_QUALITIES = [0.85, 0.75, 0.65] as const;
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
export type Rendered = { hasAlpha(): boolean; encode(type: UploadType, quality?: number): Promise<Blob | null> };
export type Decoded = { width: number; height: number; render(width: number, height: number): Rendered; close(): void };
export type ImageIO = { decode(file: Blob): Promise<Decoded | null> };

/** The smallest sensible encoding of the picture within `maxBytes`, stepping the JPEG quality down; null when none fits. */
export async function encodeWithin(rendered: Rendered, sourceIsPng: boolean, maxBytes: number = MAX_UPLOAD_BYTES): Promise<Blob | null> {
  if (rendered.hasAlpha()) {
    const png = await rendered.encode("image/png");
    return png !== null && png.size <= maxBytes ? png : null;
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
 * What goes to the server: the picked bytes as they are (a PNG or JPEG already within the edge and size limits, whose
 * metadata the caller still strips), or the scaled and encoded picture. A file the browser cannot decode goes on only
 * when it is a PNG or JPEG the server takes as it is.
 */
export async function prepareImage(file: Blob, io: ImageIO = browserImageIO): Promise<Prepared> {
  const sourceIsPng = file.type === "image/png";
  const serverTakes = (sourceIsPng || file.type === "image/jpeg") && file.size <= MAX_UPLOAD_BYTES;
  let decoded: Decoded | null = null;
  try { decoded = await io.decode(file); } catch { decoded = null; }
  if (decoded === null) return serverTakes ? { kind: "original" } : { kind: "failed", reason: "decode" };
  try {
    const target = scaledSize(decoded.width, decoded.height);
    if (serverTakes && target.width === decoded.width && target.height === decoded.height) return { kind: "original" };
    const blob = await encodeWithin(decoded.render(target.width, target.height), sourceIsPng);
    if (blob === null) return { kind: "failed", reason: "size" };
    return { kind: "encoded", bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type === "image/png" ? "image/png" : "image/jpeg" };
  } catch {
    return { kind: "failed", reason: "decode" };
  } finally {
    decoded.close();
  }
}

type Source = { source: CanvasImageSource; width: number; height: number; close(): void };

async function decodeSource(file: Blob): Promise<Source | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch { /* the <img> fallback below */ }
  }
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return null;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    return null;
  }
}

/** True when any pixel is not fully opaque (every fourth byte of the RGBA data is the alpha). */
export function hasTransparency(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i]! < 255) return true;
  return false;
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
        return {
          hasAlpha: () => canTransparent && hasTransparency(context.getImageData(0, 0, width, height).data),
          encode: (type, quality) => new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality)),
        };
      },
    };
  },
};

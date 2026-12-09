// SIG-EDITOR-WEB: the picture's size is read from its PNG or JPEG header, so a picture too large to draw is refused
// before the browser decodes it (createImageBitmap decodes the whole picture into memory).

/** Largest picture drawn in the editor, in pixels (50 MP), and its longest side; the same limits as the server. */
export const MAX_IMAGE_PIXELS = 50_000_000;
export const MAX_IMAGE_SIDE = 20_000;

export type PixelSize = { readonly width: number; readonly height: number };

/** Width and height from the header of a PNG or JPEG; null when the bytes are neither or the header is cut short. */
export function headerSize(bytes: Uint8Array): PixelSize | null {
  const at = (i: number): number => bytes[i] ?? 0;
  const word = (i: number): number => (at(i) << 8) | at(i + 1);
  // PNG: the signature, then the IHDR chunk with width and height as big-endian 32-bit numbers.
  if (bytes.length >= 24 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47 && at(12) === 0x49 && at(13) === 0x48 && at(14) === 0x44 && at(15) === 0x52) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  // JPEG: walk the segments to the first frame header (SOF0 to SOF15, without DHT, JPG and DAC).
  if (bytes.length >= 4 && at(0) === 0xff && at(1) === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (at(i) !== 0xff) return null;
      const marker = at(i + 1);
      if (marker === 0xff) { i += 1; continue; } // fill byte before a marker
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { i += 2; continue; } // markers without a length
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { height: word(i + 5), width: word(i + 7) };
      const length = word(i + 2);
      if (length < 2) return null;
      i += 2 + length;
    }
  }
  return null;
}

/** True when the header gives a size the editor may decode and draw. */
export function fitsToDraw(bytes: Uint8Array): boolean {
  const size = headerSize(bytes);
  return size !== null && size.width > 0 && size.height > 0 && size.width <= MAX_IMAGE_SIDE && size.height <= MAX_IMAGE_SIDE && size.width * size.height <= MAX_IMAGE_PIXELS;
}

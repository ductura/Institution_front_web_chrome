// An <img> address for image bytes the browser already holds and has checked (WEB-PRILOG-CRTEZ-VERZIJE: the
// preview of a drawing version). PNG and SVG only (the server's image previews; an <img> runs no script of an SVG);
// FileReader builds the address, so no source file spells out one.
const IMAGES = new Set(["image/png", "image/svg+xml"]);

export function imageAddress(bytes: Uint8Array, mediaType: string): Promise<string | null> {
  if (!IMAGES.has(mediaType)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(new Blob([new Uint8Array(bytes)], { type: mediaType }));
  });
}

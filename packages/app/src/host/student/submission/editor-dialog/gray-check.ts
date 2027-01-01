// ED-NOV-18: warns about a picture whose colours merge when printed in black and white. Advice only.
// Charts and diagrams are judged (a few flat colours cover them); photographs are left alone.
import type { Editor } from "@tiptap/core";

export type GrayImages = { readonly count: number; readonly pos: number };

const FLAT_COLOURS = 8;
const FLAT_SHARE = 0.8;
const MIN_SHARE = 0.02;
const APART = 100; // RGB distance at which two colours read as different
const MERGED = 1.25; // luminance contrast below which their grays read as one
const SIDE = 128;

function luminance([r, g, b]: readonly number[]): number {
  const linear = (v: number) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!);
}

/** `rgba` as ImageData holds it; see-through pixels count as the white of the paper. */
export function mergesInGray(rgba: ArrayLike<number>): boolean {
  const buckets = new Map<number, [number, number, number, number]>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3]! / 255;
    const [r, g, b] = [0, 1, 2].map((c) => Math.round(rgba[i + c]! * a + 255 * (1 - a))) as [number, number, number];
    const key = (r >> 4 << 8) | (g >> 4 << 4) | (b >> 4);
    const sum = buckets.get(key) ?? [0, 0, 0, 0];
    buckets.set(key, [sum[0] + r, sum[1] + g, sum[2] + b, sum[3] + 1]);
  }
  const total = Math.floor(rgba.length / 4);
  const top = [...buckets.values()].sort((x, y) => y[3] - x[3]).slice(0, FLAT_COLOURS);
  if (top.reduce((n, c) => n + c[3], 0) < total * FLAT_SHARE) return false;
  const colours = top.filter((c) => c[3] >= total * MIN_SHARE).map((c) => [c[0] / c[3], c[1] / c[3], c[2] / c[3]] as const);
  return colours.some((x, i) => colours.slice(i + 1).some((y) => {
    if (Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < APART) return false;
    const [lx, ly] = [luminance(x), luminance(y)];
    return (Math.max(lx, ly) + 0.05) / (Math.min(lx, ly) + 0.05) < MERGED;
  }));
}

// The sheet draws each picture on a canvas (image-view); it stays hidden until its bytes are drawn.
function pixelsOf(picture: HTMLCanvasElement): ArrayLike<number> | null {
  if (picture.hidden || !picture.width || !picture.height) return null;
  const scale = Math.min(1, SIDE / Math.max(picture.width, picture.height));
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(picture.width * scale));
  small.height = Math.max(1, Math.round(picture.height * scale));
  const context = small.getContext("2d");
  if (context === null) return null;
  context.imageSmoothingEnabled = false; // smoothing would invent colours along the edges
  context.drawImage(picture, 0, 0, small.width, small.height);
  return context.getImageData(0, 0, small.width, small.height).data;
}

/** The pictures on the sheet that lose their colours' meaning in gray; a picture not yet loaded is skipped. */
export function grayImagesOf(editor: Editor, read: (picture: HTMLCanvasElement) => ArrayLike<number> | null = pixelsOf): GrayImages | null {
  let found: GrayImages | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== "image") return;
    const dom = editor.view.nodeDOM(pos);
    const picture = dom instanceof Element ? dom.querySelector("canvas") : null;
    const pixels = picture && read(picture);
    if (pixels && mergesInGray(pixels)) found = { count: (found?.count ?? 0) + 1, pos: found?.pos ?? pos };
  });
  return found;
}

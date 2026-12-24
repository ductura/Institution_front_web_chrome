import type { ImageCrop } from "@/domain/document/schema";

import { NO_CROP } from "./image-ops";

/** Longest side of a preview copy; the sheet's own picture keeps every pixel. */
const PREVIEW_EDGE = 960;

/**
 * Copies a picture already drawn on the sheet onto a preview canvas, scaled down and, with `crop`, cut to the kept area.
 * The page never makes an address of the picture, so a preview is always a copy of the canvas. False when nothing is drawn.
 */
export function copyPicture(from: HTMLCanvasElement | null, to: HTMLCanvasElement, crop: ImageCrop = NO_CROP): boolean {
  if (from === null || from.hidden || !from.width || !from.height) return false;
  const x = (from.width * crop.left) / 100;
  const y = (from.height * crop.top) / 100;
  const width = (from.width * (100 - crop.left - crop.right)) / 100;
  const height = (from.height * (100 - crop.top - crop.bottom)) / 100;
  const scale = Math.min(1, PREVIEW_EDGE / Math.max(width, height));
  to.width = Math.max(1, Math.round(width * scale));
  to.height = Math.max(1, Math.round(height * scale));
  const context = to.getContext("2d");
  if (!context) return false;
  context.drawImage(from, x, y, width, height, 0, 0, to.width, to.height);
  return true;
}

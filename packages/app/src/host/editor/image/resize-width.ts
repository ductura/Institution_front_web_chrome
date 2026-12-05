// Drag handle of an image (prototype rich.js 60-61): the width the pointer's distance moved gives. The bounds are
// those of the Uže/Šire controls (clampWidth in image-ops). A centred picture grows on both sides, so the pointer
// moves it twice as far; a picture on the right grows to the left, so the direction turns round.
import { clampWidth } from "../../../../../../src/components/editor/rich/table-image/image-ops.ts";

export type DragAlign = "left" | "center" | "right";

const FACTOR: Readonly<Record<DragAlign, number>> = { left: 1, center: 2, right: -1 };

/** The new width in percent of the figure: `startPx` the picture's width at the start, `dx` the pointer's move. */
export function widthFromDrag(startPx: number, dx: number, align: DragAlign, fullPx: number): number {
  if (!(fullPx > 0) || !Number.isFinite(startPx) || !Number.isFinite(dx)) return clampWidth(100);
  return clampWidth(((startPx + dx * FACTOR[align]) / fullPx) * 100);
}

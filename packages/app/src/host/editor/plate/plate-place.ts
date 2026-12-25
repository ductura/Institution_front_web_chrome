/** Where the plate of an object stands and when the mouse counts as near it: plain rules, apart from React. */
export type Box = { left: number; top: number; right: number; bottom: number };
type Size = { width: number; height: number };

const EDGE = 6;
/** Room between the plate and the text, kept free for the handles of the rows. */
export const HANDLES = 22;
/** How far beside, above and below the object the mouse still counts. */
const BESIDE = 28, OVER = 6;

const within = (at: { x: number; y: number }, box: Box) => at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom;

/** Near the object, near its open plate, or on the way between them. */
export function isNear(at: { x: number; y: number }, object: Box, plate: Box | null): boolean {
  if (within(at, { top: object.top - OVER, left: object.left - BESIDE, right: object.right + BESIDE, bottom: object.bottom + OVER })) return true;
  return plate !== null && within(at, {
    top: Math.min(plate.top, object.top) - EDGE, left: plate.left - EDGE, right: Math.max(plate.right, object.left), bottom: Math.max(plate.bottom, object.bottom) + EDGE,
  });
}

/**
 * The left edge of the upright plate: in the left margin of the sheet, or else beside the sheet; null when neither has
 * the room (the plate then goes to the foot of the stage). It never lies over the text: the right side is the comments'.
 */
export function plateColumn(textLeft: number, sheetLeft: number, stage: Box, width: number): number | null {
  const inMargin = textLeft - HANDLES - width;
  if (inMargin >= Math.max(sheetLeft, stage.left) + 2) return inMargin;
  const beside = Math.min(sheetLeft - EDGE, textLeft - HANDLES) - width;
  return beside >= stage.left + 2 ? beside : null;
}

/** The top of the upright plate: level with the first row, and along the part of a tall object that is in sight. */
export function plateTop(first: number, object: Box, height: number, stage: Box): number | null {
  if (object.bottom <= stage.top || object.top >= stage.bottom) return null;
  const inSight = Math.max(first, stage.top + EDGE);
  const withObject = Math.min(inSight, Math.max(first, object.bottom - height));
  // In a very low window it runs out at the bottom, never over the bar above the stage.
  return Math.min(withObject, Math.max(stage.top + EDGE, stage.bottom - height - EDGE));
}

/** The arrows, Home and End along the tools; null for any other key. */
export function plateMoveTarget(at: number, count: number, key: string, upright: boolean): number | null {
  if (count === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === (upright ? "ArrowDown" : "ArrowRight")) return (at + 1) % count;
  if (key === (upright ? "ArrowUp" : "ArrowLeft")) return (at - 1 + count) % count;
  return null;
}

/** Where a menu of the plate opens: away from the object, beside an upright plate and over a lying one. */
export function plateMenuPlace(tool: Box, plate: Box, upright: boolean, size: Size, viewport: Size): { x: number; y: number } {
  const keep = (at: number, length: number, room: number) => Math.max(EDGE, Math.min(at, room - length - EDGE));
  if (!upright) return { x: keep(tool.left, size.width, viewport.width), y: Math.max(EDGE, plate.top - EDGE - size.height) };
  const left = plate.left - EDGE - size.width;
  return { x: left >= EDGE ? left : keep(plate.right + EDGE, size.width, viewport.width), y: keep(tool.top, size.height, viewport.height) };
}

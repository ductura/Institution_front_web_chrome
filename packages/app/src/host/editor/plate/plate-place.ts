/** Where the plate of an object stands and when the mouse counts as near it: plain rules, apart from React. */
export type Box = { left: number; top: number; right: number; bottom: number };

const GAP = 6, EDGE = 8, REACH = 28;

const within = (at: { x: number; y: number }, box: Box, reach: number) =>
  at.x >= box.left - reach && at.x <= box.right + reach && at.y >= box.top - reach && at.y <= box.bottom + reach;

/** Near the object, near its plate, or on the way between them. */
export function isNear(at: { x: number; y: number }, object: Box, plate: Box | null): boolean {
  if (within(at, object, REACH)) return true;
  if (!plate) return false;
  return within(at, { left: plate.left, right: plate.right, top: Math.min(plate.top, object.top), bottom: Math.max(plate.bottom, object.bottom) }, EDGE);
}

/**
 * Over the middle of the object's upper edge, title and all; under its lower edge when there is no room above. An object
 * taller than the stage has both edges out of sight: then along the top of the stage, or its foot when the cell that is
 * being written stands there. Null: the object is out of sight.
 */
export function platePlace(object: Box, size: { width: number; height: number }, stage: Box, written: Box | null): { x: number; y: number } | null {
  if (object.bottom <= stage.top || object.top >= stage.bottom) return null;
  const middle = (Math.max(object.left, stage.left) + Math.min(object.right, stage.right)) / 2;
  const x = Math.max(stage.left + EDGE, Math.min(middle - size.width / 2, stage.right - size.width - EDGE));
  const above = object.top - GAP - size.height, below = object.bottom + GAP;
  if (above >= stage.top + 2) return { x, y: above };
  if (below + size.height <= stage.bottom - 2) return { x, y: below };
  const top = stage.top + GAP, foot = stage.bottom - GAP - size.height;
  const covers = written !== null && written.top < top + size.height + GAP && written.bottom > stage.top;
  return { x, y: covers ? foot : top };
}

/** Left, Right, Home and End along the tools; null for any other key. */
export function plateMoveTarget(at: number, count: number, key: string): number | null {
  if (count === 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowRight") return (at + 1) % count;
  if (key === "ArrowLeft") return (at - 1 + count) % count;
  return null;
}

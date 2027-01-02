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
  if (plate === null) return false;
  if (within(at, {
    top: Math.min(plate.top, object.top) - EDGE, left: plate.left - EDGE, right: Math.max(plate.right, object.left), bottom: Math.max(plate.bottom, object.bottom) + EDGE,
  })) return true;
  // An object lower than its plate: a straight way from any part of it to the lower tools runs under the object, at most
  // along the line from its far corner to the foot of the plate.
  if (plate.bottom <= object.bottom || at.y < object.bottom || at.x < plate.right || at.x > object.right) return false;
  return at.y <= object.bottom + (plate.bottom - object.bottom) * (object.right - at.x) / (object.right - plate.right);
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

/** Narrower than this a message is a column of single words. */
const SAYS_LEAST = 130;

/**
 * The room for a message before the upright plate: null when it stands there as it is, the width it narrows to, or
 * "after" when it must go to the other side. `plateLeft` is in window pixels, `width` and the answer in the page's own.
 */
export function saysRoom(plateLeft: number, width: number, zoom = 1): number | "after" | null {
  const room = Math.floor(plateLeft / zoom - EDGE - 4);
  if (width <= room) return null;
  return room >= SAYS_LEAST ? room : "after";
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

/** What a menu must leave in sight: the object if it can, or else the chosen part of it, between the edges of the stage. */
export type Clear = { object: Box; chosen: Box; ceiling: number; floor: number };

/** How far the stage must go for the chosen part to be in sight at all; nothing when it is, or when it fills the stage. */
function reveal({ chosen, ceiling, floor }: Clear): number {
  const above = chosen.top < ceiling, below = chosen.bottom > floor;
  if (above === below) return 0;
  return above ? chosen.top - EDGE - ceiling : Math.min(chosen.bottom + EDGE - floor, chosen.top - EDGE - ceiling);
}
const raised = (box: Box, by: number): Box => ({ top: box.top - by, bottom: box.bottom - by, left: box.left, right: box.right });

/**
 * Where a menu of the plate opens: away from the object, beside an upright plate and over a lying one. Where it would
 * lie on the object it goes under or over it, or over the rest of it; `scroll` is how far the sheet must go up first.
 */
export function plateMenuPlace(tool: Box, plate: Box, upright: boolean, size: Size, viewport: Size, clear?: Clear): { x: number; y: number; scroll: number } {
  const keep = (at: number, length: number, room: number) => Math.max(EDGE, Math.min(at, room - length - EDGE));
  const level = keep(tool.top, size.height, viewport.height), left = plate.left - EDGE - size.width;
  const x = !upright ? keep(tool.left, size.width, viewport.width) : left >= EDGE ? left : keep(plate.right + EDGE, size.width, viewport.width);
  const first = clear ? reveal(clear) : 0;
  if (upright && (left >= EDGE || !clear)) return { x, y: level, scroll: first };
  const above = Math.max(EDGE, plate.top - EDGE - size.height);
  if (!clear) return { x, y: above, scroll: 0 };
  const { ceiling } = clear, object = raised(clear.object, first), chosen = raised(clear.chosen, first);
  const lowest = Math.max(EDGE, viewport.height - EDGE - size.height);
  if (upright) for (const box of [object, chosen]) {
    const under = Math.max(box.bottom, ceiling) + EDGE, over = box.top - EDGE - size.height;
    if (under <= lowest) return { x, y: under, scroll: first };
    if (over >= ceiling && over <= lowest) return { x, y: over, scroll: first };
  }
  // The object comes above the menu, but the chosen part of it stays under the ceiling.
  const y = upright ? lowest : above;
  return { x, y, scroll: first + Math.max(0, Math.min(object.bottom + EDGE - y, chosen.top - EDGE - ceiling)) };
}

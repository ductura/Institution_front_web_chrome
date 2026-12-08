// The logic of the left glass rail (VIZ-TRAKA-STAKLO): widths, the drag, the keys, the memory.
// Pure functions, so the rail's rules are tested without a browser. Constants and rules are the
// approved prototype's (koncepti/staklo-2/traka.html).

/** The narrow rail: the icons only. */
export const RAIL_MIN = 64;
/** The wide rail's usual width, and what a double click returns to. */
export const RAIL_DEFAULT = 232;
/** The widest the rail goes. */
export const RAIL_MAX = 300;
/** From this width the rail is "wide" (labels shown); below it, a release snaps to RAIL_MIN. */
export const RAIL_THRESHOLD = 120;
/** The drag is pulled to RAIL_DEFAULT within this many pixels. */
export const RAIL_MAGNET = 14;
/** The drawer's width on a phone. */
export const DRAWER_WIDTH = 288;
/** Keyboard steps of the handle: an arrow, and an arrow with Shift. */
export const KEY_STEP = 16;
export const KEY_STEP_SHIFT = 48;
/** Windows from which the rail is a desktop one (1100) and a tablet one (641, DIZ-TRAKA-TABLET); below, the drawer. */
export const DESKTOP_FROM = 1100;
export const TABLET_FROM = 641;

export type RailMode = "desktop" | "tablet" | "mobile";

/** The rail's mode for a window width: the memory of the width holds on the desktop only. */
export function modeForWidth(windowWidth: number): RailMode {
  if (windowWidth >= DESKTOP_FROM) return "desktop";
  if (windowWidth >= TABLET_FROM) return "tablet";
  return "mobile";
}

export function clampRail(width: number): number {
  return Math.min(RAIL_MAX, Math.max(RAIL_MIN, width));
}

/** Wide means the labels show: the rail is at least RAIL_THRESHOLD wide. */
export function isWide(width: number): boolean {
  return width >= RAIL_THRESHOLD;
}

/**
 * The live width during a drag by `dx` pixels from `start`: beyond the ends it gives a quarter of the
 * pull (a rubber band), and near RAIL_DEFAULT it is pulled to it.
 */
export function dragWidth(start: number, dx: number): number {
  let width = start + dx;
  if (width < RAIL_MIN) width = RAIL_MIN + (width - RAIL_MIN) * 0.25;
  else if (width > RAIL_MAX) width = RAIL_MAX + (width - RAIL_MAX) * 0.25;
  if (Math.abs(width - RAIL_DEFAULT) <= RAIL_MAGNET) return RAIL_DEFAULT;
  return width;
}

/** The width after a release: below the threshold the rail is narrow, otherwise a whole pixel in range. */
export function settleWidth(width: number): number {
  return width < RAIL_THRESHOLD ? RAIL_MIN : Math.round(clampRail(width));
}

/** The handle's keys; null for a key that is not one of them. */
export function keyWidth(width: number, key: string, shift: boolean): number | null {
  const step = shift ? KEY_STEP_SHIFT : KEY_STEP;
  switch (key) {
    case "ArrowRight":
      return width < RAIL_THRESHOLD ? RAIL_THRESHOLD : clampRail(width + step);
    case "ArrowLeft":
      return width - step < RAIL_THRESHOLD ? RAIL_MIN : width - step;
    case "Home":
      return RAIL_MIN;
    case "End":
      return RAIL_MAX;
    default:
      return null;
  }
}

/** Enter on the handle: a wide rail folds to the narrow one, a narrow one opens to the last wide width. */
export function toggledWidth(width: number, lastWide: number): number {
  return isWide(width) ? RAIL_MIN : isWide(lastWide) ? lastWide : RAIL_DEFAULT;
}

/** The last wide width, kept for the next opening: the new width if it is wide, else the old one. */
export function nextLastWide(width: number, lastWide: number): number {
  return isWide(width) ? width : lastWide;
}

/** What the handle's separator tells assistive technology. */
export function railValueText(width: number, collapsed: string): string {
  return isWide(width) ? `${Math.round(width)} px` : collapsed;
}

/**
 * The edge swipe of the phone's drawer: `progress` is how much of it is out (0 to 1), `velocity` the
 * last movement in px/ms (positive: opening). A fast flick follows its direction, a slow one the half.
 */
export function drawerShouldOpen(progress: number, velocity: number): boolean {
  if (Math.abs(velocity) > 0.5) return velocity > 0;
  return progress > 0.5;
}

export const RAIL_MEMORY_KEY = "ductura-traka";

export type RailMemory = { width: number; wide: boolean };

/** The memory as it is stored: the last wide width and whether the rail was wide. */
export function serializeMemory(memory: RailMemory): string {
  return JSON.stringify({ w: Math.round(memory.width), siroka: memory.wide });
}

/** A stored memory, or null when there is none or it is not one of ours (never throws). */
export function parseMemory(raw: string | null): RailMemory | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { w, siroka } = value as { w?: unknown; siroka?: unknown };
    if (typeof w !== "number" || !Number.isFinite(w) || typeof siroka !== "boolean") return null;
    const width = clampRail(Math.round(w));
    return { width: isWide(width) ? width : RAIL_DEFAULT, wide: siroka };
  } catch {
    return null;
  }
}

/** The width the rail starts at: the remembered one on the desktop, the narrow one on a tablet. */
export function startWidth(mode: RailMode, memory: RailMemory | null): number {
  if (mode !== "desktop") return RAIL_MIN;
  if (memory === null) return RAIL_DEFAULT;
  return memory.wide ? memory.width : RAIL_MIN;
}

/** Reads the memory; storage that is blocked or full is "no memory". */
export function readMemory(storage: Pick<Storage, "getItem"> | null): RailMemory | null {
  try {
    return storage === null ? null : parseMemory(storage.getItem(RAIL_MEMORY_KEY));
  } catch {
    return null;
  }
}

/** Writes the memory on the desktop only; a tablet's and a phone's width is never kept. */
export function writeMemory(storage: Pick<Storage, "setItem"> | null, mode: RailMode, memory: RailMemory): void {
  if (mode !== "desktop" || storage === null) return;
  try {
    storage.setItem(RAIL_MEMORY_KEY, serializeMemory(memory));
  } catch {
    // Storage blocked or full: the rail still works for this page.
  }
}

/** The hint at the handle comes after this wait (ms) of the pointer resting on it. */
export const HINT_DELAY = 500;

/** Where the marks of the drag stand: "Uska", "Široka", "Najšira" are at 64, 232 and 300 px. */
export const RAIL_MARKS: readonly number[] = [RAIL_MIN, RAIL_DEFAULT, RAIL_MAX];

/** The rail is on its wide mark (the magnet holds it there). */
export function isSnapped(width: number): boolean {
  return width === RAIL_DEFAULT;
}

/**
 * Whether the mark `index` (0 Uska, 1 Široka, 2 Najšira) is hidden at this width: a mark that the rail
 * has passed lies inside it and hides; "Uska" stays while the rail is under the threshold.
 */
export function markHidden(index: number, width: number): boolean {
  const at = RAIL_MARKS[index];
  if (at === undefined) return true;
  if (index === 0 && width < RAIL_THRESHOLD) return false;
  return width > at + 8;
}

/** The number of a badge: nothing for zero or less, "99+" above 99. */
export function badgeText(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "";
  return count > 99 ? "99+" : String(Math.floor(count));
}

/** The way a width change moves: the rail widens (spring), narrows (fast) or stays. */
export function widthChange(from: number, to: number): "widen" | "narrow" | "none" {
  if (to === from) return "none";
  return to > from ? "widen" : "narrow";
}

/** The page's slide (FLIP): how far its left edge moved, so it can start there and glide to 0. */
export function flipOffset(before: number, after: number): number {
  return Math.round(before - after);
}

/** A group (Ostalo) is open from the start when the page belongs to one of its places. */
export function groupStartsOpen(hrefs: readonly string[], current: string | undefined): boolean {
  return current !== undefined && hrefs.includes(current);
}

/** The row an arrow key moves to in a list of `count` rows (wrapping), or null for any other key. */
export function rowFor(key: string, index: number, count: number): number | null {
  if (count === 0) return null;
  switch (key) {
    case "ArrowDown":
      return index < 0 ? 0 : (index + 1) % count;
    case "ArrowUp":
      return index < 0 ? count - 1 : (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

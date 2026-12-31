// ED-KRUG-01: where the dot and the ring stand and what the pointer is on. The numbers are those of the
// approved prototype (ductura/.github, prototipovi/editor-krug/krug.html). Everything is in one px space.

export type RingPlace = {
  /** The dot's centre: the place on the sheet the page remembers, so it stays there when the sheet scrolls. */
  x: number;
  y: number;
  /** The upper and lower edge of the marked text; the ring opens beside it, not over it. */
  textStart: number;
  textEnd: number;
  /** The sides of the sheet; the ring stays between them. */
  left: number;
  right: number;
  /** Where the scrolled area begins; the dot hides above it. */
  ceiling: number;
  /** Where it ends (a phone has its bottom bar there); absent: the window's edge. */
  floor?: number;
  /** The right edge of the marked text; given when the ring should rather stand beside it than over the next lines. */
  textRight?: number;
};
export type Size = { width: number; height: number };
type Spot = { x: number; y: number };

const PHONE = 760;
const isPhone = (view: Size) => view.width <= PHONE;

/** The dot stands beside the pointer, not under it; under a finger it would not be seen, so it goes lower. */
export function besidePointer(event: { clientX: number; clientY: number; pointerType?: string }): Spot {
  const touch = event.pointerType === "touch";
  return { x: event.clientX + (touch ? 0 : 16), y: event.clientY + (touch ? 38 : 22) };
}

const floorOf = (place: RingPlace, view: Size) => Math.min(place.floor ?? view.height, view.height);

/** A place makes the ring smaller where the whole of it would not fit between its ceiling and its floor. */
export function ringRadius(view: Size, place?: RingPlace): number {
  const r = isPhone(view) ? Math.min(168, (view.width - 54) / 2) : 160;
  return place ? Math.min(r, Math.max(96, (floorOf(place, view) - place.ceiling - 24) / 2)) : r;
}

export function dotSpot(place: RingPlace, view: Size): Spot & { visible: boolean } {
  return {
    x: Math.max(28, Math.min(place.x, view.width - 28)),
    y: place.y,
    visible: place.y > place.ceiling + 10 && place.y < view.height - 10,
  };
}

const fitsAbove = (place: RingPlace, r: number) => place.textStart - 2 * r - 30 > place.ceiling;

/** How far the sheet has to scroll so that the ring fits below the marked text; 0 when it fits somewhere already. */
export function roomNeeded(place: RingPlace, view: Size): number {
  const r = ringRadius(view, place);
  const floor = floorOf(place, view);
  const missing = place.textEnd + 2 * r + 30 - floor;
  if (missing <= 0 || fitsAbove(place, r)) return 0;
  return Math.min(missing, Math.max(0, place.textStart - place.ceiling - 16));
}

/** The ring's centre: below the marked text, above it when there is no room, beside the dot in a long selection. */
export function ringSpot(place: RingPlace, view: Size): Spot {
  const r = ringRadius(view, place);
  const floor = floorOf(place, view);
  const dot = dotSpot(place, view);
  const { textStart, textEnd, textRight } = place;
  if (textRight !== undefined && !isPhone(view) && textRight + 2 * r + 26 <= view.width) {
    const middle = (textStart + textEnd) / 2;
    return { x: textRight + r + 18, y: Math.max(place.ceiling + r + 8, Math.min(middle, floor - r - 12)) };
  }
  const tall = textEnd - textStart;
  let y = textEnd + r + 18;
  if (fitsAbove(place, r) && (y + r > floor - 8 || (dot.y - textStart < textEnd - dot.y && tall > 150))) y = textStart - r - 18;
  else if (tall > 220 && y - dot.y > r + 90) y = dot.y + r + 6;
  if (y + r > floor - 8) y = floor - r - 12;
  const margin = r + (isPhone(view) ? 27 : 34);
  const x = place.right - place.left < 2 * margin ? (place.left + place.right) / 2 : Math.max(place.left + margin, Math.min(dot.x, place.right - margin));
  // A sheet narrower than the ring may stand at the side of the window; the ring still fits the window.
  return { x: Math.max(r + 8, Math.min(x, view.width - r - 8)), y };
}

/** The angle of the middle of part `i`; the first part is at the top. */
export const angleOf = (i: number, count: number): number => -Math.PI / 2 + (i * 2 * Math.PI) / count;

/** The part in the direction of (dx, dy) from the centre, or from where a drag began; -1 for none. */
export function partAt(dx: number, dy: number, count: number, r: number, dragged: boolean): number {
  const far = Math.hypot(dx, dy);
  if (count === 0 || far < (dragged ? 24 : r * 0.37) || (!dragged && far > r + 34)) return -1;
  return Math.round(((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI)) * count + count) % count;
}

const point = (r: number, a: number, digits = 1) => `${(r * Math.cos(a)).toFixed(digits)} ${(r * Math.sin(a)).toFixed(digits)}`;

/** One part of the ring, with an even gap to its neighbours. */
export function wedgePath(i: number, count: number, r: number): string {
  const half = Math.PI / count;
  const from = angleOf(i, count) - half;
  const to = angleOf(i, count) + half;
  const inner = r * 0.39;
  const outer = r - 8;
  const gapIn = 6.5 / inner;
  const gapOut = 6.5 / outer;
  return `M${point(inner, from + gapIn)}L${point(outer, from + gapOut)}A${outer} ${outer} 0 0 1 ${point(outer, to - gapOut)}L${point(inner, to - gapIn)}A${inner} ${inner} 0 0 0 ${point(inner, from + gapIn)}Z`;
}

/** The short arc in the middle that points at the chosen part (drawn at angle 0 and turned). */
export const needlePath = (r: number): string => `M${point(r * 0.325, -0.32)}A${r * 0.325} ${r * 0.325} 0 0 1 ${point(r * 0.325, 0.32)}`;

/** One petal of the dot; the dot has as many as the ring has parts. */
export function petalPath(i: number, count: number): string {
  const half = Math.PI / count - 0.27;
  const a = angleOf(i, count);
  return `M${point(10.5, a - half, 2)}A10.5 10.5 0 0 1 ${point(10.5, a + half, 2)}`;
}

/** The needle's next angle in degrees: the shorter way round from `from`. */
export function needleTurn(from: number, i: number, count: number): number {
  const to = (i * 360) / count - 90;
  return from + ((((to - from) % 360) + 540) % 360) - 180;
}

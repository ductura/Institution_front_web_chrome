/**
 * ED-POB-87: rows and columns that change place. A merged cell is never cut: the lines it spans move together and
 * nothing lands between them. A header stays the first row.
 */
import type { TableRect } from "./table-range";

export type LineAxis = "row" | "column";
const ends = (box: TableRect, axis: LineAxis): [number, number] => [box[axis], box[axis] + (axis === "row" ? box.rowSpan : box.columnSpan)];

/** The lines `[from, to)` that move with line `at`: itself and all that merged cells tie to it. */
export function linesTogether(boxes: readonly TableRect[], axis: LineAxis, at: number): [number, number] {
  let from = at, to = at + 1;
  for (let grew = true; grew;) {
    grew = false;
    for (const box of boxes) {
      const [a, b] = ends(box, axis);
      if (a >= to || b <= from || (a >= from && b <= to)) continue;
      from = Math.min(from, a);
      to = Math.max(to, b);
      grew = true;
    }
  }
  return [from, to];
}

/** The borders (0 is before the first line, `count` after the last) where moved lines may land. */
export function openBorders(boxes: readonly TableRect[], axis: LineAxis, count: number, header: boolean): number[] {
  const first = header && axis === "row" ? linesTogether(boxes, "row", 0)[1] : 0;
  return Array.from({ length: count + 1 }, (_, n) => n)
    .filter((n) => n >= first && !boxes.some((box) => { const [a, b] = ends(box, axis); return a < n && n < b; }));
}

/** The order of lines after `[from, to)` go to `border`; null when nothing changes or it may not go there. */
export function movedOrder(boxes: readonly TableRect[], axis: LineAxis, count: number, header: boolean, at: number, border: number): number[] | null {
  const [from, to] = linesTogether(boxes, axis, at);
  const open = openBorders(boxes, axis, count, header);
  if (!open.includes(border) || !open.includes(from) || (border >= from && border <= to)) return null;
  const lines = Array.from({ length: count }, (_, n) => n);
  const moved = lines.slice(from, to);
  const rest = [...lines.slice(0, from), ...lines.slice(to)];
  const place = border > from ? border - moved.length : border;
  return [...rest.slice(0, place), ...moved, ...rest.slice(place)];
}

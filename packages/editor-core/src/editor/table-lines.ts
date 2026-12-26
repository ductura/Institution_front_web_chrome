/**
 * ED-POB-87: rows and columns that change place. A merged cell is never cut: the lines it spans move together and
 * nothing lands between them. A header stays the first row.
 */
import { COLUMN_WIDTH_UNIT, MIN_COLUMN_WIDTH } from "../document/document/schema";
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

/** Any widths as the shares a v5 table keeps (contract v5 §2.5): whole numbers with one fixed sum, none too narrow. */
export function columnShares(widths: readonly number[]): number[] {
  const total = COLUMN_WIDTH_UNIT * widths.length;
  const narrow = new Set<number>();
  let exact: number[] = [];
  for (let grew = true; grew;) {
    grew = false;
    const room = total - MIN_COLUMN_WIDTH * narrow.size;
    const sum = widths.reduce((all, one, n) => (narrow.has(n) ? all : all + one), 0);
    exact = widths.map((one, n) => (narrow.has(n) ? MIN_COLUMN_WIDTH : sum > 0 ? (one / sum) * room : room / (widths.length - narrow.size)));
    exact.forEach((one, n) => { if (one < MIN_COLUMN_WIDTH) { narrow.add(n); grew = true; } });
  }
  const shares = exact.map(Math.floor);
  const left = total - shares.reduce((all, one) => all + one, 0);
  const byRest = exact.map((one, n) => [n, one - shares[n]!] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  for (const [n] of byRest.slice(0, left)) shares[n]! += 1;
  return shares;
}

/** The border between two columns moves by `by` shares: one side takes what the other gives; the rest stay as they are. */
export function moveColumnBorder(shares: readonly number[], border: number, by: number): number[] {
  const left = shares[border - 1], right = shares[border];
  if (left === undefined || right === undefined) return [...shares];
  const step = Math.max(MIN_COLUMN_WIDTH - left, Math.min(right - MIN_COLUMN_WIDTH, Math.round(by)));
  return shares.map((one, n) => (n === border - 1 ? one + step : n === border ? one - step : one));
}

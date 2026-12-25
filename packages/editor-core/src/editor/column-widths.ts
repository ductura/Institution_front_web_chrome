/**
 * ED-POB-65: arithmetic of the widths of a table's columns (contract v5 §2.5): one integer per column, 100 for an equal
 * one, always the sum 100 × columns. No widths at all means equal columns, so equal ones are never stored.
 */
import { COLUMN_WIDTH_UNIT, MIN_COLUMN_WIDTH } from "../document/document/schema";

/** How near an equal width a dragged edge jumps to it. */
const SNAP = 4;

export const equalWidths = (columns: number): number[] => Array.from({ length: columns }, () => COLUMN_WIDTH_UNIT);

/** What the document stores: nothing for equal columns. */
export const storedWidths = (widths: readonly number[]): number[] | null =>
  widths.every((width) => width === COLUMN_WIDTH_UNIT) ? null : [...widths];

/** The edge after column `index` moved by `delta`; it only borrows from the next column. */
export function moveEdge(widths: readonly number[], index: number, delta: number, min = MIN_COLUMN_WIDTH, snap = false): number[] {
  const a = widths[index], b = widths[index + 1];
  if (a === undefined || b === undefined || !Number.isFinite(delta)) return [...widths];
  const both = a + b;
  const near = (width: number) => snap && Math.abs(width - COLUMN_WIDTH_UNIT) <= SNAP;
  let width = Math.round(a + delta);
  if (near(width)) width = COLUMN_WIDTH_UNIT;
  else if (near(both - width)) width = both - COLUMN_WIDTH_UNIT;
  else if (snap && Math.abs(2 * width - both) <= 2 * SNAP) width = Math.round(both / 2);
  // A column that is already narrower than the limit may stay so, but gets no narrower.
  const low = Math.min(min, a), high = both - Math.min(min, b);
  width = Math.max(low, Math.min(high, width));
  return widths.map((own, at) => (at === index ? width : at === index + 1 ? both - width : own));
}

/** The widths in their ratio, as integers with the sum the contract asks for and none below the limit. */
export function fitted(ratio: readonly number[]): number[] {
  const total = COLUMN_WIDTH_UNIT * ratio.length, sum = ratio.reduce((all, one) => all + one, 0);
  if (ratio.length === 0 || !(sum > 0)) return equalWidths(ratio.length);
  // Columns at the limit give nothing more, so the others share what is left; at most one round per column.
  const low = new Set<number>();
  for (;;) {
    const rest = total - low.size * MIN_COLUMN_WIDTH;
    const free = ratio.reduce((all, one, at) => (low.has(at) ? all : all + one), 0);
    const share = (at: number) => (ratio[at]! * rest) / free;
    const under = ratio.findIndex((_, at) => !low.has(at) && share(at) < MIN_COLUMN_WIDTH);
    if (under >= 0) { low.add(under); continue; }
    const out = ratio.map((_, at) => (low.has(at) ? MIN_COLUMN_WIDTH : Math.floor(share(at))));
    let left = total - out.reduce((all, one) => all + one, 0);
    const byRemainder = ratio.map((_, at) => at).filter((at) => !low.has(at)).sort((x, y) => (share(y) % 1) - (share(x) % 1) || x - y);
    for (const at of byRemainder) { if (left <= 0) break; out[at]! += 1; left -= 1; }
    return out;
  }
}

/** Column `index` as wide as asked; the others keep their ratio in what is left. */
export function withWidth(widths: readonly number[], index: number, width: number): number[] {
  const total = COLUMN_WIDTH_UNIT * widths.length, others = widths.length - 1;
  const own = widths[index];
  if (own === undefined || others < 1 || !Number.isFinite(width)) return [...widths];
  const asked = Math.max(MIN_COLUMN_WIDTH, Math.min(total - others * MIN_COLUMN_WIDTH, Math.round(width)));
  const scale = (total - asked) / (total - own);
  return fitted(widths.map((one, at) => (at === index ? asked : one * scale)));
}

/** A new column is an equal one; the others keep their ratio. */
export const widthsWithColumn = (widths: readonly number[], at: number): number[] => [...widths.slice(0, at), COLUMN_WIDTH_UNIT, ...widths.slice(at)];
export const widthsWithoutColumn = (widths: readonly number[], at: number): number[] => fitted(widths.filter((_, index) => index !== at));

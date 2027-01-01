// ED-POB-88: a table sorted by a column, and the sum or average of a column written as an ordinary number. Both run only
// when the student asks; the number is text like any other and does not change by itself.
import { parseHrDate } from "@ductura/ui";
import { coveredCells, reorderLines, setCellText, type Cell, type Rect, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";

/** A number as it stands in the text: `units` over 10^`decimals`, so that adding never drifts. */
type Decimal = { readonly units: bigint; readonly decimals: number; readonly group: string };
const NUMBER = /^([+-]?)(\d+|\d{1,3}(?:([. \u00a0\u202f])\d{3})(?:\3\d{3})*)(?:,(\d+))?$/u;

/** A number written the Croatian way: decimal comma, thousands in groups by a dot or a space. */
export function decimalOf(cell: string): Decimal | null {
  const match = NUMBER.exec(cell.trim().replace("\u2212", "-"));
  if (!match) return null;
  const whole = match[2]!.replace(/\D/gu, ""), fraction = match[4] ?? "";
  const units = BigInt(whole + fraction);
  return { units: match[1] === "-" ? -units : units, decimals: fraction.length, group: match[3] ?? "" };
}

function written(units: bigint, decimals: number, group: string): string {
  const digits = String(units < 0n ? -units : units).padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals), fraction = digits.slice(digits.length - decimals);
  return (units < 0n ? "-" : "") + (group ? whole.replace(/\B(?=(?:\d{3})+$)/gu, group) : whole) + (fraction && `,${fraction}`);
}

/** A row the student named as a total: it stays under the sorted rows and is not counted again. */
const TOTAL = /^\s*(?:sve)?(?:ukupno|zbroj|prosjek|suma)(?![\p{L}\d])/iu;
const isTotal = (row: readonly string[]) => TOTAL.test(row[0] ?? "");

const dateOf = (cell: string): number | null => {
  const iso = parseHrDate(cell);
  return iso === null ? null : Number(iso.replaceAll("-", ""));
};
const amountOf = (cell: string): number | null => {
  const number = decimalOf(cell.replace(/\s*%$/u, ""));
  return number && Number(number.units) / 10 ** number.decimals;
};

/** The Croatian alphabet (č, ć, dž, đ, lj, nj, š, ž each in its place), and numbers inside a text by their size. */
const alphabet = new Intl.Collator("hr", { numeric: true });

function comparerOf(cells: readonly string[]): (a: string, b: string) => number {
  const filled = cells.filter((cell) => cell !== "");
  for (const read of [amountOf, dateOf]) if (filled.every((cell) => read(cell) !== null)) return (a, b) => read(a)! - read(b)!;
  return alphabet.compare;
}

/** The rows a sort may move: the chosen ones, or all under the heading but the totals at the end. */
function sortable(table: TableState, rect: Rect): { first: number; end: number } {
  const chosen = rect.rowSpan > 1;
  const first = Math.max(chosen ? rect.row : 0, table.header ? 1 : 0);
  let end = chosen ? rect.row + rect.rowSpan : table.rows.length;
  while (!chosen && end > first && isTotal(table.rows[end - 1]!)) end -= 1;
  return { first, end };
}

export type SortRefusal = "few" | "merged";
export function sortRefusal(table: TableState, rect: Rect): SortRefusal | null {
  const { first, end } = sortable(table, rect);
  if (end - first < 2) return "few";
  // A cell over more rows ties them together, and one over more columns is mostly the name of the rows under it.
  return (table.merges ?? []).some((m) => m.row < end && m.row + m.rowSpan > first) ? "merged" : null;
}

/** The table by the order of `cell`'s column, empty cells last, equal rows as they stood; `cell` goes with its row. */
export function sortByColumn(table: TableState, cell: Cell, rect: Rect, down: boolean): { table: TableState; cell: Cell; changed: boolean } | null {
  if (sortRefusal(table, rect)) return null;
  const { first, end } = sortable(table, rect);
  const text = (n: number) => table.rows[n]![cell.column]!.trim();
  const lines = Array.from({ length: end - first }, (_, n) => first + n);
  const compare = comparerOf(lines.map(text));
  const sorted = [...lines].sort((a, b) => {
    const one = text(a), other = text(b);
    if (one === "" || other === "") return Number(one === "") - Number(other === "");
    return down ? compare(other, one) : compare(one, other);
  });
  const order = table.rows.map((_, n) => (n >= first && n < end ? sorted[n - first]! : n));
  const changed = order.some((from, n) => from !== n);
  return { table: changed ? reorderLines(table, "row", order) : table, cell: { ...cell, row: order.indexOf(cell.row) }, changed };
}

export type Total = "sum" | "average";
/** What `total` of the numbers above `cell` is, written as they are; null when `cell` is taken or what stands above is not all numbers. */
export function totalAbove(table: TableState, total: Total, cell: Cell): { text: string; count: number; rounded: boolean } | null {
  if (table.rows[cell.row]![cell.column]!.trim() !== "" || coveredCells(table).has(`${cell.row},${cell.column}`)) return null;
  const above = table.rows.slice(table.header ? 1 : 0, cell.row).filter((row) => !isTotal(row)).map((row) => row[cell.column]!).filter((text) => text.trim() !== "");
  const numbers = above.map(decimalOf);
  if (numbers.length === 0 || numbers.includes(null)) return null;
  const all = numbers as Decimal[];
  const own = Math.max(...all.map((n) => n.decimals));
  const group = all.find((n) => n.group)?.group ?? "";
  const sum = all.reduce((so, n) => so + n.units * 10n ** BigInt(own - n.decimals), 0n);
  const count = all.length;
  if (total === "sum") return { text: written(sum, own, group), count, rounded: false };
  // At least two decimals, rounded half away from zero; none that say nothing.
  let decimals = Math.max(own, 2);
  const scaled = sum * 10n ** BigInt(decimals - own), many = BigInt(count);
  const size = scaled < 0n ? -scaled : scaled;
  let units = (size * 2n + many) / (many * 2n);
  const rounded = size % many !== 0n;
  while (!rounded && decimals > own && units % 10n === 0n) { units /= 10n; decimals -= 1; }
  return { text: written(scaled < 0n ? -units : units, decimals, group), count, rounded };
}

export function withTotal(table: TableState, total: Total, cell: Cell): TableState | null {
  const value = totalAbove(table, total, cell);
  return value && setCellText(table, cell, value.text);
}

/**
 * ED-POB-138: the numbers under the heading of `cell`'s column (or of the chosen rows) written with the same number of
 * decimals, rounded half away from zero. A percent sign stays; text, empty and merged-over cells are left as they are.
 */
export function roundColumn(table: TableState, cell: Cell, rect: Rect, decimals: number): { table: TableState; count: number; changed: number } {
  const chosen = rect.rowSpan > 1;
  const first = Math.max(chosen ? rect.row : 0, table.header ? 1 : 0);
  const end = chosen ? rect.row + rect.rowSpan : table.rows.length;
  let next = table, count = 0, changed = 0;
  for (let row = first; row < end; row += 1) {
    const text = table.rows[row]![cell.column]!.trim();
    const percent = /\s*%$/u.exec(text)?.[0] ?? "";
    const number = decimalOf(text.slice(0, text.length - percent.length));
    if (!number) continue;
    count += 1;
    const size = number.units < 0n ? -number.units : number.units;
    const shift = 10n ** BigInt(Math.abs(number.decimals - decimals));
    const units = number.decimals > decimals ? (size * 2n + shift) / (shift * 2n) : size * shift;
    let value = written(number.units < 0n ? -units : units, decimals, number.group);
    if (text.startsWith("\u2212")) value = value.replace("-", "\u2212");
    if (value + percent === text) continue;
    next = setCellText(next, { row, column: cell.column }, value + percent);
    changed += 1;
  }
  return { table: next, count, changed };
}

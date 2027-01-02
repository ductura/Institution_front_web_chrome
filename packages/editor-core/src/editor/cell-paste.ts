// ED-POB-86: the table view and the source observer independently plan the same paste.
// Never pad a short record: that could erase a neighbour the author did not copy.
import { isAllowedText } from "../document/document/forbidden";
import { COLUMN_WIDTH_UNIT, MAX_TABLE_CELLS, MAX_TABLE_CELL_CODE_POINTS } from "../document/document/schema";
import { readCellRange } from "./table-reader";
import { readable } from "../document/document/validate-table-look";
import { withKeptFormulas } from "./kept-fields";

type Cell = { row: number; column: number };
type Plan = { rows: string[][]; attrs: Record<string, unknown>; replace: boolean };

/** A rectangular TSV range. A final line ending closes a row, not another empty cell. */
function readRange(text: string): string[][] | null {
  const grid: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false, closed = false, cells = 0;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i <= text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === undefined) return null;
      if (ch === '"') {
        if (text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        value += ch === "\r" || ch === "\n" || ch === "\t" ? " " : ch;
      }
    } else if (ch === undefined || ch === "\t" || ch === "\r" || ch === "\n") {
      // Quoted spaces are data. Only an unquoted field follows the ordinary cell trim.
      const field = closed ? value : value.trim();
      if (++cells > MAX_TABLE_CELLS || (field && !isAllowedText(field, MAX_TABLE_CELL_CODE_POINTS))) return null;
      row.push(field);
      value = "";
      closed = false;
      if (ch === "\t") continue;
      if (row.length < 2 || (grid.length && grid[0]!.length !== row.length)) return null;
      grid.push(row);
      row = [];
      if (ch === "\r" && text[i + 1] === "\n") i++;
      if (i + 1 === text.length) break;
    } else if (closed) return null;
    else if (ch === '"' && value === "") quoted = true;
    else value += ch;
    // At most two UTF-16 units per code point. Bound even an unfinished quoted field.
    if (value.length > 2 * MAX_TABLE_CELL_CODE_POINTS) return null;
  }
  return grid.length ? grid : null;
}

/** Prefer the lossless TSV representation (including quoted spaces). Otherwise a
 * Word table can carry a single column or no plain text at all. Never interpret
 * literal HTML in text/plain. A malformed table must fail as a whole. */
export type CellRangeInput = string | { readonly html: string };

export function cellRangeInput(data: DataTransfer, plain: string): CellRangeInput | null {
  if (plain.includes("\t")) return plain;
  const html = data.getData("text/html");
  return html && /<table[\s>]/iu.test(html) ? { html } : null;
}

/** Start at the event's cell, extend only at the bottom and right, keep all existing layout. */
export function planCellPaste(attrs: Readonly<Record<string, unknown>>, at: Cell, input: CellRangeInput): Plan | null {
  const grid = typeof input === "string" ? readRange(input) : readCellRange(input.html);
  if (!grid) return null;
  const old = attrs.rows as readonly (readonly string[])[];
  const { row, column } = at;
  if (!Number.isInteger(row) || !Number.isInteger(column) || old[row]?.[column] === undefined) return null;
  const bottom = row + grid.length, right = column + grid[0]!.length;
  const height = Math.max(old.length, bottom), width = Math.max(old[0]!.length, right);
  if (width * height > MAX_TABLE_CELLS) return null;
  const merges = (attrs.merges ?? []) as readonly (Cell & { rowSpan: number; columnSpan: number })[];
  if (merges.some((m) => m.row < bottom && m.row + m.rowSpan > row && m.column < right && m.column + m.columnSpan > column)) return null;
  const rows = Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => old[r]?.[c] ?? ""));
  let replace = false;
  grid.forEach((line, r) => line.forEach((value, c) => {
    const target = rows[row + r]!;
    if (target[column + c] && target[column + c] !== value) replace = true;
    target[column + c] = value;
  }));
  const next: Record<string, unknown> = { ...attrs, rows };
  const more = width - old[0]!.length;
  if (more) {
    if (Array.isArray(attrs.columnWidths)) next.columnWidths = [...attrs.columnWidths, ...Array<number>(more).fill(COLUMN_WIDTH_UNIT)];
    if (Array.isArray(attrs.columnAligns)) next.columnAligns = [...attrs.columnAligns, ...Array<string>(more).fill("left")];
    if (Array.isArray(attrs.columnFormats)) next.columnFormats = [...attrs.columnFormats, ...Array<string>(more).fill("")];
    const widths = Array.isArray(next.columnWidths) ? next.columnWidths as number[] : undefined;
    if (typeof attrs.widthPercent === "number" && !readable(attrs.widthPercent, width, widths)) return null;
  }
  if (height > old.length && Array.isArray(attrs.rowHeights)) {
    next.rowHeights = [...attrs.rowHeights, ...Array<number>(height - old.length).fill(0)];
  }
  return { rows, attrs: withKeptFormulas(attrs, next), replace };
}

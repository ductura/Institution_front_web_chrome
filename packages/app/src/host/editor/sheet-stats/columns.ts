// LM-N1-WEB: chosen columns of one sheet as plain values, and the bridge to the server analysis (descriptive,
// frequencies, correlation), which is reused through the CSV reader so the contract limits and checks stay in one
// place. Pure. Nothing is dropped silently: a formula error is refused with its cell.
import {
  computeSheet,
  formatCellRef,
  parseCellRef,
  roundResult,
  type Sheet,
} from "../../../../../editor-core/src/sheet/index.ts";
import { parseDataset, type ParsedDataset } from "../../analysis/dataset/parse-csv";

export type Value = number | string | null;
export type Column = { readonly name: string; readonly values: readonly Value[]; readonly refs: readonly string[] };
export type ReadColumns =
  | { readonly ok: true; readonly columns: readonly Column[] }
  | { readonly ok: false; readonly code: "unknownColumn" | "formulaError"; readonly ref: string };

const letters = (column: number) => formatCellRef({ row: 1, column }).replace(/\d+$/, "");

/**
 * The values of the chosen columns (1-based). With `header`, row 1 names the columns. A data row is a row with any
 * filled cell in the sheet, so a respondent who skipped the chosen questions counts as missing and the unused rows
 * under the table do not. Text is trimmed and empty text is missing.
 */
export function readColumns(sheet: Sheet, chosen: readonly number[], header: boolean): ReadColumns {
  const computed = computeSheet(sheet);
  const bad = chosen.find((c) => !Number.isInteger(c) || c < 1 || c > sheet.columns);
  if (bad !== undefined) return { ok: false, code: "unknownColumn", ref: String(bad) };
  const valueAt = (ref: string): Value | { error: string } => {
    const result = computed[ref];
    if (result?.type === "error") return { error: ref };
    const raw = result === undefined ? (sheet.cells[ref]?.value ?? null) : result.value;
    if (typeof raw === "number") return roundResult(raw);
    const text = raw?.trim() ?? "";
    return text === "" ? null : text;
  };
  const rows = [...new Set(Object.keys(sheet.cells).map((ref) => parseCellRef(ref)!.row))]
    .filter((row) => !header || row > 1)
    .sort((a, b) => a - b);
  const columns: Column[] = [];
  for (const column of chosen) {
    let name = letters(column);
    if (header) {
      const head = valueAt(`${name}1`);
      if (head !== null && typeof head === "object") return { ok: false, code: "formulaError", ref: head.error };
      if (head !== null) name = String(head);
    }
    const values: Value[] = [];
    const refs: string[] = [];
    for (const row of rows) {
      const ref = formatCellRef({ row, column });
      const value = valueAt(ref);
      if (value !== null && typeof value === "object") return { ok: false, code: "formulaError", ref: value.error };
      values.push(value);
      refs.push(ref);
    }
    columns.push({ name, values, refs });
  }
  return { ok: true, columns };
}

const quoted = (value: Value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

/** The data set for `analysis.runs.post` (frequencies, descriptive, correlation), checked like an uploaded CSV. */
export function toDataset(columns: readonly Column[]): ParsedDataset {
  const length = columns[0]?.values.length ?? 0;
  const lines = [columns.map((c) => quoted(c.name)).join(";")];
  for (let row = 0; row < length; row += 1) lines.push(columns.map((c) => quoted(c.values[row] ?? null)).join(";"));
  return parseDataset(lines.join("\n"));
}

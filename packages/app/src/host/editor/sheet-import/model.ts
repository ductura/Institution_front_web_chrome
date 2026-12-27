// TABLICA-XLSX-CSV-UVOZ-WEB: from raw cells (a CSV or one .xlsx sheet) to the sheet the editor holds, and the plan for
// putting it into a work. Pure. The limits are the sheet model's own (200 rows, 26 columns, 3000 filled cells, 1000
// characters in a cell): a file over any of them is refused whole and the answer says which and by how much. Nothing is
// ever cut to fit.
import {
  MAX_CELL_TEXT_LENGTH,
  MAX_SHEET_COLUMNS,
  MAX_SHEET_FILLED_CELLS,
  MAX_SHEET_ROWS,
  computeSheet,
  formatCellRef,
  parseFormula,
  validateSheetDocument,
  type ComputedCell,
  type FormulaNode,
  type Sheet,
  type SheetCell,
  type SheetDocument,
} from "../../../../../editor-core/src/sheet/index.ts";
import { parseCsv } from "./csv";
import type { ParsedGrid, RawCell, SheetNotes } from "./xlsx";

/** The largest file read at all (the sheet snapshot of a work is itself bounded at 2 MiB). */
export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;
/** Cells a plan writes or clears in one recorded change (the journal accepts at most 1000 steps in one event). */
export const CELLS_PER_CHANGE = 400;

export type ImportNotes = SheetNotes & {
  /** Formulas the sheet keeps and computes. */
  readonly formulasKept: number;
  /** Formulas imported as their last calculated value. */
  readonly formulasAsValues: number;
  /** Formulas with no saved value that the editor cannot hold: their cells stay empty. */
  readonly formulasLost: number;
  /** Text that starts with "=" and was kept as text, not as a formula. */
  readonly formulaLikeText: number;
  /** The first row holds only text while a later row holds a number: it reads as a header and stays row 1. */
  readonly header: boolean;
  /** CSV only: the file was not UTF-8 and was read as Windows-1250. */
  readonly legacyEncoding: boolean;
};

export type ImportedSheet = {
  readonly rows: number;
  readonly columns: number;
  readonly cells: Readonly<Record<string, SheetCell>>;
  readonly filled: number;
  readonly notes: ImportNotes;
};

export type ImportRefusal =
  | { readonly kind: "empty" }
  | { readonly kind: "too_large"; readonly limit: "rows" | "columns" | "cells" | "cell_text"; readonly found: number; readonly allowed: number };

const PLAIN = /^-?\d+(?:\.\d+)?$/;
const GROUPED_HR = /^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/;
const GROUPED_EN = /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

/**
 * A number written in a file, or null when it is text. A decimal comma or point is a decimal separator ("12,5",
 * "12.5"); a group separator needs the other one as the decimal ("1.234,56", "1,234.56") or repeats ("1.234.567").
 * A lone "1.234" is the decimal 1.234, as the editor's own cell input reads it. Leading zeros ("007"), signs other
 * than "-", percents, currencies, exponents and more than 15 digits stay text, so nothing is changed by guessing.
 */
export function parseImportedNumber(raw: string): number | null {
  const text = raw.trim();
  if (text === "" || text.length > 40) return null;
  let plain: string | null = null;
  if (PLAIN.test(text)) plain = text;
  else if (/^-?\d+,\d+$/.test(text)) plain = text.replace(",", ".");
  else if (GROUPED_HR.test(text)) plain = text.replace(/\./g, "").replace(",", ".");
  else if (GROUPED_EN.test(text)) plain = text.replace(/,/g, "");
  if (plain === null) return null;
  const digits = plain.replace(/^-/, "").replace(".", "");
  if (digits.length > 15) return null;
  if (/^-?0\d/.test(plain)) return null;
  const value = Number(plain);
  return Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : null;
}

/** The far corner of everything a formula reads, or null when the editor would show #NAME? or #REF! for it. */
function reach(node: FormulaNode): { rows: number; columns: number } | null {
  switch (node.type) {
    case "bad-name":
    case "bad-ref":
      return null;
    case "ref":
      return { rows: node.at.row, columns: node.at.column };
    case "range":
      return { rows: node.to.row, columns: node.to.column };
    case "number":
    case "text":
      return { rows: 0, columns: 0 };
    default: {
      const parts = node.type === "unary" ? [node.operand] : node.type === "binary" ? [node.left, node.right] : node.args;
      let out = { rows: 0, columns: 0 };
      for (const part of parts) {
        const r = reach(part);
        if (r === null) return null;
        out = { rows: Math.max(out.rows, r.rows), columns: Math.max(out.columns, r.columns) };
      }
      return out;
    }
  }
}

/** Does the editor's result equal what the file last calculated (true and false come out as 1 and 0, so they do not). */
function agrees(computed: ComputedCell | undefined, saved: string | number): boolean {
  if (computed === undefined) return saved === "";
  if (computed.type === "number") return typeof saved === "number" && Math.abs(computed.value - saved) <= 1e-9 * Math.max(1, Math.abs(saved));
  return saved === (computed.type === "error" ? computed.code : computed.value);
}

/** Rounds of "compare and fall back" before every formula is given up (a bound against hostile chains). */
const MAX_CHECK_ROUNDS = 4;

type Kept = { readonly formula: string; readonly saved: string | number | null; readonly rows: number; readonly columns: number };

/**
 * Which formulas the sheet keeps: the editor's parser must accept the text with every name and reference known, and its
 * result must equal the saved one (dates became text and there is no true or false here, so some would not).
 */
function keptFormulas(raw: readonly RawCell[]): Map<string, Kept> {
  const kept = new Map<string, Kept>();
  for (const c of raw) {
    if (c.formula === undefined) continue;
    const parsed = parseFormula(c.formula);
    const far = parsed.ok ? reach(parsed.node) : null;
    if (far !== null) kept.set(formatCellRef({ row: c.row, column: c.column }), { formula: c.formula, saved: c.value, ...far });
  }
  for (let round = 0; kept.size > 0; round += 1) {
    const cells: Record<string, SheetCell> = {};
    for (const c of raw) {
      const ref = formatCellRef({ row: c.row, column: c.column });
      const f = kept.get(ref);
      if (f !== undefined) cells[ref] = { value: null, formula: f.formula };
      else if (c.value !== null) cells[ref] = { value: c.value };
    }
    const size = sizeOf(raw, kept);
    const computed = computeSheet({ id: "import", name: "import", ...size, cells });
    const wrong = [...kept].filter(([ref, f]) => f.saved !== null && !agrees(computed[ref], f.saved)).map(([ref]) => ref);
    if (wrong.length === 0) break;
    if (round === MAX_CHECK_ROUNDS) kept.clear();
    else for (const ref of wrong) kept.delete(ref);
  }
  return kept;
}

/** The sheet is as large as its filled cells and everything its formulas read, so no range ends outside it. */
function sizeOf(raw: readonly RawCell[], kept: ReadonlyMap<string, Kept>): { rows: number; columns: number } {
  let rows = 0;
  let columns = 0;
  for (const c of raw) if (c.value !== null || c.formula !== undefined) { rows = Math.max(rows, c.row); columns = Math.max(columns, c.column); }
  for (const f of kept.values()) { rows = Math.max(rows, f.rows); columns = Math.max(columns, f.columns); }
  return { rows, columns };
}

function build(input: readonly RawCell[], notes: SheetNotes, extra: { legacyEncoding: boolean }, fromText: boolean): ImportedSheet | ImportRefusal {
  // A formula cell with no saved value and no usable formula holds nothing.
  const raw = input.filter((c) => c.value !== null || c.formula !== undefined);
  let rows = 0;
  let columns = 0;
  for (const c of raw) { rows = Math.max(rows, c.row); columns = Math.max(columns, c.column); }
  if (raw.length === 0) return { kind: "empty" };
  if (rows > MAX_SHEET_ROWS) return { kind: "too_large", limit: "rows", found: rows, allowed: MAX_SHEET_ROWS };
  if (columns > MAX_SHEET_COLUMNS) return { kind: "too_large", limit: "columns", found: columns, allowed: MAX_SHEET_COLUMNS };
  if (raw.length > MAX_SHEET_FILLED_CELLS) return { kind: "too_large", limit: "cells", found: raw.length, allowed: MAX_SHEET_FILLED_CELLS };
  const formulas = keptFormulas(raw);
  ({ rows, columns } = sizeOf(raw, formulas));
  const cells: Record<string, SheetCell> = {};
  let formulaLikeText = 0;
  let lost = input.length - raw.length;
  for (const c of raw) {
    const ref = formatCellRef({ row: c.row, column: c.column });
    const kept = formulas.get(ref);
    if (kept !== undefined) { cells[ref] = { value: null, formula: kept.formula }; continue; }
    let value = c.value;
    if (value === null || value === "") { if (c.value === null) lost += 1; continue; }
    if (typeof value === "string") {
      if ([...value].length > MAX_CELL_TEXT_LENGTH) return { kind: "too_large", limit: "cell_text", found: [...value].length, allowed: MAX_CELL_TEXT_LENGTH };
      if (fromText) {
        const number = parseImportedNumber(value);
        if (number !== null) value = number;
      }
      if (typeof value === "string" && value.startsWith("=")) formulaLikeText += 1;
    } else if (!Number.isFinite(value)) continue;
    cells[ref] = { value };
  }
  const filled = Object.keys(cells).length;
  if (filled === 0) return { kind: "empty" };
  const header = readsAsHeader(raw);
  const formulaNotes = { formulasKept: formulas.size, formulasAsValues: Math.max(0, notes.formulas - formulas.size - lost), formulasLost: lost };
  return { rows, columns, cells, filled, notes: { ...notes, ...formulaNotes, formulaLikeText, header, legacyEncoding: extra.legacyEncoding } };
}

function readsAsHeader(raw: readonly RawCell[]): boolean {
  const first = raw.filter((c) => c.row === Math.min(...raw.map((r) => r.row)));
  if (first.length === 0 || first.some((c) => typeof c.value !== "string" || parseImportedNumber(c.value) !== null)) return false;
  const top = first[0]!.row;
  return raw.some((c) => c.row > top && (typeof c.value === "number" || parseImportedNumber(String(c.value)) !== null));
}

const NO_NOTES: SheetNotes = { merged: 0, formulas: 0, dates: 0, errors: 0 };

/** CSV text to a sheet: every field is text unless it reads as a number (see parseImportedNumber). */
export function importCsvText(text: string, legacyEncoding = false): ImportedSheet | ImportRefusal {
  const { rows } = parseCsv(text);
  const raw: RawCell[] = [];
  // More rows than the limit are refused by build(); the scan stops early so a huge file is not walked twice.
  for (let r = 0; r < rows.length; r += 1) {
    const line = rows[r]!;
    for (let c = 0; c < line.length; c += 1) {
      const field = line[c]!;
      if (field.trim() !== "") raw.push({ row: r + 1, column: c + 1, value: field });
    }
    if (raw.length > MAX_SHEET_FILLED_CELLS * 4) break;
  }
  return build(raw, NO_NOTES, { legacyEncoding }, true);
}

/** One parsed .xlsx sheet to a sheet. Numbers stay as they are in the file; text stays text. */
export function importParsedGrid(grid: ParsedGrid): ImportedSheet | ImportRefusal {
  return build(grid.cells, grid.notes, { legacyEncoding: false }, false);
}

export const isRefusal = (x: ImportedSheet | ImportRefusal): x is ImportRefusal => "kind" in x;

// ---------------------------------------------------------------------------------------------------------------
// The plan: consecutive documents, each reachable from the one before by a change the journal can record (at most one
// row or one column added or removed, or a batch of cell steps). The first is the work as it is.

function withSheet(doc: SheetDocument, id: string, change: (s: Sheet) => Sheet): SheetDocument {
  return { ...doc, sheets: doc.sheets.map((s) => (s.id === id ? change(s) : s)) };
}

/**
 * The documents that replace the whole content of one sheet with an imported one: the old cells are cleared in batches,
 * the sheet is resized one line at a time (rows first), then the new cells are written in batches. The last document is
 * the work with that sheet equal to the import in size and cells; its name and id stay. Null when the sheet is unknown
 * or a result would not validate.
 */
export function planReplace(doc: SheetDocument, sheetId: string, imported: ImportedSheet): SheetDocument[] | null {
  const target = doc.sheets.find((s) => s.id === sheetId);
  if (target === undefined) return null;
  const plan: SheetDocument[] = [];
  let current = doc;
  const push = (next: SheetDocument): boolean => {
    if (!validateSheetDocument(next).ok) return false;
    plan.push(next);
    current = next;
    return true;
  };
  const sheetOf = () => current.sheets.find((s) => s.id === sheetId)!;
  const old = Object.keys(target.cells);
  for (let i = 0; i < old.length; i += CELLS_PER_CHANGE) {
    const drop = new Set(old.slice(i, i + CELLS_PER_CHANGE));
    if (!push(withSheet(current, sheetId, (s) => ({ ...s, cells: Object.fromEntries(Object.entries(s.cells).filter(([ref]) => !drop.has(ref))) })))) return null;
  }
  while (sheetOf().rows !== imported.rows) {
    const step = Math.sign(imported.rows - sheetOf().rows);
    if (!push(withSheet(current, sheetId, (s) => ({ ...s, rows: s.rows + step })))) return null;
  }
  while (sheetOf().columns !== imported.columns) {
    const step = Math.sign(imported.columns - sheetOf().columns);
    if (!push(withSheet(current, sheetId, (s) => ({ ...s, columns: s.columns + step })))) return null;
  }
  const refs = Object.keys(imported.cells);
  for (let i = 0; i < refs.length; i += CELLS_PER_CHANGE) {
    const add = refs.slice(i, i + CELLS_PER_CHANGE);
    if (!push(withSheet(current, sheetId, (s) => ({ ...s, cells: { ...s.cells, ...Object.fromEntries(add.map((ref) => [ref, imported.cells[ref]!])) } })))) return null;
  }
  return plan;
}

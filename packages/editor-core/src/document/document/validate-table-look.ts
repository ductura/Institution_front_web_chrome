/**
 * How a table of document v5 stands on the page (docs/contracts/
 * document-schema-v5.md §2.8 to §2.11 of the server): its width and place, the least height
 * of its rows and the alignment of its columns. One look has one writing: a
 * value that says nothing more than its absence is refused, never dropped.
 */
import {
  COLUMN_ALIGNS, CELL_VERTICAL_ALIGNS, TABLE_VERTICAL_ALIGNS, type TableCellAlign, type TableCellFormula,
  COLUMN_WIDTH_UNIT,
  DOCUMENT_SCHEMA_VERSION_V5,
  MAX_ROW_HEIGHT_PT,
  MIN_TABLE_COLUMN_PERCENT,
  MIN_TABLE_WIDTH_PERCENT,
  TABLE_ALIGNS,
  type TableCellCitation,
  type TableLook,
} from "./schema";
import { CITED_SOURCE_FIELDS_V5, validateCitation } from "./validate-citation";
import { parseFormula } from "../../sheet/formula/parse";
import { cellList, isInteger, type Raw } from "./validate-table-v4";
import type { ValidationError, ValidationErrorCode } from "./validate";

/** Checked only against valid rows; `columnWidths` is undefined when absent or itself refused. */
export function validateTableLook(
  raw: Raw,
  path: string,
  rows: readonly (readonly string[])[],
  columnWidths: readonly number[] | undefined,
  covered: ReadonlySet<string>,
  errors: ValidationError[],
): TableLook {
  const look: TableLook = {};
  const read = <K extends keyof TableLook>(
    key: K,
    code: ValidationErrorCode,
    value: (own: unknown) => TableLook[K] | undefined,
  ) => {
    if (!Object.hasOwn(raw, key)) return;
    const valid = value(raw[key]);
    if (valid === undefined) errors.push({ path: `${path}.${key}`, code });
    else look[key] = valid;
  };
  const columns = rows[0]!.length;
  read("widthPercent", "TABLE_WIDTH_INVALID", (own) =>
    isInteger(own, MIN_TABLE_WIDTH_PERCENT, 99) && readable(own, columns, columnWidths)
      ? own
      : undefined,
  );
  // A table as wide as the text has no other place to stand.
  read("align", "TABLE_ALIGN_INVALID", (own) =>
    Object.hasOwn(raw, "widthPercent") ? oneOf(TABLE_ALIGNS, own) : undefined,
  );
  read("rowHeights", "TABLE_ROW_HEIGHTS_INVALID", (own) =>
    listOf(own, rows.length, 0, (height) =>
      isInteger(height, 0, MAX_ROW_HEIGHT_PT) ? height : undefined,
    ),
  );
  read("columnAligns", "TABLE_COLUMN_ALIGNS_INVALID", (own) =>
    listOf(own, columns, "left", (align) => oneOf(COLUMN_ALIGNS, align)),
  );
  read("verticalAlign", "TABLE_VERTICAL_ALIGN_INVALID", (own) => oneOf(TABLE_VERTICAL_ALIGNS, own));
  if (Object.hasOwn(raw, "cellAligns")) {
    const own = cellAligns(raw.cellAligns, `${path}.cellAligns`, rows, covered, errors);
    if (own) look.cellAligns = own;
  }
  if (Object.hasOwn(raw, "cellFormulas")) {
    const own = cellFormulas(raw.cellFormulas, `${path}.cellFormulas`, rows, covered, errors);
    if (own) look.cellFormulas = own;
  }
  if (Object.hasOwn(raw, "cellCitations")) {
    const own = cellCitations(raw.cellCitations, `${path}.cellCitations`, rows, covered, errors);
    if (own) look.cellCitations = own;
  }
  return look;
}

/** §2.15: a cell of the table that no merge covers, with at least one alignment of its own. */
function cellAligns(
  value: unknown,
  path: string,
  rows: readonly (readonly string[])[],
  covered: ReadonlySet<string>,
  errors: ValidationError[],
): TableCellAlign[] | undefined {
  const code = "TABLE_CELL_ALIGNS_INVALID";
  const sides = ["horizontal", "vertical"];
  const items = cellList(value, path, ["column", "row"], code, errors, sides);
  if (!items) return undefined;
  const aligns: TableCellAlign[] = [];
  items.forEach((item, i) => {
    const { row, column } = item;
    const horizontal = oneOf(COLUMN_ALIGNS, item.horizontal);
    const vertical = oneOf(CELL_VERTICAL_ALIGNS, item.vertical);
    if (
      !isInteger(row, 0, rows.length - 1) ||
      !isInteger(column, 0, rows[0]!.length - 1) ||
      covered.has(`${row},${column}`) ||
      (!horizontal && !vertical) ||
      Object.hasOwn(item, "horizontal") !== (horizontal !== undefined) ||
      Object.hasOwn(item, "vertical") !== (vertical !== undefined)
    ) {
      errors.push({ path: `${path}[${i}]`, code });
      return;
    }
    aligns.push({ column, row, ...(horizontal && { horizontal }), ...(vertical && { vertical }) });
  });
  return aligns.length === items.length ? aligns : undefined;
}

/** §2.25: a cell of the table that no merge covers, with a formula of the sheet language. */
function cellFormulas(
  value: unknown,
  path: string,
  rows: readonly (readonly string[])[],
  covered: ReadonlySet<string>,
  errors: ValidationError[],
): TableCellFormula[] | undefined {
  const code = "TABLE_CELL_FORMULAS_INVALID";
  const items = cellList(value, path, ["column", "formula", "row"], code, errors);
  if (!items) return undefined;
  const formulas: TableCellFormula[] = [];
  items.forEach((item, i) => {
    const { row, column, formula } = item;
    if (
      !isInteger(row, 0, rows.length - 1) ||
      !isInteger(column, 0, rows[0]!.length - 1) ||
      covered.has(`${row},${column}`) ||
      typeof formula !== "string" ||
      !parseFormula(formula).ok
    ) {
      errors.push({ path: `${path}[${i}]`, code });
      return;
    }
    formulas.push({ column: column as number, formula, row: row as number });
  });
  return formulas.length === items.length ? formulas : undefined;
}

/** §2.38: a cell of the table that no merge covers, with one citation by the rules of §2.13. */
function cellCitations(
  value: unknown,
  path: string,
  rows: readonly (readonly string[])[],
  covered: ReadonlySet<string>,
  errors: ValidationError[],
): TableCellCitation[] | undefined {
  const code = "TABLE_CELL_CITATIONS_INVALID";
  const fields = [...CITED_SOURCE_FIELDS_V5, "also"];
  const items = cellList(value, path, ["column", "row", "sourceId"], code, errors, fields);
  if (!items) return undefined;
  const citations: TableCellCitation[] = [];
  items.forEach((item, i) => {
    const at = `${path}[${i}]`;
    const { row, column } = item;
    if (
      !isInteger(row, 0, rows.length - 1) ||
      !isInteger(column, 0, rows[0]!.length - 1) ||
      covered.has(`${row},${column}`)
    ) {
      errors.push({ path: at, code });
      return;
    }
    const own = Object.fromEntries(
      fields.flatMap((f) => (Object.hasOwn(item, f) ? [[f, item[f]]] : [])),
    );
    const read = validateCitation(own, at, DOCUMENT_SCHEMA_VERSION_V5, errors);
    if (read === null) return;
    const citation: Omit<typeof read, "type"> & { type?: "citation" } = { ...read };
    delete citation.type;
    citations.push({ column, row, ...citation });
  });
  return citations.length === items.length ? citations : undefined;
}

/** Every column keeps `MIN_TABLE_COLUMN_PERCENT` of the text, its own width and that of the table together. */
export function readable(width: number, columns: number, widths: readonly number[] | undefined): boolean {
  let narrowest = COLUMN_WIDTH_UNIT;
  for (const own of widths ?? []) narrowest = Math.min(narrowest, own);
  return narrowest * width >= MIN_TABLE_COLUMN_PERCENT * COLUMN_WIDTH_UNIT * columns;
}

const oneOf = <T extends string>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((own) => own === value);

/** Exactly `length` valid members, at least one of them other than the one absence means. */
function listOf<T>(
  value: unknown,
  length: number,
  absent: T,
  member: (own: unknown) => T | undefined,
): T[] | undefined {
  if (!Array.isArray(value) || value.length !== length) return undefined;
  const list: T[] = [];
  for (const own of Array.from(value as unknown[])) {
    const valid = member(own);
    if (valid === undefined) return undefined;
    list.push(valid);
  }
  return list.some((own) => own !== absent) ? list : undefined;
}

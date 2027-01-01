// A CSV or .xlsx file as a table of the text document. The file is read by the sheet's reader (read-file.ts, same limits,
// nothing is sent); a CSV field stays as written, an .xlsx cell is shown as the sheet would show it (a formula becomes its
// result). Nothing is cut: a file over a limit is refused whole.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";

import { asOrdinaryImport } from "@/editor";
import { asAppChange } from "@/components/editor/origin/origin-tracker";

import { validBlockAtom } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { MAX_TABLE_CELLS } from "../../../../../editor-core/src/document/document/schema.ts";
import { computeSheet, formatCellRef } from "../../../../../editor-core/src/sheet/index.ts";
import { parseCsv } from "../sheet-import/csv.ts";
import { sheetImportHr } from "../sheet-import/messages.hr.ts";
import type { ImportedSheet } from "../sheet-import/model.ts";
import type { SheetResult } from "../sheet-import/read-file.ts";
import { displayCell } from "../sheet/grid-model.ts";
import { tableImportHr as t } from "./import.messages.hr.ts";
import { tableLimitsHr } from "./table-limits.messages.hr.ts";

export type ImportedTable = { rows: string[][]; header: boolean };
export type TableFromFile = { table: ImportedTable } | { refused: string };

const oneLine = (text: string) => text.replace(/[\r\n\t]+/g, " ").trim();

function cellsOf(sheet: ImportedSheet, csv: string | null): string[][] {
  const written = csv === null ? null : parseCsv(csv).rows;
  const computed = written ? {} : computeSheet({ id: "import", name: "import", rows: sheet.rows, columns: sheet.columns, cells: sheet.cells });
  return Array.from({ length: sheet.rows }, (_, row) => Array.from({ length: sheet.columns }, (_, column) => {
    if (written) return oneLine(written[row]?.[column] ?? "");
    const ref = formatCellRef({ row: row + 1, column: column + 1 });
    return oneLine(displayCell(sheet.cells[ref], computed[ref]).text);
  }));
}

export function tableFromFile(result: SheetResult, csv: string | null): TableFromFile {
  if ("kind" in result) {
    if (result.kind === "failed") return { refused: sheetImportHr.failed[result.reason] };
    if (result.kind === "empty") return { refused: sheetImportHr.empty };
    return { refused: sheetImportHr.tooLarge[result.limit](result.found, result.allowed) };
  }
  if (result.rows * result.columns > MAX_TABLE_CELLS) return { refused: `${tableLimitsHr.size} ${t.nothing}` };
  const table = { rows: cellsOf(result, csv), header: result.rows > 1 && result.notes.header };
  return validBlockAtom("table", { stripes: false, landscape: false, ...table }) ? { table } : { refused: t.refused };
}

/** An imported file, not typing: its own event in the record, and its text takes the kind "imported_file". */
export function insertImportedTable(editor: Editor, table: ImportedTable): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  return editor.chain().focus().insertTable(table).command(({ tr }) => {
    if (tr.docChanged) asAppChange(asOrdinaryImport(closeHistory(tr)), "imported_file");
    return true;
  }).run();
}

export const importedTableNotice = ({ rows }: ImportedTable): string => t.done(rows.length, rows[0]?.length ?? 0);

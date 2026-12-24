// ED-84: tablica u studentskom editoru (v4). Iz unosa dijaloga („svaki redak u novi red, stupci odvojeni
// znakom |”) nastaju retci tablice; provjeru radi isti validator kao dokument (`validBlockAtom`), pa dijalog
// nikad ne ponudi „Umetni” za tablicu koju dokument ne bi prihvatio. Umetanje ide kroz `insertTable`.
import type { Editor } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";

import { tidyText, validBlockAtom, type TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { MAX_FIGURE_TEXT_CODE_POINTS, MAX_TABLE_CELLS } from "../../../../../editor-core/src/document/document/schema.ts";
import { tableHr as t } from "./messages.hr.ts";

export { MAX_FIGURE_TEXT_CODE_POINTS, MAX_TABLE_CELLS };

export type TableAvailability = { enabled: true } | { enabled: false; reason: string };

/** Tablica postoji samo u shemi v4 (blok `table` s poljem `rows`). */
export function supportsTables(schema: Schema, schemaVersion: number | undefined): boolean {
  const node = schema.nodes.table;
  return (schemaVersion === 4 || schemaVersion === 5) && !!node && !node.isInline && !!node.spec.attrs && "rows" in node.spec.attrs && "header" in node.spec.attrs;
}

export function tableAvailability(schema: Schema, schemaVersion: number | undefined, editable: boolean): TableAvailability {
  if (!supportsTables(schema, schemaVersion)) return { enabled: false, reason: t.disabledSchema };
  if (!editable) return { enabled: false, reason: t.disabledReadOnly };
  return { enabled: true };
}

/**
 * Retci iz unosa: prazni retci na rubovima se izostavljaju, ćelije se obrezuju, a kraći retci dopunjuju praznim
 * ćelijama do najšireg. Null kad nema nijedne ćelije s tekstom.
 */
export function parseCells(text: string): string[][] | null {
  const rows = unpaddedRows(text);
  if (rows === null) return null;
  // The cell limit is checked before padding: one wide row among many short ones would otherwise allocate
  // the whole rectangle (millions of cells) on every keystroke before the validator could refuse it.
  if (rows.length > MAX_TABLE_CELLS) return null;
  const width = widthOf(rows);
  if (rows.length * width > MAX_TABLE_CELLS) return null;
  return rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
}

/** Broj ćelija tablice iz unosa (retci × najširi redak), bez dopunjavanja; 0 kad nema ćelije s tekstom. */
export function cellCountOf(text: string): number {
  const rows = unpaddedRows(text);
  return rows === null ? 0 : rows.length * widthOf(rows);
}

/** Najširi redak petljom: `Math.max(...rows)` baca RangeError kad redaka ima više od ~100 000. */
function widthOf(rows: readonly string[][]): number {
  let width = 0;
  for (const row of rows) if (row.length > width) width = row.length;
  return width;
}

function unpaddedRows(text: string): string[][] | null {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  // Edge blank lines are skipped by index: a repeated `shift()` is quadratic on a paste with many blank lines.
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === "") start++;
  while (end > start && lines[end - 1]!.trim() === "") end--;
  if (start === end) return null;
  const rows = lines.slice(start, end).map((line) => line.split("|").map((cell) => cell.trim()));
  return rows.some((row) => row.some((cell) => cell !== "")) ? rows : null;
}

export type TableDraft = { cells: string; header: boolean; title: string; source: string };

/**
 * Unos dijaloga kao `TableInput`, ili null kad ga dokument ne bi prihvatio. Uz `size` (polja "Broj redaka" i
 * "Broj stupaca") i tablica bez teksta ulazi u rad, kao u oglednom radu, a prazni retci na kraju ostaju.
 */
export function tableInputOf(draft: TableDraft, size?: { rows: number; columns: number }): TableInput | null {
  const filled = parseCells(draft.cells);
  if (filled === null && (!size || cellCountOf(draft.cells) > 0)) return null;
  const rows = filled ?? [];
  if (size && size.rows * size.columns <= MAX_TABLE_CELLS) {
    const width = rows[0]?.length ?? size.columns;
    while (rows.length < size.rows) rows.push(Array<string>(width).fill(""));
  }
  const title = tidyText(draft.title);
  const source = tidyText(draft.source);
  const input: TableInput = { rows, header: draft.header, ...(title ? { title } : {}), ...(source ? { source } : {}) };
  return validBlockAtom("table", { stripes: false, landscape: false, ...input }) ? input : null;
}

export function codePoints(value: string): number {
  return Array.from(tidyText(value)).length;
}

export function insertTable(editor: Editor | null, input: TableInput): boolean {
  if (!editor || editor.isDestroyed) return false;
  return editor.chain().focus().insertTable(input).run();
}

/** The same for a table from the clipboard, marked as ProseMirror marks its own paste. */
export const insertPastedTable = (editor: Editor, input: TableInput): boolean =>
  editor.chain().focus().setMeta("paste", true).setMeta("uiEvent", "paste").insertTable(input).run();

export const MAX_GRID_ROWS = 50;
export const MAX_GRID_COLUMNS = 10;

/** The grid the cells text draws (ED-OGL-4): its lines, edge blank ones left out, and the widest line's columns. */
export function gridSizeOf(text: string): { rows: number; columns: number } {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === "") start++;
  while (end > start && lines[end - 1]!.trim() === "") end--;
  let columns = 0;
  for (let i = start; i < end; i++) columns = Math.max(columns, lines[i]!.split("|").length);
  return { rows: end - start, columns };
}

/** The cells text made `rows` x `columns`: what is in the cells stays, new ones are empty, cut ones are lost. */
export function resizeGrid(text: string, rows: number, columns: number): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === "") start++;
  while (end > start && lines[end - 1]!.trim() === "") end--;
  const kept = lines.slice(start, end).map((line) => line.split("|").map((cell) => cell.trim()));
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    const row = kept[r] ?? [];
    out.push(Array.from({ length: columns }, (_, c) => row[c] ?? "").join(" | "));
  }
  return out.join("\n");
}

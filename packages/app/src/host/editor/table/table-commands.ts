// ED-84: tablica u studentskom editoru (v4). TABLICA-IZRADA: u rad ulazi prazna tablica zadane veličine, a tekst se
// upisuje na listu; provjeru radi isti validator kao dokument (`validBlockAtom`).
import type { Editor } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";

import { validBlockAtom, type TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { MAX_TABLE_CELLS } from "../../../../../editor-core/src/document/document/schema.ts";
import { tableHr as t } from "./messages.hr.ts";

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

export const MAX_GRID_ROWS = 50;
export const MAX_GRID_COLUMNS = 10;
export type TableSize = { rows: number; columns: number };

/** An empty table of the asked size, its first row the heading; null when the document would not take it. */
export function emptyTable({ rows, columns }: TableSize): TableInput | null {
  if (rows * columns > MAX_TABLE_CELLS) return null;
  const input: TableInput = { rows: Array.from({ length: rows }, () => Array<string>(columns).fill("")), header: true };
  return validBlockAtom("table", { stripes: false, landscape: false, ...input }) ? input : null;
}

/** Puts an empty table in at the caret; false when the document refuses it. */
export function insertEmptyTable(editor: Editor | null, size: TableSize): boolean {
  const input = emptyTable(size);
  return !!input && !!editor && !editor.isDestroyed && editor.chain().focus().insertTable(input).run();
}

/** The drawn table just before the caret: the one `insertTable` has put in. */
export function tableBeforeCaret(editor: Editor): HTMLElement | null {
  const { $from } = editor.state.selection;
  const before = $from.depth > 0 ? editor.state.doc.resolve($from.before(1)) : null;
  const drawn = before?.nodeBefore?.type.name === "table" ? editor.view.nodeDOM(before.pos - before.nodeBefore.nodeSize) : null;
  return drawn instanceof HTMLElement ? drawn : null;
}

/** The same for a table from the clipboard, marked as ProseMirror marks its own paste. */
export const insertPastedTable = (editor: Editor, input: TableInput): boolean =>
  editor.chain().focus().setMeta("paste", true).setMeta("uiEvent", "paste").insertTable(input).run();

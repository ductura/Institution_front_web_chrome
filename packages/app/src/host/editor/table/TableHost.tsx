"use client";

// The dialog and All Tools insert the same empty table into editable v4 and v5 documents.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { validBlockAtom } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { useTableTools } from "./useTableTools.ts";
import { clampCell, editAtCell, moveAtCell, tableInUse, trackUsedCell, writeTable, type CellEdit, type CellMove } from "./table-edit.ts";
import type { TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { BelowBar } from "../../../../../../src/components/editor/layout-prefs/below-bar.tsx";
import { parsePastedTable, pastedTableNotice } from "./paste-table.ts";
import { askToConvert } from "../convert/ask-to-convert.ts";
import { blockInUse } from "../text-focus.ts";
import { tableHr as t } from "./messages.hr.ts";
import { importedTableNotice, insertImportedTable, type ImportedTable } from "./table-import.ts";
import { insertEmptyTable, insertPastedTable, tableAvailability, tableBeforeCaret, type TableAvailability, type TableSize } from "./table-commands.ts";

export type TableHostApi = {
  availability: TableAvailability;
  /** Otvara dijalog za novu tablicu; false kad je stavka isključena. */
  open: () => boolean;
  /** SVI-ALATI: an empty table of this size, with a head row as in the dialog. */
  insert: (rows: number, columns: number) => boolean;
  /** ED-OGL-4 "Uredi tablicu": opens the dialog for the cell the cursor is in; false when it is in no cell. */
  edit: () => boolean;
  dialog: ReactNode;
};

/** The table and the cell a command may change: none while the student writes in a field beside the sheet. */
const usedTable = (editor: Editor | null) => (editor && !editor.isDestroyed && blockInUse(editor) ? tableInUse(editor) : null);

export function useTableHost(editor: Editor | null, schemaVersion: number | undefined): TableHostApi {
  const live = !!editor && !editor.isDestroyed;
  const availability: TableAvailability = live ? tableAvailability(editor.schema, schemaVersion, editor.isEditable) : { enabled: false, reason: "" };
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const [opened, setOpened] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<TableState | null>(null);
  const [failed, setFailed] = useState(false);
  const { tools, retry } = useTableTools(editor, opened || !!editing, () => {
    setOpened(false);
    setEditing(null);
    setFailed(true);
  });

  // ED-CIJELI (C-60): a table pasted from Excel or Word becomes a table block (v4 only), as in the prototype. It is put in
  // as the editor's own paste, after the source observer saw the event, so its text is recorded as pasted. A paste into a
  // cell never comes here: the table view keeps it. ED-POB-11: "Zalijepi kao običan tekst" (Mod+Shift+V) makes no table;
  // the editor says itself that it reads the paste as text, just before it hands the paste over.
  useEffect(() => {
    if (!editor || editor.isDestroyed || !availability.enabled) return undefined;
    const key = new PluginKey("pastedTable");
    let asText = false;
    editor.registerPlugin(new Plugin({ key, props: {
      handleDOMEvents: { paste: () => { asText = false; return false; } },
      transformPastedText: (text, plain) => { asText = plain; return text; },
      handlePaste: (_view, event) => {
      const data = event.clipboardData;
      if (!data || asText || !available.current) return false;
      const rows = parsePastedTable(data.getData("text/html") || "", data.getData("text/plain") || "");
      if (!rows || !validBlockAtom("table", { stripes: false, landscape: false, rows, header: false })) return false;
      if (insertPastedTable(editor, { rows, header: false })) setNotice(pastedTableNotice(rows));
      return true;
    } } }));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(key); };
  }, [editor, availability.enabled]);

  useEffect(() => (editor && !editor.isDestroyed ? trackUsedCell(editor) : undefined), [editor]);

  const open = useCallback(() => {
    if (!available.current) return false;
    setFailed(false);
    retry();
    setOpened(true);
    return true;
  }, [retry]);

  const edit = useCallback(() => {
    if (!available.current) return false;
    const current = usedTable(editor);
    if (!current) return false;
    setFailed(false);
    retry();
    setEditing(current.table);
    return true;
  }, [editor, retry]);
  /** Closes the dialog and puts the cursor back in the cell, or in the text when that cell is not drawn. */
  const closeEdit = (back = tableInUse(editor)) => {
    setEditing(null);
    // The page behind the dialog takes the focus only once the dialog is gone.
    requestAnimationFrame(() => {
      if (!editor || editor.isDestroyed) return;
      const drawn = back?.grid.isConnected ? back.grid.querySelector<HTMLElement>(`[data-row="${back.cell.row}"][data-col="${back.cell.column}"]`) : null;
      if (drawn) drawn.focus(); else editor.commands.focus();
    });
  };
  const confirmEdit = (action: CellEdit): boolean => {
    const current = usedTable(editor);
    const done = current && available.current ? editAtCell(current.table, action, current.cell) : null;
    if (!current || !done || !writeTable(editor, done.table, current.target)) return false;
    const said = { rowAdd: t.rowAdded, columnAdd: t.columnAdded, rowDelete: t.rowDeleted, columnDelete: t.columnDeleted }[action];
    setNotice(`${said(done.line + 1)} ${t.editDone(done.table.rows.length, done.table.rows[0]!.length)}`);
    closeEdit({ ...current, table: done.table, cell: clampCell(done.table, current.cell) });
    return true;
  };
  const confirmMove = (move: CellMove): boolean => {
    const current = usedTable(editor);
    const done = current && available.current ? moveAtCell(current.table, move, current.cell) : null;
    if (!current || !done || !writeTable(editor, done.table, current.target)) return false;
    setNotice(move === "rowUp" || move === "rowDown" ? t.rowMoved(done.cell.row + 1) : t.columnMoved(done.cell.column + 1));
    closeEdit({ ...current, ...done });
    return true;
  };
  const close = () => { setOpened(false); if (editor && !editor.isDestroyed) editor.commands.focus(); };
  /** The dialog is done: the writing goes on in the first cell, once the window that held the focus is gone. */
  const inserted = (editor: Editor) => {
    setOpened(false);
    const drawn = tableBeforeCaret(editor);
    requestAnimationFrame(() => drawn?.querySelector<HTMLElement>("[data-row]")?.focus());
  };
  const confirm = (size: TableSize): boolean => {
    if (!editor || !available.current || !insertEmptyTable(editor, size)) return false;
    inserted(editor);
    return true;
  };
  const importTable = (table: ImportedTable): boolean => {
    if (!editor || !available.current || !insertImportedTable(editor, table)) return false;
    setNotice(importedTableNotice(table));
    inserted(editor);
    return true;
  };
  const convert = () => { setOpened(false); if (editor && !editor.isDestroyed) askToConvert(editor, "table"); };
  const dialog = <>
    {tools ? <BelowBar><tools.TableSelectionBar editor={editor} schemaVersion={schemaVersion} /></BelowBar> : null}
    {tools && opened ? <tools.TableDialog open onConfirm={confirm} onConvert={editor && !editor.state.selection.empty ? convert : undefined} onImport={importTable} onClose={close} /> : null}
    {tools && editing ? <tools.EditTableDialog table={editing} onConfirm={confirmEdit} onMove={confirmMove} onClose={() => closeEdit()} /> : null}
    {failed ? <BelowBar><p role="alert">{t.toolsFailed}</p></BelowBar> : null}
    {notice !== "" && <p role="status" style={{ position: "absolute", inlineSize: 1, blockSize: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{notice}</p>}
  </>;
  // All Tools owns focus after its picker closes. Only the table dialog focuses the first cell.
  const insert = (rows: number, columns: number): boolean =>
    available.current && !!editor && !editor.isDestroyed && editor.isEditable &&
    Number.isSafeInteger(rows) && rows > 0 && Number.isSafeInteger(columns) && columns > 0 &&
    insertEmptyTable(editor, { rows, columns });
  return { availability, open, insert, edit, dialog };
}

"use client";

// ED-84: umetanje tablice u studentskom editoru (samo v4). `useTableHost` otvara dijalog za „Tablica…” i umeće
// tablicu kroz `insertTable`; v3 rad i rad koji se ne može uređivati dobivaju isključenu stavku s razlogom.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { validBlockAtom, type TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { TableDialog } from "./TableDialog.tsx";
import { EditTableDialog } from "./EditTableDialog.tsx";
import { clampCell, editAtCell, moveAtCell, tableInUse, trackUsedCell, writeTable, type CellEdit, type CellMove } from "./table-edit.ts";
import type { TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { BelowBar } from "../../../../../../src/components/editor/layout-prefs/below-bar.tsx";
import { TableSelectionBar } from "./TableSelectionBar.tsx";
import { parsePastedTable, pastedTableNotice } from "./paste-table.ts";
import { tableHr as t } from "./messages.hr.ts";
import { insertPastedTable, insertTable, tableAvailability, tableInputOf, type TableAvailability } from "./table-commands.ts";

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

export function useTableHost(editor: Editor | null, schemaVersion: number | undefined): TableHostApi {
  const live = !!editor && !editor.isDestroyed;
  const availability: TableAvailability = live ? tableAvailability(editor.schema, schemaVersion, editor.isEditable) : { enabled: false, reason: "" };
  const available = useRef(availability.enabled);
  available.current = availability.enabled;
  const [opened, setOpened] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<TableState | null>(null);

  // ED-CIJELI (C-60): a table pasted from Excel or Word becomes a table block (v4 only), as in the prototype. It is put in
  // as the editor's own paste, after the source observer saw the event, so its text is recorded as pasted. A paste into a
  // cell never comes here: the table view keeps it.
  useEffect(() => {
    if (!editor || editor.isDestroyed || !availability.enabled) return undefined;
    const key = new PluginKey("pastedTable");
    editor.registerPlugin(new Plugin({ key, props: { handlePaste: (_view, event) => {
      const data = event.clipboardData;
      if (!data || !available.current) return false;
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
    setOpened(true);
    return true;
  }, []);

  const edit = useCallback(() => {
    if (!available.current) return false;
    const current = tableInUse(editor);
    if (!current) return false;
    setEditing(current.table);
    return true;
  }, [editor]);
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
    const current = tableInUse(editor);
    const done = current && available.current ? editAtCell(current.table, action, current.cell) : null;
    if (!current || !done || !writeTable(editor, done.table, current.target)) return false;
    const said = { rowAdd: t.rowAdded, columnAdd: t.columnAdded, rowDelete: t.rowDeleted, columnDelete: t.columnDeleted }[action];
    setNotice(`${said(done.line + 1)} ${t.editDone(done.table.rows.length, done.table.rows[0]!.length)}`);
    closeEdit({ ...current, table: done.table, cell: clampCell(done.table, current.cell) });
    return true;
  };
  const confirmMove = (move: CellMove): boolean => {
    const current = tableInUse(editor);
    const done = current && available.current ? moveAtCell(current.table, move, current.cell) : null;
    if (!current || !done || !writeTable(editor, done.table, current.target)) return false;
    setNotice(move === "rowUp" || move === "rowDown" ? t.rowMoved(done.cell.row + 1) : t.columnMoved(done.cell.column + 1));
    closeEdit({ ...current, ...done });
    return true;
  };
  const close = () => { setOpened(false); if (editor && !editor.isDestroyed) editor.commands.focus(); };
  const confirm = (input: TableInput): boolean => {
    const applied = available.current && insertTable(editor, input);
    if (applied) setOpened(false);
    return applied;
  };
  const dialog = <>
    <BelowBar><TableSelectionBar editor={editor} schemaVersion={schemaVersion} /></BelowBar>
    {opened ? <TableDialog open onConfirm={confirm} onClose={close} /> : null}
    {editing ? <EditTableDialog table={editing} onConfirm={confirmEdit} onMove={confirmMove} onClose={() => closeEdit()} /> : null}
    {notice !== "" && <p role="status" style={{ position: "absolute", inlineSize: 1, blockSize: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{notice}</p>}
  </>;
  const insert = (rows: number, columns: number) => {
    const input = tableInputOf({ cells: "", header: true, title: "", source: "" }, { rows, columns });
    return available.current && input !== null && insertTable(editor, input);
  };
  return { availability, open, insert, edit, dialog };
}

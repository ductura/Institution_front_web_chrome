"use client";

// ED-84: umetanje tablice u studentskom editoru (samo v4). `useTableHost` otvara dijalog za „Tablica…” i umeće
// tablicu kroz `insertTable`; v3 rad i rad koji se ne može uređivati dobivaju isključenu stavku s razlogom.
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { validBlockAtom, type TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { TableDialog } from "./TableDialog.tsx";
import { EditTableDialog, type EditTableResult } from "./EditTableDialog.tsx";
import { resizeTable, selectedTableState, writeTable } from "./table-edit.ts";
import type { TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { setHeader } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { BelowBar } from "../../../../../../src/components/editor/layout-prefs/below-bar.tsx";
import { TableSelectionBar } from "./TableSelectionBar.tsx";
import { parsePastedTable, pastedTableNotice } from "./paste-table.ts";
import { tableHr as t } from "./messages.hr.ts";
import { insertTable, tableAvailability, type TableAvailability } from "./table-commands.ts";

export type TableHostApi = {
  availability: TableAvailability;
  /** Otvara dijalog za novu tablicu; false kad je stavka isključena. */
  open: () => boolean;
  /** ED-OGL-4 "Uredi tablicu": opens the size dialog for the table the caret is in; false when it is in none. */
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

  // ED-CIJELI (C-60): a table pasted from Excel or Word becomes a table block (v4 only), as in the prototype.
  useEffect(() => {
    if (!editor || editor.isDestroyed || !availability.enabled) return undefined;
    const dom = editor.view.dom;
    const onPaste = (event: Event) => {
      const data = (event as ClipboardEvent).clipboardData;
      if (!data || !available.current || editor.isDestroyed) return;
      // A paste into a cell is text for that cell (the grid takes plain text), not a new table block.
      if (event.target instanceof Element && event.target.closest('[data-atom="table"] td, [data-atom="table"] th')) return;
      const rows = parsePastedTable(data.getData("text/html") || "", data.getData("text/plain") || "");
      if (!rows || !validBlockAtom("table", { stripes: false, landscape: false, rows, header: false })) return;
      event.preventDefault();
      event.stopPropagation();
      if (insertTable(editor, { rows, header: false })) setNotice(pastedTableNotice(rows));
    };
    dom.addEventListener("paste", onPaste, true);
    return () => dom.removeEventListener("paste", onPaste, true);
  }, [editor, availability.enabled]);

  const open = useCallback(() => {
    if (!available.current) return false;
    setOpened(true);
    return true;
  }, []);

  const edit = useCallback(() => {
    if (!available.current) return false;
    const current = selectedTableState(editor);
    if (!current) return false;
    setEditing(current);
    return true;
  }, [editor]);
  const closeEdit = () => { setEditing(null); if (editor && !editor.isDestroyed) editor.commands.focus(); };
  const confirmEdit = (result: EditTableResult): boolean => {
    const current = selectedTableState(editor);
    const sized = current && available.current ? resizeTable(current, result.rows, result.columns) : null;
    if (!sized || !writeTable(editor, setHeader(sized, result.header))) return false;
    setNotice(t.editDone(result.rows, result.columns));
    closeEdit();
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
    {editing ? <EditTableDialog table={editing} onConfirm={confirmEdit} onClose={closeEdit} /> : null}
    {notice !== "" && <p role="status" style={{ position: "absolute", inlineSize: 1, blockSize: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{notice}</p>}
  </>;
  return { availability, open, edit, dialog };
}

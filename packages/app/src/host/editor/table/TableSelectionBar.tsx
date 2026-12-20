"use client";

// ED-CIJELI (C-60): the cell bar of the prototype. While a table block is selected in the sheet, the bar adds and
// removes rows and columns, switches header, stripes and landscape, merges cells and sets fills. Click a cell to
// choose it (shift plus click extends a rectangle for "Spoji ćelije"). In a work that cannot hold or write the table it
// says why instead of vanishing.
import type { Editor } from "@tiptap/core";
import { useEffect, useReducer, useState } from "react";

import { canAddColumn, canAddRow, canDeleteColumn, canDeleteRow } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { TableBar, type TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import { TABLE_ACTION_EVENT, TABLE_REFUSED_EVENT, type TableActionDetail } from "../../../../../editor-core/src/editor/table-view.ts";
import { ColumnPreview } from "./ColumnPreview";
import { tableHr as t } from "./messages.hr.ts";
import {
  TABLE_FILLS, canMergeRect, cellOfTarget, clampCell, rectOf, selectedTableState, tableAfter, trackTableFocus, withCellFill, withHeaderFill, writeTable,
} from "./table-edit.ts";
import { tableAvailability } from "./table-commands.ts";

type Props = { editor: Editor | null; schemaVersion: number | undefined };

export function TableSelectionBar({ editor, schemaVersion }: Props) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [at, setAt] = useState({ row: 0, column: 0 });
  const [anchor, setAnchor] = useState({ row: 0, column: 0 });
  const [refused, setRefused] = useState(false);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const dom = editor.view.dom;
    const untrack = trackTableFocus(editor);
    const choose = (event: Event, extend: boolean) => {
      const cell = cellOfTarget(event.target);
      if (!cell) return;
      setAt(cell);
      if (!extend) setAnchor(cell);
      setRefused(false);
    };
    const onClick = (event: MouseEvent) => choose(event, event.shiftKey);
    // A cell that takes the focus (Tab, arrows, click) is the cell the bar acts on.
    const onFocusIn = (event: FocusEvent) => { choose(event, false); refresh(); };
    const onAction = (event: Event) => {
      const { action, row, column } = (event as CustomEvent<TableActionDetail>).detail;
      const current = selectedTableState(editor);
      if (!current) return;
      const cell = clampCell(current, { row, column });
      const allowed = action === "rowAdd" ? canAddRow(current) : action === "columnAdd" ? canAddColumn(current)
        : action === "rowDelete" ? canDeleteRow(current) : canDeleteColumn(current);
      const done = allowed && writeTable(editor, tableAfter(current, action, cell, rectOf(cell, cell)));
      setRefused(!done);
      setAnnounce(!done ? t.actionRefused
        : action === "rowAdd" ? t.rowAdded(cell.row + 1) : action === "columnAdd" ? t.columnAdded(cell.column + 1)
        : action === "rowDelete" ? t.rowDeleted(cell.row + 1) : t.columnDeleted(cell.column + 1));
    };
    const onRefused = () => setAnnounce(t.cellRefused);
    editor.on("transaction", refresh);
    dom.addEventListener("click", onClick);
    dom.addEventListener("focusin", onFocusIn);
    dom.addEventListener(TABLE_ACTION_EVENT, onAction);
    dom.addEventListener(TABLE_REFUSED_EVENT, onRefused);
    return () => {
      if (!editor.isDestroyed) editor.off("transaction", refresh);
      dom.removeEventListener("click", onClick);
      dom.removeEventListener("focusin", onFocusIn);
      dom.removeEventListener(TABLE_ACTION_EVENT, onAction);
      dom.removeEventListener(TABLE_REFUSED_EVENT, onRefused);
      untrack();
    };
  }, [editor]);

  const table = selectedTableState(editor);
  if (!editor || editor.isDestroyed || !table) return null;
  const availability = tableAvailability(editor.schema, schemaVersion, editor.isEditable);
  if (!availability.enabled) return <p role="status" data-table-bar-off="">{availability.reason}</p>;

  const cell = clampCell(table, at);
  const rect = rectOf(clampCell(table, anchor), cell);
  const apply = (next: typeof table) => setRefused(!writeTable(editor, next));
  const act = (action: TableAction) => {
    apply(tableAfter(table, action, cell, rect));
    if (action === "merge") setAnchor(cell);
  };
  return (
    <div data-table-bar="">
      <TableBar table={table} cell={cell} canMerge={canMergeRect(table, rect)} fills={TABLE_FILLS} onAction={act}
        onHeaderFill={(color) => apply(withHeaderFill(table, color))} onCellFill={(color) => apply(withCellFill(table, cell, color))} />
      <p role="status" data-table-bar-cell="">{t.barCell(cell.row + 1, cell.column + 1)}</p>
      <p data-table-keys="">{t.keysHint}</p>
      <ColumnPreview table={table} />
      <p role="status" data-table-announce="">{announce}</p>
      {refused && <p role="alert">{t.barRefused}</p>}
    </div>
  );
}

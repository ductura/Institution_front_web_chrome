"use client";

// ED-CIJELI (C-60): the cell bar of the prototype. While a table block is selected in the sheet, the bar adds and
// removes rows and columns, switches header, stripes and landscape, merges cells and sets fills. Click a cell to
// choose it (shift plus click extends a rectangle for "Spoji ćelije"). In a work that cannot hold or write the table it
// says why instead of vanishing.
import type { Editor } from "@tiptap/core";
import { useEffect, useReducer, useState } from "react";

import { TableBar, type TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import { tableHr as t } from "./messages.hr.ts";
import {
  TABLE_FILLS, canMergeRect, cellOfTarget, clampCell, rectOf, selectedTableState, tableAfter, withCellFill, withHeaderFill, writeTable,
} from "./table-edit.ts";
import { tableAvailability } from "./table-commands.ts";

type Props = { editor: Editor | null; schemaVersion: number | undefined };

export function TableSelectionBar({ editor, schemaVersion }: Props) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [at, setAt] = useState({ row: 0, column: 0 });
  const [anchor, setAnchor] = useState({ row: 0, column: 0 });
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const dom = editor.view.dom;
    const onClick = (event: MouseEvent) => {
      const cell = cellOfTarget(event.target);
      if (!cell) return;
      setAt(cell);
      if (!event.shiftKey) setAnchor(cell);
      setRefused(false);
    };
    editor.on("transaction", refresh);
    dom.addEventListener("click", onClick);
    return () => { if (!editor.isDestroyed) editor.off("transaction", refresh); dom.removeEventListener("click", onClick); };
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
      {refused && <p role="alert">{t.barRefused}</p>}
    </div>
  );
}

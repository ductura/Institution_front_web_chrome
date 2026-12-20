"use client";

// ED-CIJELI (features.js insPrikaz, editPrikaz): the table's dialog. A new table starts as the prototype's 2 by 2 with the
// source "izrada autora"; a selected table is edited here. Rows and columns are added and removed by the shared
// table-ops (so merges and fills follow); the dialog never touches the document, `onApply` does.
import { Button, Dialog } from "@ductura/ui";
import { useRef, useState } from "react";

import styles from "../shell/ogl-dialog.module.css";
import { TableBar, type TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import { addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, mergeCells, setCellFill, setCellText, setHeader, setHeaderFill, setLandscape, setStripes, unmergeCell, canMergeText, type Rect, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { insertBlocksHr as t } from "./messages.hr.ts";

/** ED-CIJELI (rich.js table fills): the soft fills the sheet offers, as #rrggbb. */
const FILLS = ["#fff3a3", "#ffe9a8", "#d9f2d0", "#d6e8fb", "#f6d9e6", "#e6e6e6"] as const;

export type TableValue = TableState & { title?: string; source?: string };

type Props = {
  initial: TableValue;
  editing: boolean;
  /** False refuses the table: the dialog stays open and says so. */
  onApply: (value: TableValue) => boolean | void;
  onClose: () => void;
};

export function TableDialog({ initial, editing, onApply, onClose }: Props) {
  const first = useRef<HTMLInputElement>(null);
  const [table, setTable] = useState<TableState>(initial);
  const [title, setTitle] = useState(initial.title ?? "");
  const [source, setSource] = useState(initial.source ?? "");
  const [at, setAt] = useState({ row: 0, column: 0 });
  // Shift plus a click on a cell extends the selection from the first cell to a rectangle (for "Spoji").
  const [anchor, setAnchor] = useState({ row: 0, column: 0 });
  const rect: Rect = { row: Math.min(anchor.row, at.row), column: Math.min(anchor.column, at.column),
    rowSpan: Math.abs(anchor.row - at.row) + 1, columnSpan: Math.abs(anchor.column - at.column) + 1 };
  const canMerge = rect.rowSpan * rect.columnSpan >= 2 && canMergeText(table, rect);
  const act = (action: TableAction) => {
    if (action === "rowBefore") edit(addRowBefore(table, at.row));
    else if (action === "rowAdd") edit(addRowAfter(table, at.row));
    else if (action === "rowDelete") edit(deleteRow(table, at.row));
    else if (action === "columnBefore") edit(addColumnBefore(table, at.column));
    else if (action === "columnAdd") edit(addColumnAfter(table, at.column));
    else if (action === "columnDelete") edit(deleteColumn(table, at.column));
    else if (action === "header") edit(setHeader(table, !table.header));
    else if (action === "stripes") edit(setStripes(table, !table.stripes));
    else if (action === "landscape") edit(setLandscape(table, !table.landscape));
    else if (action === "merge") { edit(mergeCells(table, rect)); setAnchor(at); }
    else edit(unmergeCell(table, at));
  };
  const [refused, setRefused] = useState(false);
  const edit = (next: TableState) => { setRefused(false); setTable(next); };
  const apply = () => {
    const value: TableValue = { ...table, ...(title.trim() ? { title: title.trim() } : {}), ...(source.trim() ? { source: source.trim() } : {}) };
    if (onApply(value) === false) setRefused(true);
  };
  return (
    <Dialog open sheet initialFocus={first} title={editing ? t.dialogEditTitle : t.dialogTitle} onClose={onClose} error={refused ? t.refused : undefined} actions={<>
      <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
      <Button onClick={apply}>{t.apply}</Button>
    </>}>
      <label className={styles.field}><span>{t.titleLabel}</span>
        <input ref={first} type="text" value={title} onChange={(e) => { setRefused(false); setTitle(e.target.value); }} /></label>
      <label className={styles.field}><span>{t.sourceLabel}</span>
        <input type="text" placeholder={t.sourcePlaceholder} value={source} onChange={(e) => { setRefused(false); setSource(e.target.value); }} /></label>
      <div role="group" aria-label={t.gridLabel} data-table-grid="">
        {table.rows.map((row, r) => (
          <div key={r} style={{ display: "flex", gap: 4, marginBlock: 4 }}>
            {row.map((text, c) => (
              <input key={c} value={text} aria-label={t.cell(r + 1, c + 1)} onFocus={() => { setAt({ row: r, column: c }); }} onMouseDown={(e) => { if (!e.shiftKey) setAnchor({ row: r, column: c }); }}
                onKeyUp={(e) => { if (!e.shiftKey) setAnchor({ row: r, column: c }); }}
                onChange={(e) => edit(setCellText(table, { row: r, column: c }, e.currentTarget.value))} />
            ))}
          </div>
        ))}
      </div>
      <TableBar table={table} cell={at} canMerge={canMerge} fills={FILLS} onAction={act}
        onHeaderFill={(color) => edit(setHeaderFill(table, color))} onCellFill={(color) => edit(setCellFill(table, at, color))} />
    </Dialog>
  );
}

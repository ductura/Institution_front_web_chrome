"use client";

// ED-CIJELI (features.js insPrikaz, editPrikaz): the table's dialog. A new table starts as the prototype's 2 by 2 with the
// source "izrada autora"; a selected table is edited here. Rows and columns are added and removed by the shared
// table-ops (so merges and fills follow); the dialog never touches the document, `onApply` does.
import { Button, Dialog, TextField } from "@ductura/ui";
import { useState } from "react";

import { addColumnAfter, addRowAfter, canAddColumn, canAddRow, canDeleteColumn, canDeleteRow, deleteColumn, deleteRow, setCellText, setHeader, setLandscape, setStripes, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { insertBlocksHr as t } from "./messages.hr.ts";

export type TableValue = TableState & { title?: string; source?: string };

type Props = {
  initial: TableValue;
  editing: boolean;
  /** False refuses the table: the dialog stays open and says so. */
  onApply: (value: TableValue) => boolean | void;
  onClose: () => void;
};

export function TableDialog({ initial, editing, onApply, onClose }: Props) {
  const [table, setTable] = useState<TableState>(initial);
  const [title, setTitle] = useState(initial.title ?? "");
  const [source, setSource] = useState(initial.source ?? "");
  const [at, setAt] = useState({ row: 0, column: 0 });
  const [refused, setRefused] = useState(false);
  const edit = (next: TableState) => { setRefused(false); setTable(next); };
  const apply = () => {
    const value: TableValue = { ...table, ...(title.trim() ? { title: title.trim() } : {}), ...(source.trim() ? { source: source.trim() } : {}) };
    if (onApply(value) === false) setRefused(true);
  };
  const flag = (label: string, on: boolean, set: (next: boolean) => TableState) => (
    <label><input type="checkbox" checked={on} onChange={(e) => edit(set(e.currentTarget.checked))} /> {label}</label>
  );
  return (
    <Dialog open title={editing ? t.dialogEditTitle : t.dialogTitle} onClose={onClose} error={refused ? t.refused : undefined} actions={<>
      <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
      <Button onClick={apply}>{t.apply}</Button>
    </>}>
      <TextField label={t.titleLabel} value={title} onChange={(e) => { setRefused(false); setTitle(e.target.value); }} />
      <TextField label={t.sourceLabel} placeholder={t.sourcePlaceholder} value={source} onChange={(e) => { setRefused(false); setSource(e.target.value); }} />
      <div role="group" aria-label={t.gridLabel} data-table-grid="">
        {table.rows.map((row, r) => (
          <div key={r} style={{ display: "flex", gap: 4, marginBlock: 4 }}>
            {row.map((text, c) => (
              <input key={c} value={text} aria-label={t.cell(r + 1, c + 1)} onFocus={() => setAt({ row: r, column: c })}
                onChange={(e) => edit(setCellText(table, { row: r, column: c }, e.currentTarget.value))} />
            ))}
          </div>
        ))}
      </div>
      <div>
        <Button tone="quiet" disabled={!canAddRow(table)} onClick={() => edit(addRowAfter(table, at.row))}>{t.rowAdd}</Button>
        <Button tone="quiet" disabled={!canDeleteRow(table)} onClick={() => edit(deleteRow(table, at.row))}>{t.rowDelete}</Button>
        <Button tone="quiet" disabled={!canAddColumn(table)} onClick={() => edit(addColumnAfter(table, at.column))}>{t.columnAdd}</Button>
        <Button tone="quiet" disabled={!canDeleteColumn(table)} onClick={() => edit(deleteColumn(table, at.column))}>{t.columnDelete}</Button>
      </div>
      <div>
        {flag(t.header, table.header, (on) => setHeader(table, on))}
        {" "}{flag(t.stripes, table.stripes, (on) => setStripes(table, on))}
        {" "}{flag(t.landscape, table.landscape, (on) => setLandscape(table, on))}
      </div>
    </Dialog>
  );
}

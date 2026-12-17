"use client";

// ED-OGL-4: "Uredi tablicu", the sample's dialog over the table the caret is in: the number of rows and columns and the
// header row, with the same fields as "Tablica". The cells stay (merges and fills follow the added or cut lines).
import { Button, Dialog } from "@ductura/ui";
import { useRef, useState } from "react";

import type { TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import styles from "../shell/ogl-dialog.module.css";
import { MAX_GRID_COLUMNS, MAX_GRID_ROWS } from "./table-commands.ts";
import { tableHr as t } from "./messages.hr.ts";

export type EditTableResult = { rows: number; columns: number; header: boolean };

export function EditTableDialog({ table, onConfirm, onClose }: {
  table: TableState;
  /** False when the document refuses the new size: the dialog stays open and says so. */
  onConfirm: (result: EditTableResult) => boolean;
  onClose: () => void;
}) {
  const [rows, setRows] = useState(String(table.rows.length));
  const [columns, setColumns] = useState(String(table.rows[0]?.length ?? 1));
  const [header, setHeader] = useState(table.header);
  const [refused, setRefused] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const r = Number.parseInt(rows, 10);
  const c = Number.parseInt(columns, 10);
  const valid = Number.isInteger(r) && Number.isInteger(c) && r >= 1 && c >= 1 && r <= MAX_GRID_ROWS && c <= MAX_GRID_COLUMNS;
  const empty = rows.trim() === "0" || columns.trim() === "0";
  const message = refused ? t.editRefused : empty ? t.editKeepOne : undefined;
  const save = () => { if (valid && !onConfirm({ rows: r, columns: c, header })) setRefused(true); };
  return (
    <Dialog open sheet title={t.editTitle} onClose={onClose} error={message} initialFocus={first}
      actions={<>
        <Button type="button" tone="quiet" onClick={onClose}>{t.cancel}</Button>
        <Button type="button" disabled={!valid} onClick={save}>{t.editSave}</Button>
      </>}>
      <p className={styles.note}>{t.editHint}</p>
      <div className={styles.grid2}>
        <label className={styles.field}><span>{t.rows}</span>
          <input ref={first} type="number" min={1} max={MAX_GRID_ROWS} value={rows} data-table-rows=""
            onChange={(event) => { setRows(event.target.value); setRefused(false); }} /></label>
        <label className={styles.field}><span>{t.columns}</span>
          <input type="number" min={1} max={MAX_GRID_COLUMNS} value={columns} data-table-columns=""
            onChange={(event) => { setColumns(event.target.value); setRefused(false); }} /></label>
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={header} onChange={(event) => { setHeader(event.target.checked); setRefused(false); }} />{t.header}
      </label>
    </Dialog>
  );
}

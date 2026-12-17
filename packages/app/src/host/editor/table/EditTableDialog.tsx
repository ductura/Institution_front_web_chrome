"use client";

// ED-OGL-4: "Uredi tablicu", the sample's dialog (tools.js l.164): four entries, each one change to the table the caret is in.
// The document resizes by adding or taking off the last row or column; the header row stays as it is.
import { Dialog } from "@ductura/ui";
import { useState } from "react";

import type { TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { Entry } from "../shell/sample-parts";
import { MAX_GRID_COLUMNS, MAX_GRID_ROWS } from "./table-commands.ts";
import { tableHr as t } from "./messages.hr.ts";
export type EditTableResult = { rows: number; columns: number; header: boolean };

export function EditTableDialog({ table, onConfirm, onClose }: {
  table: TableState;
  /** False when the document refuses the new size: the dialog stays open and says so. */
  onConfirm: (result: EditTableResult) => boolean;
  onClose: () => void;
}) {
  const [message, setMessage] = useState<string>();
  const rows = table.rows.length;
  const columns = table.rows[0]?.length ?? 1;
  const go = (nextRows: number, nextColumns: number) => {
    if (nextRows < 1 || nextColumns < 1) { setMessage(t.editKeepOne); return; }
    if (nextRows > MAX_GRID_ROWS || nextColumns > MAX_GRID_COLUMNS) { setMessage(t.editRefused); return; }
    if (!onConfirm({ rows: nextRows, columns: nextColumns, header: table.header })) setMessage(t.editRefused);
  };
  return (
    <Dialog open sheet title={t.editTitle} onClose={onClose} error={message}>
      <Entry icon="Plus" title={t.addRow} data-edit-table="addRow" onClick={() => go(rows + 1, columns)} />
      <Entry icon="Plus" title={t.addColumn} data-edit-table="addColumn" onClick={() => go(rows, columns + 1)} />
      <Entry icon="Minus" title={t.removeRow} data-edit-table="removeRow" onClick={() => go(rows - 1, columns)} />
      <Entry icon="Minus" title={t.removeColumn} data-edit-table="removeColumn" onClick={() => go(rows, columns - 1)} />
    </Dialog>
  );
}

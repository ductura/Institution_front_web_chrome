"use client";

// ED-OGL-4: "Uredi tablicu", the sample's dialog (tools.js l.164): four entries, each one change at the
// cell with the cursor: the row under it, the column right of it, that row, that column.
import { Dialog } from "@ductura/ui";
import { useState } from "react";

import type { TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { Entry } from "../shell/sample-parts";
import { MAX_GRID_COLUMNS, MAX_GRID_ROWS } from "./table-commands.ts";
import { tableHr as t } from "./messages.hr.ts";
import type { CellEdit } from "./table-edit.ts";

export function EditTableDialog({ table, onConfirm, onClose }: {
  table: TableState;
  /** False when the document refuses the change: the dialog stays open and says so. */
  onConfirm: (action: CellEdit) => boolean;
  onClose: () => void;
}) {
  const [message, setMessage] = useState<string>();
  const rows = table.rows.length;
  const columns = table.rows[0]?.length ?? 1;
  const go = (action: CellEdit) => {
    if ((action === "rowDelete" && rows < 2) || (action === "columnDelete" && columns < 2)) { setMessage(t.editKeepOne); return; }
    const full = (action === "rowAdd" && rows >= MAX_GRID_ROWS) || (action === "columnAdd" && columns >= MAX_GRID_COLUMNS);
    if (full || !onConfirm(action)) setMessage(t.editRefused);
  };
  return (
    <Dialog open sheet title={t.editTitle} onClose={onClose} error={message}>
      <Entry icon="Plus" title={t.addRow} data-edit-table="addRow" onClick={() => go("rowAdd")} />
      <Entry icon="Plus" title={t.addColumn} data-edit-table="addColumn" onClick={() => go("columnAdd")} />
      <Entry icon="Minus" title={t.removeRow} data-edit-table="removeRow" onClick={() => go("rowDelete")} />
      <Entry icon="Minus" title={t.removeColumn} data-edit-table="removeColumn" onClick={() => go("columnDelete")} />
    </Dialog>
  );
}

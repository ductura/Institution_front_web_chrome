"use client";

import { Button } from "@ductura/ui";

import { tableImageMessages as t } from "./messages.hr";
import styles from "./table-image.module.css";
import {
  canAddColumn, canAddRow, canDeleteColumn, canDeleteRow, coveredCells,
  type Cell, type TableState,
} from "./table-ops";

export type TableAction =
  | "rowBefore" | "rowAdd" | "rowDelete" | "columnBefore" | "columnAdd" | "columnDelete"
  | "header" | "stripes" | "landscape" | "merge" | "unmerge";

type Props = {
  table: TableState;
  /** The cell the caret is in; row and column edits apply there. */
  cell: Cell;
  /** Selected rectangle, when more than one cell is selected (enables "Spoji"). */
  canMerge?: boolean;
  /** The colour the chosen cells share, "mixed" when they differ; without it the colour of `cell` is shown. */
  chosenFill?: string | null;
  /** The fill colours the sheet offers, as #rrggbb. */
  fills: readonly string[];
  onAction: (action: TableAction) => void;
  onHeaderFill: (color: string | null) => void;
  onCellFill: (color: string | null) => void;
};

/** The bar beside a table (E§3.6 rich). Edits are the caller's; this only reports them. */
export function TableBar({ table, cell, canMerge = false, chosenFill, fills, onAction, onHeaderFill, onCellFill }: Props) {
  const merged = (table.merges ?? []).some(
    (m) => cell.row >= m.row && cell.row < m.row + m.rowSpan && cell.column >= m.column && cell.column < m.column + m.columnSpan,
  );
  const covered = coveredCells(table).has(`${cell.row},${cell.column}`);
  const toggle = (name: TableAction, label: string, on: boolean, title?: string) => (
    <Button tone="quiet" size="dense" aria-pressed={on} title={title} onClick={() => onAction(name)}>{label}</Button>
  );
  // Not available is not busy: the button keeps the focus and says why in its title, and no ring covers its name.
  const edit = (name: TableAction, label: string, can: boolean, title: string | undefined, reason: string) => (
    <Button tone="quiet" size="dense" aria-disabled={!can || undefined} title={can ? title : reason} onClick={() => { if (can) onAction(name); }}>{label}</Button>
  );
  const colour = (label: string, value: string | undefined, disabled: boolean, set: (color: string | null) => void, shown: string = label) => (
    <label className={styles.fill}>
      <span>{shown}</span>
      <select aria-label={label} title={label} disabled={disabled} value={value ?? ""} onChange={(e) => set(e.target.value || null)}>
        <option value="">{t.fillNone}</option>
        {value === "mixed" && <option value="mixed" disabled>{t.fillMixed}</option>}
        {fills.map((color) => <option key={color} value={color}>{color}</option>)}
      </select>
    </label>
  );
  return (
    <div role="toolbar" aria-label={t.tableBar} className={styles.bar} contentEditable={false}>
      {edit("rowBefore", t.rowBefore, canAddRow(table), undefined, t.tooLarge)}
      {edit("rowAdd", t.rowAdd, canAddRow(table), t.rowAfterTitle, t.tooLarge)}
      {edit("rowDelete", t.rowDelete, canDeleteRow(table), undefined, t.lastRow)}
      {edit("columnBefore", t.columnBefore, canAddColumn(table), undefined, t.tooLarge)}
      {edit("columnAdd", t.columnAdd, canAddColumn(table), t.columnAfterTitle, t.tooLarge)}
      {edit("columnDelete", t.columnDelete, canDeleteColumn(table), undefined, t.lastColumn)}
      {toggle("header", t.header, table.header)}
      {toggle("stripes", t.stripes, table.stripes)}
      {toggle("landscape", t.landscape, table.landscape, t.landscapeTitle)}
      {merged
        ? <Button tone="quiet" size="dense" onClick={() => onAction("unmerge")}>{t.unmerge}</Button>
        : <Button data-merge-cells="" tone="quiet" size="dense" aria-disabled={!canMerge || undefined} title={t.mergeNote} onClick={() => { if (canMerge) onAction("merge"); }}>{t.merge}</Button>}
      {colour(t.headerFill, table.headerFill, !table.header, onHeaderFill, t.headerFillShort)}
      {colour(t.cellFill, chosenFill === undefined ? (table.cellFills ?? []).find((f) => f.row === cell.row && f.column === cell.column)?.color : chosenFill ?? undefined,
        covered && chosenFill === undefined, onCellFill)}
    </div>
  );
}

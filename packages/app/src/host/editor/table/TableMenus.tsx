"use client";
// ED-TRAKA-TABLICE: the commands of the table bar as one row of menus. Every command keeps the name it has in the
// "Uredi tablicu" dialog; one that cannot run now stays in its menu, unavailable, with the reason under it.
import { ContextMenu, Icon, type MenuEntry, type MenuPoint } from "@ductura/ui";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";

import { useEscLayer } from "@/components/editor/esc-layers";
import { requestShortcutList } from "../../../../../../src/components/editor/commands/shortcut-definitions.ts";
import { tableImageMessages as names } from "../../../../../../src/components/editor/rich/table-image/messages.hr.ts";
import { canAddColumn, canAddRow, canDeleteColumn, canDeleteRow, coveredCells } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import type { TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import { captionHr } from "../caption/messages.hr.ts";
import { convertHr } from "../convert/messages.hr.ts";
import { ToolbarMenuLayer } from "../toolbar/ToolbarBehaviour";
import { tableHr as t } from "./messages.hr.ts";
import { TABLE_FILLS, type selectedTableState } from "./table-edit.ts";
import styles from "./TableMenus.module.css";

type Table = NonNullable<ReturnType<typeof selectedTableState>>;

function BarMenu({ label, text = label, entries, onSelect }: { label: string; text?: string; entries: MenuEntry[]; onSelect: (id: string) => void }) {
  const [anchor, setAnchor] = useState<MenuPoint | null>(null);
  const layer = useContext(ToolbarMenuLayer);
  const close = () => setAnchor(null);
  useEscLayer(anchor !== null, close);
  return <>
    <button type="button" className={styles.tool} aria-haspopup="menu" aria-expanded={anchor !== null} aria-label={label} title={label}
      onPointerDown={(event) => event.preventDefault()}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        // The menu gives the focus back to what had it when it opened.
        event.currentTarget.focus({ preventScroll: true });
        setAnchor({ x: box.left, y: box.bottom });
      }}>
      {text}{text === label && <Icon name="chevronDown" />}
    </button>
    {/* The row scrolls sideways on a phone and would cut the menu off. */}
    {anchor && createPortal(<ContextMenu anchor={anchor} entries={entries} label={label} onClose={close} onSelect={onSelect} />, layer ?? document.body)}
  </>;
}

const on = (active: boolean | undefined, label: string) => (active ? `✓ ${label}` : label);

export function TableMenus({ table, cell, canMerge, chosenFill, picking, onAction, onHeaderFill, onCellFill, onRange, onCaption, onConvert, onPreview }: {
  table: Table; cell: { row: number; column: number }; canMerge: boolean;
  /** The one colour of the chosen cells, "mixed" or null; undefined while a single cell is chosen. */
  chosenFill: string | null | undefined; picking: boolean;
  onAction: (action: TableAction) => void; onHeaderFill: (color: string | null) => void; onCellFill: (color: string | null) => void;
  onRange: () => void; onCaption: () => void; onConvert: () => void; onPreview: () => void;
}) {
  const merged = (table.merges ?? []).some((m) => cell.row >= m.row && cell.row < m.row + m.rowSpan && cell.column >= m.column && cell.column < m.column + m.columnSpan);
  const covered = chosenFill === undefined && coveredCells(table).has(`${cell.row},${cell.column}`);
  const cellFill = chosenFill === undefined
    ? (table.cellFills ?? []).find((f) => f.row === cell.row && f.column === cell.column)?.color
    : chosenFill ?? undefined;
  const item = (id: TableAction, label: string, enabled = true): MenuEntry => ({ kind: "item", id, label, disabled: !enabled });
  const remove = (id: TableAction, label: string, enabled: boolean): MenuEntry => ({ kind: "item", id, label, disabled: !enabled, danger: true });
  const why = (show: boolean, label: string): MenuEntry[] => (show ? [{ kind: "note", label }] : []);
  const colours = (prefix: string, now: string | undefined, enabled: boolean): MenuEntry[] => [
    ...(now === "mixed" ? [{ kind: "note" as const, label: `✓ ${names.fillMixed}` }] : []),
    { kind: "item", id: prefix, label: on(!now, names.fillNone), disabled: !enabled },
    ...TABLE_FILLS.map((color): MenuEntry => ({ kind: "item", id: prefix + color, label: on(now === color, t.fillNames[color] ?? color), disabled: !enabled })),
  ];
  const run = (id: string) => {
    if (id.startsWith("fill:")) onCellFill(id.slice(5) || null);
    else if (id.startsWith("headerFill:")) onHeaderFill(id.slice(11) || null);
    else if (id === "range") onRange();
    else if (id === "preview") onPreview();
    else if (id === "convert") onConvert();
    else if (id === "keys") requestShortcutList();
    else onAction(id as TableAction);
  };
  const addRow = canAddRow(table), addColumn = canAddColumn(table), dropRow = canDeleteRow(table), dropColumn = canDeleteColumn(table);
  return (
    <div role="toolbar" aria-label={names.tableBar}>
      <BarMenu label={t.rowMenu} onSelect={run} entries={[
        item("rowBefore", names.rowBefore, addRow), item("rowAdd", names.rowAdd, addRow), ...why(!addRow, names.tooLarge),
        { kind: "separator" }, ...why(!dropRow, names.lastRow), remove("rowDelete", names.rowDelete, dropRow),
      ]} />
      <BarMenu label={t.columnMenu} onSelect={run} entries={[
        item("columnBefore", names.columnBefore, addColumn), item("columnAdd", names.columnAdd, addColumn), ...why(!addColumn, names.tooLarge),
        { kind: "separator" }, ...why(!dropColumn, names.lastColumn), remove("columnDelete", names.columnDelete, dropColumn),
      ]} />
      <BarMenu label={t.cellsMenu} onSelect={run} entries={[
        { kind: "item", id: "range", label: picking ? t.cancelRange : t.chooseRange },
        merged ? item("unmerge", names.unmerge) : item("merge", names.merge, canMerge), ...why(!merged, names.mergeNote),
        { kind: "separator" }, { kind: "heading", label: names.cellFill }, ...colours("fill:", cellFill, !covered),
      ]} />
      <BarMenu label={t.lookMenu} onSelect={run} entries={[
        item("header", on(table.header, names.header)), item("stripes", on(table.stripes, names.stripes)), item("landscape", on(table.landscape, names.landscape)),
        ...((table.rows[0]?.length ?? 0) < 2 ? [] : [{ kind: "item" as const, id: "preview", label: t.previewTitle }]),
        { kind: "separator" }, { kind: "heading", label: names.headerFill }, ...colours("headerFill:", table.headerFill ?? undefined, !!table.header),
      ]} />
      <button type="button" className={styles.tool} aria-haspopup="dialog" onClick={onCaption}>{captionHr.open}</button>
      <BarMenu label={t.moreMenu} text="⋯" onSelect={run} entries={[
        { kind: "item", id: "convert", label: convertHr.tableToText }, { kind: "item", id: "keys", label: t.keysMenu },
      ]} />
    </div>
  );
}

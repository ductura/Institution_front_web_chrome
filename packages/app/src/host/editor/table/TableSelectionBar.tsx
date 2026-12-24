"use client";

// ED-CIJELI (C-60): the table bar. While a table block is selected in the sheet, one row of menus (`TableMenus.tsx`)
// acts on it. Click a cell to choose it; several cells chosen in the grid (`table-range.ts`) take the merge, the fill
// and the removal together. In a work that cannot hold or write the table it says why instead of vanishing.
import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { useEffect, useReducer, useRef, useState } from "react";

import { canAddColumn, canAddRow, canDeleteColumn, canDeleteRow, type Rect, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import type { TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import { TABLE_CHOOSE_EVENT, TABLE_COPIED_EVENT, TABLE_RANGE_EVENT, type TableChooseDetail, type TableRangeDetail } from "../../../../../editor-core/src/editor/table-range.ts";
import { TABLE_ACTION_EVENT, TABLE_EMPTIED_EVENT, TABLE_REFUSED_EVENT, type TableActionDetail } from "../../../../../editor-core/src/editor/table-view.ts";
import { askForCaption } from "../caption/caption-edit.ts";
import { askToConvert } from "../convert/ask-to-convert.ts";
import { ColumnPreview } from "./ColumnPreview";
import { TableMenus } from "./TableMenus";
import { tableHr as t } from "./messages.hr.ts";
import {
  canMergeRect, cellOfTarget, clampCell, rectFill, rectOf, selectedTableState, tableAfter, tableTarget, trackTableFocus, withHeaderFill, withRectFill, writeTable,
} from "./table-edit.ts";
import { tableAvailability } from "./table-commands.ts";

type Props = { editor: Editor | null; schemaVersion: number | undefined };

export function TableSelectionBar({ editor, schemaVersion }: Props) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [at, setAt] = useState({ row: 0, column: 0 });
  // The cells chosen in the grid, and the first cell of a choice begun with the button (a touch screen has no Shift).
  const [range, setRange] = useState<{ grid: Node; rect: Rect } | null>(null);
  const [pick, setPick] = useState<{ grid: Node; start: typeof at } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [refused, setRefused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const dom = editor.view.dom;
    const untrack = trackTableFocus(editor);
    const choose = (event: Event) => {
      const cell = cellOfTarget(event.target);
      const grid = event.target instanceof Element ? event.target.closest('[data-atom="table"]') : null;
      // A tap fires focusin and click. A choice begun with the button is never carried to another table.
      setPick(previous => previous?.grid === grid ? previous : null);
      if (!cell) return;
      setAt(cell);
      setRefused(false);
    };
    const onRange = (event: Event) => {
      const chosen = (event as CustomEvent<TableRangeDetail>).detail;
      setRange(chosen && event.target instanceof Node ? { grid: event.target, rect: chosen.rect } : null);
      if (chosen) setAt(chosen.cell);
    };
    const onCopied = (event: Event) => setAnnounce((event as CustomEvent<boolean>).detail ? t.cut : t.copied);
    const onEmptied = (event: Event) => setAnnounce(t.emptied((event as CustomEvent<number>).detail));
    // A cell that takes the focus (Tab, arrows, click) is the cell the bar acts on.
    // While several are chosen, the focus a menu gives back to the first of them does not change the choice.
    const onFocusIn = (event: FocusEvent) => {
      if (!(event.target instanceof Element && event.target.closest('[data-atom="table"]')?.querySelector("[data-range-cell]"))) choose(event);
      refresh();
    };
    const onAction = (event: Event) => {
      setPick(null);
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
    dom.addEventListener("click", choose);
    dom.addEventListener(TABLE_RANGE_EVENT, onRange);
    dom.addEventListener(TABLE_EMPTIED_EVENT, onEmptied);
    dom.addEventListener(TABLE_COPIED_EVENT, onCopied);
    dom.addEventListener("focusin", onFocusIn);
    dom.addEventListener(TABLE_ACTION_EVENT, onAction);
    dom.addEventListener(TABLE_REFUSED_EVENT, onRefused);
    return () => {
      if (!editor.isDestroyed) editor.off("transaction", refresh);
      dom.removeEventListener("click", choose);
      dom.removeEventListener(TABLE_RANGE_EVENT, onRange);
      dom.removeEventListener(TABLE_EMPTIED_EVENT, onEmptied);
      dom.removeEventListener(TABLE_COPIED_EVENT, onCopied);
      dom.removeEventListener("focusin", onFocusIn);
      dom.removeEventListener(TABLE_ACTION_EVENT, onAction);
      dom.removeEventListener(TABLE_REFUSED_EVENT, onRefused);
      untrack();
    };
  }, [editor]);

  // The bar would cover the cells under a pressed mouse, and a drag would choose other ones: it waits for the release.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const dom = editor.view.dom, page = dom.ownerDocument;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const down = (event: PointerEvent) => { if (!bar.current && event.pointerType === "mouse" && cellOfTarget(event.target)) setPressed(true); };
    // After the click of this release, which must still meet the same cell.
    const up = () => { clearTimeout(timer); timer = setTimeout(() => setPressed(false), 0); };
    dom.addEventListener("pointerdown", down);
    page.addEventListener("pointerup", up);
    page.addEventListener("pointercancel", up);
    return () => {
      clearTimeout(timer);
      dom.removeEventListener("pointerdown", down);
      page.removeEventListener("pointerup", up);
      page.removeEventListener("pointercancel", up);
    };
  }, [editor]);

  // Back in the body text the bar goes away: it would lie over the sheet for a table nobody is working in.
  const inText = Boolean(editor && !editor.isDestroyed && editor.view.dom.ownerDocument.activeElement === editor.view.dom && !(editor.state.selection instanceof NodeSelection));
  const table = inText ? null : selectedTableState(editor);
  const target = table && tableTarget(editor);
  const grid = target && editor?.view.nodeDOM(target.pos);
  const start = pick && pick.grid === grid ? pick.start : null;
  const chosen = range && range.grid === grid ? range.rect : null;
  const ask = (detail: TableChooseDetail) => grid?.dispatchEvent(new CustomEvent(TABLE_CHOOSE_EVENT, { detail }));
  // Begun with the button: the cell tapped next is the other end.
  useEffect(() => {
    if (start && editor?.isEditable) grid?.dispatchEvent(new CustomEvent<TableChooseDetail>(TABLE_CHOOSE_EVENT, { detail: { anchor: start, cell: at } }));
  }, [start, at, grid, editor]);
  const [preview, setPreview] = useState<TableState | null>(null);
  const shown = Boolean(editor && !editor.isDestroyed && table && !pressed);
  // The bar lies over the top of the sheet: a chosen cell under it moves out by just that much.
  useEffect(() => {
    if (!shown || !(grid instanceof HTMLElement)) return;
    const cell = grid.querySelector<HTMLElement>("[data-range-cell]") ?? document.activeElement;
    const stage = cell?.closest<HTMLElement>("[data-work-scroll]");
    const own = bar.current?.getBoundingClientRect();
    if (!own || !stage || !cell || !grid.contains(cell)) return;
    const box = cell.getBoundingClientRect(), over = own.bottom + 8 - box.top;
    if (over > 0 && box.bottom > own.top) stage.scrollBy({ top: -over, behavior: "instant" });
  }, [shown, grid]);
  // A command draws the table again and the cell that had the focus is gone: the same place takes it back.
  const changed = useRef(false);
  useEffect(() => {
    if (!changed.current) return;
    changed.current = false;
    if (!table || !(grid instanceof HTMLElement) || grid.ownerDocument.activeElement !== grid.ownerDocument.body) return;
    const { row, column } = clampCell(table, at);
    grid.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)?.focus({ preventScroll: true });
  });
  if (!editor || editor.isDestroyed || !table || pressed) return null;
  const availability = tableAvailability(editor.schema, schemaVersion, editor.isEditable);
  if (!availability.enabled) return <p role="status" data-table-bar-off="">{availability.reason}</p>;

  const cell = clampCell(table, at);
  const rect = chosen ?? rectOf(cell, cell);
  const toggleRange = () => {
    if (start) ask(null);
    setPick(grid && !start ? { grid, start: cell } : null);
  };
  const apply = (next: typeof table) => {
    const done = writeTable(editor, next);
    changed.current = done;
    setRefused(!done);
  };
  const act = (action: TableAction) => {
    const next = tableAfter(table, action, cell, rect);
    if (next === table) { setAnnounce(t.actionRefused); return; }
    apply(next);
    setPick(null);
    if (chosen && (action === "merge" || action === "rowDelete" || action === "columnDelete")) setAt({ row: rect.row, column: rect.column });
  };
  return (
    <div ref={bar} data-table-bar="">
      <TableMenus table={table} cell={cell} canMerge={canMergeRect(table, rect)} chosenFill={chosen ? rectFill(table, chosen) : undefined}
        picking={!!start} onAction={act} onRange={toggleRange} onPreview={() => setPreview(table)}
        onHeaderFill={(color) => apply(withHeaderFill(table, color))} onCellFill={(color) => apply(withRectFill(table, rect, color))}
        onCaption={() => { const now = tableTarget(editor); if (now) askForCaption(editor.view.dom, { pos: now.pos }); }}
        onConvert={() => { const now = tableTarget(editor); if (now && editor.commands.setNodeSelection(now.pos)) askToConvert(editor, "paragraph"); }} />
      {start && <div data-table-range="">
        {rect.rowSpan * rect.columnSpan === 1 && <span role="status">{t.lastCell}</span>}
        <Button tone="quiet" aria-label={t.cancelRange} onClick={toggleRange}>{t.cancel}</Button>
      </div>}
      <p role="status" data-table-bar-cell="">{t.barCell(cell.row + 1, cell.column + 1)}{chosen && ` ${t.rangeStatus(chosen.rowSpan, chosen.columnSpan)}.`}</p>
      <p data-table-keys="">{t.keysHint}</p>
      {preview && <ColumnPreview table={preview} close={() => setPreview(null)} />}
      <p role="status" data-table-announce="">{announce}</p>
      {refused && <p role="alert">{t.barRefused}</p>}
    </div>
  );
}

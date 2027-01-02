"use client";

// ED-CIJELI (C-60): the table's tools, a small plate over the table (`plate/ObjectPlate.tsx`) with a row of menus
// (`TableMenus.tsx`). It acts on the table under the mouse, or else on the one with the focus or the selection. Click a cell to choose it; several cells chosen in the grid (`table-range.ts`) take the merge, the fill
// and the removal together. In a work that cannot hold or write the table it says why instead of vanishing.
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { useEffect, useReducer, useRef, useState } from "react";

import { canAddColumn, canAddRow, canDeleteColumn, canDeleteRow, canMergeText, MAX_CELL_CODE_POINTS, type Rect, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import type { TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import { TABLE_CHOOSE_EVENT, TABLE_COPIED_EVENT, TABLE_RANGE_EVENT, type TableChooseDetail, type TableRangeDetail } from "../../../../../editor-core/src/editor/table-range.ts";
import { TABLE_MOVE_EVENT, TABLE_WIDTHS_EVENT, sharesOf, type TableMoveDetail, type TableWidthsDetail } from "../../../../../editor-core/src/editor/table-edges.ts";
import { commentHighlightKey } from "../../../../../editor-core/src/editor/comment-anchor.ts";
import { changeTableStructure, tableStructureRefusal, type TableStructureAction } from "../../../../../editor-core/src/editor/table-split-join.ts";
import { linesTogether } from "../../../../../editor-core/src/editor/table-lines.ts";
import { tidyText } from "@/editor/extensions-v4";
import { tableLimitsHr as limits } from "./table-limits.messages.hr";
import { TABLE_ACTION_EVENT, TABLE_EMPTIED_EVENT, TABLE_REFUSED_EVENT, type TableActionDetail, type TableRefusal } from "../../../../../editor-core/src/editor/table-view.ts";
import { canRemoveCommentNode } from "../comments/guard-node";
import { askForCaption } from "../caption/caption-edit.ts";
import { askToConvert } from "../convert/ask-to-convert.ts";
import { ObjectPlate } from "../plate/ObjectPlate";
import { ColumnPreview } from "./ColumnPreview";
import { Shape, TableMenus, type WidthChange } from "./TableMenus";
import menuStyles from "./TableMenus.module.css";
import { tableHr as t } from "./messages.hr.ts";
import {
  canMergeRect, cellOfTarget, clampCell, evenColumns, gridTarget, moveAtCell, moveLines, rectFill, rectOf, selectedTableState, tableAfter, tableTarget, trackTableFocus, wholeLine, withHeaderFill, withRectFill, widenColumn, writeTable, type CellMove,
} from "./table-edit.ts";
import { measurementWarnings } from "./measurement.ts";
import { roundColumn, sortByColumn, sortRefusal, totalAbove, withTotal, type Total } from "./table-calc.ts";
import { tableAvailability } from "./table-commands.ts";
import { rememberFill } from "./table-fills.ts";
import "./table-edges.css";

/** One step of the menus, in shares: a tenth of an average column. */
const WIDER = 10;
type Place = { grid: Element | null; row: number; column: number };
type Props = { editor: Editor | null; schemaVersion: number | undefined };

function tooLong(cell: Element) {
  const text = tidyText(cell.textContent ?? "");
  return text.length > MAX_CELL_CODE_POINTS && Array.from(text.slice(0, MAX_CELL_CODE_POINTS * 2 + 1)).length > MAX_CELL_CODE_POINTS;
}

export function TableSelectionBar({ editor, schemaVersion }: Props) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [at, setPlace] = useState<Place>({ grid: null, row: 0, column: 0 });
  // The same cell said again is no change: a choice under way answers every change of `at` with the cell it already has.
  const [setAt] = useState(() => (next: Place) => setPlace((was) => (was.grid === next.grid && was.row === next.row && was.column === next.column ? was : next)));
  // The cells chosen in the grid, and the first cell of a choice begun with the button (a touch screen has no Shift).
  const [range, setRange] = useState<{ grid: Node; rect: Rect } | null>(null);
  const [pick, setPick] = useState<{ grid: Node; start: { row: number; column: number } } | null>(null);
  const [near, setNear] = useState<HTMLElement | null>(null);
  const [refused, setRefused] = useState<boolean | "capacity" | "checking" | "uncertain" | TableRefusal>(false);
  const [overlong, setOverlong] = useState<Element | null>(null);
  // Escape, undo and a return to the stored value can restore the cell without a transaction.
  useEffect(() => {
    if (!overlong) return;
    const check = () => { if (!tooLong(overlong)) setOverlong(null); };
    const clear = () => setOverlong(null);
    overlong.addEventListener("input", check);
    overlong.addEventListener("keyup", check);
    overlong.addEventListener("focusout", clear);
    return () => {
      overlong.removeEventListener("input", check);
      overlong.removeEventListener("keyup", check);
      overlong.removeEventListener("focusout", clear);
    };
  }, [overlong]);
  const checking = useRef<Place | null>(null);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const dom = editor.view.dom;
    const untrack = trackTableFocus(editor);
    // The plate is loaded on use (IDE-B1): a cell may already have the focus.
    const held = cellOfTarget(dom.ownerDocument.activeElement);
    if (held) setAt({ grid: dom.ownerDocument.activeElement?.closest('[data-atom="table"]') ?? null, row: held.row, column: held.column });
    const choose = (event: Event) => {
      const cell = cellOfTarget(event.target);
      const grid = event.target instanceof Element ? event.target.closest('[data-atom="table"]') : null;
      // A tap fires focusin and click. A choice begun with the button is never carried to another table.
      setPick(previous => previous?.grid === grid ? previous : null);
      if (!cell) return;
      setAt({ grid, row: cell.row, column: cell.column });
      // Closing the menu can briefly show the ProseMirror selection instead of the focused grid.
      // Only a real change of cell or another click cancels the request, not that transient redraw.
      const pending = checking.current;
      if (event.type === "click" || (pending && (pending.grid !== grid || pending.row !== cell.row || pending.column !== cell.column))) {
        checking.current = null;
        setRefused(false);
      }
    };
    const onRange = (event: Event) => {
      const chosen = (event as CustomEvent<TableRangeDetail>).detail;
      setRange(chosen && event.target instanceof Node ? { grid: event.target, rect: chosen.rect } : null);
      if (chosen) setAt({ grid: event.target instanceof Element ? event.target : null, row: chosen.cell.row, column: chosen.cell.column });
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
      const allowed = action === "rowAdd" || action === "rowBefore" ? canAddRow(current) : action === "columnAdd" || action === "columnBefore" ? canAddColumn(current)
        : action === "rowDelete" ? canDeleteRow(current) : canDeleteColumn(current);
      if (!allowed && action !== "rowDelete" && action !== "columnDelete") {
        setRefused("capacity");
        setAnnounce("");
        return;
      }
      const done = allowed && writeTable(editor, tableAfter(current, action, cell, rectOf(cell, cell)));
      setRefused(!done);
      setAnnounce(!done ? t.actionRefused
        : action === "rowBefore" ? t.rowFirst : action === "columnBefore" ? t.columnFirst
        : action === "rowAdd" ? t.rowAdded(cell.row + 1) : action === "columnAdd" ? t.columnAdded(cell.column + 1)
        : action === "rowDelete" ? t.rowDeleted(cell.row + 1) : t.columnDeleted(cell.column + 1));
    };
    const onMove = (event: Event) => {
      const detail = (event as CustomEvent<TableMoveDetail>).detail;
      const current = selectedTableState(editor);
      const next = current && moveLines(current, detail);
      if (!current || !next) { setAnnounce(t.moveRefused); return; }
      const done = writeTable(editor, next);
      setRefused(!done);
      if (!done) return;
      const [from, to] = linesTogether(current.merges ?? [], detail.axis, detail.at);
      const place = (detail.border > from ? detail.border - (to - from) : detail.border) + 1;
      setAnnounce(detail.axis === "row" ? t.rowMoved(place) : t.columnMoved(place));
    };
    // The table under the mouse, which need not be the one with the cursor.
    const onWidths = (event: Event) => {
      const at = gridTarget(editor, event.target instanceof HTMLElement ? event.target : null);
      const current = at && selectedTableState(editor, at);
      const done = !!current && writeTable(editor, { ...current, columnWidths: (event as CustomEvent<TableWidthsDetail>).detail.shares }, at);
      setAnnounce(done ? t.widthsChanged : t.actionRefused);
    };
    const onRefused = (event: Event) => {
      // A rejected paste need not have reached the DOM. Only a live invalid cell
      // with a measured excess proves a length problem.
      const active = dom.ownerDocument.activeElement;
      const at = cellOfTarget(active);
      const detail = (event as CustomEvent<{ row: number; column: number; reason?: TableRefusal }>).detail;
      if (detail?.reason) {
        setOverlong(null);
        setRefused(detail.reason);
        setAnnounce("");
        return;
      }
      if (active && at && event.target instanceof Element && event.target.contains(active)
          && at.row === detail?.row && at.column === detail?.column
          && active.getAttribute("aria-invalid") === "true" && tooLong(active)) {
        setRefused(false);
        setOverlong(active);
        setAnnounce("");
      } else {
        setOverlong(null);
        setAnnounce(t.cellRefused);
      }
    };
    editor.on("transaction", refresh);
    dom.addEventListener("click", choose);
    dom.addEventListener(TABLE_RANGE_EVENT, onRange);
    dom.addEventListener(TABLE_EMPTIED_EVENT, onEmptied);
    dom.addEventListener(TABLE_COPIED_EVENT, onCopied);
    dom.addEventListener("focusin", onFocusIn);
    dom.addEventListener(TABLE_ACTION_EVENT, onAction);
    dom.addEventListener(TABLE_MOVE_EVENT, onMove);
    dom.addEventListener(TABLE_REFUSED_EVENT, onRefused);
    dom.addEventListener(TABLE_WIDTHS_EVENT, onWidths);
    return () => {
      checking.current = null;
      if (!editor.isDestroyed) editor.off("transaction", refresh);
      dom.removeEventListener("click", choose);
      dom.removeEventListener(TABLE_RANGE_EVENT, onRange);
      dom.removeEventListener(TABLE_EMPTIED_EVENT, onEmptied);
      dom.removeEventListener(TABLE_COPIED_EVENT, onCopied);
      dom.removeEventListener("focusin", onFocusIn);
      dom.removeEventListener(TABLE_ACTION_EVENT, onAction);
      dom.removeEventListener(TABLE_MOVE_EVENT, onMove);
      dom.removeEventListener(TABLE_REFUSED_EVENT, onRefused);
      dom.removeEventListener(TABLE_WIDTHS_EVENT, onWidths);
      untrack();
    };
  }, [editor, setAt]);

  // Back in the body text the bar goes away: it would lie over the sheet for a table nobody is working in.
  const inText = Boolean(editor && !editor.isDestroyed && editor.view.dom.ownerDocument.activeElement === editor.view.dom && !(editor.state.selection instanceof NodeSelection));
  const target = (editor && gridTarget(editor, near)) ?? (inText ? null : tableTarget(editor));
  const table = target && selectedTableState(editor, target);
  const grid = target && editor?.view.nodeDOM(target.pos);
  // A table nobody has clicked yet starts at its first cell; the menus say which row and column they act on.
  const own = at.grid === null || at.grid === grid ? at : { row: 0, column: 0 };
  const start = pick && pick.grid === grid ? pick.start : null;
  const chosen = range && range.grid === grid ? range.rect : null;
  const ask = (detail: TableChooseDetail) => grid?.dispatchEvent(new CustomEvent(TABLE_CHOOSE_EVENT, { detail }));
  // Begun with the button: the cell tapped next is the other end.
  useEffect(() => {
    if (start && editor?.isEditable) grid?.dispatchEvent(new CustomEvent<TableChooseDetail>(TABLE_CHOOSE_EVENT, { detail: { anchor: start, cell: { row: at.row, column: at.column } } }));
  }, [start, at, grid, editor]);
  const [preview, setPreview] = useState<TableState | null>(null);
  // A command draws the table again and the cell that had the focus is gone: the same place takes it back.
  // It holds what the table was before the command: effects of an earlier drawing may still wait when a command runs,
  // and they must leave this to the drawing that shows the new table.
  const changed = useRef<{ grid: HTMLElement; attrs: Record<string, unknown> } | null>(null);
  // A moved line takes the caret with it (ED-POB-87), also when the cell of its old place is still there.
  const moved = useRef<{ row: number; column: number } | null>(null);
  useEffect(() => {
    const pending = changed.current;
    if (!pending || (grid === pending.grid && target?.attrs === pending.attrs)) return;
    const goal = moved.current;
    changed.current = null;
    moved.current = null;
    // A move in one table must never carry its caret into another.
    if (!table || grid !== pending.grid || (!goal && pending.grid.ownerDocument.activeElement !== pending.grid.ownerDocument.body)) return;
    const { row, column } = clampCell(table, goal ?? own);
    pending.grid.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)?.focus({ preventScroll: true });
  });
  if (!editor || editor.isDestroyed) return null;
  const plate = { root: editor.view.dom, selector: '[data-atom="table"]', onNear: setNear };
  // Nothing to act on yet: the plate only watches for the mouse.
  if (!table || !(grid instanceof HTMLElement)) return <ObjectPlate {...plate} object={null} onLeave={() => undefined}>{null}</ObjectPlate>;
  const toCell = () => {
    const { row, column } = clampCell(table, own);
    grid.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)?.focus({ preventScroll: true });
  };
  const availability = tableAvailability(editor.schema, schemaVersion, editor.isEditable);
  if (!availability.enabled) return <ObjectPlate {...plate} object={grid} onLeave={toCell}><p role="status" data-says="" data-table-bar-off="">{availability.reason}</p></ObjectPlate>;

  const cell = clampCell(table, own);
  const rect = chosen ?? rectOf(cell, cell);
  // The button asks for the last cell; once it is chosen the commands are back, and act on the range.
  const picking = !!start && rect.rowSpan * rect.columnSpan === 1;
  const toggleRange = () => {
    if (start) ask(null);
    setPick(grid && !start ? { grid, start: cell } : null);
  };
  const apply = (next: typeof table) => {
    const done = writeTable(editor, next, target);
    changed.current = done ? { grid, attrs: target.attrs } : null;
    setRefused(!done);
  };
  const act = (action: TableAction) => {
    const next = tableAfter(table, action, cell, rect);
    if (next === table) { setAnnounce(t.actionRefused); return; }
    apply(next);
    setPick(null);
    if (chosen && (action === "merge" || action === "rowDelete" || action === "columnDelete")) setAt({ grid, row: rect.row, column: rect.column });
  };
  const move = (way: CellMove) => {
    const done = moveAtCell(table, way, cell);
    if (!done) { setAnnounce(t.moveRefused); return; }
    apply(done.table);
    if (!changed.current) return;
    moved.current = done.cell;
    setAt({ grid, ...done.cell });
    setAnnounce(way === "rowUp" || way === "rowDown" ? t.rowMoved(done.cell.row + 1) : t.columnMoved(done.cell.column + 1));
  };
  const sort = (down: boolean) => {
    const done = sortByColumn(table, cell, rect, down);
    if (!done) return;
    if (!done.changed) { setAnnounce(t.sortKept); return; }
    apply(done.table);
    if (!changed.current) return;
    if (!chosen) {
      moved.current = done.cell;
      setAt({ grid, ...done.cell });
    }
    setAnnounce(t.sorted(cell.column + 1, down));
  };
  const total = (kind: Total) => {
    const value = totalAbove(table, kind, cell), next = withTotal(table, kind, cell);
    if (!value || !next) return;
    apply(next);
    if (changed.current) setAnnounce(t.totalWritten(kind, value.text, value.count, value.rounded));
  };
  const round = (decimals: number) => {
    const done = roundColumn(table, cell, rect, decimals);
    if (done.changed === 0) { setAnnounce(t.rounded(0)); return; }
    apply(done.table);
    if (changed.current) setAnnounce(t.rounded(done.changed));
  };
  const structure = () => {
    const { doc } = editor.state;
    const { pos, attrs } = target;
    const next = doc.nodeAt(pos + 1);
    const split = { kind: "split", row: cell.row } as const;
    const join = { kind: "join", nextAttrs: next?.attrs ?? null } as const;
    // DecorationSet.find also returns adjacent ranges. Only a comment over the disappearing block matters.
    const commented = () => commentHighlightKey.getState(editor.state)?.find(pos + 1, pos + 2)
      .some(({ from, to }) => from < pos + 2 && to > pos + 1);
    const reason = (action: TableStructureAction) => {
      const problem = tableStructureRefusal(editor, pos, attrs, action);
      if (problem === "limit") return limits.size;
      if (problem) return t.structureReason[problem];
      return action.kind === "join" && commented() ? t.structureReason.comment : null;
    };
    return {
      row: cell.row, split: reason(split), join: reason(join), header: next?.attrs.header === true,
      async run(kind: "split" | "join") {
        const action = kind === "split" ? split : join;
        const stale = () => editor.isDestroyed || !editor.isEditable || editor.state.doc !== doc || gridTarget(editor, grid)?.attrs !== attrs;
        if (stale()) { setRefused(true); return; }
        if (kind === "join") {
          if (checking.current) return;
          const id = next?.attrs.nodeId;
          if (typeof id !== "string" || commented()) { setRefused(true); return; }
          // A whole-table thread has no text highlight. Check the original anchors on demand.
          const request = { grid, ...cell }, selection = editor.state.selection;
          checking.current = request;
          setRefused("checking");
          const safe = await canRemoveCommentNode(editor, id).catch(() => false);
          if (checking.current !== request) return;
          checking.current = null;
          if (!safe) { setRefused("uncertain"); return; }
          if (stale() || !editor.state.selection.eq(selection) || commented()) {
            setRefused(true);
            return;
          }
        }
        if (!changeTableStructure(editor, pos, attrs, action)) {
          setRefused(true);
          return;
        }
        changed.current = { grid, attrs };
        setRefused(false);
        setPick(null);
        setRange(null);
        setAnnounce(kind === "split" ? t.tableSplit : t.tablesJoined);
      },
    };
  };
  const changeWidth = (way: WidthChange) => {
    const shares = sharesOf(grid, table.rows[0]!.length, table.columnWidths);
    const next = way === "even" ? evenColumns(table) : widenColumn(table, shares, cell.column, way === "wider" ? WIDER : -WIDER);
    if (next === table) { setAnnounce(t.widthsKept); return; }
    apply(next);
    setAnnounce(t.widthsChanged);
  };
  const canMerge = canMergeRect(table, rect);
  const limit = overlong && grid.contains(overlong) ? limits.text : refused === "capacity" ? limits.size
    : refused === "reader-loading" ? t.pasteLoading : refused === "reader-failed" ? t.pasteFailed : null;
  return <>
    <ObjectPlate {...plate} object={grid} onLeave={toCell} hold={picking || !!refused || !!limit} data-table-bar="">
      <TableMenus structure={structure} grid={grid} table={table} cell={cell} canMerge={canMerge} mergeTooLong={!canMerge && !!chosen && !canMergeText(table, rect)} chosenFill={chosen ? rectFill(table, chosen) : undefined}
        picking={!!start} onAction={act} canMove={(way) => moveAtCell(table, way, cell) !== null} onMove={move}
        sortable={sortRefusal(table, rect)} canTotal={!chosen && totalAbove(table, "sum", cell) !== null} onSort={sort} onTotal={total} canRound={roundColumn(table, cell, rect, 0).count > 0} onRound={round} onWidth={"columnWidths" in target.attrs ? changeWidth : undefined} onRange={toggleRange} onPreview={() => setPreview(table)}
        onHeaderFill={(color) => { rememberFill(color); apply(withHeaderFill(table, color)); }}
        onPreset={(preset) => apply({ ...table, ...preset })}
        onLines={(lineStyle) => apply({ ...table, lineStyle })}
        onCellFill={(color, whole) => { rememberFill(color); apply(withRectFill(table, whole ? wholeLine(table, rect, whole) : rect, color)); }}
        onCaption={() => askForCaption(editor.view.dom, { pos: target.pos })}
        onConvert={() => { if (editor.commands.setNodeSelection(target.pos)) askToConvert(editor, "paragraph"); }} />
      {start && <>
        <button type="button" className={menuStyles.tool} aria-label={t.cancelRange} title={t.cancelRange} onMouseDown={(event) => event.preventDefault()} onClick={toggleRange}>
          <Shape name="cancel" /><span>{t.cancel}</span>
        </button>
        {picking ? <p role="status" data-says="">{t.lastCell}</p> : <p aria-hidden="true" data-says="">{t.rangeStatus(rect.rowSpan, rect.columnSpan)}</p>}
      </>}
      <p role="status" data-heard="" data-table-bar-cell="">{t.barCell(cell.row + 1, cell.column + 1)}{chosen && ` ${t.rangeStatus(chosen.rowSpan, chosen.columnSpan)}.`}</p>
      <p data-heard="" data-table-keys="">{t.keysHint}</p>
      <p role="status" data-heard="" data-table-announce="">{announce}</p>
      {measurementWarnings(table.rows).slice(0, 1).map((line) => <p key={line} role="status" data-says="" style={{ whiteSpace: "normal", minWidth: 0 }}>{line}</p>)}
      {limit ? <p role="alert" data-says="" style={{ whiteSpace: "normal", minWidth: 0 }}>{limit}</p>
        : refused === "checking" ? <p role="status" data-says="">{t.checkingComments}</p>
        : refused && <p role="alert" data-says="">{refused === "uncertain" ? t.joinNotConfirmed : t.barRefused}</p>}
    </ObjectPlate>
    {preview && <ColumnPreview table={preview} close={() => setPreview(null)} />}
  </>;
}

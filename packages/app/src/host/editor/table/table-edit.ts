// ED-CIJELI (C-60): edits of the table selected in the sheet, as the prototype's cell bar does them. The table is one
// atom block, so a "cell" is the one clicked in its drawn table; every edit goes through the shared table-ops and is
// written back with `updateBlockAtom`, which the document validator judges (a refused edit changes nothing).
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";

import { blockAtomFromAttrs } from "../../../../../editor-core/src/editor/interop-v4.ts";
import type { TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import {
  addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, canMergeText, deleteColumn, deleteRow, mergeCells, setCellFill, setHeader, setHeaderFill,
  setLandscape, setStripes, unmergeCell, type Cell, type Rect, type TableState,
} from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";

/** The fills the sheet offers, as #rrggbb (same as the insert dialog). */
export const TABLE_FILLS = ["#fff3a3", "#ffe9a8", "#d9f2d0", "#d6e8fb", "#f6d9e6", "#e6e6e6"] as const;

/**
 * The table block the user is working in: the selected table block, or the one holding the focused cell (or, while
 * a bar button has the focus, the one whose cell had it last). Null when there is none.
 */
export function tableTarget(editor: Editor | null): { pos: number; attrs: Record<string, unknown> } | null {
  if (!editor || editor.isDestroyed) return null;
  // A focused cell wins over an older block selection: the user is typing in that table now.
  const focused = editor.view.dom.ownerDocument.activeElement;
  const focusedGrid = focused instanceof Element && editor.view.dom.contains(focused) ? focused.closest<HTMLElement>('[data-atom="table"]') : null;
  const { selection } = editor.state;
  if (!focusedGrid && selection instanceof NodeSelection && selection.node.type.name === "table") return { pos: selection.from, attrs: selection.node.attrs };
  const grid = focusedGrid ?? lastGrid.get(editor);
  if (!grid || !grid.isConnected || !editor.view.dom.contains(grid)) return null;
  try {
    const pos = editor.view.posAtDOM(grid, 0);
    const node = editor.state.doc.nodeAt(pos);
    return node?.type.name === "table" ? { pos, attrs: node.attrs } : null;
  } catch { return null; }
}

/** The grid element of each editor whose cell had the focus last (set by `trackTableFocus`). */
const lastGrid = new WeakMap<Editor, HTMLElement>();

/** Remembers the table of the focused cell, so the bar can act on it after its button took the focus. */
export function trackTableFocus(editor: Editor): () => void {
  const dom = editor.view.dom;
  const onFocusIn = (event: FocusEvent) => {
    const grid = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-atom="table"]') : null;
    if (grid) lastGrid.set(editor, grid);
  };
  dom.addEventListener("focusin", onFocusIn);
  return () => dom.removeEventListener("focusin", onFocusIn);
}

/** The table the bar edits; null when nothing table-like is selected or focused. */
export function selectedTableState(editor: Editor | null): TableState | null {
  const target = tableTarget(editor);
  if (!target) return null;
  const fields = blockAtomFromAttrs("table", target.attrs);
  const rows = fields.rows;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return {
    rows: rows as string[][],
    header: fields.header === true,
    stripes: fields.stripes === true,
    landscape: fields.landscape === true,
    ...(typeof fields.headerFill === "string" ? { headerFill: fields.headerFill } : {}),
    ...(Array.isArray(fields.cellFills) ? { cellFills: fields.cellFills as never } : {}),
    ...(Array.isArray(fields.merges) ? { merges: fields.merges as never } : {}),
  };
}

/** The cell of the drawn table under an event target, or null when the target is not a cell of a table block. */
export function cellOfTarget(target: EventTarget | null): Cell | null {
  const element = target instanceof Element ? target.closest("td, th") : null;
  const row = element?.parentElement;
  if (!element || !row || row.tagName !== "TR" || !element.closest('[data-atom="table"]')) return null;
  // Drawn cells carry their grid position (a merge hides the cells it covers, so child order is not the column).
  const r = Number(element.getAttribute("data-row")), c = Number(element.getAttribute("data-col"));
  if (element.hasAttribute("data-row") && Number.isInteger(r) && Number.isInteger(c)) return { row: r, column: c };
  const siblings = row.parentElement ? Array.from(row.parentElement.children) : [];
  return { row: siblings.indexOf(row), column: Array.from(row.children).indexOf(element) };
}

export function clampCell(table: TableState, cell: Cell): Cell {
  return {
    row: Math.min(Math.max(cell.row, 0), table.rows.length - 1),
    column: Math.min(Math.max(cell.column, 0), (table.rows[0]?.length ?? 1) - 1),
  };
}

export function rectOf(anchor: Cell, cell: Cell): Rect {
  return {
    row: Math.min(anchor.row, cell.row), column: Math.min(anchor.column, cell.column),
    rowSpan: Math.abs(anchor.row - cell.row) + 1, columnSpan: Math.abs(anchor.column - cell.column) + 1,
  };
}

export function canMergeRect(table: TableState, rect: Rect): boolean {
  return rect.rowSpan * rect.columnSpan >= 2 && canMergeText(table, rect);
}

/** The table after a bar action; the caret cell and the selected rectangle are the caller's. */
export function tableAfter(table: TableState, action: TableAction, cell: Cell, rect: Rect): TableState {
  switch (action) {
    case "rowBefore": return addRowBefore(table, cell.row);
    case "rowAdd": return addRowAfter(table, cell.row);
    case "rowDelete": return deleteRow(table, cell.row);
    case "columnBefore": return addColumnBefore(table, cell.column);
    case "columnAdd": return addColumnAfter(table, cell.column);
    case "columnDelete": return deleteColumn(table, cell.column);
    case "header": return setHeader(table, !table.header);
    case "stripes": return setStripes(table, !table.stripes);
    case "landscape": return setLandscape(table, !table.landscape);
    case "merge": return mergeCells(table, rect);
    case "unmerge": return unmergeCell(table, cell);
  }
}

export const withHeaderFill = setHeaderFill;
export const withCellFill = setCellFill;

/** Writes the edited table into the table block in use; false when the document refuses it (nothing changes). */
export function writeTable(editor: Editor | null, table: TableState): boolean {
  const target = tableTarget(editor);
  if (!editor || !target) return false;
  // `null` clears an optional field: the command drops empty values before the validator sees them.
  return editor.commands.updateBlockAtomAt(target.pos, {
    rows: table.rows, header: table.header, stripes: table.stripes, landscape: table.landscape,
    headerFill: table.headerFill ?? null, cellFills: table.cellFills ?? null, merges: table.merges ?? null,
  });
}

/**
 * ED-OGL-4 "Uredi tablicu": the table made `rows` x `columns` by adding or taking off the last rows and columns
 * through the shared table-ops (merges and fills follow them). Null when an operation is refused on the way
 * (fewer than one row or column, or past the cell limit).
 */
export function resizeTable(table: TableState, rows: number, columns: number): TableState | null {
  if (!Number.isInteger(rows) || !Number.isInteger(columns) || rows < 1 || columns < 1) return null;
  let next = table;
  const width = (t: TableState) => t.rows[0]?.length ?? 0;
  while (next.rows.length !== rows) {
    const step = next.rows.length > rows ? deleteRow(next, next.rows.length - 1) : addRowAfter(next, next.rows.length - 1);
    if (step === next) return null;
    next = step;
  }
  while (width(next) !== columns) {
    const step = width(next) > columns ? deleteColumn(next, width(next) - 1) : addColumnAfter(next, width(next) - 1);
    if (step === next) return null;
    next = step;
  }
  return next;
}

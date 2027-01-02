// ED-CIJELI (C-60): edits of the table selected in the sheet, as the prototype's cell bar does them. The table is one
// atom block, so a "cell" is the one clicked in its drawn table; every edit goes through the shared table-ops and is
// written back with `updateBlockAtom`, which the document validator judges (a refused edit changes nothing).
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";

import { COLUMN_ALIGNS, COLUMN_WIDTH_UNIT } from "../../../../../editor-core/src/document/document/schema.ts";
import { areColumnWidths } from "../../../../../editor-core/src/document/document/validate-table-v4.ts";
import { blockAtomFromAttrs } from "../../../../../editor-core/src/editor/interop-v4.ts";
import type { TableMoveDetail } from "../../../../../editor-core/src/editor/table-edges.ts";
import { columnShares, linesTogether, moveColumnBorder, movedOrder, openBorders } from "../../../../../editor-core/src/editor/table-lines.ts";
import type { TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import {
  addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, canMergeText, coveredCells, deleteColumn, deleteRow, mergeCells, reorderLines, setCellFill, setHeader, setHeaderFill,
  setLandscape, setStripes, unmergeCell, type Cell, type Rect, type TableState,
} from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";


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
  return gridTarget(editor, focusedGrid ?? lastGrid.get(editor));
}

type TableTarget = { pos: number; attrs: Record<string, unknown> };

/** The table block a drawn grid belongs to. */
export function gridTarget(editor: Editor, grid: HTMLElement | null | undefined): TableTarget | null {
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

type UsedCell = { grid: HTMLElement; cell: Cell; shape: string };
/** The cell each editor's student used last (set by `trackUsedCell`), until the cursor leaves the table. */
const usedCell = new WeakMap<Editor, UsedCell>();

/** Rows x columns of a drawn grid; the table view writes `data-fields` before it draws the cells. */
function shapeOf(grid: HTMLElement): string {
  try {
    const { rows } = JSON.parse(grid.getAttribute("data-fields") ?? "") as { rows: string[][] };
    return `${rows.length}x${rows[0]?.length ?? 0}`;
  } catch { return ""; }
}

/**
 * Remembers the cell that holds the cursor, so "Uredi tablicu" acts on it after the menu and the dialog took the focus.
 * Forgotten when the cursor goes elsewhere in the text, and when rows or columns change while no cell has the focus: the
 * same numbers would then name another cell, and its text would be the one removed.
 */
export function trackUsedCell(editor: Editor): () => void {
  const dom = editor.view.dom;
  const remember = (event: Event) => {
    const cell = cellOfTarget(event.target);
    const grid = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-atom="table"]') : null;
    if (cell && grid) usedCell.set(editor, { grid, cell, shape: shapeOf(grid) });
  };
  const onPointerDown = (event: Event) => { if (!cellOfTarget(event.target)) usedCell.delete(editor); };
  let selection = editor.state.selection;
  const onTransaction = ({ transaction }: { transaction: Transaction }) => {
    const moved = transaction.selectionSet && !editor.state.selection.eq(selection);
    selection = editor.state.selection;
    const used = usedCell.get(editor);
    if (!used || used.grid.contains(dom.ownerDocument.activeElement)) return;
    const onTable = selection instanceof NodeSelection && gridTarget(editor, used.grid)?.pos === selection.from;
    if ((moved && !onTable) || shapeOf(used.grid) !== used.shape) usedCell.delete(editor);
  };
  dom.addEventListener("focusin", remember);
  dom.addEventListener("click", remember);
  dom.addEventListener("pointerdown", onPointerDown);
  editor.on("transaction", onTransaction);
  return () => {
    dom.removeEventListener("focusin", remember);
    dom.removeEventListener("click", remember);
    dom.removeEventListener("pointerdown", onPointerDown);
    editor.off("transaction", onTransaction);
    usedCell.delete(editor);
  };
}

/** The table and the cell the student used last; null when the cursor is in no cell. */
export function tableInUse(editor: Editor | null): { table: TableState; cell: Cell; grid: HTMLElement; target: TableTarget } | null {
  const used = editor && !editor.isDestroyed ? usedCell.get(editor) : undefined;
  const target = editor && used ? gridTarget(editor, used.grid) : null;
  const table = target && selectedTableState(editor, target);
  return used && target && table ? { table, cell: clampCell(table, used.cell), grid: used.grid, target } : null;
}

/** The table the bar edits (or the one at `target`); null when nothing table-like is selected or focused. */
export function selectedTableState(editor: Editor | null, target: TableTarget | null = tableTarget(editor)): TableState | null {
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
    ...("lineStyle" in target.attrs ? { lineStyle: (target.attrs.lineStyle ?? null) as TableState["lineStyle"] } : {}),
    ...(Array.isArray(fields.cellFills) ? { cellFills: fields.cellFills as never } : {}),
    ...(Array.isArray(fields.merges) ? { merges: fields.merges as never } : {}),
    ...(Array.isArray(target.attrs.cellAligns) ? { cellAligns: target.attrs.cellAligns as NonNullable<TableState["cellAligns"]> } : {}),
    ...(Array.isArray(target.attrs.columnAligns) ? { columnAligns: target.attrs.columnAligns as TableState["columnAligns"] } : {}),
    ...(Array.isArray(target.attrs.columnFormats) ? { columnFormats: target.attrs.columnFormats as TableState["columnFormats"] } : {}),
    ...(target.attrs.slantedHeaders === true ? { slantedHeaders: true as const } : {}),
    ...(Array.isArray(target.attrs.rowHeights) ? { rowHeights: target.attrs.rowHeights as number[] } : {}),
    ...(Array.isArray(target.attrs.columnWidths) ? { columnWidths: target.attrs.columnWidths as number[] } : {}),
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
  return rect.rowSpan * rect.columnSpan >= 2 && canMergeText(table, rect) && mergeCells(table, rect) !== table;
}

/** Every row or column of the rectangle, or none: a table keeps at least one. */
function deleteLines(table: TableState, first: number, count: number, total: number, remove: (t: TableState, at: number) => TableState): TableState {
  if (count >= total) return table;
  let next = table;
  for (let n = 0; n < count; n += 1) next = remove(next, first);
  return next;
}

/** The widths and alignments once `order` stands (null: a new column, as wide as the average); a table without its own widths gets none. */
function columnsIn(table: TableState, order: readonly (number | null)[]): Pick<TableState, "columnWidths" | "columnAligns" | "columnFormats"> {
  const { columnWidths, columnAligns, columnFormats } = table;
  const formats = columnFormats && order.map(n => n === null ? "" : columnFormats[n]!);
  const aligns = columnAligns && order.map(n => n === null ? "left" : columnAligns[n]!);
  return {
    ...(columnWidths && { columnWidths: columnShares(order.map(n => n === null ? COLUMN_WIDTH_UNIT : columnWidths[n]!)) }),
    ...(aligns && { columnAligns: aligns.some(a => a !== "left") ? aligns : undefined }),
    ...(formats && { columnFormats: formats.some(Boolean) ? formats : undefined }),
  };
}

/** The table after a bar action; the caret cell and the selected rectangle are the caller's. */
export function tableAfter(table: TableState, action: TableAction, cell: Cell, rect: Rect): TableState {
  const next = changedBy(table, action, cell, rect);
  const lines: (number | null)[] = Array.from({ length: table.rows[0]!.length }, (_, n) => n);
  const more = next.rows[0]!.length - lines.length;
  if (more === 0) return next;
  if (more > 0) lines.splice(action === "columnBefore" ? cell.column : cell.column + 1, 0, null);
  else lines.splice(rect.columnSpan < 2 ? cell.column : rect.column, -more);
  return { ...next, ...columnsIn(table, lines) };
}

function changedBy(table: TableState, action: TableAction, cell: Cell, rect: Rect): TableState {
  switch (action) {
    case "rowBefore": return addRowBefore(table, cell.row);
    case "rowAdd": return addRowAfter(table, cell.row);
    case "rowDelete": return rect.rowSpan < 2 ? deleteRow(table, cell.row) : deleteLines(table, rect.row, rect.rowSpan, table.rows.length, deleteRow);
    case "columnBefore": return addColumnBefore(table, cell.column);
    case "columnAdd": return addColumnAfter(table, cell.column);
    case "columnDelete": return rect.columnSpan < 2 ? deleteColumn(table, cell.column) : deleteLines(table, rect.column, rect.columnSpan, table.rows[0]!.length, deleteColumn);
    case "header": return setHeader(table, !table.header);
    case "stripes": return setStripes(table, !table.stripes);
    case "landscape": return setLandscape(table, !table.landscape);
    case "merge": return mergeCells(table, rect);
    case "unmerge": return unmergeCell(table, cell);
  }
}

export const withHeaderFill = setHeaderFill;

const cellsOf = (rect: Rect): Cell[] => Array.from({ length: rect.rowSpan * rect.columnSpan }, (_, n) =>
  ({ row: rect.row + Math.floor(n / rect.columnSpan), column: rect.column + n % rect.columnSpan }));

/** The colour of every cell of the rectangle (covered cells take none). */
export const withRectFill = (table: TableState, rect: Rect, color: string | null): TableState =>
  cellsOf(rect).reduce((next, cell) => setCellFill(next, cell, color), table);

/** The rectangle stretched over its whole rows or columns. */
export function wholeLine(table: TableState, at: Cell | Rect, line: "row" | "column"): Rect {
  const rect = "rowSpan" in at ? at : rectOf(at, at);
  return line === "row" ? { ...rect, column: 0, columnSpan: table.rows[0]?.length ?? 1 } : { ...rect, row: 0, rowSpan: table.rows.length };
}

/** The colour the cells of the rectangle share, null for none, "mixed" when they differ. */
export function rectFill(table: TableState, rect: Rect): string | null {
  const hidden = coveredCells(table);
  const colours = new Set(cellsOf(rect).filter((c) => !hidden.has(`${c.row},${c.column}`))
    .map((c) => table.cellFills?.find((f) => f.row === c.row && f.column === c.column)?.color ?? null));
  return colours.size > 1 ? "mixed" : [...colours][0] ?? null;
}

/** Writes the edited table into the table block in use; false when the document refuses it (nothing changes). */
export function writeTable(editor: Editor | null, table: TableState, target: TableTarget | null = tableTarget(editor)): boolean {
  if (!editor || !target) return false;
  const aligns = table.columnAligns ?? null;
  if (aligns && (!("columnAligns" in target.attrs) || aligns.length !== table.rows[0]!.length ||
      !aligns.every(a => COLUMN_ALIGNS.includes(a)) || aligns.every(a => a === "left"))) return false;
  // `null` clears an optional field: the command drops empty values before the validator sees them.
  // Each action is its own step back, however fast one follows the other.
  return editor.chain().command(({ tr }) => { closeHistory(tr); return true; }).updateBlockAtomAt(target.pos, {
    rows: table.rows, header: table.header, stripes: table.stripes, landscape: table.landscape,
    headerFill: table.headerFill ?? null, cellFills: table.cellFills ?? null, merges: table.merges ?? null,
  }).command(({ tr }) => {
    // The shared command only handles v4 fields. Carry the v5 layout in
    // the same transaction, including nulls when the last override goes.
    const node = tr.doc.nodeAt(target.pos);
    if (!node || !("columnWidths" in node.attrs)) return true;
    const attrs = { ...node.attrs };
    let changed = false;
    for (const key of ["columnWidths", "cellAligns", "columnAligns", "rowHeights", "lineStyle", "columnFormats", "slantedHeaders"] as const) {
      if (!(key in attrs) || JSON.stringify(attrs[key]) === JSON.stringify(table[key] ?? null)) continue;
      if (key === "columnWidths" && table.columnWidths && !areColumnWidths(table.columnWidths, table.rows[0]!.length)) return false;
      // A table that lost its heading row has nothing to slant.
      attrs[key] = key === "slantedHeaders" && !table.header ? null : table[key] ?? null;
      changed = true;
    }
    if (changed) tr.setNodeMarkup(target.pos, undefined, attrs);
    return true;
  }).run();
}

const countOf = (table: TableState, axis: "row" | "column") => axis === "row" ? table.rows.length : table.rows[0]!.length;

/** ED-POB-87: the table with a row or column in another place; null when it may not go there. */
export function moveLines(table: TableState, { axis, at, border }: TableMoveDetail): TableState | null {
  const order = movedOrder(table.merges ?? [], axis, countOf(table, axis), table.header, at, border);
  return order && { ...reorderLines(table, axis, order), ...(axis === "column" ? columnsIn(table, order) : {}) };
}

/** ED-POB-87: a wider or narrower column, for the menus; its neighbour gives or takes. The same table at the limit. */
export function widenColumn(table: TableState, shares: number[], column: number, by: number): TableState {
  const last = column === shares.length - 1;
  const next = moveColumnBorder(shares, last ? column : column + 1, last ? -by : by);
  return next.every((one, n) => one === shares[n]) ? table : { ...table, columnWidths: next };
}
export const evenColumns = (table: TableState): TableState => ({ ...table, columnWidths: table.rows[0]!.map(() => COLUMN_WIDTH_UNIT) });

const MOVES = { rowUp: ["row", false], rowDown: ["row", true], columnLeft: ["column", false], columnRight: ["column", true] } as const;
export type CellMove = keyof typeof MOVES;

/** One step for the line of the cell, past a merged cell whole; null at the edge. `cell` is where the cell stands after it. */
export function moveAtCell(table: TableState, move: CellMove, cell: Cell): { table: TableState; cell: Cell } | null {
  const [axis, forward] = MOVES[move];
  const boxes = table.merges ?? [];
  const [from, to] = linesTogether(boxes, axis, cell[axis]);
  const open = openBorders(boxes, axis, countOf(table, axis), table.header);
  const border = forward ? open.find((n) => n > to) : open.filter((n) => n < from).at(-1);
  const next = border === undefined ? null : moveLines(table, { axis, at: from, border });
  return next && { table: next, cell: { ...cell, [axis]: cell[axis] - from + (forward ? border! - (to - from) : border!) } };
}

/** The merged cell that the cell is a part of, whether it is the one drawn or a covered one. */
export const mergeAt = (table: TableState, { row, column }: Cell) =>
  (table.merges ?? []).find((m) => row >= m.row && row < m.row + m.rowSpan && column >= m.column && column < m.column + m.columnSpan);

/** The adding and removing entries of "Uredi tablicu". */
export type CellEdit = "rowAdd" | "columnAdd" | "rowDelete" | "columnDelete";

/**
 * ED-OGL-4 "Uredi tablicu": the table after one entry, which acts on the cell with the cursor as the sample's `tableOps`
 * does (merges and fills follow through the shared table-ops). A row under a merged cell, or a column right of it, goes
 * after the whole merged cell. `line` is the row or column acted on. Null when refused (the last one, or the cell limit).
 */
export function editAtCell(table: TableState, action: CellEdit, at: Cell): { table: TableState; line: number } | null {
  const inside = clampCell(table, at);
  const merge = mergeAt(table, inside);
  const row = !merge ? inside.row : action === "rowAdd" ? merge.row + merge.rowSpan - 1 : merge.row;
  const column = !merge ? inside.column : action === "columnAdd" ? merge.column + merge.columnSpan - 1 : merge.column;
  const next = tableAfter(table, action, { row, column }, { row, column, rowSpan: 1, columnSpan: 1 });
  return next === table ? null : { table: next, line: action === "rowAdd" || action === "rowDelete" ? row : column };
}

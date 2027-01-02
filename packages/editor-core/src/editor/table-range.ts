/**
 * ED-POB-85: several cells of one table chosen together, by dragging the mouse, with Shift and a click, or with Shift
 * and the arrows. The choice belongs to the drawn grid (`table-view.ts`) and is never stored: it marks the cells and
 * announces itself (`TABLE_RANGE_EVENT`), and the host decides what one action does to all of them.
 */
export const TABLE_RANGE_EVENT = "ductura-table-range";
/** The chosen cells went to the clipboard; `detail` is true when they were cut, so they are empty now. */
export const TABLE_COPIED_EVENT = "ductura-table-copied";
/** The host asks for a choice (a touch screen has no Shift): `null` drops it. */
export const TABLE_CHOOSE_EVENT = "ductura-table-choose";

type GridCell = { row: number; column: number };
export type TableRect = GridCell & { rowSpan: number; columnSpan: number };
/** `cell` is the end that moves; `rect` holds whole merged cells. */
export type TableRangeDetail = { anchor: GridCell; cell: GridCell; rect: TableRect } | null;
export type TableChooseDetail = { anchor: GridCell; cell: GridCell } | null;

const CELLS = "td[data-row], th[data-row]";
const MARK = "data-range-cell";
/** The grid lines a drawn cell stands on. */
export const boxOf = (el: HTMLElement): TableRect => ({
  row: Number(el.getAttribute("data-row")), column: Number(el.getAttribute("data-col")),
  rowSpan: (el as HTMLTableCellElement).rowSpan || 1, columnSpan: (el as HTMLTableCellElement).colSpan || 1,
});
const touches = (a: TableRect, b: TableRect) => a.row < b.row + b.rowSpan && b.row < a.row + a.rowSpan
  && a.column < b.column + b.columnSpan && b.column < a.column + a.columnSpan;

/** The smallest rectangle around both cells that cuts no merged cell. */
export function rectAround(boxes: readonly TableRect[], a: GridCell, b: GridCell): TableRect {
  let rect: TableRect = { row: Math.min(a.row, b.row), column: Math.min(a.column, b.column),
    rowSpan: Math.abs(a.row - b.row) + 1, columnSpan: Math.abs(a.column - b.column) + 1 };
  for (let grew = true; grew;) {
    grew = false;
    for (const box of boxes) {
      if (!touches(box, rect)) continue;
      const row = Math.min(rect.row, box.row), column = Math.min(rect.column, box.column);
      const rowSpan = Math.max(rect.row + rect.rowSpan, box.row + box.rowSpan) - row;
      const columnSpan = Math.max(rect.column + rect.columnSpan, box.column + box.columnSpan) - column;
      if (rowSpan === rect.rowSpan && columnSpan === rect.columnSpan) continue;
      rect = { row, column, rowSpan, columnSpan };
      grew = true;
    }
  }
  return rect;
}

export type TableRangeDeps = {
  editable: () => boolean;
  /** The cell element of an event target. */
  cellFrom: (target: EventTarget | null) => HTMLElement | null;
  neighbour: (cell: HTMLElement, dRow: number, dColumn: number) => HTMLElement | null;
  focusCell: (cell: HTMLElement) => void;
  /** Whether the moving end of the text selection is at that edge of the cell's text. */
  atEdge: (cell: HTMLElement, end: boolean) => boolean;
  /** Empties every cell of the rectangle in one change. */
  empty: (rect: TableRect) => void;
};

const ARROWS: Partial<Record<string, readonly [number, number]>> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] };

// Only a tab-delimited rectangle is read as TSV. Preserve literal quotes and
// whitespace that the reader would otherwise interpret as syntax or trim.
function tsvField(value: string): string {
  return value.includes('"') || value.trim() !== value || /[\t\r\n]/u.test(value)
    ? '"' + value.replaceAll('"', '""') + '"' : value;
}

export function createTableRange(dom: HTMLElement, deps: TableRangeDeps) {
  let range: Exclude<TableRangeDetail, null> | null = null;
  let last: HTMLElement | null = null;
  let grid = "";
  let drag: HTMLElement | null = null;
  const page = dom.ownerDocument;
  const cells = () => Array.from(dom.querySelectorAll<HTMLElement>(CELLS));
  const at = (g: GridCell) => dom.querySelector<HTMLElement>(`[data-row="${g.row}"][data-col="${g.column}"]`);
  const place = (el: HTMLElement): GridCell => { const { row, column } = boxOf(el); return { row, column }; };
  const layout = () => JSON.stringify(cells().map(boxOf));

  function mark(): void {
    for (const cell of cells()) {
      const on = range !== null && touches(boxOf(cell), range.rect);
      cell.toggleAttribute(MARK, on);
      if (deps.editable()) cell.setAttribute("aria-selected", String(on));
      else cell.removeAttribute("aria-selected");
    }
  }
  function announce(): void {
    mark();
    dom.dispatchEvent(new CustomEvent<TableRangeDetail>(TABLE_RANGE_EVENT, { bubbles: true, detail: range }));
  }
  function clear(): void {
    if (!range) return;
    range = null;
    announce();
  }
  function choose(anchor: GridCell, cell: GridCell): void {
    if (anchor.row === cell.row && anchor.column === cell.column) { clear(); return; }
    range = { anchor, cell, rect: rectAround(cells().map(boxOf), anchor, cell) };
    grid = layout();
    announce();
  }

  /** True when the key belongs to the choice; the caret keeps every other key. */
  function onKey(event: KeyboardEvent, cell: HTMLElement): boolean {
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    const step = ARROWS[event.key];
    if (plain && event.shiftKey && step) {
      if (!range && step[1] !== 0 && !deps.atEdge(cell, step[1] > 0)) return false;
      const head = (range && at(range.cell)) ?? cell;
      const to = deps.neighbour(head, step[0], step[1]);
      event.preventDefault();
      if (!to) return true;
      const anchor = range?.anchor ?? place(cell);
      if (!range) deps.focusCell(cell);
      choose(anchor, place(to));
      return true;
    }
    if (!range) return false;
    if (plain && (event.key === "Delete" || event.key === "Backspace")) { event.preventDefault(); deps.empty(range.rect); return true; }
    if (event.key === "Escape") { event.preventDefault(); clear(); return true; }
    // Shift, Ctrl and the like on their own change nothing; what moves or writes goes on from one cell.
    if (plain && !["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(event.key)) clear();
    return false;
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || event.shiftKey) return;
    clear();
    // A finger scrolls the sheet; the bar has "Odaberi raspon" for it.
    const cell = deps.cellFrom(event.target);
    if (cell && deps.editable() && event.pointerType === "mouse") drag = cell;
  }
  function onPointerMove(event: PointerEvent): void {
    if (!drag) return;
    if (!(event.buttons & 1) || !drag.isConnected) { onPointerUp(); return; }
    const over = deps.cellFrom(event.target);
    if (!over || !dom.contains(over) || (over === drag && !range)) return;
    // From the first other cell on the mouse chooses cells, not letters.
    if (!range) { dom.style.userSelect = "none"; page.getSelection()?.removeAllRanges(); }
    const to = place(over);
    if (range?.cell.row !== to.row || range.cell.column !== to.column) choose(place(drag), to);
  }
  function onPointerUp(): void {
    const from = drag;
    drag = null;
    if (dom.style.userSelect !== "none") return;
    dom.style.userSelect = "";
    if (from?.isConnected) deps.focusCell(from);
  }
  // With Shift the focus stays on the first cell, so the keys go on acting from there.
  const onMouseDown = (event: MouseEvent) => { if (event.shiftKey && last?.isConnected && deps.editable() && deps.cellFrom(event.target)) event.preventDefault(); };
  function onClick(event: MouseEvent): void {
    const cell = deps.cellFrom(event.target);
    if (!cell || !deps.editable()) return;
    if (!event.shiftKey || !last?.isConnected) { last = cell; return; }
    const anchor = last;
    if (!dom.contains(page.activeElement)) deps.focusCell(anchor);
    choose(place(anchor), place(cell));
  }
  const onFocusIn = (event: FocusEvent) => { last = deps.cellFrom(event.target) ?? last; };
  /** Ctrl+C, and Ctrl+X, which also empties the cells. Chosen cells leave as a table for Word and Excel, and as tabbed lines for the rest. Nothing chosen: the browser copies letters. */
  function onCopy(event: ClipboardEvent): void {
    const cut = event.type === "cut";
    if (!range || (cut && !deps.editable()) || !event.clipboardData || !deps.cellFrom(event.target)) return;
    const { rect } = range;
    const lines = Array.from({ length: rect.rowSpan }, () => Array.from({ length: rect.columnSpan }, () => ""));
    const table = page.createElement("table");
    const trs = lines.map(() => table.appendChild(page.createElement("tr")));
    for (const cell of cells()) {
      const box = boxOf(cell);
      if (!touches(box, rect)) continue;
      // R-79: a cell leaves as text, so its citation goes as the words the sheet shows.
      const text = [cell.textContent, cell.getAttribute("data-cite-label")].filter(Boolean).join(" ");
      lines[box.row - rect.row]![box.column - rect.column] = text;
      const td = trs[box.row - rect.row]!.appendChild(page.createElement(cell.tagName === "TH" ? "th" : "td"));
      td.textContent = text;
      if (box.rowSpan > 1) td.rowSpan = box.rowSpan;
      if (box.columnSpan > 1) td.colSpan = box.columnSpan;
    }
    event.preventDefault();
    event.clipboardData.setData("text/plain", lines.map(line => line.length === 1 ? line[0] : line.map(tsvField).join("\t")).join("\n"));
    event.clipboardData.setData("text/html", table.outerHTML);
    if (cut) deps.empty(rect);
    dom.dispatchEvent(new CustomEvent<boolean>(TABLE_COPIED_EVENT, { bubbles: true, detail: cut }));
  }
  const onChoose = (event: Event) => {
    const wanted = (event as CustomEvent<TableChooseDetail>).detail;
    if (wanted) choose(wanted.anchor, wanted.cell);
    else clear();
  };
  /** A click elsewhere on the page's text ends the choice; the buttons of the bar act on it. */
  const onOutside = (event: Event) => {
    if (range && event.target instanceof Element && !dom.contains(event.target) && event.target.closest(".ProseMirror")) clear();
  };

  dom.addEventListener("pointerdown", onPointerDown);
  dom.addEventListener("pointermove", onPointerMove);
  dom.addEventListener("mousedown", onMouseDown);
  dom.addEventListener("click", onClick);
  dom.addEventListener("copy", onCopy);
  dom.addEventListener("cut", onCopy);
  dom.addEventListener("focusin", onFocusIn);
  dom.addEventListener(TABLE_CHOOSE_EVENT, onChoose);
  page.addEventListener("pointerup", onPointerUp);
  page.addEventListener("pointerdown", onOutside);

  return {
    onKey,
    clear,
    choose,
    /** After the grid is drawn again: the choice stays only while its cells are the same ones and can be changed. */
    redrawn(): void {
      if (range && (!deps.editable() || layout() !== grid)) clear();
      else mark();
    },
    destroy(): void {
      page.removeEventListener("pointerup", onPointerUp);
      page.removeEventListener("pointerdown", onOutside);
    },
  };
}

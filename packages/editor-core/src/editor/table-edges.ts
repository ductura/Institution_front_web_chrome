/**
 * ED-POB-87: what stands on the edges of an editable table: a handle over the column and beside the row in use, which
 * drags the line to another place (a click chooses the whole line); a "+" along the lower and right edge for a new last
 * row and column; and a "+" at the border nearest to the mouse, which puts a line between two others. In a v5 table the
 * border between two columns is dragged to change their widths. None of it is part
 * of the document. The view only announces the change; the host makes it, as with the other table actions.
 *
 * The keyboard and a single tap have their own way: Alt+Shift+arrow in the cell, and the entries of "Uredi tablicu".
 */
import { columnShares, linesTogether, moveColumnBorder, movedOrder, openBorders, type LineAxis } from "./table-lines";
import type { TableRect } from "./table-range";

export const TABLE_MOVE_EVENT = "ductura-table-move";
/** The lines tied to `at` go to `border` (0 is before the first line). */
export type TableMoveDetail = { axis: LineAxis; at: number; border: number };

export const TABLE_WIDTHS_EVENT = "ductura-table-widths";
/** The shares of all columns after a border was dragged. */
export type TableWidthsDetail = { shares: number[] };

/** The shares of the columns of a drawn grid: the kept ones, or as wide as they stand now. */
export function sharesOf(grid: HTMLElement, count: number, kept: unknown): number[] {
  if (Array.isArray(kept) && kept.length === count) return kept as number[];
  const at: (number | undefined)[] = Array.from({ length: count + 1 });
  for (const cell of grid.querySelectorAll<HTMLTableCellElement>("td[data-row], th[data-row]")) {
    const rect = cell.getBoundingClientRect(), column = Number(cell.getAttribute("data-col"));
    at[column] = rect.left;
    at[column + cell.colSpan] = rect.right;
  }
  // A border every row merges over stands nowhere: its columns share the room evenly.
  for (let n = 1; n < count; n += 1) {
    if (at[n] !== undefined) continue;
    const next = at.findIndex((one, m) => m > n && one !== undefined), before = at[n - 1] ?? 0;
    at[n] = before + ((at[next] ?? before) - before) / (next - n + 1);
  }
  return columnShares(at.slice(1).map((one, n) => Math.max(0, (one ?? 0) - (at[n] ?? 0))));
}

export type TableEdgesDeps = {
  editable: () => boolean;
  cellFrom: (target: EventTarget | null) => HTMLElement | null;
  boxes: () => TableRect[];
  size: () => { row: number; column: number };
  header: () => boolean;
  move: (detail: TableMoveDetail) => void;
  /** A new line at a border: 0 is before the first line, the count is after the last. */
  add: (axis: LineAxis, border: number) => void;
  choose: (axis: LineAxis, at: number) => void;
  /** The widths kept in the document (null: none yet), or false where the document has no place for them (v4). */
  widths: () => number[] | null | false;
  resize: (shares: number[]) => void;
};

/** How far from the grid the edges stand, so that they cover neither its words nor each other. The tools of the table stand 22 px away (ObjectPlate). */
const ASIDE = 11, ABOVE = 2, BAR = 7;
/** The "+" between lines comes when the mouse is this near to a border, along the left edge (rows) or the first row (columns). */
const NEAR = 7, ALONG = 40;
/** The border between two columns is caught this near to it. */
const GRIP = 4;
/** How far a press may slip and still be a click. */
const SLIP = 4;
const LABELS = { row: { move: "Pomakni redak", add: "Dodaj redak na kraj", insert: "Dodaj redak ovdje" }, column: { move: "Pomakni stupac", add: "Dodaj stupac na kraj", insert: "Dodaj stupac ovdje" } } as const;
const AXES = ["row", "column"] as const;

export function createTableEdges(dom: HTMLElement, deps: TableEdgesDeps) {
  const page = dom.ownerDocument;
  const layer = page.createElement("div");
  layer.setAttribute("data-table-edges", "");
  layer.setAttribute("contenteditable", "false");
  const button = (axis: LineAxis, kind: "move" | "add" | "insert") => {
    const el = page.createElement("button");
    el.type = "button";
    // The grid is one tab stop; these are for the mouse and the finger.
    el.tabIndex = -1;
    el.setAttribute(`data-table-${kind}`, axis);
    el.setAttribute("aria-label", LABELS[axis][kind]);
    el.title = LABELS[axis][kind];
    layer.append(el);
    return el;
  };
  const handles = { row: button("row", "move"), column: button("column", "move") };
  const adders = { row: button("row", "add"), column: button("column", "add") };
  const between = { row: button("row", "insert"), column: button("column", "insert") };
  const line = page.createElement("div");
  line.setAttribute("data-table-drop", "");
  line.hidden = true;
  layer.append(line);

  let current: { row: number; column: number } | null = null;
  /** The border under the "+" between lines. */
  let gap: { axis: LineAxis; border: number; at: number } | null = null;
  let drag: { axis: LineAxis; at: number; id: number; start: number; moved: boolean; border: number | null; places: [number, number][] } | null = null;

  /** A border between columns being dragged: the shares and the width of the grid when it began. */
  let stretch: { id: number; border: number; start: number; shares: number[]; now: number[] } | null = null;

  /** The sheet can be drawn smaller or larger; places inside it are in its own units. */
  function frame() {
    const outer = dom.getBoundingClientRect();
    const scale = dom.offsetWidth ? outer.width / dom.offsetWidth || 1 : 1;
    return (rect: DOMRect) => new DOMRect((rect.left - outer.left) / scale, (rect.top - outer.top) / scale, rect.width / scale, rect.height / scale);
  }
  const cellRect = (axis: LineAxis, at: number) => Array.from(dom.querySelectorAll<HTMLElement>("td[data-row], th[data-row]"))
    .find((cell) => Number(cell.getAttribute(axis === "row" ? "data-row" : "data-col")) === at)?.getBoundingClientRect();
  const body = () => dom.querySelector("tbody")?.getBoundingClientRect();
  const cellIn = (cell: HTMLElement) => ({ row: Number(cell.getAttribute("data-row")), column: Number(cell.getAttribute("data-col")) });
  const put = (el: HTMLElement, x: number, y: number) => { el.style.left = `${x}px`; el.style.top = `${y}px`; };

  function place(): void {
    const all = body();
    layer.hidden = !deps.editable() || !current || !all;
    if (layer.hidden || !current || !all) return;
    const inside = frame();
    const grid = inside(all);
    for (const axis of AXES) {
      const [from, to] = linesTogether(deps.boxes(), axis, current[axis]);
      const first = cellRect(axis, from), last = cellRect(axis, to - 1);
      // The header stays the first row, so it has no handle.
      between[axis].hidden = gap?.axis !== axis;
      handles[axis].hidden = gap?.axis === axis || !first || !openBorders(deps.boxes(), axis, deps.size()[axis], deps.header()).includes(from) || deps.size()[axis] < 2;
      if (!first) continue;
      const a = inside(first), b = inside(last ?? first);
      if (axis === "row") put(handles.row, grid.left - ASIDE, (a.top + b.top + b.height) / 2);
      else put(handles.column, (a.left + b.left + b.width) / 2, grid.top - ABOVE);
    }
    // Under the source and the title too: the "+" lies over no words.
    put(adders.row, grid.left + grid.width / 2, dom.offsetHeight + BAR);
    adders.row.style.inlineSize = `${grid.width}px`;
    put(adders.column, grid.left + grid.width + BAR, grid.top + grid.height / 2);
    adders.column.style.blockSize = `${grid.height}px`;
    if (gap) {
      const spot = inside(new DOMRect(gap.at, gap.at, 0, 0));
      if (gap.axis === "row") put(between.row, grid.left - ASIDE, spot.top);
      else put(between.column, spot.left, grid.top);
    }
  }

  function show(cell: HTMLElement | null): void {
    if (!cell || drag || stretch) return;
    const { row, column } = cellIn(cell);
    if (current?.row === row && current.column === column) return;
    current = { row, column };
    place();
  }

  /** Where each open border stands on the screen, along the axis. */
  function borderPlaces(axis: LineAxis): [number, number][] {
    const all = body();
    if (!all) return [];
    const count = deps.size()[axis];
    return openBorders(deps.boxes(), axis, count, deps.header()).flatMap((n): [number, number][] => {
      const rect = n === count ? undefined : cellRect(axis, n);
      if (n < count && !rect) return [];
      return [[n, axis === "row" ? (rect ? rect.top : all.bottom) : rect ? rect.left : all.right]];
    });
  }
  /** The line that shows where the moved or the new line will stand. */
  function drawLine(axis: LineAxis, at: number): void {
    const all = body();
    line.hidden = !all;
    if (!all) return;
    const inside = frame();
    const grid = inside(all), spot = inside(new DOMRect(at, at, 0, 0));
    line.setAttribute("data-table-drop", axis);
    if (axis === "row") { put(line, grid.left, spot.top); line.style.inlineSize = `${grid.width}px`; line.style.blockSize = ""; }
    else { put(line, spot.left, grid.top); line.style.blockSize = `${grid.height}px`; line.style.inlineSize = ""; }
  }
  /** The mouse without a button: which border it is at, if any. */
  function lookForGap(event: PointerEvent): void {
    const on = event.target instanceof Element ? event.target.closest("[data-table-insert]") : null;
    if (on && gap) { drawLine(gap.axis, gap.at); return; }
    line.hidden = true;
    const all = body(), first = deps.editable() ? cellRect("row", 0) : undefined;
    let next: typeof gap = null;
    // Not over the handles: they are to be caught, not to flee.
    if (all && first && !(event.target instanceof Element && layer.contains(event.target))) {
      const { clientX: x, clientY: y } = event;
      const axis = x < all.left + ALONG && y > first.top + NEAR ? "row" : y < first.bottom - NEAR ? "column" : null;
      const at = axis === "row" ? y : x;
      const found = axis && borderPlaces(axis).find(([, place]) => Math.abs(place - at) <= NEAR);
      if (axis && found) next = { axis, border: found[0], at: found[1] };
    }
    if (gap?.axis === next?.axis && gap?.border === next?.border) return;
    gap = next;
    place();
  }
  /** The border between two columns under the mouse; a merged cell has only its outer ones. */
  function gripAt(event: MouseEvent): number | null {
    const cell = deps.editable() && deps.widths() !== false ? deps.cellFrom(event.target) : null;
    if (!cell) return null;
    const rect = cell.getBoundingClientRect(), { column } = cellIn(cell);
    const border = event.clientX >= rect.right - GRIP ? column + (cell as HTMLTableCellElement).colSpan : event.clientX <= rect.left + GRIP ? column : 0;
    return border > 0 && border < deps.size().column ? border : null;
  }
  function onGrip(event: PointerEvent): void {
    const border = event.button === 0 && event.pointerType !== "touch" && !drag && !stretch ? gripAt(event) : null;
    if (border === null) return;
    // The press is the border's: no caret, no choice of cells.
    event.stopPropagation();
    const shares = sharesOf(dom, deps.size().column, deps.widths());
    stretch = { id: event.pointerId, border, start: event.clientX, shares, now: shares };
    dom.setPointerCapture?.(event.pointerId);
  }
  function onStretch(event: PointerEvent): void {
    const all = body();
    if (!stretch || !all || event.pointerId !== stretch.id) return;
    const { border, shares, start } = stretch, total = shares.reduce((sum, one) => sum + one, 0);
    stretch.now = Math.abs(event.clientX - start) < SLIP ? shares : moveColumnBorder(shares, border, ((event.clientX - start) / all.width) * total);
    drawLine("column", all.left + (stretch.now.slice(0, border).reduce((sum, one) => sum + one, 0) / total) * all.width);
  }
  function finish(): void {
    stretch = null;
    dom.removeAttribute("data-table-grip");
    drag = null;
    line.hidden = true;
    dom.removeAttribute("data-table-moving");
  }
  function onDown(event: PointerEvent): void {
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-table-move]") : null;
    const axis = el?.getAttribute("data-table-move") as LineAxis | undefined;
    if (!el || !axis || !current || event.button !== 0 || drag) return;
    drag = { axis, at: current[axis], id: event.pointerId, start: axis === "row" ? event.clientY : event.clientX, moved: false, border: null, places: borderPlaces(axis) };
    el.setPointerCapture?.(event.pointerId);
  }
  function onMove(event: PointerEvent): void {
    if (stretch) { onStretch(event); return; }
    if (!drag || event.pointerId !== drag.id) {
      if (event.pointerType === "mouse" && !(event.buttons & 1)) { show(deps.cellFrom(event.target)); lookForGap(event); dom.toggleAttribute("data-table-grip", gripAt(event) !== null); }
      return;
    }
    const at = drag.axis === "row" ? event.clientY : event.clientX;
    if (!drag.moved && Math.abs(at - drag.start) < SLIP) return;
    drag.moved = true;
    dom.setAttribute("data-table-moving", drag.axis);
    const nearest = drag.places.reduce<[number, number] | null>((best, one) => (!best || Math.abs(one[1] - at) < Math.abs(best[1] - at) ? one : best), null);
    const { row, column } = deps.size();
    const goes = nearest && movedOrder(deps.boxes(), drag.axis, drag.axis === "row" ? row : column, deps.header(), drag.at, nearest[0]);
    drag.border = goes && nearest ? nearest[0] : null;
    if (nearest && drag.border !== null) drawLine(drag.axis, nearest[1]);
    else line.hidden = true;
  }
  function onUp(event: PointerEvent): void {
    if (stretch && event.pointerId === stretch.id) {
      const { now, shares } = stretch;
      finish();
      if (now.some((one, n) => one !== shares[n])) deps.resize(now);
      return;
    }
    if (!drag || event.pointerId !== drag.id) return;
    const { axis, at, border, moved } = drag;
    finish();
    if (!moved) deps.choose(axis, at);
    else if (border !== null) deps.move({ axis, at, border });
  }
  function onClick(event: MouseEvent): void {
    const el = event.target instanceof Element ? event.target : null;
    const last = el?.closest("[data-table-add]")?.getAttribute("data-table-add") as LineAxis | undefined;
    if (last) deps.add(last, deps.size()[last]);
    else if (gap && el?.closest("[data-table-insert]")) deps.add(gap.axis, gap.border);
  }
  const onKey = (event: KeyboardEvent) => { if ((drag || stretch) && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); finish(); } };
  // The cell keeps the focus and the caret while its edges are used.
  const onMouseDown = (event: MouseEvent) => { if (event.target instanceof Element && layer.contains(event.target)) event.preventDefault(); };
  const onGripMouse = (event: MouseEvent) => { if (stretch) { event.preventDefault(); event.stopPropagation(); } };
  const onFocus = (event: FocusEvent) => show(deps.cellFrom(event.target));
  /** Over the bars for a last line: they let a click through, so the mouse there has already left the table. */
  function overBars(event: MouseEvent): boolean {
    const all = body();
    if (!all || layer.hidden) return false;
    const outer = dom.getBoundingClientRect(), wide = 2 * BAR * (dom.offsetWidth ? outer.width / dom.offsetWidth || 1 : 1);
    const { clientX: x, clientY: y } = event;
    return x >= all.left && x <= all.right + wide && y >= all.top && y <= outer.bottom + wide && (x >= all.right || y >= outer.bottom - 1);
  }
  /** The edges stay while the mouse goes along a bar to its "+", and go once it is past. */
  function onAway(event: PointerEvent): void {
    if (event.target instanceof Node && dom.contains(event.target)) { page.removeEventListener("pointermove", onAway); return; }
    if (!overBars(event)) onLeave();
  }
  function onPointerLeave(event: PointerEvent): void {
    if (event.pointerType === "mouse" && !drag && !stretch && overBars(event)) page.addEventListener("pointermove", onAway);
    else onLeave();
  }
  function onLeave(): void {
    if (drag || stretch) return;
    page.removeEventListener("pointermove", onAway);
    dom.removeAttribute("data-table-grip");
    const active = deps.cellFrom(page.activeElement);
    current = null;
    gap = null;
    line.hidden = true;
    if (active && dom.contains(active)) show(active);
    else place();
  }

  dom.addEventListener("pointerdown", onGrip, true);
  dom.addEventListener("mousedown", onGripMouse, true);
  dom.addEventListener("pointerdown", onDown);
  dom.addEventListener("pointermove", onMove);
  dom.addEventListener("pointerup", onUp);
  dom.addEventListener("pointercancel", finish);
  dom.addEventListener("pointerleave", onPointerLeave);
  dom.addEventListener("mousedown", onMouseDown);
  dom.addEventListener("click", onClick);
  dom.addEventListener("focusin", onFocus);
  dom.addEventListener("focusout", onLeave);
  dom.addEventListener("input", place);
  page.addEventListener("keydown", onKey, true);

  return {
    /** After the grid is drawn: the edges stand on the new one. */
    redrawn(): void {
      finish();
      gap = null;
      dom.append(layer);
      const { row, column } = deps.size();
      if (current) current = { row: Math.min(current.row, row - 1), column: Math.min(current.column, column - 1) };
      place();
    },
    destroy(): void {
      page.removeEventListener("keydown", onKey, true);
      page.removeEventListener("pointermove", onAway);
    },
  };
}

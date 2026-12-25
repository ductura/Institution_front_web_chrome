/**
 * ED-POB-65: the line between two columns is dragged with the mouse on the sheet itself, and a double click on it makes
 * the column before it as wide as its text. Nothing new stands in the table: near a line the pointer changes and the
 * line shows. A finger scrolls the sheet; for it and for the keyboard the bar has "Širina stupaca".
 */
import { equalWidths, moveEdge, storedWidths, withWidth } from "./column-widths";
import { COLUMN_WIDTH_UNIT } from "../document/document/schema";

/** Screen pixels around a line that take hold of it; the text of a cell starts farther in. */
const REACH = 4;
/** The narrowest column a drag leaves, in screen pixels. */
const NARROWEST = 28;

export type ColumnResizeDeps = {
  /** The widths of an editable table whose document can hold them (null for equal ones); undefined otherwise. */
  widths: () => readonly number[] | null | undefined;
  cellFrom: (target: EventTarget | null) => HTMLElement | null;
  commit: (widths: number[] | null) => void;
};

/** Writes the widths into the drawn table; equal ones need no columns of their own. */
export function drawWidths(dom: HTMLElement, widths: readonly number[] | null): void {
  const table = dom.querySelector("table");
  if (!table) return;
  let group = table.querySelector(":scope > colgroup");
  if (!widths) { group?.remove(); return; }
  if (!group) {
    group = dom.ownerDocument.createElement("colgroup");
    table.insertBefore(group, table.tBodies[0] ?? null);
  }
  while (group.children.length > widths.length) group.lastElementChild!.remove();
  while (group.children.length < widths.length) group.append(dom.ownerDocument.createElement("col"));
  widths.forEach((width, at) => { (group.children[at] as HTMLElement).style.width = `${width / widths.length}%`; });
}

type Drag = { id: number; edge: number; x: number; start: number[]; now: number[]; perPixel: number };

export function createColumnResize(dom: HTMLElement, deps: ColumnResizeDeps) {
  const page = dom.ownerDocument;
  const line = page.createElement("i");
  line.setAttribute("data-column-line", "");
  line.setAttribute("aria-hidden", "true");
  let drag: Drag | null = null;
  /** The line pressed last: while the pointer is captured, a double click names the whole table and not the cell. */
  let pressed: { edge: number; x: number } | null = null;

  const columnsOf = () => dom.querySelectorAll("tr:first-child > *").length === 0 ? 0
    : Array.from(dom.querySelectorAll<HTMLTableCellElement>("tr:first-child > *")).reduce((all, cell) => all + cell.colSpan, 0);

  /** The line under the pointer: the column before it and where it stands; none at the outer edges or inside a merge. */
  function edgeAt(event: MouseEvent): { edge: number; x: number } | null {
    if (deps.widths() === undefined) return null;
    const cell = deps.cellFrom(event.target);
    if (!cell || !dom.contains(cell)) return null;
    const box = cell.getBoundingClientRect(), first = Number(cell.getAttribute("data-col"));
    if (event.clientX - box.left <= REACH) return first > 0 ? { edge: first - 1, x: box.left } : null;
    const last = first + (cell as HTMLTableCellElement).colSpan - 1;
    return box.right - event.clientX <= REACH && last < columnsOf() - 1 ? { edge: last, x: box.right } : null;
  }

  function show(x: number | null, held = false): void {
    dom.toggleAttribute("data-column-edge", x !== null);
    const body = dom.querySelector("tbody");
    if (x === null || !body) { line.remove(); return; }
    // Shares of the block, so that a zoomed sheet needs no other arithmetic.
    const own = dom.getBoundingClientRect(), rows = body.getBoundingClientRect();
    line.toggleAttribute("data-held", held);
    line.style.insetInlineStart = `${((x - own.left) / own.width) * 100}%`;
    line.style.insetBlockStart = `${((rows.top - own.top) / own.height) * 100}%`;
    line.style.blockSize = `${(rows.height / own.height) * 100}%`;
    if (line.parentNode !== dom) dom.append(line);
  }

  function lineX(edge: number, widths: readonly number[]): number {
    const box = dom.querySelector("table")!.getBoundingClientRect();
    const before = widths.slice(0, edge + 1).reduce((all, one) => all + one, 0);
    return box.left + (box.width * before) / (COLUMN_WIDTH_UNIT * widths.length);
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || event.pointerType === "touch" || event.shiftKey || drag) return;
    const at = edgeAt(event);
    const box = dom.querySelector("table")?.getBoundingClientRect();
    if (!at || !box?.width) return;
    // Neither the caret nor a choice of cells: the line only.
    event.preventDefault();
    event.stopImmediatePropagation();
    pressed = at;
    const start = [...(deps.widths() ?? equalWidths(columnsOf()))];
    drag = { id: event.pointerId, edge: at.edge, x: event.clientX, start, now: start, perPixel: (COLUMN_WIDTH_UNIT * start.length) / box.width };
    dom.setPointerCapture?.(event.pointerId);
    show(at.x, true);
  }

  function onPointerMove(event: PointerEvent): void {
    if (!drag) {
      if (event.pointerType === "touch") return;
      const at = event.buttons === 0 ? edgeAt(event) : null;
      show(at ? at.x : null);
      return;
    }
    if (event.pointerId !== drag.id) return;
    event.stopImmediatePropagation();
    // The button was let go outside the window.
    if (!(event.buttons & 1)) { end(true); return; }
    drag.now = moveEdge(drag.start, drag.edge, (event.clientX - drag.x) * drag.perPixel, Math.ceil(NARROWEST * drag.perPixel), !event.altKey);
    drawWidths(dom, drag.now);
    show(lineX(drag.edge, drag.now), true);
  }

  function end(keep: boolean): void {
    const done = drag;
    if (!done) return;
    drag = null;
    if (dom.hasPointerCapture?.(done.id)) dom.releasePointerCapture(done.id);
    show(null);
    const changed = keep && done.now.some((width, at) => width !== done.start[at]);
    if (changed && deps.widths() !== undefined) deps.commit(storedWidths(done.now));
    else drawWidths(dom, deps.widths() ?? null);
  }
  const onPointerUp = (event: PointerEvent) => { if (drag?.id === event.pointerId) end(true); };
  const onCancel = (event: PointerEvent) => { if (drag?.id === event.pointerId) end(false); };
  const onLeave = () => { if (!drag) show(null); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!drag || event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    end(false);
  };

  /** The widest text of a column on one line, with the padding of its cell, in screen pixels. */
  function textWidth(column: number): number {
    let widest = 0;
    for (const cell of dom.querySelectorAll<HTMLTableCellElement>(`[data-col="${column}"]`)) {
      if (cell.colSpan > 1 || !cell.offsetWidth) continue;
      const style = page.defaultView!.getComputedStyle(cell), zoom = cell.getBoundingClientRect().width / cell.offsetWidth;
      const wrapping = cell.style.whiteSpace;
      cell.style.whiteSpace = "nowrap";
      const text = page.createRange();
      text.selectNodeContents(cell);
      widest = Math.max(widest, text.getBoundingClientRect().width + zoom * (Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight) + 2));
      cell.style.whiteSpace = wrapping;
    }
    return widest;
  }

  function onDoubleClick(event: MouseEvent): void {
    const again = pressed && event.target === dom && deps.widths() !== undefined && Math.abs(event.clientX - pressed.x) <= REACH ? pressed : null;
    const at = edgeAt(event) ?? again;
    const box = dom.querySelector("table")?.getBoundingClientRect();
    if (!at || !box?.width) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const before = deps.widths() ?? equalWidths(columnsOf());
    const asked = Math.max(textWidth(at.edge), NARROWEST) * ((COLUMN_WIDTH_UNIT * before.length) / box.width);
    const next = withWidth(before, at.edge, Math.ceil(asked));
    show(null);
    if (next.some((width, index) => width !== before[index])) deps.commit(storedWidths(next));
  }

  const early = { capture: true };
  dom.addEventListener("pointerdown", onPointerDown, early);
  dom.addEventListener("pointermove", onPointerMove, early);
  dom.addEventListener("pointerup", onPointerUp, early);
  dom.addEventListener("pointercancel", onCancel, early);
  dom.addEventListener("pointerleave", onLeave);
  dom.addEventListener("dblclick", onDoubleClick, early);
  page.addEventListener("keydown", onKeyDown, early);
  return {
    /** The table changed or was drawn again: a drag of the old one is over. */
    redrawn(): void { if (drag) { const { id } = drag; drag = null; if (dom.hasPointerCapture?.(id)) dom.releasePointerCapture(id); } show(null); },
    destroy(): void {
      dom.removeEventListener("pointerdown", onPointerDown, early);
      dom.removeEventListener("pointermove", onPointerMove, early);
      dom.removeEventListener("pointerup", onPointerUp, early);
      dom.removeEventListener("pointercancel", onCancel, early);
      dom.removeEventListener("pointerleave", onLeave);
      dom.removeEventListener("dblclick", onDoubleClick, early);
      page.removeEventListener("keydown", onKeyDown, early);
    },
  };
}

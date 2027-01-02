/**
 * ED-TABLICA-UREDI: the table block is edited in place. The node stays one atom with `rows: string[][]` (document v4
 * §5.1, unchanged: old tables load as they were), but its view is a grid of editable cells instead of an indivisible
 * block. A cell holds plain text (rich cell content needs a canonical model change and is a separate task).
 *
 * Keyboard (the cell is the focus, roving tabindex, one tab stop for the whole grid):
 *   - Tab / Shift+Tab: next / previous cell; Tab on the last cell adds a row, as in Word (leaves the grid when the
 *     table cannot take one), Shift+Tab on the first leaves the grid.
 *   - Arrow up / down: the cell above / below; arrow left / right: the neighbour, only at the edge of the text.
 *   - Enter: commit and move down; Escape: drop the edit of this cell.
 *   - Ctrl+Alt+Arrow down / right: add a row / column after the current cell.
 *   - Shift+Arrow, a mouse drag or Shift+click: several cells (`table-range.ts`); Delete or Backspace empties them.
 *   - Ctrl+A: the text of the cell, never the whole work.
 *   - Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z): the work's own undo and redo, as everywhere else in the text.
 *   - Alt+Shift+Arrow: move the row up or down, the column left or right (`table-edges.ts` has the mouse's way).
 *   - Ctrl+Alt+Backspace: delete the row; Ctrl+Alt+Shift+Backspace: delete the column.
 * Row and column edits are not done here: the view only announces them (`TABLE_ACTION_EVENT`), because the shared
 * table operations (merges, fills) live with the host. A refused text edit puts the old text back and announces
 * `TABLE_REFUSED_EVENT`.
 */
import { closeHistory, redo, undo } from "@tiptap/pm/history";
import type { DOMOutputSpec, Node as PmNode } from "@tiptap/pm/model";
import { DOMSerializer } from "@tiptap/pm/model";
import type { Decoration, EditorView, NodeView } from "@tiptap/pm/view";

import { loadTableReader, tableReaderFailed, tableReaderReady } from "./table-reader";
import { cellRangeInput, planCellPaste, type CellRangeInput } from "./cell-paste";
import { asCellPaste, asRangeEmptied, registerTable } from "./cell-source";
import { TABLE_MOVE_EVENT, TABLE_WIDTHS_EVENT, createTableEdges, type TableMoveDetail, type TableWidthsDetail } from "./table-edges";
import { linesTogether, openBorders, type LineAxis } from "./table-lines";
import { boxOf, createTableRange, type TableRect } from "./table-range";
import type { TableCellCitation } from "../document/document/schema";
import { sourceLine } from "../document/source-line";

export const TABLE_ACTION_EVENT = "ductura-table-action";
export const TABLE_REFUSED_EVENT = "ductura-table-refused";
/** Why a paste was refused when the cells themselves are fine: the reader of pasted HTML is not here (yet). */
export type TableRefusal = "reader-loading" | "reader-failed";
/** Several cells were emptied with one key; `detail` is their number. */
export const TABLE_EMPTIED_EVENT = "ductura-table-emptied";

/** Ctrl+A in a cell or a caption takes its own text: the browser would take the whole work, and the next letter replace it. */
export function chooseText(el: HTMLElement): void {
  el.ownerDocument.getSelection()?.selectAllChildren(el);
}

/** Marks the words of a title or a source while they are written on the sheet (the host puts the field in). */
export const CAPTION_EDIT = "data-caption-edit";

export type TableViewAction = "rowBefore" | "rowAdd" | "rowDelete" | "columnBefore" | "columnAdd" | "columnDelete";
export type TableActionDetail = { action: TableViewAction; row: number; column: number };

export type TableViewDeps = {
  /** The drawn table (and its caption and source) for the fields of a node. */
  draw: (fields: Record<string, unknown>) => DOMOutputSpec;
  /** The canonical fields of a node's attributes. */
  fieldsOf: (attrs: Record<string, unknown>) => Record<string, unknown>;
  /** The node attributes after the rows are replaced, or null when the document would not accept them. */
  withRows: (attrs: Record<string, unknown>, rows: string[][]) => Record<string, unknown> | null;
  /** A line break becomes a space and the edges are trimmed. */
  tidy: (text: string) => string;
};

const GRID_LABEL = "Tablica";
/** What the sheet shows, pale, where an editable table has no title or source yet; a click there opens its field. */
const EMPTY_TITLE = "Naslov tablice", EMPTY_SOURCE = "Izvor";

const cellsOf = (dom: HTMLElement) => Array.from(dom.querySelectorAll<HTMLElement>("td[data-row], th[data-row]"));
const gridOf = (el: HTMLElement) => ({ row: Number(el.getAttribute("data-row")), column: Number(el.getAttribute("data-col")) });
/** A drag of chosen letters starts on the text itself; ProseMirror would write its own, empty selection over it. */
const cellFrom = (target: EventTarget | null): HTMLElement | null =>
  (target instanceof Text ? target.parentElement : target instanceof Element ? target : null)?.closest<HTMLElement>("td[data-row], th[data-row]") ?? null;

/** What the host draws after the text of a cell: its citation (R-79). It comes as JSON in the `cellLabels` of a decoration. */
export type CellLabel = { readonly row: number; readonly column: number; readonly text: string; readonly missing: boolean };
const labelsIn = (decorations: readonly Decoration[] = []): CellLabel[] =>
  decorations.flatMap(({ spec }) => typeof spec?.cellLabels === "string" ? JSON.parse(spec.cellLabels) as CellLabel[] : []);

/** Everything of the drawn table except its texts (cells, their citations, title, source): when it changes the grid is drawn again. */
function shapeKey(fields: Record<string, unknown>): string {
  const { rows, title: _title, source: _source, cellCitations: _cited, ...rest } = fields;
  const rowList = Array.isArray(rows) ? (rows as string[][]) : [];
  return JSON.stringify({ rest, size: [rowList.length, rowList[0]?.length ?? 0] });
}

export function createTableView(deps: TableViewDeps) {
  return ({ node: initial, decorations, getPos, view, editor, HTMLAttributes }: {
    node: PmNode; decorations?: readonly Decoration[]; HTMLAttributes?: Record<string, unknown>; getPos: () => number | undefined; view: EditorView;
    editor: { isEditable: boolean; on: (event: "transaction" | "update", fn: () => void) => unknown; off: (event: "transaction" | "update", fn: () => void) => unknown };
  }): NodeView => {
    let node = initial;
    let labels = labelsIn(decorations);
    const dom = document.createElement("div");
    // The attributes other extensions put on every block (the node id) are the ones the static rendering has.
    for (const [name, value] of Object.entries(HTMLAttributes ?? {})) if (value !== null && value !== undefined && value !== false) dom.setAttribute(name, String(value));
    dom.setAttribute("data-atom", "table");
    registerTable(dom, () => node);

    const fields = () => deps.fieldsOf(node.attrs);
    const rows = () => (fields().rows ?? []) as string[][];
    const editable = () => editor.isEditable;

    /** The places of a missing title and source; they are drawn only, the document has neither. */
    function emptyCaptions(live: boolean): void {
      // A number the host has written into the title's place stays when the work becomes read-only.
      dom.querySelectorAll("[data-empty-caption]").forEach((place) => { if (live || place.textContent === "") place.remove(); else place.removeAttribute("data-empty-caption"); });
      const table = dom.querySelector("table");
      if (!live || !table) return;
      const place = (tag: string, label: string) => { const made = document.createElement(tag); made.setAttribute("data-empty-caption", label); return made; };
      if (!table.caption) table.prepend(place("caption", EMPTY_TITLE));
      else if (!fields().title) table.caption.setAttribute("data-empty-caption", EMPTY_TITLE);
      if (dom.querySelector("[data-table-source]")) return;
      const source = place("p", EMPTY_SOURCE);
      // Keep focus within the table between pressing the empty source and opening its editor.
      source.tabIndex = -1;
      source.setAttribute("data-table-source", "");
      table.after(source);
    }

    /** A new title or source goes into its own line, so that the rest of the table (and a click on it) stays as it is. */
    function writeCaptions(): void {
      const { title, source } = fields();
      const write = (place: Element | null, text: unknown, shown: (text: string) => string, label: string) => {
        // A line that is being written in is written again by whoever put the field in.
        if (!place || place.querySelector(`[${CAPTION_EDIT}]`)) return;
        const filled = typeof text === "string" && text !== "";
        place.textContent = filled ? shown(text) : "";
        if (filled) place.removeAttribute("data-empty-caption"); else place.setAttribute("data-empty-caption", label);
      };
      write(dom.querySelector("caption"), title, (text) => text, EMPTY_TITLE);
      write(dom.querySelector("[data-table-source]"), source, sourceLine, EMPTY_SOURCE);
      dom.querySelector("table")?.setAttribute("aria-label", typeof title === "string" && title !== "" ? title : GRID_LABEL);
    }

    /** Only an attribute, which the style draws: the text of a cell is read from it, and no citation may get into it. */
    function writeLabels(): void {
      for (const cell of cellsOf(dom)) {
        const { row, column } = gridOf(cell);
        const own = labels.find((label) => label.row === row && label.column === column);
        if (own) cell.setAttribute("data-cite-label", own.text); else cell.removeAttribute("data-cite-label");
        cell.toggleAttribute("data-cite-missing", own?.missing === true);
      }
    }

    function decorate(): void {
      const table = dom.querySelector("table");
      if (!table) return;
      const live = editable();
      // Read-only (a preview, a submitted work) it stays a plain table; only the editable one is a grid.
      if (live) {
        table.setAttribute("role", "grid");
        table.setAttribute("aria-multiselectable", "true");
        table.setAttribute("aria-label", typeof fields().title === "string" && fields().title !== "" ? String(fields().title) : GRID_LABEL);
      } else {
        table.removeAttribute("role");
        table.removeAttribute("aria-label");
        table.removeAttribute("aria-multiselectable");
      }
      emptyCaptions(live);
      cellsOf(dom).forEach((cell, index) => {
        if (live) {
          cell.setAttribute("role", cell.tagName === "TH" ? "columnheader" : "gridcell");
          cell.setAttribute("tabindex", index === 0 ? "0" : "-1");
          cell.setAttribute("contenteditable", "true");
        } else {
          for (const name of ["role", "tabindex", "contenteditable"]) cell.removeAttribute(name);
        }
      });
      range.redrawn();
      edges.redrawn();
    }
    const range = createTableRange(dom, { editable, cellFrom, neighbour, focusCell, atEdge, empty });
    const boxes = () => cellsOf(dom).map(boxOf);
    const size = () => ({ row: rows().length, column: rows()[0]?.length ?? 0 });
    const edges = createTableEdges(dom, {
      editable, cellFrom, boxes, size, header: () => fields().header === true, move: moveLines, add: addLine, choose: chooseLines,
      widths: () => ("columnWidths" in node.attrs ? (node.attrs.columnWidths as number[] | null) : false),
      resize: (shares) => dom.dispatchEvent(new CustomEvent<TableWidthsDetail>(TABLE_WIDTHS_EVENT, { bubbles: true, detail: { shares } })),
    });
    // The work can become read-only (or editable) while the table stays: the cells follow.
    let wasEditable = editable();
    const onTransaction = () => { if (editable() !== wasEditable) { wasEditable = editable(); decorate(); } };
    // Tiptap's setEditable announces "update", not a transaction, so both are listened to.
    editor.on("transaction", onTransaction);
    editor.on("update", onTransaction);

    // The browser reports the focused cell as left when it is taken out: its old text must not be written into the new grid.
    let drawing = false;
    // Nor may a title or source written in place go into the work in the middle of the redraw; its writer sees the line gone once the change is done.
    dom.addEventListener("focusout", (event) => {
      if (drawing && event.target instanceof Element && event.target.closest(`[${CAPTION_EDIT}]`)) event.stopPropagation();
    }, true);
    function draw(): void {
      drawing = true;
      try { drawGrid(); } finally { drawing = false; }
    }
    function drawGrid(): void {
      const f = fields();
      dom.setAttribute("data-fields", JSON.stringify(f));
      dom.replaceChildren(DOMSerializer.renderSpec(document, deps.draw(f)).dom);
      writeLabels();
      decorate();
    }

    const cellAt = (row: number, column: number) => dom.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`);

    function focusCell(cell: HTMLElement | null, atEnd = true): void {
      if (!cell) return;
      cellsOf(dom).forEach((c) => c.setAttribute("tabindex", c === cell ? "0" : "-1"));
      cell.focus();
      const selection = cell.ownerDocument.getSelection();
      if (!selection) return;
      const range = cell.ownerDocument.createRange();
      range.selectNodeContents(cell);
      range.collapse(!atEnd);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    // A quoted TSV cell may include edge spaces. Merely visiting it must not trim the stored value.
    function cellText(cell: HTMLElement, stored: string | undefined, raw = cell.textContent ?? ""): string {
      return raw === stored ? raw : deps.tidy(raw);
    }

    /** Writes the text of one cell into the document; false (old text restored) when the document refuses it. */
    function commit(cell: HTMLElement, live = false, paste?: string): boolean {
      const { row, column } = gridOf(cell);
      const current = rows();
      const old = current[row]?.[column];
      if (old === undefined) return paste === undefined;
      const text = cellText(cell, old, paste);
      if (text === old) { if (!live && (cell.textContent ?? "") !== old) cell.textContent = old; return true; }
      const next = current.map((r) => r.slice());
      next[row]![column] = text;
      const attrs = deps.withRows(node.attrs, next);
      const pos = getPos();
      if (attrs && pos !== undefined) {
        const tr = view.state.tr.setNodeMarkup(pos, undefined, attrs);
        view.dispatch(tr);
        if (view.state.doc !== tr.before && rows()[row]?.[column] === text) {
          cell.removeAttribute("aria-invalid");
          return true;
        }
      }
      // A refused paste never reached the cell. Keep its original text, validity and selection.
      if (paste === undefined) {
        if (!live) cell.textContent = old;
        cell.setAttribute("aria-invalid", "true");
      }
      dom.dispatchEvent(new CustomEvent(TABLE_REFUSED_EVENT, { bubbles: true, detail: { row, column } }));
      return false;
    }

    /** Every cell of the rectangle loses its text and its citation in one change, so one undo brings all of it back. */
    function empty(rect: TableRect): void {
      let emptied = 0;
      const inRect = (r: number, c: number) => r >= rect.row && r < rect.row + rect.rowSpan && c >= rect.column && c < rect.column + rect.columnSpan;
      const cited = node.attrs.cellCitations as readonly TableCellCitation[] | null | undefined;
      const cites = (r: number, c: number) => cited?.some((own) => own.row === r && own.column === c);
      const next = rows().map((line, r) => line.map((text, c) => {
        const inside = inRect(r, c);
        if (!inside || (text === "" && !cites(r, c))) return text;
        emptied += 1;
        return "";
      }));
      const changed = emptied ? deps.withRows(node.attrs, next) : null;
      const left = cited?.filter((own) => !inRect(own.row, own.column));
      const attrs = changed && cited ? { ...changed, cellCitations: left?.length ? left : null } : changed;
      const pos = getPos();
      if (!attrs || pos === undefined) return;
      view.dispatch(asRangeEmptied(closeHistory(view.state.tr.setNodeMarkup(pos, undefined, attrs))));
      dom.dispatchEvent(new CustomEvent<number>(TABLE_EMPTIED_EVENT, { bubbles: true, detail: emptied }));
    }

    const announce = (action: TableViewAction, cell: HTMLElement) =>
      dom.dispatchEvent(new CustomEvent<TableActionDetail>(TABLE_ACTION_EVENT, { bubbles: true, detail: { action, ...gridOf(cell) } }));

    /** The host acts on the table with the cursor, so the cursor comes here before an action from its edges. */
    function takeFocus(cell: HTMLElement | null): void {
      if (!dom.contains(dom.ownerDocument.activeElement)) focusCell(cell ?? cellsOf(dom)[0] ?? null);
    }
    function moveLines(detail: TableMoveDetail): void {
      const { axis, border } = detail;
      const [from, to] = linesTogether(boxes(), axis, detail.at);
      takeFocus(cellsOf(dom).find((c) => boxOf(c)[axis] === from) ?? null);
      const cell = cellFrom(dom.ownerDocument.activeElement);
      const at = cell && gridOf(cell);
      const before = node;
      dom.dispatchEvent(new CustomEvent<TableMoveDetail>(TABLE_MOVE_EVENT, { bubbles: true, detail }));
      if (!at || node === before || at[axis] < from || at[axis] >= to) return;
      // The caret goes with its cell.
      at[axis] += (border > from ? border - (to - from) : border) - from;
      focusCell(cellAt(at.row, at.column));
    }
    /** A new line at a border; the caret goes to its first cell. */
    function addLine(axis: LineAxis, border: number): void {
      takeFocus(null);
      const before = size()[axis];
      const action = axis === "row" ? (border === 0 ? "rowBefore" : "rowAdd") : border === 0 ? "columnBefore" : "columnAdd";
      const detail: TableActionDetail = { action, row: 0, column: 0, [axis]: Math.max(border - 1, 0) };
      dom.dispatchEvent(new CustomEvent<TableActionDetail>(TABLE_ACTION_EVENT, { bubbles: true, detail }));
      if (size()[axis] > before) focusCell(axis === "row" ? cellAt(border, 0) : cellAt(0, border));
    }
    function chooseLines(axis: LineAxis, at: number): void {
      const [from, to] = linesTogether(boxes(), axis, at);
      const last = { row: size().row - 1, column: size().column - 1 };
      focusCell(cellsOf(dom).find((c) => boxOf(c)[axis] === from) ?? null);
      range.choose({ row: 0, column: 0, [axis]: from }, { ...last, [axis]: to - 1 });
    }
    /** Alt+Shift+arrow: past the next open border; where there is none the host says so. */
    function step(cell: HTMLElement, axis: LineAxis, forward: boolean): void {
      const [from, to] = linesTogether(boxes(), axis, gridOf(cell)[axis]);
      const open = openBorders(boxes(), axis, size()[axis], fields().header === true);
      moveLines({ axis, at: from, border: (forward ? open.find((n) => n > to) : open.filter((n) => n < from).at(-1)) ?? from });
    }

    /** The cell one step away in a direction, skipping cells a merge covers (they are not drawn). */
    function neighbour(cell: HTMLElement, dRow: number, dColumn: number): HTMLElement | null {
      const all = cellsOf(dom);
      const { row, column } = gridOf(cell);
      const height = rows().length;
      const width = rows()[0]?.length ?? 0;
      let r = row + dRow;
      let c = column + dColumn;
      while (r >= 0 && r < height && c >= 0 && c < width) {
        const found = all.find((x) => { const g = gridOf(x); return g.row === r && g.column === c; });
        if (found) return found;
        r += dRow;
        c += dColumn;
      }
      return null;
    }

    function sequential(cell: HTMLElement, step: 1 | -1): HTMLElement | null {
      const all = cellsOf(dom);
      return all[all.indexOf(cell) + step] ?? null;
    }

    /** The caret as a text offset inside the cell (the anchor may be the cell itself or one of its text nodes), or null. */
    const caretOffset = (cell: HTMLElement): number | null => {
      const s = cell.ownerDocument.getSelection();
      if (!s || !s.isCollapsed || !s.anchorNode || !cell.contains(s.anchorNode)) return null;
      const range = cell.ownerDocument.createRange();
      range.setStart(cell, 0);
      range.setEnd(s.anchorNode, s.anchorOffset);
      return range.toString().length;
    };
    const caretAtStart = (cell: HTMLElement) => caretOffset(cell) === 0;
    const caretAtEnd = (cell: HTMLElement) => caretOffset(cell) === (cell.textContent ?? "").length;

    /** The moving end of the selection, also when letters are selected, against one edge of the cell's text. */
    function atEdge(cell: HTMLElement, end: boolean): boolean {
      const s = cell.ownerDocument.getSelection();
      if (!s?.focusNode || !cell.contains(s.focusNode)) return true;
      const before = cell.ownerDocument.createRange();
      before.setStart(cell, 0);
      before.setEnd(s.focusNode, s.focusOffset);
      return before.toString().length === (end ? (cell.textContent ?? "").length : 0);
    }

    /** Tab on the last cell: the host adds the row (it keeps merges and fills), and the caret goes to its first cell. */
    function rowAfter(cell: HTMLElement, event: KeyboardEvent): void {
      const height = rows().length;
      announce("rowAdd", cell);
      if (rows().length === height) return;
      event.preventDefault();
      focusCell(cellAt(height, 0));
    }

    function onKeyDown(event: KeyboardEvent): void {
      const cell = cellFrom(event.target);
      if (!cell || !editable()) return;
      // The browser would undo only the letters of this one cell, not what was done to several cells or with the bar.
      const letter = (event.ctrlKey || event.metaKey) && !event.altKey && !event.isComposing ? event.key.toLowerCase() : "";
      if (letter === "a" && !event.shiftKey) { event.preventDefault(); chooseText(cell); return; }
      if (letter === "z" || (letter === "y" && !event.shiftKey)) {
        event.preventDefault();
        // Text the document has not taken (it refused it) goes first: undo must not reach past it to an older change.
        const { row, column } = gridOf(cell);
        const stored = rows()[row]?.[column] ?? "";
        if (cellText(cell, stored) !== stored) {
          if (letter === "y" || event.shiftKey) return;
          cell.textContent = stored;
          cell.removeAttribute("aria-invalid");
          focusCell(cell);
          return;
        }
        (letter === "y" || event.shiftKey ? redo : undo)(view.state, view.dispatch);
        const active = cellFrom(dom.ownerDocument.activeElement);
        if (active && dom.contains(active)) focusCell(active);
        return;
      }
      if (range.onKey(event, cell)) return;
      const go = (to: HTMLElement | null, atEnd = true): void => {
        if (!to) return;
        event.preventDefault();
        if (commit(cell)) focusCell(to, atEnd);
      };
      if (event.ctrlKey && event.altKey) {
        const act: Partial<Record<string, TableViewAction>> = {
          ArrowDown: "rowAdd", ArrowRight: "columnAdd", Backspace: event.shiftKey ? "columnDelete" : "rowDelete",
        };
        const action = act[event.key];
        if (action && commit(cell)) { event.preventDefault(); announce(action, cell); }
        return;
      }
      if (event.altKey && event.shiftKey && !event.metaKey && !event.ctrlKey && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const down = event.key === "ArrowDown", right = event.key === "ArrowRight";
        if (commit(cell)) step(cell, down || event.key === "ArrowUp" ? "row" : "column", down || right);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      switch (event.key) {
        case "Tab": { const to = sequential(cell, event.shiftKey ? -1 : 1); if (to) go(to, !event.shiftKey); else if (commit(cell) && !event.shiftKey) rowAfter(cell, event); break; }
        case "Enter": { event.preventDefault(); const to = neighbour(cell, 1, 0); if (to) go(to); else commit(cell); break; }
        case "ArrowDown": go(neighbour(cell, 1, 0)); break;
        case "ArrowUp": go(neighbour(cell, -1, 0)); break;
        case "ArrowRight": if (caretAtEnd(cell)) go(neighbour(cell, 0, 1), false); break;
        case "ArrowLeft": if (caretAtStart(cell)) go(neighbour(cell, 0, -1)); break;
        case "Escape": {
          const { row, column } = gridOf(cell);
          cell.textContent = rows()[row]?.[column] ?? "";
          cell.removeAttribute("aria-invalid");
          break;
        }
      }
    }

    function onFocusOut(event: FocusEvent): void {
      const cell = cellFrom(event.target);
      if (!drawing && cell && editable() && dom.contains(cell)) commit(cell);
    }

    // Every change of the text goes into the document at once, so the autosave sees it without waiting for the blur.
    function onInput(event: Event): void {
      const cell = cellFrom(event.target);
      if (cell && editable() && dom.contains(cell)) commit(cell, true);
    }

    function onFocusIn(event: FocusEvent): void {
      void loadTableReader();
      const cell = cellFrom(event.target);
      if (cell) cellsOf(dom).forEach((c) => c.setAttribute("tabindex", c === cell ? "0" : "-1"));
    }

    // A TSV or HTML range starts at the active cell. Confirm synchronously so the same clipboard
    // event can still account for the entire change; never fall back to a partial paste.
    function pasteRange(cell: HTMLElement, data: DataTransfer, raw: string, input: CellRangeInput): void {
      const at = gridOf(cell);
      const refuse = (reason?: TableRefusal) => { dom.dispatchEvent(new CustomEvent(TABLE_REFUSED_EVENT, { bubbles: true, detail: { ...at, reason } })); };
      const before = node;
      const clean = () => {
        const stored = rows()[at.row]?.[at.column];
        return !cell.hasAttribute("aria-invalid") && cellText(cell, stored) === stored;
      };
      if (!clean()) return refuse();
      // Nothing is changed and the clipboard keeps the table, so the same paste works once the reader is here.
      if (typeof input !== "string" && !tableReaderReady()) {
        const reason = tableReaderFailed() ? "reader-failed" : "reader-loading";
        void loadTableReader();
        return refuse(reason);
      }
      const plan = planCellPaste(before.attrs, at, input);
      if (!plan) return refuse();
      const attrs = deps.withRows(plan.attrs, plan.rows);
      const next = before.type.create(plan.attrs, null, before.marks);
      if (!attrs || !next.eq(before.type.create(attrs, null, before.marks))) return refuse();
      if (before.eq(next)) return;
      if (plan.replace) {
        try {
          if (!cell.ownerDocument.defaultView?.confirm("Neke ćelije već imaju sadržaj. Želite li ga zamijeniti zalijepljenim podacima?")) return;
        } catch { return refuse(); }
      }
      if (view.isDestroyed || !editable() || node !== before || !dom.contains(cell) || !clean()) return;
      const pos = getPos();
      if (pos === undefined || view.state.doc.nodeAt(pos) !== before) return refuse();
      try {
        if (data.getData("text/plain") !== raw) return refuse();
        if (typeof input !== "string" && data.getData("text/html") !== input.html) return refuse();
      } catch { return refuse(); }
      const tr = closeHistory(view.state.tr.setNodeMarkup(pos, undefined, attrs));
      view.dispatch(asCellPaste(tr, data));
      if (view.isDestroyed) return;
      // A filter can refuse the paste without throwing. Preserve the active range for a retry.
      if (view.state.doc === tr.before) return refuse();
      view.dispatch(closeHistory(view.state.tr));
      range.clear();
      if (editable() && node.eq(next)) focusCell(cellAt(at.row, at.column));
    }

    // Ordinary plain text, including paragraphs without tab separators, stays in one cell.
    function onPaste(event: ClipboardEvent): void {
      const cell = cellFrom(event.target);
      if (!cell || !editable()) return;
      event.preventDefault();
      const data = event.clipboardData;
      const raw = data?.getData("text/plain") ?? "";
      if (data) {
        const input = cellRangeInput(data, raw);
        if (input !== null) return pasteRange(cell, data, raw, input);
      }
      const text = deps.tidy(raw);
      const selection = cell.ownerDocument.getSelection();
      if (!selection || selection.rangeCount === 0 || text === "") return;
      const range = selection.getRangeAt(0);
      if (!cell.contains(range.commonAncestorContainer)) return;
      // Prepare the replacement without touching the live DOM. A refused edit must not be retried by focusout.
      const prefix = range.cloneRange();
      prefix.collapse(true);
      prefix.setStart(cell, 0);
      const start = prefix.toString().length;
      const current = cell.textContent ?? "";
      const pasted = current.slice(0, start) + text + current.slice(start + range.toString().length);
      // One undo takes back exactly what was pasted: neither the letters written before it nor those after it.
      view.dispatch(closeHistory(view.state.tr));
      const accepted = commit(cell, true, pasted);
      if (view.isDestroyed) return;
      view.dispatch(closeHistory(view.state.tr));
      if (!accepted || !dom.contains(cell) || !editable()) return;
      // Keep any pending edge spaces until the cell loses focus, just as when typing.
      cell.textContent = pasted;
      selection.collapse(cell.firstChild, start + text.length);
    }

    // Letters of one cell: written here and not by the browser, so that the host can say which work they come from.
    // Chosen cells are already in the clipboard (`table-range.ts`).
    function onCopy(event: ClipboardEvent): void {
      const cell = cellFrom(event.target);
      const selection = cell?.ownerDocument.getSelection();
      if (event.defaultPrevented || !cell || !editable() || !event.clipboardData || !selection || selection.isCollapsed || selection.rangeCount === 0) return;
      const letters = selection.getRangeAt(0);
      if (!cell.contains(letters.commonAncestorContainer)) return;
      event.preventDefault();
      event.clipboardData.setData("text/plain", letters.toString().replace(/\u00a0/gu, " "));
      if (event.type !== "cut") return;
      letters.deleteContents();
      view.dispatch(closeHistory(view.state.tr));
      commit(cell, true);
      view.dispatch(closeHistory(view.state.tr));
    }

    dom.addEventListener("copy", onCopy);
    dom.addEventListener("cut", onCopy);
    dom.addEventListener("keydown", onKeyDown);
    dom.addEventListener("focusout", onFocusOut);
    dom.addEventListener("focusin", onFocusIn);
    dom.addEventListener("input", onInput);
    dom.addEventListener("paste", onPaste);
    draw();

    return {
      dom,
      update(next: PmNode, drawn?: readonly Decoration[]): boolean {
        if (next.type !== node.type) return false;
        labels = labelsIn(drawn);
        const captions = () => { const { title, source } = fields(); return JSON.stringify([title, source]); };
        const before = { shape: shapeKey(fields()), rows: rows(), captions: captions() };
        node = next;
        const retitled = before.captions !== captions();
        // A read-only table has no line for a title or a source it does not have.
        if (before.shape !== shapeKey(fields()) || (retitled && !editable())) {
          // The grid changed shape (row or column added or removed, merge, header): drawn again, focus kept on the
          // same grid position (or the nearest one that still exists).
          const active = cellFrom(dom.ownerDocument.activeElement);
          const at = active && dom.contains(active) ? gridOf(active) : null;
          draw();
          if (at) {
            const height = rows().length;
            const width = rows()[0]?.length ?? 0;
            focusCell(cellAt(Math.min(at.row, height - 1), Math.min(at.column, width - 1)));
          }
          return true;
        }
        dom.setAttribute("data-fields", JSON.stringify(fields()));
        writeLabels();
        if (retitled) writeCaptions();
        const active = cellFrom(dom.ownerDocument.activeElement);
        for (const cell of cellsOf(dom)) {
          const { row, column } = gridOf(cell);
          const text = rows()[row]?.[column] ?? "";
          // The cell being written in keeps what is typed; a change made elsewhere (cells emptied, undo) shows in it too.
          if (cell === active && (before.rows[row]?.[column] === text || deps.tidy(cell.textContent ?? "") === text)) continue;
          if (cell.textContent !== text) cell.textContent = text;
        }
        return true;
      },
      stopEvent(event: Event): boolean {
        return editable() && (cellFrom(event.target) !== null || (event.target instanceof Node && (event.target instanceof Element ? event.target : event.target.parentElement)?.closest(`[data-table-edges], [${CAPTION_EDIT}]`) != null));
      },
      ignoreMutation(): boolean {
        return true;
      },
      destroy(): void {
        range.destroy();
        edges.destroy();
        editor.off("transaction", onTransaction);
        editor.off("update", onTransaction);
        dom.removeEventListener("copy", onCopy);
        dom.removeEventListener("cut", onCopy);
        dom.removeEventListener("input", onInput);
        dom.removeEventListener("keydown", onKeyDown);
        dom.removeEventListener("focusout", onFocusOut);
        dom.removeEventListener("focusin", onFocusIn);
        dom.removeEventListener("paste", onPaste);
      },
    };
  };
}

// ED-KRUG-01: how the text would look with a tool of the ring, before it is chosen. It is only drawn: the plugin's
// decorations are read from here and the view is drawn again with the state it already has, so there is no
// transaction, nothing for the work record and nothing for undo.
import type { Editor } from "@tiptap/core";
import { DOMSerializer } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { RingItem } from "@ductura/ui";

import { planConversion } from "../../../../../editor-core/src/editor/convert-block";
import { numberLabels } from "../../../../../editor-core/src/lists/ordered-item";
import { fittingAttrs } from "../../../../../editor-core/src/editor/interop-v4";
import { markerInk } from "../../../../../editor-core/src/editor/marker-ink";
import type { Span } from "../selection-bubble/selection-unit";
import { editAtCell, tableInUse } from "../table/table-edit";
import { ringHr as t } from "./messages.hr";
import { alignAtCell, CELL_EDITS, KINDS, NEW_TABLE, textBlocks } from "./ring-tools";

const COPIED = ["display", "position", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "text-align", "text-indent", "hyphens",
  "list-style-type", "margin-top", "margin-bottom", "margin-left", "margin-right", "padding-left", "padding-right", "border-left-width", "color"];

/** The sheet's own look of another kind of block, read from one drawn for a moment beside the text, unseen. */
function lookOf(editor: Editor, kind: string): string {
  const { dom } = editor.view;
  const sheet = document.createElement("div");
  sheet.className = "ProseMirror";
  sheet.ariaHidden = "true";
  sheet.style.cssText = `position:absolute;visibility:hidden;width:${dom.clientWidth}px`;
  const block = document.createElement(kind.startsWith("heading") ? `h${kind.slice(-1)}` : "p");
  if (kind === "bulletItem") block.dataset.block = "bullet-item";
  if (kind === "orderedItem") { block.dataset.block = "ordered-item"; block.className = "ordered-item"; }
  block.textContent = "Aa";
  sheet.append(block);
  dom.after(sheet);
  const look = getComputedStyle(block);
  const css = COPIED.map((name) => `${name}:${look.getPropertyValue(name)}`).join(";");
  sheet.remove();
  return css;
}

/** A drawing that only the preview holds: no cursor goes in and a screen reader passes it by. */
function ghost(tag: string, html = ""): HTMLElement {
  const dom = document.createElement(tag);
  dom.className = "ring-ghost";
  dom.setAttribute("contenteditable", "false");
  dom.setAttribute("aria-hidden", "true");
  dom.setAttribute("inert", ""); // The line under a table is a button on the sheet.
  dom.innerHTML = html; // Our own drawings below, never the student's text.
  return dom;
}
const PICTURE = '<svg viewBox="0 0 600 230"><path fill="#dfe6dc" d="M0 0h600v230H0z"/><circle cx="470" cy="62" r="30" fill="#f3d98b"/><path fill="#9db394" d="M0 170 150 80l120 80 110-60 220 110v20H0z"/><path fill="#6f8a68" d="M0 200q150-50 300-10t300-10v50H0z"/></svg>';
const row = (cell: string) => `<tr>${`<${cell}></${cell}>`.repeat(NEW_TABLE.columns)}</tr>`;
const GHOSTS: Readonly<Record<string, () => HTMLElement>> = {
  "table-grid": () => ghost("div", t.chooseTableSize),
  table: () => {
    const dom = ghost("div", `<table><caption>${t.newTable}</caption><tbody>${row("th")}${row("td").repeat(NEW_TABLE.rows - 1)}</tbody></table>`);
    dom.dataset.atom = "table"; // The sheet's own look of a table (table-sheet.css).
    return dom;
  },
  image: () => ghost("figure", `${PICTURE}<figcaption>${t.newImage}</figcaption>`),
  formula: () => ghost("div", "u = <sup>k</sup>⁄<sub>n</sub>"),
};

/**
 * The table as it would be, in the place of the real one. That one stays where it is, unseen: it holds the cursor,
 * and out of the page it would lose it.
 */
function drawnTable(editor: Editor, range: Span, { id, items }: RingItem): Decoration[] {
  const used = tableInUse(editor);
  const node = editor.state.doc.nodeAt(range.from);
  if (!used || !node || items) return [];
  const unseen = Decoration.node(range.from, range.to, { style: `position:absolute;inline-size:${used.grid.offsetWidth}px;opacity:0;pointer-events:none` });
  const action = CELL_EDITS[id];
  if (id === "table-remove") return [unseen];
  const next = action ? editAtCell(used.table, action, used.cell)?.table : alignAtCell(used, id)?.table;
  if (!next) return [];
  // The same fields the table is written with (`writeTable`).
  const { rows, headerFill = null, cellFills = null, merges = null, columnWidths = null, columnAligns = null } = next;
  const attrs = fittingAttrs({ ...node.attrs, rows, headerFill, cellFills, merges, ...("columnWidths" in node.attrs && { columnWidths, columnAligns }) });
  const dom = ghost("div");
  dom.dataset.atom = "table";
  dom.append(...DOMSerializer.fromSchema(editor.schema).serializeNode(node.type.create(attrs)).childNodes);
  // The lines over and under it are the ones on the sheet, with the number the sheet gives.
  for (const line of ["caption", "[data-table-source]"]) {
    dom.querySelector(line)?.remove();
    const own = used.grid.querySelector(line)?.cloneNode(true);
    if (own) dom.querySelector("table")?.[line === "caption" ? "prepend" : "after"](own);
  }
  if (action?.endsWith("Add")) dom.querySelector(`[data-row="${used.cell.row}"][data-col="${used.cell.column}"]`)?.setAttribute("data-ring-cell", "");
  return [unseen, Decoration.widget(range.to, dom, { side: -1, ignoreSelection: true })];
}

// ED-POB-78: what a tool of a block's ring would do: the blocks that go are struck out, the copy or the moved
// blocks stand pale where they would land.
function drawnBlocks(editor: Editor, range: Span, id: string): Decoration[] {
  const { doc } = editor.state;
  // A picked footnote: only it goes, not the line it stands in.
  const { selection } = editor.state;
  if (selection instanceof NodeSelection && selection.node.isInline) return id === "block-remove" ? [Decoration.node(selection.from, selection.to, { class: "ring-gone" })] : [];
  const [$from, $to] = [doc.resolve(range.from), doc.resolve(range.to)];
  const first = $from.index(0);
  const last = $to.depth === 0 ? $to.index(0) - 1 : $to.index(0);
  const blocks: { pos: number; end: number }[] = [];
  doc.forEach((node, pos, index) => blocks.push({ pos, end: pos + node.nodeSize }));
  const own = blocks.slice(first, last + 1);
  const marked = (name: string) => own.map(({ pos, end }) => Decoration.node(pos, end, { class: name }));
  if (id === "block-remove") return marked("ring-gone");
  const at = id === "block-up" ? blocks[first - 1]?.pos : id === "block-down" ? blocks[last + 1]?.end : own.at(-1)?.end;
  if (at === undefined) return [];
  const copy = () => {
    const dom = ghost("div");
    dom.classList.add("ring-copy");
    for (const { pos } of own) {
      const real = editor.view.nodeDOM(pos);
      if (!(real instanceof HTMLElement)) continue;
      const one = real.cloneNode(true) as HTMLElement;
      one.classList.remove("ring-moved", "ProseMirror-selectednode");
      one.removeAttribute("id");
      dom.append(one);
    }
    return dom;
  };
  return [...(id === "block-duplicate" ? [] : marked("ring-moved")), Decoration.widget(at, copy, { side: -1, ignoreSelection: true })];
}

function drawn(editor: Editor, range: Span, item: RingItem, cell: boolean): Decoration[] {
  if (cell) return drawnTable(editor, range, item);
  if (item.id.startsWith("block-")) return drawnBlocks(editor, range, item.id);
  const { state } = editor;
  /** An empty line shows the thing itself above it, or its new look with a word to see it by. */
  const line = range.from === range.to;
  const made = GHOSTS[item.id];
  if (made) return [Decoration.widget(range.from - 1, made, { side: -1, ignoreSelection: true })];
  const kind = KINDS[item.id];
  if (kind) {
    if (item.checked) return [];
    const plan = planConversion(state, kind, () => "unknown");
    if (plan.blocked !== null) return [];
    const style = lookOf(editor, kind);
    const numbers = kind === "orderedItem" ? new Map(numberLabels(plan.tr.doc).map(({ pos, label }) => [pos, label])) : null;
    const blocks = line ? [{ node: state.doc.resolve(range.from).parent, pos: range.from - 1 }] : textBlocks(state.doc, range);
    const looks = blocks.map(({ node, pos }) => Decoration.node(pos, pos + node.nodeSize, {
      style, class: numbers ? "ordered-item" : "ring-no-number", ...(numbers && { "data-number": numbers.get(pos) ?? "" }),
    }));
    return line && kind !== "paragraph" ? [...looks, Decoration.widget(range.from, () => {
      const word = ghost("span");
      word.textContent = kind.startsWith("heading") ? t.newHeading : t.firstItem;
      return word;
    }, { side: 1, ignoreSelection: true })] : looks;
  }
  const attrs = item.mark ? { style: `background-color:${item.mark};color:${markerInk(item.mark)}` }
    : item.id === "no-mark" ? { class: "ring-no-mark" }
    : item.id === "underline" ? (item.checked ? { class: "ring-no-underline" } : { style: "text-decoration:underline" })
    : { style: item.id === "bold" ? `font-weight:${item.checked ? 400 : 700}` : `font-style:${item.checked ? "normal" : "italic"}` };
  return [Decoration.inline(range.from, range.to, attrs)];
}

/** `show` with no place or no tool takes the drawing back; `cell`: the place is a table, for the cell with the cursor. */
export type RingPreview = { show: (range: Span | null, item: RingItem | null, cell?: boolean) => void; remove: () => void };

/** `onLocked` is called when the sheet is drawn while it cannot be written in: a work is locked without an event. */
export function ringPreview(editor: Editor, onLocked?: () => void): RingPreview {
  const key = new PluginKey("toolRingPreview");
  let set = DecorationSet.empty;
  let of = editor.state.doc;
  // A changed text has no preview: the places would no longer be its own.
  editor.registerPlugin(new Plugin({
    key, props: { decorations: (state) => (state.doc === of ? set : null) },
    view: () => ({ update: (view) => { if (!view.editable) onLocked?.(); } }),
  }));
  return {
    show: (range, item, cell = false) => {
      const wanted = range && item;
      if (editor.isDestroyed || (!wanted && set === DecorationSet.empty)) return;
      of = editor.state.doc;
      set = wanted ? DecorationSet.create(of, drawn(editor, range, item, cell)) : DecorationSet.empty;
      editor.view.updateState(editor.view.state);
    },
    remove: () => { if (!editor.isDestroyed) editor.unregisterPlugin(key); },
  };
}

type Highlights = { set(name: string, value: unknown): void; delete(name: string): void };
const TEXT = "ductura-ring-text";
const REST = "ductura-ring-rest";

/** Shades the text the ring works on and, while it is open, quiets the rest; where the browser cannot, nothing. */
export function shade(editor: Editor, range: Span | null, { rest = false, text = true } = {}): void {
  const registry = (globalThis.CSS as { highlights?: Highlights } | undefined)?.highlights;
  const Ctor: (new (...ranges: Range[]) => unknown) | undefined = globalThis.Highlight;
  if (!registry || !Ctor) return;
  registry.delete(TEXT);
  registry.delete(REST);
  if (!range || editor.isDestroyed) return;
  editor.view.dom.style.setProperty("--ring-ink", getComputedStyle(editor.view.dom).color);
  const size = editor.state.doc.content.size;
  const part = (from: number, to: number) => {
    const [a, b] = [editor.view.domAtPos(from), editor.view.domAtPos(to)];
    const one = document.createRange();
    one.setStart(a.node, a.offset);
    one.setEnd(b.node, b.offset);
    return one;
  };
  if (text) registry.set(TEXT, new Ctor(part(range.from, range.to)));
  if (!rest) return;
  const [before, after] = [part(0, range.from), part(range.to, size)];
  // What the preview draws, above an empty line or in the place of a table, is no rest.
  const made = editor.view.dom.querySelector(":is(figure, div).ring-ghost");
  if (made && before.intersectsNode(made)) before.setEndBefore(made);
  if (made && after.intersectsNode(made)) after.setStartAfter(made);
  registry.set(REST, new Ctor(before, after));
}

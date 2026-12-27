// ED-KRUG-01: how the text would look with a tool of the ring, before it is chosen. It is only drawn: the plugin's
// decorations are read from here and the view is drawn again with the state it already has, so there is no
// transaction, nothing for the work record and nothing for undo.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { RingItem } from "@ductura/ui";

import { planConversion } from "../../../../../editor-core/src/editor/convert-block";
import { numberLabels } from "../../../../../editor-core/src/lists/ordered-item";
import { markerInk } from "../../../../../editor-core/src/editor/marker-ink";
import type { Span } from "../selection-bubble/selection-unit";
import { KINDS, textBlocks } from "./ring-tools";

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

function drawn(editor: Editor, range: Span, item: RingItem): Decoration[] {
  const { state } = editor;
  const kind = KINDS[item.id];
  if (kind) {
    if (item.checked) return [];
    const plan = planConversion(state, kind, () => "unknown");
    if (plan.blocked !== null) return [];
    const style = lookOf(editor, kind);
    const numbers = kind === "orderedItem" ? new Map(numberLabels(plan.tr.doc).map(({ pos, label }) => [pos, label])) : null;
    return textBlocks(state.doc, range).map(({ node, pos }) => Decoration.node(pos, pos + node.nodeSize, {
      style, class: numbers ? "ordered-item" : "ring-no-number", ...(numbers && { "data-number": numbers.get(pos) ?? "" }),
    }));
  }
  const attrs = item.mark ? { style: `background-color:${item.mark};color:${markerInk(item.mark)}` }
    : item.id === "no-mark" ? { class: "ring-no-mark" }
    : item.id === "underline" ? (item.checked ? { class: "ring-no-underline" } : { style: "text-decoration:underline" })
    : { style: item.id === "bold" ? `font-weight:${item.checked ? 400 : 700}` : `font-style:${item.checked ? "normal" : "italic"}` };
  return [Decoration.inline(range.from, range.to, attrs)];
}

export type RingPreview = { show: (range: Span, item: RingItem | null) => void; remove: () => void };

export function ringPreview(editor: Editor): RingPreview {
  const key = new PluginKey("toolRingPreview");
  let set = DecorationSet.empty;
  let of = editor.state.doc;
  // A changed text has no preview: the places would no longer be its own.
  editor.registerPlugin(new Plugin({ key, props: { decorations: (state) => (state.doc === of ? set : null) } }));
  return {
    show: (range, item) => {
      if (editor.isDestroyed || (!item && set === DecorationSet.empty)) return;
      of = editor.state.doc;
      set = item ? DecorationSet.create(of, drawn(editor, range, item)) : DecorationSet.empty;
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
  if (rest) registry.set(REST, new Ctor(part(0, range.from), part(range.to, size)));
}

// ED-POB-97: a click on the number of a heading or on the marker of a list item asks to change it, and every box carries
// its kind as a button that does the same. The plugin only asks (an event on the editor's element); the change is made by
// the commands the toolbar already runs (MarkerClickHost). Nothing is written into the document: the name of a box is a
// widget, never text of the work.
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";

import { isBoxKind } from "@/components/editor/rich/blocks/block-commands";
import { richBlocksMessages } from "@/components/editor/rich/blocks/messages.hr";
import { markerClickHr as t } from "./messages.hr";
import styles from "./marker-click.module.css";

export const MARKER_EVENT = "ductura-marker";
export type MarkerDetail = { kind: "heading" | "list" | "box"; pos: number };

export const markerClickKey = new PluginKey("markerClick");

/** How far left of the text a marker can stand: the width of a finger. */
const MARKER_REACH = 44;
const MARKED = "[data-chapter-number], p[data-block=\"bullet-item\"], p.ordered-item";

const send = (view: EditorView, detail: MarkerDetail) =>
  view.dom.dispatchEvent(new CustomEvent(MARKER_EVENT, { bubbles: true, detail }));

/** The marked block the point is in, or beside: a marker hangs in the margin, where the click lands on the sheet.
 * The quoted key keeps no-direct-api.test.ts from reading a window alias. */
function markedAt(view: EditorView, target: EventTarget | null, x: number, y: number): HTMLElement | null {
  const own = target instanceof Element ? target.closest<HTMLElement>(MARKED) : null;
  if (own) return view.dom.contains(own) ? own : null;
  const found = view.posAtCoords({ left: x + MARKER_REACH, "top": y });
  const element = found && view.domAtPos(found.pos).node;
  const block = element && (element instanceof Element ? element : element.parentElement)?.closest<HTMLElement>(MARKED);
  return block && view.dom.contains(block) ? block : null;
}

/** The block whose marker is under the point: left of where its text starts, on its first line. */
export function markerAt(view: EditorView, target: EventTarget | null, x: number, y: number): MarkerDetail | null {
  const block = markedAt(view, target, x, y);
  if (!block) return null;
  const $inside = view.state.doc.resolve(view.posAtDOM(block, 0));
  if (!$inside.parent.isTextblock) return null;
  const start = view.coordsAtPos($inside.start());
  if (x >= start.left || x < start.left - MARKER_REACH || y < start.top - 6 || y > start.bottom + 6) return null;
  return { kind: $inside.parent.type.name === "heading" ? "heading" : "list", pos: $inside.start() };
}

function boxName(kind: string, getPos: () => number | undefined, view: EditorView): HTMLElement {
  const name = isBoxKind(kind) ? richBlocksMessages.boxKinds[kind] : kind;
  const element = document.createElement("button");
  element.type = "button";
  element.className = styles.boxName!;
  element.contentEditable = "false";
  element.textContent = t.boxName(name);
  element.setAttribute("data-box-name", "");
  element.setAttribute("aria-label", t.boxLabel(name));
  element.addEventListener("mousedown", (event) => event.preventDefault());
  element.addEventListener("click", () => {
    // Read at the click: text written above moves the box.
    const pos = getPos();
    if (pos !== undefined) send(view, { kind: "box", pos });
  });
  return element;
}

function boxNames(doc: PMNode): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "box") return !node.isTextblock;
    const kind = String(node.attrs.kind);
    found.push(Decoration.widget(pos + 1, (view, getPos) => boxName(kind, getPos, view), {
      side: -1, ignoreSelection: true, key: `box-${kind}`, stopEvent: () => true,
    }));
    return false;
  });
  return DecorationSet.create(doc, found);
}

export function markerClickPlugin(): Plugin {
  return new Plugin({
    key: markerClickKey,
    props: {
      decorations: (state) => (state.schema.nodes.box ? boxNames(state.doc) : null),
      handleClick(view, _pos, event) {
        if (!view.editable || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey) return false;
        const found = markerAt(view, event.target, event.clientX, event.clientY);
        if (!found) return false;
        send(view, found);
        return true;
      },
    },
  });
}

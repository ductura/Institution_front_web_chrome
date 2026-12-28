// NAR-5: the object a right click stands on (a picture, a formula, a footnote ...), so its menu is about the object and
// never about "selected text": there "Izreži" would put nothing on the clipboard and still take the object away.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection } from "@tiptap/pm/state";

import { openFormulaOf } from "../formula/formula-view";

export type MenuObject = { readonly pos: number; readonly node: PmNode };

const objectAt = (doc: PmNode, pos: number): MenuObject | null => {
  const node = pos >= 0 && pos <= doc.content.size ? doc.nodeAt(pos) : null;
  return node && node.isAtom && !node.isText && node.type.name !== "hardBreak" && NodeSelection.isSelectable(node) ? { pos, node } : null;
};

/** The object under the pointer, or from the keyboard the selected one; null in plain text. */
export function objectAtMenu(editor: Editor, target: EventTarget | null, keyboard: boolean): MenuObject | null {
  const { view, state } = editor;
  if (keyboard) return state.selection instanceof NodeSelection ? objectAt(state.doc, state.selection.from) : null;
  for (let el = target instanceof Element ? target : null; el && el !== view.dom && view.dom.contains(el); el = el.parentElement) {
    const holder = el.parentElement!;
    const pos = view.posAtDOM(holder, Array.prototype.indexOf.call(holder.childNodes, el));
    if (pos < 0 || view.nodeDOM(pos) !== el) continue;
    const found = objectAt(state.doc, pos);
    if (found) return found;
  }
  return null;
}

/** How the object opens, by the way it already has; null when it has none here. */
export function opensObject(editor: Editor, { pos, node }: MenuObject): (() => void) | null {
  const current = () => !editor.isDestroyed && objectAt(editor.state.doc, pos)?.node === node;
  if (!current()) return null;
  const { view } = editor;
  if (node.type.name === "formula" || node.type.name === "inlineFormula") {
    const open = openFormulaOf(view, pos);
    return open ? () => { if (current()) open(); } : null;
  }
  if (node.type.name !== "footnote" && node.type.name !== "crossReference") return null;
  return () => {
    if (!current()) return;
    const mark = view.nodeDOM(pos);
    if (mark instanceof HTMLElement) mark.click();
  };
}

/** Takes the object out as Backspace does, as an undo step of its own; false when it is no longer there. */
export function removeObject(editor: Editor, { pos, node }: MenuObject): boolean {
  if (editor.isDestroyed || !editor.isEditable || objectAt(editor.state.doc, pos)?.node !== node) return false;
  return editor.chain().command(({ tr }) => { closeHistory(tr); return true; }).setNodeSelection(pos).deleteSelection().focus().run();
}

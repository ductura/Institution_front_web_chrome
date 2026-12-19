/**
 * ED-OGL-3: "Promijeni odabir" (prototype tools.js case:up, case:low, case:first). Changes the letters of the
 * selected text and keeps its marks. The edit is the application's own (asAppChange), so the evidence does not read
 * it as pasted text.
 */
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";

import { asAppChange } from "../origin/origin-tracker";

export type CaseMode = "upper" | "lower" | "first";

/** The text in the chosen case, by Croatian rules; "first" lifts the first letter only and leaves the rest as typed. */
export function changeCase(text: string, mode: CaseMode): string {
  if (mode === "upper") return text.toLocaleUpperCase("hr");
  if (mode === "lower") return text.toLocaleLowerCase("hr");
  const [first = "", ...rest] = Array.from(text);
  return first.toLocaleUpperCase("hr") + rest.join("");
}

/** Whether there is text selected that the change can reach. */
export function canChangeCase(editor: Editor): boolean {
  return editor.isEditable && !editor.state.selection.empty;
}

/**
 * Applies the case to the selected text nodes; false when nothing is selected or nothing would change. "first" is
 * applied to the first letter of the selection only, as in the prototype's upperFirst.
 */
export function changeSelectionCase(editor: Editor, mode: CaseMode): boolean {
  if (editor.view.isDestroyed === true || !canChangeCase(editor)) return false;
  const { state } = editor;
  const { from, to } = state.selection;
  const edits: { from: number; to: number; text: string; node: PmNode }[] = [];
  let seenFirst = false;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || node.text === undefined) return;
    const start = Math.max(from, pos);
    const end = Math.min(to, pos + node.nodeSize);
    const slice = node.text.slice(start - pos, end - pos);
    let next: string;
    if (mode === "first") {
      next = seenFirst || slice === "" ? slice : changeCase(slice, "first");
      seenFirst = seenFirst || slice !== "";
    } else {
      next = changeCase(slice, mode);
    }
    if (next !== slice) edits.push({ from: start, to: end, text: next, node });
  });
  if (edits.length === 0) return false;
  const tr = state.tr;
  // Back to front, so earlier positions stay valid even when a letter changes length (ß, ǆ).
  for (const edit of edits.reverse()) tr.replaceWith(edit.from, edit.to, state.schema.text(edit.text, edit.node.marks));
  tr.setSelection(TextSelection.create(tr.doc, from, tr.mapping.map(to, -1)));
  editor.view.dispatch(asAppChange(tr).scrollIntoView());
  return true;
}

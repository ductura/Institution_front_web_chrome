// ED-POB-77.a: a click on the handle of a block opens the ring for that block. The handle and the ring speak through
// an event on the sheet; the ring works on a selection, so the text of the block is selected for it.
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";

export const BLOCK_RING_EVENT = "ductura:block-ring";
export type BlockRingDetail = { readonly pos: number; readonly at: { readonly x: number; readonly y: number } };

/**
 * Selects the text of the block at `pos`, or leaves the marked text that already reaches into it. Returns the way back
 * to the selection there was; null when the block holds no text of its own (a table, a picture, a box).
 */
export function selectBlockForRing(editor: Editor, pos: number): (() => void) | null {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const { state } = editor;
  const node = state.doc.nodeAt(pos);
  if (!node?.isTextblock) return null;
  const before = state.selection;
  const [from, to] = [pos + 1, pos + node.nodeSize - 1];
  const kept = before instanceof TextSelection && !before.empty && before.from < to && before.to > from;
  editor.view.focus();
  if (!kept) editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
  return () => {
    if (editor.isDestroyed || !editor.state.doc.eq(state.doc)) return;
    editor.view.dispatch(editor.state.tr.setSelection(before));
  };
}

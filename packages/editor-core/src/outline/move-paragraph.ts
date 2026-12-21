/**
 * ED-OGL-3: "Pomakni odlomak gore/dolje" (prototype tools.js moveUp/moveDown). The top-level block holding the cursor
 * swaps places with its neighbour. As with a chapter (editor.ts dispatchChapterMove) it is a cut and an insert of
 * the same node in two transactions that undo as one, so the identity plugin restores the block's id and the
 * evidence sees a move, not a deletion and a paste.
 */
import type { Editor } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import type { MoveDirection } from "./move";

export type ParagraphMoveRefusal = "read-only" | "edge" | "outside";

/** Why the block does not move, or null when it can. */
export function paragraphMoveRefusal(editor: Editor, direction: MoveDirection): ParagraphMoveRefusal | null {
  if (editor.view.isDestroyed === true || !editor.isEditable) return "read-only";
  const { $from } = editor.state.selection;
  if ($from.depth < 1) return "outside";
  const index = $from.index(0);
  const neighbour = direction === "up" ? index - 1 : index + 1;
  return neighbour < 0 || neighbour >= editor.state.doc.childCount ? "edge" : null;
}

/** Moves the top-level block holding the cursor one place; false when it cannot (read-only, edge of the document). */
export function moveParagraphInEditor(editor: Editor, direction: MoveDirection): boolean {
  if (paragraphMoveRefusal(editor, direction) !== null) return false;
  const { state } = editor;
  const { doc } = state;
  const index = state.selection.$from.index(0);
  const offsetOf = (i: number) => {
    let pos = 0;
    for (let k = 0; k < i; k += 1) pos += doc.child(k).nodeSize;
    return pos;
  };
  const node = doc.child(index);
  const from = offsetOf(index);
  const cut = state.tr.delete(from, from + node.nodeSize);
  // Up: in front of the previous block (positions before the cut are unchanged). Down: after the next block.
  const target = direction === "up" ? offsetOf(index - 1) : cut.mapping.map(offsetOf(index + 2));
  editor.view.dispatch(cut);
  const insert = editor.state.tr.insert(target, Fragment.from(node));
  insert.setSelection(TextSelection.near(insert.doc.resolve(target + 1)));
  insert.setMeta("appendedTransaction", cut);
  editor.view.dispatch(insert.scrollIntoView());
  return true;
}

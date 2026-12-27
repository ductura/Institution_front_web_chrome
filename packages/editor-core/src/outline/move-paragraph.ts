/**
 * ED-OGL-3, ED-POB-81: what the student does with whole blocks of the sheet: move them one place up or down, duplicate
 * them, delete them. It works on every top-level block the selection touches: a paragraph with the cursor, a selected
 * table, picture, formula, code or page break, and several blocks at once.
 *
 * As with a chapter (editor.ts dispatchChapterMove) a move is a cut and an insert of the same nodes in two transactions
 * that undo as one, so the identity plugin restores the blocks' ids and the evidence sees a move, not a deletion and a
 * paste. The text keeps where it came from (`asMovedText`).
 */
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

import { withoutNodeIds } from "../editor/identity";
import { asMovedText } from "../editor/moved-text";

import type { MoveDirection } from "./move";

export type ParagraphMoveRefusal = "read-only" | "edge" | "outside";

/** The top-level blocks the selection touches: `[first, end)` by index and `[from, to)` by position. */
type Blocks = { readonly first: number; readonly end: number; readonly from: number; readonly to: number };

function selectedBlocks({ doc, selection }: EditorState): Blocks | null {
  const { $from, $to } = selection;
  const first = $from.index(0);
  // A selection dragged to the start of the next block does not touch it.
  const last = $to.depth === 0 || ($to.depth === 1 && $to.parentOffset === 0 && $to.index(0) > first)
    ? $to.index(0) - 1 : $to.index(0);
  if (first >= doc.childCount || last < first || ($from.depth === 0 && selection.empty)) return null;
  return { first, end: last + 1, from: offsetOf(doc, first), to: offsetOf(doc, last + 1) };
}

function offsetOf(doc: PmNode, index: number): number {
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += doc.child(i).nodeSize;
  return pos;
}

const writable = (editor: Editor): boolean => editor.view.isDestroyed !== true && editor.isEditable;

/** The selection of `state`, which touches the blocks at `from`, over the same blocks now at `at` of `tr`. */
function selectAgain(tr: Transaction, { selection }: EditorState, from: number, at: number): Transaction {
  const by = at - from;
  if (selection instanceof NodeSelection) return tr.setSelection(NodeSelection.create(tr.doc, selection.from + by));
  if (selection instanceof TextSelection) return tr.setSelection(TextSelection.create(tr.doc, selection.anchor + by, selection.head + by));
  return tr.setSelection(Selection.near(tr.doc.resolve(at + 1)));
}

/** Why the blocks do not move, or null when they can. */
export function paragraphMoveRefusal(editor: Editor, direction: MoveDirection): ParagraphMoveRefusal | null {
  if (!writable(editor)) return "read-only";
  const blocks = selectedBlocks(editor.state);
  if (blocks === null) return "outside";
  return (direction === "up" ? blocks.first === 0 : blocks.end === editor.state.doc.childCount) ? "edge" : null;
}

/** Moves the blocks the selection touches one place; false when it cannot (read-only, edge of the document). */
export function moveParagraphInEditor(editor: Editor, direction: MoveDirection): boolean {
  if (paragraphMoveRefusal(editor, direction) !== null) return false;
  const { state } = editor;
  const { doc } = state;
  const { first, end, from, to } = selectedBlocks(state)!;
  const nodes = doc.slice(from, to).content;
  // Undo takes the move back alone, not together with what was typed just before it.
  const cut = closeHistory(state.tr.delete(from, to));
  // Up: in front of the previous block (positions before the cut are unchanged). Down: after the next block.
  const at = direction === "up" ? offsetOf(doc, first - 1) : cut.mapping.map(offsetOf(doc, end + 1));
  editor.view.dispatch(cut);
  // A filter can refuse the deletion without throwing. Never insert a second
  // copy of the selection if the original blocks are still in place.
  if (editor.state.doc === doc) return false;
  const insert = editor.state.tr.insert(at, nodes);
  selectAgain(insert, state, from, at);
  insert.setMeta("appendedTransaction", cut);
  editor.view.dispatch(asMovedText(insert, [{ from, to, at }], cut).scrollIntoView());
  return true;
}

/** A copy is a new block of its own: no id, and not one more version of the paragraph it was copied from. */
const asOwnBlock = (node: PmNode): PmNode => (typeof node.attrs.variantGroup === "string"
  ? node.type.create({ ...node.attrs, variantGroup: null }, node.content, node.marks) : node);

/** Puts a copy of the blocks the selection touches right behind them and selects it as the original was; false when it cannot. */
export function duplicateBlocksInEditor(editor: Editor): boolean {
  if (!writable(editor)) return false;
  const { state } = editor;
  const blocks = selectedBlocks(state);
  if (blocks === null) return false;
  const { from, to } = blocks;
  const copies: PmNode[] = [];
  withoutNodeIds(new Slice(state.doc.slice(from, to).content, 0, 0)).content.forEach((node) => copies.push(asOwnBlock(node)));
  const tr = closeHistory(state.tr).insert(to, Fragment.fromArray(copies));
  editor.view.dispatch(asMovedText(selectAgain(tr, state, from, to), [{ from, to, at: to }]).scrollIntoView());
  return true;
}

/** Deletes the blocks the selection touches; the cursor goes to the text that took their place. False when it cannot. */
export function removeBlocksInEditor(editor: Editor): boolean {
  if (!writable(editor)) return false;
  const { state } = editor;
  const blocks = selectedBlocks(state);
  const paragraph = state.schema.nodes.paragraph;
  if (blocks === null || !paragraph) return false;
  const { from, to } = blocks;
  // The sheet always keeps a line to write in.
  const tr = closeHistory(state.tr);
  if (to - from === state.doc.content.size) tr.replaceWith(from, to, paragraph.create());
  else tr.delete(from, to);
  tr.setSelection(Selection.near(tr.doc.resolve(Math.min(from, tr.doc.content.size)), from < tr.doc.content.size ? 1 : -1));
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

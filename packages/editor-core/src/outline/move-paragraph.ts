/**
 * ED-OGL-3, ED-POB-81: what the student does with whole blocks of the sheet: move them one place up or down, duplicate
 * them, delete them. It works on every top-level block the selection touches: a paragraph with the cursor, a selected
 * table, picture, formula, code or page break, and several blocks at once.
 *
 * A move swaps two adjacent ranges in one transaction so a filter cannot accept only the deletion.
 */
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice, type Node as PmNode, type ResolvedPos } from "@tiptap/pm/model";
import { NodeSelection, Selection, TextSelection, type EditorState, type SelectionBookmark, type Transaction } from "@tiptap/pm/state";
import type { Mappable } from "@tiptap/pm/transform";

import { rotateBlocks, withoutNodeIds } from "../editor/identity";
import { asMovedText } from "../editor/moved-text";

import type { beginBlockDrag } from "./block-drop";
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

// A text selection cannot end after a block atom. Keep the actual boundary
// instead of skipping back over the image or forward over an unrelated block.
const THROUGH_ATOM = "ductura-through-block-atom";

function rangeSelection(anchor: ResolvedPos, head: ResolvedPos): Selection {
  const [low, high] = anchor.pos < head.pos ? [anchor, head] : [head, anchor];
  if (low.parent.inlineContent && !high.depth && high.nodeBefore?.isAtom) {
    return new ThroughAtomSelection(anchor, head);
  }
  return TextSelection.between(anchor, head);
}

function rangeBookmark(anchor: number, head: number): SelectionBookmark {
  return {
    map(mapping) {
      const bias = anchor < head ? 1 : -1;
      const a = mapping.map(anchor, bias);
      const b = mapping.map(head, -bias);
      return rangeBookmark(a, (b - a) * bias < 0 ? a : b);
    },
    resolve: doc => rangeSelection(doc.resolve(anchor), doc.resolve(head)),
  };
}

class AtomRange extends Selection {
  eq(other: Selection) {
    return other instanceof ThroughAtomSelection && other.anchor === this.anchor && other.head === this.head;
  }

  getBookmark() { return rangeBookmark(this.anchor, this.head); }
  map(doc: PmNode, mapping: Mappable) { return this.getBookmark().map(mapping).resolve(doc); }
  toJSON() { return { type: THROUGH_ATOM, anchor: this.anchor, head: this.head }; }
  static fromJSON(doc: PmNode, { anchor, head }: { anchor: number; head: number }) {
    return rangeSelection(doc.resolve(anchor), doc.resolve(head));
  }
}

// A module reload can keep ProseMirror's registry alive. Share the constructor
// with that Selection only, so JSON, history and instanceof all agree.
const atomKey = Symbol.for(THROUGH_ATOM);
const registry = Selection as typeof Selection & { [atomKey]?: typeof AtomRange };
function registerAtomRange() {
  Selection.jsonID(THROUGH_ATOM, AtomRange);
  return AtomRange;
}
const ThroughAtomSelection = registry[atomKey] ??= registerAtomRange();

/** The selection of `state`, which touches the blocks at `from`, over the same blocks now at `at` of `tr`. */
function selectAgain(tr: Transaction, { selection }: EditorState, from: number, at: number, to = selection.to): Transaction {
  const by = at - from;
  if (selection instanceof NodeSelection) return tr.setSelection(NodeSelection.create(tr.doc, selection.from + by));
  if (selection instanceof TextSelection || selection instanceof ThroughAtomSelection) {
    // A drag ending at the next block's start excludes that block. Its first text
    // position may be beyond the end of the document after a move down.
    // If text follows the moved range, keep that first position. Resolving
    // the boundary itself can walk back over a trailing atom and deselect it.
    const shifted = (pos: number) => {
      if (pos === selection.to && pos >= to && tr.doc.nodeAt(to + by)?.isTextblock) return tr.doc.resolve(to + by + 1);
      return tr.doc.resolve(Math.min(pos, to) + by);
    };
    return tr.setSelection(rangeSelection(shifted(selection.anchor), shifted(selection.head)));
  }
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
  const up = direction === "up";
  const start = up ? offsetOf(doc, first - 1) : from;
  const stop = up ? to : offsetOf(doc, end + 1);
  const at = up ? start : from + (stop - to);
  return applyRotation(editor, { start, middle: up ? from : to, stop, at }, { from, to, selected: true });
}

type Drag = NonNullable<ReturnType<typeof beginBlockDrag>>;
type Rotation = NonNullable<ReturnType<Drag["plan"]>>;

/** Recheck both the drag and its destination at release. A preview is never permission to edit. */
export function dropBlocksInEditor(editor: Editor, drag: Drag, target: number): boolean {
  if (!writable(editor)) return false;
  const plan = drag.plan(editor.state, target);
  return plan !== null && applyRotation(editor, plan, drag);
}

function applyRotation(editor: Editor, { start, middle, stop, at }: Rotation,
  { from, to, selected }: Pick<Drag, "from" | "to" | "selected">): boolean {
  const { state } = editor;
  const { doc, selection } = state;
  const tr = closeHistory(rotateBlocks(state, start, middle, stop));
  if (selected) {
    selectAgain(tr, state, from, at, to).scrollIntoView();
  } else {
    // A separate handle must not take the caret with it. Follow the original endpoints
    // through the rotation, including when the block lands between them.
    const follow = (pos: number) => pos < start || pos >= stop ? pos
      : pos < middle ? pos + stop - middle : pos - (middle - start);
    if (selection instanceof NodeSelection) tr.setSelection(NodeSelection.create(tr.doc, follow(selection.from)));
    if (selection instanceof TextSelection || selection instanceof ThroughAtomSelection) {
      const { $to } = selection;
      const endpoint = (pos: number) => {
        if (selection instanceof ThroughAtomSelection && pos === selection.to) return tr.doc.resolve(follow(pos - 1) + 1);
        // The first position in a following paragraph can end the range without
        // selecting that paragraph. If separated, keep the end with the preceding text.
        if (pos === $to.pos && !selection.empty && $to.depth === 1 && !$to.parentOffset && $to.index(0)) {
          const prior = follow($to.before(1) - 1);
          if (prior + 2 !== follow(pos)) return tr.doc.resolve(prior + 1);
        }
        return tr.doc.resolve(follow(pos));
      };
      tr.setSelection(rangeSelection(endpoint(selection.anchor), endpoint(selection.head)));
    }
  }
  editor.view.dispatch(tr);
  if (editor.state.doc === doc) return false;
  if (writable(editor)) editor.view.dispatch(closeHistory(editor.state.tr));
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

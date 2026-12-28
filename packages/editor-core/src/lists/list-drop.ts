import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, type EditorState } from "@tiptap/pm/state";

import { MAX_LIST_LEVEL } from "../document/document/schema";
import { rotateBlocks } from "../editor/identity";
import { listLevelOf } from "./numbering";

type Shift = -1 | 0 | 1;
const item = (node: PmNode) => node.type.name === "orderedItem" || node.type.name === "bulletItem";
const depth = (node: PmNode) => listLevelOf(node.attrs.level);

/** A flat list has no container. Capture the root and every deeper item, even across a change of marker. */
export function beginListDrag({ doc, selection }: EditorState, from: number) {
  if (!Number.isInteger(from) || from < 0 || from >= doc.content.size) return null;
  const start = doc.resolve(from);
  const root = start.nodeAfter;
  if (start.depth || !root || !item(root)) return null;
  const level = depth(root);
  let to = from + root.nodeSize;
  let deepest = level;
  let end = start.index() + 1;
  for (; end < doc.childCount; end++) {
    const child = doc.child(end);
    if (!item(child) || depth(child) <= level) break;
    to += child.nodeSize;
    deepest = Math.max(deepest, depth(child));
  }
  // Compute the run once. A drag cannot carry items across unrelated text.
  let first = from, last = to;
  for (let i = start.index() - 1; i >= 0 && item(doc.child(i)); i--) first -= doc.child(i).nodeSize;
  for (let i = end; i < doc.childCount && item(doc.child(i)); i++) last += doc.child(i).nodeSize;
  return {
    from, to, level,
    plan(state: EditorState, target: number, by: Shift = 0) {
      if (state.doc !== doc || !state.selection.eq(selection)) return null;
      if (by !== 0) {
        if (target !== from || !("level" in root.attrs) || level + by < 0 || deepest + by > MAX_LIST_LEVEL) return null;
        return { by, at: from };
      }
      if (!Number.isInteger(target) || target < first || target > last || (target >= from && target <= to)) return null;
      // Mapping endpoints independently is safe only while the selected text
      // travels together. Neither edge of the subtree nor the insertion point
      // may cut through it. The next item's start is an exclusive end.
      if (selection instanceof TextSelection && !selection.empty) {
        const { $to } = selection;
        const end = $to.depth === 1 && !$to.parentOffset ? $to.before(1) : selection.to;
        if ([from, to, target].some(pos => selection.from < pos && pos < end)) return null;
      }
      const place = doc.resolve(target);
      // Do not separate another item from its descendants by inserting their new parent in between.
      if (place.depth || (target < last && depth(place.nodeAfter!) > level)) return null;
      return { by, at: target < from ? target : target - (to - from) };
    },
  } as const;
}

type Drag = NonNullable<ReturnType<typeof beginListDrag>>;

/** One gesture, one axis and one transaction. Never trim a subtree at the level limit. */
export function dropListInEditor(editor: Editor, drag: Drag, target: number, by: Shift = 0): boolean {
  if (!editor.isEditable || editor.view.isDestroyed || editor.view.composing) return false;
  const { state } = editor;
  const plan = drag.plan(state, target, by);
  if (!plan) return false;
  const { from, to } = drag;
  const { doc, selection } = state;
  const up = target < from;
  const tr = by ? state.tr : up ? rotateBlocks(state, target, from, to) : rotateBlocks(state, from, to, target);
  if (by) {
    doc.nodesBetween(from, to, (node, pos) => {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, level: (depth(node) + by) || null });
      return false;
    });
  } else {
    // A replacement's default mapping collapses the whole interval. Follow each original block instead.
    const follow = (pos: number) => {
      if (pos >= from && pos < to) return pos + plan.at - from;
      if (up && pos >= target && pos < from) return pos + to - from;
      if (!up && pos >= to && pos < target) return pos - (to - from);
      return pos;
    };
    if (selection instanceof NodeSelection) tr.setSelection(NodeSelection.create(tr.doc, follow(selection.from)));
    if (selection instanceof TextSelection) {
      const endpoint = (pos: number) => {
        const { $to } = selection;
        if (pos === $to.pos && !selection.empty && $to.depth === 1 && !$to.parentOffset && $to.index(0)) {
          const prior = follow($to.before(1) - 1);
          if (prior + 2 !== follow(pos)) return tr.doc.resolve(prior + 1);
        }
        return tr.doc.resolve(follow(pos));
      };
      tr.setSelection(TextSelection.between(endpoint(selection.anchor), endpoint(selection.head)));
    }
  }
  editor.view.dispatch(closeHistory(tr));
  if (editor.state.doc === doc) return false;
  if (!editor.view.isDestroyed) editor.view.dispatch(closeHistory(editor.state.tr));
  return true;
}

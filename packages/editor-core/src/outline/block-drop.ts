// ED-POB-82. Source and target are top-level document positions, never DOM indexes.
import type { Node as PmNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";

function boundary(doc: PmNode, pos: number): boolean {
  return Number.isInteger(pos) && pos >= 0 && pos <= doc.content.size && doc.resolve(pos).depth === 0;
}

/** Capture the range once at pointer down. A handle outside the selection moves just its own block. */
export function beginBlockDrag({ doc, selection }: EditorState, handle: number) {
  if (!boundary(doc, handle) || handle === doc.content.size) return null;
  const { $from, $to } = selection;
  const first = $from.depth ? $from.before(1) : $from.pos;
  // Ending at the beginning of the next paragraph leaves that paragraph behind, in either direction.
  const end = !$to.depth ? $to.pos
    : $to.depth === 1 && !$to.parentOffset && $to.before(1) > first ? $to.before(1) : $to.after(1);
  const selected = handle >= first && handle < end;
  const from = selected ? first : handle;
  const to = selected ? end : handle + doc.resolve(handle).nodeAfter!.nodeSize;

  return {
    from, to, selected,
    /** Recheck at release even after a valid preview. Only describe the two adjacent ranges to rotate. */
    plan(state: EditorState, target: number) {
      if (state.doc !== doc || !state.selection.eq(selection)) return null;
      if (!boundary(doc, target) || (target >= from && target <= to)) return null;
      return target < from
        ? { start: target, middle: from, stop: to, at: target }
        : { start: from, middle: to, stop: target, at: target - (to - from) };
    },
  } as const;
}

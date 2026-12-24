import type { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection, type Transaction } from "@tiptap/pm/state";

/**
 * ED-POB-128: the way back from a jump to the exact place it started from, and forward again. It lives with the open
 * editor only; the places follow the text as it changes, and a place whose text is gone drops out.
 */
type Trail = { back: number[]; forward: number[] };
const LIMIT = 50;
const trails = new WeakMap<Editor, Trail>();

function trailOf(editor: Editor): Trail {
  const known = trails.get(editor);
  if (known) return known;
  const trail: Trail = { back: [], forward: [] };
  trails.set(editor, trail);
  editor.on("transaction", ({ transaction }: { transaction: Transaction }) => {
    if (!transaction.docChanged) return;
    const follow = (places: number[]) => places.flatMap((pos) => {
      const moved = transaction.mapping.mapResult(pos, 1);
      return moved.deletedAcross ? [] : [moved.pos];
    });
    trail.back = follow(trail.back);
    trail.forward = follow(trail.forward);
  });
  return trail;
}

export const canGoBack = (editor: Editor): boolean => (trails.get(editor)?.back.length ?? 0) > 0;
export const canGoForward = (editor: Editor): boolean => (trails.get(editor)?.forward.length ?? 0) > 0;

/** Remembers the place a jump leaves; a new jump ends the old way forward, as in a browser. */
export function recordJump(editor: Editor, from: number): void {
  const trail = trailOf(editor);
  trail.back = [...trail.back.filter((pos) => pos !== from), from].slice(-LIMIT);
  trail.forward = [];
}

/** Puts the selection at `pos` and shows it. After a reference the caret stands behind it, so typing never replaces it. */
function land(editor: Editor, pos: number): boolean {
  const { doc, tr } = editor.state;
  if (editor.isDestroyed || pos < 0 || pos > doc.content.size) return false;
  const node = doc.nodeAt(pos);
  const selection = node?.isInline && node.isAtom && !node.isText ? TextSelection.create(doc, pos + node.nodeSize)
    : node?.isBlock && !node.isTextblock && NodeSelection.isSelectable(node) ? NodeSelection.create(doc, pos)
      : TextSelection.near(doc.resolve(pos));
  editor.view.dispatch(tr.setSelection(selection).scrollIntoView());
  requestAnimationFrame(() => {
    if (editor.isDestroyed || editor.state.doc !== doc) return;
    // On touch the focus would bring the keyboard up over the place.
    if (!window.matchMedia?.("(pointer: coarse)").matches) editor.view.focus();
    const at = editor.view.nodeDOM(pos) ?? editor.view.domAtPos(editor.state.selection.from).node;
    const element = at instanceof Element ? at : at.parentElement;
    element?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  });
  return true;
}

export function jumpTo(editor: Editor, pos: number, from: number = editor.state.selection.from): boolean {
  if (!land(editor, pos)) return false;
  recordJump(editor, from);
  return true;
}

function step(editor: Editor, from: "back" | "forward", to: "back" | "forward"): boolean {
  const trail = trails.get(editor);
  const pos = trail?.[from].at(-1);
  if (!trail || pos === undefined) return false;
  const here = editor.state.selection.from;
  trail[from] = trail[from].slice(0, -1);
  if (!land(editor, pos)) return false;
  trail[to] = [...trail[to], here].slice(-LIMIT);
  return true;
}

export const goBack = (editor: Editor): boolean => step(editor, "back", "forward");
export const goForward = (editor: Editor): boolean => step(editor, "forward", "back");

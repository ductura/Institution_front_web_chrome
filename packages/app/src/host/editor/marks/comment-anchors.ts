// D38 ("Uz tekst"): where a comment sits in the text, so a card can be aligned with it. A comment is a
// record separate from the document; its place is resolved elsewhere (`place.from/to`), and the highlight
// decoration ("comment-mark") carries no id. These helpers only read, never write.
import type { Comment } from "../comments/model";

export type CommentAnchor = { readonly from: number; readonly to: number };

/** The text range of the comment with `id`, or null when it is unknown or lost (never a guess). */
export function commentAnchor(comments: readonly Comment[], id: string): CommentAnchor | null {
  const c = comments.find((x) => x.id === id);
  if (!c || c.place.lost || !(c.place.from < c.place.to)) return null;
  return { from: c.place.from, to: c.place.to };
}

/** The slice of an editor view this needs. */
export type AnchorView = {
  domAtPos(pos: number): { node: Node; offset: number };
  coordsAtPos(pos: number): { top: number; bottom: number; left: number; right: number };
};

/** The DOM element of the comment's highlight (class `comment-mark`), or null. */
export function commentMarkElement(view: AnchorView, comments: readonly Comment[], id: string): HTMLElement | null {
  const a = commentAnchor(comments, id);
  if (!a) return null;
  try {
    const { node } = view.domAtPos(a.from + 1);
    const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
    return (el?.closest(".comment-mark") as HTMLElement | null) ?? null;
  } catch {
    return null;
  }
}

/** The top of the comment's first line in viewport pixels, or null. */
export function commentTop(view: AnchorView, comments: readonly Comment[], id: string): number | null {
  const a = commentAnchor(comments, id);
  if (!a) return null;
  try {
    return view.coordsAtPos(a.from).top;
  } catch {
    return null;
  }
}

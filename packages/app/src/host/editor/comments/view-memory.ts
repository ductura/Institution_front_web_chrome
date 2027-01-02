// ED-POB-57: the comment view (whose move, or waiting for an answer, and kind) is remembered per work on this device.
// It only holds the names of the filters, never anything from a comment. "Novo" and "Od zadnje
// predaje" count from a moment in time, so they are not restored: a later visit would open empty.
import { KINDS, type Kind, type TurnFilter } from "./model";

export type CommentView = { readonly turn: TurnFilter; readonly kind: Kind | null };
export const ALL_COMMENTS: CommentView = { turn: null, kind: null };

const KEPT = ["mine", "other", "unanswered", "resolved"] as const;
const keyOf = (workId: string) => `ductura.comments.view:${workId}`;

export function readCommentView(workId: string): CommentView {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(keyOf(workId)) ?? "null");
    if (typeof value !== "object" || value === null) return ALL_COMMENTS;
    const { turn, kind } = value as Record<string, unknown>;
    return { turn: KEPT.find((t) => t === turn) ?? null, kind: KINDS.find((k) => k === kind) ?? null };
  } catch {
    return ALL_COMMENTS;
  }
}

export function writeCommentView(workId: string, view: CommentView): void {
  try {
    const turn = KEPT.find((t) => t === view.turn) ?? null;
    if (turn === null && view.kind === null) window.localStorage.removeItem(keyOf(workId));
    else window.localStorage.setItem(keyOf(workId), JSON.stringify({ turn, kind: view.kind }));
  } catch {
    // The filters keep working when the browser denies storage.
  }
}

/**
 * Text the editor itself moves or copies (a paragraph, a chapter, a sentence): which span went where, so that the
 * record of where text came from follows it (origin-tracker.ts). Without it the student's own sentence, moved, would
 * be recorded as text of unknown origin.
 *
 * Kept by the transaction's identity, like the marks in `source.ts`: a meta could be set by any code holding the view.
 * A declaration is only a claim; the tracker compares the text at both places and takes nothing on trust.
 */
import type { Transaction } from "@tiptap/pm/state";

/** `[from, to)` of the document before the change is now at `at` of the document after it. */
export type MovedSpan = { readonly from: number; readonly to: number; readonly at: number };
/** `cut`: the transaction that took the text out, when the move is two transactions; the spans are of its document. */
export type MovedText = { readonly cut: Transaction | null; readonly spans: readonly MovedSpan[] };

const moved = new WeakMap<Transaction, MovedText>();

export function asMovedText<T extends Transaction>(tr: T, spans: readonly MovedSpan[], cut: Transaction | null = null): T {
  moved.set(tr, { cut, spans });
  return tr;
}

export const movedTextOf = (tr: Transaction): MovedText | undefined => moved.get(tr);

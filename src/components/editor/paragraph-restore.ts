import type { Transaction } from "@tiptap/pm/state";

/** R-205: the one paragraph a change puts back, and the saved version it comes from. */
export type ParagraphRestore = { readonly fromRevision: number; readonly blockId: string };

const marked = new WeakMap<Transaction, ParagraphRestore>();

/** Marks the change that puts a paragraph back; the evidence session owes the record a label for it. */
export function asParagraphRestore<T extends Transaction>(tr: T, restore: ParagraphRestore): T {
  marked.set(tr, restore);
  return tr;
}

export function paragraphRestoreOf(transactions: readonly Transaction[]): ParagraphRestore | null {
  for (const tr of transactions) {
    const restore = marked.get(tr);
    if (restore !== undefined) return restore;
  }
  return null;
}

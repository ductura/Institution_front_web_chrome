// ED-NOV-19: a book review header composed of ordinary paragraphs (so save and export need nothing new) and the
// length of the block quote the caret is in. Consecutive quote paragraphs are one block quote on screen.
import type { Editor } from "@tiptap/core";

import { appChange } from "../../../../../../src/components/editor/origin/origin-tracker";

import { quoteBlocksHr as t } from "./quote-blocks.messages.hr.ts";

export const QUOTE_WORD_LIMIT = 200;

/** Words of the block quote holding the caret; 0 when the caret is in no quote. */
export function quoteWordsAtCaret(editor: Editor): number {
  const { doc, selection } = editor.state;
  const { $from } = selection;
  if ($from.depth !== 1 || $from.parent.type.name !== "quote") return 0;
  const isQuote = (i: number) => doc.child(i).type.name === "quote";
  let first = $from.index(0);
  let last = first;
  while (first > 0 && isQuote(first - 1)) first--;
  while (last < doc.childCount - 1 && isQuote(last + 1)) last++;
  let words = 0;
  for (let i = first; i <= last; i++) words += doc.child(i).textBetween(0, doc.child(i).content.size, " ", " ").split(/\s+/u).filter(Boolean).length;
  return words;
}

/** Puts the five header paragraphs after the caret's top level block. */
export function insertReviewHeader(editor: Editor): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const { $from } = editor.state.selection;
  const at = $from.depth >= 1 ? $from.after(1) : editor.state.doc.content.size;
  return editor.chain().command(appChange()).focus().insertContentAt(at, t.reviewFields.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] }))).run();
}

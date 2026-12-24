/**
 * The sample's `saveVariant` (tools.js): the paragraph takes another wording. Only the part that differs is replaced, so
 * citations, footnotes and formatting outside it stay, with the origin their text had.
 */
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import { asAppChange } from "@/components/editor/origin/origin-tracker";

import { currentParagraph } from "../toolbar/paragraph-tools";

export type VariantParagraph = { readonly node: Node; readonly from: number; readonly text: string };

/** The plain text of a paragraph: what the student rewords in the window. */
function plain(node: Node): string {
  let text = "";
  node.forEach((child) => { text += child.text ?? ""; });
  return text;
}

/** The paragraph at the cursor with its text, or null when the cursor is not in a paragraph that can be edited. */
export function variantParagraph(editor: Editor): VariantParagraph | null {
  const current = currentParagraph(editor);
  return current && { node: current.node, from: current.from, text: plain(current.node) };
}

const splitsPair = (text: string, at: number) => /[\uD800-\uDBFF]/u.test(text.charAt(at - 1)) && /[\uDC00-\uDFFF]/u.test(text.charAt(at));

/** The replacement; "same" when nothing differs, "atoms" when a citation, footnote or another inserted item stands in the changed part. */
export function rewordParagraph(tr: Transaction, paragraph: VariantParagraph, next: string): Transaction | "same" | "atoms" {
  const { node, from: start, text } = paragraph;
  if (next === text) return "same";
  let head = 0;
  while (head < text.length && head < next.length && text[head] === next[head]) head++;
  if (splitsPair(text, head) || splitsPair(next, head)) head--;
  let tail = 0;
  while (tail < text.length - head && tail < next.length - head && text[text.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  if (tail > 0 && (splitsPair(text, text.length - tail) || splitsPair(next, next.length - tail))) tail--;
  const at: number[] = [];
  node.forEach((child, offset) => { for (let i = 0; i < (child.text?.length ?? 0); i++) at.push(start + offset + i); });
  const from = head > 0 ? at[head - 1]! + 1 : at[0] ?? start;
  const to = text.length - tail > head ? at[text.length - tail - 1]! + 1 : from;
  let atoms = false;
  node.nodesBetween(from - start, to - start, (child) => { if (!child.isText) atoms = true; });
  if (atoms) return "atoms";
  // Written in the window, not in the text: the record does not claim how these words came to be.
  return asAppChange(tr.insertText(next.slice(head, next.length - tail), from, to), "unknown_input");
}

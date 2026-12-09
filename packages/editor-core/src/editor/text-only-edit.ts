/**
 * ED-DJELOMICNO-CRTANJE: a transaction that only types, deletes or marks plain text inside single text blocks.
 *
 * Several plugins derive their decorations from the whole document (chapter numbers, list numbers, footnote numbers,
 * cross-reference labels) and rebuilt them on every key: on a chapter of 30 000 words that was a pass over a thousand
 * blocks for each letter. None of them reads the characters of a text block: they read the order and the kind of blocks
 * and of inline atoms. A transaction that only replaces plain text with plain text inside one text block (no atom
 * arrives or leaves, no block is split, joined or typed differently) or adds or removes a mark cannot change what they
 * derive, so they only map the decorations they already have through it.
 */

import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from "@tiptap/pm/transform";

const onlyText = (content: { forEach: (f: (node: PmNode) => void) => void }): boolean => {
  let text = true;
  content.forEach((node) => {
    text = text && node.isText;
  });
  return text;
};

/**
 * True when every step of `tr` replaces plain text with plain text inside one text block, or adds or removes a mark.
 * With `touches`, a block it names (a code block, for a plugin that reads those) is not plain text for the caller, and a
 * mark step, whose block is not looked up, is not either.
 */
export function changesPlainTextOnly(tr: Transaction, touches?: (block: PmNode) => boolean): boolean {
  if (tr.steps.length === 0) return false;
  return tr.steps.every((step, index) => {
    if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) return touches === undefined;
    if (!(step instanceof ReplaceStep)) return false;
    const { from, to, slice } = step as ReplaceStep & { from: number; to: number; slice: { openStart: number; openEnd: number; content: { forEach: (f: (node: PmNode) => void) => void } } };
    const before = tr.docs[index];
    if (before === undefined || slice.openStart !== 0 || slice.openEnd !== 0 || !onlyText(slice.content)) return false;
    const $from = before.resolve(from);
    return $from.parent.isTextblock && (touches === undefined || !touches($from.parent)) && $from.sameParent(before.resolve(to)) && onlyText(before.slice(from, to).content);
  });
}

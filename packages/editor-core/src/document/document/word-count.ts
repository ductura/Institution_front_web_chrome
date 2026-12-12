import type { InlineNodeV3, VersionedDocument } from "./schema";

/** U+FFFC: what the editor puts in plain text where an atom (a citation) stands. */
const WORD_BREAK = /[\s\uFFFC]+/u;

/**
 * THE word count of a plain text: whitespace-separated runs, an atom's mark separating words and never being one.
 * Every place that says "n riječi" (the status bar, the review, the session, a selection, the submission) counts through
 * this one function, so one text never has two counts (52 / 53, ED-STATUS-ISPOD). "dobro-poznat" is one word,
 * "–" on its own is one, "3.14" is one: the same rule as the contract's count of the work.
 */
export function countTextWords(text: string): number {
  let total = 0;
  for (const word of text.split(WORD_BREAK)) if (word.length > 0) total += 1;
  return total;
}

/**
 * Word count over the canonical text: whitespace-separated runs, counted per
 * block so a paragraph break never fuses two words. An atom (a v2 citation;
 * in v3 also a footnote and a cross reference) is one position without
 * characters (contract v2 §9.1, v3 §8): it adds no word, but it separates the
 * text on its two sides, so "Prva", citation, "riječ" is two words and never
 * one. The text of a footnote is not counted.
 *
 * A reading aid, nothing more. It is never evidence about authorship and
 * never decides anything.
 */
export function documentWordCount(doc: VersionedDocument): number {
  let total = 0;
  for (const node of doc.nodes) {
    const children: readonly InlineNodeV3[] = node.children;
    const text = children.map((child) => (child.type === "text" ? child.text : " ")).join("");
    total += countTextWords(text);
  }
  return total;
}

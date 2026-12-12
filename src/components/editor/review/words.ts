// PERF-12: the citation mark and the word count of the review model, apart from the editor, so the checks worker
// imports the checks without the editor.

import { countTextWords } from "../../../../packages/editor-core/src/document/document/word-count";

/** What a citation stands for in the text of a block: one visible mark, never a word. */
export const CITATION_MARK = "￼";

// Between two pauses in typing only one block's text changes, so the counts of the others are remembered (PERF-11).
const COUNTED_MAX = 20_000;
/** Only block-sized texts are remembered; a whole work is counted each time. */
const COUNTED_LENGTH = 4_000;
const counted = new Map<string, number>();

/** The words of a text: the one count of the work (editor-core word-count); the citation mark separates, never counts. */
export function wordCount(text: string): number {
  const known = counted.get(text);
  if (known !== undefined) return known;
  const count = countTextWords(text);
  if (text.length > COUNTED_LENGTH) return count;
  if (counted.size >= COUNTED_MAX) counted.clear();
  counted.set(text, count);
  return count;
}

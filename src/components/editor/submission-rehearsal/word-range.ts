// IDE-F3-WEB-PREDAJA-BLOK (Daniel 18. 12. 2026: "the word range does not block the submission, but shows clearly when
// there are too few or too many"): one verdict and one wording for the rehearsal, the steps, the editor's
// submission dialog and the receipt. Nothing here ever holds a submission.
import type { Node } from "@tiptap/pm/model";

import type { WordWarning } from "@/client/submission";
import { wordsHr } from "@/lib/i18n/hr";
import { countTextWords, groupHr, wordRangeHr, type WordRange } from "@/lib/i18n/length-line";

import { sectionKey } from "../../../../packages/app/src/host/editor/format-check/format-check";
import { rehearsalMessagesHr as t } from "./messages.hr";

/** "1 499 riječi": a count with the noun that agrees with it. */
export function wordsLabel(count: number): string {
  return wordsHr(count).replace(String(count), groupHr(count));
}

/** Outside the range: too few or too many words, in words the student can act on. */
export type LengthNotice = { readonly kind: "low" | "high"; readonly title: string; readonly text: string };

const fill = (text: string, values: Readonly<Record<string, string>>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

function noticeOf(kind: "low" | "high", template: string, words: number, bound: number, range: WordRange): LengthNotice {
  const difference = (kind === "low" ? t.missingWords : t.excessWords).replace("{words}", wordsLabel(Math.abs(words - bound)));
  return {
    kind, title: kind === "low" ? t.tooFewWords : t.tooManyWords,
    text: fill(template, { words: wordsLabel(words), range: wordRangeHr(range) ?? "", difference }),
  };
}

/** The notice for a count against the assignment's inclusive range; null inside it or without one. */
export function lengthNotice(words: number, range: WordRange | null): LengthNotice | null {
  if (range === null) return null;
  if (range.min !== null && words < range.min) return noticeOf("low", t.lengthBefore, words, range.min, range);
  if (range.max !== null && words > range.max) return noticeOf("high", t.lengthBefore, words, range.max, range);
  return null;
}

/** The server's warnings of a submission that was accepted (`warnings` of the v3 answer), with its own count and bound. */
export function submittedNotices(warnings: readonly WordWarning[] | undefined): readonly LengthNotice[] {
  return (warnings ?? []).map(({ rule, required, actual }) => rule === "word_min"
    ? noticeOf("low", t.lengthSubmitted, actual, required, { min: required, max: null })
    : noticeOf("high", t.lengthSubmitted, actual, required, { min: null, max: required }));
}

/** Where the student can mend the length: the end of the text before the literature, and the start of the longest part. */
export function lengthPlaces(doc: Node): { readonly low: number; readonly high: number } {
  let end = 1;
  let part = { pos: 1, words: 0 };
  let longest = part;
  let literature = false;
  doc.forEach((block, offset) => {
    if (block.type.name === "heading") {
      literature = sectionKey(block.textContent) === "literatura";
      part = { pos: offset + 1, words: 0 };
    }
    if (literature) return;
    if (block.isTextblock) end = offset + block.nodeSize - 1;
    part.words += countTextWords(block.textBetween(0, block.content.size, " ", " "));
    if (part.words > longest.words) longest = part;
  });
  return { low: end, high: longest.pos };
}

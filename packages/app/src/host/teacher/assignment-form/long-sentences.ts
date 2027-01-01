// GR-82: finds the long sentences of an assignment's instructions, for advice only. A full stop inside an
// abbreviation ends a "sentence" early, so the check can miss one but never invents a long one.
export const LONG_SENTENCE_WORDS = 30;

export type LongSentences = { readonly count: number; /** The opening words of the first one. */ readonly first: string };

export function longSentences(text: string): LongSentences | null {
  const long = text.split(/[.!?…]+(?=\s|$)|\n/u)
    .map((sentence) => sentence.split(/\s+/u).filter((word) => /[\p{L}\p{N}]/u.test(word)))
    .filter((words) => words.length > LONG_SENTENCE_WORDS);
  return long.length === 0 ? null : { count: long.length, first: long[0]!.slice(0, 6).join(" ") };
}

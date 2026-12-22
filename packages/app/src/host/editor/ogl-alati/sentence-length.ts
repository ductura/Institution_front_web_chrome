// ED-OGL-7: "Duljina rečenica". The text is split like the sample (shape() in tools.js) and each sentence gets its
// word count and a bar width relative to the longest one. The abbreviations of Croatian academic writing and decimal
// points are protected so they do not cut a sentence in two (the sample warns that they can).
import { countWords } from "./word-count";

const PLACEHOLDER = "\u0000";
const ABBREVIATIONS = ["dr", "sc", "mr", "prof", "doc", "akad", "izv", "čl", "br", "god", "str", "tab", "npr", "tj", "tzv", "usp", "sv", "itd", "sl", "vlč"];
const ABBR = new RegExp(`(^|[^\\p{L}])(${ABBREVIATIONS.join("|")})\\.`, "giu");

export type SentenceInfo = { readonly text: string; readonly words: number; readonly width: number };

export function splitSentences(text: string): string[] {
  const guarded = text
    .replace(/(\d)\.(?=\d)/g, `$1${PLACEHOLDER}`)
    .replace(/(\d)\.(?=\s*\p{Ll})/gu, `$1${PLACEHOLDER}`)
    .replace(ABBR, `$1$2${PLACEHOLDER}`);
  return (guarded.match(/[^.!?]+[.!?]*/gu) ?? [])
    .map((s) => s.split(PLACEHOLDER).join(".").trim())
    .filter((s) => /[\p{L}\d]/u.test(s));
}

/** Sentences with word counts; the bar is 100 percent for the longest and in proportion for the rest. */
export function sentenceStats(text: string): { sentences: SentenceInfo[]; totalWords: number; max: number } {
  const parts = splitSentences(text);
  const counts = parts.map(countWords);
  const max = counts.reduce((m, n) => Math.max(m, n), 0);
  const sentences = parts.map((s, i) => ({ text: s, words: counts[i] ?? 0, width: max === 0 ? 0 : (100 * (counts[i] ?? 0)) / max }));
  return { sentences, totalWords: counts.reduce((a, b) => a + b, 0), max };
}

/** "1 riječ", "2 riječi", "5 riječi". */
export const wordCountLabel = (n: number): string => (n % 10 === 1 && n % 100 !== 11 ? `${n} riječ` : `${n} riječi`);

/** "1 rečenica", "2 rečenice", "5 rečenica" (Croatian plural forms). */
export function sentenceCountLabel(n: number): string {
  const last = n % 10;
  const tens = n % 100;
  if (last === 1 && tens !== 11) return `${n} rečenica`;
  if (last >= 2 && last <= 4 && (tens < 12 || tens > 14)) return `${n} rečenice`;
  return `${n} rečenica`;
}

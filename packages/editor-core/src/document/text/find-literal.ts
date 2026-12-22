/**
 * Literal search over one run of text (DAN-507, M5.10-P02; contract #1091
 * c.6587093852). Pure, no I/O, no logging: the text and the query never
 * leave the function.
 *
 * - The query is literal text, never a pattern, so there is no regular
 *   expression that could backtrack: the search is `indexOf` over the text.
 * - Matches do not overlap; each search starts after the previous match.
 * - With case off, each code point is lowercased on its own, and only when
 *   that keeps its UTF-16 length (`İ` stays `İ`), so offsets in the folded
 *   text are offsets in the text.
 * - With diacritics ignored (ED-POB-05), "č", "ć" and "c" are one letter, and
 *   so are "đ" and "d" (never "dj"). Combining marks may change the length, so
 *   each folded unit remembers the range of the text it came from.
 * - A query that cannot be typed or stored (a lone surrogate, NUL, a control
 *   or line separator, more than `MAX_SEARCH_TEXT_LENGTH` units) finds nothing.
 */

export const MAX_SEARCH_TEXT_LENGTH = 200;

/** With `wholeWord`, a match counts only when no letter, digit or "_" stands right before or after it. */
export type LiteralQuery = Readonly<{ text: string; matchCase: boolean; wholeWord?: boolean; ignoreDiacritics?: boolean }>;

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** Whether the code point ending just before `index` / starting at `index` is a word character. */
function wordBefore(text: string, index: number): boolean {
  if (index <= 0) return false;
  const low = text.charCodeAt(index - 1);
  const start = isLow(low) && index > 1 && isHigh(text.charCodeAt(index - 2)) ? index - 2 : index - 1;
  return WORD_CHAR.test(String.fromCodePoint(text.codePointAt(start)!));
}
function wordAt(text: string, index: number): boolean {
  return index < text.length && WORD_CHAR.test(String.fromCodePoint(text.codePointAt(index)!));
}
export type TextRange = Readonly<{ from: number; to: number }>;

// With the `u` flag a valid pair is one code point outside the surrogate
// range, so the class matches only surrogates that stand alone.
const UNSEARCHABLE = /[\u0000-\u001F\u007F-\u009F\u2028\u2029\uD800-\uDFFF]/u;

/** Whether `text` can be a query or a replacement. The empty text can. */
export function isSearchableText(text: string): boolean {
  return text.length <= MAX_SEARCH_TEXT_LENGTH && !UNSEARCHABLE.test(text);
}

function fold(text: string): string {
  let folded = "";
  for (const char of text) {
    const lower = char.toLowerCase();
    folded += lower.length === char.length ? lower : char;
  }
  return folded;
}

/** The combining marks of Latin, Greek and Cyrillic letters; other scripts keep their marks. */
const DIACRITICS = /[\u0300-\u036f]/g;

/** `char` without its diacritics; "" for a combining mark that stands on its own. */
function bare(char: string): string {
  if (char === "đ") return "d";
  if (char === "Đ") return "D";
  return char.normalize("NFD").replace(DIACRITICS, "").normalize("NFC");
}

/** `text` folded without diacritics; unit `i` of the result came from `starts[i]` to `ends[i]` of `text`. */
function foldBare(text: string, matchCase: boolean) {
  let folded = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  for (const char of text) {
    const next = at + char.length;
    const base = bare(char);
    const out = matchCase ? base : fold(base);
    // A decomposed mark belongs to the letter before it, so a match on that letter covers it.
    if (out === "" && ends.length > 0) ends[ends.length - 1] = next;
    for (let i = 0; i < out.length; i += 1) {
      starts.push(at);
      ends.push(next);
    }
    folded += out;
    at = next;
  }
  return { text: folded, starts, ends };
}

const isHigh = (unit: number) => unit >= 0xd800 && unit <= 0xdbff;
const isLow = (unit: number) => unit >= 0xdc00 && unit <= 0xdfff;

/**
 * Non-overlapping matches of `query` in `text`, left to right, as UTF-16
 * offsets; at most `limit` of them. A match never cuts a surrogate pair.
 */
export function findLiteral(text: string, query: LiteralQuery, limit = Number.POSITIVE_INFINITY): TextRange[] {
  if (query.text === "" || !isSearchableText(query.text)) return [];
  const loose = query.ignoreDiacritics === true ? foldBare(text, query.matchCase) : null;
  const haystack = loose ? loose.text : query.matchCase ? text : fold(text);
  const needle = loose ? foldBare(query.text, query.matchCase).text : query.matchCase ? query.text : fold(query.text);
  // A query of combining marks alone folds to nothing.
  if (needle === "") return [];
  // Word boundaries are read without the marks, so a decomposed letter is not split from its word.
  const words = loose ? haystack : text;
  /** Whether `index` of the haystack stands inside one character of the text. */
  const splits = (index: number) =>
    loose
      ? index > 0 && index < haystack.length && loose.starts[index] === loose.starts[index - 1]
      : isLow(text.charCodeAt(index)) && index > 0 && isHigh(text.charCodeAt(index - 1));
  const found: TextRange[] = [];
  let at = haystack.indexOf(needle);
  while (at !== -1 && found.length < limit) {
    const to = at + needle.length;
    if (splits(at) || splits(to) || (query.wholeWord === true && (wordBefore(words, at) || wordAt(words, to)))) {
      at = haystack.indexOf(needle, at + 1);
      continue;
    }
    found.push(loose ? { from: loose.starts[at]!, to: loose.ends[to - 1]! } : { from: at, to });
    at = haystack.indexOf(needle, to);
  }
  return found;
}

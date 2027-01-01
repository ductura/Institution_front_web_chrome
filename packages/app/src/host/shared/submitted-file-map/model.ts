// R-94: where the paragraphs of the submitted revision stand in its PDF. The pure part. A PDF breaks a
// line, hyphenates and joins letters as it likes, so only letters and digits are compared, in the order of
// the document. A paragraph that cannot be placed is counted, never guessed.
import type { TextBlock } from "../provenance/marked-text";

export type Passage = { readonly id: string; readonly place: number; readonly text: string; readonly from: number; readonly to: number };
export type FileMap = { readonly passages: readonly Passage[]; readonly unplaced: number };

/** A citation, a page break or a header disturbs one window of a paragraph, not all of them. */
const WINDOW = 32;
const TRIES = 6;
/** A shorter paragraph can repeat anywhere, so it is looked for only between its placed neighbours. */
const DISTINCT = 24;

export const lettersOf = (text: string): string => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

type Span = { readonly start: number; readonly end: number };

function locate(book: string, letters: string, after: number): Span | null {
  let start = -1;
  let begin = 0;
  for (let n = 0; n < TRIES && start < 0; n += 1) {
    const piece = letters.slice(n * WINDOW, (n + 1) * WINDOW);
    if (n > 0 && piece.length < DISTINCT) break;
    start = book.indexOf(piece, after);
    begin = start - n * WINDOW;
  }
  if (start < 0) return null;
  // What the PDF adds (a citation, a page number) only moves the end further, and not without a limit: a paragraph
  // never swallows a later one that repeats its words.
  const reach = start + letters.length * 2 + WINDOW * 8;
  for (let n = 0; n < TRIES; n += 1) {
    const to = letters.length - n * WINDOW;
    const from = Math.max(0, to - WINDOW);
    if (n > 0 && to - from < DISTINCT) break;
    const found = book.slice(0, reach).indexOf(letters.slice(from, to), Math.max(start, begin + from - WINDOW));
    if (found >= 0) return { start, end: found + to - from };
  }
  return { start, end: start + 1 };
}

export function mapFile(blocks: readonly TextBlock[], pages: readonly string[]): FileMap {
  const starts: number[] = [];
  let book = "";
  for (const page of pages) { starts.push(book.length); book += lettersOf(page); }
  const pageAt = (at: number): number => {
    let page = starts.length;
    while (page > 1 && starts[page - 1]! > at) page -= 1;
    return page;
  };
  const wanted = blocks.flatMap((block, index) => {
    const letters = lettersOf(block.text);
    // A heading also stands in the table of contents, so it is not a paragraph of the map.
    return block.heading || letters === "" ? [] : [{ block, place: index + 1, letters }];
  });
  const spans: (Span | null)[] = [];
  let after = 0;
  for (const { letters } of wanted) {
    const span = letters.length < DISTINCT ? null : locate(book, letters, after);
    spans.push(span);
    if (span) after = span.end;
  }
  after = 0;
  wanted.forEach(({ letters }, index) => {
    if (letters.length < DISTINCT) {
      const before = spans.slice(index + 1).find((span) => span !== null)?.start ?? book.length;
      const start = book.slice(0, before).indexOf(letters, after);
      // With a second match between its neighbours it stays unplaced.
      if (start >= 0 && book.slice(0, before).indexOf(letters, start + 1) < 0) spans[index] = { start, end: start + letters.length };
    }
    after = spans[index]?.end ?? after;
  });
  const passages = wanted.flatMap(({ block, place }, index): Passage[] => {
    const span = spans[index];
    return span ? [{ id: block.id, place, text: block.text, from: pageAt(span.start), to: pageAt(span.end - 1) }] : [];
  });
  return { passages, unplaced: wanted.length - passages.length };
}

export const passagesOn = (map: FileMap, page: number): readonly Passage[] => map.passages.filter((p) => p.from <= page && page <= p.to);

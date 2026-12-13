/** One paragraph (or line of the literature) of the submitted version that "Pronađi u radu" reads. */
export type SearchBlock = {
  readonly id: string;
  /** The name of the chapter or section the block is in. */
  readonly title: string;
  readonly text: string;
};

/** A place in a block: `start` and `end` are positions in its text, `quote` is what stands there. */
export type SearchHit = {
  readonly block: string;
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly quote: string;
};

/** As many results as the list shows; a word that stands everywhere does not freeze the page. */
export const MAX_HITS = 150;
/** Characters of the text shown before and after a hit. */
export const BEFORE = 45;
export const AFTER = 55;

/**
 * Finds every place of `query` in the blocks, in the order of the work, ignoring case (Croatian rules). The
 * query is trimmed. A text whose lower case is not as long as the text itself (rare marks) is read in its own
 * case, so a position never points at the wrong letters.
 */
export function findAll(blocks: readonly SearchBlock[], query: string, max: number = MAX_HITS): SearchHit[] {
  const needle = query.trim().toLocaleLowerCase("hr");
  const hits: SearchHit[] = [];
  if (needle === "") return hits;
  for (const block of blocks) {
    const folded = block.text.toLocaleLowerCase("hr");
    const hay = folded.length === block.text.length ? folded : block.text;
    const word = folded.length === block.text.length ? needle : query.trim();
    let at = hay.indexOf(word);
    while (at >= 0 && hits.length < max) {
      const end = at + word.length;
      hits.push({ block: block.id, title: block.title, start: at, end, quote: block.text.slice(at, end) });
      at = hay.indexOf(word, end);
    }
    if (hits.length >= max) break;
  }
  return hits;
}

/** The text around a hit, for the result row. */
export function around(text: string, hit: SearchHit): { before: string; quote: string; after: string } {
  return { before: text.slice(Math.max(0, hit.start - BEFORE), hit.start), quote: hit.quote, after: text.slice(hit.end, hit.end + AFTER) };
}

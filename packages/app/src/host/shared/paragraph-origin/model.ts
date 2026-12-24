// NAST-POVIJEST-NASTANKA (small first step): per paragraph, which part of its characters came in by pasting, which
// part the editor took in without a confirmed source, and which part no recorded range covers ("bez zapisa o načinu
// unosa", as the map names it; shown as such and never read as "no paste": PRODUCT §5 rule 3). The pure part, over the marked text the provenance map
// already reads (work.origin-segments.get over work.version.get of the same revision). No network call here.
//
// Bounds: typed text is never counted and never given a share (D-127); assistant and file import stay on the map and
// in the composition, not here. The rows keep document order: never sorted, ranked or coloured by size (D-317: a fact,
// not a verdict). Only a paragraph that the record covers whole and that has neither is left out, and it is counted.
// The student sees the same rows of their own work from this same function (PRODUCT §5 rule 5).
import type { MarkedBlock, MarkedText } from "../provenance/marked-text";
import type { MarkKind } from "../provenance/origin";

/** The two counted ways of input: a paste (source known or not) and input without typing whose source was not confirmed. */
export type CountedWay = "pasted" | "unknown";

const WAY: Partial<Record<MarkKind, CountedWay>> = {
  pasted_known: "pasted",
  pasted_unknown: "pasted",
  unknown_input: "unknown",
};

export type Share = { readonly characters: number; readonly percent: number };

export type ParagraphRow = {
  /** Position of the block in the text, from 1, as "N. odlomak" on the map. */
  readonly place: number;
  /** The first words of the paragraph, so the teacher finds it in the text. */
  readonly opening: string;
  /** Characters of the paragraph in code points, as the ranges count them. */
  readonly characters: number;
  readonly pasted: Share;
  readonly unknown: Share;
  /** Characters that no recorded range covers (the map's `kind: null`): not a way of input and not a break in the record. */
  readonly unrecorded: Share;
};

export type ParagraphOrigin = {
  readonly revision: number;
  /** Paragraphs with pasted or unknown input or with unrecorded text, in document order. */
  readonly rows: readonly ParagraphRow[];
  /** Paragraphs the record covers whole, with neither pasted nor unknown input: counted, not listed. */
  readonly others: number;
  /** Ranges the map could not place in the text (said apart, never guessed). */
  readonly skipped: number;
};

export const OPENING_POINTS = 48;

const pointsOf = (text: string): number => Array.from(text).length;

/**
 * Whole percent of `part` in `whole`. A share above zero that rounds to 0 stays 0 here and is said as "less than 1 %";
 * a share below the whole never reads 100 % (it stops at 99), so 100 % always means the whole paragraph.
 */
export function shareOf(part: number, whole: number): Share {
  if (!Number.isSafeInteger(part) || !Number.isSafeInteger(whole) || part <= 0 || whole <= 0) return { characters: 0, percent: 0 };
  const characters = Math.min(part, whole);
  const percent = Math.floor((characters * 100) / whole + 0.5);
  return { characters, percent: characters < whole ? Math.min(percent, 99) : 100 };
}

/** The paragraph's first words, cut at a whole word within OPENING_POINTS code points; "…" when cut. */
export function openingOf(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const points = Array.from(clean);
  if (points.length <= OPENING_POINTS) return clean;
  const cut = points.slice(0, OPENING_POINTS).join("");
  const space = cut.lastIndexOf(" ");
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function rowOf(block: MarkedBlock, place: number): ParagraphRow | null {
  const tally: Record<CountedWay | "unrecorded", number> = { pasted: 0, unknown: 0, unrecorded: 0 };
  let characters = 0;
  for (const run of block.runs) {
    const n = pointsOf(run.text);
    characters += n;
    const way = run.kind === null ? "unrecorded" : WAY[run.kind];
    if (way !== undefined) tally[way] += n;
  }
  if (characters === 0) return null;
  const text = block.runs.map((run) => run.text).join("");
  return { place, opening: openingOf(text), characters, pasted: shareOf(tally.pasted, characters),
    unknown: shareOf(tally.unknown, characters), unrecorded: shareOf(tally.unrecorded, characters) };
}

/** The rows of the paragraphs (headings left out) of one marked revision. */
export function paragraphOrigin(text: MarkedText): ParagraphOrigin {
  const rows: ParagraphRow[] = [];
  let others = 0;
  text.blocks.forEach((block, index) => {
    if (block.heading) return;
    const row = rowOf(block, index + 1);
    if (row === null) return;
    if (row.pasted.characters > 0 || row.unknown.characters > 0 || row.unrecorded.characters > 0) rows.push(row);
    else others += 1;
  });
  return { revision: text.revision, rows, others, skipped: text.skipped };
}

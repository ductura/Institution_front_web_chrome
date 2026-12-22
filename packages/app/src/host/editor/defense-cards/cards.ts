// LM-D12-WEB: the cards for preparing the oral defence. Two kinds, both read from the text alone, in the browser:
// one card per heading (the question the existing "Priprema za obranu" list asks, plus the numbers of that part) and
// one per quantity the work gives with different values. The numbers and the conflicts are Lekta's (D12); nothing
// here scores, blocks or judges. No interface yet.
import { promptFor } from "../assistant-chat/defense-prompts";
import { runAdvice, type AdviceBlock } from "../lekta-core/advice";
import { NUMBER_UNIT_RE } from "./lekta-numbers.mjs";

/** A number with its unit, as written, and the first block of the part that has it. */
export type DefenseNumber = { readonly value: string; readonly unit: string; readonly block: number };

export type ChapterCard = {
  readonly kind: "chapter";
  /** Index of the heading in the input. */
  readonly block: number;
  readonly title: string;
  readonly question: string;
  /** Numbers between this heading and the next one, each once, in reading order. */
  readonly numbers: readonly DefenseNumber[];
};

export type ConflictCard = {
  readonly kind: "conflict";
  /** Lekta's note: the quantity, its unit and the differing values. */
  readonly note: string;
  readonly places: readonly { readonly block: number; readonly excerpt: string }[];
};

export type DefenseCard = ChapterCard | ConflictCard;

// The headings that open the reference list; the same names as ../lekta-core/advice.ts reads.
const LIST_HEADINGS = new Set(["literatura", "popis literature", "izvori", "bibliografija", "references", "bibliography"]);
const headingKey = (text: string) => text.toLocaleLowerCase("hr").replace(/^[\d.\s]+/u, "").replace(/[.:]+$/u, "").trim();

function numbersOf(blocks: readonly AdviceBlock[], from: number, to: number): DefenseNumber[] {
  const found = new Map<string, DefenseNumber>();
  for (let block = from; block < to; block += 1) {
    // A copy of the pattern: the shared one keeps its position between reads.
    for (const [, value, unit] of blocks[block]!.text.matchAll(new RegExp(NUMBER_UNIT_RE))) {
      const key = `${value} ${unit}`;
      if (!found.has(key)) found.set(key, { value: value!, unit: unit!, block });
    }
  }
  return [...found.values()];
}

function chapterCards(blocks: readonly AdviceBlock[]): ChapterCard[] {
  const heads = blocks.flatMap((b, i) => (b.kind === "heading" && b.text.trim() !== "" ? [i] : []));
  // Page numbers and volumes in the reference list are not numbers of the work.
  const list = heads.findLast((i) => LIST_HEADINGS.has(headingKey(blocks[i]!.text))) ?? blocks.length;
  return heads.map((block, n) => {
    const title = blocks[block]!.text.trim();
    const end = Math.min(heads[n + 1] ?? blocks.length, list);
    return { kind: "chapter", block, title, question: promptFor(title), numbers: numbersOf(blocks, block + 1, end) };
  });
}

function conflictCards(blocks: readonly AdviceBlock[]): ConflictCard[] {
  const byNote = new Map<string, { block: number; excerpt: string }[]>();
  // The year is read only by the citation advice, which is not asked for here.
  for (const hit of runAdvice(blocks, new Set(["numcons"]), 0)) {
    const places = byNote.get(hit.note) ?? [];
    places.push({ block: hit.block, excerpt: hit.excerpt });
    byNote.set(hit.note, places);
  }
  return [...byNote].map(([note, places]) => ({ kind: "conflict", note, places }));
}

/** The conflicts first (they are what to settle before the defence), then the headings in reading order. */
export function defenseCards(blocks: readonly AdviceBlock[]): DefenseCard[] {
  return [...conflictCards(blocks), ...chapterCards(blocks)];
}

// WEB-LEKTA-SAVJETI (c.7625622222 t. 3): Lekta's advice checks over the editor's text, for the Pregled list.
// Three of Lekta's checks are read here, unchanged: grammar-hr (language and style), numeric-consistency (the same
// quantity with different values) and submission-lint (quoting, links and the reference list). All of it is advice
// (D-222): nothing blocks a submission, no AI, nothing leaves the browser.
//
// Not repeated here, because Pregled or Sitnice already show it: typo-lint (spaces and punctuation are Sitnice), a
// heading ending in a full stop (Pregled `str`), and the numbering and mentions of tables and figures (Lekta core
// `elements` and Pregled `ref`).
import { analyzeNumericConsistency, grammarLint, submissionLint } from "./lekta-advice.mjs";
import { referencesHeading } from "./references-heading";

export type AdviceKind = "lang" | "numcons" | "cite";

/** One block of the text as the advice reads it; `level` only on headings. */
export type AdviceBlock = { readonly kind: "heading" | "paragraph" | "quote" | "list" | "other"; readonly text: string; readonly level?: number };

/** One piece of advice: the block it is in (index into the input), the words it is about and what to look at. */
export type AdviceHit = { readonly kind: AdviceKind; readonly block: number; readonly excerpt: string; readonly note: string };

const SKIPPED_SUBMISSION_KINDS = new Set([
  "naslov-zavrsava-tockom", // Pregled `str`: "Naslov završava točkom ili dvotočkom."
  "element-bez-reference-u-tekstu", // Lekta core `elements`
  "nedosljedno-numeriranje-elemenata", // Lekta core `elements`
]);

const YEAR = /\b(1[5-9]\d\d|20\d\d)[a-z]?\b/u;

// ED-POB-18 (D-9): grammar reads each paragraph on its own, so only the changed ones are read again (the checks
// worker lives as long as the tab); Lekta's check stays unchanged. The other two compare paragraphs with each other
// and read the whole text. The cache is written here: the worker takes no imports but Lekta's checks.

function finish<T>(steps: Generator<void, T>): T {
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

type Placed = { readonly paragraphIndex: number };

/**
 * `lint` with its answers kept per paragraph text. Only for a check whose findings in a paragraph depend on that
 * paragraph alone, listed in paragraph order. Only the texts of the last run are kept, so the cache never outgrows
 * the work.
 */
export function byChangedParagraph<H extends Placed>(lint: (paragraphs: string[]) => readonly H[]): (paragraphs: readonly string[]) => H[] {
  const steps = paragraphSteps(lint);
  return (paragraphs) => finish(steps(paragraphs));
}

function paragraphSteps<H extends Placed>(lint: (paragraphs: string[]) => readonly H[]) {
  let kept = new Map<string, readonly H[]>();
  return function* (paragraphs: readonly string[]): Generator<void, H[]> {
    const next = new Map<string, readonly H[]>();
    const changed: string[] = [];
    for (const text of paragraphs) {
      if (next.has(text)) continue;
      const known = kept.get(text);
      if (!known) changed.push(text);
      next.set(text, known ?? []);
    }
    // A cancelled run must not publish the empty entries for batches it never checked.
    const batchSize = 32;
    for (let start = 0; start < changed.length; start += batchSize) {
      if (start > 0) yield;
      const batch = changed.slice(start, start + batchSize);
      const found = batch.map((): H[] => []);
      for (const hit of lint(batch)) found[hit.paragraphIndex]?.push(hit);
      batch.forEach((text, i) => next.set(text, found[i]!));
    }
    kept = next;
    return paragraphs.flatMap((text, paragraphIndex) => next.get(text)!.map((hit) => ({ ...hit, paragraphIndex })));
  };
}

const changedGrammar = paragraphSteps(grammarLint);

function* grammar(blocks: readonly AdviceBlock[], text: readonly number[]): Generator<void, AdviceHit[]> {
  const hits = yield* changedGrammar(text.map((i) => blocks[i]!.text));
  return hits
    .map((f) => ({ kind: "lang" as const, block: text[f.paragraphIndex]!, excerpt: f.excerpt, note: f.suggestion }));
}

function numbers(blocks: readonly AdviceBlock[], body: readonly number[]): AdviceHit[] {
  const out: AdviceHit[] = [];
  const { conflicts } = analyzeNumericConsistency({ paragraphs: body.map((i) => ({ index: i, text: blocks[i]!.text })) });
  // Lekta pairs one pair of numbers with every nearby noun ("13 okvira od čelika i stup visine 2 m" gives okvir, čelik
  // and stup). One block shows one note per unit and set of values; the first noun names it.
  const seen = new Set<string>();
  for (const c of conflicts) {
    const note = `${c.keyword}, ${c.unit}: ${c.values.join(" / ")}`;
    for (const o of c.occurrences) {
      const key = `${o.paragraphIndex}\u0000${c.unit}\u0000${c.values.join("\u0000")}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ kind: "numcons", block: o.paragraphIndex, excerpt: o.excerpt, note });
    }
  }
  return out;
}

// ED-NOV-09: how statistics and units are written, shown with the language advice (a note has no final period). A p-value or a correlation is judged by range only where the block
// speaks of a test or a correlation, because `p` and `r` mean other things too. Only unambiguous units: "m", "s" and
// "g" often mean something else.
const P_ZERO = /(?<![\p{L}\d_])p\s*=\s*0[.,]0+(?!\d)/u;
const P_VALUE = /(?<![\p{L}\d_])p\s*[=<>≤≥]\s*(\d+[.,]\d+)/u;
const R_VALUE = /(?<![\p{L}\d_])r\s*=\s*[-−]?\s*(\d+[.,]\d+)/u;
const TEST_CONTEXT = /značajn|signifikant|significan|χ|(?<!\p{L})[tF]\s*\(\s*\d/iu;
const CORRELATION_CONTEXT = /korelacij|correlat|pearson|spearman/iu;
const UNIT_NO_SPACE = /(?<![\p{L}\d.,/_-])(\d+(?:[.,]\d+)?)(kg|mg|km|cm|mm|ml|ms|kHz|MHz|GHz|Hz|°C)(?![\p{L}\d_-])/u;
const URL_TEXT = /(?:https?:\/\/|www\.)\S+/giu;

function notation(blocks: readonly AdviceBlock[], body: readonly number[]): AdviceHit[] {
  const out: AdviceHit[] = [];
  for (const block of body) {
    const text = blocks[block]!.text.replace(URL_TEXT, " ");
    const add = (excerpt: string, note: string): void => void out.push({ kind: "lang", block, excerpt, note });
    const zero = P_ZERO.exec(text);
    if (zero) add(zero[0], "p-vrijednost ne može biti nula. Uobičajen zapis je p < 0,001");
    const above = (m: RegExpExecArray | null): m is RegExpExecArray => m !== null && Number(m[1]!.replace(",", ".")) > 1;
    const pValue = TEST_CONTEXT.test(text) ? P_VALUE.exec(text) : null;
    if (above(pValue)) add(pValue[0], "p-vrijednost ne može biti veća od 1");
    const rValue = CORRELATION_CONTEXT.test(text) ? R_VALUE.exec(text) : null;
    if (above(rValue)) add(rValue[0], "Koeficijent korelacije ne može biti veći od 1");
    const unit = UNIT_NO_SPACE.exec(text);
    if (unit) add(unit[0], `Između broja i mjerne jedinice piše se razmak: ${unit[1]} ${unit[2]}`);
  }
  return out;
}

function citing(blocks: readonly AdviceBlock[], currentYear: number): AdviceHit[] {
  const start = referencesHeading(blocks);
  // Lekta counts paragraphs from 1; 0 means "not tied to a paragraph".
  const paragraphs = blocks.map((b, i) => ({ index: i + 1, text: b.text, headingLevel: b.kind === "heading" ? (b.level ?? 1) : null }));
  const references = start < 0 ? [] : blocks.map((b, i) => ({ b, i })).filter(({ b, i }) => i > start && b.kind !== "heading" && b.text.trim() !== "")
    .map(({ b, i }) => ({ text: b.text, author: "", year: YEAR.exec(b.text)?.[1] ?? "", p: i + 1 }));
  return submissionLint({ paragraphs, citations: [], references, referencesStart: start + 1, language: "hr", currentYear })
    .filter((f) => f.paragraphIndex > 0 && !SKIPPED_SUBMISSION_KINDS.has(f.kind))
    .map((f) => ({ kind: "cite" as const, block: f.paragraphIndex - 1, excerpt: f.excerpt, note: f.message }));
}

/** Every piece of advice for the enabled kinds, in block order. Pure; `currentYear` comes from the caller. */
export function runAdvice(blocks: readonly AdviceBlock[], kinds: ReadonlySet<AdviceKind>, currentYear: number): AdviceHit[] {
  return finish(adviceSteps(blocks, kinds, currentYear));
}

/** The worker may stop between grammar batches and before either whole-work check. */
export function* adviceSteps(blocks: readonly AdviceBlock[], kinds: ReadonlySet<AdviceKind>, currentYear: number): Generator<void, AdviceHit[]> {
  let out: AdviceHit[] = [];
  if (kinds.has("lang") || kinds.has("numcons")) {
    const start = referencesHeading(blocks);
    const body: number[] = [];
    for (let i = 0; i < (start < 0 ? blocks.length : start); i++) {
      const block = blocks[i]!;
      if (block.kind !== "heading" && block.text.trim() !== "") body.push(i);
    }
    if (kinds.has("lang")) out = [...(yield* grammar(blocks, body)), ...notation(blocks, body)];
    if (kinds.has("numcons")) {
      yield;
      out = out.concat(numbers(blocks, body));
    }
  }
  if (kinds.has("cite")) {
    yield;
    out = out.concat(citing(blocks, currentYear));
  }
  return out.filter((h) => blocks[h.block] !== undefined).sort((a, b) => a.block - b.block);
}

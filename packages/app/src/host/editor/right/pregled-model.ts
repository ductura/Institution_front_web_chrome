// WEB-2127: the Pregled group as data. Reads only the review model of the open
// document (src/components/editor/review/model.ts); nothing here changes the
// work or leaves the browser. Invented text only in the tests.
import { CITATION_MARK, wordCount, type ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { sentencesOf } from "../../../../../../src/components/editor/review/checks";

export type PregledScope = { readonly kind: "work" } | { readonly kind: "chapter"; readonly index: number };
export const WHOLE: PregledScope = { kind: "work" };

const CHAPTERS: PregledScope[] = [];
/**
 * PERF-5: one object per chapter, so the memos on `[doc, scope]` keep their
 * result across renders and the analyses wait for the text to rest.
 */
export function chapterScope(index: number): PregledScope {
  return (CHAPTERS[index] ??= { kind: "chapter", index });
}

export const LONG_FIRST_SENTENCE_WORDS = 35;
export const MAX_TERMS = 200;
export const MAX_TERM_LENGTH = 80;
export const MAX_DEFINITION_LENGTH = 500;
const FREQUENT_MIN_LETTERS = 5;
const FREQUENT_MIN_COUNT = 3;
const FREQUENT_SHOWN = 8;

/** Index of the chapter the block at `pos` belongs to, -1 before the first heading. */
export function chapterAt(doc: ReviewDoc, pos: number): number {
  let at = -1;
  for (const block of doc.blocks) { if (block.pos <= pos) at = block.chapter; else break; }
  return at;
}

/** Blocks [first, end) of the scope; a chapter runs with its subchapters. */
export function scopeRange(doc: ReviewDoc, scope: PregledScope): { first: number; end: number } {
  if (scope.kind === "work") return { first: 0, end: doc.blocks.length };
  const chapter = doc.chapters[scope.index];
  return chapter ? { first: chapter.block, end: chapter.end } : { first: 0, end: doc.blocks.length };
}

const clean = (text: string) => text.replaceAll(CITATION_MARK, "").replace(/\s+/g, " ").trim();

// ED-72 (prototip right.js firstLines, „Obrnuti nacrt”): what a paragraph shows under its first sentence.
export const SHOWN_SENTENCE_CHARS = 200;
export const NO_CITATIONS_WORDS = 60;
export const ONE_SENTENCE_WORDS = 12;
export const LONG_PARAGRAPH_WORDS = 250;

export type OutlineFlag = "noCitations" | "oneSentence" | "longParagraph";

export type OutlineRow = {
  readonly key: string;
  readonly chapter: string | null;
  readonly sentence: string;
  /** The sentence as listed: past 200 characters cut to 197 and "…". */
  readonly shown: string;
  readonly words: number;
  readonly long: boolean;
  /** Words and citations of the whole paragraph. */
  readonly paragraphWords: number;
  readonly citations: number;
  readonly flags: readonly OutlineFlag[];
  readonly pos: number;
};

/** The paragraph's own warnings, in the prototype's order. */
export function outlineFlags(paragraphWords: number, citations: number, sentences: number): OutlineFlag[] {
  const flags: OutlineFlag[] = [];
  if (citations === 0 && paragraphWords > NO_CITATIONS_WORDS) flags.push("noCitations");
  if (sentences <= 1 && paragraphWords > ONE_SENTENCE_WORDS) flags.push("oneSentence");
  if (paragraphWords > LONG_PARAGRAPH_WORDS) flags.push("longParagraph");
  return flags;
}

/** The first sentence of every paragraph in scope; a chapter title opens its rows. */
export function outlineRows(doc: ReviewDoc, scope: PregledScope): OutlineRow[] {
  const { first, end } = scopeRange(doc, scope);
  const rows: OutlineRow[] = [];
  for (const block of doc.blocks.slice(first, end)) {
    if (block.kind !== "paragraph") continue;
    const sentences = sentencesOf(block.text).filter((s) => clean(s) !== "");
    const sentence = clean(sentences[0] ?? "");
    if (sentence === "") continue;
    const chapter = doc.chapters[block.chapter];
    const words = wordCount(sentence);
    const paragraphWords = wordCount(clean(block.text));
    rows.push({
      key: `${block.pos}`, chapter: chapter ? `${chapter.number}. ${chapter.title}` : null,
      sentence,
      shown: sentence.length > SHOWN_SENTENCE_CHARS ? `${sentence.slice(0, SHOWN_SENTENCE_CHARS - 3)}…` : sentence,
      words, long: words > LONG_FIRST_SENTENCE_WORDS,
      paragraphWords, citations: block.citations,
      flags: outlineFlags(paragraphWords, block.citations, sentences.length),
      pos: block.pos,
    });
  }
  return rows;
}

/** What "Poslušaj" reads: the text of the paragraphs in scope, citations left out. */
export function listenText(doc: ReviewDoc, scope: PregledScope): string {
  const { first, end } = scopeRange(doc, scope);
  return doc.blocks.slice(first, end).filter((b) => b.kind === "paragraph" || b.kind === "heading" || b.kind === "quote")
    .map((b) => clean(b.text)).filter((t) => t !== "").join("\n");
}

const textInScope = (doc: ReviewDoc, scope: PregledScope) => {
  const { first, end } = scopeRange(doc, scope);
  return doc.blocks.slice(first, end).filter((b) => b.kind !== "heading").map((b) => b.text.replaceAll(CITATION_MARK, " ")).join("\n");
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Occurrences of a term as a whole word (case-insensitive; an abbreviation as written). */
export function termCount(text: string, term: string): number {
  const t = term.trim();
  if (t === "") return 0;
  const re = new RegExp(String.raw`(?<![\p{L}\p{N}])${escape(t)}(?![\p{L}\p{N}])`, /^[\p{Lu}\p{N}]{2,}$/u.test(t) ? "gu" : "giu");
  return (text.match(re) ?? []).length;
}

/**
 * ED-124 "Gdje se koristi" (prototype glossNext): the paragraph of the next use of a term in scope after
 * `from`, and from the first use again after the last; null when the term is not used in scope.
 */
export function nextTermPlace(doc: ReviewDoc, scope: PregledScope, term: string, from: number): number | null {
  const { first, end } = scopeRange(doc, scope);
  const places = doc.blocks.slice(first, end)
    .filter((b) => b.kind !== "heading" && termCount(b.text.replaceAll(CITATION_MARK, " "), term) > 0).map((b) => b.pos);
  return places.find((pos) => pos > from) ?? places[0] ?? null;
}

export function termCounts(doc: ReviewDoc, scope: PregledScope, terms: readonly string[]): Record<string, number> {
  const text = textInScope(doc, scope);
  return Object.fromEntries(terms.map((t) => [t, termCount(text, t)]));
}

const STOP = new Set(["koji", "koja", "koje", "kojih", "kojim", "tijekom", "unutar", "između", "također", "mogu", "može", "kako", "njihov", "njihova", "njegov", "svoje", "prema", "ovaj", "ovaj", "tijekom", "kroz", "jedan", "jedna", "samo", "nakon", "prije", "jesu", "bude", "budu", "treba"]);

/** The words most often used in scope: at least five letters, three times, not a stop word. */
export function frequentWords(doc: ReviewDoc, scope: PregledScope): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const m of textInScope(doc, scope).toLocaleLowerCase("hr").matchAll(/\p{L}+/gu)) {
    if (m[0].length < FREQUENT_MIN_LETTERS || STOP.has(m[0])) continue;
    counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= FREQUENT_MIN_COUNT).map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "hr")).slice(0, FREQUENT_SHOWN);
}

/** Abbreviations: two to six capitals (digits allowed after the first letter) written as a word. */
export function abbreviations(doc: ReviewDoc, scope: PregledScope): { abbreviation: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const m of textInScope(doc, scope).matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{Lu}\p{N}]{1,5}(?![\p{L}\p{N}])/gu)) {
    if (/^\d/u.test(m[0]) || /^[IVXLC]+$/u.test(m[0])) continue; // roman numerals are not abbreviations
    counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
  }
  return [...counts].map(([abbreviation, count]) => ({ abbreviation, count })).sort((a, b) => b.count - a.count || a.abbreviation.localeCompare(b.abbreviation, "hr"));
}

// The glossary is the student's own list, kept beside the work in this browser.
export type Term = { readonly term: string; readonly definition: string };
export type TermStorage = Pick<Storage, "getItem" | "setItem">;
export const termsKey = (workId: string) => `ductura.editor.glossary:${workId}`;

export function loadTerms(storage: TermStorage | null, workId: string): Term[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(termsKey(workId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((x): Term[] => {
      const o = x as { term?: unknown; definition?: unknown };
      return typeof o?.term === "string" && typeof o.definition === "string" && o.term.trim() !== ""
        ? [{ term: o.term.slice(0, MAX_TERM_LENGTH), definition: o.definition.slice(0, MAX_DEFINITION_LENGTH) }] : [];
    }).slice(0, MAX_TERMS);
  } catch { return []; }
}

export function saveTerms(storage: TermStorage | null, workId: string, terms: readonly Term[]): boolean {
  if (!storage) return false;
  try { storage.setItem(termsKey(workId), JSON.stringify(terms)); return true; } catch { return false; }
}

export type AddResult = { readonly ok: true; readonly terms: Term[] } | { readonly ok: false; readonly reason: "empty" | "duplicate" | "full" };

export function addTerm(terms: readonly Term[], term: string, definition: string): AddResult {
  const t = term.trim().slice(0, MAX_TERM_LENGTH);
  if (t === "") return { ok: false, reason: "empty" };
  if (terms.some((x) => x.term.toLocaleLowerCase("hr") === t.toLocaleLowerCase("hr"))) return { ok: false, reason: "duplicate" };
  if (terms.length >= MAX_TERMS) return { ok: false, reason: "full" };
  return { ok: true, terms: [...terms, { term: t, definition: definition.trim().slice(0, MAX_DEFINITION_LENGTH) }] };
}

export const removeTerm = (terms: readonly Term[], term: string): Term[] => terms.filter((x) => x.term !== term);

// ED-CIJELI plan step 7 (prototype right.js rpscope + review counters): what the scope holds, and where the whole
// work stands against the assignment's word range. Nothing is guessed: no range read, no verdict.
export type ScopeCounts = { readonly words: number; readonly characters: number; readonly citations: number };

export function scopeCounts(doc: ReviewDoc, scope: PregledScope): ScopeCounts {
  const { first, end } = scopeRange(doc, scope);
  let words = 0, characters = 0, citations = 0;
  for (const block of doc.blocks.slice(first, end)) {
    if (block.kind !== "paragraph") continue;
    const text = clean(block.text);
    words += wordCount(text);
    characters += text.length;
    citations += block.citations;
  }
  return { words, characters, citations };
}

// Words and characters per paragraph text. Each pass keeps only the texts it met, so the cache cannot outgrow the work;
// a keystroke changes one paragraph and the rest of the work is read from here instead of being cleaned and counted again.
let blockCache = new Map<string, { readonly words: number; readonly characters: number }>();

/** The counts of the scope and of the whole work in one pass over the blocks (same numbers as `scopeCounts` of each). */
export function scopeAndWholeCounts(doc: ReviewDoc, scope: PregledScope): { readonly scope: ScopeCounts; readonly whole: ScopeCounts } {
  const { first, end } = scopeRange(doc, scope);
  const seen = new Map<string, { readonly words: number; readonly characters: number }>();
  const total = { words: 0, characters: 0, citations: 0 };
  const inScope = { words: 0, characters: 0, citations: 0 };
  doc.blocks.forEach((block, index) => {
    if (block.kind !== "paragraph") return;
    let own = seen.get(block.text) ?? blockCache.get(block.text);
    if (!own) {
      const text = clean(block.text);
      own = { words: wordCount(text), characters: text.length };
    }
    seen.set(block.text, own);
    total.words += own.words; total.characters += own.characters; total.citations += block.citations;
    if (index >= first && index < end) { inScope.words += own.words; inScope.characters += own.characters; inScope.citations += block.citations; }
  });
  blockCache = seen;
  return { scope: scope.kind === "work" ? total : inScope, whole: total };
}

export type RangeStanding ="under" | "within" | "over";

/** Words against the range; null while neither limit is known. */
export function rangeStanding(words: number, range: { readonly min: number | null; readonly max: number | null } | null): RangeStanding | null {
  if (range === null || (range.min === null && range.max === null)) return null;
  if (range.min !== null && words < range.min) return "under";
  if (range.max !== null && words > range.max) return "over";
  return "within";
}

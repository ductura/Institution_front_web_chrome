/**
 * The text checks of the Pregled card (WEB-1102, E§3.5 review2 and E§3.4
 * advice and tools). Plain checks of the text in the browser, no AI, nothing
 * sent anywhere: the findings are made here from the open document and only
 * the list of enabled check ids comes from the server.
 *
 * Every finding is advice ("za pogledati") except `hole`, the marks the
 * student left for later ([?], [izvor]); the review itself blocks nothing.
 * Findings carry no index: the id is the kind, the block and the place in it,
 * and `key` (kind and the first 40 characters) is what "nije greška" keeps.
 */

import type { ReviewBlock, ReviewDoc } from "./model";
// PERF-12: not from ./model, which imports the editor; the checks also run in a worker.
import { CITATION_MARK, wordCount } from "./words";
import { adviceSteps, type AdviceBlock, type AdviceKind } from "../../../../packages/app/src/host/editor/lekta-core/advice";

// ED-CIJELI D60: claim, term, abbr and trans are the prototype's review2 kinds that were missing.
export const CHECK_IDS = ["hole", "num", "claim", "long", "colloq", "absolute", "first", "passive", "term", "abbr", "trans", "short", "fix", "ref", "str",
  "lang", "numcons", "cite",
  "a11y"] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/**
 * WEB-LEKTA-SAVJETI: Lekta's advice (language and style, the same quantity with different values, quoting and the
 * reference list). Informative only: they run when a list names them, never by default, so Proba predaje, Upute and
 * the number tools keep their own checks. Pregled names them with `withAdvice`.
 */
export const ADVICE_IDS: readonly (CheckId & AdviceKind)[] = ["lang", "numcons", "cite"];
/** What only Pregled adds to the institution's list: Lekta's advice and the accessibility checks (ED-NOV-01). */
const PREGLED_ONLY: readonly CheckId[] = [...ADVICE_IDS, "a11y"];
const isPregledOnly = (id: string): boolean => (PREGLED_ONLY as readonly string[]).includes(id);

/**
 * The list Pregled runs: the server's list with Lekta's advice added. For now the advice is always on, until
 * LEKTA-SAVJETI-POPIS-SRV lets a faculty switch it off; the student can still switch a kind off in the list.
 * A list read as empty (the institution switched every check off) stays empty; no list read means all of them.
 */
export function withAdvice(enabled: readonly string[] | null): readonly string[] {
  if (enabled === null) return CHECK_IDS;
  if (enabled.length === 0) return enabled;
  return [...enabled.filter((id) => !isPregledOnly(id)), ...PREGLED_ONLY];
}

export type Finding = {
  readonly id: string;
  readonly kind: CheckId;
  /** Advice, except a mark left for later. */
  readonly severity: "required" | "advisory";
  /** The block the finding is in; where to jump. */
  readonly block: number;
  readonly blockId: string | null;
  readonly pos: number;
  readonly chapter: number;
  /** The words of the text the finding is about, shortened. */
  readonly excerpt: string;
  /** Offset of an exact match within the review block, including citation marks. */
  readonly offset?: number;
  /** What exactly was found (a number, a word, a count); empty when the kind says it all. */
  readonly note: string;
  /** Kind and the first 40 characters of the excerpt: what "nije greška" remembers. */
  readonly key: string;
};

/** The ids this build knows from the ones the server sent, in the server's order. */
export function knownCheckIds(ids: readonly string[]): CheckId[] {
  return ids.filter((id): id is CheckId => (CHECK_IDS as readonly string[]).includes(id));
}

const L = String.raw`\p{L}`;
const word = (alternatives: string) => new RegExp(String.raw`(?<!${L})(?:${alternatives})(?!${L})`, "giu");

const LONG_SENTENCE_WORDS = 40;
const SHORT_PARAGRAPH_WORDS = 15;
const PASSIVE_RUN = 3;

const HOLE = /\[(?:\?|izvor|provjeri|broj|stranica|citat)[^\]]{0,40}\]/giu;
const COLLOQUIAL = word("super|kul|fora|ludo|tipa|nekako|onako|svašta|uglavnom|znači|i slično|i tako dalje");
const ABSOLUTE = word("uvijek|nikada|nikad|nitko|nepobitno|nedvojbeno|apsolutno|očito|bez iznimke|svaki put");
const FIRST_PERSON = word("ja|mi|moj|moja|moje|moju|moji|naš|naša|naše|našu|smatram|mislim|vjerujem|držim");
const PASSIVE = new RegExp(String.raw`(?<!${L})(?:je|su|bio|bila|bilo|bili|bude|budu)\s+${L}{3,}[nt][aeio]?(?!${L})`, "iu");
const NUMBER = new RegExp(
  String.raw`\d+(?:[.,]\d+)?\s*(?:%|posto|eura?|EUR|€|kn|kuna|milijun|milijard|tisuć)|\d{1,3}(?:[.  ]\d{3})+|\d+\s+(?:stanovnik|radnik|zaposlen|ljudi|osob|ispitanik|student)`,
  "iu",
);
const CHAPTER_REF = /poglavlj[a-zčćžšđ]*\s+(\d+(?:\.\d+)*)/giu;
const NEXT_REF = /u\s+(?:sljedeć|idu[ćc])[a-zčćžšđ]*\s+poglavlj/iu;
const PREV_REF = /u\s+(?:prethodn|prošl)[a-zčćžšđ]*\s+poglavlj/iu;

// ED-CIJELI D60: a sentence that leans on "research shows" and the like needs a source.
const CLAIM_CUE = word("istraživanja pokazuju|istraživanja su pokazala|prema istraživanjima|poznato je da|dokazano je da|stručnjaci|statistike pokazuju|većina ljudi|većina studenata|mnogi autori|znanstvenici");
// A quoted term with no definition cue next to it.
const QUOTED_TERM = /„([^”]{3,40})”/gu;
const DEFINES = /\b(?:tj\.|to jest|odnosno|naziva se|nazivamo|definira se|označava|pod pojmom|što znači)\b/iu;
// An abbreviation of 2 to 6 capitals; the common ones need no expansion.
const ABBREVIATION = new RegExp(String.raw`(?<!${L})([A-ZČĆŽŠĐ]{2,6})(?!${L})`, "gu");
const KNOWN_ABBREVIATIONS = new Set(["EU", "SAD", "RH", "HR", "UN", "TV", "PDF", "OIB", "APA", "PC", "DNK", "CV", "OK", "IT", "AI"]);
const TRANSITION_START = /^(?:također|nadalje|osim toga|stoga|dakle|međutim|no|ali|naime|s druge strane|u tom|zatim|nakon toga|prema tome|isto tako|slično|tako|u nastavku|kao što)\b/iu;
const SHORT_TRANSITION_WORDS = 15;
// Tables and figures are mentioned in the text; their captions are not part of the review model.
const FIGURE_REF = /(?<!\p{L})(tablic[a-zčćžšđ]*|slik[a-zčćžšđ]*|grafikon[a-zčćžšđ]*)\s+(\d+)(?!\d)/giu;
const figureKind = (label: string) => (label.toLowerCase().startsWith("tablic") ? "table" : label.toLowerCase().startsWith("slik") ? "figure" : "chart");

/** Sentences of a text, without trimming marks; empty ones dropped. */
export function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.!?…])\s+(?=[A-ZČĆŽŠĐ„"(\d[])/u).map((s) => s.trim()).filter((s) => s !== "");
}

const shorten = (text: string, max = 80) => {
  const flat = text.replaceAll(CITATION_MARK, "").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

type Hit = {
  readonly offset?: number; readonly excerpt: string; readonly note?: string;
  /** What "nije greška" remembers in place of the excerpt, where one place can have several findings with the same words. */
  readonly remember?: string;
};

const hasSource = (sentence: string, next: string | undefined) =>
  sentence.includes(CITATION_MARK) || /\([^()]*\d{4}[^()]*\)/u.test(sentence) || (next !== undefined && /^(?:isto|ibid)/iu.test(next));

function matches(text: string, pattern: RegExp): Hit[] {
  return [...text.matchAll(pattern)].map((m) => ({ excerpt: shorten(text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20)), note: m[0], offset: m.index }));
}

const BLOCK_CHECKS: Readonly<Partial<Record<CheckId, (block: ReviewBlock) => Hit[]>>> = {
  hole: (block) => matches(block.text, HOLE),
  num: (block) => {
    if (block.kind === "quote") return [];
    const sentences = sentencesOf(block.text);
    return sentences.flatMap((sentence, i) => {
      const found = NUMBER.exec(sentence);
      return found && !hasSource(sentence, sentences[i + 1]) ? [{ excerpt: shorten(sentence), note: found[0] }] : [];
    });
  },
  claim: (block) => {
    if (block.kind === "quote") return [];
    const sentences = sentencesOf(block.text);
    return sentences.flatMap((sentence, i) => {
      const found = CLAIM_CUE.exec(sentence);
      CLAIM_CUE.lastIndex = 0;
      return found && !hasSource(sentence, sentences[i + 1]) ? [{ excerpt: shorten(sentence), note: found[0] }] : [];
    });
  },
  term: (block) => {
    if (block.kind === "quote") return [];
    return sentencesOf(block.text).flatMap((sentence) => {
      if (DEFINES.test(sentence)) return [];
      const m = [...sentence.matchAll(QUOTED_TERM)][0];
      return m ? [{ excerpt: shorten(sentence), note: m[1]! }] : [];
    });
  },
  long: (block) => sentencesOf(block.text).filter((s) => wordCount(s) > LONG_SENTENCE_WORDS)
    .map((s) => ({ excerpt: shorten(s), note: String(wordCount(s)) })),
  colloq: (block) => (block.kind === "quote" ? [] : matches(block.text, COLLOQUIAL)),
  absolute: (block) => (block.kind === "quote" ? [] : matches(block.text, ABSOLUTE)),
  first: (block) => (block.kind === "quote" ? [] : matches(block.text, FIRST_PERSON)),
  passive: (block) => {
    const sentences = sentencesOf(block.text);
    const hits: Hit[] = [];
    let run = 0;
    sentences.forEach((sentence, i) => {
      run = PASSIVE.test(sentence) ? run + 1 : 0;
      if (run === PASSIVE_RUN) hits.push({ excerpt: shorten(sentences[i - PASSIVE_RUN + 1]!), note: String(PASSIVE_RUN) });
    });
    return hits;
  },
  short: (block) => block.kind === "paragraph" && block.text.trim() !== "" && wordCount(block.text) < SHORT_PARAGRAPH_WORDS
    ? [{ excerpt: shorten(block.text), note: String(wordCount(block.text)) }] : [],
  fix: (block) => {
    if (block.kind === "quote") return [];
    const t = block.text;
    const hits: Hit[] = [];
    const add = (pattern: RegExp, note: string) => { if (pattern.test(t)) hits.push({ excerpt: shorten(t), note }); };
    add(/(?<=\S) {2,}(?=\S)/u, "spaces");
    add(/ [,;:.!?](?!\.)/u, "before");
    add(/[,;:](?=\p{L})/u, "after");
    add(/"/u, "quotes");
    add(/,,|;;|(?<!\.)\.\.(?!\.)|!!|\?\?/u, "double");
    return hits;
  },
};

/**
 * ED-NOV-01: the level each skipping heading should have, one below the heading above it. Keyed by its block. A work
 * starts at its highest numbered level, as its numbering does (EDF-3): chapters written as level 2 skip nothing.
 */
function skippedLevels(headings: readonly { readonly block: number; readonly level: number; readonly number: string }[]): Map<number, number> {
  const out = new Map<number, number>();
  const highest = Math.min(...headings.filter((heading) => heading.number !== "").map((heading) => heading.level), 3);
  let above = highest - 1;
  for (const { block, level } of headings) {
    if (level > above + 1) out.set(block, above + 1);
    above = Math.max(highest - 1, Math.min(level, above + 1));
  }
  return out;
}

/** Chapter references and the structure of headings read the chapters, not one block. */
function documentChecks(doc: ReviewDoc, enabled: ReadonlySet<CheckId>): { kind: CheckId; block: number; hit: Hit }[] {
  const out: { kind: CheckId; block: number; hit: Hit }[] = [];
  const numbers = new Set(doc.chapters.map((chapter) => chapter.number));
  if (enabled.has("ref")) {
    doc.blocks.forEach((block, index) => {
      if (block.kind === "heading" || block.text === "") return;
      for (const m of block.text.matchAll(CHAPTER_REF)) {
        if (!numbers.has(m[1]!)) out.push({ kind: "ref", block: index, hit: { excerpt: shorten(m[0]), note: `missing:${m[1]}` } });
      }
      const last = block.chapter === doc.chapters.length - 1;
      const first = block.chapter <= 0;
      if (NEXT_REF.test(block.text) && last) out.push({ kind: "ref", block: index, hit: { excerpt: shorten(block.text), note: "last" } });
      if (PREV_REF.test(block.text) && first) out.push({ kind: "ref", block: index, hit: { excerpt: shorten(block.text), note: "first" } });
    });
  }
  if (enabled.has("ref")) {
    // ED-CIJELI D65: tables and figures are mentioned in order; "Tablica 3" before "Tablica 2" is flagged once.
    const seenNumbers = new Map<string, Set<number>>();
    doc.blocks.forEach((block, index) => {
      if (block.kind === "heading" || block.text === "") return;
      for (const m of block.text.matchAll(FIGURE_REF)) {
        const kind = figureKind(m[1]!);
        const n = Number(m[2]);
        const set = seenNumbers.get(kind) ?? new Set<number>();
        seenNumbers.set(kind, set);
        if (n > 1 && !set.has(n - 1) && !set.has(n)) out.push({ kind: "ref", block: index, hit: { excerpt: shorten(m[0]), note: `order:${kind}:${n}` } });
        set.add(n);
      }
    });
  }
  if (enabled.has("abbr")) {
    const expanded = new Set<string>();
    const reported = new Set<string>();
    doc.blocks.forEach((block, index) => {
      if (block.kind === "heading" || block.text === "") return;
      for (const m of block.text.matchAll(/\(([A-ZČĆŽŠĐ]{2,6})\)/gu)) expanded.add(m[1]!);
      for (const m of block.text.matchAll(ABBREVIATION)) {
        const abbr = m[1]!;
        // "Naziv (ABC)" or "ABC (naziv)" counts as the expansion.
        const after = block.text.slice(m.index + abbr.length, m.index + abbr.length + 3);
        if (KNOWN_ABBREVIATIONS.has(abbr) || expanded.has(abbr) || reported.has(abbr) || after.startsWith(" (")) { reported.add(abbr); continue; }
        reported.add(abbr);
        out.push({ kind: "abbr", block: index, hit: { excerpt: shorten(block.text.slice(Math.max(0, m.index - 20), m.index + abbr.length + 20)), note: abbr } });
      }
    });
  }
  if (enabled.has("trans")) {
    const stem = (w: string) => w.toLowerCase().slice(0, 5);
    const stems = (text: string) => new Set(text.split(/\s+/u).map((w) => w.replace(/[^\p{L}]/gu, "")).filter((w) => w.length > 5).map(stem));
    doc.blocks.forEach((block, index) => {
      const prev = doc.blocks[index - 1];
      if (block.kind !== "paragraph" || !prev || prev.kind !== "paragraph" || prev.chapter !== block.chapter) return;
      if (wordCount(block.text) < SHORT_TRANSITION_WORDS || wordCount(prev.text) < SHORT_TRANSITION_WORDS) return;
      if (TRANSITION_START.test(block.text.trim())) return;
      const before = stems(prev.text);
      if (![...stems(block.text)].some((s) => before.has(s))) out.push({ kind: "trans", block: index, hit: { excerpt: shorten(block.text) } });
    });
  }
  if (enabled.has("str")) {
    doc.chapters.forEach((chapter) => {
      const own = doc.blocks.slice(chapter.block + 1, chapter.end);
      if (own.every((block) => wordCount(block.text) === 0)) {
        out.push({ kind: "str", block: chapter.block, hit: { excerpt: shorten(chapter.title), note: "empty" } });
      }
      const children = doc.chapters.filter((c) => c.block > chapter.block && c.block < chapter.end && c.level === chapter.level + 1);
      if (children.length === 1) out.push({ kind: "str", block: chapter.block, hit: { excerpt: shorten(chapter.title), note: "single" } });
      if (chapter.title.length > 90) out.push({ kind: "str", block: chapter.block, hit: { excerpt: shorten(chapter.title), note: "long" } });
      if (/[.:]$/u.test(chapter.title)) out.push({ kind: "str", block: chapter.block, hit: { excerpt: shorten(chapter.title), note: "punct" } });
    });
    // ED-CIJELI B41 (prototype runChecks): the top chapters should include an introduction and a conclusion, and a
    // chapter with text but no citation is named once (the introduction and the conclusion are exempt).
    if (doc.chapters.length > 0) {
      const topLevel = Math.min(...doc.chapters.map((c) => c.level));
      const tops = doc.chapters.filter((c) => c.level === topLevel);
      const first = doc.chapters[0]!;
      if (!tops.some((c) => /uvod/iu.test(c.title))) out.push({ kind: "str", block: first.block, hit: { excerpt: shorten(first.title), note: "noIntro" } });
      if (!tops.some((c) => /zaklju/iu.test(c.title))) out.push({ kind: "str", block: first.block, hit: { excerpt: shorten(first.title), note: "noConclusion" } });
      for (const chapter of tops) {
        if (/uvod|zaklju/iu.test(chapter.title)) continue;
        const own = doc.blocks.slice(chapter.block + 1, chapter.end);
        if (own.some((b) => wordCount(b.text) > 0) && !own.some((b) => b.citations > 0)) {
          out.push({ kind: "str", block: chapter.block, hit: { excerpt: shorten(chapter.title), note: "noCite" } });
        }
      }
    }
  }
  if (enabled.has("a11y")) {
    const levels = skippedLevels(doc.chapters);
    doc.blocks.forEach((block, index) => {
      const level = levels.get(index);
      const note = level !== undefined ? `level:${level}` : block.a11y;
      if (!note) return;
      const title = block.figure?.title ?? "";
      const excerpt = shorten(block.text) || shorten(title) || (block.figure?.kind === "image" ? "Slika" : block.figure ? "Tablica" : "Formula");
      out.push({ kind: "a11y", block: index, hit: { excerpt, note, remember: `${note}:${block.id ?? block.pos}` } });
    });
  }
  return out;
}

/** ED-CIJELI B41: the task's word range, as the client reads it from the work's task. */
export type CheckOptions = {
  readonly wordRange?: { readonly min: number | null; readonly max: number | null } | null;
  /** The year "in the future" is measured from (Lekta's reference list check); the clock's year when left out. */
  readonly currentYear?: number;
  /** ED-POB-23: the most words the faculty profile allows in the abstract, per language. */
  abstractMax?: { readonly hr: number | null; readonly en: number | null } | null;
};

const ABSTRACT_RANGE = { min: 150, max: 300 } as const;
const KEYWORD_RANGE = { min: 3, max: 5 } as const;

/**
 * ED-CIJELI B41 (prototype runChecks): scope against the task, the abstract (150 to 300 words, the chapter
 * "Sažetak") and the keywords (3 to 5, a paragraph "Ključne riječi: a, b, c"; ED-POB-23: the Croatian and English lines carry the same
 * number), all read from the document itself.
 * A missing abstract or keywords line says nothing: the client cannot tell whether the work needs one.
 */
function structureChecks(doc: ReviewDoc, options: CheckOptions): { kind: CheckId; block: number; hit: Hit }[] {
  const out: { kind: CheckId; block: number; hit: Hit }[] = [];
  const first = doc.chapters[0]?.block ?? 0;
  const range = options.wordRange ?? null;
  if (range !== null && doc.blocks.length > 0) {
    const words = doc.blocks.reduce((sum, b) => sum + wordCount(b.text), 0);
    if (range.min !== null && words < range.min) out.push({ kind: "str", block: first, hit: { excerpt: String(words), note: `scopeUnder:${range.min - words}` } });
    if (range.max !== null && words > range.max) out.push({ kind: "str", block: first, hit: { excerpt: String(words), note: `scopeOver:${words - range.max}` } });
  }
  const abstract = doc.chapters.find((c) => /^(sažetak|abstract)$/iu.test(c.title.trim()));
  if (abstract) {
    // ED-POB-23: the faculty profile's own limit, in the language of the heading, replaces the default one.
    const own = options.abstractMax?.[/^abstract$/iu.test(abstract.title.trim()) ? "en" : "hr"] ?? null;
    const max = own ?? ABSTRACT_RANGE.max;
    // A profile that allows no more than the default minimum sets no minimum of ours on top of it.
    const min = max > ABSTRACT_RANGE.min ? ABSTRACT_RANGE.min : 0;
    const words = doc.blocks.slice(abstract.block + 1, abstract.end).reduce((sum, b) => sum + wordCount(b.text), 0);
    if (words > 0 && words < min) out.push({ kind: "str", block: abstract.block, hit: { excerpt: shorten(abstract.title), note: `${own === null ? "abstractShort" : "abstractUnder"}:${words}` } });
    if (words > max) out.push({ kind: "str", block: abstract.block, hit: { excerpt: shorten(abstract.title), note: own === null ? `abstractLong:${words}` : `abstractOver:${words}/${max}` } });
  }
  const keywordLines: { hr?: number; en?: { count: number; index: number } } = {};
  doc.blocks.forEach((block, index) => {
    // ED-CIJELI D65: a table or an image needs a title, the caption its number and the references come from.
    if (block.figure && !block.figure.titled) out.push({ kind: "str", block: index, hit: { excerpt: block.figure.kind === "table" ? "Tablica" : "Slika", note: `noCaption:${block.figure.kind}` } });
    // OC-343: a source line can be checked for presence, not for permission to use the picture.
    if (block.figure?.kind === "image" && !block.figure.sourced) {
      out.push({ kind: "str", block: index, hit: { excerpt: "Slika", note: "imageSource", remember: `img:${block.id ?? block.pos}` } });
    }
    if (block.figure?.kind === "image" && block.figure.sourced && block.figure.noRight) {
      out.push({ kind: "str", block: index, hit: { excerpt: "Slika", note: "imageRight", remember: `pravo:${block.id ?? block.pos}` } });
    }
    // IDE-R11: only a table; rows of unequal width cannot be written (document schema §5.1), so the columns need no check.
    if (block.figure?.kind === "table") {
      const { title = "", sourced, empty = 0 } = block.figure;
      const excerpt = shorten(title) || "Tablica";
      if (!sourced) out.push({ kind: "str", block: index, hit: { excerpt, note: "noSource", remember: `izvor:${title}` } });
      if (empty > 0) out.push({ kind: "str", block: index, hit: { excerpt, note: `emptyCells:${empty}`, remember: `prazno:${title}` } });
    }
    const m = /^\s*(ključne riječi|keywords)\s*:\s*(.+)$/iu.exec(block.text);
    if (!m) return;
    const count = m[2]!.split(/[,;]/u).map((s) => s.trim()).filter((s) => s !== "").length;
    if (count < KEYWORD_RANGE.min || count > KEYWORD_RANGE.max) out.push({ kind: "str", block: index, hit: { excerpt: shorten(block.text), note: `keywords:${count}` } });
    if (m[1]!.toLowerCase() === "keywords") keywordLines.en ??= { count, index };
    else keywordLines.hr ??= count;
  });
  const { hr, en } = keywordLines;
  if (hr !== undefined && en !== undefined && hr !== en.count) {
    out.push({ kind: "str", block: en.index, hit: { excerpt: shorten(doc.blocks[en.index]!.text), note: `keywordPair:${hr}/${en.count}`, remember: "keywords:pair" } });
  }
  return out;
}

/**
 * Every finding of the document for the enabled checks, in document order.
 * `enabled` is the list the server sent; unknown ids are dropped, and `null`
 * (no list yet or none readable) runs every check this build has.
 */
export function runChecks(doc: ReviewDoc, enabled: readonly string[] | null, options: CheckOptions = {}): Finding[] {
  const steps = checkSteps(doc, enabled, options);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

/** The worker can pause between batches. Synchronous readers, including submission, drain the same steps. */
export function* checkSteps(doc: ReviewDoc, enabled: readonly string[] | null, options: CheckOptions): Generator<void, Finding[]> {
  const kinds = new Set<CheckId>(enabled === null ? CHECK_IDS.filter((id) => !isPregledOnly(id)) : knownCheckIds(enabled));
  const raw: { kind: CheckId; block: number; hit: Hit }[] = [];
  for (let index = 0; index < doc.blocks.length; index++) {
    if (index > 0 && index % 16 === 0) yield;
    const block = doc.blocks[index]!;
    if (block.text === "") continue;
    for (const kind of CHECK_IDS) {
      const check = BLOCK_CHECKS[kind];
      if (!check || !kinds.has(kind)) continue;
      // The headings are read by `str` and `ref` only; the sentence checks are for the text.
      if (block.kind === "heading") continue;
      for (const hit of check(block)) raw.push({ kind, block: index, hit });
    }
  }
  yield;
  raw.push(...documentChecks(doc, kinds));
  if (kinds.has("str")) raw.push(...structureChecks(doc, options));
  yield;
  const advice = new Set<AdviceKind>(ADVICE_IDS.filter((k) => kinds.has(k)));
  if (advice.size > 0) {
    const adviceBlocks: AdviceBlock[] = [];
    for (const b of doc.blocks) {
      adviceBlocks.push({ kind: b.kind, text: b.text.replaceAll(CITATION_MARK, " "), level: b.level });
      if (adviceBlocks.length % 16 === 0) yield;
    }
    const hits = yield* adviceSteps(adviceBlocks, advice, options.currentYear ?? new Date().getFullYear());
    for (const h of hits) raw.push({ kind: h.kind, block: h.block, hit: { excerpt: h.excerpt, note: h.note } });
    yield;
  }
  raw.sort((a, b) => a.block - b.block || CHECK_IDS.indexOf(a.kind) - CHECK_IDS.indexOf(b.kind));

  const seen = new Map<string, number>();
  return raw.map(({ kind, block: index, hit }) => {
    const block = doc.blocks[index]!;
    const base = `${kind}:${block.id ?? `p${block.pos}`}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return {
      id: `${base}:${n}`, kind, severity: kind === "hole" ? "required" : "advisory", block: index, blockId: block.id,
      ...(hit.offset !== undefined ? { offset: hit.offset } : {}),
      pos: block.pos, chapter: block.chapter, excerpt: hit.excerpt, note: hit.note ?? "", key: `${kind}|${(hit.remember ?? hit.excerpt).slice(0, 40)}`,
    };
  });
}

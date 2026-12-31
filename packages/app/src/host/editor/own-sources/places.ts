/**
 * ED-POB-168: where the same words stand in the work and in a source. Lekta decides which paragraphs match
 * (source-overlap.ts); it names only the file and eight words of it, so the exact places are looked up here with the
 * same reading of words. Nothing is sent or kept.
 */
import type { WorkText } from "./work-text";

/** A page of a PDF or a paragraph of a text file, numbered from 1. */
export type SourcePart = { readonly n: number; readonly text: string };
export type SourceText = { readonly key: string; readonly name: string; readonly unit: "page" | "paragraph"; readonly parts: readonly SourcePart[] };

export type Match = {
  /** Index of the paragraph in the work and the offsets of the text in it. */
  readonly block: number; readonly from: number; readonly to: number; readonly words: number;
  readonly source: number; readonly part: number;
  readonly before: string; readonly text: string; readonly after: string;
};

/** Lekta's default run of words (`n` in source-overlap.ts). */
export const RUN = 8;
const AROUND = 60;
const SEP = "\u0001";

type Word = { readonly w: string; readonly from: number; readonly to: number };
/** The words as Lekta's wordsOf reads them (letters only, lower case), with their places; one unit stays one unit. */
function wordsAt(text: string): Word[] {
  const lower = text.replace(/[^a-zčćžšđ\s]/g, (c) => { const l = c.toLowerCase(); return l.length === c.length ? l : c; });
  return Array.from(lower.matchAll(/[a-zčćžšđ]+/g), (m) => ({ w: m[0], from: m.index, to: m.index + m[0].length }));
}

const QUOTED = /[„“”"»«][^„“”"»«]{3,}[“”"»«]/g;
type WorkWord = Word & { readonly block: number; readonly run: number };
/** The words outside quotation marks; `run` changes at a paragraph and at a quote, and a match never crosses it. */
function workWords(texts: readonly WorkText[], blocks: ReadonlySet<number>): WorkWord[] {
  const out: WorkWord[] = [];
  let run = 0;
  for (const block of blocks) {
    const text = texts[block]?.text ?? "";
    const quotes = Array.from(text.matchAll(QUOTED), (m) => ({ from: m.index, to: m.index + m[0].length }));
    let q = 0;
    run += 1;
    for (const word of wordsAt(text)) {
      while (q < quotes.length && quotes[q]!.to <= word.from) { q += 1; run += 1; }
      if (q < quotes.length && word.from >= quotes[q]!.from) continue;
      // The words before a quote and after it are different runs even when the quote is skipped whole.
      out.push({ ...word, block, run });
    }
  }
  return out;
}

const breathe = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });
const line = (s: string) => s.replace(/\s+/gu, " ");

/**
 * The longest shared runs of words in the named paragraphs, none over another, in reading order. `split` is Lekta's
 * splitAtStopPhrases: a run made only of common phrases ("u skladu s odredbama") is left out. Null when stopped.
 */
export async function findMatches(
  texts: readonly WorkText[], blocks: ReadonlySet<number>, sources: readonly SourceText[],
  split: (words: string[]) => string[][], stopped: () => boolean,
): Promise<Match[] | null> {
  const work = workWords(texts, blocks);
  const index = new Map<string, number[]>();
  for (let i = 0; i + RUN <= work.length; i += 1) {
    if (work[i]!.run !== work[i + RUN - 1]!.run) continue;
    const key = work.slice(i, i + RUN).map((x) => x.w).join(SEP);
    const at = index.get(key);
    if (at) at.push(i); else index.set(key, [i]);
  }
  const known = new Set(work.map((x) => x.w));
  const found: (Match & { readonly start: number })[] = [];
  for (const [s, source] of sources.entries()) {
    await breathe();
    if (stopped()) return null;
    let text = "";
    const starts: number[] = [];
    for (const part of source.parts) { starts.push(text.length); text += `${part.text}\n`; }
    const words = wordsAt(text);
    let streak = 0;
    for (let e = 0; e < words.length; e += 1) {
      streak = known.has(words[e]!.w) ? streak + 1 : 0;
      if (streak < RUN) continue;
      const b = e - RUN + 1;
      for (const a of index.get(words.slice(b, e + 1).map((x) => x.w).join(SEP)) ?? []) {
        // Already counted with the run that started a word earlier.
        if (a > 0 && b > 0 && work[a - 1]!.run === work[a]!.run && work[a - 1]!.w === words[b - 1]!.w) continue;
        let n = RUN;
        while (work[a + n]?.run === work[a]!.run && words[b + n]?.w === work[a + n]!.w) n += 1;
        if (!split(work.slice(a, a + n).map((x) => x.w)).some((seg) => seg.length >= RUN)) continue;
        const from = words[b]!.from, to = words[b + n - 1]!.to;
        let part = 0;
        while (part + 1 < starts.length && starts[part + 1]! <= from) part += 1;
        found.push({
          start: a, block: work[a]!.block, from: work[a]!.from, to: work[a + n - 1]!.to, words: n, source: s, part: source.parts[part]!.n,
          before: line(text.slice(Math.max(0, from - AROUND), from)), text: line(text.slice(from, to)), after: line(text.slice(to, to + AROUND)),
        });
      }
    }
  }
  const taken = new Set<number>();
  const kept = found.sort((x, y) => y.words - x.words || x.source - y.source).filter((m) => {
    for (let i = m.start; i < m.start + m.words; i += 1) if (taken.has(i)) return false;
    for (let i = m.start; i < m.start + m.words; i += 1) taken.add(i);
    return true;
  });
  return kept.sort((x, y) => x.start - y.start).map(({ start: _start, ...m }) => m);
}

const NUMBER = /\d{1,3}(?:[.\s]\d{3})+(?!\d)(?:,\d+)?|\d+(?:[.,]\d+)*/gu;
const PLAIN = /\d+(?:[.,]\d+)*/gu;
const THOUSANDS = /^\d{1,3}(?:(?:\.\d{3})+(?:,\d+)?|(?:,\d{3})+(?:\.\d+)?)$/;
/**
 * What a written number can mean: 12,5 and 12.5 are one number, 1 250 and 1.250 too, and 1.250 may also be 1,25. Null
 * for a date or a row of numbers, which has only its parts. A decimal is never the same as its digits (3,85 is not 385).
 */
function valuesOf(written: string): number[] | null {
  const text = written.replace(/\s/gu, "");
  const marks = text.match(/[.,]/g) ?? [];
  const out = marks.length < 2 ? [Number(text.replace(",", "."))] : [];
  if (THOUSANDS.test(text)) {
    const decimal = new Set(marks).size === 2 ? marks.at(-1)! : null;
    const [whole, rest] = decimal ? text.split(decimal) : [text];
    out.push(Number(`${whole!.replace(/[.,]/g, "")}${rest === undefined ? "" : `.${rest}`}`));
  }
  return out.length > 0 ? out : null;
}
const word = /[\p{L}\p{N}]/u;

export type Claim = { readonly kind: string; readonly raw: string; readonly paragraphIndex: number };
export type MissingNumber = { readonly block: number; readonly from: number; readonly to: number; readonly raw: string };

/**
 * The numbers no source has. Lekta reads "1.250 km" as "250 km" and "3,85" as "85", so its own answer, found or not, is
 * not taken: the whole written number is looked up and shown. A number is listed once in a paragraph.
 */
export function missingNumbers(claims: readonly Claim[], texts: readonly WorkText[], sources: readonly SourceText[]): MissingNumber[] {
  const known = new Set<number>();
  for (const source of sources) for (const { text } of source.parts) {
    for (const re of [NUMBER, PLAIN]) for (const [written] of text.matchAll(re)) {
      for (const value of valuesOf(written) ?? []) known.add(value);
      // Cells of a table and the parts of a date stand beside each other; the digits of a decimal are not numbers.
      if (/\s/u.test(written) || valuesOf(written) === null) for (const part of written.split(/[.,\s]+/u)) known.add(Number(part));
    }
  }
  const inSource = (written: string) => valuesOf(written)?.some((value) => known.has(value)) ?? written.split(/[.,]/).every((part) => known.has(Number(part)));
  const out: MissingNumber[] = [];
  for (const claim of [...claims].sort((a, b) => b.raw.length - a.raw.length)) {
    const block = claim.paragraphIndex - 1;
    const text = texts[block]?.text ?? "";
    const numbers = Array.from(text.matchAll(NUMBER), (m) => ({ from: m.index, to: m.index + m[0].length }));
    for (let at = text.indexOf(claim.raw); at >= 0; at = text.indexOf(claim.raw, at + 1)) {
      let from = at, to = at + claim.raw.length;
      const cut = word.test(text[from - 1] ?? "") || word.test(text[to] ?? "");
      const whole = claim.kind === "hrn-norm" ? [] : numbers.filter((n) => n.from < to && n.to > from);
      if (cut && whole.length === 0) continue;
      if (whole.length > 0 && whole.every((n) => inSource(text.slice(n.from, n.to)))) continue;
      for (const n of whole) { from = Math.min(from, n.from); to = Math.max(to, n.to); }
      if (!out.some((o) => o.block === block && from < o.to && to > o.from)) out.push({ block, from, to, raw: line(text.slice(from, to)) });
      break;
    }
  }
  return out.sort((a, b) => a.block - b.block || a.from - b.from);
}

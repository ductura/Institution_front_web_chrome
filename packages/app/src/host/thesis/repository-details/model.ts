// ED-NOV-02: the pure rules of the form "Podaci za repozitorij": the record as fields and back, what the server would
// refuse, and how a text stands to the rules of the faculty. Those rules only inform; they never hold a save back.
import { codePointCount } from "@ductura/ui";

import { countWords } from "../../editor/ogl-alati/word-count";
import type { Details, Rule } from "./read";

export const LANGUAGES_MAX = 5;
export type Licence = "cc-by" | "cc-by-sa" | "cc-by-nc" | "cc-by-nc-sa" | "cc-by-nd" | "cc-by-nc-nd";
/** What one language holds, as typed. */
export type Row = { readonly language: string; readonly title: string; readonly abstract: string; readonly keywords: string };
export type Draft = {
  readonly language: string;
  readonly rows: readonly Row[];
  readonly funding: string;
  readonly statement: string;
  readonly kind: "" | "open" | "embargo";
  readonly licence: "" | Licence;
  readonly until: string;
};

/** The languages of the record, then Croatian, English and those a rule names while there is room. */
export function draftOf(details: Details, rules: readonly Rule[]): Draft {
  const { titles, abstracts, keywords, access } = details;
  const languages = new Set([...titles, ...abstracts, ...keywords].map((entry) => entry.language));
  for (const language of ["hr", "en", ...rules.flatMap((rule) => rule.languages)]) if (languages.size < LANGUAGES_MAX) languages.add(language);
  const ordered = [...["hr", "en"].filter((language) => languages.has(language)), ...[...languages].filter((language) => language !== "hr" && language !== "en")];
  const text = (list: readonly { language: string; text: string }[], language: string) => list.find((entry) => entry.language === language)?.text ?? "";
  return {
    language: details.language ?? "",
    rows: ordered.map((language) => ({
      language, title: text(titles, language), abstract: text(abstracts, language),
      keywords: keywords.find((entry) => entry.language === language)?.words.join(", ") ?? "",
    })),
    funding: details.funding ?? "",
    statement: details.statement ?? "",
    kind: access?.kind ?? "",
    licence: access?.licence ?? "",
    until: access?.kind === "embargo" ? access.until : "",
  };
}

// A text pasted from a PDF or from Word can carry characters that are not seen and that the server refuses.
// eslint-disable-next-line no-control-regex
const UNSEEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
const lines = (text: string) => text.replace(/\r\n?|[\u000b\u000c\u0085\u2028\u2029]/g, "\n").replace(UNSEEN, "").trim().normalize("NFC");
const line = (text: string) => lines(text).replace(/\s+/g, " ");
export const wordsOf = (text: string): string[] => [...new Set(text.split(/[,;\n]/).map(line).filter((word) => word !== ""))];

/** The record to send; a language without a text leaves the field. */
export function detailsOf(draft: Draft): Details {
  const { rows, kind, licence, until } = draft;
  const texts = (field: "title" | "abstract", clean: (text: string) => string) =>
    rows.map((row) => ({ language: row.language, text: clean(row[field]) })).filter((entry) => entry.text !== "");
  return {
    language: draft.language || null,
    titles: texts("title", line),
    abstracts: texts("abstract", lines),
    keywords: rows.map((row) => ({ language: row.language, words: wordsOf(row.keywords) })).filter((entry) => entry.words.length > 0),
    funding: lines(draft.funding) || null,
    statement: lines(draft.statement) || null,
    access: kind === "embargo" ? { kind, until, licence: licence || null } : kind === "open" && licence !== "" ? { kind, licence } : null,
  };
}

/** Two records are the same when they say the same, in whatever order their languages stand. */
export function sameDetails(one: Details, other: Details): boolean {
  const plain = (details: Details) => JSON.stringify(detailsOf({ ...draftOf(details, []), rows: [...draftOf(details, []).rows].sort((a, b) => (a.language < b.language ? -1 : 1)) }));
  return plain(one) === plain(other);
}

export type Problem = "title" | "abstract" | "words" | "word" | "funding" | "statement" | "licence" | "until";

/** What the server would refuse, by field: "title:hr", "funding"... */
export function problemsOf(draft: Draft): ReadonlyMap<string, Problem> {
  const found = new Map<string, Problem>();
  const long = (key: string, text: string, max: number, problem: Problem) => { if (codePointCount(text) > max) found.set(key, problem); };
  for (const { language, title, abstract, keywords } of draft.rows) {
    long(`title:${language}`, line(title), 512, "title");
    long(`abstract:${language}`, lines(abstract), 5000, "abstract");
    const words = wordsOf(keywords);
    if (words.length > 20) found.set(`keywords:${language}`, "words");
    for (const word of words) long(`keywords:${language}`, word, 100, "word");
  }
  long("funding", lines(draft.funding), 1000, "funding");
  long("statement", lines(draft.statement), 2000, "statement");
  if (draft.kind === "open" && draft.licence === "") found.set("licence", "licence");
  if (draft.kind === "embargo" && !/^\d{4}-\d\d-\d\d$/.test(draft.until)) found.set("until", "until");
  return found;
}

export type Count = { readonly unit: Rule["unit"]; readonly count: number; readonly rule: Rule | null; readonly outside: boolean };

/**
 * How long a text is, in each unit the rules of its field use, and the rule it stands under. A rule without a language
 * speaks of the language of the work, so it is set beside that one, or beside every text while none is chosen.
 */
export function countsOf(field: Rule["field"], row: Row, workLanguage: string, rules: readonly Rule[]): Count[] {
  const text = field === "abstracts" ? lines(row.abstract) : row.keywords;
  const bounded = rules.filter((rule) => rule.field === field && (rule.min !== null || rule.max !== null));
  const here = (rule: Rule) => rule.languages.length === 0 ? workLanguage === "" || workLanguage === row.language : rule.languages.includes(row.language);
  return [...new Set(bounded.map((rule) => rule.unit))].map((unit) => {
    const count = unit === "items" ? wordsOf(text).length : unit === "words" ? countWords(text) : codePointCount(text);
    const rule = bounded.find((one) => one.unit === unit && here(one)) ?? null;
    return { unit, count, rule, outside: rule !== null && count > 0 && (count < (rule.min ?? 0) || count > (rule.max ?? Infinity)) };
  });
}

/** Each rule once: one sentence of a faculty can come as several limits. */
export const ruleTexts = (rules: readonly Rule[]): readonly Rule[] =>
  rules.filter((rule, i) => rules.findIndex((other) => other.text === rule.text && other.source.title === rule.source.title && other.source.locator === rule.source.locator) === i);

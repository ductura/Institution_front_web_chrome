/**
 * What the Pregled card shows: findings as the rows of `CheckActionList` and
 * the summary as plain text. Pure, so the wording is tested without a DOM.
 * Text is plain text, never HTML.
 */

import type { CheckFinding } from "@ductura/ui";

import type { Finding } from "./checks";
import type { Digest } from "./digest";
import { reviewMessagesHr as t } from "./messages.hr";

export const ACTION_GO = "go";
export const ACTION_IGNORE = "ignore";
export const ACTION_FIX = "fix";

const fill = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), text);

/** What exactly was found, in words; empty text is never returned. */
export function detailOf(finding: Finding): string {
  const note = finding.note;
  switch (finding.kind) {
    case "a11y": {
      const [what, n = ""] = note.split(":");
      if (what === "level") return fill(t.detail.a11yLevel, { n });
      return what === "alt" ? t.detail.a11yAlt : what === "altFromTitle" ? t.detail.a11yAltFromTitle : what === "header" ? t.detail.a11yHeader
        : what === "math" ? t.detail.a11yMath : t.detail.a11yLang;
    }
    case "fix": return t.detail[(["spaces", "before", "after", "quotes", "double"] as const).find((k) => k === note) ?? "double"];
    case "ref":
      if (note === "last") return t.detail.refLast;
      if (note === "first") return t.detail.refFirst;
      if (note.startsWith("order:")) {
        const [, kind, n] = note.split(":");
        return fill(kind === "table" ? t.detail.refOrderTable : kind === "figure" ? t.detail.refOrderFigure : t.detail.refOrderChart, { n: n ?? "" });
      }
      return fill(t.detail.refMissing, { n: note.replace("missing:", "") });
    case "str": {
      const [tag, n = ""] = note.split(":");
      if (tag === "noCaption") return n === "table" ? t.detail.noCaptionTable : t.detail.noCaptionImage;
      if (tag === "imageSource") return t.detail.imageSource;
      if (tag === "imageRight") return t.detail.imageRight;
      if (tag === "noSource") return t.detail.noSourceTable;
      if (tag === "emptyCells") return fill(t.detail.emptyCells, { n });
      if (tag === "keywordPair") {
        const [hr = "", en = ""] = n.split("/");
        return fill(t.detail.keywordPair, { hr, en });
      }
      if (tag === "abstractOver") {
        const [words = "", max = ""] = n.split("/");
        return fill(t.detail.abstractOver, { n: words, max });
      }
      if (tag === "abstractUnder") return fill(t.detail.abstractUnder, { n });
      if (tag === "scopeUnder" || tag === "scopeOver" || tag === "abstractShort" || tag === "abstractLong" || tag === "keywords") return fill(t.detail[tag], { n });
      return note === "empty" ? t.detail.strEmpty : note === "single" ? t.detail.strSingle : note === "long" ? t.detail.strLong
        : note === "noIntro" ? t.detail.strNoIntro : note === "noConclusion" ? t.detail.strNoConclusion : note === "noCite" ? t.detail.strNoCite : t.detail.strPunct;
    }
    default: return fill(t.detail[finding.kind], { note });
  }
}

/** ED-POB-179: how much work a finding usually asks for: 1 a tiny edit, 2 a rewritten sentence, 3 sources or new text. */
export type Effort = 1 | 2 | 3;
const EFFORT: Record<Finding["kind"], Effort> = {
  fix: 1, abbr: 1, ref: 1,
  hole: 2, long: 2, colloq: 2, absolute: 2, first: 2, passive: 2, term: 2, trans: 2, str: 2, lang: 2, numcons: 2,
  num: 3, claim: 3, short: 3, cite: 3, a11y: 1,
};
export function effortOf(finding: Finding): Effort {
  return EFFORT[finding.kind];
}

/** Required findings first, then advice; in each the least work first, otherwise the order of the text. */
export function byEffort(findings: readonly Finding[]): Finding[] {
  const rank = (f: Finding): number => (f.severity === "required" ? 0 : 3) + effortOf(f);
  return [...findings].sort((a, b) => rank(a) - rank(b));
}

export function titleOf(finding: Finding): string {
  if (finding.kind !== "str") return t.kind[finding.kind];
  if (finding.note === "imageSource" || finding.note === "imageRight" || finding.note === "noCaption:image") return t.kindImage;
  if (/^(?:noSource|emptyCells|noCaption:table)/u.test(finding.note)) return t.kindTable;
  return t.kind.str;
}

/** The rows for the list: a required one only for a mark left for later. */
export function rowsOf(findings: readonly Finding[]): CheckFinding[] {
  return findings.map((finding) => ({
    id: finding.id,
    severity: finding.severity,
    title: titleOf(finding),
    detail: `${finding.excerpt} — ${detailOf(finding)}`,
    actions: [{ id: ACTION_GO, label: t.goTo }, { id: ACTION_IGNORE, label: t.notAnError }],
  }));
}

export type DigestExtras = { readonly question?: string | null; readonly wordRange?: { readonly min: number | null; readonly max: number | null } | null };

export function scopeLine(words: number, range: DigestExtras["wordRange"]): string {
  const min = range?.min ?? null;
  const max = range?.max ?? null;
  if (min !== null && max !== null) return fill(t.digest.scopeRange, { words, min, max });
  if (min !== null) return fill(t.digest.scopeMin, { words, min });
  if (max !== null) return fill(t.digest.scopeMax, { words, max });
  return fill(t.digest.scopeWords, { words });
}

/** The summary as text for "Kopiraj": one line per part. */
export function digestText(digest: Digest, extras: DigestExtras = {}): string {
  const d = t.digest;
  const lines = [
    digest.title ?? d.untitled,
    `${d.question}: ${extras.question?.trim() || d.questionNone}`,
    `${d.scope}: ${scopeLine(digest.words, extras.wordRange)}`,
    `${d.structure}:`,
    ...(digest.rows.length === 0 ? [`  ${d.structureNone}`]
      : digest.rows.map((row) => `  ${row.number} ${row.title}, ${row.words} ${d.words.toLowerCase()}, ${row.citations} ${d.citations.toLowerCase()}`)),
    `${d.hypotheses}: ${digest.hypotheses.length === 0 ? d.hypothesesNone : digest.hypotheses.join(", ")}`,
    `${d.conclusion}: ${digest.conclusion ?? d.conclusionNone}`,
    `${d.findings}: ${digest.open === 0 ? d.findingsNone : fill(d.findingsLine, { n: digest.open, required: digest.openRequired })}`,
  ];
  return lines.join("\n");
}

/** The count line above the list. */
export function summaryLine(n: number, inChapter: boolean): string {
  return n === 0 ? t.summaryNone : fill(t.summaryCount, { n, scope: inChapter ? t.summaryScope : "" });
}

// LEKTA-D0 (DAN-1625): Lekta's full report on the work's .docx, as the editor's right panel lists it.
// Nothing here decides a finding: the list is Lekta's `issues`, in Lekta's order, every one of them. What is ours is
// only where a finding is shown: next to the paragraphs Lekta itself named for it, or for the whole work.
import type { LektaReport, ReportIssue } from "../../../../../lekta/ductura/izvjestaj.mjs";

export type Severity = "error" | "warning" | "info";
export type Finding = { issue: ReportIssue; severity: Severity; paragraphs: number[] };
/** A paragraph of the checked .docx as Lekta read it (`preview.paragraphs`, 1-based `index`). */
export type DocxParagraph = { index: number; text: string };
/** A top-level block of the editor's document: its position and its text. */
export type Block = { pos: number; text: string };

type Details = Record<string, unknown>;
const listAt = (details: Details, key: string, field: string): unknown => {
  const part = details[key];
  return part && typeof part === "object" ? (part as Record<string, unknown>)[field] : undefined;
};

/**
 * The checks whose own details name the paragraphs of their finding (`paragraphIndex`). Lekta's findings carry no
 * paragraph themselves; every other check is shown for the whole work until they do.
 */
const PARAGRAPHS_OF: Readonly<Record<string, (details: Details) => unknown>> = {
  "structure.heading.word-styles": (d) => listAt(d, "headingStructure", "candidates"),
  "citation.author-year.missing-reference": (d) => listAt(d, "bibliographyStructure", "missingFromBibliography"),
  "format.typography.consistency": (d) => listAt(d, "typographyStructure", "occurrences"),
};

export const severityOf = (s: string): Severity => (s === "error" || s === "warning" ? s : "info");

const sameIssue = (a: ReportIssue, b: ReportIssue) =>
  a === b || (a.title === b.title && a.detail === b.detail && a.category === b.category && a.severity === b.severity);

function paragraphsOf(list: unknown): number[] {
  if (!Array.isArray(list)) return [];
  const found = new Set<number>();
  for (const item of list) {
    const n = item && typeof item === "object" ? Number((item as { paragraphIndex?: unknown }).paragraphIndex) : NaN;
    if (Number.isInteger(n) && n > 0) found.add(n);
  }
  return [...found].sort((a, b) => a - b);
}

/** Every finding of the report, in Lekta's order, with the paragraphs Lekta named for it (none: the whole work). */
export function findingsOf(report: LektaReport): Finding[] {
  const issues = Array.isArray(report.issues) ? report.issues : [];
  const checks = Array.isArray(report.checks) ? report.checks : [];
  const details: Details = report.details && typeof report.details === "object" ? report.details : {};
  return issues.map((issue) => {
    const check = checks.find((c) => c.issue != null && sameIssue(c.issue, issue));
    const read = check?.id ? PARAGRAPHS_OF[check.id] : undefined;
    return { issue, severity: severityOf(issue.severity), paragraphs: read ? paragraphsOf(read(details)) : [] };
  });
}

/** The paragraphs Lekta read (`preview.paragraphs`); a long work's list may stop early (`preview.truncated`). */
export function docxParagraphsOf(report: LektaReport): DocxParagraph[] {
  const preview = (report as { preview?: { paragraphs?: unknown } }).preview;
  const list = Array.isArray(preview?.paragraphs) ? preview.paragraphs : [];
  return list.flatMap((p: unknown) => {
    const index = p && typeof p === "object" ? Number((p as { index?: unknown }).index) : NaN;
    return Number.isInteger(index) ? [{ index, text: String((p as { text?: unknown }).text ?? "") }] : [];
  });
}

const norm = (s: string) => s.replace(/\s+/gu, " ").trim();

/**
 * Where each paragraph of the .docx is in the editor: by its exact text, and in order when the same text is there more
 * than once, but only when both sides have it the same number of times. Anything else (a cover page the export adds,
 * a table cell, an empty paragraph) has no place, so a finding never sends the cursor to a wrong paragraph.
 */
export function placesOf(paragraphs: readonly DocxParagraph[], blocks: readonly Block[]): Map<number, number> {
  const byText = <T,>(items: readonly T[], text: (t: T) => string) => {
    const map = new Map<string, T[]>();
    for (const item of items) {
      const key = norm(text(item));
      if (key) map.set(key, [...(map.get(key) ?? []), item]);
    }
    return map;
  };
  const inEditor = byText(blocks, (b) => b.text);
  const places = new Map<number, number>();
  for (const [key, list] of byText(paragraphs, (p) => p.text)) {
    const there = inEditor.get(key);
    if (there?.length === list.length) list.forEach((p, i) => places.set(p.index, there[i]!.pos));
  }
  return places;
}

/**
 * N6: one search through the notes of the work's sources and the text of the PDFs the student added. It only finds text:
 * nothing is judged or scored. Lekta has no search over several sources (its source-claim-check looks up one claim), so
 * the model is here; folding and the snippet are the ones the replay search already has.
 */
import type { TextRun } from "@/components/editor/sources/proofs/quote-match";
import { fold, normalizeQuery, snippet } from "../../teacher/n09/search";
import { cleanSelection, needsSpaceBetween } from "../pdf-reader/reader-model";
import type { NotebookEntry } from "../source-notebook/notebook";

/** Shown at most this many results; the count is always the full one. */
export const MAX_SHOWN = 50;

/** A page of an added PDF: `text` as shown, `folded` as compared (one unit for one unit, so places match). */
export type PdfPageText = { readonly page: number; readonly text: string; readonly folded: string };
/** `count` is every page of the file; fewer in `pages` means the rest was not read, and the list says so. */
export type PdfDoc = { readonly key: string; readonly file: File; readonly count: number; readonly pages: readonly PdfPageText[] };

type Snippet = ReturnType<typeof snippet>;
export type Hit =
  | { readonly kind: "note"; readonly key: string; readonly entry: NotebookEntry; readonly snippet: Snippet }
  | { readonly kind: "pdf"; readonly key: string; readonly doc: PdfDoc; readonly page: number; readonly snippet: Snippet };

/** The text runs of a PDF page as one line of text; a word split by a hyphen at a line end is joined (as in a quote). */
export function pageText(runs: readonly TextRun[]): string {
  let raw = "";
  runs.forEach((run, i) => {
    const prev = runs[i - 1];
    if (prev) {
      const newLine = Math.abs(run.y - prev.y) > Math.max(prev.height, run.height, 1) * 0.5 || run.x < prev.x;
      raw += newLine ? "\n" : needsSpaceBetween(prev, run) ? " " : "";
    }
    raw += run.str;
  });
  // A PDF may carry "č" as a letter and a mark; composed, the letter is one unit again.
  return cleanSelection(raw.normalize("NFC"));
}

export const pdfPage = (page: number, text: string): PdfPageText => ({ page, text, folded: fold(text) });

/** The snippet around the first of the words, or null unless the text holds every one of them. */
function match(text: string, folded: string, terms: readonly string[]): Snippet | null {
  let first: { at: number; len: number } | null = null;
  for (const term of terms) {
    const at = folded.indexOf(term);
    if (at < 0) return null;
    if (!first || at < first.at) first = { at, len: term.length };
  }
  return first && snippet({ text, ...first });
}

/** Every hit, notes first, then the PDFs in the order they were added, page by page. Words may stand in any order. */
export function searchSources(query: string, notes: readonly NotebookEntry[], docs: readonly PdfDoc[], limit = MAX_SHOWN) {
  const terms = normalizeQuery(query).split(" ").filter(Boolean);
  const hits: Hit[] = [];
  let total = 0;
  if (terms.length === 0) return { total, hits };
  const push = (hit: Hit) => { total++; if (hits.length < limit) hits.push(hit); };
  for (const entry of notes) {
    const text = [entry.quote, entry.note, entry.page, entry.source.label].filter(Boolean).join(" · ").normalize("NFC");
    const found = match(text, fold(text), terms);
    if (found) push({ kind: "note", key: `note:${entry.source.id}:${entry.id}`, entry, snippet: found });
  }
  for (const doc of docs) {
    for (const { page, text, folded } of doc.pages) {
      const found = match(text, folded, terms);
      if (found) push({ kind: "pdf", key: `pdf:${doc.key}:${page}`, doc, page, snippet: found });
    }
  }
  return { total, hits };
}

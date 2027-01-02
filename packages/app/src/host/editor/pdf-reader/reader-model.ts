import { isAllowedText } from "@/domain/document/forbidden";
import { validCitationPage } from "@/components/editor/citations/citation-document";
import type { TextRun } from "@/components/editor/sources/proofs/quote-match";

/** The notes route keeps a quote up to this many characters (the notebook form's limit). */
export const QUOTE_MAX = 4000;
/** A PDF larger than this is not opened (it stays on the device, but the page would stall). */
export const PDF_MAX_BYTES = 50 * 1024 * 1024;
/** Fewer letters than this is not a quote worth saving. */
export const QUOTE_MIN_LETTERS = 3;

/**
 * Text the reader selected, made into one line of quote: words split by a hyphen at a line end are joined, other
 * breaks become one space (the same cleaning the prototype does for text pasted from a PDF).
 */
export function cleanSelection(raw: string): string {
  return raw
    .replace(/(\p{L})[-­]\s*[\r\n]+\s*(\p{Ll})/gu, "$1$2")
    .replace(/­/g, "")
    .replace(/\s+/gu, " ")
    .trim();
}

export type SelectionCheck =
  | { readonly kind: "ready"; readonly quote: string }
  | { readonly kind: "empty" | "tooLong" | "invalidText" };

export function checkSelection(raw: string): SelectionCheck {
  const quote = cleanSelection(raw);
  if ([...quote.matchAll(/\p{L}/gu)].length < QUOTE_MIN_LETTERS) return { kind: "empty" };
  if (quote.length > QUOTE_MAX) return { kind: "tooLong" };
  if (!isAllowedText(quote, QUOTE_MAX)) return { kind: "invalidText" };
  return { kind: "ready", quote };
}

export type PageCheck = { readonly kind: "ready"; readonly page: string } | { readonly kind: "missing" | "invalid" };

/** The page the quote is cited with (the printed page of the source; the reader starts from the PDF's own number). */
export function checkPage(raw: string): PageCheck {
  const page = raw.trim();
  if (!page) return { kind: "missing" };
  return validCitationPage(page) ? { kind: "ready", page } : { kind: "invalid" };
}

/** What the reader saves into the source notebook: the quote with its page. Without a page it is kept as a note only. */
export function noteDraft(quote: string, page: string, note = ""): { quote: string; page: string | null; note: string | null } {
  const checked = checkPage(page);
  return { quote, page: checked.kind === "ready" ? checked.page : null, note: note.trim() || null };
}

/** True when `file` may be opened by the reader. */
export function acceptPdf(file: { readonly type: string; readonly name: string; readonly size: number }):
  "ok" | "notPdf" | "tooBig" {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return "notPdf";
  return file.size > PDF_MAX_BYTES ? "tooBig" : "ok";
}

/** A text run as the positioned box of the text layer, in CSS pixels of a page drawn at `scale`. */
export function layerBox(run: TextRun, scale: number) {
  return { x: run.x / scale, y: run.y / scale, width: run.width / scale, height: run.height / scale };
}

/**
 * Whether a plain space belongs between two neighbouring text runs of the layer. PDFs draw a space as a gap (or
 * a line break) between runs, but a word that is split over two runs ("narod" + "na") touches, so a space there
 * would break the word in the saved quote. A hyphen, a space or punctuation at the seam never gets one either.
 */
export function needsSpaceBetween(prev: TextRun, next: TextRun): boolean {
  if (/[\s\-­]$/u.test(prev.str) || /^[\s\p{P}]/u.test(next.str)) return false;
  const height = Math.max(prev.height, next.height, 1);
  const newLine = Math.abs(next.y - prev.y) > height * 0.5 || next.x < prev.x;
  if (newLine) return true;
  return next.x - (prev.x + prev.width) > height * 0.15;
}

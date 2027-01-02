import { isAllowedText } from "../document/document/forbidden";
import { footnotePlainText, MAX_FOOTNOTE_TEXT_CODE_POINTS, MAX_TABLE_CELL_CODE_POINTS, type FootnoteContentNode, type NodeId, type TableCellCitation } from "../document/document/schema";
import { marksV4Key } from "../document/document/validate-marks-v4";
import { validateTable } from "../document/document/validate-table-v4";
import { isPlainObject } from "../document/json";
import { copiedFootnoteContent } from "./atoms-v3";

/** On a copied footnote: the texts of the citations in its `data-content`, in order, as JSON. Only a copy carries it. */
export const FOOTNOTE_CITED = "data-content-cited";

/** On a copied table: the citations of its cells, each with its text, as JSON. Only a copy carries it. */
export const CELL_CITATIONS = "data-cell-citations";

/** What a pasted citation reads as when its copy carried no text; the sheet shows an unlisted source by the same words. */
export const UNLISTED_CITATION = "(izvor nije u popisu)";

const oneLine = (text: string) => text.replace(/\s+/gu, " ").trim();
const inBrackets = (text: string) => /^\(.*\)$/u.test(text);

/** The texts a copied footnote gives for its `count` citations; one that is missing or not allowed reads as unlisted. */
function citedTexts(note: Element, count: number): string[] {
  let raw: unknown;
  try { raw = JSON.parse(note.getAttribute(FOOTNOTE_CITED) ?? ""); } catch { raw = null; }
  const texts: unknown[] = Array.isArray(raw) && raw.length === count ? raw : [];
  return Array.from({ length: count }, (_, i) => {
    const text = texts[i];
    const read = typeof text === "string" ? oneLine(text) : "";
    return isAllowedText(read, MAX_FOOTNOTE_TEXT_CODE_POINTS) ? read : UNLISTED_CITATION;
  });
}

/**
 * The same rule inside the formatted content of a copied footnote, whose `data-text` follows. Content that does not
 * hold is left to the parser, which then takes the note as plain text. A note that would grow over the length a note
 * may have stays as it came: its text is kept whole, and the sheet says there that the source is not listed.
 */
function footnoteCitationsAsText(note: Element, listed: (sourceId: string) => boolean): boolean {
  const content = copiedFootnoteContent(note);
  const cited = content?.filter((node) => node.type === "citation") ?? [];
  if (!content || cited.every(({ sourceId }) => listed(sourceId))) return false;
  const texts = citedTexts(note, cited.length);
  const out: FootnoteContentNode[] = [];
  let at = 0;
  /** The node just before is a citation made text, in brackets of its own. */
  let bracketed = false;
  for (const node of content) {
    const read = node.type === "citation" ? texts[at++]! : null;
    let next = node;
    let touches = false;
    if (node.type === "citation" && !listed(node.sourceId)) {
      touches = bracketed && inBrackets(read!);
      next = { type: "text", text: touches ? `; ${read!.slice(1)}` : read!, marks: [] };
      bracketed = inBrackets(read!);
    } else bracketed = false;
    const last = out.at(-1);
    if (next.type === "text" && last?.type === "text" && marksV4Key(last.marks) === marksV4Key(next.marks)) {
      out[out.length - 1] = { ...last, text: (touches ? last.text.slice(0, -1) : last.text) + next.text };
    } else out.push(next);
  }
  const text = footnotePlainText(out);
  if (!isAllowedText(text, MAX_FOOTNOTE_TEXT_CODE_POINTS)) return false;
  note.setAttribute("data-text", text);
  note.setAttribute("data-content", JSON.stringify(out));
  note.removeAttribute(FOOTNOTE_CITED);
  return true;
}

/** The citations of a copied table that hold for its `fields`; null when the copy does not. */
export function copiedCellCitations(table: Element, fields: unknown): (TableCellCitation & { text?: unknown })[] | null {
  try {
    const raw: unknown = JSON.parse(table.getAttribute(CELL_CITATIONS) ?? "null");
    if (!Array.isArray(raw) || !isPlainObject(fields) || !raw.every(isPlainObject)) return null;
    const own = raw.map(({ text: _, ...cited }) => cited);
    if (validateTable({ ...fields, cellCitations: own }, "$", "probe" as NodeId, []) === null) return null;
    return raw as unknown as TableCellCitation[];
  } catch { return null; }
}

/** The same rule for the cells of a copied table (R-79): the text of a citation goes after that of its cell, if it fits. */
function cellCitationsAsText(table: Element, listed: (sourceId: string) => boolean): boolean {
  let fields: { rows: string[][] };
  try { fields = JSON.parse(table.getAttribute("data-fields") ?? "") as typeof fields; } catch { return false; }
  const cited = copiedCellCitations(table, fields);
  if (!cited) return false;
  const left = cited.filter(({ row, column, sourceId, text }) => {
    if (listed(sourceId)) return true;
    const read = typeof text === "string" ? oneLine(text) : "";
    const words = `${fields.rows[row]![column]!} ${read || UNLISTED_CITATION}`.trim();
    if (!isAllowedText(words, MAX_TABLE_CELL_CODE_POINTS)) return true;
    fields.rows[row]![column] = words;
    return false;
  });
  if (left.length === cited.length) return false;
  table.setAttribute("data-fields", JSON.stringify(fields));
  table.setAttribute(CELL_CITATIONS, JSON.stringify(left));
  return true;
}

/**
 * A pasted citation stays one only while its source is in the literature of this work. Any other becomes the text it
 * was copied with, so it is still read and is recorded as pasted text; no source is ever added.
 *
 * The text comes from outside and is taken as plain text. Text beside text reads as one bracket, "(Alfa, 2020; Beta,
 * 1973)", as the sheet draws two citations that touch. The citations inside a formatted footnote follow the same rule,
 * and so do those of a table's cells; `inCells` is false where the work has no place for them.
 */
export function pastedCitations(html: string, listed: (sourceId: string) => boolean, inCells = true): string {
  // Attribute names cannot be written in another way in HTML, so a page without these names holds no citation.
  if (!/data-citation|data-content|data-cell-citations/iu.test(html)) return html;
  // Template contents are inert: nothing runs or loads while they are read.
  const template = document.createElement("template");
  template.innerHTML = html;
  let changed = false;
  /** The citation made text just before, while its text stands in brackets of its own. */
  let bracketed: Element | null = null;
  for (const span of template.content.querySelectorAll("span[data-citation]")) {
    if (listed(span.getAttribute("data-source-id") ?? "")) continue;
    const read = oneLine(span.textContent);
    const joins = inBrackets(read);
    const touches = joins && bracketed !== null && bracketed === span.previousSibling;
    if (touches) bracketed!.textContent = bracketed!.textContent.slice(0, -1);
    // The span itself stays: the editor may have written on it how the copied piece is to be opened.
    span.removeAttribute("data-citation");
    span.textContent = touches ? `; ${read.slice(1)}` : read || UNLISTED_CITATION;
    bracketed = joins ? span : null;
    changed = true;
  }
  for (const note of template.content.querySelectorAll("span[data-footnote][data-content]")) {
    if (footnoteCitationsAsText(note, listed)) changed = true;
  }
  for (const table of template.content.querySelectorAll(`div[data-atom="table"][${CELL_CITATIONS}]`)) {
    if (cellCitationsAsText(table, (id) => inCells && listed(id))) changed = true;
  }
  return changed ? template.innerHTML : html;
}

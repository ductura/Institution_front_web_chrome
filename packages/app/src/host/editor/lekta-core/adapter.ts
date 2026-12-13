// WEB-LEKTA-JEZGRA: the adapter from the editor's document model to what Lekta's structure analysis reads. Lekta reads
// the paragraphs of a Word file (resolved text, heading level) and, for some checks, the body XML. The editor holds
// no Word file, so the adapter builds the same two things from the canonical document: a numbered paragraph list
// and a minimal body XML (paragraphs with a heading style, tables, drawings, captions). Lekta's own code then runs
// unchanged. Pure: no network, no React, nothing is written.
import type { CanonicalDocumentV4, VersionedDocument } from "../../../../../editor-core/src/document/document/schema.ts";

export type LektaParagraph = { readonly index: number; readonly text: string; readonly headingLevel: number | null };
export type LektaInput = { readonly paragraphs: readonly LektaParagraph[]; readonly documentXml: string };

/** Any document version the editor can hold: v1 to v3 today, v4 once the editor takes it (tables and images). */
export type EditorDocument = VersionedDocument | CanonicalDocumentV4;

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const escapeXml = (text: string) => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");

type Inline = { readonly type: string; readonly text?: string };
/** The text of a block as the reader sees it: text runs only; a citation, a footnote or a reference takes no letters here. */
export const textOfInline = (children: readonly Inline[]): string =>
  children.map((child) => (child.type === "text" && typeof child.text === "string" ? child.text : "")).join("");

type Block = { readonly type: string; readonly children?: readonly Inline[]; readonly level?: number; readonly rows?: readonly (readonly string[])[]; readonly header?: boolean; readonly title?: string; readonly source?: string };

/** `Tablica 1. Naslov` above a table, `Slika 1. Naslov` below a figure: the form Lekta's caption reader takes. */
const captionText = (label: string, ordinal: number, title: string | undefined) => `${label} ${ordinal}.${title && title.trim() !== "" ? ` ${title.trim()}` : ""}`;

export function lektaInputOf(document: EditorDocument): LektaInput {
  const paragraphs: LektaParagraph[] = [];
  const parts: string[] = [];
  const push = (text: string, headingLevel: number | null): string => {
    paragraphs.push({ index: paragraphs.length + 1, text, headingLevel });
    const style = headingLevel === null ? "" : `<w:pPr><w:pStyle w:val="Heading${headingLevel}"/></w:pPr>`;
    return `<w:p>${style}<w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
  };
  let tables = 0;
  let figures = 0;
  for (const block of document.nodes as readonly Block[]) {
    if (block.type === "heading") {
      parts.push(push(textOfInline(block.children ?? []), typeof block.level === "number" ? block.level : 1));
    } else if (block.type === "table" && block.rows) {
      tables += 1;
      const caption = block.title !== undefined && block.title.trim() !== "";
      if (caption) parts.push(push(captionText("Tablica", tables, block.title), null));
      // The cells are paragraphs of the file too, so they take their indexes like Lekta's parser gives them.
      const rows = block.rows.map((row) => `<w:tr>${row.map((cell) => `<w:tc>${push(cell, null)}</w:tc>`).join("")}</w:tr>`);
      parts.push(`<w:tbl>${rows.join("")}</w:tbl>`);
      if (block.source !== undefined && block.source.trim() !== "") parts.push(push(`Izvor: ${block.source.trim()}`, null));
    } else if (block.type === "image") {
      figures += 1;
      paragraphs.push({ index: paragraphs.length + 1, text: "", headingLevel: null });
      parts.push('<w:p><w:r><w:drawing><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip/></pic:blipFill></pic:pic></a:graphicData></a:graphic></w:drawing></w:r></w:p>');
      if (block.title !== undefined && block.title.trim() !== "") parts.push(push(captionText("Slika", figures, block.title), null));
      if (block.source !== undefined && block.source.trim() !== "") parts.push(push(`Izvor: ${block.source.trim()}`, null));
    } else if (block.children) {
      parts.push(push(textOfInline(block.children), null));
    }
    // Page breaks, formulas, code blocks and boxes carry no text the structure checks read.
  }
  return { paragraphs, documentXml: `<?xml version="1.0" encoding="UTF-8"?><w:document ${NS}><w:body>${parts.join("")}</w:body></w:document>` };
}

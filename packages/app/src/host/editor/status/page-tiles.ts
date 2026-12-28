import type { Node } from "@tiptap/pm/model";

import type { Sheet } from "./page-jump";

/** One block's words on a thumbnail. */
export type TileLine = { readonly heading: boolean; readonly text: string };

/** A sheet's thumbnail holds no more than it can show. */
const LINES = 12;
const CHARS = 160;

function linesOf(doc: Node, from: number, to: number): TileLine[] {
  const lines: TileLine[] = [];
  if (to <= from) return lines;
  doc.nodesBetween(from, to, (node, pos) => {
    if (lines.length >= LINES) return false;
    if (!node.isTextblock) return true;
    const text = doc.textBetween(Math.max(from, pos + 1), Math.min(to, pos + node.nodeSize - 1), " ").trim();
    if (text) lines.push({ heading: node.type.name === "heading", text: text.slice(0, CHARS) });
    return false;
  });
  return lines;
}

/**
 * IDE-V10: the words on each sheet, from the document and the places where the pages were cut, so a long work's
 * paragraphs that are not drawn are there too. The title page and the contents hold none of the document. When the
 * sheets and the cuts do not agree, no sheet gets words rather than another sheet's words.
 */
export function tileLines(doc: Node, breaks: readonly { readonly pos: number }[], sheets: readonly Sheet[]): TileLine[][] {
  const body = sheets.filter((sheet) => sheet.kind === "body");
  if (body.length !== breaks.length + 1) return sheets.map(() => []);
  const cuts = [0, ...breaks.map((b) => b.pos), doc.content.size];
  return sheets.map((sheet) => {
    const at = body.indexOf(sheet);
    return at < 0 ? [] : linesOf(doc, cuts[at]!, cuts[at + 1]!);
  });
}

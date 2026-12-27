import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { SearchMatch } from "@/editor";

import { inSourceQuote } from "../find-replace/find-replace-model";

/** The prototype's three scopes of "Traži" (`#findScope`), and by kind of place or look of the text (ED-POB-134). */
export const FIND_SCOPES = ["all", "chap", "quote", "heading", "table", "note", "bold", "italic"] as const;
export type FindScope = (typeof FIND_SCOPES)[number];

/**
 * The range of the chapter that holds `pos`: from the heading of level 1 or 2
 * at or before it to the next such heading (or the end). Before the first
 * heading the chapter starts at the beginning of the document.
 */
export function chapterRange(doc: ProseMirrorNode, pos: number): { from: number; to: number } {
  let from = 0;
  let to = doc.content.size;
  let offset = 0;
  let after = false;
  doc.forEach((node) => {
    const start = offset;
    offset += node.nodeSize;
    if (node.type.name !== "heading" || Number(node.attrs.level) > 2) return;
    if (start <= pos) from = start;
    else if (!after) {
      to = start;
      after = true;
    }
  });
  return { from, to };
}

/** The scope is applied before the editor counts or caps the results. */
export function matchInScope(doc: ProseMirrorNode, scope: FindScope, from: number, to: number) {
  if (scope === "all") return undefined;
  if (scope === "chap") return (match: SearchMatch) => match.from >= from && match.to <= to;

  if (scope === "heading") return (match: SearchMatch) => !match.field && doc.resolve(match.from).parent.type.name === "heading";
  if (scope === "table") return (match: SearchMatch) => match.field?.cell != null;
  if (scope === "note") return (match: SearchMatch) => match.field?.cell === null;
  if (scope === "bold" || scope === "italic") return (match: SearchMatch) => {
    if (match.field) return false;
    let whole = true;
    doc.nodesBetween(match.from, match.to, (node) => { if (node.isText && !node.marks.some((mark) => mark.type.name === scope)) whole = false; });
    return whole;
  };

  const quotesByBlock = new WeakMap<ProseMirrorNode, { from: number; to: number }[]>();
  return (match: SearchMatch) => {
    if (inSourceQuote(doc, match)) return true;
    // A note or a table cell is not a quote in the text.
    if (match.field) return false;
    const position = doc.resolve(match.from);
    const block = position.parent;
    let quotes = quotesByBlock.get(block);
    if (!quotes) {
      // One placeholder per atom position keeps the offsets equal to ProseMirror's.
      const text = block.textBetween(0, block.content.size, "", (leaf) => "￼".repeat(leaf.nodeSize));
      // Only complete pairs delimit a quotation. A missing closing mark must never
      // let a scoped replacement reach the rest of the paragraph.
      quotes = quotationRanges(text);
      quotesByBlock.set(block, quotes);
    }
    return quotes.some((quote) => position.parentOffset >= quote.from && position.parentOffset + match.to - match.from <= quote.to);
  };
}

/** A double mark can close one pair or open the next. A space inside the closing
 * mark must not turn it into the start of a quotation over the intervening prose. */
function quotationRanges(text: string): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = [];
  const closes: Record<string, string> = { "„": "“”", "“": "”", "«": "»", "»": "«", '"': '"' };
  let start = -1;
  for (const mark of text.matchAll(/[„“”«»"]/gu)) {
    const at = mark.index;
    const before = text[at - 1] ?? "";
    const after = text[at + 1] ?? "";
    // In « text », the comma belongs to the surrounding sentence. Keep an
    // opening parenthesis or an ellipsis introducing words inside the quote.
    const trailing = /\p{Pe}/u.test(after) ||
      (/[,;:!?.…]/u.test(after) && !/[\p{L}\p{N}.]/u.test(text[at + 2] ?? ""));
    const opens = !trailing && Boolean(closes[mark[0]]) && !/[\p{L}\p{N}]/u.test(before);
    const ends = start >= 0 && closes[text[start]!]!.includes(mark[0]);
    const openingContext = opens && /[\s\p{Ps}\p{Pi}\p{Pd}:]/u.test(before) && /\S/u.test(after);
    if (ends && !openingContext && !/[\p{L}\p{N}]/u.test(after)) {
      if (at > start + 1) ranges.push({ from: start + 1, to: at });
      start = -1;
    } else {
      start = opens ? at : -1;
    }
  }
  return ranges;
}

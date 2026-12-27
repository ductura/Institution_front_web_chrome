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
      const pairs = /„[^„“”]*(?:”|“(?![\p{L}\p{N}]))|“[^„“”]*”|»[^»«]*«(?![\p{L}\p{N}])|«[^»«]*»(?![\p{L}\p{N}])|"[^"]*"(?![\p{L}\p{N}])/gu;
      quotes = Array.from(text.matchAll(pairs))
        .filter((part) => part[0][0] !== '"' || !/[\p{L}\p{N}]/u.test(text[part.index - 1] ?? ""))
        .map((part) => ({ from: part.index + 1, to: part.index + part[0].length - 1 }));
      quotesByBlock.set(block, quotes);
    }
    return quotes.some((quote) => position.parentOffset >= quote.from && position.parentOffset + match.to - match.from <= quote.to);
  };
}

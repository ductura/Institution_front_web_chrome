// ED-OGL-3b: the sample's text overviews (ogledni-rad tools.js `explain`: Prve rečenice, Prijelazi u tekstu, Česti pojmovi,
// Mjesta za dopunu) as plain functions over the review model of the open document. They only read the text; nothing here
// changes the work or leaves the browser. The rules are the sample's own, so the numbers match it.
import type { Node as PmNode } from "@tiptap/pm/model";

import { CITATION_MARK, wordCount, type ReviewBlock, type ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { holePlaces } from "../marks/marks-model";

/** The sample's two scopes: the whole work, or the chapter at the cursor. */
export type ReviewScope = "all" | "chapter";

/** The most terms the sample lists. */
export const TERMS_SHOWN = 35;

/** Text without the citation marks; the space a mark leaves before a full stop or a comma goes with it. */
const clean = (text: string) => text.replace(new RegExp(`\\s*${CITATION_MARK}\\s*(?=[.,;:!?])`, "gu"), "").replaceAll(CITATION_MARK, " ").replace(/\s+/g, " ").trim();

/** The sample's `sentences`: runs up to a full stop, question or exclamation mark. */
export const sentences = (text: string): string[] => text.match(/[^.!?]+(?:[.!?]+|$)/gu) ?? [text];

/** The sample's `ps`: paragraphs and quotations with text, in the chapter when the scope is one. */
export function reviewBlocks(doc: ReviewDoc, scope: ReviewScope, chapter: number): ReviewBlock[] {
  return doc.blocks.filter((b) => (b.kind === "paragraph" || b.kind === "quote") && clean(b.text) !== "" && (scope === "all" || b.chapter === chapter));
}

const headingOf = (doc: ReviewDoc, block: ReviewBlock, fallback: string) => doc.chapters[block.chapter]?.title.trim() || fallback;

export type OutlineRow = { readonly pos: number; readonly title: string; readonly heading: string; readonly words: number; readonly citations: number };

/** "Prve rečenice": one row per paragraph, its first sentence with the chapter, the words and the citations. */
export function outlineRows(doc: ReviewDoc, scope: ReviewScope, chapter: number, fallback: string): OutlineRow[] {
  return reviewBlocks(doc, scope, chapter).map((block) => {
    const text = clean(block.text);
    return { pos: block.pos, title: (sentences(text)[0] ?? text).trim(), heading: headingOf(doc, block, fallback), words: wordCount(text), citations: block.citations };
  });
}

export type SeamRow = { readonly pos: number; readonly end: string; readonly start: string };

/** "Prijelazi u tekstu": the last sentence of a paragraph with the first of the next; over the whole work only between chapters. */
export function seamRows(doc: ReviewDoc, scope: ReviewScope, chapter: number): SeamRow[] {
  const list = reviewBlocks(doc, scope, chapter);
  const rows: SeamRow[] = [];
  for (let i = 1; i < list.length; i += 1) {
    const before = list[i - 1]!;
    const block = list[i]!;
    if (scope === "all" && before.chapter === block.chapter) continue;
    const a = sentences(clean(before.text));
    const b = sentences(clean(block.text));
    rows.push({ pos: block.pos, end: (a[a.length - 1] ?? "").trim(), start: (b[0] ?? "").trim() });
  }
  return rows;
}

export type TermRow = { readonly term: string; readonly count: number };

/** "Česti pojmovi": the abbreviations, then the words of five letters or more that occur more than once, most often first. */
export function termRows(doc: ReviewDoc, scope: ReviewScope, chapter: number): { abbreviations: string[]; terms: TermRow[] } {
  const raw = reviewBlocks(doc, scope, chapter).map((b) => clean(b.text)).join(" ");
  const abbreviations = [...new Set(raw.match(/\b[A-ZČĆĐŠŽ]{2,12}\b/g) ?? [])];
  const counts = new Map<string, number>();
  for (const token of raw.toLocaleLowerCase("hr").match(/\p{L}{5,}/gu) ?? []) counts.set(token, (counts.get(token) ?? 0) + 1);
  const terms = [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]).slice(0, TERMS_SHOWN).map(([term, count]) => ({ term, count }));
  return { abbreviations, terms };
}

/** The first place of a word after `from` (the first in the work when none follows), as document positions; null when it is not there. */
export function findTerm(doc: PmNode, term: string, from: number): { from: number; to: number } | null {
  const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
  const found: { first?: { from: number; to: number }; next?: { from: number; to: number } } = {};
  doc.descendants((node, pos) => {
    if (found.next || !node.isText || !node.text) return true;
    for (const m of node.text.matchAll(re)) {
      const hit = { from: pos + m.index, to: pos + m.index + m[0].length };
      found.first ??= hit;
      if (hit.from >= from) { found.next = hit; break; }
    }
    return true;
  });
  return found.next ?? found.first ?? null;
}

export type HoleRow = { readonly from: number; readonly to: number; readonly text: string };

/** "Mjesta za dopunu": the places the work marks as still to be filled in. */
export function holeRows(doc: PmNode): HoleRow[] {
  return holePlaces(doc).map((p) => ({ from: p.from, to: p.to, text: doc.textBetween(p.from, p.to, " ", " ").trim() }));
}

// E08: the paragraphs of one chapter, the sources each cites, and the one that holds the caret. Pure reading of the
// document; a paragraph is told apart by its block id, so its note follows it through edits.
import type { Node as PmNode } from "@tiptap/pm/model";

import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop.ts";
import { documentSources } from "../../../../../../src/components/editor/sources/proofs/proof-sources.ts";

export type Paragraph = { readonly block: string; readonly pos: number; readonly label: string; readonly cites: readonly string[] };
export type ChapterParagraphs = { readonly list: readonly Paragraph[]; readonly here: string | null };

export const NO_PARAGRAPHS: ChapterParagraphs = { list: [], here: null };
const LABEL = 48;

export function chapterParagraphs(doc: PmNode, chapterId: string, caret: number): ChapterParagraphs {
  const sources = Array.isArray(doc.attrs.sources) ? documentSources({ attrs: { sources: doc.attrs.sources } }) : [];
  const names = new Map(sources.map((s) => [s.id, s.label]));
  const list: Paragraph[] = [];
  let here: string | null = null;
  let inside = false;
  doc.forEach((node, pos) => {
    const block: unknown = node.attrs[NODE_ID_ATTRIBUTE];
    if (node.type.name === "heading" && Number(node.attrs.level) <= 2) { inside = block === chapterId; return; }
    if (!inside || node.type.name === "heading" || typeof block !== "string" || !block) return;
    const ids = new Set<string>();
    node.descendants((child) => { if (child.type.name === "citation" && typeof child.attrs.sourceId === "string") ids.add(child.attrs.sourceId); });
    const text = node.textContent.replace(/\s+/g, " ").trim();
    list.push({
      block, pos, label: text.length > LABEL ? `${text.slice(0, LABEL - 1).trimEnd()}…` : text,
      cites: [...ids].flatMap((id) => { const name = names.get(id); return name ? [name] : []; }),
    });
    if (caret >= pos && caret < pos + node.nodeSize) here = block;
  });
  return { list, here };
}

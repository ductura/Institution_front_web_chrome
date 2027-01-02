// E08: the paragraphs of one chapter, the sources each cites, and the one that holds the caret. Pure reading of the
// document; a paragraph is told apart by its block id, so its note follows it through edits.
import type { Node as PmNode } from "@tiptap/pm/model";

import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop.ts";
import { documentSources } from "../../../../../../src/components/editor/sources/proofs/proof-sources.ts";
import { sourceIdsOn } from "@/domain/citation/cited-on";

export type Paragraph = { readonly block: string; readonly pos: number; readonly label: string; readonly cites: readonly string[] };
/** `all`: every paragraph block that some chapter shows; a note under any other id has lost its paragraph. */
export type ChapterParagraphs = { readonly list: readonly Paragraph[]; readonly here: string | null; readonly all: readonly string[] };

export const NO_PARAGRAPHS: ChapterParagraphs = { list: [], here: null, all: [] };
const LABEL = 48;

export function chapterParagraphs(doc: PmNode, chapterId: string, caret: number): ChapterParagraphs {
  const sources = Array.isArray(doc.attrs.sources) ? documentSources({ attrs: { sources: doc.attrs.sources } }) : [];
  const names = new Map(sources.map((s) => [s.id, s.label]));
  const list: Paragraph[] = [];
  let here: string | null = null;
  const all: string[] = [];
  let inside = false;
  let chaptered = false;
  doc.forEach((node, pos) => {
    const block: unknown = node.attrs[NODE_ID_ATTRIBUTE];
    if (node.type.name === "heading" && Number(node.attrs.level) <= 2) { inside = block === chapterId; chaptered = true; return; }
    if (!chaptered || node.type.name === "heading" || typeof block !== "string" || !block) return;
    all.push(block);
    if (!inside) return;
    const ids = new Set(sourceIdsOn(node));
    node.descendants((child) => { for (const id of sourceIdsOn(child)) ids.add(id); });
    const text = node.textContent.replace(/\s+/g, " ").trim();
    list.push({
      block, pos, label: text.length > LABEL ? `${text.slice(0, LABEL - 1).trimEnd()}…` : text,
      cites: [...ids].flatMap((id) => { const name = names.get(id); return name ? [name] : []; }),
    });
    if (caret >= pos && caret < pos + node.nodeSize) here = block;
  });
  return { list, here, all };
}

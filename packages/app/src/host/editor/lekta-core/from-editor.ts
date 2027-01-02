// The adapter: the editor's document model (ProseMirror) to the model of the checks. Where Lekta reads OOXML, this
// reads the nodes the editor holds, so what is checked is the live text and not an export of it.
import type { Node } from "@tiptap/pm/model";

import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import { taxaOf } from "./taxa";
import type { CoreBlock, CoreBlockKind, CoreCitation, CoreDoc, CoreFootnote, CoreTaxon, CoreUnsourced } from "./types";
import { sourceIdsOn } from "@/domain/citation/cited-on";

const KIND: Readonly<Record<string, CoreBlockKind>> = {
  heading: "heading", paragraph: "paragraph", bulletItem: "list", listItem: "list", quote: "quote", blockquote: "quote",
  table: "table", image: "figure", figure: "figure",
};

const SOURCE_WORD = /(?<![\p{L}\p{N}])izvor\s*:\s*\S/iu;

/** A source is declared in the element's own field, in its title, or in an "Izvor:" line right under it. */
function declaresSource(doc: Node, node: Node, index: number): boolean {
  const { source, title } = node.attrs;
  if (typeof source === "string" && source.trim() !== "") return true;
  if (typeof title === "string" && SOURCE_WORD.test(title)) return true;
  const next = doc.maybeChild(index + 1);
  return next !== null && next.isTextblock && /^\s*izvor\s*:\s*\S/iu.test(next.textContent);
}

/** One snapshot of the top-level blocks. Never call it on a keystroke: read once on opening, then on request. */
export function coreDocOf(doc: Node): CoreDoc {
  const blocks: CoreBlock[] = [];
  const citations: CoreCitation[] = [];
  const footnotes: CoreFootnote[] = [];
  const taxa: CoreTaxon[] = [];
  const unsourced: CoreUnsourced[] = [];
  const elements = { table: 0, figure: 0 };
  doc.forEach((node, _offset, index) => {
    const kind = KIND[node.type.name] ?? (node.isTextblock ? "paragraph" : null);
    if (kind === null) return;
    for (const taxon of taxaOf(node)) taxa.push({ ...taxon, block: index });
    if (kind === "table" || kind === "figure") {
      const number = ++elements[kind];
      if (!declaresSource(doc, node, index)) unsourced.push({ kind, number, block: index });
    }
    for (const sourceId of sourceIdsOn(node)) citations.push({ block: index, sourceId });
    node.descendants((child) => {
      if (child.type.name === "footnote") footnotes.push({ id: footnotes.length + 1, text: String(child.attrs.text ?? "") });
      for (const sourceId of sourceIdsOn(child)) citations.push({ block: index, sourceId });
      return !child.isInline;
    });
    // Citations are atoms with no text of their own; the words around them are what is checked.
    const text = node.textBetween(0, node.content.size, " ", " ").replace(/\s+/g, " ").trim();
    const level = kind === "heading" ? Math.max(1, Math.min(9, Number(node.attrs.level) || 1)) : undefined;
    blocks.push(level === undefined ? { index, kind, text } : { index, kind, text, level });
  });
  const sources = documentSources({ attrs: { sources: doc.attrs.sources } } as never).map((s) => ({ id: s.id, label: s.label }));
  return { blocks, citations, sources, footnotes, taxa, unsourced };
}

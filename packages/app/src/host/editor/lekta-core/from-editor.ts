// The adapter: the editor's document model (ProseMirror) to the model of the checks. Where Lekta reads OOXML, this
// reads the nodes the editor holds, so what is checked is the live text and not an export of it.
import type { Node } from "@tiptap/pm/model";

import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import { taxaOf } from "./taxa";
import type { CoreBlock, CoreBlockKind, CoreCitation, CoreDoc, CoreFootnote, CoreTaxon } from "./types";

const KIND: Readonly<Record<string, CoreBlockKind>> = {
  heading: "heading", paragraph: "paragraph", bulletItem: "list", listItem: "list", quote: "quote", blockquote: "quote",
  table: "table", image: "figure", figure: "figure",
};

/** One snapshot of the top-level blocks. Never call it on a keystroke: read once on opening, then on request. */
export function coreDocOf(doc: Node): CoreDoc {
  const blocks: CoreBlock[] = [];
  const citations: CoreCitation[] = [];
  const footnotes: CoreFootnote[] = [];
  const taxa: CoreTaxon[] = [];
  doc.forEach((node, _offset, index) => {
    const kind = KIND[node.type.name] ?? (node.isTextblock ? "paragraph" : null);
    if (kind === null) return;
    for (const taxon of taxaOf(node)) taxa.push({ ...taxon, block: index });
    node.descendants((child) => {
      if (child.type.name === "footnote") footnotes.push({ id: footnotes.length + 1, text: String(child.attrs.text ?? "") });
      if (child.type.name === "citation" && typeof child.attrs.sourceId === "string") citations.push({ block: index, sourceId: child.attrs.sourceId });
      return !child.isInline;
    });
    // Citations are atoms with no text of their own; the words around them are what is checked.
    const text = node.textBetween(0, node.content.size, " ", " ").replace(/\s+/g, " ").trim();
    const level = kind === "heading" ? Math.max(1, Math.min(9, Number(node.attrs.level) || 1)) : undefined;
    blocks.push(level === undefined ? { index, kind, text } : { index, kind, text, level });
  });
  const sources = documentSources({ attrs: { sources: doc.attrs.sources } } as never).map((s) => ({ id: s.id, label: s.label }));
  return { blocks, citations, sources, footnotes, taxa };
}

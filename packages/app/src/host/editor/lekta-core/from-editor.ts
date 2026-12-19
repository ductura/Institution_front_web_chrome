// The adapter: the editor's document model (ProseMirror) to the model of the checks. Where Lekta reads OOXML, this
// reads the nodes the editor holds, so what is checked is the live text and not an export of it.
import type { Node } from "@tiptap/pm/model";

import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import type { CoreBlock, CoreBlockKind, CoreCitation, CoreDoc, CoreLink } from "./types";

const KIND: Readonly<Record<string, CoreBlockKind>> = {
  heading: "heading", paragraph: "paragraph", bulletItem: "list", listItem: "list", quote: "quote", blockquote: "quote",
  table: "table", image: "figure", figure: "figure",
};

/** One snapshot of the top-level blocks. Never call it on a keystroke: read once on opening, then on request. */
export function coreDocOf(doc: Node): CoreDoc {
  const blocks: CoreBlock[] = [];
  const citations: CoreCitation[] = [];
  const links: CoreLink[] = [];
  doc.forEach((node, _offset, index) => {
    const kind = KIND[node.type.name] ?? (node.isTextblock ? "paragraph" : null);
    if (kind === null) return;
    // Adjacent text under the same link is one link, however many marks split it.
    let open: { address: string; text: string } | null = null;
    const close = () => { if (open) links.push({ block: index, href: open.address, text: open.text.trim() }); open = null; };
    node.descendants((child) => {
      if (child.type.name === "citation" && typeof child.attrs.sourceId === "string") citations.push({ block: index, sourceId: child.attrs.sourceId });
      if (!child.isInline) return true;
      const link = child.marks.find((m) => m.type.name === "link");
      const href = link ? String(link.attrs.href ?? "") : null;
      if (href === null) { close(); return false; }
      if (open && open.address === href) open.text += child.text ?? "";
      else { close(); open = { address: href, text: child.text ?? "" }; }
      return false;
    });
    close();
    // Citations are atoms with no text of their own; the words around them are what is checked.
    const text = node.textBetween(0, node.content.size, " ", " ").replace(/\s+/g, " ").trim();
    const level = kind === "heading" ? Math.max(1, Math.min(9, Number(node.attrs.level) || 1)) : undefined;
    blocks.push(level === undefined ? { index, kind, text } : { index, kind, text, level });
  });
  const sources = documentSources({ attrs: { sources: doc.attrs.sources } } as never).map((s) => ({ id: s.id, label: s.label }));
  return { blocks, citations, sources, links };
}

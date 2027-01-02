// R-79: the places of a document that can cite a source, in the order a reader meets them. A table has no inline
// children, so a reader of `children` alone would drop the sources its cells name.
import { cellCitationsOf, type DocumentNodeV4, type InlineNodeV4 } from "../document/schema";

export type CitingBlock = { readonly children: readonly InlineNodeV4[] };

/** A paragraph of a box stands for itself, and so does each citation of a table: two cells are never one run of citations. */
export function citingBlocks(nodes: readonly DocumentNodeV4[]): CitingBlock[] {
  return nodes.flatMap((node): CitingBlock[] => {
    if (node.type === "box") return citingBlocks(node.children);
    if (node.type === "table") return cellCitationsOf(node).map((own) => ({ children: [own as InlineNodeV4] }));
    return "children" in node && Array.isArray(node.children) ? [node as CitingBlock] : [];
  });
}

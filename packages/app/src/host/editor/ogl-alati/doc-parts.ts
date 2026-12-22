// ED-OGL-7: the parts of a ProseMirror document that the tools count and export: the top level blocks and every
// footnote (a footnote lives inside the text, so it is collected from anywhere in the tree).
import type { CountNode } from "./word-count";

export type DocParts = { readonly blocks: readonly CountNode[]; readonly footnotes: readonly CountNode[] };

export function docParts(doc: CountNode | null | undefined): DocParts {
  const blocks = doc?.content ?? [];
  const footnotes: CountNode[] = [];
  const walk = (node: CountNode) => {
    if (node.type === "footnote") { footnotes.push(node); return; }
    for (const kid of node.content ?? []) walk(kid);
  };
  for (const block of blocks) walk(block);
  return { blocks, footnotes };
}

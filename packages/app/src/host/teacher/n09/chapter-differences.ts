import { nodeText, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import type { comparePages, Highlight } from "./comparison";

type Nodes = readonly DocumentNodeV3[];

/** One chapter in two versions. `before` and `after` hold its own blocks, without its subchapters; an absent side is empty. */
export type ChapterDifference = {
  /** Heading id, or `START` for the text before the first heading. */
  key: string; label: string | null; before: Nodes; after: Nodes;
  added: number; removed: number;
  /** Also true for a change of formatting, picture or order, which adds and removes no text. */
  changed: boolean;
};

export const START = "start";

function sectionsOf(nodes: Nodes) {
  const sections = new Map<string, { label: string | null; nodes: DocumentNodeV3[] }>();
  let current: DocumentNodeV3[] | null = null;
  for (const node of nodes) {
    const label = node.type === "heading" ? nodeText(node).trim() : "";
    if (label || current === null) sections.set(label ? node.id : START, { label: label || null, nodes: current = [] });
    current.push(node);
  }
  return sections;
}

const sameNode = (a: DocumentNodeV3, b: DocumentNodeV3 | undefined) => a === b || (b !== undefined
  && JSON.stringify([a, replayRichBlock(a)]) === JSON.stringify([b, replayRichBlock(b)]));

const characters = (nodes: Nodes, highlights: ReadonlyMap<string, Highlight[]>) => nodes.reduce((sum, node) => {
  const text = nodeText(node);
  return (highlights.get(node.id) ?? []).reduce((n, { from, to }) => n + [...text.slice(from, to)].length, sum);
}, 0);

/** Chapters of both versions in the order of the later one; a chapter only in the earlier version follows its old neighbour. */
export function chapterDifferences(before: Nodes, after: Nodes, differences: ReturnType<typeof comparePages>): ChapterDifference[] {
  const left = sectionsOf(before);
  const right = sectionsOf(after);
  const order = [...right.keys()];
  let previous = -1;
  for (const key of left.keys()) {
    const at = order.indexOf(key);
    if (at >= 0) previous = at;
    else order.splice(++previous, 0, key);
  }
  return order.map((key) => {
    const a = left.get(key)?.nodes ?? [];
    const b = right.get(key)?.nodes ?? [];
    return {
      key, label: (right.get(key) ?? left.get(key))!.label, before: a, after: b,
      added: characters(b, differences.right), removed: characters(a, differences.left),
      changed: a.length !== b.length || a.some((node, i) => !sameNode(node, b[i])),
    };
  });
}

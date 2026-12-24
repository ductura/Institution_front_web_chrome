import type { Node } from "@tiptap/pm/model";

// ED-CIJELI (prototype rules.js:79 "rupe"): the places the student left for later, marked [?] or [izvor].
const HOLE = /\[(?:\?|izvor)\]/giu;

/** Document positions of every unresolved hole, in reading order. */
export const holePositions = (doc: Node): number[] => holeRanges(doc).map((hole) => hole.from);

type Hole = { readonly from: number; readonly to: number };

function holeRanges(doc: Node): Hole[] {
  const out: Hole[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (const m of node.text.matchAll(HOLE)) out.push({ from: pos + m.index, to: pos + m.index + m[0].length });
  });
  return out;
}

/** The first hole after `after`, else the first of the work, so pressing again goes round all of them; null when there is none. */
export function nextHole(doc: Node, after: number): Hole | null {
  const holes = holeRanges(doc);
  return holes.find((hole) => hole.from >= after) ?? holes[0] ?? null;
}

/** Croatian count form, as the prototype's plural with "mjesto" for one and "mjesta" otherwise. */
export const placesWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "mjesto" : "mjesta");

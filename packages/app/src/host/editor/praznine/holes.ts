import type { Node } from "@tiptap/pm/model";

// ED-CIJELI (prototype rules.js:79 "rupe"): the places the student left for later, marked [?] or [izvor].
const HOLE = /\[(?:\?|izvor)\]/giu;

/** Document positions of every unresolved hole, in reading order. */
export const holePositions = (doc: Node, within: HoleScope = null): number[] =>
  inScope(doc, within).map((hole) => hole.from);

type Hole = { readonly from: number; readonly to: number };

type HoleScope = { readonly start: number; readonly end: number } | null;

// ProseMirror documents are immutable. Reuse the scan for the count, clicks and view-only transactions.
const scans = new WeakMap<Node, readonly Hole[]>();
function holeRanges(doc: Node): readonly Hole[] {
  const cached = scans.get(doc);
  if (cached) return cached;
  const out: Hole[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (const m of node.text.matchAll(HOLE)) out.push({ from: pos + m.index, to: pos + m.index + m[0].length });
  });
  scans.set(doc, out);
  return out;
}

function inScope(doc: Node, within: HoleScope): readonly Hole[] {
  const all = holeRanges(doc);
  return within === null ? all : all.filter((hole) => hole.from >= within.start && hole.to <= within.end);
}

/** The first hole after `after`, else the first in the same scope, so pressing again goes round all of them; null when there is none. */
export function nextHole(doc: Node, after: number, within: HoleScope = null): Hole | null {
  const holes = inScope(doc, within);
  return holes.find((hole) => hole.from >= after) ?? holes[0] ?? null;
}

/** Croatian count form, as the prototype's plural with "mjesto" for one and "mjesta" otherwise. */
export const placesWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "mjesto" : "mjesta");

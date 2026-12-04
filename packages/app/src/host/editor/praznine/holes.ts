import type { Node } from "@tiptap/pm/model";

// ED-CIJELI (prototype rules.js:79 "rupe"): the places the student left for later, marked [?] or [izvor].
const HOLE = /\[(?:\?|izvor)\]/giu;

/** Document positions of every unresolved hole, in reading order. */
export function holePositions(doc: Node): number[] {
  const out: number[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (const m of node.text.matchAll(HOLE)) out.push(pos + (m.index ?? 0));
  });
  return out;
}

/** Croatian count form, as the prototype's plural with "mjesto" for one and "mjesta" otherwise. */
export const placesWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "mjesto" : "mjesta");

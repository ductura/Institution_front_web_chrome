// Dio 0 (one sheet for three views): a teacher's comment place is a block id and offsets into the block's text, where an
// inline atom (citation, footnote, formula, cross reference) takes no offset (`blockText`) and a line break takes one. These map such a place to the
// positions of the read-only editor and back, so the comment marks and the teacher's selection keep their meaning.
import type { Node as PmNode } from "@tiptap/pm/model";

import type { TextRange } from "@/components/teacher/comment-place";

const NODE_ID = "nodeId";

/** The text block with this canonical id and its position, or null. */
function blockById(doc: PmNode, nodeId: string): { node: PmNode; pos: number } | null {
  let found: { node: PmNode; pos: number } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.isTextblock && node.attrs[NODE_ID] === nodeId) found = { node, pos };
    return !node.isTextblock;
  });
  return found;
}

/** The characters of the block's text an inline node holds: a line break is one \n, an atom none. */
const textLength = (node: PmNode): number => (node.isText ? node.text!.length : node.type.name === "hardBreak" ? 1 : 0);

/** The editor position of `offset` characters of text into the block at `pos`; atoms are stepped over. */
function positionAt(block: PmNode, pos: number, offset: number, side: "start" | "end"): number {
  let left = offset;
  let at = pos + 1;
  for (let i = 0; i < block.childCount; i += 1) {
    const child = block.child(i);
    const length = textLength(child);
    // A start lands after an atom at its offset, an end before it, so a mark never takes an atom in at its edges.
    if (length > 0 && (left < length || (left === length && side === "end"))) return at + left;
    left -= length;
    at += child.nodeSize;
  }
  return at;
}

/** The editor range of a comment place, or null when its block is not in this text. */
export function editorRangeOf(doc: PmNode, range: TextRange): { from: number; to: number } | null {
  const block = blockById(doc, range.nodeId);
  if (!block || range.end <= range.start) return null;
  const from = positionAt(block.node, block.pos, range.start, "start");
  const to = positionAt(block.node, block.pos, range.end, "end");
  return to > from ? { from, to } : null;
}

/** The text offset of an editor position inside the block at `pos`. */
function offsetAt(block: PmNode, pos: number, at: number): number {
  let offset = 0;
  let cursor = pos + 1;
  for (let i = 0; i < block.childCount && cursor < at; i += 1) {
    const child = block.child(i);
    offset += Math.min(textLength(child), at - cursor);
    cursor += child.nodeSize;
  }
  return offset;
}

/** The comment place of an editor selection, or null unless both ends lie in one block with an id. */
export function textRangeOf(doc: PmNode, from: number, to: number): TextRange | null {
  if (to <= from) return null;
  const $from = doc.resolve(from);
  const $to = doc.resolve(to);
  const block = $from.parent;
  const nodeId = block.attrs[NODE_ID];
  if (!block.isTextblock || block !== $to.parent || typeof nodeId !== "string") return null;
  const pos = $from.before();
  // The id was the canonical block's own, carried into the editor by the interop.
  return { nodeId: nodeId as TextRange["nodeId"], start: offsetAt(block, pos, from), end: offsetAt(block, pos, to) };
}

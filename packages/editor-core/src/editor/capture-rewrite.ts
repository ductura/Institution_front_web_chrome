/**
 * How evidence capture writes one editor step in `ductus-edit-steps-v1`
 * (F-8 step 3d-1b, DAN-282; contract #476 `issuecomment-6383232090`).
 *
 * Pure: the step's own ProseMirror JSON and the document the server's
 * replayer will hold before it (`doc`) go in, the steps to write come out.
 * Block ids are left to the caller, which gives every block still without
 * one the id the identity plugin decided, by an `attr` step at the end of the
 * change. The caller applies every written step and refuses the change when
 * the document it ends with is not the editor's, so a rewrite here can only
 * turn a change that would be refused into one that replays, never change
 * what the document holds.
 *
 * Each rewrite below is for a change the plain form cannot write, because
 * the identity plugin leaves the id with the text while ProseMirror leaves it
 * with the block in front (the rules of replay #391 named in brackets):
 *   - Enter at the start of a block with text: written as a new empty block
 *     in front of it (`attr_identity`);
 *   - a selection from the start of a block into a later one, replaced or
 *     removed: written as the removal of the selection, end first, then the
 *     new text (`attr_identity`). The same covers Backspace into an empty
 *     block in front of one with text (Undo of the first rewrite): the
 *     empty block is removed;
 *   - blocks put in at the start of a block (Undo of the second, a paste):
 *     written as the new blocks in front of it and the text of the last at its
 *     start (`attr_identity`), then its type change if the last is of another
 *     kind (paragraphs pasted in front of a heading);
 *   - a selection of whole blocks from the start of the document, replaced
 *     (Ctrl+A, then Backspace, typing or pasting): written as the new blocks
 *     in front, then the removal of the old ones (not canonical otherwise);
 *   - an atom block (table, image, formula, page break) put in at an edge of a
 *     text block: written as the closed block at the boundary, without the
 *     block edge the editor's step takes out and puts back;
 *   - an atom block put in inside a box, which holds only paragraphs: the box
 *     is divided around it (`atBoxEdge`, `insideBox`);
 *   - text blocks put in where no text block stands in front (`insertBlocks`);
 *   - blocks whose last one takes in the text of a later block with other attributes (alignment, indent, level,
 *     version): written as the block that stood there, then its new attributes (`intoLaterBlock`).
 * Every other step keeps its form and only gets the ids the format asks for:
 * the id of the block it continues on an open side of a slice or around a
 * `replaceAround` (`open_start_block`, `open_end_block`,
 * `replace_around_identity`), and `null` on every new block.
 */

import { Slice, type Node as PmNode, type ResolvedPos, type Schema } from "@tiptap/pm/model";
import { Step } from "@tiptap/pm/transform";

type Json = Record<string, unknown>;
export type BlockJson = { type: string; attrs: Record<string, unknown>; content?: unknown[] };
type SliceJson = { content: BlockJson[]; openStart?: number; openEnd?: number };

/** Thrown when a step cannot be written; the caller refuses the change. */
export class UnwritableStep extends Error {}

/**
 * The text block a position lies in. In v1 to v3 that is a child of the
 * document (depth 1); in v4 it can also be a paragraph in a box (depth 2).
 */
const blockAt = ($pos: ResolvedPos): PmNode | null => ($pos.depth >= 1 && $pos.parent.isTextblock ? $pos.parent : null);

/** The block's markup as a slice writes it: type and attributes, no content. */
export const markup = (block: PmNode, nodeId: unknown): BlockJson =>
  block.type.create({ ...block.attrs, nodeId }).toJSON() as BlockJson;

/** Same type and level; the id is not compared. */
const sameKind = (a: BlockJson, b: PmNode) => a.type === b.type.name && a.attrs.level === b.attrs.level;

/** Blocks without text, open on both sides: a slice that only divides a block. An atom block among them is content. */
const isSplit = (slice: SliceJson, schema: Schema) =>
  slice.openStart === 1 && slice.openEnd === 1 &&
  slice.content.every((item) => !("content" in item) && schema.nodes[item.type]?.isTextblock === true);

/** v4: the blocks the format takes closed at any boundary (contract §9, point 3): atom blocks, boxes, code blocks. */
const isWhole = (item: BlockJson, schema: Schema) => {
  const type = schema.nodes[item.type];
  return type !== undefined && type.isBlock && (!type.isTextblock || type.name === "codeBlock");
};

const sizeOf = (blocks: readonly BlockJson[], schema: Schema) =>
  blocks.reduce((sum, item) => sum + schema.nodeFromJSON(item).nodeSize, 0);

/**
 * The block with new blocks inside: the paragraphs of a box the slice brings are as new as the box, so none keeps an
 * id it carried in (Undo of a removed box). The editor's ids come back in `attr` steps, at every depth.
 */
const newInside = (item: BlockJson): BlockJson => {
  const inside = item.content as Partial<BlockJson>[] | undefined;
  if (!inside?.some(({ attrs }) => attrs !== undefined && "nodeId" in attrs)) return item;
  return { ...item, content: asNew(inside as BlockJson[]) };
};

/** The blocks as new ones: none, at any depth, keeps an id it carried in. */
export const asNew = (blocks: readonly BlockJson[]): BlockJson[] =>
  blocks.map((item) => ({ ...newInside(item), attrs: { ...item.attrs, nodeId: null } }));

export const replaceStep = (from: number, to: number, slice?: SliceJson): Json => ({ stepType: "replace", from, to, ...(slice && { slice }) });

/**
 * A slice of blocks, not of inline content. An inline slice can start with an inline atom (a citation put in
 * with its space after it), so the first node's kind is read from the schema, not from whether it is text.
 */
const isBlockSlice = (slice: SliceJson | undefined, $pos: ResolvedPos): slice is SliceJson => {
  const first = slice?.content[0];
  if (!first) return false;
  const type = $pos.doc.type.schema.nodes[first.type];
  return type === undefined ? first.type !== "text" : !type.isInline;
};

/** The steps that write `json`, a step the editor applied to the document `doc` holds. */
export function writtenSteps(doc: PmNode, json: Json): Json[] {
  if (json.stepType === "replaceAround") return [aroundWithId(doc, json)];
  if (json.stepType !== "replace") return [json];
  const from = json.from as number;
  const to = json.to as number;
  const slice = json.slice as SliceJson | undefined;
  const $from = doc.resolve(from);
  const $to = doc.resolve(to);
  return (
    enterAtStart($from, to, slice) ??
    wholeBlocks($from, $to, slice) ??
    atomOverAtom($from, $to, slice) ??
    openAtBlockEdge($from, $to, slice) ??
    atBoxEdge($from, $to, slice) ??
    insideBox($from, $to, slice) ??
    fromBlockStart($from, $to, slice) ??
    blocksAtBlockStart($from, $to, slice) ??
    closedBlocksAfterBlock($from, to, slice) ??
    intoLaterBlock(json, $from, $to, slice) ?? [withSliceIds(json, $from, $to, slice)]
  );
}

/**
 * EVID-DROP-NOVI-BLOK: closed blocks put in between two blocks or after the last one (text dropped or pasted
 * below a heading lands as a paragraph of its own). The format writes no closed text block after a block, so the
 * change was refused and evidence stopped. Blocks it takes closed keep the plain form.
 */
function closedBlocksAfterBlock($from: ResolvedPos, to: number, slice: SliceJson | undefined): Json[] | null {
  if (
    to !== $from.pos || to === 0 || $from.parent.isTextblock || !isBlockSlice(slice, $from) || slice.openStart || slice.openEnd ||
    slice.content.every((item) => isWhole(item, $from.doc.type.schema))
  ) {
    return null;
  }
  return insertBlocks($from.doc, to, asNew(slice.content));
}

/**
 * An atom block put over one of another kind (a formula over a selected page break): the format lets only the same
 * kind continue it, so it is written as the new block in front and the removal of the old one.
 */
function atomOverAtom($from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  const old = $from.nodeAfter;
  if (
    $to.pos - $from.pos !== 1 || !old?.isAtom || old.isInline || !isBlockSlice(slice, $from) || slice.openStart || slice.openEnd ||
    (slice.content.length === 1 && slice.content[0]!.type === old.type.name)
  ) {
    return null;
  }
  return replaceBlocks($from.doc, $from.pos, $to.pos, asNew(slice.content));
}

/** Whole blocks of the range `from` to `to`, both block boundaries, replaced by new ones: those first, then the removal. */
function replaceBlocks(doc: PmNode, from: number, to: number, blocks: BlockJson[]): Json[] {
  const steps = blocks.length > 0 ? insertBlocks(doc, from, blocks) : [];
  const size = sizeOf(blocks, doc.type.schema);
  if (to > from) steps.push(replaceStep(from + size, to + size));
  return steps;
}

/**
 * A slice open on one side only, where the range takes the edge of a text block and the slice puts it back: an atom
 * block put in at the end of a paragraph takes its end, one put in at its start takes its start. Written without
 * that edge, as the change between the blocks, and the text the open block brings in a step of its own. An open
 * start is never canonical; an open end only here, every other one keeps its form.
 */
function openAtBlockEdge($from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  if (!isBlockSlice(slice, $from) || !!slice.openStart === !!slice.openEnd) return null;
  const { doc } = $from;
  if (slice.openStart === 1) {
    if (!blockAt($from) || $to.depth !== $from.depth - 1) return null;
    const [first, ...rest] = slice.content;
    // The blocks behind come first, so the positions in front still hold.
    const steps = replaceBlocks(doc, $from.after(), $to.pos, asNew(rest));
    if ($from.pos < $from.end() || first!.content) {
      steps.push(replaceStep($from.pos, $from.end(), first!.content && { content: first!.content as BlockJson[] }));
    }
    return steps;
  }
  const block = blockAt($to);
  const last = slice.content.at(-1)!;
  if (slice.openEnd !== 1 || !block || $to.parentOffset !== 0 || $from.depth !== $to.depth - 1 || last.content || !sameKind(last, block)) return null;
  const width = $to.pos - $from.pos;
  if (width !== 1 && !(width === 2 && slice.content.length === 1)) return null;
  return replaceBlocks(doc, $from.pos, $to.before(), asNew(slice.content.slice(0, -1)));
}

const isBox = (node: PmNode) => node.type.name === "box";

/** `openAtBlockEdge` for a box: blocks put in behind its last paragraph or in front of its first, which stays in it. */
function atBoxEdge($from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  if (!isBlockSlice(slice, $from) || !!slice.openStart === !!slice.openEnd) return null;
  const { doc } = $from;
  if (slice.openStart) {
    if ($to.depth !== 0 || $from.depth !== slice.openStart || !isBox($from.node(1))) return null;
    const [first, ...rest] = slice.content;
    const inside = (first!.content ?? []) as BlockJson[];
    const steps = replaceBlocks(doc, $from.after(1), $to.pos, asNew(rest));
    // The box's paragraphs behind the position, put back as new ones.
    if (slice.openStart === 1) return [...steps, ...replaceBlocks(doc, $from.pos, $from.end(1), asNew(inside))];
    if (inside.length !== 1 || $from.after() !== $from.end(1)) return null;
    const { content } = inside[0]!;
    if ($from.pos < $from.end() || content) steps.push(replaceStep($from.pos, $from.end(), content && { content: content as BlockJson[] }));
    return steps;
  }
  const inside = (slice.content.at(-1)!.content ?? []) as BlockJson[];
  if (
    slice.openEnd !== 2 || $from.depth !== 0 || $to.depth !== 2 || !isBox($to.node(1)) || $to.pos !== $to.start(1) + 1 ||
    inside.length !== 1 || inside[0]!.content
  ) {
    return null;
  }
  return replaceBlocks(doc, $from.pos, $to.before(1), asNew(slice.content.slice(0, -1)));
}

/**
 * Blocks put in inside a box, whose two parts become boxes of their own. The format opens a slice one block deep, so
 * it is written as the box taken off its paragraphs, the blocks put in among them and a new box put around each part:
 * no paragraph is written again.
 */
function insideBox($from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  if (!isBlockSlice(slice, $from) || !slice.openStart || !slice.openEnd || $from.depth !== slice.openStart || $to.depth !== slice.openEnd) return null;
  const box = $from.node(1);
  const start = $from.before(1);
  if (!isBox(box) || $to.before(1) !== start || slice.content.length < 3) return null;
  const { doc } = $from;
  const { schema } = doc.type;
  const [front, back] = [slice.content[0]!, slice.content.at(-1)!].map((item) => (item.content ?? []) as BlockJson[]);
  const between = slice.content.slice(1, -1);
  const bare = doc.replace(start, start + box.nodeSize, new Slice(box.content, 0, 0));
  const [openStart, openEnd] = [slice.openStart - 1, slice.openEnd - 1];
  const inner = replaceStep($from.pos - 1, $to.pos - 1, {
    content: [...front!, ...between, ...back!], ...(openStart && { openStart }), ...(openEnd && { openEnd }),
  });
  const wrap = (from: number, to: number): Json => ({
    stepType: "replaceAround", from, to, gapFrom: from, gapTo: to, insert: 1, structure: true, slice: { content: [markup(box, null)] },
  });
  const first = $from.pos - 1 + sizeOf(front!, schema) - openStart;
  const second = first + sizeOf(between, schema);
  // Behind the range the box holds what it did.
  const end = second + sizeOf(back!, schema) - openEnd + ($to.end(1) - $to.pos);
  return [
    { stepType: "replaceAround", from: start, to: start + box.nodeSize, gapFrom: start + 1, gapTo: start + box.nodeSize - 1, insert: 0, structure: true },
    ...writtenSteps(bare, inner),
    wrap(second, end),
    wrap(start, first),
  ];
}

/**
 * Two steps of one change that leave a text block behind the atom block at the end of the document, or take it away
 * again (Undo), as the editor's steps to write instead; null for any other pair. On its own the new last block would
 * have only an atom block in front, where the format writes no text block.
 *   - The empty block that was last is replaced by the atom block and the same empty block put behind it (or both
 *     taken back): the block never left, so only the atom block goes in (or out) in front of it. Only when the
 *     identity plugin also left it its id (`lastId`, the last block's after the change).
 *   - An atom block that was last is replaced: the new one behind it, then the removal.
 *   - Any other last text block: the new block goes in behind it first, then the atom block between the two.
 */
export function lastBlockSteps(doc: PmNode, step: Json, next: Json, lastId: unknown): Json[] | null {
  const { schema } = doc.type;
  const size = doc.content.size;
  const kept = doc.lastChild;
  const [put, then] = [step.slice, next.slice] as (SliceJson | undefined)[];
  if (step.stepType !== "replace" || next.stepType !== "replace" || step.to !== size || !kept) return null;
  const from = step.from as number;
  const nextFrom = next.from as number;
  const last = put?.content.at(-1);
  if (!then || then.openStart || then.openEnd || !then.content.every((item) => schema.nodes[item.type]?.isTextblock)) return null;
  const [only] = then.content;
  const same = then.content.length === 1 && kept.content.size === 0 && (kept.attrs.nodeId === null || kept.attrs.nodeId === lastId) &&
    schema.nodeFromJSON({ ...only!, attrs: { ...only!.attrs, nodeId: kept.attrs.nodeId } }).eq(kept);
  const end = size - kept.nodeSize;
  if (put && !put.openEnd && last && schema.nodes[last.type]?.isAtom && !schema.nodes[last.type]!.isInline) {
    const after = from + sizeOf(put.content, schema) - (put.openStart ?? 0);
    if (nextFrom !== after || next.to !== after) return null;
    // A last atom block replaced by another: the identity plugin names the new one, so it does not continue the old.
    if (kept.isAtom && from === end && !put.openStart) return [replaceStep(size, size, put), replaceStep(from, size), next];
    if (!kept.isTextblock) return null;
    return same && from <= end ? [{ ...step, to: end }] : [{ ...next, from: size, to: size }, step];
  }
  if (same && kept.isTextblock && !put && from === end && next.to === end && nextFrom < end && doc.resolve(end).nodeBefore?.isAtom) {
    return [replaceStep(nextFrom, end)];
  }
  return null;
}

/** The step that gives `block`, now at `pos` with content of `size`, the kind `to` and leaves it its id; none if it has it. */
export function typeChange(block: PmNode, to: BlockJson, pos: number, size: number): Json[] {
  const { schema } = block.type;
  const wrapper = { type: to.type, attrs: { ...to.attrs, nodeId: block.attrs.nodeId } };
  if (schema.nodeFromJSON(wrapper).sameMarkup(block)) return [];
  const [gapFrom, gapTo] = [pos + 1, pos + 1 + size];
  return [{ stepType: "replaceAround", from: pos, to: gapTo + 1, gapFrom, gapTo, insert: 1, slice: { content: [wrapper] }, structure: true }];
}

/** `replaceAround` keeps the block it wraps, id included: the wrapper carries that id. */
function aroundWithId(doc: PmNode, json: Json): Json {
  const block = doc.nodeAt(json.from as number);
  const slice = json.slice as SliceJson | undefined;
  // v4: the lift of blocks out of a box has no slice, and the wrap makes a new box without an id.
  if (!slice) return json;
  const wrapper = slice.content[0]!;
  if (json.gapFrom === json.from) {
    return { ...json, slice: { ...slice, content: [{ ...wrapper, attrs: { ...wrapper.attrs, nodeId: null } }] } };
  }
  if (!block) throw new UnwritableStep();
  return { ...json, slice: { ...slice, content: [{ ...wrapper, attrs: { ...wrapper.attrs, nodeId: block.attrs.nodeId } }] } };
}

/**
 * Enter at the start of a block with text: ProseMirror leaves the empty part
 * in front with the block's markup and the identity plugin names it, while
 * the text keeps its id. Written as a new empty block of the same kind in
 * front: at the start of the document a closed block, elsewhere a split at
 * the end of the block before (the format writes no closed block after one).
 */
function enterAtStart($from: ResolvedPos, to: number, slice: SliceJson | undefined): Json[] | null {
  const block = blockAt($from);
  if (
    !block || to !== $from.pos || $from.parentOffset !== 0 || block.content.size === 0 ||
    !isBlockSlice(slice, $from) || slice.content.length !== 2 || !isSplit(slice, $from.doc.type.schema) || !sameKind(slice.content[1]!, block)
  ) {
    return null;
  }
  return insertBlocks($from.doc, $from.before(), [markup(block, null)]);
}

/**
 * New blocks, none with an id, at the block boundary `at`; what stands around them stays as it is. Closed at the
 * start of the document, and anywhere when the format takes every one of them closed. It writes no closed text block
 * after a block, so elsewhere they are a split of a text block whose open end is the last of them (atom blocks
 * behind that one closed again):
 *   - of the text block in front, at its end;
 *   - without one, of the text block behind, at its start: its text goes to the open end, which gets the id back at
 *     the end of the change, and the emptied front is removed;
 *   - between atom blocks, or behind the last one, of an empty code block put in for it and removed.
 */
export function insertBlocks(doc: PmNode, at: number, blocks: BlockJson[]): Json[] {
  const { schema } = doc.type;
  if (at === 0 || blocks.every((item) => isWhole(item, schema))) return [replaceStep(at, at, { content: blocks })];
  const split = (pos: number, content: BlockJson[]): Json => {
    const slice: SliceJson = { content, openStart: 1, openEnd: 1 };
    return { ...replaceStep(pos, pos, slice), ...(isSplit(slice, schema) ? { structure: true } : {}) };
  };
  const behind = (end: number, front: BlockJson): Json[] => {
    const count = blocks.findLastIndex((item) => schema.nodes[item.type]?.isTextblock) + 1;
    const [open, closed] = [blocks.slice(0, count), blocks.slice(count)];
    const steps = [split(end - 1, [front, ...open])];
    const next = end + sizeOf(open, schema);
    if (closed.length > 0) steps.push(replaceStep(next, next, { content: closed }));
    return steps;
  };
  const { nodeBefore, nodeAfter } = doc.resolve(at);
  if (nodeBefore?.isTextblock) return behind(at, markup(nodeBefore, nodeBefore.attrs.nodeId));
  if (nodeAfter?.isTextblock) {
    return [split(at + 1, [markup(nodeAfter, nodeAfter.attrs.nodeId), ...blocks, markup(nodeAfter, null)]), replaceStep(at, at + 2)];
  }
  const carrier = schema.nodes.codeBlock?.create();
  if (!carrier) throw new UnwritableStep();
  const front = markup(carrier, null);
  return [replaceStep(at, at, { content: [front] }), ...behind(at + 2, front), replaceStep(at, at + 2)];
}

/**
 * Blocks put in at the start of a block, open on both sides (Undo of a
 * selection from the start of a block replaced or removed, a paste of
 * several blocks there): ProseMirror leaves the block's markup on the first
 * new block and the last block of the slice on the block's own text, which
 * keeps its id. Written as the new blocks in front of the block, after the
 * removal of what the range held, and the text of the last one at its
 * start. A block left without text is removed after the new blocks, all of
 * which are new.
 */
function blocksAtBlockStart($from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  const block = blockAt($from);
  if (
    !block || $from.parentOffset !== 0 || !blockAt($to) || $to.before() !== $from.before() ||
    !isBlockSlice(slice, $from) || slice.openStart !== 1 || slice.openEnd !== 1 || slice.content.length < 2 || isSplit(slice, $from.doc.type.schema)
  ) {
    return null;
  }
  const items = asNew(slice.content);
  items[0] = { ...items[0]!, type: block.type.name, attrs: { ...block.attrs, nodeId: null } };
  const { doc } = $from;
  if ($to.parentOffset === block.content.size) {
    return replaceBlocks(doc, $from.before(), $from.after(), items);
  }
  const last = items.pop()!;
  if (!doc.type.schema.nodes[last.type]?.isTextblock) return null;
  const steps: Json[] = $to.pos > $from.pos ? [{ stepType: "replace", from: $from.pos, to: $to.pos }] : [];
  steps.push(...insertBlocks(doc, $from.before(), items));
  const start = $from.pos + sizeOf(items, doc.type.schema);
  // The text takes the kind of the last new block (a paragraph pasted in front of a heading), and takes it before the
  // new text goes in: the kind it had may not hold that (a heading takes no footnote), the one it gets does.
  const size = block.content.size - ($to.pos - $from.pos);
  // With no text block in front the text went to a new block, which has no id until the end of the change.
  const held = steps.reduce((now, step) => Step.fromJSON(doc.type.schema, step).apply(now).doc ?? now, doc).nodeAt(start - 1);
  if (!held) throw new UnwritableStep();
  steps.push(...typeChange(held, last, start - 1, size));
  if (last.content) steps.push({ stepType: "replace", from: start, to: start, slice: { content: last.content } });
  return steps;
}

/**
 * Whole blocks replaced by closed blocks (including pasting into an empty
 * paragraph after another block and undoing that paste, or the Undo of an
 * atom block put in place of an empty paragraph): the new blocks go in front,
 * then the old ones are removed. None of them keeps an id. After the start of
 * the document the blocks the format takes closed keep the plain form.
 */
function wholeBlocks($from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  const { doc, pos: from } = $from;
  if ($to.depth !== 0 || $to.pos <= from || !isBlockSlice(slice, $to) || slice.openStart || slice.openEnd) {
    return null;
  }
  if (from > 0 && ($from.depth !== 0 || slice.content.every((item) => isWhole(item, doc.type.schema)))) return null;
  return replaceBlocks(doc, from, $to.pos, asNew(slice.content));
}

/**
 * A selection from the start of one block into the text of a later one,
 * replaced by text or removed: ProseMirror keeps the first block, the
 * identity plugin gives it the id of the last one, whose text is the only
 * old text left. Written as what happened to the text: the selected start of
 * the last block removed, then the whole blocks in front of it, then the new
 * text at its start. The last block keeps its id.
 */
function fromBlockStart($from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  const last = blockAt($to);
  if (
    !blockAt($from) || $from.parentOffset !== 0 || !last || $to.before() <= $from.before() ||
    $to.parentOffset >= last.content.size || isBlockSlice(slice, $to)
  ) {
    return null;
  }
  const start = $from.before();
  const steps: Json[] = [];
  if ($to.parentOffset > 0) steps.push({ stepType: "replace", from: $to.start(), to: $to.pos });
  steps.push({ stepType: "replace", from: start, to: $to.before() });
  // The text takes the kind of the first block (a heading and the start of the paragraph below it, removed), before the
  // new text goes in, which the kind it had may not hold (`blocksAtBlockStart`).
  steps.push(...typeChange(last, markup(blockAt($from)!, null), start, last.content.size - $to.parentOffset));
  if (slice) steps.push({ stepType: "replace", from: start + 1, to: start + 1, slice });
  return steps;
}

/**
 * Blocks put over a range that ends in the text of a later block of the same kind: that text takes the attributes of
 * the last new block (two plain paragraphs pasted over the end of one justified paragraph and the start of the next).
 * An open end continues the block it ends in, attributes included, so it is written with those and the new ones come
 * in a step of their own, like any other change of a block's attributes.
 */
function intoLaterBlock(json: Json, $from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json[] | null {
  if (!isBlockSlice(slice, $from) || slice.openEnd !== 1 || (slice.openStart && slice.content.length < 2)) return null;
  const block = blockAt($to);
  const last = slice.content.at(-1)!;
  if (!block || (blockAt($from) && $from.before() === $to.before()) || !sameKind(last, block)) return null;
  const kept = markup(block, null);
  const { schema } = block.type;
  const size = schema.nodeFromJSON(last).content.size + block.content.size - $to.parentOffset;
  const at = $from.pos + sizeOf(slice.content.slice(0, -1), schema) - (slice.openStart ?? 0);
  const change = typeChange(block, last, at, size);
  if (change.length === 0) return null;
  const content = [...slice.content.slice(0, -1), { ...last, attrs: kept.attrs }];
  return [withSliceIds(json, $from, $to, { ...slice, content }), ...change];
}

/**
 * The step as it is, with the ids the format asks for in its slice: an open
 * start continues the block it starts in (markup and id: ProseMirror keeps
 * that block's own); an open end continues the block it ends in, or is a new
 * block (`null`) when both ends lie in one block; every other block is new.
 * At one position `structure` stands exactly on a split.
 */
function withSliceIds(json: Json, $from: ResolvedPos, $to: ResolvedPos, slice: SliceJson | undefined): Json {
  const written: Json = { ...json };
  if (!isBlockSlice(slice, $from)) return written;
  // v4: an atom block put over an atom block continues it (contract §9, point 3).
  const replaced = $to.pos - $from.pos === 1 ? $from.nodeAfter : null;
  if (replaced?.isAtom && !replaced.isInline && !slice.openStart && !slice.openEnd && slice.content.length === 1) {
    const only = slice.content[0]!;
    if (only.type !== replaced.type.name) throw new UnwritableStep();
    written.slice = { ...slice, content: [{ ...only, attrs: { ...only.attrs, nodeId: replaced.attrs.nodeId } }] };
    return written;
  }
  const last = slice.content.length - 1;
  const content = slice.content.map(newInside).map((item, i): BlockJson => {
    if (i === 0 && slice.openStart === 1) {
      const block = blockAt($from);
      if (!block) throw new UnwritableStep();
      return { ...item, type: block.type.name, attrs: { ...block.attrs } };
    }
    if (i === last && slice.openEnd === 1) {
      const block = blockAt($to);
      if (block && blockAt($from) && $from.before() === $to.before()) return { ...item, attrs: { ...item.attrs, nodeId: null } };
      if (!block || !sameKind(item, block)) throw new UnwritableStep();
      return { ...item, attrs: { ...item.attrs, nodeId: block.attrs.nodeId } };
    }
    return { ...item, attrs: { ...item.attrs, nodeId: null } };
  });
  written.slice = { ...slice, content };
  if (json.from === json.to) {
    delete written.structure;
    if (isSplit(slice, $from.doc.type.schema)) written.structure = true;
  }
  return written;
}

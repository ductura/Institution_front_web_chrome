/**
 * EVID-LIJEPLJENJE-TABLICA: the steps of a change written block by block, from the document before it to the document
 * after it, for a change whose own steps the format cannot take (text and tables pasted into a list item, a box or
 * over a selection across two blocks). `changeSteps` asks for them only when the ordinary form (`writtenSteps`) was
 * refused, and checks the result against the editor's document in the same way, so they can only turn a refused change
 * into one that replays.
 *
 * The ids of the document after the change, decided by the identity plugin, say which block is which:
 *   - boxes in the changed range are taken off their paragraphs and put around them again at the end;
 *   - a block divided by the change is divided here too, so its text is not written as new;
 *   - a block that stays changes only between the first and the last difference, and its kind if that changed;
 *   - of blocks that changed places the largest part that kept its order stays (`inOrder`), so moved text is written as
 *     moved and the text it passed is not;
 *   - the other old blocks are removed and the new ones put in, without an id (the caller gives it).
 */

import { Fragment, type Node as PmNode } from "@tiptap/pm/model";
import { Step } from "@tiptap/pm/transform";

import { asNew, insertBlocks, markup, replaceStep, typeChange, UnwritableStep, type BlockJson } from "./capture-rewrite";

type Json = Record<string, unknown>;

const isBox = (node: PmNode) => node.type.name === "box";
const idOf = (node: PmNode): unknown => node.attrs.nodeId;
const flat = (blocks: readonly PmNode[]): PmNode[] => blocks.flatMap((block) => (isBox(block) ? block.content.content : [block]));

/** Whether `at` lies between the two halves of one character, where the format takes no step. */
function halves(content: Fragment, at: number): boolean {
  if (at <= 0 || at >= content.size) return false;
  const code = content.textBetween(at - 1, at, "", " ").charCodeAt(0);
  return code >= 0xd800 && code <= 0xdbff;
}

/** How much of the content two blocks share at the start and, behind that, at the end. */
function shared(a: Fragment, b: Fragment): { start: number; end: number } {
  let start = a.findDiffStart(b) ?? Math.min(a.size, b.size);
  if (halves(a, start) || halves(b, start)) start -= 1;
  let end = Math.min(a.size - (a.findDiffEnd(b)?.a ?? 0), a.size - start, b.size - start);
  if (halves(a, a.size - end) || halves(b, b.size - end)) end -= 1;
  return { start, end };
}

/**
 * Which of the blocks stay: the heaviest run of them whose places (`at`, -1 for none) only grow. The heaviest run ending
 * at each place is kept in a Fenwick tree, so a work of thousands of blocks costs n log n.
 */
function inOrder(at: readonly number[], weight: readonly number[], places: number): Set<number> {
  const best = new Array<number>(at.length).fill(0);
  const previous = new Array<number>(at.length).fill(-1);
  const tree = new Array<number>(places + 1).fill(-1);
  const heavier = (a: number, b: number) => (b === -1 || (a !== -1 && best[a]! >= best[b]!) ? a : b);
  let end = -1;
  for (let index = 0; index < at.length; index += 1) {
    if (at[index]! < 0) continue;
    let front = -1;
    for (let place = at[index]!; place > 0; place -= place & -place) front = heavier(front, tree[place]!);
    previous[index] = front;
    best[index] = weight[index]! + (front === -1 ? 0 : best[front]!);
    for (let place = at[index]! + 1; place <= places; place += place & -place) tree[place] = heavier(tree[place]!, index);
    end = heavier(end, index);
  }
  const kept = new Set<number>();
  for (let index = end; index !== -1; index = previous[index]!) kept.add(index);
  return kept;
}

export function blockSteps(before: PmNode, after: PmNode): Json[] {
  const { schema } = before.type;
  const steps: Json[] = [];
  let doc = before;
  const write = (...written: Json[]) => {
    for (const json of written) {
      const next = Step.fromJSON(schema, json).apply(doc).doc;
      if (!next) throw new UnwritableStep();
      doc = next;
      steps.push(json);
    }
  };

  // Only the children between the first and the last difference take part.
  let head = 0;
  while (head < before.childCount && head < after.childCount && before.child(head).eq(after.child(head))) head += 1;
  let tail = 0;
  while (tail < Math.min(before.childCount, after.childCount) - head &&
    before.child(before.childCount - 1 - tail).eq(after.child(after.childCount - 1 - tail))) tail += 1;
  const base = before.content.content.slice(0, head).reduce((sum, block) => sum + block.nodeSize, 0);
  const wanted = after.content.content.slice(head, after.childCount - tail);
  const target = flat(wanted);
  const old = before.content.content.slice(head, before.childCount - tail);

  let pos = base;
  for (const block of old) {
    if (!isBox(block)) { pos += block.nodeSize; continue; }
    const to = pos + block.nodeSize;
    write({ stepType: "replaceAround", from: pos, to, gapFrom: pos + 1, gapTo: to - 1, insert: 0, structure: true });
    pos = to - 2;
  }

  // What the document holds in the range now, each with the block it becomes (null: it is removed).
  const held: { node: PmNode; becomes: PmNode | null }[] = [];
  const places = new Map(target.map((block, index) => [block, index]));
  const byId = new Map(target.filter((block) => idOf(block) !== null).map((block) => [idOf(block), block]));
  const nodes = flat(old);
  const same = nodes.map((node) => (idOf(node) !== null && byId.get(idOf(node))) || null);
  const kept = inOrder(same.map((block) => (block ? places.get(block)! : -1)),
    nodes.map((node, index) => Math.min(node.nodeSize, same[index]?.nodeSize ?? 0)), target.length);
  nodes.forEach((node, index) => held.push({ node, becomes: kept.has(index) ? same[index]! : null }));
  const positions = () => {
    const starts = [base];
    for (const { node } of held) starts.push(starts.at(-1)! + node.nodeSize);
    return starts;
  };
  let starts = positions();

  // A new block ending with the end of a block that stays in front of it: that block was divided.
  const staying = new Set(held.map(({ becomes }) => becomes));
  for (let index = held.length - 1; index >= 0; index--) {
    const { node, becomes } = held[index]!;
    if (!becomes || !node.isTextblock) continue;
    let behind = places.get(becomes)! + 1;
    while (behind < target.length && !staying.has(target[behind]!)) behind += 1;
    const part = target[behind - 1]!;
    if (part === becomes || !part.isTextblock) continue;
    const front = shared(node.content, becomes.content).start;
    const length = Math.min(node.content.size - (node.content.findDiffEnd(part.content)?.a ?? 0), node.content.size - front);
    const at = node.content.size - length;
    if (length <= 0 || at <= 0 || halves(node.content, at)) continue;
    // Dividing a block moves none in front of it.
    const position = starts[index]! + 1 + at;
    write({ ...replaceStep(position, position, { content: [markup(node, idOf(node)), markup(node, null)], openStart: 1, openEnd: 1 }), structure: true });
    held.splice(index, 1, { node: node.cut(0, at), becomes }, { node: node.type.create({ ...node.attrs, nodeId: null }, node.content.cut(at)), becomes: part });
  }

  // From the end, so the positions in front still hold: blocks that stay are edited, runs between them exchanged.
  starts = positions();
  let targetEnd = target.length;
  let heldEnd = held.length;
  for (let index = held.length - 1; index >= -1; index--) {
    const item = held[index];
    if (item && !item.becomes) continue;
    const own = item ? places.get(item.becomes!)! : -1;
    const fresh = target.slice(own + 1, targetEnd).map((block) => block.toJSON() as BlockJson);
    const at = starts[index + 1]!;
    const gone = starts[heldEnd]! - at;
    if (fresh.length > 0) {
      const size = doc.content.size;
      write(...insertBlocks(doc, at, asNew(fresh)));
      const added = doc.content.size - size;
      if (gone > 0) write(replaceStep(at + added, at + added + gone));
    } else if (gone > 0) {
      write(replaceStep(at, at + gone));
    }
    if (item && !item.node.eq(item.becomes!)) edit(item.node, item.becomes!, starts[index]!);
    targetEnd = own;
    heldEnd = index;
  }

  function edit(node: PmNode, becomes: PmNode, position: number) {
    if (!node.isTextblock || !becomes.isTextblock) {
      if (!node.eq(becomes)) throw new UnwritableStep();
      return;
    }
    // One of the two kinds may not hold what the other does (a heading takes no footnote): the new content goes in while
    // the block is of a kind that holds it.
    const kindFirst = !node.type.validContent(becomes.content);
    const kind = (size: number) => write(...typeChange(doc.nodeAt(position)!, markup(becomes, null), position, size));
    if (kindFirst) kind(node.content.size);
    if (!node.content.eq(becomes.content)) {
      const same = shared(node.content, becomes.content);
      const content = becomes.content.cut(same.start, becomes.content.size - same.end);
      write(replaceStep(position + 1 + same.start, position + 1 + node.content.size - same.end,
        content.size > 0 ? { content: content.toJSON() as BlockJson[] } : undefined));
    }
    if (!kindFirst) kind(becomes.content.size);
  }

  pos = base + target.reduce((sum, block) => sum + block.nodeSize, 0);
  for (const block of [...wanted].reverse()) {
    if (!isBox(block)) { pos -= block.nodeSize; continue; }
    const from = pos - block.content.size;
    write({ stepType: "replaceAround", from, to: pos, gapFrom: from, gapTo: pos, insert: 1, structure: true, slice: { content: [markup(block, null)] } });
    pos = from;
  }
  return steps;
}

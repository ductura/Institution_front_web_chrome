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
 *
 * ZAPIS-POVLAČENJE-OSTATAK: a change puts in only the text it brought (`putsOnlyNew`). Where the ids and the text of the
 * blocks do not give that, the maps of its steps do: blocks whose text ends in one block are joined, a block whose text
 * ends in several is divided, and what the change brought goes in between (`join`, `divide`).
 */

import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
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

/** A part of the document the change left as it was: `from` to `to` before it, starting at `at` after it. */
type Run = { from: number; to: number; at: number };

/** What the steps of a change leave of the range `from` to `to`, in order. */
function runsOf(from: number, to: number, steps: readonly Step[]): Run[] {
  let runs: Run[] = to > from ? [{ from, to, at: from }] : [];
  for (const step of steps) {
    const changed: { start: number; end: number; by: number }[] = [];
    step.getMap().forEach((start, end, newStart, newEnd) => changed.push({ start, end, by: newEnd - newStart - (end - start) }));
    if (changed.length === 0) continue;
    const next: Run[] = [];
    let index = 0;
    let moved = 0;
    for (const run of runs) {
      const end = run.at + run.to - run.from;
      let at = run.at;
      const keep = (until: number) => {
        if (until > at) next.push({ from: run.to - (end - at), to: run.to - (end - until), at: at + moved });
      };
      for (; index < changed.length && changed[index]!.end <= at; index += 1) moved += changed[index]!.by;
      for (; index < changed.length && changed[index]!.start < end; index += 1) {
        keep(changed[index]!.start);
        at = changed[index]!.end;
        // The next run may begin in this one too.
        if (at >= end) break;
        moved += changed[index]!.by;
      }
      keep(end);
    }
    runs = next;
  }
  return runs;
}

/** The first and the last child of each document that the change touched, and where they begin. */
function changedChildren(before: PmNode, after: PmNode) {
  let head = 0;
  while (head < before.childCount && head < after.childCount && before.child(head).eq(after.child(head))) head += 1;
  let tail = 0;
  while (tail < Math.min(before.childCount, after.childCount) - head &&
    before.child(before.childCount - 1 - tail).eq(after.child(after.childCount - 1 - tail))) tail += 1;
  return {
    base: before.content.content.slice(0, head).reduce((sum, block) => sum + block.nodeSize, 0),
    old: before.content.content.slice(head, before.childCount - tail),
    wanted: after.content.content.slice(head, after.childCount - tail),
  };
}

const sizeOf = (blocks: readonly PmNode[]) => blocks.reduce((sum, block) => sum + block.nodeSize, 0);

/** The blocks of `flat`, each with its position in the document `blocks` begin in at `base`. */
function flatAt(blocks: readonly PmNode[], base: number): { node: PmNode; pos: number }[] {
  const found: { node: PmNode; pos: number }[] = [];
  let pos = base;
  for (const block of blocks) {
    if (isBox(block)) found.push(...flatAt(block.content.content, pos + 1));
    else found.push({ node: block, pos });
    pos += block.nodeSize;
  }
  return found;
}

/** Whether `written` puts in no text and no atom but what `steps`, the change's own, brought into the document. */
export function putsOnlyNew(before: PmNode, after: PmNode, steps: readonly Step[], written: readonly Json[]): boolean {
  const { base, old, wanted } = changedChildren(before, after);
  const end = base + sizeOf(wanted);
  // An atom is read as three first halves of a character, which no text holds in a row: one sign for each kind with its
  // fields, without the id a new block gets.
  const signs = new Map<string, string>();
  const leaf = (node: PmNode) => {
    const key = JSON.stringify([node.type.name, { ...node.attrs, nodeId: null }]);
    const sign = signs.get(key) ?? String.fromCharCode(0xd800, 0xd801 + Math.floor(signs.size / 1023), 0xd801 + (signs.size % 1023));
    signs.set(key, sign);
    return sign;
  };
  const lengthOf = (text: string) => text.replace(/\ud800[\ud801-\udbff]{2}/g, "-").length;
  const brought: string[] = [];
  let pos = base;
  for (const run of [...runsOf(base, base + sizeOf(old), steps), { from: 0, to: 0, at: end }]) {
    if (run.at > pos) brought.push(after.textBetween(pos, Math.min(run.at, end), "\n", leaf));
    pos = run.at + run.to - run.from;
  }
  const all = brought.join("\n");
  const put = written.flatMap(({ slice }) => {
    const { content } = Slice.fromJSON(before.type.schema, slice as Json | undefined);
    return content.textBetween(0, content.size, "\n", leaf).split("\n");
  });
  return put.every((text) => all.includes(text)) && lengthOf(put.join("")) <= lengthOf(all.replaceAll("\n", ""));
}

/** A block the document holds, the one it becomes (null: it is removed), and what of its content stays there. */
type Held = { node: PmNode; becomes: PmNode | null; runs?: readonly Run[] };

/**
 * The steps from `before` to `after`. With `own`, the steps of the change itself, their maps say what stays; without
 * them the ids and the text of the blocks do.
 */
export function blockSteps(before: PmNode, after: PmNode, own?: readonly Step[]): Json[] {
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
  const { base, old, wanted } = changedChildren(before, after);
  const target = flat(wanted);

  let pos = base;
  for (const block of old) {
    if (!isBox(block)) { pos += block.nodeSize; continue; }
    const to = pos + block.nodeSize;
    write({ stepType: "replaceAround", from: pos, to, gapFrom: pos + 1, gapTo: to - 1, insert: 0, structure: true });
    pos = to - 2;
  }

  // What the document holds in the range now.
  const places = new Map(target.map((block, index) => [block, index]));
  const held: Held[] = own ? [] : byIds();
  /** The block after the change each run ends in. */
  const ends = new Map<Run, PmNode>();
  const endOf = (run: Run) => ends.get(run)!;
  const positions = () => {
    const starts = [base];
    for (const { node } of held) starts.push(starts.at(-1)! + node.nodeSize);
    return starts;
  };
  let starts: number[];
  if (own) {
    join(own);
    divide();
  } else {
    divideByText();
  }

  // From the end, so the positions in front still hold: blocks that stay are edited, runs between them exchanged.
  starts = positions();
  let targetEnd = target.length;
  let heldEnd = held.length;
  for (let index = held.length - 1; index >= -1; index--) {
    const item = held[index];
    if (item && !item.becomes) continue;
    const place = item ? places.get(item.becomes!)! : -1;
    const fresh = target.slice(place + 1, targetEnd).map((block) => block.toJSON() as BlockJson);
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
    if (item && !item.node.eq(item.becomes!)) edit(item, item.becomes!, starts[index]!);
    targetEnd = place;
    heldEnd = index;
  }

  function byIds(): Held[] {
    const byId = new Map(target.filter((block) => idOf(block) !== null).map((block) => [idOf(block), block]));
    const nodes = flat(old);
    const same = nodes.map((node) => (idOf(node) !== null && byId.get(idOf(node))) || null);
    const kept = inOrder(same.map((block) => (block ? places.get(block)! : -1)),
      nodes.map((node, index) => Math.min(node.nodeSize, same[index]?.nodeSize ?? 0)), target.length);
    return nodes.map((node, index) => ({ node, becomes: kept.has(index) ? same[index]! : null }));
  }

  function divideByText() {
    starts = positions();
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
  }

  /** Every block of the range with the runs of its content that stay; blocks whose runs meet in one block are joined. */
  function join(steps: readonly Step[]) {
    const runs = runsOf(base, base + sizeOf(old), steps);
    const goals = flatAt(wanted, base);
    // The block after the change that holds `from` to `to`, a part of `node`, and where it begins; both are read in order.
    let goal = 0;
    const goalOf = (from: number, to: number) => {
      while (goal < goals.length && goals[goal]!.pos + goals[goal]!.node.nodeSize < to) goal += 1;
      const found = goals[goal];
      return found && found.pos <= from ? found : null;
    };
    let index = 0;
    for (const { node, pos } of flatAt(old, base)) {
      const [start, end] = node.isTextblock && node.content.size > 0 ? [pos + 1, pos + 1 + node.content.size] : [pos, pos + node.nodeSize];
      const parts: Run[] = [];
      while (index < runs.length && runs[index]!.to <= start) index += 1;
      for (let next = index; next < runs.length && runs[next]!.from < end; next += 1) {
        const run = runs[next]!;
        const [from, to] = [Math.max(run.from, start), Math.min(run.to, end)];
        const at = run.at + from - run.from;
        const found = goalOf(at, at + to - from);
        if (start === pos) {
          // An empty block or an atom stays whole or not at all.
          if (to - from === node.nodeSize && found?.pos === at) held.push({ node, becomes: found.node, runs: [] });
          break;
        }
        if (!found?.node.isTextblock || found.pos === at) throw new UnwritableStep();
        const part = { from: from - start, to: to - start, at: at - found.pos - 1 };
        parts.push(part);
        ends.set(part, found.node);
      }
      if (start !== pos && parts.length > 0) held.push({ node, becomes: endOf(parts[0]!), runs: parts });
      else if (held.at(-1)?.node !== node) held.push({ node, becomes: null });
    }

    starts = positions();
    let behind = -1;
    for (let at = held.length - 1; at >= 0; at -= 1) {
      const { node, runs: front } = held[at]!;
      if (!front?.length) continue;
      const next = behind === -1 ? null : held[behind]!;
      const [last, first] = [front.at(-1)!, next?.runs![0]];
      if (next && first && endOf(last) === endOf(first)) {
        const start = starts[at]!;
        // The kind in front may not hold what comes to it.
        if (!node.type.validContent(next.node.content)) write(...typeChange(node, markup(endOf(last), null), start, node.content.size));
        write(replaceStep(start + 1 + last.to, starts[behind]! + 1 + first.from));
        const by = last.to - first.from;
        const moved = next.runs!.map((run) => {
          const part = { ...run, from: run.from + by, to: run.to + by };
          ends.set(part, endOf(run));
          return part;
        });
        held.splice(at, behind - at + 1, { node: doc.nodeAt(start)!, becomes: endOf(front[0]!), runs: [...front, ...moved] });
      }
      behind = at;
    }
  }

  /** A block whose runs end in several blocks is divided between them, and one whose id went elsewhere gives it up. */
  function divide() {
    starts = positions();
    for (let index = held.length - 1; index >= 0; index -= 1) {
      const { node, runs } = held[index]!;
      if (!runs?.length) continue;
      const [first, last] = [endOf(runs[0]!), endOf(runs.at(-1)!)];
      if (first === last && (idOf(node) === null || idOf(node) === idOf(first))) continue;
      const start = starts[index]! + 1;
      const parts: Held[] = [];
      let end = node.content.size;
      let until = runs.length;
      for (let at = runs.length - 1; at >= 0; at -= 1) {
        const becomes = endOf(runs[at]!);
        if (at > 0 && endOf(runs[at - 1]!) === becomes) continue;
        const from = at > 0 ? runs[at]!.from : 0;
        const id = at > 0 ? null : idOf(node);
        const free = id === null || id === idOf(becomes);
        if (at > 0 || !free) {
          write({ ...replaceStep(start + from, start + from, { content: [markup(node, idOf(node)), markup(node, null)], openStart: 1, openEnd: 1 }), structure: true });
        }
        if (!free) write(replaceStep(start - 1, start + 1));
        parts.unshift({
          node: node.type.create({ ...node.attrs, nodeId: free ? id : null }, node.content.cut(from, end)), becomes,
          runs: runs.slice(at, until).map((run) => ({ from: run.from - from, to: run.to - from, at: run.at })),
        });
        [end, until] = [from, at];
      }
      held.splice(index, 1, ...parts);
    }
  }

  function edit({ node, runs }: Held, becomes: PmNode, position: number) {
    if (!node.isTextblock || !becomes.isTextblock) {
      if (!node.eq(becomes)) throw new UnwritableStep();
      return;
    }
    // One of the two kinds may not hold what the other does (a heading takes no footnote): the new content goes in while
    // the block is of a kind that holds it.
    const kindFirst = !node.type.validContent(becomes.content);
    const kind = (size: number) => write(...typeChange(doc.nodeAt(position)!, markup(becomes, null), position, size));
    if (kindFirst) kind(node.content.size);
    const put = (from: number, to: number, content: Fragment) => write(replaceStep(position + 1 + from, position + 1 + to,
      content.size > 0 ? { content: content.toJSON() as BlockJson[] } : undefined));
    if (runs) {
      // What lies between the runs, from the end.
      for (let index = runs.length; index >= 0; index -= 1) {
        const [front, behind] = [runs[index - 1] ?? { from: 0, to: 0, at: 0 }, runs[index]];
        const from = front.at + front.to - front.from;
        const [until, to] = behind ? [behind.from, behind.at] : [node.content.size, becomes.content.size];
        if (until > front.to || to > from) put(front.to, until, becomes.content.cut(from, to));
      }
    } else if (!node.content.eq(becomes.content)) {
      const same = shared(node.content, becomes.content);
      put(same.start, node.content.size - same.end, becomes.content.cut(same.start, becomes.content.size - same.end));
    }
    if (!kindFirst) kind(becomes.content.size);
  }

  pos = base + sizeOf(target);
  for (const block of [...wanted].reverse()) {
    if (!isBox(block)) { pos -= block.nodeSize; continue; }
    const from = pos - block.content.size;
    write({ stepType: "replaceAround", from, to: pos, gapFrom: from, gapTo: pos, insert: 1, structure: true, slice: { content: [markup(block, null)] } });
    pos = from;
  }
  return steps;
}

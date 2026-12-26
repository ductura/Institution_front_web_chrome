import { editOf, nodeText } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { wordDiff } from "../text-diff/word-diff";

/** `change` is the number the list shows for the change behind this piece and `tone` its kind, when the record tells them. */
export type Highlight = { from: number; to: number; kind: "added" | "removed"; change?: number; tone?: string };

// Keep common prefixes and suffixes, including a partially typed word. Within a
// rewrite, use the same bounded word alignment as the submitted-version reader.
export function difference(before: string, after: string) {
  const removed: Highlight[] = [];
  const added: Highlight[] = [];
  if (before === after) return { removed, added };
  const edit = editOf(before, after, after)!;
  let left = [...before].slice(0, edit.start).join("").length;
  let right = left;
  const parts = edit.removed && edit.inserted ? wordDiff(edit.removed, edit.inserted) : null;
  if (!parts) {
    if (edit.removed) removed.push({ from: left, to: left + edit.removed.length, kind: "removed" });
    if (edit.inserted) added.push({ from: right, to: right + edit.inserted.length, kind: "added" });
    return { removed, added };
  }
  for (const { kind, text } of parts) {
    if (kind === "removed") removed.push({ from: left, to: left + text.length, kind });
    if (kind === "added") added.push({ from: right, to: right + text.length, kind });
    if (kind !== "added") left += text.length;
    if (kind !== "removed") right += text.length;
  }
  return { removed, added };
}

type Highlights = Map<string, Highlight[]>;
type Side = { readonly id: string; readonly text: string };

const SEPARATOR = "\u0000";
// Shorter pieces that land in another paragraph are common words, not moved text.
const MOVED_RUN = 20;

const sizeOf = (ranges: readonly Highlight[]) => ranges.reduce((sum, { from, to }) => sum + to - from, 0);

/** One flag per UTF-16 unit of the text: true where it was added or removed. */
function flags(length: number, ranges: readonly Highlight[]) {
  const changed = new Uint8Array(length);
  for (const { from, to } of ranges) changed.fill(1, from, to);
  return changed;
}

/** The changed ranges of each block, read back from the flags of the joined text. */
function rangesOf(blocks: readonly Side[], changed: Uint8Array, kind: Highlight["kind"]) {
  const result: Highlight[][] = [];
  let start = 0;
  for (const { text } of blocks) {
    const ranges: Highlight[] = [];
    for (let at = 0; at < text.length; at++) {
      if (!changed[start + at]) continue;
      const last = ranges.at(-1);
      if (last?.to === at) last.to++;
      else ranges.push({ from: at, to: at + 1, kind });
    }
    result.push(ranges);
    start += text.length + SEPARATOR.length;
  }
  return result;
}

const ownersOf = (blocks: readonly Side[]) => blocks.flatMap(({ text }, i) => [...Array<number>(text.length).fill(i), -1]);

// Neighbouring paragraphs read as one text, so a paragraph that was split or joined keeps the text it already had.
function joinedDifference(before: readonly Side[], after: readonly Side[]) {
  const a = before.map(({ text }) => text).join(SEPARATOR);
  const b = after.map(({ text }) => text).join(SEPARATOR);
  const { removed, added } = difference(a, b);
  const gone = flags(a.length, removed);
  const fresh = flags(b.length, added);
  const from = ownersOf(before);
  const to = ownersOf(after);
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (gone[i]) { i++; continue; }
    if (fresh[j]) { j++; continue; }
    const left = from[i]!;
    const right = to[j]!;
    let length = 1;
    while (i + length < a.length && j + length < b.length && !gone[i + length] && !fresh[j + length]
      && from[i + length] === left && to[j + length] === right) length++;
    if (left >= 0 && right >= 0 && before[left]!.id !== after[right]!.id && length < MOVED_RUN
      && length !== before[left]!.text.length && length !== after[right]!.text.length) {
      gone.fill(1, i, i + length);
      fresh.fill(1, j, j + length);
    }
    i += length;
    j += length;
  }
  return { left: rangesOf(before, gone, "removed"), right: rangesOf(after, fresh, "added") };
}

/** Groups of neighbouring blocks around each block that only one version has; every other changed block stands alone. */
function neighbourhoods(before: readonly Side[], after: readonly Side[], same: (id: string) => boolean, inBoth: (id: string) => boolean) {
  const parent = new Map<string, string>();
  const root = (id: string): string => {
    let at = id;
    while ((parent.get(at) ?? at) !== at) at = parent.get(at)!;
    return at;
  };
  const link = (a: string, b: string) => { parent.set(root(a), root(b)); };
  // Blocks only one version has, by the unchanged block they follow: a replaced paragraph stands in the same place under another id.
  const following = new Map<string, string>();
  for (const blocks of [before, after]) {
    let anchor = "";
    blocks.forEach(({ id }, i) => {
      if (same(id)) { anchor = id; return; }
      if (inBoth(id)) return;
      for (const neighbour of [blocks[i - 1], blocks[i + 1]]) if (neighbour && !same(neighbour.id)) link(id, neighbour.id);
      const other = following.get(anchor);
      if (i === 0 || blocks[i - 1]!.id === anchor) {
        if (other !== undefined) link(id, other);
        else following.set(anchor, id);
      }
    });
  }
  const groups = new Map<string, { before: Side[]; after: Side[] }>();
  const add = (side: "before" | "after", block: Side) => {
    if (same(block.id)) return;
    const key = root(block.id);
    const group = groups.get(key) ?? { before: [], after: [] };
    group[side].push(block);
    groups.set(key, group);
  };
  for (const block of before) add("before", block);
  for (const block of after) add("after", block);
  return groups.values();
}

/** What was removed from the earlier blocks and added to the later ones, by block id. */
export function compareText(before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[], textOf: (node: DocumentNodeV3) => string) {
  const left: Highlights = new Map();
  const right: Highlights = new Map();
  const earlier = new Map<string, DocumentNodeV3>(before.map(node => [node.id, node]));
  const later = new Map<string, DocumentNodeV3>(after.map(node => [node.id, node]));
  const texts = new Map<DocumentNodeV3, string>();
  const text = (node: DocumentNodeV3) => {
    const known = texts.get(node) ?? textOf(node);
    texts.set(node, known);
    return known;
  };
  const same = (id: string) => {
    const a = earlier.get(id);
    const b = later.get(id);
    return a !== undefined && b !== undefined && (a === b || text(a) === text(b));
  };
  const sides = (nodes: readonly DocumentNodeV3[]) => nodes.map(node => ({ id: node.id, text: same(node.id) ? "" : text(node) }));
  for (const group of neighbourhoods(sides(before), sides(after), same, id => earlier.has(id) && later.has(id))) {
    const was = new Map(group.before.map(block => [block.id, block.text]));
    const is = new Map(group.after.map(block => [block.id, block.text]));
    let removed = group.before.map(block => difference(block.text, is.get(block.id) ?? "").removed);
    let added = group.after.map(block => difference(was.get(block.id) ?? "", block.text).added);
    if (group.before.length + group.after.length > 2 || group.before[0]?.id !== group.after[0]?.id) {
      const total = (parts: readonly Highlight[][]) => parts.reduce((sum, ranges) => sum + sizeOf(ranges), 0);
      const joined = joinedDifference(group.before, group.after);
      if (total(joined.left) + total(joined.right) < total(removed) + total(added)) ({ left: removed, right: added } = joined);
    }
    group.before.forEach(({ id }, i) => { if (removed[i]!.length) left.set(id, removed[i]!); });
    group.after.forEach(({ id }, i) => { if (added[i]!.length) right.set(id, added[i]!); });
  }
  return { left, right };
}

export const comparePages = (before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[]) => compareText(before, after, nodeText);

// A single key should still look like typing. Give a word or rewrite a longer
// reading beat, bounded even for a whole pasted chapter.
export const comparisonBeat = (size: number) => size <= 1 ? 200 : Math.min(1600, 480 + 42 * size);

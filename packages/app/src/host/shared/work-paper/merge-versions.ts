// Two versions of a work as one text to read: the later one, with what it no longer has put back where it stood.
import { nodeText, replayBlockWith, replayListWith, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";

import { comparePages, type Highlight } from "./comparison";
import { WORD } from "./pieces";

export type MergedVersions = {
  readonly nodes: readonly DocumentNodeV3[];
  /** What was added and removed, by the block's id, as ranges of the text of `nodes`. */
  readonly marks: ReadonlyMap<string, Highlight[]>;
  /** The blocks only the earlier version has. */
  readonly gone: ReadonlySet<string>;
};
/** Removed words and the place in the later text they stood at. */
type Removed = { readonly at: number; readonly text: string };

/** The removed words of a block, each before the character of the later text that follows it. Text that moved to another block counts there. */
function removedIn(before: string, removed: readonly Highlight[], after: string, added: readonly Highlight[]): Removed[] {
  const out: Removed[] = [];
  let at = 0;
  let nextAdded = 0;
  let from = 0;
  // From where the two texts part (the rest went on in another paragraph) there is no nearer place than the last common one.
  let lost = false;
  const skipAdded = () => { while (added[nextAdded]?.from === at) at = added[nextAdded++]!.to; };
  for (const range of removed) {
    for (let i = from; i < range.from && !lost; i++) {
      skipAdded();
      if (before[i] === after[at]) at++;
      else lost = true;
    }
    // Before what was added in its place: the old words, then the new ones.
    out.push({ at, text: before.slice(range.from, range.to) });
    from = range.to;
  }
  return out;
}

/** On one sheet the old and the new word stand side by side, so a word changed inside is shown whole: "susjede stanovnike", not "s usjed tanovnik e". */
function wholeWords(removed: readonly Removed[], added: readonly Highlight[], after: string): { removed: Removed[]; added: Highlight[] } {
  const gone = [...removed];
  const come = [...added];
  come.forEach((range, i) => {
    const r = gone.findIndex(({ at }) => at === range.from);
    if (r < 0) return;
    let { from, to } = range;
    const floor = Math.max(come[i - 1]?.to ?? 0, gone[r - 1]?.at ?? 0);
    const ceiling = Math.min(come[i + 1]?.from ?? after.length, gone[r + 1]?.at ?? after.length);
    const { text } = gone[r]!;
    if (WORD.test(text[0]!) || WORD.test(after[from]!)) while (from > floor && WORD.test(after[from - 1]!)) from--;
    if (WORD.test(text.at(-1)!) || WORD.test(after[to - 1]!)) while (to < ceiling && WORD.test(after[to]!)) to++;
    gone[r] = { at: from, text: after.slice(from, range.from) + text + after.slice(range.to, to) };
    come[i] = { ...range, from, to };
  });
  return { removed: gone, added: come };
}

/** A piece of the block's child, or words the later version no longer has. */
type Piece = { readonly from: number; readonly to: number } | { readonly removed: string };

/** How each child is cut to let the removed words in; null for a child without text (a citation, a formula), which stays whole. */
function cutsOf(texts: readonly (string | null)[], removed: readonly Removed[]): (readonly Piece[] | null)[] {
  const last = texts.findLastIndex((text) => text !== null);
  let start = 0;
  let next = 0;
  const cuts = texts.map((text, i) => {
    if (text === null) return null;
    const out: Piece[] = [];
    let from = 0;
    for (; next < removed.length && (i === last || removed[next]!.at < start + text.length); next++) {
      const to = removed[next]!.at - start;
      if (to > from) out.push({ from, to });
      out.push({ removed: removed[next]!.text });
      from = Math.max(from, to);
    }
    if (from < text.length) out.push({ from, to: text.length });
    start += text.length;
    return out;
  });
  // A paragraph with no text left has no child to stand in.
  return next < removed.length ? [...cuts, removed.slice(next).map(({ text }) => ({ removed: text }))] : cuts;
}

const plain = (text: string) => ({ type: "text", text, marks: [] });

/** The children cut as `cuts` says, those of one child together. */
const cutUp = <T extends object>(children: readonly T[], cuts: readonly (readonly Piece[] | null)[]): object[][] =>
  cuts.map((pieces, i) => pieces?.map((piece) => ("removed" in piece ? plain(piece.removed)
    : { ...children[i]!, text: (children[i] as unknown as { text: string }).text.slice(piece.from, piece.to) })) ?? [children[i]!]);

function withRemoved(node: DocumentNodeV3, removed: readonly Removed[]): DocumentNodeV3 {
  const block = replayRichBlock(node);
  const inline: readonly { readonly type: string }[] | undefined = block?.type === "box" ? block.children.flatMap((p) => p.children)
    : block && "children" in block ? block.children : undefined;
  const cuts = cutsOf(node.children.map((child, i) => (child.type === "text" && (inline?.[i]?.type ?? "text") === "text" ? child.text : null)), removed);
  const children = cutUp(node.children, cuts).flat() as DocumentNodeV3["children"];
  if (block === undefined || inline === undefined) return replayBlockWith(node, children, block);
  const parts = cutUp(inline, cuts);
  if (block.type !== "box") return replayBlockWith(node, children, { ...block, children: parts.flat() } as DocumentNodeV4);
  // A box is one block whose children are paragraphs: each keeps the pieces its own children were cut into.
  let first = 0;
  const paragraphs = block.children.map((p, i) => {
    const end = i === block.children.length - 1 ? parts.length : first + p.children.length;
    const mine = parts.slice(first, end).flat();
    first = end;
    return { ...p, children: mine };
  });
  return replayBlockWith(node, children, { ...block, children: paragraphs } as DocumentNodeV4);
}

/** The ranges of the text with the removed words in it. */
function marksOf(removed: readonly Removed[], added: readonly Highlight[]): Highlight[] {
  const out: Highlight[] = [];
  let shift = 0;
  let r = 0;
  const take = (until: number) => {
    for (; r < removed.length && removed[r]!.at <= until; r++) {
      const from = removed[r]!.at + shift;
      out.push({ from, to: from + removed[r]!.text.length, kind: "removed" });
      shift += removed[r]!.text.length;
    }
  };
  for (const range of added) {
    let { from } = range;
    take(from);
    // Words removed inside a run of added ones part it in two.
    while (r < removed.length && removed[r]!.at < range.to) {
      out.push({ ...range, from: from + shift, to: removed[r]!.at + shift });
      from = removed[r]!.at;
      take(from);
    }
    out.push({ ...range, from: from + shift, to: range.to + shift });
  }
  take(Infinity);
  return out;
}

/** What was written between two versions, on one sheet. A table, a formula or an image is shown as the later version has it. */
export function mergeVersions(before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[]): MergedVersions {
  const { left, right } = comparePages(before, after);
  const earlier = new Map(before.map((node) => [node.id, node]));
  const stands = new Set<string>(after.map((node) => node.id));
  const marks = new Map<string, Highlight[]>();
  const gone = new Set<string>();
  /** The removed blocks by the standing block they came after ("" at the start). */
  const following = new Map<string, DocumentNodeV3[]>();
  let anchor = "";
  for (const node of before) {
    if (stands.has(node.id)) { anchor = node.id; continue; }
    const text = nodeText(node);
    // Only the words that are gone: the others went on in another paragraph and stand there.
    const lost = (left.get(node.id) ?? []).map(({ from, to }) => text.slice(from, to)).join(" ");
    if (lost.trim() === "") continue;
    gone.add(node.id);
    marks.set(node.id, [{ from: 0, to: lost.length, kind: "removed" }]);
    following.set(anchor, [...(following.get(anchor) ?? []), replayBlockWith(node, [plain(lost)] as DocumentNodeV3["children"])]);
  }
  const nodes = [...(following.get("") ?? [])];
  for (const node of after) {
    const was = earlier.get(node.id);
    const text = nodeText(node);
    const fresh = right.get(node.id) ?? [];
    const { removed, added } = wholeWords(was === undefined ? [] : removedIn(nodeText(was), left.get(node.id) ?? [], text, fresh), fresh, text);
    if (removed.length + added.length > 0) marks.set(node.id, marksOf(removed, added));
    nodes.push(removed.length > 0 ? withRemoved(node, removed) : node, ...(following.get(node.id) ?? []));
  }
  return { nodes: replayListWith(after, nodes), marks, gone };
}

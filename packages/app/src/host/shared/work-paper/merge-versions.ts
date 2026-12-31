// Two versions of a work as one text to read: the later one, with what it no longer has put back where it stood.
import { nodeText, replayBlockWith, replayListWith, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";

import { atomPlaces, atomsOf, blockChanges, type Atom, type BlockChange } from "./block-changes";
import { comparePages, type Highlight } from "./comparison";
import { WORD } from "./pieces";
import { joinRewrites } from "./rewrites";
import { tableChange, type TableChange } from "./table-changes";

export type MergedVersions = {
  readonly nodes: readonly DocumentNodeV3[];
  /** What was added and removed, by the block's id, as ranges of the text of `nodes`. */
  readonly marks: ReadonlyMap<string, Highlight[]>;
  /** Citations, footnotes, cross references and formulas in the text that were added or removed: by the block's id, by the child's place in `nodes`. */
  readonly atoms: ReadonlyMap<string, ReadonlyMap<number, Highlight["kind"]>>;
  /** Whole blocks whose change is not in their words: a table, an image, a formula, a page break, or another kind of block. */
  readonly blocks: ReadonlyMap<string, BlockChange>;
  /** The changed tables with both versions of their cells, by the block's id; one that cannot be read so is only in `blocks`. */
  readonly tables: ReadonlyMap<string, TableChange>;
  /** The blocks only the earlier version has. */
  readonly gone: ReadonlySet<string>;
};
/** Removed words, or an atom, and the place in the later text they stood at; `from` is where they stood in the earlier one. */
type Removed = { readonly at: number; readonly from: number; readonly text: string; readonly atom?: Atom };

/** For each character of the earlier text, the place in the later one it stood at. Text that moved to another block counts as removed. */
function placesIn(before: string, removed: readonly Highlight[], after: string, added: readonly Highlight[]): number[] {
  const places: number[] = [];
  let at = 0;
  let nextAdded = 0;
  let nextRemoved = 0;
  // From where the two texts part (the rest went on in another paragraph) there is no nearer place than the last common one.
  let lost = false;
  for (let i = 0; i <= before.length; i++) {
    // Before what was added in its place: the old words, then the new ones.
    places.push(at);
    while (removed[nextRemoved] !== undefined && removed[nextRemoved]!.to <= i) nextRemoved++;
    if (lost || i === before.length || (removed[nextRemoved]?.from ?? Infinity) <= i) continue;
    while (added[nextAdded]?.from === at) at = added[nextAdded++]!.to;
    if (before[i] === after[at]) at++;
    else lost = true;
  }
  return places;
}

/** The atoms of the later text that the earlier one had too, by their child in the later one, as they stood in the earlier. */
function stoodAtoms(was: readonly Atom[], lost: readonly Atom[], is: readonly Atom[], fresh: readonly Atom[]): Map<number, Atom> {
  const left = was.filter(({ index }) => !lost.some((atom) => atom.index === index));
  const out = new Map<number, Atom>();
  for (const { index, key } of is) {
    if (fresh.some((atom) => atom.index === index)) continue;
    const at = left.findIndex((atom) => atom.key === key);
    if (at >= 0) out.set(index, left.splice(at, 1)[0]!);
  }
  return out;
}

const stoodBefore = (gone: Removed, atom: Atom) => (gone.atom === undefined ? gone.from < atom.from : gone.atom.index < atom.index);

/** Words removed on both sides of an atom that stayed, as two parts. */
const partedBy = (removed: readonly Removed[], stood: Iterable<Atom>): Removed[] => {
  const at = [...stood].map(({ from }) => from).sort((a, b) => a - b);
  return removed.flatMap((words) => {
    const cuts = [words.from, ...at.filter((from) => from > words.from && from < words.from + words.text.length), words.from + words.text.length];
    return cuts.slice(1).map((to, i) => ({ ...words, from: cuts[i]!, text: words.text.slice(cuts[i]! - words.from, to - words.from) }));
  });
};

/** The removed words with the removed atoms among them, as they stood. */
function withAtoms(removed: readonly Removed[], atoms: readonly Atom[], places: readonly number[]): Removed[] {
  const out: Removed[] = [];
  const left = [...atoms];
  const take = (until: number, at?: number) => {
    while (left[0] !== undefined && left[0].from <= until) {
      const atom = left.shift()!;
      out.push({ at: Math.min(at ?? Infinity, places[atom.from] ?? 0), from: atom.from, text: "", atom });
    }
  };
  for (const words of removed) {
    take(words.from, words.at);
    let { from, text } = words;
    while (left[0] !== undefined && left[0].from < from + text.length) {
      const cut = left[0].from - from;
      out.push({ at: words.at, from, text: text.slice(0, cut) });
      from += cut;
      text = text.slice(cut);
      take(from, words.at);
    }
    out.push({ at: words.at, from, text });
  }
  take(Infinity);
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
    gone[r] = { at: from, from: gone[r]!.from - (range.from - from), text: after.slice(from, range.from) + text + after.slice(range.to, to) };
    come[i] = { ...range, from, to };
  });
  return { removed: gone, added: come };
}

/** A piece of the block's child, a child without text whole, or what the later version no longer has. */
type Piece = { readonly from: number; readonly to: number } | "whole" | { readonly removed: string } | { readonly atom: Atom };

const pieceOf = ({ text, atom }: Removed): Piece => (atom === undefined ? { removed: text } : { atom });

/** How each child is cut to let the removed words in; null for a child without text (a citation, a formula) with nothing put before it.
 * What stood before an atom that stayed (`stood`) stands before it here too. */
function cutsOf(texts: readonly (string | null)[], removed: readonly Removed[], stood: ReadonlyMap<number, Atom>): (readonly Piece[] | null)[] {
  const last = texts.findLastIndex((text) => text !== null);
  let start = 0;
  let next = 0;
  const cuts = texts.map((text, i): Piece[] | null => {
    const out: Piece[] = [];
    if (text === null) {
      const atom = stood.get(i);
      for (; atom !== undefined && next < removed.length && removed[next]!.at <= start && stoodBefore(removed[next]!, atom); next++) out.push(pieceOf(removed[next]!));
      return out.length === 0 ? null : [...out, "whole" as const];
    }
    let from = 0;
    const later = [...stood].filter(([index]) => index > i).map(([, atom]) => atom);
    const here = (gone: Removed) => gone.at < start + text.length || (i === last && later.every((atom) => stoodBefore(gone, atom)));
    for (; next < removed.length && here(removed[next]!); next++) {
      const to = removed[next]!.at - start;
      if (to > from) out.push({ from, to });
      out.push(pieceOf(removed[next]!));
      from = Math.max(from, to);
    }
    if (from < text.length) out.push({ from, to: text.length });
    start += text.length;
    return out;
  });
  // A paragraph with no text left has no child to stand in.
  return next < removed.length ? [...cuts, removed.slice(next).map(pieceOf)] : cuts;
}

const plain = (text: string) => ({ type: "text", text, marks: [] });

/** The children cut as `cuts` says, those of one child together. */
const cutUp = <T extends object>(children: readonly T[], cuts: readonly (readonly Piece[] | null)[], atomAs: (atom: Atom) => object): object[][] =>
  cuts.map((pieces, i) => pieces?.map((piece) => (piece === "whole" ? children[i]! : "removed" in piece ? plain(piece.removed) : "atom" in piece ? atomAs(piece.atom)
    : { ...children[i]!, text: (children[i] as unknown as { text: string }).text.slice(piece.from, piece.to) })) ?? [children[i]!]);

/** The block with its children cut, and its richer copy cut alike. */
function cutBlock(node: DocumentNodeV3, cutsFor: (texts: readonly (string | null)[]) => readonly (readonly Piece[] | null)[]): { node: DocumentNodeV3; cuts: readonly (readonly Piece[] | null)[] } {
  const block = replayRichBlock(node);
  const inline: readonly { readonly type: string }[] | undefined = block?.type === "box" ? block.children.flatMap((p) => p.children)
    : block && "children" in block ? block.children : undefined;
  const cuts = cutsFor(node.children.map((child, i) => (child.type === "text" && ["text", "hardBreak"].includes(inline?.[i]?.type ?? "text") ? child.text : null)));
  const children = cutUp(node.children, cuts, (atom) => atom.child).flat() as DocumentNodeV3["children"];
  if (block === undefined || inline === undefined) return { node: replayBlockWith(node, children, block), cuts };
  const parts = cutUp(inline, cuts, (atom) => atom.rich);
  if (block.type !== "box") return { node: replayBlockWith(node, children, { ...block, children: parts.flat() } as DocumentNodeV4), cuts };
  // A box is one block whose children are paragraphs: each keeps the pieces its own children were cut into.
  let first = 0;
  const paragraphs = block.children.map((p, i) => {
    const end = i === block.children.length - 1 ? parts.length : first + p.children.length;
    const mine = parts.slice(first, end).flat();
    first = end;
    return { ...p, children: mine };
  });
  return { node: replayBlockWith(node, children, { ...block, children: paragraphs } as DocumentNodeV4), cuts };
}

/** Where the marked atoms stand among the cut children. */
function atomMarks(cuts: readonly (readonly Piece[] | null)[], added: ReadonlySet<number>): Map<number, Highlight["kind"]> {
  const out = new Map<number, Highlight["kind"]>();
  let at = 0;
  cuts.forEach((pieces, i) => {
    if (pieces === null) {
      if (added.has(i)) out.set(at, "added");
      at++;
    } else for (const piece of pieces) {
      if (piece !== "whole" && "atom" in piece) out.set(at, "removed");
      at++;
    }
  });
  return out;
}

/** A removed block with only what is gone: the words and the atoms that went on in another paragraph stand there. */
function onlyGone(node: DocumentNodeV3, ranges: readonly Highlight[], atoms: readonly Atom[]) {
  const text = nodeText(node);
  const kept = new Set(atoms.map(({ index }) => index));
  let start = 0;
  let length = 0;
  let end = "";
  const { node: cut, cuts } = cutBlock(node, (texts) => texts.map((words, i): Piece[] | null => {
    if (words === null) return kept.has(i) ? null : [];
    const out: Piece[] = [];
    for (const range of ranges) {
      const from = Math.max(range.from, start);
      const to = Math.min(range.to, start + words.length);
      if (to <= from) continue;
      // Two parts with moved text between them do not run into one word.
      if (from === range.from && end !== "" && !/\s$/u.test(end) && !/^\s/u.test(text[from]!)) { out.push({ removed: " " }); length++; }
      out.push({ from: from - start, to: to - start });
      length += to - from;
      end = text.slice(from, to);
    }
    start += words.length;
    return out;
  }));
  return { node: cut, length, atoms: new Map([...atomMarks(cuts, kept)].map(([at]) => [at, "removed" as const])) };
}

/** The ranges of the text with the removed words in it. */
function marksOf(removed: readonly Removed[], added: readonly Highlight[]): Highlight[] {
  const out: Highlight[] = [];
  let shift = 0;
  let r = 0;
  const take = (until: number) => {
    for (; r < removed.length && removed[r]!.at <= until; r++) {
      const from = removed[r]!.at + shift;
      // An atom has no characters to mark, and words parted by one are still one run.
      if (removed[r]!.text === "") continue;
      const last = out.at(-1);
      if (last?.kind === "removed" && last.to === from) out[out.length - 1] = { ...last, to: from + removed[r]!.text.length };
      else out.push({ from, to: from + removed[r]!.text.length, kind: "removed" });
      shift += removed[r]!.text.length;
    }
  };
  for (const range of added) {
    let { from } = range;
    take(from);
    // Words removed inside a run of added ones part it in two.
    while (r < removed.length && removed[r]!.at < range.to) {
      if (removed[r]!.at > from) out.push({ ...range, from: from + shift, to: removed[r]!.at + shift });
      from = removed[r]!.at;
      take(from);
    }
    out.push({ ...range, from: from + shift, to: range.to + shift });
  }
  take(Infinity);
  return out;
}

/** What changed between two versions, on one sheet. A formula or an image that changed is shown as the later version has it, and so is a table with merged cells. */
export function mergeVersions(before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[]): MergedVersions {
  const words = comparePages(before, after);
  const { left, right } = words;
  const { blocks, lost, fresh: freshAtoms } = blockChanges(before, after, words);
  const earlier = new Map(before.map((node) => [node.id, node]));
  const stands = new Set<string>(after.map((node) => node.id));
  const marks = new Map<string, Highlight[]>();
  const atoms = new Map<string, ReadonlyMap<number, Highlight["kind"]>>();
  const gone = new Set<string>();
  /** The removed blocks by the standing block they came after ("" at the start). */
  const following = new Map<string, DocumentNodeV3[]>();
  let anchor = "";
  for (const node of before) {
    if (stands.has(node.id)) { anchor = node.id; continue; }
    let back = node;
    if (blocks.get(node.id) !== "removed") {
      // Only what is gone: the other words went on in another paragraph and stand there.
      const text = nodeText(node);
      const ranges = left.get(node.id) ?? [];
      const missing = lost.get(node.id) ?? [];
      if (missing.length === 0 && ranges.every(({ from, to }) => text.slice(from, to).trim() === "")) continue;
      const only = onlyGone(node, ranges, missing);
      back = only.node;
      if (only.length > 0) marks.set(node.id, [{ from: 0, to: only.length, kind: "removed" }]);
      if (only.atoms.size > 0) atoms.set(node.id, only.atoms);
    }
    gone.add(node.id);
    following.set(anchor, [...(following.get(anchor) ?? []), back]);
  }
  const tables = new Map<string, TableChange>();
  const nodes = [...(following.get("") ?? [])];
  for (const node of after) {
    const was = earlier.get(node.id);
    const [table, tableWas] = [replayRichBlock(node), was && replayRichBlock(was)];
    const cells = table?.type === "table" && tableWas?.type === "table" && blocks.has(node.id) ? tableChange(tableWas, table) : null;
    if (cells !== null) tables.set(node.id, cells);
    const text = nodeText(node);
    const old = was === undefined ? "" : nodeText(was);
    const { removed: ranges, added: fresh } = joinRewrites(old, left.get(node.id) ?? [], text, right.get(node.id) ?? [], atomPlaces(node));
    const missing = was === undefined ? [] : lost.get(node.id) ?? [];
    const places = ranges.length + missing.length > 0 ? placesIn(old, ranges, text, fresh) : [];
    const whole = wholeWords(ranges.map(({ from, to }) => ({ at: places[from]!, from, text: old.slice(from, to) })), fresh, text);
    const atomsNow = freshAtoms.get(node.id) ?? [];
    const stood = was === undefined ? new Map<number, Atom>() : stoodAtoms(atomsOf(was), missing, atomsOf(node), atomsNow);
    const removed = withAtoms(partedBy(whole.removed, stood.values()), missing, places);
    const found = marksOf(removed, whole.added);
    if (found.length > 0) marks.set(node.id, found);
    const added = new Set(atomsNow.map(({ index }) => index));
    let shown = node;
    if (removed.length > 0) {
      const cut = cutBlock(node, (texts) => cutsOf(texts, removed, stood));
      shown = cut.node;
      const marked = atomMarks(cut.cuts, added);
      if (marked.size > 0) atoms.set(node.id, marked);
    } else if (added.size > 0) atoms.set(node.id, new Map([...added].map((at) => [at, "added"])));
    nodes.push(shown, ...(following.get(node.id) ?? []));
  }
  return { nodes: replayListWith(after, nodes), marks, atoms, blocks, tables, gone };
}

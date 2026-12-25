// What changed between two versions apart from their words: whole blocks without text, and the atoms inside a paragraph.
import { replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";

import type { Highlight } from "./comparison";

/** `formatted`: the same words in another look (bold, italic, underlined, a colour). */
export type BlockChange = "added" | "removed" | "changed" | "formatted";
/** A citation, a footnote, a cross reference or a formula in the text: the child it is and the character of the block's text it stands before. */
export type Atom = { readonly index: number; readonly from: number; readonly key: string; readonly child: DocumentNodeV3["children"][number]; readonly rich: object };

/** A block's content in one form, whichever schema it was saved in: no identity of its own, nothing that is not set. */
const keyOf = (value: unknown): string => JSON.stringify(value, (name, part: unknown) => {
  if (name === "id" || part === null || part === "") return undefined;
  return typeof part === "object" && !Array.isArray(part) ? Object.fromEntries(Object.entries(part as object).sort(([a], [b]) => (a < b ? -1 : 1))) : part;
});

const WORDLESS: ReadonlySet<string> = new Set<DocumentNodeV4["type"]>(["table", "image", "formula", "pageBreak"]);
/** The block when it has no words of its own to mark. */
const wordless = (node: DocumentNodeV3) => {
  const rich = replayRichBlock(node);
  return rich !== undefined && WORDLESS.has(rich.type) ? rich : undefined;
};

/** What the block is, without what is written in it: a heading of a level, a code block, a table with its cells. */
function shapeOf(node: DocumentNodeV3): string {
  const { children: _children, ...shape } = (wordless(node) ?? replayRichBlock(node) ?? node) as unknown as Record<string, unknown>;
  return keyOf(shape.level === 0 ? { ...shape, level: undefined } : shape);
}

/** The children of the richer copy, one for each child of the block. */
function richChildren(node: DocumentNodeV3): readonly object[] | undefined {
  const block = replayRichBlock(node);
  return block?.type === "box" ? block.children.flatMap((p) => p.children) : block && "children" in block ? block.children : undefined;
}

/** The look of each character that stays, a space aside: nobody sees a bold one. The language of a word is not a look. */
function looksOf(node: DocumentNodeV3, changed: readonly Highlight[]): string[] {
  const inline = richChildren(node);
  const out: string[] = [];
  let at = 0;
  let next = 0;
  node.children.forEach((child, i) => {
    if (child.type !== "text") return;
    const marks: readonly unknown[] = (inline?.[i] as { marks?: readonly unknown[] } | undefined)?.marks ?? child.marks;
    const look = marks.filter((mark) => (mark as { type?: string }).type !== "lang").map(keyOf).sort().join();
    for (const unit of child.text.split("")) {
      while (changed[next] !== undefined && changed[next]!.to <= at) next++;
      if ((changed[next]?.from ?? Infinity) > at && unit.trim() !== "") out.push(look);
      at++;
    }
  });
  return out;
}

/** Whether the words both versions have look different. Not told of a paragraph whose text went on in another one. */
export function lookChanged(before: DocumentNodeV3, removed: readonly Highlight[], after: DocumentNodeV3, added: readonly Highlight[]): boolean {
  const was = looksOf(before, removed);
  const is = looksOf(after, added);
  return was.length === is.length && was.some((look, i) => look !== is[i]);
}

/** Every citation, note, cross reference and formula of a block, in order. */
export function atomsOf(node: DocumentNodeV3): Atom[] {
  const inline = richChildren(node);
  const out: Atom[] = [];
  let from = 0;
  node.children.forEach((child, index) => {
    const rich = inline?.[index] ?? child;
    if ((rich as { type: string }).type !== "text") out.push({ index, from, key: keyOf(rich), child, rich });
    else if (child.type === "text") from += child.text.length;
  });
  return out;
}

/** Where the block's atoms stand among the characters of its text. */
export const atomPlaces = (node: DocumentNodeV3): number[] => atomsOf(node).map(({ from }) => from);

/** `list` without one item for each item of `other` that is the same; of equal ones the first go. */
function without<T extends { readonly key: string }>(list: readonly T[], other: readonly { readonly key: string }[]): T[] {
  const left = new Map<string, number>();
  for (const { key } of other) left.set(key, (left.get(key) ?? 0) + 1);
  return list.filter(({ key }) => {
    const count = left.get(key) ?? 0;
    if (count > 0) left.set(key, count - 1);
    return count === 0;
  });
}

type Ranges = ReadonlyMap<string, readonly Highlight[]>;
/** An atom with its place among the characters both versions have, and whether the text beside it stays. */
type Placed = Atom & { readonly place: string; readonly stays: boolean };

function placed(node: DocumentNodeV3, changed: readonly Highlight[] = []): Placed[] {
  const inRange = (at: number) => changed.some(({ from, to }) => from <= at && at < to);
  return atomsOf(node).map((atom) => {
    const before = changed.reduce((sum, { from, to }) => sum + Math.max(0, Math.min(to, atom.from) - from), 0);
    return { ...atom, place: `${atom.from - before} ${atom.key}`, stays: !inRange(atom.from - 1) && !inRange(atom.from) };
  });
}

/** The atoms of `list` that `other` does not have. The same citation can stand in a paragraph twice, so those in the same place are paired first. */
function unpaired(list: readonly Placed[], other: readonly Placed[]): Placed[] {
  const byPlace = (atoms: readonly Placed[]) => atoms.map((atom) => ({ key: atom.place, atom }));
  const rest = without(byPlace(list), byPlace(other)).map(({ atom }) => atom);
  return without(rest, without(byPlace(other), byPlace(list)).map(({ atom }) => atom));
}

/** What did not go on in another paragraph. Of equal atoms, the one whose own text stays is taken to be the one that went on. */
function notMoved(list: readonly InBlock[], other: readonly InBlock[]): InBlock[] {
  const left = new Set(without([...list.filter(({ stays }) => stays), ...list.filter(({ stays }) => !stays)], other));
  return list.filter((atom) => left.has(atom));
}

type InBlock = Placed & { readonly block: string };
const byBlock = (atoms: readonly InBlock[]) => {
  const out = new Map<string, Atom[]>();
  for (const { block, ...atom } of atoms) out.set(block, [...(out.get(block) ?? []), atom]);
  return out as ReadonlyMap<string, readonly Atom[]>;
};

/** What went on in another paragraph, or stands under another id, is neither removed nor added. `left` and `right` are what changed in the words (`comparePages`). */
export function blockChanges(before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[], { left, right }: { readonly left: Ranges; readonly right: Ranges }) {
  const earlier = new Map<string, DocumentNodeV3>(before.map((node) => [node.id, node]));
  const later = new Map<string, DocumentNodeV3>(after.map((node) => [node.id, node]));
  const blocks = new Map<string, BlockChange>();
  const lost: InBlock[] = [];
  const fresh: InBlock[] = [];
  const goneBlocks: { id: string; key: string }[] = [];
  const newBlocks: { id: string; key: string }[] = [];
  for (const node of before) {
    const now = later.get(node.id);
    if (now === node) continue;
    lost.push(...unpaired(placed(node, left.get(node.id)), now ? placed(now, right.get(now.id)) : []).map((atom) => ({ ...atom, block: node.id })));
    if (now === undefined) {
      if (wordless(node)) goneBlocks.push({ id: node.id, key: shapeOf(node) });
    } else if (shapeOf(node) !== shapeOf(now)) blocks.set(node.id, "changed");
  }
  for (const node of after) {
    const was = earlier.get(node.id);
    if (was === node) continue;
    fresh.push(...unpaired(placed(node, right.get(node.id)), was ? placed(was, left.get(was.id)) : []).map((atom) => ({ ...atom, block: node.id })));
    if (was === undefined && wordless(node)) newBlocks.push({ id: node.id, key: shapeOf(node) });
  }
  for (const { id } of without(goneBlocks, newBlocks)) blocks.set(id, "removed");
  for (const { id } of without(newBlocks, goneBlocks)) blocks.set(id, "added");
  return { blocks, lost: byBlock(notMoved(lost, fresh)), fresh: byBlock(notMoved(fresh, lost)) };
}

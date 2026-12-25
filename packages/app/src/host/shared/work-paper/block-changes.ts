// What changed between two versions apart from their words: whole blocks without text, and the atoms inside a paragraph.
import { nodeText, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";

export type BlockChange = "added" | "removed" | "changed";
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

function atomsOf(node: DocumentNodeV3): Atom[] {
  const block = replayRichBlock(node);
  const inline: readonly object[] | undefined = block?.type === "box" ? block.children.flatMap((p) => p.children)
    : block && "children" in block ? block.children : undefined;
  const out: Atom[] = [];
  let from = 0;
  node.children.forEach((child, index) => {
    const rich = inline?.[index] ?? child;
    if ((rich as { type: string }).type !== "text") out.push({ index, from, key: keyOf(rich), child, rich });
    else if (child.type === "text") from += child.text.length;
  });
  return out;
}

/** `list` without one item for each item of `other` that is the same. */
function without<T extends { readonly key: string }>(list: readonly T[], other: readonly { readonly key: string }[]): T[] {
  const left = new Map<string, number>();
  for (const { key } of other) left.set(key, (left.get(key) ?? 0) + 1);
  return list.filter(({ key }) => {
    const count = left.get(key) ?? 0;
    if (count > 0) left.set(key, count - 1);
    return count === 0;
  });
}

type InBlock = Atom & { readonly block: string };
const byBlock = (atoms: readonly InBlock[]) => {
  const out = new Map<string, Atom[]>();
  for (const { block, ...atom } of atoms) out.set(block, [...(out.get(block) ?? []), atom]);
  return out as ReadonlyMap<string, readonly Atom[]>;
};

/** What went on in another paragraph, or stands under another id, is neither removed nor added. */
export function blockChanges(before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[]) {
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
    lost.push(...without(atomsOf(node), now ? atomsOf(now) : []).map((atom) => ({ ...atom, block: node.id })));
    if (now === undefined) {
      if (wordless(node)) goneBlocks.push({ id: node.id, key: shapeOf(node) });
    } else if (shapeOf(node) !== shapeOf(now)) blocks.set(node.id, "changed");
  }
  for (const node of after) {
    const was = earlier.get(node.id);
    if (was === node) continue;
    fresh.push(...without(atomsOf(node), was ? atomsOf(was) : []).map((atom) => ({ ...atom, block: node.id })));
    if (was === undefined && wordless(node)) newBlocks.push({ id: node.id, key: shapeOf(node) });
  }
  for (const { id } of without(goneBlocks, newBlocks)) blocks.set(id, "removed");
  for (const { id } of without(newBlocks, goneBlocks)) blocks.set(id, "added");
  return { blocks: blocks as ReadonlyMap<string, BlockChange>, lost: byBlock(without(lost, fresh)), fresh: byBlock(without(fresh, lost)) };
}

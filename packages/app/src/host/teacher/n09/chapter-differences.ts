import { nodeText, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { compareText, type comparePages, type Highlight } from "../../shared/work-paper/comparison";

type Nodes = readonly DocumentNodeV3[];

type FormulaPlace = {
  id: string; key: string; title: string | null; number: number;
  type: "formula" | "paragraph" | "box"; tex: string[];
};

/** One chapter in two versions. `before` and `after` hold its own blocks, without its subchapters; an absent side is empty. */
export type ChapterDifference = {
  /** Heading id, or `START` for the text before the first heading. */
  key: string; label: string | null; before: Nodes; after: Nodes;
  added: number; removed: number;
  /** Something inside the chapter differs, also formatting, a picture or the order of its blocks, which add and remove no text. */
  edited: boolean;
  /** The chapter stands elsewhere among the chapters both versions have. */
  moved: boolean;
  /** A formula differs; its notation is not counted as characters. */
  formula: boolean;
  /** Paired by block id across the entire work, listed in the second version's chapter. */
  formulas: { id: string; first: string; second: string; sameChapter: boolean }[];
  /** Only the observations on this side of a changed chapter boundary. */
  places?: { first: FormulaPlace[]; second: FormulaPlace[] };
  /** Expressions in boxes that cannot be paired at the same place. Keep the two lists separate. */
  unpaired?: { first: string[]; second: string[] };
  /** Counted characters stand in a table, footnote or description, which the page shows without a mark. */
  unmarked: boolean;
  changed: boolean;
};

export const START = "start";

function sectionsOf(nodes: Nodes) {
  const sections = new Map<string, { label: string | null; nodes: DocumentNodeV3[] }>();
  let current: DocumentNodeV3[] | null = null;
  for (const node of nodes) {
    const label = node.type === "heading" ? nodeText(node).trim() : "";
    if (label || current === null) sections.set(label ? node.id : START, { label: label || null, nodes: current = [] });
    current.push(node);
  }
  return sections;
}

const sameNode = (a: DocumentNodeV3, b: DocumentNodeV3 | undefined) => a === b || (b !== undefined
  && JSON.stringify([a, replayRichBlock(a)]) === JSON.stringify([b, replayRichBlock(b)]));

const SEPARATOR = "\u0000";

/** Written text outside the running text of a block: footnotes, table cells, and the title, source and description of a table or picture. */
function extraText(node: DocumentNodeV3) {
  const rich = replayRichBlock(node);
  const parts = node.children.flatMap((child) => child.type === "footnote" ? [child.text] : []);
  if (rich?.type === "table") parts.push(rich.title ?? "", ...rich.rows.flat(), rich.source ?? "");
  if (rich?.type === "image") parts.push(rich.title ?? "", rich.alt ?? "", rich.source ?? "");
  if (rich?.type === "music") parts.push(rich.caption ?? "", rich.source);
  return parts.join(SEPARATOR);
}

const formulasOf = (nodes: Nodes) => JSON.stringify(nodes.flatMap((node) => {
  const rich = replayRichBlock(node);
  if (rich?.type === "formula") return [rich.tex];
  return rich && "children" in rich ? rich.children.flatMap((child) => child.type === "inlineFormula" ? [child.tex] : []) : [];
}));

// A repeated id anywhere, including in another box or on another kind of block, is ambiguous.
function uniqueFormulas(nodes: Nodes, sections: ReturnType<typeof sectionsOf>) {
  const counts = new Map<string, number>();
  const count = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const node of nodes) {
    count(node.id);
    const block = replayRichBlock(node);
    if (block?.type === "box") for (const part of block.children) count(part.id);
  }
  const formulas = new Map<string, { tex: string; context: string | null }>();
  for (const node of nodes) {
    const block = replayRichBlock(node);
    if (!node.id || block?.id !== node.id || counts.get(node.id) !== 1) continue;
    if (block.type === "formula") {
      formulas.set(node.id, { tex: block.tex, context: null });
    } else if (block.type === "paragraph" || block.type === "box") {
      const parts = block.type === "box" ? block.children : [block];
      parts.forEach((part, index) => {
        if (!part.id || counts.get(part.id) !== 1) return;
        const inline = part.children.filter(child => child.type === "inlineFormula");
        if (inline.length !== 1) return;
        const children = part.children.map(child => child.type === "inlineFormula" ? null : child);
        const box = block.type === "box" ? [node.id, block.kind, index] : null;
        formulas.set(part.id, { tex: inline[0]!.tex, context: JSON.stringify([box, { ...part, children }]) });
      });
    }
  }
  // Count headings in each original snapshot, before combining the two orders.
  const places = new Map<string, FormulaPlace>();
  let number = 0;
  for (const [key, { label, nodes: group }] of sections) {
    if (label !== null) number++;
    if (key !== START && counts.get(key) !== 1) continue;
    for (const node of group) {
      const block = replayRichBlock(node);
      if (!node.id || block?.id !== node.id || counts.get(node.id) !== 1) continue;
      if (block.type !== "formula" && block.type !== "paragraph" && block.type !== "box") continue;
      const tex = block.type === "formula" ? [block.tex] :
        (block.type === "box" ? block.children : [block]).flatMap(part =>
          part.children.flatMap(child => child.type === "inlineFormula" ? [child.tex] : []));
      if (tex.length) places.set(node.id, { id: node.id, key, title: label, number, type: block.type, tex });
    }
  }
  return { formulas, places };
}

function differentChapters(a: Map<string, FormulaPlace>, b: Map<string, FormulaPlace>) {
  const ids = new Set<string>();
  for (const [id, place] of a) {
    const other = b.get(id);
    if (other?.type === place.type && other.key !== place.key) ids.add(id);
  }
  return ids;
}

function boxSlots(nodes: Nodes, paired: Set<string>) {
  return nodes.flatMap(node => {
    const block = replayRichBlock(node);
    if (block?.type !== "box") return [];
    return block.children.flatMap((part, index) => {
      if (paired.has(part.id)) return [];
      const tex = part.children.flatMap(child => child.type === "inlineFormula" ? [child.tex] : []);
      return tex.length ? [{ box: node.id, paragraph: part.id, index, tex }] : [];
    });
  });
}

const characters = (nodes: Nodes, highlights: ReadonlyMap<string, Highlight[]>, textOf: (node: DocumentNodeV3) => string) => nodes.reduce((sum, node) => {
  const ranges = highlights.get(node.id);
  if (!ranges) return sum;
  const text = textOf(node);
  return ranges.reduce((n, { from, to }) => n + [...text.slice(from, to).replaceAll(SEPARATOR, "")].length, sum);
}, 0);

/** The chapters that moved: all but the largest set that kept its order, so moving one chapter does not mark the rest. */
function movedChapters(left: ReturnType<typeof sectionsOf>, right: ReturnType<typeof sectionsOf>) {
  const places = new Map([...left.keys()].map((key, i) => [key, i]));
  const shared = [...right.keys()].filter((key) => key !== START && places.has(key));
  const best: { weight: number; previous: number }[] = [];
  let last = -1;
  shared.forEach((key, i) => {
    let previous = -1;
    for (let j = 0; j < i; j++) {
      if (places.get(shared[j]!)! < places.get(key)! && best[j]!.weight > (best[previous]?.weight ?? 0)) previous = j;
    }
    best.push({ weight: left.get(key)!.nodes.length + (best[previous]?.weight ?? 0), previous });
    if (best[i]!.weight > (best[last]?.weight ?? 0)) last = i;
  });
  const moved = new Set(shared);
  for (let i = last; i >= 0; i = best[i]!.previous) moved.delete(shared[i]!);
  return moved;
}

/** Chapters of both versions in the order of the later one; a chapter only in the earlier version follows its old neighbour. */
export function chapterDifferences(before: Nodes, after: Nodes, differences: ReturnType<typeof comparePages>): ChapterDifference[] {
  const left = sectionsOf(before);
  const right = sectionsOf(after);
  const order = [...right.keys()];
  let previous = -1;
  for (const key of left.keys()) {
    const at = order.indexOf(key);
    if (at >= 0) previous = at;
    else order.splice(++previous, 0, key);
  }
  const moved = movedChapters(left, right);
  const { formulas: firstFormulas, places: first } = uniqueFormulas(before, left);
  const { formulas: secondFormulas, places: second } = uniqueFormulas(after, right);
  const across = differentChapters(first, second);
  const extras = compareText(before, after, extraText);
  return order.map((key) => {
    const a = left.get(key)?.nodes ?? [];
    const b = right.get(key)?.nodes ?? [];
    const edited = a.length !== b.length || a.some((node, i) => !sameNode(node, b[i]));
    const originalIds = new Set(a.map(node => node.id));
    const formulas = edited ? b.flatMap(node => {
      const block = replayRichBlock(node);
      const parts = block?.type === "box" ? block.children : [node];
      return parts.flatMap(({ id }) => {
        const first = firstFormulas.get(id);
        const second = secondFormulas.get(id);
        if (!first || !second || first.tex === second.tex || first.context !== second.context) return [];
        const sameChapter = originalIds.has(node.id);
        if (first.context !== null && !sameChapter) return [];
        return [{ id, first: first.tex, second: second.tex, sameChapter }];
      });
    }) : [];
    const paired = new Set(formulas.map(f => f.id));
    const local = (node: DocumentNodeV3) => !across.has(node.id);
    const places = {
      first: a.flatMap(node => local(node) ? [] : [first.get(node.id)!]),
      second: b.flatMap(node => local(node) ? [] : [second.get(node.id)!]),
    };
    const crossed = places.first.length + places.second.length > 0;
    const oldSlots = edited ? boxSlots(crossed ? a.filter(local) : a, paired) : [];
    const newSlots = edited ? boxSlots(crossed ? b.filter(local) : b, paired) : [];
    const separate = JSON.stringify(oldSlots) !== JSON.stringify(newSlots);
    const extraAdded = characters(b, extras.right, extraText);
    const extraRemoved = characters(a, extras.left, extraText);
    return {
      key, label: (right.get(key) ?? left.get(key))!.label, before: a, after: b,
      added: characters(b, differences.right, nodeText) + extraAdded,
      removed: characters(a, differences.left, nodeText) + extraRemoved,
      edited, moved: moved.has(key), formulas, formula: edited && (crossed || separate || formulas.length > 0 || formulasOf(a) !== formulasOf(b)),
      ...(crossed ? { places } : {}),
      ...(separate ? { unpaired: { first: oldSlots.flatMap(s => s.tex), second: newSlots.flatMap(s => s.tex) } } : {}),
      unmarked: extraAdded + extraRemoved > 0,
      changed: edited || moved.has(key),
    };
  });
}

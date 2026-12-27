import type { Node as PmNode } from "@tiptap/pm/model";

import type { EvidenceSourceV2 } from "@/domain/forensics/evidence-segment-v2";
import { cellChanges, cellText, type ReplayCellChange } from "./replay-tables";
import { difference } from "./text-difference";

/**
 * The text of atoms one step took out of a top-level block and put into it: of its footnotes, or of the `cells` when the block is
 * a table. An atom's text is no part of the block's own text, whose positions stay as they are. Of a footnote only `text` is
 * read: `content` says the same text again.
 */
export type ReplayFootnoteChange = { readonly blockId: string; readonly removed: string; readonly inserted: string; readonly cells?: readonly ReplayCellChange[] };
export type FootnoteText = { readonly removed: string; readonly inserted: string };
type WithFootnotes = { readonly removed: string; readonly inserted: string; readonly footnotes?: FootnoteText; readonly cells?: readonly ReplayCellChange[] };

/** What an entry of a paragraph's history took out and put in, with the text of its footnotes and cells; `between` parts them for a reader. */
export function editText({ removed, inserted, footnotes, cells = [] }: WithFootnotes, between = ""): FootnoteText {
  const table = cellText(cells, between);
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(between);
  return { removed: join(removed, footnotes?.removed, table.removed), inserted: join(inserted, footnotes?.inserted, table.inserted) };
}

type Found = { note: PmNode; blockId: string | null };
/** A step as the record keeps it; only what is read here. */
type Step = { stepType: string; attr?: unknown; value?: unknown; slice?: { content?: readonly { type: string }[] } };

function atomsIn(doc: PmNode, from: number, to: number): Found[] {
  const found: Found[] = [];
  let blockId: string | null = null;
  doc.nodesBetween(from, to, (node, _pos, holder) => {
    if (holder === doc) blockId = typeof node.attrs.nodeId === "string" ? node.attrs.nodeId : null;
    if (node.type.name === "footnote" || node.type.name === "table") found.push({ note: node, blockId });
  });
  return found;
}

const textOf = (note: PmNode): string => (typeof note.attrs.text === "string" ? note.attrs.text : "");

/** Footnotes taken out and put in by one edit, paired: first the ones that say the same, then the others in their order. */
function footnotePairs(removed: readonly string[], inserted: readonly string[]): FootnoteText[] {
  const left = [...removed];
  const fresh = inserted.filter((text) => {
    const at = left.indexOf(text);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  return Array.from({ length: Math.max(left.length, fresh.length) }, (_, i) => difference(left[i] ?? "", fresh[i] ?? ""));
}

/**
 * Reads the footnotes and the tables of one event, step by step. A block can be put in before it has an id, which a later step
 * of the same event gives it; its atoms are read at that step, as the block's own text is.
 */
export function footnoteReader(source: EvidenceSourceV2, steps: readonly unknown[]) {
  const unnamed = new Set<PmNode>();
  // A table at the start of the document is written again as a new one before it, which then gets the id of the old one.
  const rewritten = new Map<string, PmNode>();
  // The record names these texts whole, as the server counts them. Any other replacement of a footnote is an edit of its text.
  const whole = source === "paste" || source === "drop";
  return (before: PmNode, after: PmNode, step: unknown, from: number, to: number, end: number): ReplayFootnoteChange[] | undefined => {
    if (!before.type.schema.nodes.footnote) return;
    const { stepType, slice } = step as Step;
    const blocks = new Map<string, { removed: string[]; inserted: string[]; tables: { removed?: PmNode; inserted?: PmNode } }>();
    const add = (id: string, side: "removed" | "inserted", atom: PmNode) => {
      const block = blocks.get(id) ?? { removed: [], inserted: [], tables: {} };
      if (atom.type.name === "table") block.tables[side] = atom;
      else block[side].push(textOf(atom));
      blocks.set(id, block);
    };
    const front = stepType === "replace" && to === from + 1 && end === from && from > 0 ? before.nodeAt(from - 1) : null;
    const isRewritten = (id: string) => front?.type.name === "table" && unnamed.has(front)
      && steps.slice(steps.indexOf(step) + 1).some((later) => (later as Step).stepType === "attr" && (later as Step).attr === "nodeId" && (later as Step).value === id);
    // `from..end` after a replacement holds exactly what it put in. Wrapping a paragraph in a box moves its footnotes only.
    if (stepType === "replace") {
      if (from < to) {
        for (const { note, blockId } of atomsIn(before, from, to)) {
          if (unnamed.delete(note) || blockId === null) continue;
          if (note.type.name === "table" && isRewritten(blockId)) rewritten.set(blockId, note);
          else add(blockId, "removed", note);
        }
      }
      if (slice?.content?.some((node) => node.type !== "text")) {
        for (const { note, blockId } of atomsIn(after, from, end)) if (blockId === null) unnamed.add(note); else add(blockId, "inserted", note);
      }
    } else if (stepType === "attr" && (unnamed.size > 0 || rewritten.size > 0)) {
      const block = after.nodeAt(from);
      const id: unknown = block?.attrs.nodeId;
      if (block && typeof id === "string" && after.resolve(from).depth === 0) {
        const old = rewritten.get(id);
        if (old) add(id, "removed", old);
        rewritten.delete(id);
        // The step makes the block anew; what the block holds stays the same.
        const table = before.nodeAt(from);
        if (table && unnamed.delete(table)) add(id, "inserted", block);
        block.descendants((node) => { if (unnamed.delete(node)) add(id, "inserted", node); });
      }
    }
    const changes = [...blocks].flatMap(([blockId, { removed, inserted, tables }]) => {
      const pairs = whole ? [{ removed: removed.join(""), inserted: inserted.join("") }]
        : footnotePairs(removed, inserted);
      // One table written over itself is an edit of it whatever the source, as the server reads it; a pasted range is whole.
      const edited = !whole || stepType === "attr" || (to === from + 1 && end === to);
      const cells = edited ? cellChanges(tables.removed, tables.inserted, whole) : [...cellChanges(tables.removed, undefined), ...cellChanges(undefined, tables.inserted)];
      const change = { blockId, removed: pairs.map((p) => p.removed).join(""), inserted: pairs.map((p) => p.inserted).join(""), ...(cells.length > 0 && { cells }) };
      return change.removed === "" && change.inserted === "" && cells.length === 0 ? [] : [change];
    });
    return changes.length > 0 ? changes : undefined;
  };
}

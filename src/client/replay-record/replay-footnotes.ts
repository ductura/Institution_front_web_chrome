import type { Node as PmNode } from "@tiptap/pm/model";

import type { EvidenceSourceV2 } from "@/domain/forensics/evidence-segment-v2";
import { difference } from "./text-difference";

/**
 * The footnote text one step took out of a top-level block and put into it. A footnote is an atom, so its text is no part of
 * the block's own text, whose positions stay as they are. Only `text` is read: `content` says the same text again.
 */
export type ReplayFootnoteChange = { readonly blockId: string; readonly removed: string; readonly inserted: string };
export type FootnoteText = { readonly removed: string; readonly inserted: string };
type WithFootnotes = { readonly removed: string; readonly inserted: string; readonly footnotes?: FootnoteText };

/** What an entry of a paragraph's history took out and put in, with the text of its footnotes; `between` parts the two for a reader. */
export function editText({ removed, inserted, footnotes }: WithFootnotes, between = ""): FootnoteText {
  const join = (a: string, b = "") => a + (a !== "" && b !== "" ? between : "") + b;
  return { removed: join(removed, footnotes?.removed), inserted: join(inserted, footnotes?.inserted) };
}

type Found = { note: PmNode; blockId: string | null };

function footnotesIn(doc: PmNode, from: number, to: number): Found[] {
  const found: Found[] = [];
  let blockId: string | null = null;
  doc.nodesBetween(from, to, (node, _pos, holder) => {
    if (holder === doc) blockId = typeof node.attrs.nodeId === "string" ? node.attrs.nodeId : null;
    if (node.type.name === "footnote") found.push({ note: node, blockId });
  });
  return found;
}

const textOf = (note: PmNode): string => (typeof note.attrs.text === "string" ? note.attrs.text : "");

/**
 * Reads the footnotes of one event, step by step. A block can be put in before it has an id, which a later step of the same
 * event gives it; its footnotes are read at that step, as the block's own text is.
 */
export function footnoteReader(source: EvidenceSourceV2) {
  const unnamed = new Set<PmNode>();
  // The record names these texts whole, as the server counts them. Any other replacement of a footnote is an edit of its text.
  const whole = source === "paste" || source === "drop";
  return (before: PmNode, after: PmNode, step: unknown, from: number, to: number, end: number): ReplayFootnoteChange[] | undefined => {
    if (!before.type.schema.nodes.footnote) return;
    const { stepType, slice } = step as { stepType: string; slice?: { content?: readonly { type: string }[] } };
    const blocks = new Map<string, { removed: string[]; inserted: string[] }>();
    const add = (id: string, side: "removed" | "inserted", note: PmNode) => {
      const block = blocks.get(id) ?? { removed: [], inserted: [] };
      block[side].push(textOf(note));
      blocks.set(id, block);
    };
    // `from..end` after a replacement holds exactly what it put in. Wrapping a paragraph in a box moves its footnotes only.
    if (stepType === "replace") {
      if (from < to) for (const { note, blockId } of footnotesIn(before, from, to)) if (!unnamed.delete(note) && blockId !== null) add(blockId, "removed", note);
      if (slice?.content?.some((node) => node.type !== "text")) {
        for (const { note, blockId } of footnotesIn(after, from, end)) if (blockId === null) unnamed.add(note); else add(blockId, "inserted", note);
      }
    } else if (stepType === "attr" && unnamed.size > 0) {
      const block = after.nodeAt(from);
      const id: unknown = block?.attrs.nodeId;
      if (block && typeof id === "string" && after.resolve(from).depth === 0) {
        block.descendants((node) => { if (unnamed.delete(node)) add(id, "inserted", node); });
      }
    }
    const changes = [...blocks].flatMap(([blockId, { removed, inserted }]) => {
      const pairs = whole ? [{ removed: removed.join(""), inserted: inserted.join("") }]
        : Array.from({ length: Math.max(removed.length, inserted.length) }, (_, i) => difference(removed[i] ?? "", inserted[i] ?? ""));
      const change = { blockId, removed: pairs.map((p) => p.removed).join(""), inserted: pairs.map((p) => p.inserted).join("") };
      return change.removed === "" && change.inserted === "" ? [] : [change];
    });
    return changes.length > 0 ? changes : undefined;
  };
}

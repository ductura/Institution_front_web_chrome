// R-79: where a change ended up in the finished work, and which paragraphs of that work each source reached.
import type { ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { atomLabel, characters } from "@/components/replay/replay-view";
import { withFootnoteContent } from "@/domain/citation/footnote-words";
import { citedSourcesOf, type CitationNodeV5, type DocumentNodeV3 } from "@/domain/document";

import { chaptersOf } from "./portions";
import type { Histories } from "./video";

/** R-132: only the server marks a receipt. Keep one entry for the first shown change
 * of each marked segment, even when two segments have the same pair of minutes. */
export function lateSegments(changes: readonly ReplayPlayerChange[]) {
  const segments = new Map<number, { index: number; segment: number; arrival: NonNullable<ReplayPlayerChange["arrival"]> }>();
  for (const { index, segment, arrival } of changes) {
    if (arrival?.late === true && !segments.has(segment)) segments.set(segment, { index, segment, arrival });
  }
  return [...segments.values()];
}

/** R-132: the last receipt before the first break of the record, by a gap or by steps the browser says were not
 * received. `lastReceipt` when nothing breaks it; null when the break leaves no receipt to name. */
export function completeUntil(entries: readonly ReplayPlayerEntry[], lastReceipt: string): string | null {
  let before: string | null = null;
  for (const entry of entries) {
    if (entry.entry === "gap" || entry.change.stepsNotReceived) return before;
    before = entry.change.arrival?.received ?? null;
  }
  return lastReceipt;
}

export type FinishedWork = { nodes: readonly DocumentNodeV3[]; sources: readonly unknown[] };
export type Place = { ordinal: number; chapter: string | null };
export type SourceUse = {
  sourceId: string;
  label: string;
  /** In the order of the work. `last` is the paragraph's last recorded change, null when the record has none. */
  paragraphs: { id: string; ordinal: number; last: number | null }[];
};

/** Each paragraph's place in the finished work, from 1, with the innermost chapter that holds it. */
export function placesOf(nodes: readonly DocumentNodeV3[]): Map<string, Place> {
  const innermost = new Map<string, string>();
  // A nested chapter follows its parent, so the last one to name a paragraph is the innermost.
  for (const chapter of chaptersOf(nodes)) for (const id of chapter.ids) innermost.set(id, chapter.label);
  return new Map(nodes.map((node, i) => [node.id, { ordinal: i + 1, chapter: innermost.get(node.id) ?? null }]));
}

/** Sources in the order the finished work first cites them: never by how often, which would rank them. */
export function sourceUses({ nodes, sources }: FinishedWork, histories: Histories): SourceUse[] {
  const uses = new Map<string, SourceUse>();
  nodes.forEach((node, i) => {
    for (const child of withFootnoteContent(node.children)) {
      if (child.type !== "citation") continue;
      // One citation may name several sources (v5); each of them reaches this paragraph.
      for (const { sourceId } of citedSourcesOf(child as CitationNodeV5)) {
        let use = uses.get(sourceId);
        // The page belongs to one citation, not to the source, so the name is of the source alone.
        if (!use) uses.set(sourceId, use = { sourceId, label: atomLabel({ type: "citation", sourceId }, sources) ?? "", paragraphs: [] });
        if (use.paragraphs.at(-1)?.id === node.id) continue;
        const last = histories.get(node.id)?.findLast((entry) => entry.entry === "change");
        use.paragraphs.push({ id: node.id, ordinal: i + 1, last: last?.entry === "change" ? last.index : null });
      }
    }
  });
  return [...uses.values()];
}

/** Characters one change added and removed, over every paragraph it touched. */
export function changedCharacters(edits: readonly { removed: string; inserted: string }[]) {
  return edits.reduce((sum, e) => ({ added: sum.added + characters(e.inserted), removed: sum.removed + characters(e.removed) }), { added: 0, removed: 0 });
}

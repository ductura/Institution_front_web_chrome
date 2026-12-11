/**
 * ED-REPRODUKCIJA-VIDEO C: the facts beside the sheet, as in the replay prototype. The card of a mark says what the record
 * logs about it and about its paragraph. Pure, so tested on their own; nothing here judges.
 */
import type { DocumentNodeV3 } from "@/domain/document";

import type { Histories, VideoMark } from "./video";

export type MarkFacts = {
  kind: "paste" | "drop" | "delete";
  chars: number;
  /** How many paragraphs the mark touched, so the words say "odlomak" or "odlomci". */
  paragraphs: number;
  /**
   * Whether a paragraph of the mark carries a citation in the finished work, or "gone" when none of its paragraphs is in
   * the finished work: then there is no paragraph to say anything of.
   */
  cited: "yes" | "no" | "gone";
  /** Changes made to the mark's paragraphs after it. */
  later: number;
};

const cites = (node: DocumentNodeV3): boolean => node.children.some((child) => child.type !== "text" && "sourceId" in child);

export function markFacts(mark: VideoMark, histories: Histories, finalNodes: readonly DocumentNodeV3[]): MarkFacts {
  const later = new Set(mark.blockIds.flatMap((id) => (histories.get(id) ?? []).flatMap((e) => (e.entry === "change" && e.index > mark.index ? [e.index] : []))));
  const kept = finalNodes.filter((node) => mark.blockIds.includes(node.id));
  return {
    kind: mark.kind === "delete" ? "delete" : mark.source === "drop" ? "drop" : "paste",
    chars: mark.chars,
    paragraphs: mark.blockIds.length,
    cited: kept.length === 0 ? "gone" : kept.some(cites) ? "yes" : "no",
    later: later.size,
  };
}

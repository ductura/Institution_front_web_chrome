/**
 * ED-REPRODUKCIJA-VIDEO C: the facts beside the sheet, as in the replay prototype. The card of a mark says what the record
 * logs about it and about its paragraph; the totals give the sessions and their minutes, with no count of characters by
 * origin (D-127). Pure, so tested on their own; nothing here judges.
 */
import type { DocumentNodeV3 } from "@/domain/document";

import type { SessionSpan } from "./model";
import type { Histories, VideoMark } from "./video";

export type MarkFacts = {
  kind: "paste" | "drop" | "delete";
  chars: number;
  /** A paragraph of the mark carries a citation in the finished work. */
  cited: boolean;
  /** Changes made to the mark's paragraphs after it. */
  later: number;
};

const cites = (node: DocumentNodeV3): boolean => node.children.some((child) => child.type !== "text" && "sourceId" in child);

export function markFacts(mark: VideoMark, histories: Histories, finalNodes: readonly DocumentNodeV3[]): MarkFacts {
  const later = new Set(mark.blockIds.flatMap((id) => (histories.get(id) ?? []).flatMap((e) => (e.entry === "change" && e.index > mark.index ? [e.index] : []))));
  return {
    kind: mark.kind === "delete" ? "delete" : mark.source === "drop" ? "drop" : "paste",
    chars: mark.chars,
    cited: finalNodes.some((node) => mark.blockIds.includes(node.id) && cites(node)),
    later: later.size,
  };
}

/** The writing time of the record: the sessions' minutes added up; a session shorter than a minute adds none. */
export const writingMinutes = (spans: readonly SessionSpan[], minutes: (span: SessionSpan) => number | null): number =>
  spans.reduce((sum, span) => sum + (minutes(span) ?? 0), 0);

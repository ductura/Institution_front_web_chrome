/**
 * ED-REPRODUKCIJA-VIDEO C: the facts beside the sheet, as in the replay prototype. The card of a mark says what the record
 * logs about it and about its paragraph; the totals add up the characters put in up to the change shown. Pure, so tested
 * on their own; nothing here judges.
 */
import type { DocumentNodeV3 } from "@/domain/document";
import { characters } from "@/components/replay/replay-view";

import type { SessionSpan } from "./model";
import { pasted, type Histories, type VideoMark } from "./video";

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

/** The characters put in up to change `n`: typed from the keyboard, and put in from outside it (a paste or a drop). */
export function totalsAt(histories: Histories, n: number): { typed: number; pasted: number } {
  let typed = 0;
  let put = 0;
  for (const history of histories.values()) {
    for (const e of history) {
      if (e.entry !== "change" || e.index > n) continue;
      if (pasted(e.source)) put += characters(e.inserted);
      else typed += characters(e.inserted);
    }
  }
  return { typed, pasted: put };
}

/** The writing time of the record: the sessions' minutes added up; a session shorter than a minute adds none. */
export const writingMinutes = (spans: readonly SessionSpan[], minutes: (span: SessionSpan) => number | null): number =>
  spans.reduce((sum, span) => sum + (minutes(span) ?? 0), 0);

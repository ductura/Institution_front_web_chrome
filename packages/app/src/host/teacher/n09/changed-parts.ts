import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { difference } from "@/client/replay-record/text-difference";
import { eventMessages } from "./event.messages.hr";

export type TextEdit = Extract<ParagraphHistoryEntry, { entry: "change" }>;

// Notes may be aggregated and merged cells may contain only the changed spaces.
// Present the same deltas as EventFacts, without inferring an atom's full text.
export function changedParts(edit: TextEdit) {
  const parts = edit.footnotes ? [{ label: eventMessages.notes, ...edit.footnotes }] : [];
  for (const { place, before, after } of edit.cells ?? []) {
    const coordinates = /^(\d+):(\d+)$/u.exec(place);
    const label = coordinates ? eventMessages.cell(Number(coordinates[1]) + 1, Number(coordinates[2]) + 1) : eventMessages.table;
    parts.push({ label, ...difference(before, after) });
  }
  return parts.filter(part => part.removed || part.inserted);
}

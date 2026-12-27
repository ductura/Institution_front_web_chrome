import { editText } from "@/client/replay-record/replay-footnotes";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { characters } from "@/components/replay/replay-view";
import { DELETE_MARK_CHARS, REPLACE_MARK_CHARS, pasted, type Histories } from "./video";

// Relative emphasis for a quick review only. Never infer elapsed time or authorship.
// Read each delta once, without scanning cumulative paragraph snapshots.
export function quickEvents(changes: readonly ReplayPlayerChange[], histories: Histories): { index: number; weight: number }[] {
  const edits = new Map<number, { inserted: number; removed: number; boundary: number }>();
  for (const history of histories.values()) {
    for (const event of history) {
      if (event.entry !== "change") continue;
      const edit = edits.get(event.index) ?? { inserted: 0, removed: 0, boundary: 0 };
      const text = editText(event);
      edit.inserted += characters(text.inserted);
      edit.removed += characters(text.removed);
      if (event.before === null || event.after === null || /[\r\n]/u.test(event.inserted)) edit.boundary = 3;
      else if (edit.boundary < 2 && /[.!?…]["'”’»)]*\s*$/u.test(event.inserted)) edit.boundary = 2;
      edits.set(event.index, edit);
    }
  }

  const events: { index: number; weight: number }[] = [];
  for (const change of changes) {
    const { index, kind } = change;
    const { inserted, removed, boundary } = edits.get(index) ?? { inserted: 0, removed: 0, boundary: 0 };
    let weight = Math.max(boundary, kind === "structure" ? 3 : kind === "format" ? 1 : 0);
    if (change.studio === "insert" || change.restore || change.suggestion || change.resolution) weight = 5;
    else if (pasted(change.source) || removed >= DELETE_MARK_CHARS ||
      (removed > 0 && inserted > 0 && Math.max(removed, inserted) >= REPLACE_MARK_CHARS)) weight = 4;
    if (weight) events.push({ index, weight });
  }
  return events;
}

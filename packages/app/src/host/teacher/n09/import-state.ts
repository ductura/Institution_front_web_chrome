// TEH-51: whether an element of the sheet came in by import and was changed afterwards, as far as the record tells.
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

export type ImportState = "imported" | "edited" | "unknown";

/** `marked` says the element still holds text with the import mark; `step` is the change the sheet shows.
 * An element without marks (a table, a picture) counts only when an import created it. */
export function importState(history: readonly ParagraphHistoryEntry[], marked: boolean, step: number): ImportState | null {
  let found = false;
  let created = false;
  let changed = false;
  let gap = false;
  let first = true;
  for (const entry of history) {
    if (entry.entry === "gap") {
      if (found && entry.beforeIndex <= step) gap = true;
      continue;
    }
    if (entry.index > step) break;
    // V4 extends the older source union still declared by the history entry.
    const imported = (entry.source as string) === "import";
    if (imported && !found) {
      found = true;
      created = first && entry.before === null;
    } else if (!imported && found) changed = true;
    first = false;
  }
  if (!marked && !created) return null;
  // A change that is on record happened, whatever a gap may hide beside it.
  if (changed) return "edited";
  return found && !gap ? "imported" : "unknown";
}

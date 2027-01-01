// IDE-R20: an entry of the writing menus that is off says why, beside it, instead of going silently grey.
// One short reason per cause; no date and no promise. An entry that already carries its own reason keeps it.
import { insertBlocksHr } from "../insert-blocks/messages.hr";
import { toolbarBehaviourHr as t } from "./messages.hr";

export type OffContext = {
  /** False while the work cannot be edited (reading mode, a locked or submitted work). */
  writable: boolean;
  hasSelection: boolean;
  inQuote: boolean;
  /** Whether the work's document form has footnotes and cross references. */
  academic: boolean;
};

const NEEDS_SELECTION = new Set(["stash", "toQuote", "toFootnote", "read-selection"]);
const NEEDS_ACADEMIC = new Set(["footnote", "xref", "toFootnote"]);
/** Off for their own cause, whatever the state of the work. */
const NOT_WRITING = new Set(["find", "read-selection"]);

function causeOf(id: string, c: OffContext): string | undefined {
  if (!c.writable && !NOT_WRITING.has(id)) return t.offReadOnly;
  if (!c.academic && NEEDS_ACADEMIC.has(id)) return insertBlocksHr.disabledSchema;
  if (id === "toQuote" && c.inQuote) return t.offInQuote;
  if (id === "fromQuote" && !c.inQuote) return t.offNotQuote;
  if (!c.hasSelection && NEEDS_SELECTION.has(id)) return t.offSelect;
  return undefined;
}

export function withOffReasons<Row extends object>(rows: readonly Row[], c: OffContext): Row[] {
  return rows.map((row) => {
    const item = row as { id?: string; disabled?: boolean; hint?: string };
    // The prototype's pending entries are off in every state and are marked already.
    if (!item.disabled || !item.id || item.hint === t.menuUnavailable) return row;
    const cause = causeOf(item.id, c);
    return cause ? { ...row, hint: cause } : row;
  });
}

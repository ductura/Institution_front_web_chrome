/**
 * R-29: a moment is never read alone. The changes recorded right before and right after it, counted in changes and not in
 * minutes, with the record's own gaps where they fall. It only selects from the record and leaves it as it is.
 */
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { ReportedEvent } from "./narrowing";
import { groupIndexAt, type ChangeGroup } from "./panel-model";

/** How many entries are shown on each side; the reader widens step by step. */
export const WINDOW_SIZES = [3, 10, 30] as const;

/** `after` is the last change before the gap; 0 when the record begins with it. */
export type MomentRow = { entry: "group"; group: ChangeGroup } | { entry: "gap"; after: number };

export type MomentWindow = {
  selected: ChangeGroup;
  before: MomentRow[];
  after: MomentRow[];
  /** The window reaches the first or the last recorded change. */
  atStart: boolean;
  atEnd: boolean;
};

/** The shown record includes gaps even when no change names a paragraph. */
export function recordGaps(gaps: readonly { beforeIndex: number }[]): number[] {
  return [...new Set(gaps.map((gap) => gap.beforeIndex - 1))];
}

export function momentWindow(
  groups: readonly ChangeGroup[], gaps: readonly number[], step: number, size: number,
): MomentWindow | null {
  const at = groupIndexAt(groups, step);
  if (at < 0) return null;
  const from = Math.max(0, at - size);
  const to = Math.min(groups.length - 1, at + size);
  const atStart = from === 0;
  const atEnd = to === groups.length - 1;
  const low = atStart ? -1 : groups[from]!.first - 1;
  const high = atEnd ? Infinity : groups[to]!.last;
  const rows = (list: readonly ChangeGroup[], falls: (after: number) => boolean): MomentRow[] => [
    ...list.map((group) => ({ order: group.first, row: { entry: "group", group } as MomentRow })),
    ...gaps.filter(falls).map((after) => ({ order: after + 0.5, row: { entry: "gap", after } as MomentRow })),
  ].sort((a, b) => a.order - b.order).map(({ row }) => row);
  return {
    selected: groups[at]!,
    before: rows(groups.slice(from, at), (after) => after >= low && after < step),
    after: rows(groups.slice(at + 1, to + 1), (after) => after >= step && after <= high),
    atStart,
    atEnd,
  };
}

type Step = Pick<ReplayPlayerChange, "index" | "segment" | "sequence">;

/** A later step of one event is not a second event. Keep wider context readable across cuts. */
export function momentLimits(
  around: MomentWindow, step: number, changes: readonly Step[], reports: readonly ReportedEvent[],
) {
  let first = around.selected.first;
  let last = around.selected.last;
  let gap = false;
  let stop = Infinity;
  for (const row of [...around.before, ...around.after]) {
    if (row.entry === "gap") {
      gap = true;
      if (row.after >= step) stop = Math.min(stop, row.after);
    } else {
      first = Math.min(first, row.group.first);
      last = Math.max(last, row.group.last);
    }
  }
  const visible = reports.filter(r => r.before <= last && r.last >= first);
  const interruption = visible.find(r => r.last >= step);
  if (interruption) stop = Math.min(stop, interruption.before - 1);
  const limit = Math.min(last, stop);
  const valid = (c: Step, index: number) => c.index === index &&
    Number.isSafeInteger(c.segment) && c.segment >= 0 && c.sequence !== undefined && Number.isSafeInteger(c.sequence) && c.sequence > 0;
  const start = changes[step - 1];
  let following = false;
  if (start && valid(start, step)) {
    for (let i = step + 1; i <= limit; i++) {
      const next = changes[i - 1];
      if (!next || !valid(next, i)) break;
      if (next.segment !== start.segment || next.sequence !== start.sequence) {
        following = true;
        break;
      }
    }
  }
  return { gap, reports: visible, following };
}

/**
 * R-29: a moment is never read alone. The changes recorded right before and right after it, counted in changes and not in
 * minutes, with the record's own gaps where they fall. It only selects from the record and leaves it as it is.
 */
import { groupIndexAt, type ChangeGroup } from "./panel-model";
import type { Histories } from "./video";

/** How many entries are shown on each side; the reader widens step by step. */
export const WINDOW_SIZES = [3, 10, 30] as const;

/** `after` is the last change before the gap; 0 when the record begins with it. */
export type MomentRow = { entry: "group"; group: ChangeGroup } | { entry: "gap"; after: number };

export type MomentWindow = {
  before: MomentRow[];
  after: MomentRow[];
  /** The window reaches the first or the last recorded change. */
  atStart: boolean;
  atEnd: boolean;
};

/** Every paragraph history carries all the gaps of the record, so one is enough. */
export function recordGaps(histories: Histories): number[] {
  const [history] = histories.values();
  return [...new Set((history ?? []).flatMap((e) => (e.entry === "gap" ? [e.beforeIndex - 1] : [])))];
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
    before: rows(groups.slice(from, at), (after) => after >= low && after < step),
    after: rows(groups.slice(at + 1, to + 1), (after) => after >= step && after <= high),
    atStart,
    atEnd,
  };
}

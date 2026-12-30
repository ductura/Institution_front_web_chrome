import { describe, expect, it } from "vitest";
import { momentLimits, momentWindow, recordGaps } from "./moment-window";
import type { ChangeGroup } from "./panel-model";

const group = (first: number, last = first): ChangeGroup =>
  ({ first, last, kind: "type", blockId: "a", session: 1, removed: "", inserted: `t${first}` });
const groups = [group(1, 4), group(5), group(6, 9), group(10), group(11), group(12)];
const words = (rows: NonNullable<ReturnType<typeof momentWindow>>["before"]) =>
  rows.map((r) => (r.entry === "gap" ? `gap ${r.after}` : `${r.group.first}`));

describe("momentWindow", () => {
  it("takes the neighbours on both sides, counted in entries, and says when it reaches an end", () => {
    const middle = momentWindow(groups, [], 7, 1)!;
    expect([words(middle.before), words(middle.after)]).toEqual([["5"], ["10"]]);
    expect([middle.atStart, middle.atEnd]).toEqual([false, false]);
    const wide = momentWindow(groups, [], 7, 3)!;
    expect([words(wide.before), words(wide.after)]).toEqual([["1", "5"], ["10", "11", "12"]]);
    expect([wide.atStart, wide.atEnd]).toEqual([true, true]);
  });

  it("shows a gap exactly where the record has it, on the right side of the moment", () => {
    const around = momentWindow(groups, [5, 7, 10, 11], 7, 1)!;
    expect([words(around.before), words(around.after)]).toEqual([["5", "gap 5"], ["gap 7", "10", "gap 10"]]);
    expect(words(momentWindow(groups, [6], 7, 1)!.before)).toEqual(["5", "gap 6"]);
  });

  it("shows a gap that touches the outer edge of the window", () => {
    const around = momentWindow(groups, [4, 10], 7, 1)!;
    expect([words(around.before), words(around.after)]).toEqual([["gap 4", "5"], ["10", "gap 10"]]);
  });

  it("keeps the gaps at the very start and end of the record", () => {
    expect(words(momentWindow(groups, [0, 12], 1, 1)!.before)).toEqual(["gap 0"]);
    expect(words(momentWindow(groups, [0, 12], 12, 1)!.after)).toEqual(["gap 12"]);
  });

  it("has no window for a change the record does not hold, and leaves the groups as they were", () => {
    const copy = structuredClone(groups);
    expect(momentWindow(groups, [], 99, 3)).toBeNull();
    momentWindow(groups, [5], 7, 3);
    expect(groups).toEqual(copy);
  });

  it("shows each boundary once, after the preceding shown change", () => {
    expect(recordGaps([{ beforeIndex: 1 }, { beforeIndex: 6 }, { beforeIndex: 6 }])).toEqual([0, 5]);
    expect(recordGaps([])).toEqual([]);
  });
});

describe("the limits of a moment (R-88)", () => {
  const events = [1, 1, 2, 3].map((sequence, i) => ({ index: i + 1, segment: 0, sequence }));
  const shown = events.map(c => group(c.index));

  it("never treats two steps of the same event as a sequence", () => {
    const near = momentWindow(shown, [], 1, 1)!;
    expect(momentLimits(near, 1, events, []).following).toBe(false);
    const wide = momentWindow(shown, [], 1, 3)!;
    expect(momentLimits(wide, 1, events, []).following).toBe(true);
    expect(momentLimits(momentWindow(shown, [], 4, 3)!, 4, events, []).following).toBe(false);
    expect(momentLimits(wide, 1, [events[0]!, ...events.slice(2)], []).following).toBe(false);
    expect(momentLimits(wide, 1, [{ index: 1, segment: 0 }, ...events.slice(1)], []).following).toBe(false);
  });

  it("retains wider context across a gap without connecting the two sides", () => {
    const wide = momentWindow(shown, [2], 1, 3)!;
    expect(words(wide.after)).toEqual(["2", "gap 2", "3", "4"]);
    expect(momentLimits(wide, 1, events, [])).toEqual({ gap: true, reports: [], following: false });
    expect(momentLimits(momentWindow(shown, [2], 3, 3)!, 3, events, []).following).toBe(true);
  });

  it("keeps a reported interruption within a group or a multi-step recovery event", () => {
    const view = momentWindow([group(1, 3), group(4)], [], 2, 1)!;
    const reports = [{ before: 1, last: 2 }];
    expect(momentLimits(view, 2, events, reports)).toEqual({ gap: false, reports, following: false });
    expect(momentLimits(view, 2, events, [{ before: 3, last: 3 }]).following).toBe(false);
    expect(momentLimits(view, 2, events, [{ before: 4, last: 4 }]).following).toBe(true);
    expect(momentLimits(view, 2, events, [{ before: 5, last: 5 }]).reports).toEqual([]);
  });
});

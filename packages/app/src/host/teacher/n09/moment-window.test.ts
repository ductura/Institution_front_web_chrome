import { describe, expect, it } from "vitest";
import { momentWindow, recordGaps } from "./moment-window";
import type { ChangeGroup } from "./panel-model";
import type { Histories } from "./video";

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

  it("reads the gaps once although every paragraph carries them", () => {
    const gap = { entry: "gap", gap: "resumed", beforeIndex: 6 } as const;
    expect(recordGaps(new Map([["a", [gap]], ["b", [gap]]]) as Histories)).toEqual([5]);
    expect(recordGaps(new Map())).toEqual([]);
  });
});

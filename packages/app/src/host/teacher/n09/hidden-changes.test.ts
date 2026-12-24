import { describe, expect, it } from "vitest";

import { hiddenChanges, type Condition } from "./hidden-changes";
import type { ChangeGroup } from "./panel-model";

const group = (first: number, last: number, session: number, kind: ChangeGroup["kind"]): ChangeGroup =>
  ({ first, last, session, kind, blockId: "p1", removed: "", inserted: "" });
const groups = [group(1, 4, 1, "type"), group(5, 5, 1, "paste"), group(6, 8, 2, "type")];
const session: Condition = { reason: "session", keeps: g => g.session === 1 };
const kind: Condition = { reason: "kind", keeps: g => g.kind === "paste" };

describe("hiddenChanges", () => {
  it("hides nothing without a filter", () => {
    expect(hiddenChanges(groups, [])).toEqual({ total: 8, shown: 8, hidden: 0, reasons: [] });
  });

  it("counts the changes inside a group, not the groups", () => {
    expect(hiddenChanges(groups, [session])).toEqual({ total: 8, shown: 5, hidden: 3, reasons: [{ reason: "session", count: 3 }] });
  });

  it("counts a change once in the total and under every reason that leaves it out, in any order", () => {
    const both = hiddenChanges(groups, [session, kind]);
    expect(both).toEqual({ total: 8, shown: 1, hidden: 7, reasons: [{ reason: "session", count: 3 }, { reason: "kind", count: 7 }] });
    expect(hiddenChanges(groups, [kind, session]).reasons).toEqual([...both.reasons].reverse());
  });

  it("can keep a single change of a group", () => {
    expect(hiddenChanges(groups, [{ reason: "query", keeps: (_, index) => index === 3 }])).toMatchObject({ shown: 1, hidden: 7 });
  });
});

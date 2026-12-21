import { describe, expect, it } from "vitest";

import { planAutoSplit } from "./auto-split";

const g = (n: number) => ({ id: `g${n}`, name: `Grupa ${n}` });
const s = (id: string, name: string, groupId: string | null = null) => ({ id, name, groupId });

describe("NTE-KLG-3 planAutoSplit", () => {
  it("fills the smallest group first and keeps the present members and the order deterministic", () => {
    const students = [s("1", "Babić Ivan", "g1"), s("2", "Šarić Ana"), s("3", "Alić Mia"), s("4", "Horvat Kata")];
    const plan = planAutoSplit([g(1), g(2)], students);
    expect(plan.groups).toEqual([
      { groupId: "g1", name: "Grupa 1", added: ["4"], studentIds: ["1", "4"] },
      { groupId: "g2", name: "Grupa 2", added: ["3", "2"], studentIds: ["3", "2"] },
    ]);
    expect(plan.left).toEqual([]);
    expect(planAutoSplit([g(1), g(2)], [...students].reverse())).toEqual(plan);
  });
  it("never moves a grouped student and sends nothing when everybody is grouped", () => {
    expect(planAutoSplit([g(1), g(2)], [s("1", "A A", "g1"), s("2", "B B", "g1")])).toEqual({ groups: [], left: [] });
  });
  it("has nowhere to put anybody without groups, and says who is left when groups are full", () => {
    expect(planAutoSplit([], [s("1", "A A")])).toEqual({ groups: [], left: ["1"] });
    const plan = planAutoSplit([g(1)], [s("1", "A A", "g1"), s("2", "B B"), s("3", "C C")], 2);
    expect(plan.groups).toEqual([{ groupId: "g1", name: "Grupa 1", added: ["2"], studentIds: ["1", "2"] }]);
    expect(plan.left).toEqual(["3"]);
  });
});

import { describe, expect, it } from "vitest";

import type { Rubric } from "../rubric/rubric-model";
import { analytics, groupNames, inGroup, rubricAnalyticsPath, type AnalyticsWork, type Level } from "./model";

const LV = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "" }, { label: "Odlično", descriptor: "" }] as const;
const RUBRIC: Rubric = [{ id: "teza", title: "Teza", levels: LV }, { id: "izvori", title: "Izvori", levels: LV }];
const work = (group: string | null, teza: Level | null, izvori: Level | null, rubricVersion = 2): AnalyticsWork =>
  ({ group, marks: { kind: "marks", rubricVersion, marks: [{ criterionId: "teza", level: teza }, { criterionId: "izvori", level: izvori }] } });

describe("rubric analytics model (NTE-NOV-3)", () => {
  it("counts works per level and the works without a mark, per criterion", () => {
    const a = analytics(RUBRIC, 2, [work("A", 0, 2), work("A", 1, 0), work("B", 2, 0), work("B", null, null)]);
    expect(a.submitted).toBe(4);
    expect(a.criteria.map((c) => [c.criterion.id, c.levels, c.notMarked, c.marked])).toEqual([
      ["teza", [1, 1, 1], 1, 3], ["izvori", [2, 0, 1], 1, 3],
    ]);
  });

  it("names the criterion with the most works at the first level, and every criterion on a tie", () => {
    expect(analytics(RUBRIC, 2, [work("A", 0, 0), work("A", 1, 0)]).weakest.map((c) => c.criterion.id)).toEqual(["izvori"]);
    expect(analytics(RUBRIC, 2, [work("A", 0, 0)]).weakest.map((c) => c.criterion.id)).toEqual(["teza", "izvori"]);
    expect(analytics(RUBRIC, 2, [work("A", 2, 1)]).weakest).toEqual([]);
    expect(analytics(RUBRIC, 2, []).weakest).toEqual([]);
  });

  it("never mixes an older rubric version or an unread work into the counts", () => {
    const a = analytics(RUBRIC, 2, [work("A", 0, 0, 1), { group: "A", marks: { kind: "unread" } }, work("A", 2, 2)]);
    expect([a.submitted, a.unread, a.otherVersion]).toEqual([3, 1, 1]);
    expect(a.criteria[0]!.levels).toEqual([0, 0, 1]);
    expect(a.criteria[0]!.notMarked).toBe(0);
  });

  it("filters by group, lists groups alphabetically and builds the address", () => {
    const works = [work("B", 0, 0), work("A", 0, 0), work(null, 0, 0), work("Č", 1, 1)];
    expect(groupNames(works)).toEqual(["A", "B", "Č"]);
    expect(inGroup(works, "A")).toHaveLength(1);
    expect(inGroup(works, "")).toHaveLength(4);
    expect(rubricAnalyticsPath("c 1", "z1")).toBe("/nastavnik/moji-kolegiji/c%201/rubrika/z1");
    expect(rubricAnalyticsPath("c1", "z1", "Grupa A")).toBe("/nastavnik/moji-kolegiji/c1/rubrika/z1?grupa=Grupa%20A");
  });
});

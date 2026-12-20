import { describe, expect, it } from "vitest";

import type { Rubric } from "../rubric/rubric-model";
import { changeFlow, droppedTotal, statsView, type ChangeBody } from "./model";

const L = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "" }, { label: "Odlično", descriptor: "" }] as const;
const rubric: Rubric = [{ id: "teza", title: "Teza", levels: [...L] }, { id: "izvori", title: "Izvori", levels: [...L] }];
const change = (o: Partial<ChangeBody>): ChangeBody => ({ id: "c", fromVersion: 1, toVersion: 2, changedAt: "2026-12-01T10:00:00.000Z", added: [], removed: [], reworded: [], carriedMarks: 0, droppedMarks: 0, ...o });

describe("statsView", () => {
  it("follows the rubric's order, counts not marked and names the weakest", () => {
    const v = statsView(rubric, 2, { version: 2, criteria: [
      { criterionId: "izvori", levelLow: 3, levelMiddle: 1, levelHigh: 0, works: 6 },
      { criterionId: "teza", levelLow: 1, levelMiddle: 1, levelHigh: 1, works: 3 },
      { criterionId: "stari", levelLow: 9, levelMiddle: 0, levelHigh: 0, works: 9 },
    ] });
    expect(v.criteria.map((c) => c.title)).toEqual(["Teza", "Izvori"]);
    expect(v.criteria[1]).toMatchObject({ levels: [3, 1, 0], marked: 4, notMarked: 2 });
    expect(v.weakest.map((c) => c.criterionId)).toEqual(["izvori"]);
    expect(v.staleVersion).toBe(false);
  });
  it("shows zeros for an uncounted criterion, no weakest without first-level works, and flags another version", () => {
    const v = statsView(rubric, 3, { version: 2, criteria: [] });
    expect(v.criteria.every((c) => c.marked === 0 && c.notMarked === 0)).toBe(true);
    expect(v.weakest).toEqual([]);
    expect(v.staleVersion).toBe(true);
  });
  it("lists every criterion on a tie and never goes negative on odd counts", () => {
    const v = statsView(rubric, 1, { version: 1, criteria: [
      { criterionId: "teza", levelLow: 2, levelMiddle: 0, levelHigh: 0, works: 1 },
      { criterionId: "izvori", levelLow: 2, levelMiddle: 0, levelHigh: 0, works: 2 },
    ] });
    expect(v.weakest).toHaveLength(2);
    expect(v.criteria[0]!.notMarked).toBe(0);
  });
});

describe("changeFlow", () => {
  it("puts the newest first, names criteria by title and hides removed titles", () => {
    const rows = changeFlow(rubric, [
      change({ id: "a", toVersion: 2, reworded: ["teza"], carriedMarks: 5 }),
      change({ id: "b", fromVersion: 2, toVersion: 3, added: ["izvori"], removed: ["stari"], droppedMarks: 2 }),
    ], "uklonjeni kriterij");
    expect(rows.map((r) => r.id)).toEqual(["b", "a"]);
    expect(rows[0]).toMatchObject({ added: ["Izvori"], removed: ["uklonjeni kriterij"], droppedMarks: 2, onlyMarks: false });
    expect(rows[1]!.reworded).toEqual(["Teza"]);
  });
  it("marks a change that only moved marks and sums dropped marks", () => {
    const only = change({ carriedMarks: 4, droppedMarks: 1 });
    expect(changeFlow(rubric, [only], "x")[0]!.onlyMarks).toBe(true);
    expect(droppedTotal([only, change({ droppedMarks: 3 })])).toBe(4);
    expect(changeFlow(rubric, [], "x")).toEqual([]);
  });
});

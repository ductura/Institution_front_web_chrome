import { describe, expect, it } from "vitest";
import {
  groupByCategory,
  jumpTarget,
  SIMILARITY_CATEGORIES,
  stepMatch,
  type SimilarityMatch,
} from "./logic.ts";
import { similarityCategoriesMessages } from "./messages.hr.ts";

const m = (over: Partial<SimilarityMatch>): SimilarityMatch => ({
  segmentRef: "s1",
  referenceId: "r1",
  category: "uncited",
  runWords: 9,
  start: 0,
  end: 10,
  ...over,
});

describe("groupByCategory", () => {
  it("returns all four categories in fixed order, empty ones with count 0", () => {
    const groups = groupByCategory({ matches: [m({ category: "own-earlier" })] });
    expect(groups.map((g) => g.category)).toEqual([...SIMILARITY_CATEGORIES]);
    expect(groups.map((g) => g.count)).toEqual([0, 0, 0, 1]);
  });

  it("orders matches inside a group by segment, then place in the text", () => {
    const a = m({ segmentRef: "s2", start: 1, end: 5 });
    const b = m({ segmentRef: "s1", start: 40, end: 50 });
    const c = m({ segmentRef: "s1", start: 3, end: 9 });
    const uncited = groupByCategory({ matches: [a, b, c] })[2]!;
    expect(uncited.matches).toEqual([c, b, a]);
  });

  it("leaves out malformed matches instead of throwing", () => {
    const bad = [
      m({ start: 5, end: 5 }),
      m({ start: -1, end: 3 }),
      m({ segmentRef: "" }),
      m({ category: "plagiarised" as never }),
      m({ start: 1.5 }),
    ];
    const groups = groupByCategory({ matches: bad });
    expect(groups.every((g) => g.count === 0)).toBe(true);
  });

  it("does not expose any total or percentage", () => {
    const groups = groupByCategory({ matches: [m({}), m({ start: 20, end: 30 })] });
    for (const g of groups) expect(Object.keys(g).sort()).toEqual(["category", "count", "matches"]);
  });
});

describe("jumpTarget", () => {
  it("returns the segment and range of the match", () => {
    expect(jumpTarget(m({ segmentRef: "s7", start: 4, end: 12 }))).toEqual({
      segmentRef: "s7",
      start: 4,
      end: 12,
    });
  });
  it("returns null for a match without a usable place", () => {
    expect(jumpTarget(m({ end: 0 }))).toBeNull();
  });
});

describe("stepMatch", () => {
  const group = groupByCategory({
    matches: [m({ start: 0, end: 5 }), m({ start: 10, end: 15 }), m({ start: 20, end: 25 })],
  })[2]!;
  it("starts at the first or last match without a current one", () => {
    expect(stepMatch(group, null, 1)).toBe(group.matches[0]);
    expect(stepMatch(group, null, -1)).toBe(group.matches[2]);
  });
  it("wraps around in both directions", () => {
    expect(stepMatch(group, group.matches[2]!, 1)).toBe(group.matches[0]);
    expect(stepMatch(group, group.matches[0]!, -1)).toBe(group.matches[2]);
    expect(stepMatch(group, group.matches[0]!, 1)).toBe(group.matches[1]);
  });
  it("returns null for an empty group", () => {
    expect(stepMatch(groupByCategory({ matches: [] })[0]!, null, 1)).toBeNull();
  });
});

describe("messages.hr", () => {
  it("has a label for every category and the not-evidence note", () => {
    for (const c of SIMILARITY_CATEGORIES)
      expect(similarityCategoriesMessages.categories[c]).not.toBe("");
    expect(similarityCategoriesMessages.note).toContain("nije dokaz autorstva");
  });
});

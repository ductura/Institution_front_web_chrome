// KOL-WEB-SEMESTAR: the courses by semester and the summary line of a group. Invented data only.
import { describe, expect, it } from "vitest";

import { bySemester, groupSummary } from "./semesters";

const c = (id: string, semester?: "winter" | "summer" | "full_year" | null, ects?: number | null) => ({ id, semester, ects });

describe("bySemester", () => {
  it("orders winter, full year, summer, then the courses without a semester, and draws no empty group", () => {
    const groups = bySemester([c("a", "summer"), c("b", null), c("c", "winter"), c("d", "winter"), c("e")]);
    expect(groups?.map((g) => [g.semester, g.courses.map((x) => x.id)])).toEqual([["winter", ["c", "d"]], ["summer", ["a"]], [null, ["b", "e"]]]);
  });

  it("is null when no course has a semester, so the list stays as it was", () => {
    expect(bySemester([c("a"), c("b", null)])).toBeNull();
    expect(bySemester([])).toBeNull();
  });
});

describe("groupSummary", () => {
  it("counts the courses in Croatian and sums the ECTS only when every course has it", () => {
    expect(groupSummary([c("a", "winter", 5), c("b", "winter", 5)])).toBe("2 kolegija, 10 ECTS");
    expect(groupSummary([c("a", "winter", 5.5)])).toBe("1 kolegij, 5,5 ECTS");
    expect(groupSummary([c("a", "winter", 4), c("b", "winter", null)])).toBe("2 kolegija");
    expect(groupSummary([c("a", "winter"), c("b", "winter", null)])).toBe("2 kolegija");
    expect(groupSummary(Array.from({ length: 21 }, (_, i) => c(String(i))))).toBe("21 kolegij");
    expect(groupSummary(Array.from({ length: 11 }, (_, i) => c(String(i))))).toBe("11 kolegija");
  });
});

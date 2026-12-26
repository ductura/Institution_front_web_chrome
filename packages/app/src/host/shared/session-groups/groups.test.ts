import { describe, expect, it } from "vitest";

import { groupOf, groupSessions, numbersOf } from "./groups";

/** `n` sessions, one every `hours`, from a Monday. */
const every = (n: number, hours: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse("2026-10-05T08:00:00.000Z") + i * hours * 3_600_000).toISOString());

describe("groupSessions", () => {
  it("keeps a session a column while they fit, and an empty work empty", () => {
    expect(groupSessions(every(20, 24))).toMatchObject({ unit: "session", groups: { length: 20 } });
    expect(groupSessions([])).toEqual({ unit: "session", groups: [] });
  });

  it("takes the smallest period that fits one chart", () => {
    expect(groupSessions(every(21, 24)).unit).toBe("day");
    expect(groupSessions(every(50, 48)).unit).toBe("week");
    expect(groupSessions(every(500, 8)).unit).toBe("week");
    expect(groupSessions(every(500, 24)).unit).toBe("month");
    // A phone has room for fewer.
    expect(groupSessions(every(14, 24), 13, 13).unit).toBe("week");
  });

  it("holds every session exactly once, in order", () => {
    for (const n of [21, 50, 500]) for (const hours of [2, 9, 31, 100]) {
      expect(groupSessions(every(n, hours)).groups.flatMap((g) => g.sessions)).toEqual(Array.from({ length: n }, (_, i) => i));
    }
  });

  it("keeps a week without work in its place, empty", () => {
    const two = [...every(21, 6), ...every(1, 1).map(() => "2026-11-24T10:00:00.000Z")];
    const { unit, groups } = groupSessions(two, 20, 9);
    expect(unit).toBe("week");
    expect(groups.map((g) => g.label)).toEqual(["5.–11. 10.", "12.–18. 10.", "19.–25. 10.", "26. 10.–1. 11.", "2.–8. 11.", "9.–15. 11.", "16.–22. 11.", "23.–29. 11."]);
    expect(groups.map(numbersOf)).toEqual(["1–21", "", "", "", "", "", "", "22"]);
    expect(groupOf(groups, 21)).toBe(7);
  });

  it("puts a session that runs over midnight in the day it began on in Zagreb", () => {
    // 23.30 in Zagreb on 24 October, and 00.30 on the 25th, the day the clocks go back.
    const { groups } = groupSessions(["2026-10-24T21:30:00.000Z", "2026-10-24T22:30:00.000Z", "2026-10-25T23:30:00.000Z"], 1);
    expect(groups.map((g) => [g.label, g.sessions])).toEqual([["24. 10.", [0]], ["25. 10.", [1]], ["26. 10.", [2]]]);
  });

  it("names a month with its year", () => {
    expect(groupSessions(every(30, 24 * 14)).groups.at(-1)!.label).toMatch(/^11\. 2027\.$/);
  });
});

import { describe, expect, it } from "vitest";
import { calendarWeeks } from "../../../shared/session-groups/groups";

describe("calendar weeks in the replay", () => {
  it("uses Zagreb Monday midnight after both changes of clocks", () => {
    for (const [before, after] of [
      ["2026-03-29T21:59:59Z", "2026-03-29T22:00:00Z"],
      ["2026-10-25T22:59:59Z", "2026-10-25T23:00:00Z"],
    ] as const) {
      expect(calendarWeeks([before, after]).groups.map((group) => group.sessions)).toEqual([[0], [1]]);
    }
  });

  it("preserves session positions, year boundaries and empty weeks", () => {
    expect(calendarWeeks(["2026-12-30T12:00Z", "2027-01-03T19:00Z", "2027-01-11T09:00Z"])).toEqual({
      unit: "week",
      groups: [
        { label: "28. 12.–3. 1.", short: "28. 12.", sessions: [0, 1] },
        { label: "4.–10. 1.", short: "4. 1.", sessions: [] },
        { label: "11.–17. 1.", short: "11. 1.", sessions: [2] },
      ],
    });
    expect(calendarWeeks([]).groups).toEqual([]);
  });
});

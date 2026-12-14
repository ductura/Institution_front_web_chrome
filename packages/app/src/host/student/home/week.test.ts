// FUN-MOJ-TJEDAN: weeks start on Monday, in Zagreb time, and summer time never moves a day.
import { describe, expect, it } from "vitest";

import { addDays, adjacentMonth, weekDays, weekStart, weekTitle, zagrebDayOf } from "./week";

describe("the weeks of Moj tjedan", () => {
  it("clamps monthly jumps at leap days and crosses years without wrapping dates", () => {
    expect(adjacentMonth("2028-01-31", 1)).toBe("2028-02-29");
    expect(adjacentMonth("2028-03-30", -1)).toBe("2028-02-29");
    expect(adjacentMonth("2027-03-31", -1)).toBe("2027-02-28");
    expect(adjacentMonth("2027-01-01", -1)).toBe("2026-12-01");
  });
  it("starts on Monday whatever day it is asked for, Sunday included", () => {
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // Monday
    expect(weekStart("2026-12-17")).toBe("2026-12-14");
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // across the year
  });
  it("lists seven days Monday to Sunday", () => {
    const days = weekDays("2026-12-28");
    expect(days).toHaveLength(7);
    expect(days[0]).toBe("2026-12-28");
    expect(days[6]).toBe("2027-01-03");
  });
  it("keeps the days whole over the change of summer time", () => {
    expect(weekDays("2026-03-23").slice(-1)).toEqual(["2026-03-29"]); // the clocks go forward on the 29th
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2026-10-25", 1)).toBe("2026-10-26"); // and back on the 25th of October
    expect(weekStart("2026-10-25")).toBe("2026-10-19");
  });
  it("puts an instant on its Zagreb day, not on the UTC one", () => {
    expect(zagrebDayOf("2026-12-13T23:30:00.000Z")).toBe("2026-12-14"); // 00:30 in Zagreb
    expect(zagrebDayOf("2026-07-13T22:30:00.000Z")).toBe("2026-07-14"); // summer time, 00:30
    expect(zagrebDayOf("2026-03-29T00:30:00.000Z")).toBe("2026-03-29"); // the day the clocks change
    expect(zagrebDayOf("2026-03-29T22:30:00.000Z")).toBe("2026-03-30");
    expect(zagrebDayOf("not a date")).toBeNull();
  });
  it("says the week with both ends when it crosses a month or a year", () => {
    expect(weekTitle("2026-12-14")).toBe("14. do 20. prosinca 2026.");
    expect(weekTitle("2026-11-30")).toBe("30. studenoga do 6. prosinca 2026.");
    expect(weekTitle("2026-12-28")).toBe("28. prosinca 2026. do 3. siječnja 2027.");
  });
});

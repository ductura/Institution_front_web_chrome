import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "@ductura/ui";

import { timeOf } from "../../student/addin-word/model";
import { dateOf, stateOf } from "../../teacher/submissions/objava/model";
import { publishedDate } from "../../teacher/work/rubric/publication-model";
import { DEFAULT_STAMP, dateOptions, formatDeadline, regionOf, zoneOffset, type Stamp } from "./region";

// REGIJA-DATUMI-3-LOGIKA: the last models take the person's region as a `Stamp`; without one they write the defaults.
const london = regionOf({ timeZone: "Europe/London", dateFormat: "yyyy-mm-dd", timeFormat: "12h" });
const stamp: Stamp = {
  date: (i) => formatDate(i, "hr", dateOptions(london)),
  dateTime: (i) => formatDateTime(i, "hr", dateOptions(london)),
  deadline: (i) => formatDeadline(i, "hr", london),
  offset: (i) => zoneOffset(i, london.timeZone),
};
const INSTANT = "2026-12-20T23:30:00.000Z";

describe("part 3 logic follows the stamp", () => {
  it("the stamp really differs from the default", () => {
    expect(stamp.date(INSTANT)).not.toBe(DEFAULT_STAMP.date(INSTANT));
  });

  it("publication row date", () => {
    expect(dateOf(INSTANT)).toBe(DEFAULT_STAMP.date(INSTANT));
    expect(dateOf(INSTANT, stamp)).toBe(stamp.date(INSTANT));
    expect(dateOf("not a date", stamp)).toBeNull();
  });

  it("publication row state", () => {
    const published = new Map([["w1", INSTANT]]);
    expect(stateOf(published, "w1", stamp)).toContain(stamp.date(INSTANT));
    expect(stateOf(published, "w1")).toContain(DEFAULT_STAMP.date(INSTANT));
  });

  it("assessment publication date", () => {
    expect(publishedDate(INSTANT, stamp)).toBe(stamp.date(INSTANT));
    expect(publishedDate(INSTANT)).toBe(DEFAULT_STAMP.date(INSTANT));
    expect(publishedDate("x", stamp)).toBeNull();
  });

  it("add-in time", () => {
    expect(timeOf(INSTANT, stamp)).toBe(stamp.dateTime(INSTANT));
    expect(timeOf(INSTANT)).toBe(DEFAULT_STAMP.dateTime(INSTANT));
    expect(timeOf(null, stamp)).toBe("");
    expect(timeOf("x", stamp)).toBe("x");
  });
});

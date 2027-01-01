import { describe, expect, it } from "vitest";

import { dueLabel } from "../../student/peer-review/model";
import { shownDate } from "../../student/interview/model";
import { DEFAULT_REGION, DEFAULT_STAMP, dateOptions, formatDeadline, regionOf, zoneOffset, type Stamp } from "./region";
import { formatDate, formatDateTime } from "@ductura/ui";

// POST-WEB-REGIJA-DATUMI-1: a model takes the person's region as a `Stamp`; without one it writes the defaults.
const london = regionOf({ timeZone: "Europe/London", dateFormat: "yyyy-mm-dd", timeFormat: "12h" });
const stamp: Stamp = {
  date: (i) => formatDate(i, "hr", dateOptions(london)),
  dateTime: (i) => formatDateTime(i, "hr", dateOptions(london)),
  deadline: (i) => formatDeadline(i, "hr", london),
  offset: (i) => zoneOffset(i, london.timeZone),
};
const INSTANT = "2026-12-20T10:00:00.000Z";

describe("models take the region as a stamp", () => {
  it("writes the defaults without one", () => {
    expect(DEFAULT_STAMP.dateTime(INSTANT)).toBe(formatDateTime(INSTANT, "hr"));
    expect(dueLabel(INSTANT)).toBe(DEFAULT_STAMP.dateTime(INSTANT));
    expect(DEFAULT_REGION.dateFormat).toBe("dd.mm.yyyy");
  });

  it("follows the person's zone, date shape and clock when one is given", () => {
    expect(dueLabel(INSTANT, stamp)).toBe("2026-12-20 u 10:00 prije podne");
    expect(shownDate("2026-12-20", stamp)).toBe("2026-12-20");
    expect(shownDate(INSTANT, stamp)).toBe(stamp.dateTime(INSTANT));
  });

  it("keeps an unreadable instant as it came", () => {
    expect(dueLabel("not a date", stamp)).toBe("not a date");
    expect(shownDate("not a date", stamp)).toBe("not a date");
  });
});

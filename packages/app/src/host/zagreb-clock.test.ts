import { afterEach, describe, expect, it } from "vitest";

import { instantOf } from "./student/courses/extension-request/model";
import { todayOf } from "./student/practice-journal/model";
import { periodBody, periodText } from "./teacher/mentorships/substitution";
import { todayIso } from "./teacher/n12/model";
import { exportFileName } from "./teacher/work/review/export-model";

/*
 * ARH-W3: a deadline, a period and "today" are those of the institution
 * (Europe/Zagreb), wherever the device is. In 2027 the clock goes forward on
 * 28 March and back on 31 October.
 */

const ZONES = ["Europe/Zagreb", "Europe/London", "America/New_York", "Pacific/Auckland", "UTC"];
const SUB = "11111111-2222-4333-8444-555555555555";
const DAY = 86_400_000;

const originalTz = process.env.TZ;
afterEach(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

const period = (from: string, to: string) => {
  const check = periodBody({ substituteId: SUB, from, to });
  return check.ok ? [check.body.startsAt, check.body.endsAt] : check.problem;
};

it("the change of the zone is real in this process, so the tests below can fail", () => {
  const hours = ZONES.map((zone) => {
    process.env.TZ = zone;
    return new Date("2027-02-01T12:00:00Z").getHours();
  });
  expect(hours).toEqual([13, 12, 7, 1, 12]);
});

describe.each(ZONES)("on a device in %s", (zone) => {
  const here = () => { process.env.TZ = zone; };

  it("a typed deadline is that time in Zagreb, in winter and in summer", () => {
    here();
    expect(instantOf("2026-12-27T23:59")).toBe("2026-12-27T22:59:00.000Z");
    expect(instantOf("2027-07-01T23:59")).toBe("2027-07-01T21:59:00.000Z");
  });

  it("a typed deadline on the days of the clock change", () => {
    here();
    expect(instantOf("2027-03-28T01:59")).toBe("2027-03-28T00:59:00.000Z");
    expect(instantOf("2027-03-28T02:30")).toBeNull(); // the hour that does not exist
    expect(instantOf("2027-03-28T03:00")).toBe("2027-03-28T01:00:00.000Z");
    expect(instantOf("2027-03-28T23:59")).toBe("2027-03-28T21:59:00.000Z");
    expect(instantOf("2027-10-31T23:59")).toBe("2027-10-31T22:59:00.000Z");
  });

  it("a substitution runs from midnight to midnight in Zagreb, over the clock change too", () => {
    here();
    expect(period("2027-02-01", "2027-02-28")).toEqual(["2027-01-31T23:00:00.000Z", "2027-02-28T23:00:00.000Z"]);
    expect(period("2027-03-28", "2027-03-28")).toEqual(["2027-03-27T23:00:00.000Z", "2027-03-28T22:00:00.000Z"]);
    expect(period("2027-10-31", "2027-10-31")).toEqual(["2027-10-30T22:00:00.000Z", "2027-10-31T23:00:00.000Z"]);
    expect(period("2027-12-31", "2027-12-31")).toEqual(["2027-12-30T23:00:00.000Z", "2027-12-31T23:00:00.000Z"]);
  });

  it("366 days are allowed and 367 are not, also when the period ends in the other half of the year", () => {
    here();
    expect(period("2027-01-01", "2028-01-01")).toHaveLength(2);
    expect(period("2027-01-01", "2028-01-02")).toBe("tooLong");
    expect(period("2027-03-28", "2028-03-27")).toHaveLength(2);
    expect(period("2027-03-28", "2028-03-28")).toBe("tooLong");
  });

  it("the period reads back as the days that were chosen", () => {
    here();
    for (const [from, to, text] of [
      ["2027-02-01", "2027-02-28", "1. 2. 2027. – 28. 2. 2027."],
      ["2027-03-28", "2027-10-31", "28. 3. 2027. – 31. 10. 2027."],
    ] as const) {
      const [startsAt, endsAt] = period(from, to) as string[];
      expect(periodText(startsAt!, endsAt!)).toBe(text);
    }
  });

  it("today is the day in Zagreb, up to its midnight and after it", () => {
    here();
    for (const [midnight, before, after] of [
      ["2027-02-01T23:00:00Z", "2027-02-01", "2027-02-02"],
      ["2027-07-01T22:00:00Z", "2027-07-01", "2027-07-02"],
      ["2027-03-27T23:00:00Z", "2027-03-27", "2027-03-28"],
      ["2027-10-31T23:00:00Z", "2027-10-31", "2027-11-01"],
    ] as const) {
      const at = Date.parse(midnight);
      for (const [now, day] of [[new Date(at - 1), before], [new Date(at), after], [new Date(at + DAY / 2), after]] as const) {
        expect(todayIso(now)).toBe(day);
        expect(todayOf(now)).toBe(day);
        expect(exportFileName("Primjer", now)).toContain(day);
      }
    }
  });
});

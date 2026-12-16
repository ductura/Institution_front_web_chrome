import { describe, expect, it } from "vitest";

import {
  calendarDay, addDays, applyFilters, courseOptions, groupByDay, itemHref, kindOptions, metaText, NO_COURSE, rangeOf, stepAnchor, timeText, weekdayText, weekStart,
  type CalendarItem,
} from "./model";

const A1 = "00000000-0000-4000-8000-0000000000a1";
const C1 = "00000000-0000-4000-8000-0000000000c1";
const C2 = "00000000-0000-4000-8000-0000000000c2";
const item = (over: Partial<CalendarItem>): CalendarItem => ({
  kind: "assignment_due", at: "2026-12-10T22:59:00.000Z", day: "2026-12-10", title: "Izmišljeni zadatak", label: null, state: null,
  assignmentId: A1, courseId: C1, courseName: "Izmišljeni kolegij", mentorshipId: null, ...over,
});

describe("weeks and ranges", () => {
  it("accepts only a single real calendar date from a course link", () => {
    expect(calendarDay("2028-02-29")).toBe("2028-02-29");
    for (const invalid of ["2026-02-29", "2026-11-31", "2026-2-3", ["2026-11-01"], undefined]) {
      expect(calendarDay(invalid)).toBe("");
    }
  });
  it("starts the week on Monday", () => {
    expect(weekStart("2026-12-10")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
  });
  it("asks for seven days in the week view and eight weeks in the list", () => {
    expect(rangeOf("2026-12-07", "week")).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    expect(rangeOf("2026-12-07", "list")).toEqual({ from: "2026-12-07", to: "2027-01-31" });
  });
  it("steps by the span of the view, over a year end", () => {
    expect(stepAnchor("2026-12-28", "week", 1)).toBe("2027-01-04");
    expect(stepAnchor("2026-12-07", "week", -1)).toBe("2026-11-30");
    expect(stepAnchor("2026-12-07", "list", 1)).toBe("2027-02-01");
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
  });
  it("names the weekday and the time in Zagreb", () => {
    expect(weekdayText("2026-12-10")).toBe("Četvrtak");
    expect(weekdayText("2026-12-13")).toBe("Nedjelja");
    expect(timeText("2026-12-10T22:59:00.000Z")).toBe("23:59");
    expect(timeText("2026-07-10T21:59:00.000Z")).toBe("23:59");
    expect(timeText("not a time")).toBe("not a time");
  });
});

describe("filters", () => {
  const items = [
    item({ title: "B" }),
    item({ title: "A", kind: "consultation", courseId: C2, courseName: "Drugi kolegij" }),
    item({ title: "C", kind: "mentorship_due", courseId: null, courseName: null, mentorshipId: A1 }),
  ];
  it("filters by course, by kind and by both", () => {
    expect(applyFilters(items, { course: C1, kind: "" }).map((i) => i.title)).toEqual(["B"]);
    expect(applyFilters(items, { course: "", kind: "consultation" }).map((i) => i.title)).toEqual(["A"]);
    expect(applyFilters(items, { course: C2, kind: "assignment_due" })).toEqual([]);
    expect(applyFilters(items, { course: NO_COURSE, kind: "" }).map((i) => i.title)).toEqual(["C"]);
    expect(applyFilters(items, { course: "", kind: "" })).toHaveLength(3);
  });
  it("lists the courses alphabetically, with one choice for items without a course last", () => {
    expect(courseOptions(items)).toEqual([
      { value: C2, label: "Drugi kolegij" }, { value: C1, label: "Izmišljeni kolegij" }, { value: NO_COURSE, label: "Bez kolegija" },
    ]);
    expect(courseOptions([])).toEqual([]);
  });
  it("lists the kinds alphabetically, all seven", () => {
    const labels = kindOptions().map((o) => o.label);
    expect(labels).toHaveLength(7);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, "hr")));
  });
});

describe("grouping", () => {
  it("orders days, then the time, then the title", () => {
    const groups = groupByDay([
      item({ title: "Č", day: "2026-12-11", at: "2026-12-11T08:00:00.000Z" }),
      item({ title: "B", at: "2026-12-10T09:00:00.000Z" }),
      item({ title: "A", at: "2026-12-10T09:00:00.000Z" }),
      item({ title: "Z", at: "2026-12-10T07:00:00.000Z" }),
    ]);
    expect(groups.map((g) => g.day)).toEqual(["2026-12-10", "2026-12-11"]);
    expect(groups[0]!.items.map((i) => i.title)).toEqual(["Z", "A", "B"]);
  });
  it("gives nothing for nothing", () => expect(groupByDay([])).toEqual([]));
});

describe("links and lines", () => {
  it("points an assignment's items to its submissions, extensions to the extensions page, mentored items to the works", () => {
    expect(itemHref(item({}))).toBe(`/nastavnik/zadatak/${A1}/predaje`);
    expect(itemHref(item({ kind: "consultation" }))).toBe(`/nastavnik/zadatak/${A1}/predaje`);
    expect(itemHref(item({ kind: "extension" }))).toBe(`/nastavnik/zadatak/${A1}/produljenje`);
    expect(itemHref(item({ kind: "late_exception" }))).toBe(`/nastavnik/zadatak/${A1}/produljenje`);
    expect(itemHref(item({ kind: "mentorship_milestone" }))).toBe("/nastavnik/radovi-uz-mentora");
  });
  it("writes the kind, the course, the state and the label", () => {
    expect(metaText(item({}))).toBe("Rok zadatka, Izmišljeni kolegij");
    expect(metaText(item({ kind: "extension", state: "requested", label: "Izmišljena oznaka" }))).toBe("Produljenje roka, Izmišljeni kolegij, Zatraženo, Izmišljena oznaka");
    expect(metaText(item({ kind: "mentorship_due", courseName: null }))).toBe("Rok mentoriranog rada");
  });
});

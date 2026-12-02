import { describe, expect, it } from "vitest";

import { COURSE_SLOTS, counts, courseSlot, groupByCourse, inWeek, matchesFilter, matchesQuery } from "./desk";
import { rowRoute, type TaskRow } from "./model";

const NOW = Date.parse("2026-11-20T10:00:00Z");
const row = (over: Partial<TaskRow> & { id: string }): TaskRow => ({
  title: "Esej", course: "Kolegij A", kind: "zadatak", dueAt: "2026-11-23T10:00:00Z", extended: false,
  originalDueAt: "2026-11-23T10:00:00Z", typeLabel: "Esej", practice: false, ...over,
});

describe("home desk: colour, search, filters, grouping", () => {
  it("gives the same course the same hue, always one of six", () => {
    expect(courseSlot("Uvod u sociologiju")).toBe(courseSlot("Uvod u sociologiju"));
    for (const name of ["A", "Kolegij B", "Metode istraživanja", ""]) {
      expect(courseSlot(name)).toBeGreaterThanOrEqual(0);
      expect(courseSlot(name)).toBeLessThan(COURSE_SLOTS);
    }
  });

  it("searches title, course and kind, ignoring case and diacritics", () => {
    const r = row({ id: "a", title: "Završni esej", course: "Metode istraživanja", typeLabel: "Seminarski rad" });
    expect(matchesQuery(r, "")).toBe(true);
    expect(matchesQuery(r, "ZAVRSNI")).toBe(true);
    expect(matchesQuery(r, "istrazivanja")).toBe(true);
    expect(matchesQuery(r, "seminarski")).toBe(true);
    expect(matchesQuery(r, "fizika")).toBe(false);
  });

  it("counts this week without submitted work, and keeps a passed deadline in it", () => {
    const rows = [
      row({ id: "1", dueAt: "2026-11-22T10:00:00Z" }),
      row({ id: "2", dueAt: "2026-12-30T10:00:00Z" }),
      row({ id: "3", dueAt: "2026-11-01T10:00:00Z" }),
      row({ id: "4", dueAt: "2026-11-21T10:00:00Z", kind: "predano" }),
      row({ id: "5", dueAt: "nije datum" }),
    ];
    expect(counts(rows, NOW)).toEqual({ all: 5, week: 2, submitted: 1 });
    expect(inWeek(rows[3]!, NOW)).toBe(false);
    expect(inWeek(rows[4]!, NOW)).toBe(false);
    expect(rows.filter((r) => matchesFilter(r, "submitted", NOW)).map((r) => r.id)).toEqual(["4"]);
    expect(rows.filter((r) => matchesFilter(r, "all", NOW))).toHaveLength(5);
  });

  it("groups by course in first-appearance order and keeps the row order", () => {
    const groups = groupByCourse([row({ id: "1", course: "B" }), row({ id: "2", course: "A" }), row({ id: "3", course: "B" })]);
    expect(groups.map((g) => [g.course, g.rows.map((r) => r.id)])).toEqual([["B", ["1", "3"]], ["A", ["2"]]]);
  });

  it("keeps the links of the list: notice first, then the receipt, else the work", () => {
    expect(rowRoute({ id: "x y", kind: "obavijest" })).toBe("/zadatak/x%20y");
    expect(rowRoute({ id: "a", kind: "predano" })).toBe("/rad/a/predaja/potvrda");
    expect(rowRoute({ id: "a", kind: "rad" })).toBe("/rad/a");
    expect(rowRoute({ id: "a", kind: "zadatak" })).toBe("/rad/a");
  });
});

import { describe, expect, it } from "vitest";

import { COURSE_SLOTS, counts, courseSlot, courseStats, groupByCourse, inWeek, matchesFilter, matchesQuery, urgency } from "./desk";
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

  it("counts this week without submitted work and without a passed deadline", () => {
    const rows = [
      row({ id: "1", dueAt: "2026-11-22T10:00:00Z" }),
      row({ id: "2", dueAt: "2026-12-30T10:00:00Z" }),
      row({ id: "3", dueAt: "2026-11-01T10:00:00Z" }),
      row({ id: "4", dueAt: "2026-11-21T10:00:00Z", kind: "predano" }),
      row({ id: "5", dueAt: "nije datum" }),
    ];
    expect(counts(rows, NOW)).toEqual({ all: 5, week: 1, submitted: 1 });
    expect(inWeek(rows[0]!, NOW)).toBe(true);
    expect(inWeek(rows[2]!, NOW)).toBe(false);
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
    expect(rowRoute({ id: "x y", kind: "obavijest" })).toBe("/student/zadatak/x%20y");
    expect(rowRoute({ id: "a", kind: "predano" })).toBe("/student/radni-prostor/a/predaja/potvrda");
    expect(rowRoute({ id: "a", kind: "rad" })).toBe("/student/radni-prostor/a");
    expect(rowRoute({ id: "a", kind: "zadatak" })).toBe("/student/radni-prostor/a");
  });
});

describe("home desk: urgency, courses and the month", () => {
  it("colours an open deadline by how near it is, and never a submitted one", () => {
    expect(urgency(row({ id: "a", dueAt: "2026-11-20T09:00:00Z" }), NOW)).toBe("late");
    expect(urgency(row({ id: "b", dueAt: "2026-11-20T23:00:00Z" }), NOW)).toBe("near");
    expect(urgency(row({ id: "c", dueAt: "2026-11-22T10:00:00Z" }), NOW)).toBe("near");
    expect(urgency(row({ id: "d", dueAt: "2026-11-22T10:00:01Z" }), NOW)).toBe("week");
    expect(urgency(row({ id: "e", dueAt: "2026-11-27T10:00:00Z" }), NOW)).toBe("week");
    expect(urgency(row({ id: "f", dueAt: "2026-11-27T10:00:01Z" }), NOW)).toBeNull();
    expect(urgency(row({ id: "g", kind: "predano", dueAt: "2026-11-20T09:00:00Z" }), NOW)).toBeNull();
    expect(urgency(row({ id: "h", dueAt: "nije datum" }), NOW)).toBeNull();
  });

  it("counts the tasks and the submitted ones of every course, in the order of the read", () => {
    const stats = courseStats([
      row({ id: "a", course: "Ekologija grada", kind: "predano" }),
      row({ id: "b", course: "Metode" }),
      row({ id: "c", course: "Ekologija grada" }),
      row({ id: "d", course: "Ekologija grada", kind: "rad" }),
    ]);
    expect(stats.map(({ course, total, submitted }) => ({ course, total, submitted }))).toEqual([
      { course: "Ekologija grada", total: 3, submitted: 1 },
      { course: "Metode", total: 1, submitted: 0 },
    ]);
    expect(stats[0]!.slot).toBe(courseSlot("Ekologija grada"));
  });
});
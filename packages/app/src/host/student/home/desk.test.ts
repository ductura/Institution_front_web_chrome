import { describe, expect, it } from "vitest";

import { COURSE_SLOTS, courseSlot, courseSlots, isLate, taskMatcher } from "./desk";
import { rowRoute, type TaskRow } from "./model";

const NOW = Date.parse("2026-11-20T10:00:00Z");
const row = (over: Partial<TaskRow> & { id: string }): TaskRow => ({
  title: "Esej", course: "Kolegij A", kind: "zadatak", dueAt: "2026-11-23T10:00:00Z", extended: false,
  originalDueAt: "2026-11-23T10:00:00Z", typeLabel: "Esej", practice: false, ...over,
});

describe("home desk: colour, search and what is late", () => {
  it("gives the same course the same hue, always one of six", () => {
    expect(courseSlot("Uvod u sociologiju")).toBe(courseSlot("Uvod u sociologiju"));
    for (const name of ["A", "Kolegij B", "Metode istraživanja", ""]) {
      expect(courseSlot(name)).toBeGreaterThanOrEqual(0);
      expect(courseSlot(name)).toBeLessThan(COURSE_SLOTS);
    }
  });

  it("searches title, course and kind, ignoring case and diacritics", () => {
    const r = row({ id: "a", title: "Završni esej", course: "Metode istraživanja", typeLabel: "Seminarski rad" });
    expect(taskMatcher("")(r)).toBe(true);
    expect(taskMatcher("ZAVRSNI")(r)).toBe(true);
    expect(taskMatcher("istrazivanja")(r)).toBe(true);
    expect(taskMatcher("seminarski")(r)).toBe(true);
    expect(taskMatcher("  istrazivanja   ZAVRSNI  ")(r)).toBe(true);
    expect(taskMatcher("gradevina rad")({ ...r, title: "Građevina" })).toBe(true);
    expect(taskMatcher("esej fizika")(r)).toBe(false);
    expect(taskMatcher("fizika")(r)).toBe(false);
  });

  it("gives each course on a page its own hue while there are free ones, and its own hue whenever it can", () => {
    const names = ["Ogledni kolegij A", "Ogledni kolegij B", "Ogledni kolegij C", "Ogledni kolegij D", "Ogledni kolegij E", "Ogledni kolegij F"];
    const slots = courseSlots([...names, names[0]!]);
    expect(slots.size).toBe(COURSE_SLOTS);
    expect(new Set(slots.values()).size).toBe(COURSE_SLOTS);
    expect(slots.get(names[0]!)).toBe(courseSlot(names[0]!));
    // With every hue taken a further course keeps its own.
    expect(courseSlots([...names, "Sedmi kolegij"]).get("Sedmi kolegij")).toBe(courseSlot("Sedmi kolegij"));
    expect(courseSlots([]).size).toBe(0);
  });

  it("Rok prošao is open work whose deadline has passed, not submitted work and not a broken date (DIZ-ROK-PROSAO)", () => {
    expect(isLate(row({ id: "1", dueAt: "2026-11-01T10:00:00Z" }), NOW)).toBe(true);
    expect(isLate(row({ id: "5", dueAt: "2026-11-01T10:00:00Z", kind: "obavijest" }), NOW)).toBe(true);
    expect(isLate(row({ id: "2", dueAt: "2026-11-01T10:00:00Z", kind: "predano" }), NOW)).toBe(false);
    expect(isLate(row({ id: "3", dueAt: "nije datum" }), NOW)).toBe(false);
    // A deadline at this very moment has not passed yet.
    expect(isLate(row({ id: "4", dueAt: "2026-11-20T10:00:00Z" }), NOW)).toBe(false);
    // DIZ-ZADACI-STATUS: a work whose state is not known may well be handed in.
    expect(isLate(row({ id: "u", dueAt: "2026-11-01T10:00:00Z", unknown: true }), NOW)).toBe(false);
  });

  it("keeps the links of the list: notice first, then the receipt, else the work", () => {
    expect(rowRoute({ id: "x y", kind: "obavijest" })).toBe("/student/zadatak/x%20y");
    expect(rowRoute({ id: "a", kind: "predano" })).toBe("/student/radni-prostor/a/predaja/potvrda");
    expect(rowRoute({ id: "a", kind: "rad" })).toBe("/student/radni-prostor/a");
    expect(rowRoute({ id: "a", kind: "zadatak" })).toBe("/student/radni-prostor/a");
  });
});

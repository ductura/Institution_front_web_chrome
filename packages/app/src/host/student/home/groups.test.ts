import { describe, expect, it } from "vitest";

import { daysTo, grouped, groupOf, ordered, tabOf } from "./groups";
import type { TaskRow } from "./model";

// Wednesday 28. 10. 2026. at 12:00 in Zagreb.
const NOW = Date.parse("2026-10-28T11:00:00Z");
const row = (id: string, dueAt: string, more: Partial<TaskRow> = {}): TaskRow => ({
  id, title: id, course: "Kolegij", kind: "zadatak", dueAt, extended: false, originalDueAt: dueAt, typeLabel: "Esej", practice: false, ...more,
});
const sent = (id: string, submittedAt: string | null, dueAt = "2026-10-01T10:00:00Z") =>
  row(id, dueAt, { kind: "predano", submitted: submittedAt === null ? null : { submittedAt, afterDeadline: false } });

describe("the headings of the list", () => {
  it("are the passed deadlines, this week to Sunday and then the months, with a year beyond the semester line", () => {
    const heading = (dueAt: string, more?: Partial<TaskRow>) => groupOf(row("a", dueAt, more), NOW);
    expect(heading("2026-10-28T10:59:00Z")).toBe("Rok prošao");
    expect(heading("2026-10-28T11:00:00Z")).toBe("Ovaj tjedan");
    // Sunday 23:59 in Zagreb is this week, a minute later is not.
    expect(heading("2026-11-01T22:59:00Z")).toBe("Ovaj tjedan");
    expect(heading("2026-11-01T23:00:00Z")).toBe("Studeni");
    expect(heading("2026-12-31T22:59:00Z")).toBe("Prosinac");
    expect(heading("2027-01-10T10:00:00Z")).toBe("Siječanj 2027.");
    expect(heading("")).toBe("Bez roka");
  });
  it("never call a work whose state is not known late (DIZ-ZADACI-STATUS)", () => {
    expect(groupOf(row("a", "2026-10-01T10:00:00Z", { unknown: true }), NOW)).toBe("Raniji rok");
  });
  it("put submitted works by the semester they were handed in", () => {
    const heading = (at: string | null, dueAt?: string) => groupOf(sent("a", at, dueAt), NOW);
    expect(heading("2026-10-02T10:00:00Z")).toBe("Zimski semestar 2026./2027.");
    expect(heading("2026-02-20T10:00:00Z")).toBe("Zimski semestar 2025./2026.");
    expect(heading("2026-03-02T10:00:00Z")).toBe("Ljetni semestar 2025./2026.");
    expect(heading("2026-09-30T10:00:00Z")).toBe("Ljetni semestar 2025./2026.");
    expect(heading(null, "2026-03-02T10:00:00Z")).toBe("Ljetni semestar 2025./2026.");
    expect(heading(null, "nije datum")).toBe("Predano");
  });
  it("stand once, over their rows in order", () => {
    expect(grouped(["a1", "b1", "a2"], (one) => one[0]!)).toEqual([{ heading: "a", items: ["a1", "a2"] }, { heading: "b", items: ["b1"] }]);
    expect(grouped([], String)).toEqual([]);
  });
});

describe("the order of the list", () => {
  it("is by deadline for open tasks, one without a deadline last and equal ones as read", () => {
    const rows = [row("none", "?"), row("late", "2026-12-01T10:00:00Z"), row("a", "2026-11-01T10:00:00Z"), row("b", "2026-11-01T10:00:00Z"), sent("s", null)];
    expect(ordered(rows, "open").map((one) => one.id)).toEqual(["a", "b", "late", "none"]);
    expect(rows[0]!.id).toBe("none");
  });
  it("is from the newest submission for submitted works, by the deadline while the time is not known", () => {
    expect(ordered([sent("old", "2026-05-01T10:00:00Z"), sent("new", "2026-10-20T10:00:00Z"), sent("unknown", null)], "sent").map((one) => one.id)).toEqual(["new", "unknown", "old"]);
    expect(["predano", "rad", "zadatak", "obavijest"].map((kind) => tabOf({ kind: kind as TaskRow["kind"] }))).toEqual(["sent", "open", "open", "open"]);
  });
  it("counts whole days in Zagreb, not twenty-four hours", () => {
    expect(daysTo("2026-10-28T22:59:00Z", NOW)).toBe(0);
    expect(daysTo("2026-10-28T23:00:00Z", NOW)).toBe(1);
    expect(daysTo("2026-10-27T10:00:00Z", NOW)).toBe(-1);
    // Over the change of the clock on 25. 10.
    expect(daysTo("2026-10-26T10:00:00Z", Date.parse("2026-10-24T10:00:00Z"))).toBe(2);
    expect(daysTo("", NOW)).toBeNull();
  });
});

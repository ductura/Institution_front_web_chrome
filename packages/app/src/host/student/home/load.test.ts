// STU-OPTERECENJE-WEB: the semester's load by week and the clashes of deadlines. Invented data only.
import { describe, expect, it } from "vitest";

import { CLASH_HOURS, CROWDED_WEEK_DEADLINES, MAX_WEEKS, semesterLoad } from "./load";
import type { TaskRow } from "./model";

// Wednesday 16 December 2026, 11:00 in Zagreb; the week runs 14 to 20 December.
const NOW = Date.parse("2026-12-16T10:00:00.000Z");
let n = 0;
const row = (dueAt: string, extra: Partial<TaskRow> = {}): TaskRow => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, title: `Probni zadatak ${n}`, course: "Probni kolegij",
  kind: "zadatak", dueAt, extended: false, originalDueAt: dueAt, typeLabel: "Zadatak", practice: false, ...extra,
});

describe("the thresholds", () => {
  it("are the ones the proposal names", () => {
    expect(CROWDED_WEEK_DEADLINES).toBe(2);
    expect(CLASH_HOURS).toBe(48);
    expect(MAX_WEEKS).toBe(26);
  });
});

describe("the load by week", () => {
  it("runs from this week to the week of the last deadline ahead, empty weeks included", () => {
    const { weeks } = semesterLoad([row("2026-12-17T10:00:00Z"), row("2027-01-05T10:00:00Z")], NOW);
    expect(weeks.map((w) => w.start)).toEqual(["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"]);
    expect(weeks.map((w) => w.deadlines)).toEqual([1, 0, 0, 1]);
  });
  it("counts a submitted work as a deadline, never as work to hand in, and a passed deadline not as open", () => {
    const { weeks } = semesterLoad([
      row("2026-12-17T10:00:00Z", { kind: "predano" }),
      row("2026-12-14T10:00:00Z"),
      row("2026-12-18T10:00:00Z", { unknown: true }),
    ], NOW);
    expect(weeks[0]).toEqual({ start: "2026-12-14", deadlines: 3, open: 1, crowded: false });
  });
  it("takes the week in Zagreb time: Sunday 23:30 in Zagreb is still that week", () => {
    const { weeks } = semesterLoad([row("2026-12-20T22:30:00Z")], NOW);
    expect(weeks.map((w) => [w.start, w.deadlines])).toEqual([["2026-12-14", 1]]);
  });
  it("has nothing when no deadline is ahead, or past MAX_WEEKS, or unreadable", () => {
    expect(semesterLoad([row("2026-12-01T10:00:00Z"), row("nije datum")], NOW)).toEqual({ weeks: [], clashes: [] });
    expect(semesterLoad([row("2027-12-01T10:00:00Z")], NOW).weeks).toEqual([]);
  });
});

describe("the clashes", () => {
  it("says a crowded week once, with its open deadlines in order", () => {
    const a = row("2026-12-28T10:00:00Z");
    const b = row("2027-01-02T10:00:00Z");
    const { weeks, clashes } = semesterLoad([b, a, row("2026-12-30T10:00:00Z", { kind: "predano" })], NOW);
    expect(weeks.find((w) => w.start === "2026-12-28")?.crowded).toBe(true);
    expect(clashes).toEqual([{ kind: "week", start: "2026-12-28", rows: [a, b] }]);
  });
  it("says two deadlines within 48 hours across the end of a week, and not 49 hours apart", () => {
    const a = row("2026-12-27T20:00:00Z");
    const b = row("2026-12-29T19:00:00Z");
    expect(semesterLoad([a, b], NOW).clashes).toEqual([{ kind: "close", first: a, second: b, hours: 47 }]);
    expect(semesterLoad([row("2026-12-27T20:00:00Z"), row("2026-12-29T21:00:00Z")], NOW).clashes).toEqual([]);
  });
  it("never counts a submitted work or a passed deadline in a clash", () => {
    expect(semesterLoad([row("2026-12-17T10:00:00Z"), row("2026-12-18T10:00:00Z", { kind: "predano" }), row("2026-12-15T10:00:00Z")], NOW).clashes).toEqual([]);
  });
});

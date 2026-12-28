import { describe, expect, it } from "vitest";

import type { TaskRow } from "./model";
import { semesterAxis, semesterWindow, spread } from "./semester-axis";

const NOW = Date.parse("2026-10-28T11:00:00Z");
const row = (id: string, day: string, kind: TaskRow["kind"] = "zadatak"): TaskRow => {
  const dueAt = day === "" ? "" : `${day}T10:00:00Z`;
  return { id, title: id, course: "Kolegij", kind, dueAt, extended: false, originalDueAt: dueAt, typeLabel: "Esej", practice: false };
};
const axis = (...rows: TaskRow[]) => semesterAxis(rows, NOW)!;

describe("the semester on a line", () => {
  it("runs from last month to the second next one, over the end of a year too", () => {
    expect(semesterWindow("2026-10-28")).toEqual({ from: "2026-09-01", to: "2027-01-01" });
    expect(semesterWindow("2027-01-15")).toEqual({ from: "2026-12-01", to: "2027-04-01" });
    const months = axis(row("a", "2026-11-05")).months;
    expect(months.map(({ month }) => month)).toEqual([9, 10, 11, 12]);
    expect(months[0]!.at).toBe(0);
    expect([...months].sort((a, b) => a.at - b.at)).toEqual(months);
  });
  it("is not drawn without a deadline on it", () => {
    expect(semesterAxis([], NOW)).toBeNull();
    expect(semesterAxis([row("old", "2026-08-31"), row("none", "")], NOW)).toBeNull();
  });
  it("puts passed deadlines before today, later ones after it, and none out of the line", () => {
    const { marks, now, end, far } = axis(row("b", "2026-12-20"), row("today", "2026-10-28"), row("a", "2026-10-27", "predano"), row("c", "2026-09-01"));
    expect(marks.map((mark) => mark.row.id)).toEqual(["c", "a", "today", "b"]);
    expect(marks[1]!.at).toBeLessThan(now);
    expect(marks[2]!.at).toBeGreaterThan(now);
    for (const mark of marks) { expect(mark.at).toBeGreaterThan(0); expect(mark.at).toBeLessThan(end); }
    expect(far).toBeNull();
    expect(end).toBe(100);
  });
  it("gathers the deadlines after it behind a gap: their month when it is one, at most four", () => {
    const one = axis(row("a", "2026-11-05"), row("b", "2027-02-10"), row("c", "2027-02-20"));
    expect(one.far?.month).toBe(2);
    expect(one.marks.slice(1).every((mark) => mark.at > one.end && mark.at < 100)).toBe(true);
    const many = axis(...Array.from({ length: 7 }, (_, i) => row(`r${i}`, `2027-0${i + 1}-10`)));
    expect(many.far?.month).toBeNull();
    expect(many.marks).toHaveLength(4);
  });
  it("says a crowded week and a close pair beside their last sheet, in words only where there is room", () => {
    const crowded = axis(row("a", "2026-11-03"), row("b", "2026-11-05"), row("c", "2026-12-20"));
    expect(crowded.busy).toHaveLength(1);
    expect(crowded.busy[0]!.clash).toMatchObject({ kind: "week" });
    expect(crowded.busy[0]!.at).toBeGreaterThan(crowded.marks[1]!.at);
    expect(crowded.busy[0]!.fits).toBe(true);
    expect(axis(row("a", "2026-11-03"), row("b", "2026-11-05"), row("c", "2026-11-10")).busy[0]!.fits).toBe(false);
    // Sunday and Monday are two weeks, but one day apart.
    expect(axis(row("a", "2026-11-08"), row("b", "2026-11-09")).busy[0]!.clash).toMatchObject({ kind: "close" });
    expect(axis(row("a", "2026-11-03", "predano"), row("b", "2026-11-05")).busy).toEqual([]);
  });
});

describe("spread", () => {
  it("keeps the sheets apart, on their side of today and in order, for any places", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 200; run += 1) {
      const wall = 20 + random() * 40;
      const at = Array.from({ length: 1 + Math.floor(random() * 8) }, () => random() * 98).sort((a, b) => a - b);
      const before = at.filter((v) => v < wall).length;
      const places = spread(at, 4, wall, 2.8, 98.5);
      places.forEach((place, i) => {
        expect(Number.isFinite(place)).toBe(true);
        if (i > 0) expect(place - places[i - 1]!).toBeGreaterThan(before === i ? 0 : 1);
        expect(place).toBeLessThanOrEqual(98.5 + 1e-9);
        expect(place).toBeGreaterThan(0);
      });
    }
  });
  it("leaves alone what already has room", () => {
    expect(spread([10, 30, 70], 4, 50, 2.8, 98)).toEqual([10, 30, 70]);
  });
});

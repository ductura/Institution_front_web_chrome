import { describe, expect, it } from "vitest";

import { isLate } from "./desk";
import { groupOf, tabOf } from "./groups";
import { homeText } from "./messages.hr";
import { deadlineTag, flatRows, nextStep, rowRoute, withRevisions, type TaskRow } from "./model";
import { actionOf } from "./TaskPanel";

const now = Date.parse("2026-12-20T12:00:00Z");
const date = (days: number) => new Date(now + days * 86_400_000).toISOString();
const task: TaskRow = {
  id: "A/1", title: "Esej", course: "Metode", typeLabel: "Esej", practice: false,
  kind: "predano", submitted: { submittedAt: date(-4), afterDeadline: false },
  originalDueAt: date(-5), dueAt: date(-3), extended: true,
};
const returns = (days: number | null) => new Map([["a/1", { createdAt: date(-2), dueAt: days === null ? null : date(days) }]]);

describe("returned assignments across the student home", () => {
  it("uses the same action and deadline as the recommendation without losing the previous receipt", () => {
    const rows = withRevisions([task], returns(2));
    const row = rows[0]!;
    expect(row).toMatchObject({ kind: "rad", submitted: task.submitted, dueAt: date(2), extended: false });
    expect(actionOf(row)).toBe(homeText.revise);
    expect(rowRoute(row)).toBe("/student/radni-prostor/A%2F1");
    expect(nextStep({ rows, now })).toMatchObject({ reason: "dorada", row });
    expect(rowRoute(task)).toBe("/student/radni-prostor/A%2F1/predaja/potvrda");
    expect(deadlineTag(row, now)).toBeNull();
    expect(tabOf(row)).toBe("open");
  });

  it.each([
    { days: -1, heading: "Rok prošao", late: true },
    { days: 7, heading: "Prosinac", late: false },
    { days: null, heading: "Bez roka", late: false },
  ])("goes only by the revision deadline ($days days)", ({ days, heading, late }) => {
    const row = withRevisions([{ ...task, kind: "rad", submitted: null }], returns(days))[0]!;
    expect(groupOf(row, now)).toBe(heading);
    expect(isLate(row, now)).toBe(late);
  });

  it("keeps notices first and never reopens an unknown or resubmitted work", () => {
    const courses = [{ id: "c", name: "Metode", assignments: [{ id: task.id, title: task.title, dueAt: date(1), noticeFirst: false }] }];
    const rows: TaskRow[] = [
      ...flatRows(courses, null),
      ...flatRows(courses, new Map()),
      { ...task, kind: "obavijest", submitted: null },
      { ...task, kind: "zadatak", unknown: true },
      { ...task, submitted: null },
      { ...task, submitted: { submittedAt: date(-2), afterDeadline: true } },
      { ...task, submitted: { submittedAt: date(0), afterDeadline: true } },
    ];
    for (const row of rows) {
      expect(withRevisions([row], returns(2))[0]).toBe(row);
      expect(nextStep({ rows: [row], now, returns: returns(2) })?.reason).not.toBe("dorada");
    }
    expect(withRevisions([task], null)[0]).toBe(task);
  });
});

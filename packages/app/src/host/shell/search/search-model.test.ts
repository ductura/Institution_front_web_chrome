import { visibleCommands } from "@ductura/ui";
import { describe, expect, it } from "vitest";

import type { InboxItem } from "../notifications/inbox";
import { notificationKindText, submissionWithdrawnText } from "../notifications/text";
import { searchText } from "./messages.hr";
import { searchIndex, type SearchData } from "./search-model";

// Invented identifiers and names only.
const C1 = "c1000000-0000-4000-8000-000000000001";
const C2 = "c1000000-0000-4000-8000-000000000002";
const T1 = "a1000000-0000-4000-8000-000000000001";
const T2 = "a1000000-0000-4000-8000-000000000002";
const T3 = "a1000000-0000-4000-8000-000000000003";
const N1 = "00000000-0000-4000-8000-000000003001";
const NOW = Date.parse("2026-12-10T12:00:00.000Z");

const notice = (over: Partial<InboxItem>): InboxItem => ({
  id: N1, kind: "deadline_reminder", targetId: T1, createdAt: "2026-12-09T08:00:00.000Z", readAt: null, archivedAt: null,
  snoozedUntil: null, archivable: true, studentId: null, studentName: null, courseId: null, ...over,
});

const data: SearchData = {
  courses: [
    { id: C1, name: "Uvod u ekonomiju", assignments: [
      { id: T1, title: "Esej o tržištu", dueAt: "2026-12-20T22:00:00.000Z", noticeFirst: false },
      { id: T2, title: "Prvi kolokvij", dueAt: "2026-11-01T22:00:00.000Z", noticeFirst: false },
    ] },
    { id: C2, name: "Javne politike", assignments: [
      { id: T3, title: "Analiza slučaja", dueAt: "2026-12-30T22:00:00.000Z", extendedDueAt: "2026-12-15T22:00:00.000Z", noticeFirst: false },
    ] },
  ],
  notifications: [notice({})],
};

describe("STU-PRETRAGA search index", () => {
  it("lists open tasks soonest first (the extended deadline counts), past ones after, then the courses", () => {
    const { commands } = searchIndex(data, NOW);
    expect(commands.map((c) => c.id)).toEqual([`task:${T3}`, `task:${T1}`, `task:${T2}`, `course:${C1}`, `course:${C2}`, `notice:${N1}`]);
    expect(commands[0]).toMatchObject({ label: "Analiza slučaja", group: searchText.groups.tasks });
    expect(commands[0]!.detail).toBe("Javne politike");
    expect(commands[0]!.hint).toMatch(/^Rok /u);
    expect(commands.find((c) => c.id === `course:${C1}`)).toMatchObject({ label: "Uvod u ekonomiju", hint: "2 zadatka", group: searchText.groups.courses });
  });
  it("leads each line to its page", () => {
    const { routes } = searchIndex(data, NOW);
    expect(routes.get(`task:${T1}`)).toBe(`/zadatak/${T1}`);
    expect(routes.get(`course:${C2}`)).toBe(`/zadaci/kolegiji/${C2}`);
    expect(routes.get(`notice:${N1}`)).toMatch(/^\//u);
  });
  it("finds a task by its course name, without diacritics", () => {
    const { commands } = searchIndex(data, NOW);
    expect(visibleCommands(commands, "javne", []).map((c) => c.id).sort()).toEqual([`course:${C2}`, `task:${T3}`]);
    expect(visibleCommands(commands, "analiza slucaja", []).map((c) => c.id)).toEqual([`task:${T3}`]);
  });
  it("shows notifications only for a query, naming the task of a deadline reminder", () => {
    const { commands } = searchIndex(data, NOW);
    expect(visibleCommands(commands, "", []).some((c) => c.id.startsWith("notice:"))).toBe(false);
    const line = commands.find((c) => c.id === `notice:${N1}`)!;
    expect(line).toMatchObject({ group: searchText.groups.notices, searchOnly: true });
    expect(line.label).toContain("Esej o tržištu");
  });
  it("says a recorded submission was withdrawn when the history says so, as the bell does", () => {
    const recorded = notice({ kind: "submission_recorded" });
    const label = (withdrawn?: ReadonlySet<string>) =>
      searchIndex({ ...data, notifications: [recorded], withdrawn }, NOW).commands.find((c) => c.id === `notice:${N1}`)!.label;
    expect(label()).toBe(notificationKindText.submission_recorded);
    expect(label(new Set([T1]))).toBe(submissionWithdrawnText);
  });
  it("counts tasks in Croatian", () => {
    expect([1, 2, 5, 11, 12, 21, 22, 25].map(searchText.taskCount)).toEqual([
      "1 zadatak", "2 zadatka", "5 zadataka", "11 zadataka", "12 zadataka", "21 zadatak", "22 zadatka", "25 zadataka",
    ]);
  });
  it("is empty for a student with no courses", () => {
    expect(searchIndex({ courses: [], notifications: [] }, NOW).commands).toEqual([]);
  });
});

it("links work results only for an acknowledged draft or a recorded submission", () => {
  const courses = data.courses.map(c => ({ ...c, assignments: c.assignments.map(a => ({ ...a, noticeFirst: a.id === T2 })) }));
  const { routes } = searchIndex({ ...data, courses, works: new Map([[T1, "submitted"], [T2, "in_progress"], [T3, "in_progress"]]) }, NOW);
  expect(routes.get(`work:${T1}`)).toBe(`/student/radni-prostor/${T1}/predaja/potvrda`);
  expect(routes.has(`work:${T2}`)).toBe(false);
  expect(routes.get(`work:${T3}`)).toBe(`/student/radni-prostor/${T3}`);
});

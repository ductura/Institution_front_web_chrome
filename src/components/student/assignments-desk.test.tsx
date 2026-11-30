import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../scripts/forbidden-terms/terms";
import { messagesHr } from "../../lib/i18n/messages.hr";

import AssignmentsDesk from "./AssignmentsDesk";
import {
  COURSE_SLOTS,
  bucketOf,
  counts,
  courseSlot,
  deskCourses,
  fold,
  groupByCourse,
  groupByDue,
  isUrgent,
  matchesFilter,
  narrow,
  nextDeadline,
  relativeDue,
  shortDay,
  academicYearHr,
  teacherLine,
  workHref,
} from "./assignments-desk";
import type { MyCourse } from "./my-assignments-read";

// 1 Dec 2026, 10:00 in Zagreb (CET, +01:00).
const NOW = Date.parse("2026-12-01T09:00:00Z");
const NOW_ISO = "2026-12-01T10:00:00+01:00";

const COURSES: MyCourse[] = [
  {
    id: "c-sociologija",
    name: "Uvod u sociologiju",
    teachers: [{ id: "t1", givenName: "Ana", familyName: "Test", role: "holder" }],
    assignments: [
      { id: "a-later", title: "Završni esej", dueAt: "2026-12-20T23:59:00+01:00", noticeFirst: false, workType: "essay" },
      { id: "a-urgent", title: "Seminar o normama", dueAt: "2026-12-02T23:59:00+01:00", noticeFirst: true },
    ],
  },
  {
    id: "c-metode",
    name: "Metode istraživanja",
    assignments: [
      { id: "a-week", title: "Nacrt upitnika", dueAt: "2026-12-05T12:00:00+01:00", noticeFirst: false },
      { id: "a-past", title: "Pregled literature", dueAt: "2026-11-20T12:00:00+01:00", noticeFirst: false, extendedDueAt: "2026-12-07T12:00:00+01:00" },
    ],
  },
];

const desk = deskCourses(COURSES);
const all = desk.flatMap((c) => c.tasks);
const t = messagesHr.student.desk;
const words = { today: t.today, tomorrow: t.tomorrow, inDays: t.inDays, pastDue: t.pastDue, weekdays: t.weekdays };

describe("course colour", () => {
  it("is stable per course and one of six slots", () => {
    for (const id of ["a", "b", "c-sociologija", "c-metode", "😀"]) {
      const slot = courseSlot(id);
      expect(slot).toBe(courseSlot(id));
      expect(slot).toBeGreaterThanOrEqual(1);
      expect(slot).toBeLessThanOrEqual(COURSE_SLOTS);
    }
  });

  it("uses more than one slot over a spread of ids", () => {
    const slots = new Set(Array.from({ length: 40 }, (_, i) => courseSlot(`course-${i}`)));
    expect(slots.size).toBeGreaterThan(3);
  });

  it("is carried onto the tasks of the course", () => {
    for (const course of desk) for (const task of course.tasks) expect(task.slot).toBe(course.slot);
  });
});

describe("deskCourses", () => {
  it("sorts a course by deadline and lets an extended deadline replace the original", () => {
    expect(desk[0].tasks.map((x) => x.id)).toEqual(["a-urgent", "a-later"]);
    const extended = all.find((x) => x.id === "a-past");
    expect(extended?.dueIso).toBe("2026-12-07T12:00:00+01:00");
    expect(extended?.originalDueIso).toBe("2026-11-20T12:00:00+01:00");
    expect(all.find((x) => x.id === "a-week")?.originalDueIso).toBeNull();
  });

  it("never invents a state", () => {
    expect(all.every((x) => x.state === null)).toBe(true);
  });
});

describe("filter and search", () => {
  it("counts the week and urgency from the deadline in force", () => {
    expect(isUrgent(all.find((x) => x.id === "a-urgent")!, NOW)).toBe(true);
    expect(isUrgent(all.find((x) => x.id === "a-week")!, NOW)).toBe(false);
    expect(counts(all, NOW)).toEqual({ all: 4, week: 3, submitted: 0 });
  });

  it("narrows by course and by a diacritic-blind query on title, course and teacher", () => {
    expect(narrow(all, "c-metode", "", desk).map((x) => x.id).sort()).toEqual(["a-past", "a-week"]);
    expect(narrow(all, null, "ZAVRSNI", desk).map((x) => x.id)).toEqual(["a-later"]);
    expect(narrow(all, null, "istrazivanja", desk)).toHaveLength(2);
    expect(narrow(all, null, "ana test", desk)).toHaveLength(2);
    expect(narrow(all, "c-metode", "esej", desk)).toHaveLength(0);
    expect(fold("Đurđa Čačić")).toBe("durda cacic");
  });

  it("filters the capsule: week keeps the next seven days, submitted needs a state", () => {
    expect(all.filter((x) => matchesFilter(x, "week", NOW)).map((x) => x.id).sort()).toEqual(["a-past", "a-urgent", "a-week"]);
    expect(all.filter((x) => matchesFilter(x, "submitted", NOW))).toHaveLength(0);
    expect(all.filter((x) => matchesFilter({ ...x, state: "submitted" }, "submitted", NOW))).toHaveLength(4);
  });
});

describe("grouping", () => {
  it("groups by course in the order of the read and drops an emptied course", () => {
    expect(groupByCourse(all, desk).map((g) => g.course.id)).toEqual(["c-sociologija", "c-metode"]);
    const only = narrow(all, "c-metode", "", desk);
    expect(groupByCourse(only, desk).map((g) => g.course.id)).toEqual(["c-metode"]);
  });

  it("groups by nearness of the deadline, in order, dropping empty buckets", () => {
    expect(bucketOf(all.find((x) => x.id === "a-urgent")!, NOW)).toBe("urgent");
    expect(groupByDue(all, NOW).map((g) => [g.bucket, g.tasks.map((x) => x.id)])).toEqual([
      ["urgent", ["a-urgent"]],
      ["week", ["a-week", "a-past"]],
      ["later", ["a-later"]],
    ]);
    const past = deskCourses([{ ...COURSES[1], assignments: [{ id: "x", title: "Staro", dueAt: "2026-11-01T12:00:00+01:00", noticeFirst: false }] }]);
    expect(groupByDue(past[0].tasks, NOW)[0].bucket).toBe("past");
  });
});

describe("deadline wording", () => {
  it("finds the next deadline that has not passed", () => {
    expect(nextDeadline(all, NOW)?.id).toBe("a-urgent");
    expect(nextDeadline([], NOW)).toBeNull();
  });

  it("speaks in Zagreb calendar days", () => {
    expect(relativeDue(all.find((x) => x.id === "a-urgent")!, NOW, words)).toBe("sutra u 23:59");
    expect(relativeDue(all.find((x) => x.id === "a-week")!, NOW, words)).toBe("za 4 dana");
    expect(relativeDue({ ...all[0], dueMs: Date.parse("2026-12-01T18:00:00+01:00"), dueIso: "2026-12-01T18:00:00+01:00" }, NOW, words)).toBe("danas u 18:00");
    expect(relativeDue({ ...all[0], dueMs: NOW - 1, dueIso: "x" }, NOW, words)).toBe("rok istekao");
    expect(shortDay(all.find((x) => x.id === "a-urgent")!, words)).toBe("srijeda 2. 12.");
  });
});

describe("AssignmentsDesk markup", () => {
  const html = renderToStaticMarkup(<AssignmentsDesk courses={COURSES} nowIso={NOW_ISO} />);

  it("renders the header, both capsules, the course rows and the cards", () => {
    expect(html).toContain("Moji zadaci");
    expect(html).toContain("Sljedeći rok:");
    expect(html).toContain("Sve");
    expect(html).toContain("Ovaj tjedan");
    expect(html).toContain("Po kolegiju");
    expect(html).toContain("Po roku");
    expect(html).toContain("Uvod u sociologiju");
    expect(html).toContain("Ana Test");
    expect(html).toContain("Seminar o normama");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("/rad/a-urgent");
    expect(html).toContain("Pročitaj upute");
  });

  it("disables the Predano option while the read has no state", () => {
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Predano/);
  });

  it("has no middle dot, no raw ISO time and no forbidden term", () => {
    expect(html).not.toContain("·");
    expect(html).not.toMatch(/T\d{2}:\d{2}/);
    expect(findForbiddenTerms(html.replace(/<[^>]*>/g, " "))).toEqual([]);
  });

  it("uses no keyframes in its stylesheet", async () => {
    const { readFile } = await import("node:fs/promises");
    const css = await readFile(new URL("./AssignmentsDesk.module.css", import.meta.url), "utf8");
    expect(css).not.toContain("@keyframes");
    expect(css).not.toContain("·");
  });
});

describe("parity with StudentHome", () => {
  it("opens a work at /rad/<id>, encoded, for every case (the notice-first decision stays with /rad)", () => {
    expect(workHref("a-1")).toBe("/rad/a-1");
    expect(workHref("a b/č")).toBe("/rad/a%20b%2F%C4%8D");
  });

  it("links every card, a notice-first one included, to the same address as StudentHome", () => {
    const mentored: MyCourse = {
      id: "mentorstvo",
      name: "Radovi uz mentora",
      assignments: [{ id: "m 1", title: "Završni rad", dueAt: "2026-12-10T12:00:00+01:00", noticeFirst: false }],
    };
    const html = renderToStaticMarkup(<AssignmentsDesk courses={[...COURSES, mentored]} nowIso={NOW_ISO} />);
    for (const id of ["a-urgent", "a-later", "a-week", "a-past"]) expect(html).toContain(`href="${workHref(id)}"`);
    expect(html).toContain(`href="${workHref("m 1")}"`);
    expect(html).toContain("Radovi uz mentora");
    expect(html).toContain('href="/upis"');
  });

  it("keeps the academic year and the teacher roles StudentHome showed", () => {
    expect(academicYearHr("2026/2027")).toBe("2026./2027.");
    expect(academicYearHr("x")).toBe("x");
    const roles = messagesHr.student.home.teacherRole;
    expect(teacherLine([{ id: "t", givenName: "Ana", familyName: "Test", role: "collaborator" }], roles)).toBe("Ana Test (suradnik)");
    const html = renderToStaticMarkup(<AssignmentsDesk courses={[{ ...COURSES[0], academicYear: "2026/2027" }]} nowIso={NOW_ISO} />);
    expect(html).toContain("2026./2027.");
    expect(html).toContain("Ana Test (nositelj)");
  });
});
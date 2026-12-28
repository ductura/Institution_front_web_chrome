import { describe, expect, it } from "vitest";

import { courseRows, dueIn, factsLine, pageRows, stateLine, taskLine } from "./course-tasks";
import type { CourseAssignment } from "./courseRead";
import type { Course } from "./read";

const NOW = Date.parse("2026-11-10T09:00:00.000Z");
const DUE = "2026-11-12T22:59:00.000Z";
const a = (over: Partial<CourseAssignment>): CourseAssignment => ({ assignmentId: "A1", title: "Ogledni esej", courseId: "c", courseName: "Uvod", opensAt: "2026-10-01T08:00:00.000Z", dueAt: DUE, workState: "in_progress", ...over } as CourseAssignment);

describe("the tasks of a course as rows", () => {
  it("shows a returned work with the deadline of the revision only, never with the first one", () => {
    const returns = new Map([["a1", { dueAt: "2026-11-20T10:00:00.000Z", createdAt: "2026-11-09T10:00:00.000Z" }]]);
    const [row] = pageRows([a({ workState: "returned" })], returns);
    expect([row!.dueAt, stateLine(row!), taskLine(row!)]).toEqual(["2026-11-20T10:00:00.000Z", "Na doradi", "Na doradi, rok za doradu 20. 11."]);
    const [unread] = pageRows([a({ workState: "returned" })], new Map());
    expect([unread!.dueAt, dueIn(unread!, NOW), taskLine(unread!)]).toEqual(["", null, "Na doradi"]);
  });

  it("counts the days, says a passed deadline and has none for a submitted work", () => {
    const due = (over: Partial<CourseAssignment>) => dueIn(pageRows([a(over)], new Map())[0]!, NOW);
    expect(due({})).toEqual({ text: "za 2 dana", soon: true });
    expect(due({ dueAt: "2026-11-10T20:00:00.000Z" })?.text).toBe("danas");
    expect(due({ dueAt: "2026-11-30T20:00:00.000Z" })).toEqual({ text: "za 20 dana", soon: false });
    expect(due({ dueAt: "2026-11-09T20:00:00.000Z" })).toEqual({ text: "rok je prošao", soon: true });
    expect(due({ workState: "submitted" })).toBeNull();
  });

  it("does not claim a passed deadline when the state of the work was not read", () => {
    const course: Course = { id: "c", name: "Uvod", assignments: [{ id: "A1", title: "Esej", dueAt: "2026-11-09T20:00:00.000Z", noticeFirst: false }] };
    expect(dueIn(courseRows(course, null, undefined, new Map())[0]!, NOW)).toBeNull();
    expect(dueIn(courseRows(course, new Map([["A1", "in_progress"]]), undefined, new Map())[0]!, NOW)?.text).toBe("rok je prošao");
  });

  it("joins only the facts the source gives", () => {
    expect(factsLine(["5 ECTS", null, "", undefined, "2026./27."])).toBe("5 ECTS, 2026./27.");
  });
});

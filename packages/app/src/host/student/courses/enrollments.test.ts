// WEB-STUDENT-KOLEGIJI: the enrolled courses merged into the task courses by id. Invented ids and names.
import { describe, expect, it } from "vitest";

import { mergeEnrollments, readEnrollments, type Enrollment, type EnrollmentsCall } from "./enrollments";

const A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d41";
const B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d42";
const G = { id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d51", name: "Grupa 1" };
const enrolment = (courseId: string, courseName: string, group: Enrollment["group"] = null): Enrollment =>
  ({ courseId, courseName, academicYear: "2026/2027", group, enrolledAt: "2026-10-01T08:00:00.000Z" });
const task = { id: "t1", title: "Esej", dueAt: "2099-01-01T00:00:00.000Z", noticeFirst: false };

describe("mergeEnrollments", () => {
  it("adds an enrolled course without a task, with no assignments and its group", () => {
    const merged = mergeEnrollments([{ id: A, name: "Kolegij s zadatkom", assignments: [task] }], [enrolment(A, "Kolegij s zadatkom"), enrolment(B, "Kolegij bez zadatka", G)]);
    expect(merged.map((c) => c.id)).toEqual([A, B]);
    expect(merged[1]).toEqual({ id: B, name: "Kolegij bez zadatka", academicYear: "2026/2027", groups: [G], semester: null, ects: null, assignments: [] });
  });

  it("KOL-WEB-SEMESTAR: takes the semester and ECTS from the enrolment, and an absent field is null", () => {
    const withTask: { id: string; name: string; semester?: Enrollment["semester"]; ects?: Enrollment["ects"]; assignments: unknown[] } = { id: A, name: "Kolegij", assignments: [task] };
    const merged = mergeEnrollments([withTask], [{ ...enrolment(A, "Kolegij"), semester: "winter", ects: 5 }, { ...enrolment(B, "Drugi"), semester: null, ects: null }]);
    expect(merged.map((c) => [c.semester, c.ects])).toEqual([["winter", 5], [null, null]]);
    expect(mergeEnrollments([withTask], [enrolment(A, "Kolegij")])[0]).toMatchObject({ semester: null, ects: null });
    expect(mergeEnrollments([withTask], null)[0]).not.toHaveProperty("semester");
  });

  it("never doubles a course: the same id in both lists, or twice in the enrolments, is one course", () => {
    const merged = mergeEnrollments([{ id: A, name: "Kolegij", assignments: [task] }], [enrolment(A, "Kolegij"), enrolment(B, "Drugi"), enrolment(B, "Drugi")]);
    expect(merged.map((c) => c.id)).toEqual([A, B]);
    expect(merged[0]?.assignments).toEqual([task]);
  });

  it("keeps the tasks' own year and groups, and fills them only where the tasks gave none", () => {
    const own = { id: A, name: "Kolegij", academicYear: "2025/2026", groups: [{ id: "g0", name: "Vlastita" }], assignments: [task] };
    expect(mergeEnrollments([own], [enrolment(A, "Kolegij", G)])[0]).toMatchObject({ academicYear: "2025/2026", groups: [{ name: "Vlastita" }] });
    const bare = mergeEnrollments([{ id: A, name: "Kolegij", assignments: [task] }], [enrolment(A, "Kolegij", G)])[0];
    expect(bare).toMatchObject({ academicYear: "2026/2027", groups: [G] });
  });

  it("changes nothing when the enrolments are unknown (failed read) or empty", () => {
    const courses = [{ id: A, name: "Kolegij", assignments: [task] }];
    expect(mergeEnrollments(courses, null)).toEqual(courses);
    expect(mergeEnrollments(courses, [])).toEqual(courses);
    expect(mergeEnrollments([] as { id: string; name: string; assignments: unknown[] }[], [enrolment(B, "Samo upisan")]).map((c) => c.name)).toEqual(["Samo upisan"]);
  });
});

describe("readEnrollments", () => {
  const answer = (r: unknown): EnrollmentsCall => (async () => r) as unknown as EnrollmentsCall;
  it("is the list on 200 and null on every failure, a thrown call and a malformed answer included", async () => {
    expect(await readEnrollments(() => answer({ ok: true, status: 200, body: { enrollments: [enrolment(A, "K")] } }))).toEqual([enrolment(A, "K")]);
    for (const status of [401, 403, 500]) expect(await readEnrollments(() => answer({ ok: false, status }))).toBeNull();
    expect(await readEnrollments(() => { throw new Error("x"); })).toBeNull();
    expect(await readEnrollments(() => answer({ ok: true, status: 200, body: {} }))).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { openDeadlines, progressOf } from "./model";
import type { Course, WorkState } from "./read";
import { courseRevisions, revisionView } from "./useCourseRevisions";

const dueAt = "2026-12-23T09:00:00Z";
const createdAt = "2026-12-21T09:00:00Z";
const assignment = { id: "A", title: "Esej", dueAt: "2026-12-28T09:00:00Z", extendedDueAt: "2026-12-30T09:00:00Z", noticeFirst: false };
const course: Course = { id: "C", name: "Uvod", assignments: [assignment] };
const returns = new Map([["a", { dueAt, createdAt }]]);
const states = new Map<string, WorkState>([["A", "submitted"]]);
const submitted = new Map([["A", { submittedAt: "2026-12-20T09:00:00Z", afterDeadline: false }]]);
const read = { kind: "ready" as const, courses: [course], states, submitted };

describe("course revisions", () => {
  it("uses the revision deadline and open status for the course summary, without modifying the server read", () => {
    const view = revisionView([course], states, courseRevisions(read, returns));
    const tasks = view.courses[0]!.assignments;
    expect(openDeadlines(tasks, view.states, Date.parse(createdAt))).toEqual([{ id: "A", title: "Esej", dueAt }]);
    expect(progressOf(tasks, view.states)).toEqual({ done: 0, total: 1 });
    expect(states.get("A")).toBe("submitted");
    expect(assignment.extendedDueAt).toBe("2026-12-30T09:00:00Z");
  });

  it("ignores an old notification after resubmission or when the time is unknown", () => {
    for (const times of [new Map(), new Map([["A", { submittedAt: dueAt, afterDeadline: false }]])]) {
      expect(courseRevisions({ ...read, submitted: times }, returns).size).toBe(0);
    }
  });

  it("never bypasses an open notice or assumes a return on an unknown or unstarted work", () => {
    const inProgress = new Map<string, WorkState>([["A", "in_progress"]]);
    expect(courseRevisions({ ...read, states: inProgress }, returns).has("A")).toBe(true);
    expect(courseRevisions({ ...read, states: inProgress, courses: [{ ...course, assignments: [{ ...assignment, noticeFirst: true }] }] }, returns).size).toBe(0);
    for (const state of [null, new Map(), new Map<string, WorkState>([["A", "not_started"]])]) {
      expect(courseRevisions({ ...read, states: state }, returns).size).toBe(0);
    }
  });
});

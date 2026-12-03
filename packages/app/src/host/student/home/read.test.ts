import { describe, expect, it, vi } from "vitest";

import { MENTORED_GROUP_ID } from "../../../../../../src/components/student/mentored-assignments";
import { readHomeAssignments, type OwnerAssignment } from "./read";

type Api = Parameters<typeof readHomeAssignments>[0];

const OPENED = "2026-10-01T10:00:00.000Z";
const ORIGINAL = "2026-11-01T10:00:00.000Z";
const EXTENDED = "2026-12-01T10:00:00.000Z";
const owner: OwnerAssignment = {
  assignmentId: "a1", title: "Owner title", courseId: "c1", courseName: "Owner course",
  opensAt: OPENED, dueAt: EXTENDED, workState: "returned",
};
const old = { id: "a1", title: "Old title", dueAt: ORIGINAL, extendedDueAt: EXTENDED, noticeFirst: true, workType: "essay" };
const mentor = {
  id: "m1", title: "Mentored thesis", dueAt: ORIGINAL, noticeFirst: false, workType: "bachelor_thesis",
  mentor: null, extendedDueAt: null, mentorshipId: "mentorship",
};

const ok = (body: unknown) => ({ ok: true, status: 200, body });
const error = (status: number) => ({ ok: false, status, code: "unexpected" });

function setup(routes: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = {
    "student.my-assignments.get": ok({ assignments: [owner] }),
    "student.assignments.get": ok({ courses: [
      { id: "c1", name: "Old course", assignments: [old, { ...old, id: "removed", title: "Removed row" }] },
      { id: "c2", name: "Empty course", assignments: [] },
    ] }),
    "student.mentored-assignments.get": ok({ assignments: [mentor] }),
    "student.assignment-work.get": ok({ assignments: [
      { assignmentId: "a1", workState: "submitted" }, { assignmentId: "m1", workState: "in_progress" },
    ] }),
    ...routes,
  };
  const call = vi.fn(async (id: string) => {
    const answer = values[id];
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { read: () => readHomeAssignments(call as unknown as Api), call };
}

describe("the student home owner list", () => {
  it("uses the owner list for regular rows and the older read only for matching metadata and mentored state", async () => {
    const { read, call } = setup();
    expect(await read()).toEqual({
      kind: "ready",
      courses: [
        { id: "c1", name: "Owner course", assignments: [{ ...old, title: owner.title }] },
        { id: "c2", name: "Empty course", assignments: [] },
        { id: MENTORED_GROUP_ID, name: "Radovi uz mentora", assignments: [{
          id: "m1", title: mentor.title, dueAt: ORIGINAL, noticeFirst: false, workType: "bachelor_thesis",
          extendedDueAt: null, mentor: null,
        }] },
      ],
      ownerByAssignment: new Map([["a1", owner]]),
      states: new Map([["a1", "returned"], ["m1", "in_progress"]]),
    });
    expect(call.mock.calls.map(([id]) => id)).toEqual([
      "student.assignments.get", "student.mentored-assignments.get", "student.my-assignments.get", "student.assignment-work.get",
    ]);
  });

  it("keeps a new owner row but never pairs metadata from a different course", async () => {
    const duplicateMentor = { ...mentor, id: owner.assignmentId };
    const { read, call } = setup({
      "student.assignments.get": ok({ courses: [{ id: "other", name: "Other course", assignments: [old] }] }),
      "student.mentored-assignments.get": ok({ assignments: [duplicateMentor] }),
    });
    const answer = await read();
    expect(answer.kind).toBe("ready");
    if (answer.kind !== "ready") return;
    expect(answer.courses).toEqual([{ id: "c1", name: owner.courseName, assignments: [{
      id: owner.assignmentId, title: owner.title, dueAt: owner.dueAt, extendedDueAt: null, noticeFirst: false,
    }] }]);
    expect(call.mock.calls.map(([id]) => id)).not.toContain("student.assignment-work.get");
  });

  it("drops legacy course rows missing from an empty owner snapshot and keeps the separate mentor", async () => {
    const { read } = setup({ "student.my-assignments.get": ok({ assignments: [] }) });
    const answer = await read();
    expect(answer.kind).toBe("ready");
    if (answer.kind !== "ready") return;
    expect(answer.courses.map(({ id }) => id)).toEqual(["c2", MENTORED_GROUP_ID]);
    expect(answer.states).toEqual(new Map([["m1", "in_progress"]]));
  });

  it.each([
    [error(401), "signedOut"], [error(403), "denied"], [error(503), "unavailable"],
    [error(404), "unavailable"], [new Error("network"), "unavailable"],
    [ok({ assignments: [owner, { ...owner, courseId: "c2" }] }), "unavailable"],
  ] as const)("returns no old assignments when the owner read is invalid (%s)", async (response, kind) => {
    const { read, call } = setup({ "student.my-assignments.get": response });
    expect(await read()).toEqual({ kind });
    expect(call.mock.calls.map(([id]) => id)).not.toContain("student.assignment-work.get");
  });

  it("does not suppress auth failures in the older metadata or mentored state read", async () => {
    expect(await setup({ "student.assignments.get": error(401) }).read()).toEqual({ kind: "signedOut" });
    expect(await setup({ "student.assignment-work.get": error(403) }).read()).toEqual({ kind: "denied" });
  });
});

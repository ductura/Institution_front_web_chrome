import { describe, expect, it, vi } from "vitest";

import { readCourseStages } from "./read";

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const ok = (body: unknown): Answer => ({ ok: true, status: 200, body });
const fail = (status: number, code: string): Answer => ({ ok: false, status, code });
const WORK = (id: string, state = "in_progress") => ({ workId: id, assignmentId: `as-${id}`, assignmentTitle: `Zadatak ${id}`, courseName: "Izmišljeni kolegij", dueAt: "2026-12-10T10:00:00.000Z", state });
const STAGE = { id: "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f", title: "Nacrt", description: "", dueAt: null, state: "not_submitted" };
const api = (by: Record<string, (input: { params?: { documentId?: string } }) => Answer>) =>
  vi.fn(async (op: string, input: { params?: { documentId?: string } }) => (by[op] ?? (() => fail(500, "x")))(input)) as never;

describe("readCourseStages", () => {
  it("lists works in progress that have stages, asked by the work's own id", async () => {
    const call = api({
      "student-work.works.get": () => ok({ works: [WORK("a"), WORK("b"), WORK("c", "submitted")] }),
      "work.milestone-states.get": ({ params }) => ok({ milestones: params!.documentId === "a" ? [STAGE] : [] }),
    });
    const r = await readCourseStages(call);
    expect(r).toMatchObject({ kind: "ready", works: [{ workId: "a", assignmentId: "as-a", milestones: [{ title: "Nacrt" }] }] });
    const asked = (call as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(([op]) => op === "work.milestone-states.get").map(([, i]) => i.params.documentId).sort();
    expect(asked).toEqual(["a", "b"]);
  });
  it("no stages is empty, not an error", async () => {
    expect(await readCourseStages(api({ "student-work.works.get": () => ok({ works: [WORK("a")] }), "work.milestone-states.get": () => ok({ milestones: [] }) }))).toEqual({ kind: "empty" });
  });
  it("a refusal is never 'no stages': signed out and unavailable stay apart", async () => {
    expect(await readCourseStages(api({ "student-work.works.get": () => fail(401, "unauthorized") }))).toEqual({ kind: "signedOut" });
    expect(await readCourseStages(api({ "student-work.works.get": () => fail(503, "unavailable") }))).toEqual({ kind: "unavailable" });
    const states = (a: Answer) => api({ "student-work.works.get": () => ok({ works: [WORK("a")] }), "work.milestone-states.get": () => a });
    expect(await readCourseStages(states(fail(401, "session_expired")))).toEqual({ kind: "signedOut" });
    expect(await readCourseStages(states(fail(503, "unavailable")))).toEqual({ kind: "unavailable" });
  });
  it("a work that reads as unknown (404, another student's) is left out", async () => {
    const call = api({
      "student-work.works.get": () => ok({ works: [WORK("a"), WORK("b")] }),
      "work.milestone-states.get": ({ params }) => (params!.documentId === "a" ? fail(404, "not_found") : ok({ milestones: [STAGE] })),
    });
    expect(await readCourseStages(call)).toMatchObject({ kind: "ready", works: [{ workId: "b" }] });
  });
  it("a thrown client is unavailable", async () => {
    expect(await readCourseStages((async () => { throw new Error("x"); }) as never)).toEqual({ kind: "unavailable" });
  });
});

// ARH-S8c: every teacher read that closes while names are withheld, against the generated vectors: the first
// route answers 503, the second one answers with the vector's body, and the reader keeps the row without a time.
import { describe, expect, it } from "vitest";

import type { SubmissionsCall } from "./teacher-submissions";
import { readSubmittedVersion, readTeacherSubmissions } from "./teacher-submissions";
import { readAssignmentOverview, type TeacherCall } from "./teacher-reads";
import { readExtensionStudents } from "./deadline-extensions";
import { askWithheld, type WithheldCall } from "./withheld-reads";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

type Body = Record<string, unknown>;
const body = (route: string, name: string): Body => {
  const found = vectors.find((v) => v.route === route && v.name === name);
  if (found === undefined) throw new Error(`no vector ${route} ${name}`);
  return found.response.body as Body;
};
const A = "3a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01";

/** A server that refuses the first route with `status` and answers every other one with `answer`. */
function server(first: string, answer: unknown, status = 503) {
  const asked: string[] = [];
  const call = async (id: string) => {
    asked.push(id);
    return id === first ? { ok: false, status, code: "unavailable" } : { ok: true, status: 200, headers: {}, body: answer };
  };
  return { asked, call };
}

describe("reads while names are withheld", () => {
  it("the submissions: a submitted row keeps its version and says neither time nor lateness", async () => {
    const { asked, call } = server("teacher.submissions.get", body("teacher.submissions-third.get", "names-hidden"));
    const read = await readTeacherSubmissions(call as unknown as SubmissionsCall, A);
    expect(asked).toEqual(["teacher.submissions.get", "teacher.submissions-third.get"]);
    expect(read).toMatchObject({ kind: "ready", rows: [{ revision: 7, requestedMinute: null, late: null }] });
  });

  it("a submitted version opens, and does not say whether it was late", async () => {
    const answer = body("teacher.submission-detail-second.get", "names-hidden");
    const { asked, call } = server("teacher.submission-detail.get", answer);
    const read = await readSubmittedVersion(call as unknown as SubmissionsCall, A, String(answer.studentId));
    expect(asked).toEqual(["teacher.submission-detail.get", "teacher.submission-detail-second.get"]);
    expect(read).toMatchObject({ kind: "ready", version: { revision: 42, late: null } });
  });

  it("the overview: a submitted row without name, time or lateness, and the students of an extension", async () => {
    const answer = body("teacher.assignment-overview-second.get", "assignment-overview-withheld");
    const { asked, call } = server("teacher.assignment-overview.get", answer);
    const read = await readAssignmentOverview(call as unknown as TeacherCall, A);
    expect(asked).toEqual(["teacher.assignment-overview.get", "teacher.assignment-overview-second.get"]);
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.rows.find((r) => r.submitted)).toMatchObject({ name: null, requestedMinute: null, afterDeadline: null });
    expect(read.rows.find((r) => !r.submitted)).toMatchObject({ requestedMinute: null, afterDeadline: false });
    const students = await readExtensionStudents(call as unknown as Parameters<typeof readExtensionStudents>[0], A);
    expect(students).toHaveLength(read.rows.length);
  });

  it("the first route may not leave the time out: its answer is then not read", async () => {
    const list = server("", body("teacher.submissions-third.get", "names-hidden"));
    expect((await readTeacherSubmissions(list.call as unknown as SubmissionsCall, A)).kind).toBe("nepoznato");
    const overview = server("", body("teacher.assignment-overview-second.get", "assignment-overview-withheld"));
    expect((await readAssignmentOverview(overview.call as unknown as TeacherCall, A)).kind).toBe("nepoznato");
  });
});

describe("askWithheld", () => {
  const input = { params: { assignmentId: A }, query: undefined, body: undefined };
  type Call = WithheldCall<"teacher.assignment-follow-up.get">;

  it("sends the same input to the second route, and the first answer is enough when it is one", async () => {
    const inputs: unknown[] = [];
    const call = (async (id: string, sent: unknown) => { inputs.push(sent); return id.includes("second") ? { ok: true, status: 200, body: {} } : { ok: false, status: 503 }; }) as unknown as Call;
    expect((await askWithheld("teacher.assignment-follow-up.get", input, call)).route).toBe("teacher.assignment-follow-up-second.get");
    expect(inputs).toEqual([input, input]);
    const open = server("", { students: [] });
    expect((await askWithheld("teacher.assignment-follow-up.get", input, open.call as unknown as Call)).route).toBe("teacher.assignment-follow-up.get");
    expect(open.asked).toHaveLength(1);
  });

  it.each([401, 403, 404, 422, 429, 500])("a %i is the answer: the second route is not asked", async (status) => {
    const { asked, call } = server("teacher.assignment-follow-up.get", {}, status);
    const { route, result } = await askWithheld("teacher.assignment-follow-up.get", input, call as unknown as Call);
    expect([route, result.ok, result.status]).toEqual(["teacher.assignment-follow-up.get", false, status]);
    expect(asked).toHaveLength(1);
  });
});

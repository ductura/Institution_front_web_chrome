import { describe, expect, it } from "vitest";

import type { createApi } from "./api";
import { readStudentProfileTools, readTeacherProfileTools, saveTeacherProfileTools } from "./profile-tools";

type Call = ReturnType<typeof createApi>;
const A = "11111111-1111-4111-8111-111111111111";

function fake(reply: () => unknown) {
  const sent: { id: string; input: unknown }[] = [];
  const call = (async (id: string, input: unknown) => { sent.push({ id, input }); return reply(); }) as unknown as Call;
  return { call, sent };
}

describe("profile tools client", () => {
  it("reads the student's tools in the contract's order and drops unknown ones", async () => {
    const { call, sent } = fake(() => ({ ok: true, status: 200, body: { tools: ["chem", "formula", "x"] } }));
    expect(await readStudentProfileTools(A, { call })).toEqual({ ok: true, tools: ["formula", "chem"] });
    expect(sent).toEqual([{ id: "student.assignment-profile-tools.get", input: { params: { assignmentId: A }, query: undefined, body: undefined } }]);
  });

  it("maps refusals and a rejected request", async () => {
    const run = (reply: () => unknown) => readStudentProfileTools(A, { call: fake(reply).call });
    expect(await run(() => ({ ok: false, status: 401, code: "unauthorized" }))).toEqual({ ok: false, reason: "signedOut" });
    expect(await run(() => ({ ok: false, status: 404, code: "not_found" }))).toEqual({ ok: false, reason: "not_found" });
    expect(await run(() => ({ ok: false, status: 503, code: "unavailable" }))).toEqual({ ok: false, reason: "unavailable" });
    expect(await run(() => { throw new TypeError("mreža"); })).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reads and saves the teacher's tools with the change time", async () => {
    const read = fake(() => ({ ok: true, status: 200, body: { tools: ["code"], changedAt: null } }));
    expect(await readTeacherProfileTools(A, { call: read.call })).toEqual({ ok: true, tools: ["code"], changedAt: null });
    const put = fake(() => ({ ok: true, status: 200, body: { tools: ["formula", "code"], changedAt: "2026-01-02T10:00:00.000Z" } }));
    expect(await saveTeacherProfileTools(A, ["code", "formula", "code"], { call: put.call }))
      .toEqual({ ok: true, tools: ["formula", "code"], changedAt: "2026-01-02T10:00:00.000Z" });
    expect(put.sent[0]).toEqual({ id: "teacher.assignment-profile-tools.put", input: { params: { assignmentId: A }, query: undefined, body: { tools: ["formula", "code"] } } });
  });
});

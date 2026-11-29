import { describe, expect, it } from "vitest";

import { readStudentConfirmationCode, readTeacherConfirmationCode } from "./confirmation-code";

const answer = (ok: boolean, body: unknown) => (async () => ({ ok, status: ok ? 200 : 503, body })) as never;

describe("confirmation code read (S-08)", () => {
  it("gives the code the server issued", async () => {
    expect(await readStudentConfirmationCode(answer(true, { code: "DK7M-4Q9P-X2HT-R8VN" }), "a1")).toEqual({ kind: "ok", code: "DK7M-4Q9P-X2HT-R8VN" });
  });
  it("gives null before the receipt is bound (K3)", async () => {
    expect(await readTeacherConfirmationCode(answer(true, { code: null }), "a1", "s1")).toEqual({ kind: "ok", code: null });
  });
  it("refuses a value outside the contract's shape (I, L, O, U, wrong length)", async () => {
    for (const bad of ["DK7M-4Q9P-X2HT-R8VI", "dk7m-4q9p-x2ht-r8vn", "DK7M4Q9PX2HTR8VN", "DK7M-4Q9P-X2HT", 7]) {
      expect(await readStudentConfirmationCode(answer(true, { code: bad }), "a1")).toEqual({ kind: "unavailable" });
    }
  });
  it("is unavailable on a refused or failed read, never a made-up code", async () => {
    expect(await readStudentConfirmationCode(answer(false, undefined), "a1")).toEqual({ kind: "unavailable" });
    expect(await readTeacherConfirmationCode((async () => { throw new Error("x"); }) as never, "a1", "s1")).toEqual({ kind: "unavailable" });
  });
  it("asks the route of the right side with the ids it was given", async () => {
    const seen: unknown[] = [];
    const call = (async (op: string, args: unknown) => { seen.push([op, args]); return { ok: true, status: 200, body: { code: null } }; }) as never;
    await readStudentConfirmationCode(call, "a1");
    await readTeacherConfirmationCode(call, "a1", "s1");
    expect(seen).toEqual([
      ["student.submission-confirmation-code.get", { params: { assignmentId: "a1" }, query: undefined, body: undefined }],
      ["teacher.submission-confirmation-code.get", { params: { assignmentId: "a1", studentId: "s1" }, query: undefined, body: undefined }],
    ]);
  });
});

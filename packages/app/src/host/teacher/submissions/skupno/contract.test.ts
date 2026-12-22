import { describe, expect, it, vi } from "vitest";

import { bodyOf, sendSkupno, type SkupnoCall, type SkupnoRequest } from "./contract";
import { stubCall } from "../../../shared/api-call-stub";

const S1 = "00000000-0000-4000-8000-000000000001";
const S2 = "00000000-0000-4000-8000-000000000002";
const A = "00000000-0000-4000-8000-0000000000aa";
const KEY = "00000000-0000-4000-8000-0000000000ff";
const SUBMISSION = "00000000-0000-4000-8000-0000000000d1";
const extend: SkupnoRequest = { op: "extend", assignmentId: A, requestKey: KEY, ids: [S1, S2], dueAt: "2026-12-20T22:59:00.000Z", reasonId: "justified" };
const publish: SkupnoRequest = { op: "publish", assignmentId: A, requestKey: KEY, ids: ["d1", "d2"],
  expectedSubmissionIds: [SUBMISSION, null] };
const ext = (studentId: string) => ({ id: "00000000-0000-4000-8000-0000000000e1", scope: "one", studentId, previousDueAt: "2026-12-01T10:00:00.000Z", dueAt: "2026-12-20T22:59:00.000Z", reasonId: "justified", createdBy: S1, createdAt: "2026-12-02T10:00:00.000Z" });
const answer = (body: unknown, status = 200): SkupnoCall => vi.fn(stubCall<SkupnoCall>(async () => ({ ok: true as const, status, body })));
const fail = (status: number, code = "x"): SkupnoCall => vi.fn(stubCall<SkupnoCall>(async () => ({ ok: false as const, status, code })));

describe("bodyOf", () => {
  it("sends the routes' bodies", () => {
    expect(bodyOf(extend)).toEqual({ scope: "some", requestKey: KEY, studentIds: [S1, S2], dueAt: extend.dueAt, reasonId: "justified" });
    expect(bodyOf(publish)).toEqual({ requestKey: KEY, documentIds: ["d1", "d2"], expectedSubmissionIds: [SUBMISSION, null] });
  });
  it("refuses a publication whose submissions do not match its documents one to one", () => {
    for (const expectedSubmissionIds of [[], [SUBMISSION], [SUBMISSION, null, null], [SUBMISSION, "x"]])
      expect(bodyOf({ ...publish, expectedSubmissionIds })).toBeNull();
  });
  it("refuses bad input: nobody, duplicates, too many, a bad key", () => {
    expect(bodyOf({ ...publish, ids: [], expectedSubmissionIds: [] })).toBeNull();
    expect(bodyOf({ ...publish, ids: ["d1", "d1"] })).toBeNull();
    expect(bodyOf({ ...publish, ids: Array.from({ length: 201 }, (_, i) => `d${i}`), expectedSubmissionIds: Array.from({ length: 201 }, () => null) })).toBeNull();
    expect(bodyOf({ ...publish, requestKey: "k" })).toBeNull();
    expect(bodyOf({ ...extend, ids: ["not-a-uuid"] })).toBeNull();
    expect(bodyOf({ ...extend, dueAt: "2026-12-20" })).toBeNull();
  });
});

describe("sendSkupno", () => {
  it("reads a full answer, in the order asked", async () => {
    const call = answer({ items: [
      { studentId: S1, outcome: "extended", extension: ext(S1), existingSubmissionsUnchanged: false },
      { studentId: S2, outcome: "skipped", reason: "not_later" },
    ] });
    expect(await sendSkupno(call, extend)).toEqual({ kind: "odgovor", items: [{ id: S1, outcome: "done" }, { id: S2, outcome: "skipped", reason: "not_later" }] });
    expect(call).toHaveBeenCalledWith("teacher.deadline-extension-some.post", { params: { assignmentId: A }, body: bodyOf(extend) });
  });

  it("is not a success when the answer misses, reorders or adds an id (B-6)", async () => {
    const one = { documentId: "d1", outcome: "published", published: 1 };
    const two = { documentId: "d2", outcome: "published", published: 1 };
    expect((await sendSkupno(answer({ items: [one] }), publish)).kind).toBe("nepoznato");
    expect((await sendSkupno(answer({ items: [two, one] }), publish)).kind).toBe("nepoznato");
    expect((await sendSkupno(answer({ items: [one, two] }, 201), publish)).kind).toBe("nepoznato");
    expect((await sendSkupno(answer({ items: [one, two, one] }), publish)).kind).toBe("nepoznato");
    expect((await sendSkupno(answer({ items: [one, { documentId: "d2", outcome: "published" }] }), publish)).kind).toBe("nepoznato");
    expect((await sendSkupno(answer({}), publish)).kind).toBe("nepoznato");
    expect((await sendSkupno(answer({ items: [one, two] }), publish)).kind).toBe("odgovor");
  });

  it("maps the failures; a refusal reads as not found", async () => {
    expect(await sendSkupno(fail(401), publish)).toEqual({ kind: "session-expired" });
    expect(await sendSkupno(fail(403), publish)).toEqual({ kind: "greska", code: "not_found" });
    expect(await sendSkupno(fail(404), publish)).toEqual({ kind: "greska", code: "not_found" });
    expect(await sendSkupno(fail(409), publish)).toEqual({ kind: "greska", code: "conflict" });
    expect(await sendSkupno(fail(422), publish)).toEqual({ kind: "greska", code: "invalid" });
    expect(await sendSkupno(fail(503), publish)).toEqual({ kind: "nepoznato" });
    expect(await sendSkupno(fail(408), publish)).toEqual({ kind: "nepoznato" });
    expect(await sendSkupno(vi.fn(async () => { throw new Error("down"); }), publish)).toEqual({ kind: "nepoznato" });
  });

  it("sends nothing for a request that cannot be sent", async () => {
    const call = answer({});
    expect(await sendSkupno(call, { ...publish, ids: [], expectedSubmissionIds: [] })).toEqual({ kind: "greska", code: "invalid" });
    expect(call).not.toHaveBeenCalled();
  });
});

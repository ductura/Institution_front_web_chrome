import { describe, expect, it, vi } from "vitest";

import { readPace } from "./read";

const A = "11111111-1111-4111-8111-111111111111";
const BODY = { scope: { wordMin: 1, wordMax: null }, dueAt: "2026-12-20T10:00:00.000Z", deadlineDay: "2026-12-20", today: "2026-12-13", wordsNow: 0, pace: { status: "reached" }, history: [] };

describe("readPace", () => {
  it("reads through the contract operation with the assignment id", async () => {
    const call = vi.fn().mockResolvedValue({ ok: true, status: 200, body: BODY });
    expect(await readPace(call as never, A)).toEqual({ kind: "ok", body: BODY });
    expect(call).toHaveBeenCalledWith("student.assignment-writing-pace.get", { params: { assignmentId: A }, query: undefined, body: undefined });
  });
  it.each([
    [{ ok: false, status: 401, code: "unauthorized" }, "signedOut"],
    [{ ok: false, status: 403, code: "forbidden" }, "forbidden"],
    [{ ok: false, status: 404, code: "not_found" }, "notFound"],
    [{ ok: false, status: 503, code: "unavailable" }, "unavailable"],
  ])("a refusal %j is %s, never an empty answer", async (answer, kind) => {
    expect((await readPace(vi.fn().mockResolvedValue(answer) as never, A)).kind).toBe(kind);
  });
  it("a thrown error is unavailable", async () => {
    expect((await readPace(vi.fn().mockRejectedValue(new Error("x")) as never, A)).kind).toBe("unavailable");
  });
});

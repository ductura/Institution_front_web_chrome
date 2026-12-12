import { describe, expect, it, vi } from "vitest";

import { readSyllabus, type SyllabusCall } from "./port";

// Every id and text below is invented.
const C = "00000000-0000-4000-8000-0000000000c1";
const DOC = { summary: "Uvod u temu.", outcomes: ["Objasniti pojmove."], units: [{ title: "Uvod", week: 1, hours: 2, description: null }], gradingNote: null, source: "teacher", enteredByRole: "holder", enteredAt: "2026-12-01T10:00:00.000Z" };
const call = (reply: unknown): SyllabusCall => vi.fn(async () => reply as never);

describe("readSyllabus", () => {
  it("reads this course through the contract's operation", async () => {
    const c = call({ ok: true, body: { courseId: C, syllabus: DOC } });
    const r = await readSyllabus(C, c);
    expect(c).toHaveBeenCalledWith("student.course-syllabus.get", { params: { courseId: C }, query: undefined, body: undefined });
    expect(r.kind).toBe("ready");
  });
  it("syllabus null is 'none', not a failure", async () => {
    expect(await readSyllabus(C, call({ ok: true, body: { courseId: C, syllabus: null } }))).toEqual({ kind: "none" });
  });
  it("an answer for another course is not shown", async () => {
    expect(await readSyllabus(C, call({ ok: true, body: { courseId: "00000000-0000-4000-8000-0000000000c2", syllabus: DOC } }))).toEqual({ kind: "unavailable" });
  });
  it("an answer off the contract is unavailable, never empty", async () => {
    for (const bad of [{ courseId: C, syllabus: { ...DOC, source: "x" } }, { courseId: C, syllabus: { ...DOC, units: [{ title: "" }] } }, { courseId: C, syllabus: { ...DOC, outcomes: "a" } }, null, {}])
      expect(await readSyllabus(C, call({ ok: true, body: bad }))).toEqual({ kind: "unavailable" });
  });
  it("maps 401, 403, 404, other statuses and a throw", async () => {
    const k = async (reply: unknown) => (await readSyllabus(C, call(reply))).kind;
    expect(await k({ ok: false, status: 401 })).toBe("signedOut");
    expect(await k({ ok: false, status: 400, code: "session_expired" })).toBe("signedOut");
    expect(await k({ ok: false, status: 403 })).toBe("forbidden");
    expect(await k({ ok: false, status: 404 })).toBe("missing");
    expect(await k({ ok: false, status: 500 })).toBe("unavailable");
    expect((await readSyllabus(C, vi.fn(async () => { throw new Error("x"); }))).kind).toBe("unavailable");
  });
});

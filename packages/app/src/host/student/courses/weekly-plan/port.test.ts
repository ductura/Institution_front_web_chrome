import { describe, expect, it, vi } from "vitest";

import type { WeeklyPlan } from "./model";
import { addMaterial, isPlanOf, readPlan, removeMaterial, saveWeek, type PlanCall } from "./port";
import { stubCall } from "../../../shared/api-call-stub";

// Every id and word below is invented.
const C = "00000000-0000-4000-8000-0000000000c1";
const OTHER = "00000000-0000-4000-8000-0000000000c2";
const M = "00000000-0000-4000-8000-0000000000d1";
const material = { materialId: M, kind: "literature" as const, title: "Skripta", fileName: null, mediaType: null, byteSize: null, url: "https://primjer.hr/a", addedAt: "2026-12-01T10:00:00.000Z" };
const week = (n: number, materials = [material]) => ({ weekNumber: n, title: null, startsOn: null, note: null, materials, assignments: [] });
const plan = (weeks = [week(1)], courseId = C): WeeklyPlan => ({ courseId, weeks });
const ok = (body: unknown): PlanCall => vi.fn(async () => ({ ok: true, body }) as never);
const fail = (status: number, code?: string): PlanCall => stubCall<PlanCall>(vi.fn(async () => ({ ok: false as const, status, code: code ?? "" })));

describe("readPlan", () => {
  it("reads the student's and the teacher's plan through their own operations", async () => {
    const call = ok(plan());
    expect(await readPlan("student", C, call)).toEqual({ kind: "ready", plan: plan() });
    expect(call).toHaveBeenCalledWith("student.course-weekly-plan.get", { params: { courseId: C }, query: undefined, body: undefined });
    await readPlan("teacher", C, call);
    expect(call).toHaveBeenLastCalledWith("teacher.course-weekly-plan.get", expect.anything());
  });
  it("keeps a plan without weeks as ready (empty), not as a failure", async () => {
    expect(await readPlan("student", C, ok(plan([])))).toEqual({ kind: "ready", plan: plan([]) });
  });
  it("answers each failure with its own state and never with an empty plan", async () => {
    expect(await readPlan("student", C, fail(401))).toEqual({ kind: "signedOut" });
    expect(await readPlan("student", C, fail(401, "session_expired"))).toEqual({ kind: "signedOut" });
    expect(await readPlan("student", C, fail(403))).toEqual({ kind: "forbidden" });
    expect(await readPlan("student", C, fail(404))).toEqual({ kind: "missing" });
    expect(await readPlan("student", C, fail(503))).toEqual({ kind: "unavailable" });
    expect(await readPlan("student", C, fail(0, "client_rejected"))).toEqual({ kind: "unavailable" });
    expect(await readPlan("student", C, vi.fn(async () => { throw new Error("x"); }))).toEqual({ kind: "unavailable" });
  });
  it("does not trust the plan of another course or a malformed answer", async () => {
    expect(await readPlan("student", C, ok(plan([week(1)], OTHER)))).toEqual({ kind: "unavailable" });
    expect(await readPlan("student", C, ok({ courseId: C }))).toEqual({ kind: "unavailable" });
    expect(await readPlan("student", C, ok(plan([week(1), week(1)])))).toEqual({ kind: "unavailable" });
    expect(isPlanOf(C, null)).toBe(false);
  });
});

describe("writes", () => {
  const body = { title: "Uvod", startsOn: null, note: null, assignmentIds: [] };
  it("saves a week only when the answer holds it, and sends the number as a path part", async () => {
    const call = ok(plan([week(2)]));
    expect(await saveWeek(C, 2, body, call)).toEqual({ kind: "saved", plan: plan([week(2)]) });
    expect(call).toHaveBeenCalledWith("teacher.course-week.put", { params: { courseId: C, weekNumber: "2" }, query: undefined, body });
    expect(await saveWeek(C, 5, body, call)).toEqual({ kind: "unconfirmed" });
  });
  it("maps refusals: 403, 404, 422, a lost answer", async () => {
    expect(await saveWeek(C, 2, body, fail(403))).toEqual({ kind: "forbidden" });
    expect(await saveWeek(C, 2, body, fail(404))).toEqual({ kind: "missing" });
    expect(await saveWeek(C, 2, body, fail(422))).toEqual({ kind: "invalid" });
    expect(await saveWeek(C, 2, body, fail(413))).toEqual({ kind: "invalid" });
    expect(await saveWeek(C, 2, body, fail(429))).toEqual({ kind: "invalid" });
    expect(await saveWeek(C, 2, body, fail(408))).toEqual({ kind: "unconfirmed" });
    expect(await saveWeek(C, 2, body, vi.fn(async () => { throw new Error("x"); }))).toEqual({ kind: "unconfirmed" });
  });
  it("adds a material only when it is in the answer", async () => {
    const up = { kind: "literature" as const, title: "Skripta", fileName: null, fileBase64: null, url: "https://primjer.hr/a" };
    expect(await addMaterial(C, 1, up, ok(plan()))).toMatchObject({ kind: "saved" });
    expect(await addMaterial(C, 1, up, ok(plan([week(1, [])])))).toEqual({ kind: "unconfirmed" });
    // The answer above did not show the material, so a 422 of the same content does not settle what became of it.
    expect(await addMaterial(C, 1, up, fail(422))).toEqual({ kind: "unconfirmed" });
    expect(await addMaterial(C, 1, { ...up, title: "Druga skripta" }, fail(422))).toEqual({ kind: "invalid" });
  });
  it("repeats a material with the same key until the outcome is known, and never calls a refusal of a first attempt unknown", async () => {
    const up = { kind: "literature" as const, title: "Ponovljena skripta", fileName: null, fileBase64: null, url: "https://primjer.hr/p" };
    const keys: string[] = [];
    const answers = (reply: () => unknown): PlanCall => vi.fn(async (_id: string, input: { body: { requestKey: string } }) => { keys.push(input.body.requestKey); return reply(); }) as unknown as PlanCall;
    const status = (n: number) => answers(() => ({ ok: false, status: n, code: "" }));
    expect(await addMaterial(C, 3, up, answers(() => { throw new Error("x"); }))).toEqual({ kind: "unconfirmed" });
    expect(await addMaterial(C, 3, up, status(503))).toEqual({ kind: "unconfirmed" });
    // The 409 came after a lost answer, so it does not say that nothing was added.
    expect(await addMaterial(C, 3, up, status(409))).toEqual({ kind: "unconfirmed" });
    expect(await addMaterial(C, 3, up, status(422))).toEqual({ kind: "invalid" });
    expect(await addMaterial(C, 3, up, status(429))).toEqual({ kind: "invalid" });
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(keys.slice(0, 3)).size).toBe(1);
    expect(new Set(keys.slice(2)).size).toBe(3);
  });
  it("after a lost answer every refusal but a sign-out stays unconfirmed", async () => {
    let n = 0;
    for (const [refusal, kind] of [[429, "unconfirmed"], [403, "unconfirmed"], [404, "unconfirmed"], [401, "signedOut"]] as const) {
      const up = { kind: "literature" as const, title: `Skripta ${n++}`, fileName: null, fileBase64: null, url: "https://primjer.hr/r" };
      expect(await addMaterial(C, 4, up, fail(503))).toEqual({ kind: "unconfirmed" });
      expect(await addMaterial(C, 4, up, fail(refusal))).toEqual({ kind });
    }
  });
  it("removes a material only when it is gone from the answer", async () => {
    const call = ok(plan([week(1, [])]));
    expect(await removeMaterial(C, M, call)).toMatchObject({ kind: "saved" });
    expect(call).toHaveBeenCalledWith("teacher.course-week-materials.delete", { params: { courseId: C, materialId: M }, query: undefined, body: undefined });
    expect(await removeMaterial(C, M, ok(plan()))).toEqual({ kind: "unconfirmed" });
    expect(await removeMaterial(C, M, fail(404))).toEqual({ kind: "missing" });
  });
});

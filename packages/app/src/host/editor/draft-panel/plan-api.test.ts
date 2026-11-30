// F4-PM2-R15: the plan over the generated client; every refusal is told apart. Invented data only.
import { describe, expect, it, vi } from "vitest";

import { EMPTY_PLAN } from "./draft-model";
import { createPlanApi, PLAN_CALL_DEADLINE_MS } from "./plan-api";

const fake = (answer: unknown) => vi.fn(async () => answer) as never;

describe("createPlanApi", () => {
  it("reads a plan, and tells 401 from every other refusal and from a throw", async () => {
    expect(await createPlanApi(fake({ ok: true, status: 200, body: { question: "q", purposes: [], terms: [], updatedAt: null } })).read("d")).toEqual({ kind: "ready", plan: { ...EMPTY_PLAN, question: "q" } });
    expect(await createPlanApi(fake({ ok: false, status: 401 })).read("d")).toEqual({ kind: "signedOut" });
    expect(await createPlanApi(fake({ ok: false, status: 404 })).read("d")).toEqual({ kind: "unavailable" });
    expect(await createPlanApi(vi.fn(async () => { throw new Error("net"); }) as never).read("d")).toEqual({ kind: "unavailable" });
  });
  it("writes the cleaned body and reports 401, 400 and a throw as not saved", async () => {
    const call = fake({ ok: true, status: 200, body: {} });
    expect(await createPlanApi(call).write("d", { ...EMPTY_PLAN, question: "  q  " }, undefined)).toBe("saved");
    expect((call as unknown as ReturnType<typeof vi.fn>).mock.calls[0]).toEqual(["work.plan.put", { params: { documentId: "d" }, query: undefined, body: { question: "q", purposes: [], terms: [] } }]);
    expect(await createPlanApi(fake({ ok: false, status: 401 })).write("d", EMPTY_PLAN, undefined)).toBe("signedOut");
    expect(await createPlanApi(fake({ ok: false, status: 400 })).write("d", EMPTY_PLAN, undefined)).toBe("unavailable");
    expect(await createPlanApi(vi.fn(async () => { throw new Error("net"); }) as never).write("d", EMPTY_PLAN, undefined)).toBe("unavailable");
  });
  it("a call that never answers is unavailable after the deadline, so the lock the tabs share is let go", async () => {
    vi.useFakeTimers();
    try {
      const never = vi.fn(() => new Promise(() => {})) as never;
      const read = createPlanApi(never).read("d");
      const write = createPlanApi(never).write("d", EMPTY_PLAN, undefined);
      await vi.advanceTimersByTimeAsync(PLAN_CALL_DEADLINE_MS);
      expect(await read).toEqual({ kind: "unavailable" });
      expect(await write).toBe("unavailable");
    } finally {
      vi.useRealTimers();
    }
  });
});

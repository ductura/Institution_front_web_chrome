// @vitest-environment jsdom
// F4-PM2-R15: the plan over the generated client; every refusal is told apart, and a call past its deadline or after
// the session ended is aborted, not only given up. Invented data only.
import { afterEach, describe, expect, it, vi } from "vitest";

import { EMPTY_PLAN } from "./draft-model";
import { createPlanApi, PLAN_CALL_DEADLINE_MS, type Connect } from "./plan-api";

const fake = (answer: unknown) => {
  const call = vi.fn(async () => answer);
  return { call, connect: (() => call) as unknown as Connect };
};
const connectOf = (answer: unknown) => fake(answer).connect;
// A call that answers only when its signal aborts (as fetch does), remembering the signal it was given.
function hanging() {
  const signals: AbortSignal[] = [];
  const connect = ((signal: AbortSignal) => vi.fn(() => {
    signals.push(signal);
    return new Promise((_, reject) => { signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))); });
  })) as unknown as Connect;
  return { signals, connect };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("createPlanApi", () => {
  it("reads a plan, and tells 401 from every other refusal and from a throw", async () => {
    expect(await createPlanApi(connectOf({ ok: true, status: 200, body: { question: "q", purposes: [], terms: [], updatedAt: null } })).read("d")).toEqual({ kind: "ready", plan: { ...EMPTY_PLAN, question: "q" } });
    expect(await createPlanApi(connectOf({ ok: false, status: 401 })).read("d")).toEqual({ kind: "signedOut" });
    expect(await createPlanApi(connectOf({ ok: false, status: 404 })).read("d")).toEqual({ kind: "unavailable" });
    expect(await createPlanApi((() => vi.fn(async () => { throw new Error("net"); })) as unknown as Connect).read("d")).toEqual({ kind: "unavailable" });
  });
  it("writes the cleaned body and reports 401, 400 and a throw as not saved", async () => {
    const { call, connect } = fake({ ok: true, status: 200, body: {} });
    expect(await createPlanApi(connect).write("d", { ...EMPTY_PLAN, question: "  q  " }, undefined)).toBe("saved");
    expect(call.mock.calls[0]).toEqual(["work.plan.put", { params: { documentId: "d" }, query: undefined, body: { question: "q", purposes: [], terms: [] } }]);
    expect(await createPlanApi(connectOf({ ok: false, status: 401 })).write("d", EMPTY_PLAN, undefined)).toBe("signedOut");
    expect(await createPlanApi(connectOf({ ok: false, status: 400 })).write("d", EMPTY_PLAN, undefined)).toBe("unavailable");
    expect(await createPlanApi((() => vi.fn(async () => { throw new Error("net"); })) as unknown as Connect).write("d", EMPTY_PLAN, undefined)).toBe("unavailable");
  });
  it("a call that never answers is unavailable after the deadline, so the lock the tabs share is let go", async () => {
    vi.useFakeTimers();
    const never = (() => vi.fn(() => new Promise(() => {}))) as unknown as Connect;
    const read = createPlanApi(never).read("d");
    const write = createPlanApi(never).write("d", EMPTY_PLAN, undefined);
    await vi.advanceTimersByTimeAsync(PLAN_CALL_DEADLINE_MS);
    expect(await read).toEqual({ kind: "unavailable" });
    expect(await write).toBe("unavailable");
  });
  it("a PUT past the deadline is aborted, so it cannot reach the server later and overwrite a newer save (P2 plan-api.ts:25)", async () => {
    vi.useFakeTimers();
    const { signals, connect } = hanging();
    const write = createPlanApi(connect).write("d", { ...EMPTY_PLAN, question: "staro" }, undefined);
    await vi.advanceTimersByTimeAsync(PLAN_CALL_DEADLINE_MS - 1);
    expect(signals[0]!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0]!.aborted).toBe(true);
    expect(await write).toBe("unavailable");
  });
  it("the browser's request carries that signal: fetch is aborted at the deadline", async () => {
    vi.useFakeTimers();
    const inits: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn((_input: unknown, init: RequestInit) => {
      inits.push(init);
      return new Promise((_, reject) => { init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))); });
    }));
    const write = createPlanApi().write("00000000-0000-4000-8000-000000000001", { ...EMPTY_PLAN, question: "izmišljeno" }, undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(inits).toHaveLength(1);
    expect(inits[0]!.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(PLAN_CALL_DEADLINE_MS);
    expect(inits[0]!.signal?.aborted).toBe(true);
    expect(await write).toBe("unavailable");
  });
  it("an ended session aborts the call on its way and never starts a new one", async () => {
    const { signals, connect } = hanging();
    const stop = new AbortController();
    const read = createPlanApi(connect).read("d", stop.signal);
    await Promise.resolve();
    stop.abort();
    expect(signals[0]!.aborted).toBe(true);
    expect(await read).toEqual({ kind: "unavailable" });
    expect(await createPlanApi(connect).write("d", EMPTY_PLAN, undefined, stop.signal)).toBe("unavailable");
    expect(signals).toHaveLength(1);
  });
});

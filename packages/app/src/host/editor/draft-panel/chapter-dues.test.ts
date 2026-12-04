// ED-CIJELI B103: chapter deadlines through the plan state. Invented ids and days only.
import { describe, expect, it, vi } from "vitest";

import { createDuesApi } from "./chapter-dues";
import { dueDayHr, duesBody, duesFromServer, EMPTY_PLAN, validDueDay } from "./draft-model";
import { createPlanApi, type PlanApi, type PlanRead, type PlanWrite } from "./plan-api";
import { createWriteQueue } from "./plan-writes";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const queue = createWriteQueue(() => null);
const ready = (stateVersion: string, dues?: Record<string, string>): PlanRead =>
  ({ kind: "ready", stateVersion, lastClearedVersion: "0", plan: EMPTY_PLAN, ...(dues === undefined ? {} : { dues }) });

describe("days", () => {
  it("accepts only real calendar days of 2000 to 2099", () => {
    for (const ok of ["2026-12-04", "2028-02-29", "2000-01-01", "2099-12-31"]) expect(validDueDay(ok)).toBe(true);
    for (const bad of ["2027-02-29", "1999-12-31", "2100-01-01", "2026-13-01", "2026-00-10", "2026-12-32", "2026-1-1", "2026-12-04\n", "", null, 5]) expect(validDueDay(bad)).toBe(false);
  });
  it("writes a day as the interface does, without a time zone", () => {
    expect(dueDayHr("2026-12-04")).toBe("4. 12. 2026.");
    expect(dueDayHr("2026-01-31")).toBe("31. 1. 2026.");
  });
  it("takes valid entries from an answer and drops the rest", () => {
    expect(duesFromServer([{ nodeId: A, dueOn: "2026-12-04" }, { nodeId: B, dueOn: "nope" }, null])).toEqual({ [A]: "2026-12-04" });
    expect(duesFromServer(undefined)).toEqual({});
    expect(duesBody({ [A]: "2026-12-04", "not-an-id": "2026-12-04", [B]: "bad" })).toEqual([{ nodeId: A, dueOn: "2026-12-04" }]);
  });
});

describe("plan api and dues", () => {
  const call = (body: unknown) => {
    const seen: { id: string; input: { body?: Record<string, unknown> } }[] = [];
    const connect = () => (async (id: string, input: { body?: Record<string, unknown> }) => {
      seen.push({ id, input });
      return { ok: true, status: 200, body };
    }) as never;
    return { seen, api: createPlanApi(connect) };
  };

  it("returns the deadlines of the answer, and none when the answer carries none", async () => {
    const withDues = await call({ stateVersion: "3", lastClearedVersion: "0", question: null, purposes: [], terms: [], dues: [{ nodeId: A, dueOn: "2026-12-04" }] }).api.read("d");
    expect(withDues).toMatchObject({ kind: "ready", dues: { [A]: "2026-12-04" } });
    const without = await call({ stateVersion: "3", lastClearedVersion: "0", question: null, purposes: [], terms: [] }).api.read("d");
    expect(without).not.toHaveProperty("dues");
  });

  it("sends dues only when given", async () => {
    const answer = { stateVersion: "4", lastClearedVersion: "0", question: null, purposes: [], terms: [] };
    const plain = call(answer);
    await plain.api.write("d", EMPTY_PLAN, "3");
    expect(plain.seen[0]!.input.body).not.toHaveProperty("dues");
    const changed = call(answer);
    await changed.api.write("d", EMPTY_PLAN, "3", undefined, undefined, { [A]: "2026-12-04" });
    expect(changed.seen[0]!.input.body).toMatchObject({ expectedStateVersion: "3", dues: [{ nodeId: A, dueOn: "2026-12-04" }] });
    const cleared = call(answer);
    await cleared.api.write("d", EMPTY_PLAN, "3", undefined, undefined, {});
    expect(cleared.seen[0]!.input.body).toMatchObject({ dues: [] });
  });

  function fakePlan(reads: PlanRead[], writes: PlanWrite[]) {
    const write = vi.fn<PlanApi["write"]>(async () => writes.shift()!);
    const read = vi.fn<PlanApi["read"]>(async () => reads.shift()!);
    return { api: { read, write } as PlanApi, write, read };
  }

  it("sets one chapter's day and keeps the others", async () => {
    const plan = fakePlan([ready("5", { [B]: "2026-12-10" })], [{ kind: "saved", stateVersion: "6", lastClearedVersion: "0", plan: EMPTY_PLAN, dues: { [A]: "2026-12-04", [B]: "2026-12-10" } }]);
    const done = await createDuesApi(plan.api, queue).set("d", A, "2026-12-04");
    expect(done).toEqual({ kind: "saved", dues: { [A]: "2026-12-04", [B]: "2026-12-10" } });
    expect(plan.write).toHaveBeenCalledWith("d", EMPTY_PLAN, "5", undefined, undefined, { [B]: "2026-12-10", [A]: "2026-12-04" });
  });

  it("clears one chapter's day, and clearing the last sends an empty list", async () => {
    const plan = fakePlan([ready("5", { [A]: "2026-12-04" })], [{ kind: "saved", stateVersion: "6", lastClearedVersion: "0", plan: EMPTY_PLAN, dues: {} }]);
    expect(await createDuesApi(plan.api, queue).set("d", A, null)).toEqual({ kind: "saved", dues: {} });
    expect(plan.write.mock.calls[0]![5]).toEqual({});
  });

  it("writes nothing when the day is already what was asked", async () => {
    const plan = fakePlan([ready("5", { [A]: "2026-12-04" })], []);
    expect(await createDuesApi(plan.api, queue).set("d", A, "2026-12-04")).toEqual({ kind: "saved", dues: { [A]: "2026-12-04" } });
    expect(plan.write).not.toHaveBeenCalled();
  });

  it("reads again once after a conflict, then gives up as a conflict", async () => {
    const again = fakePlan([ready("5"), ready("6", { [B]: "2026-12-10" })], [{ kind: "conflict" }, { kind: "saved", stateVersion: "7", lastClearedVersion: "0", plan: EMPTY_PLAN, dues: { [A]: "2026-12-04", [B]: "2026-12-10" } }]);
    expect((await createDuesApi(again.api, queue).set("d", A, "2026-12-04")).kind).toBe("saved");
    expect(again.write.mock.calls[1]![2]).toBe("6");
    const twice = fakePlan([ready("5"), ready("6")], [{ kind: "conflict" }, { kind: "conflict" }]);
    expect(await createDuesApi(twice.api, queue).set("d", A, "2026-12-04")).toEqual({ kind: "conflict" });
  });

  it("passes on an uncertain write and refuses a day that is not real", async () => {
    const plan = fakePlan([ready("5")], [{ kind: "uncertain" }]);
    expect(await createDuesApi(plan.api, queue).set("d", A, "2026-12-04")).toEqual({ kind: "uncertain" });
    expect(await createDuesApi(plan.api, queue).set("d", A, "2026-02-30")).toEqual({ kind: "unavailable" });
    expect(await createDuesApi(fakePlan([{ kind: "signedOut" }], []).api, queue).set("d", A, null)).toEqual({ kind: "signedOut" });
  });
});

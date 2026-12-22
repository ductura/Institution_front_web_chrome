import { describe, expect, it, vi } from "vitest";

import { readMilestones, saveDue, type Call } from "./port";

const ID = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const bad = (status: number) => ({ ok: false, status, code: "x" });
const client = (table: Record<string, () => unknown>) =>
  vi.fn(async (id: string) => table[id]!()) as unknown as Call & ReturnType<typeof vi.fn>;
const work = () => ok({ documentId: "d1", assignmentId: "a1" });
const listing = () => ok({ milestones: [{ id: ID, title: "Nacrt", description: "", dueAt: null, state: "open" }] });

describe("readMilestones", () => {
  it("reads the work, then its milestones, by this document", async () => {
    const call = client({ "teacher.work.get": work, "work.milestones.get": listing });
    expect(await readMilestones(call, "d1")).toEqual({ kind: "ready", milestones: [{ id: ID, title: "Nacrt", description: "", dueAt: null }] });
    expect(call.mock.calls.map((c) => c[0])).toEqual(["teacher.work.get", "work.milestones.get"]);
    expect(call.mock.calls[1]![1]).toMatchObject({ params: { documentId: "d1" } });
  });
  it("a work that is not a course work (404) is none, and its milestones are never read", async () => {
    const call = client({ "teacher.work.get": () => bad(404), "work.milestones.get": listing });
    expect(await readMilestones(call, "d1")).toEqual({ kind: "none" });
    expect(call.mock.calls.map((c) => c[0])).toEqual(["teacher.work.get"]);
  });
  it("a read error is unavailable, never an empty list; 401 is signedOut", async () => {
    expect(await readMilestones(client({ "teacher.work.get": work, "work.milestones.get": () => bad(503) }), "d1")).toEqual({ kind: "unavailable" });
    expect(await readMilestones(client({ "teacher.work.get": () => bad(401) }), "d1")).toEqual({ kind: "signedOut" });
    expect(await readMilestones(client({ "teacher.work.get": () => { throw new Error("net"); } }), "d1")).toEqual({ kind: "unavailable" });
  });
  it("an answer for another document is unavailable", async () => {
    const call = client({ "teacher.work.get": () => ok({ documentId: "tuđi", assignmentId: "a1" }) });
    expect(await readMilestones(call, "d1")).toEqual({ kind: "unavailable" });
  });
});

describe("saveDue", () => {
  const changed = (id = ID) => ok({ id, title: "Nacrt", description: "", dueAt: "2026-12-20T22:59:00.000Z", state: "open" });
  it("sends dueAt for this work and milestone", async () => {
    const call = client({ "work.milestones.patch": () => changed() });
    const r = await saveDue(call, "d1", ID, "2026-12-20T22:59:00.000Z");
    expect(r).toMatchObject({ kind: "saved", milestone: { id: ID, dueAt: "2026-12-20T22:59:00.000Z" } });
    expect(call.mock.calls[0]![0]).toBe("work.milestones.patch");
  });
  it("an answer naming another milestone leaves the outcome unconfirmed", async () => {
    const r = await saveDue(client({ "work.milestones.patch": () => changed("11111111-1111-4111-8111-111111111111") }), "d1", ID, "2026-12-20T22:59:00.000Z");
    expect(r).toEqual({ kind: "unconfirmed" });
  });
  it.each([[401, "signedOut"], [403, "forbidden"], [404, "gone"], [409, "conflict"], [422, "invalid"], [503, "unconfirmed"], [0, "unconfirmed"], [429, "failed"]])("status %i is %s", async (status, kind) => {
    expect(await saveDue(client({ "work.milestones.patch": () => bad(status) }), "d1", ID, "2026-12-20T22:59:00.000Z")).toEqual({ kind });
  });
});

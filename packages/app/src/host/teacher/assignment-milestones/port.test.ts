import { describe, expect, it, vi } from "vitest";

import { readMilestones, writeMilestones, type Call } from "./port";

const A = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const M = "7f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const bad = (status: number, code = "x") => ({ ok: false, status, code });
const client = (answer: () => unknown) => vi.fn(async () => answer()) as unknown as Call & ReturnType<typeof vi.fn>;
const list = { milestones: [{ id: M, title: "Nacrt", description: "Opis", dueAt: "2026-11-10T09:30:00.000Z" }] };

describe("readMilestones", () => {
  it("reads this assignment's list through the shared client", async () => {
    const call = client(() => ok(list));
    expect(await readMilestones(call, A)).toEqual({ kind: "ready", milestones: list.milestones });
    expect(call.mock.calls[0]).toEqual(["teacher.assignment-milestones.get", { params: { assignmentId: A }, query: undefined, body: undefined }]);
  });
  it("404 (a mentoring assignment) is none; 401 signedOut; any other failure or a throw is unavailable, never empty", async () => {
    expect(await readMilestones(client(() => bad(404)), A)).toEqual({ kind: "none" });
    expect(await readMilestones(client(() => bad(401)), A)).toEqual({ kind: "signedOut" });
    expect(await readMilestones(client(() => bad(503)), A)).toEqual({ kind: "unavailable" });
    expect(await readMilestones(client(() => { throw new Error("net"); }), A)).toEqual({ kind: "unavailable" });
  });
});

describe("writeMilestones", () => {
  const body = [{ title: "Nacrt", description: "", dueAt: "2026-11-10T09:30:00.000Z" }];
  it("sends the whole list and takes the list the server answers", async () => {
    const call = client(() => ok(list));
    expect(await writeMilestones(call, A, body)).toEqual({ kind: "saved", milestones: list.milestones });
    expect(call.mock.calls[0]).toEqual(["teacher.assignment-milestones.put", { params: { assignmentId: A }, query: undefined, body: { milestones: body } }]);
  });
  it.each([[401, "signedOut"], [404, "gone"], [409, "conflict"], [503, "unconfirmed"], [0, "unconfirmed"], [415, "failed"], [429, "failed"]])("status %i is %s", async (status, kind) => {
    expect(await writeMilestones(client(() => bad(status)), A, body)).toEqual({ kind });
  });
  it("422 carries the server's reason", async () => {
    expect(await writeMilestones(client(() => bad(422, "invalid_input")), A, body)).toEqual({ kind: "invalid", code: "invalid_input" });
  });
  it("a throw leaves the outcome unconfirmed", async () => {
    expect(await writeMilestones(client(() => { throw new Error("net"); }), A, body)).toEqual({ kind: "unconfirmed" });
  });
});

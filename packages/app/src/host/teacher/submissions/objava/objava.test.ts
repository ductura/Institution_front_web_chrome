// NF-N-OBRAZ-WEB: contract, model and port of "Objavi pripremljeno". Invented ids only.
import { describe, expect, it, vi } from "vitest";

import { OBJAVA_MAX, publishPrepared, type ObjavaCall } from "./contract";
import { objavaMessages } from "./messages.hr";
import { failureText, planOf, stateOf } from "./model";
import { objavaPort } from "./port";

const ok = (body: unknown, status = 200) => ({ ok: true as const, status, body });
const at = "2026-12-13T10:00:00.000Z";
const callOf = (publications: (ids: string[]) => unknown, version = 2) => vi.fn(async (id: string, input: { body?: unknown }) => {
  if (id === "teacher.assignment-rubric.get") return ok({ version, criteria: [] });
  const ids = (input.body as { works: { documentId: string }[] }).works.map((w) => w.documentId);
  return publications(ids) as ReturnType<ObjavaCall> extends Promise<infer R> ? R : never;
}) as unknown as ObjavaCall & ReturnType<typeof vi.fn>;
const answer = (ids: string[]) => ok({ publications: ids.map((documentId) => ({ documentId, created: true, publication: { id: "p", rubricVersion: 2, selectedLevels: [], feedback: null, replaces: null, publishedAt: at } })) });

describe("publishPrepared", () => {
  it("sends the rubric version and null feedback per work; the dates come from the answer", async () => {
    const call = callOf(answer);
    const out = await publishPrepared(call, "a1", ["w1", "w2"]);
    expect(out).toEqual({ kind: "odgovor", published: new Map([["w1", at], ["w2", at]]) });
    expect(call.mock.calls[1]![1]).toMatchObject({ params: { assignmentId: "a1" }, body: { rubricVersion: 2, works: [{ documentId: "w1", feedback: null }, { documentId: "w2", feedback: null }] } });
  });
  it("an answer that does not name every work in order proves nothing", async () => {
    expect((await publishPrepared(callOf((ids) => answer(ids.slice(1))), "a1", ["w1", "w2"])).kind).toBe("nepoznato");
    expect((await publishPrepared(callOf((ids) => answer([...ids].reverse())), "a1", ["w1", "w2"])).kind).toBe("nepoznato");
    expect((await publishPrepared(callOf(() => ok({ publications: [{ documentId: "w1", created: true, publication: { publishedAt: "x" } }] })), "a1", ["w1"])).kind).toBe("nepoznato");
  });
  it("the default rubric (version 0) is published against, not refused", async () => {
    const call = callOf(answer, 0);
    expect((await publishPrepared(call, "a1", ["w1"])).kind).toBe("odgovor");
    expect(call.mock.calls[1]![1]).toMatchObject({ body: { rubricVersion: 0, works: [{ documentId: "w1", feedback: null }] } });
  });
  it("bad input and refusals are told apart; a foreign assignment reads as not found", async () => {
    expect((await publishPrepared(callOf(answer), "a1", [])).kind).toBe("greska");
    expect((await publishPrepared(callOf(answer), "a1", ["w1", "w1"])).kind).toBe("greska");
    expect((await publishPrepared(callOf(answer), "a1", Array.from({ length: OBJAVA_MAX + 1 }, (_, i) => `w${i}`))).kind).toBe("greska");
    const refuse = (status: number) => publishPrepared(callOf(() => ({ ok: false, status, code: "x" })), "a1", ["w1"]);
    expect(await refuse(401)).toEqual({ kind: "session-expired" });
    expect(await refuse(403)).toEqual({ kind: "greska", code: "not_found" });
    expect(await refuse(409)).toEqual({ kind: "greska", code: "conflict" });
    expect(await refuse(422)).toEqual({ kind: "greska", code: "invalid" });
    expect(await refuse(503)).toEqual({ kind: "nepoznato" });
  });
  it("the port tells the page once when the session ended", async () => {
    const onExpired = vi.fn();
    const port = objavaPort(vi.fn(async () => ({ ok: false as const, status: 401, code: "unauthorized" })) as unknown as ObjavaCall, onExpired);
    expect((await port.publish("a1", ["w1"])).kind).toBe("session-expired");
    expect(onExpired).toHaveBeenCalledTimes(1);
  });
});

describe("model", () => {
  it("plans alphabetically and leaves out people without a work", () => {
    const plan = planOf([{ name: "Šime Novak", documentId: "w2" }, { name: "Ana Kovač", documentId: "w1" }, { name: "Bez Rada", documentId: null }]);
    expect(plan.sent.map((p) => p.name)).toEqual(["Ana Kovač", "Šime Novak"]);
    expect(plan.left).toBe(1);
  });
  it("the state is a date only when the server confirmed it", () => {
    expect(stateOf(new Map(), "w1")).toBe(objavaMessages.stateUnknown);
    expect(stateOf(new Map(), null)).toBe(objavaMessages.stateUnknown);
    expect(stateOf(new Map([["w1", at]]), "w1")).toMatch(/^Objavljeno 13\.\s*prosinca\s*2026/);
    expect(stateOf(new Map([["w1", "kvar"]]), "w1")).toBe(objavaMessages.publishedNoDate);
  });
  it("failure texts exist for every outcome and name no grade or ranking", () => {
    expect(failureText({ kind: "nepoznato" })).toContain("možda nije provedena");
    expect(JSON.stringify(objavaMessages)).not.toMatch(/ocjen|poredak|sumnji|bod/i);
  });
});

// NF-N-OBRAZ-WEB: contract, model and port of "Objavi pripremljeno". Invented ids only.
import { describe, expect, it, vi } from "vitest";

import { OBJAVA_MAX, publishPrepared, type ObjavaCall } from "./contract";
import { objavaMessages } from "./messages.hr";
import { changedSince, failureText, planOf, remember, stateOf } from "./model";
import { objavaPort, type ObjavaTransport } from "./port";

const ok = (body: unknown, status = 200) => ({ ok: true as const, status, body });
const at = "2026-12-13T10:00:00.000Z";
const callOf = (publications: (ids: string[]) => unknown, version = 2) => vi.fn(async (id: string, input: { body?: unknown }) => {
  if (id === "teacher.assignment-rubric.get") return ok({ version, criteria: [] });
  const ids = (input.body as { works: { documentId: string }[] }).works.map((w) => w.documentId);
  return publications(ids) as ReturnType<ObjavaCall> extends Promise<infer R> ? R : never;
}) as unknown as ObjavaCall & ReturnType<typeof vi.fn>;
const answer = (ids: string[]) => ok({ publications: ids.map((documentId) => ({ documentId, created: true, publication: { id: "p", rubricVersion: 2, selectedLevels: [], feedback: null, replaces: null, publishedAt: at } })) });

const S1 = "00000000-0000-4000-8000-000000000051";

describe("publishPrepared", () => {
  it("sends nothing when the submissions do not match the works one for one", async () => {
    const call = callOf(answer);
    expect(await publishPrepared(call, "a1", ["w1", "w2"], [S1])).toEqual({ kind: "greska", code: "invalid" });
    expect(call).not.toHaveBeenCalled();
  });
  it("sends the rubric version and null feedback per work; the dates come from the answer", async () => {
    const call = callOf(answer);
    const out = await publishPrepared(call, "a1", ["w1", "w2"], [S1, null]);
    expect(out).toEqual({ kind: "odgovor", published: new Map([["w1", at], ["w2", at]]) });
    expect(call.mock.calls[1]![1]).toMatchObject({ params: { assignmentId: "a1" }, body: { rubricVersion: 2, works: [{ documentId: "w1", feedback: null }, { documentId: "w2", feedback: null }], expectedSubmissionIds: [S1, null] } });
  });
  it("an answer that does not name every work in order proves nothing", async () => {
    expect((await publishPrepared(callOf((ids) => answer(ids.slice(1))), "a1", ["w1", "w2"], [S1, null])).kind).toBe("nepoznato");
    expect((await publishPrepared(callOf((ids) => answer([...ids].reverse())), "a1", ["w1", "w2"], [S1, null])).kind).toBe("nepoznato");
    expect((await publishPrepared(callOf(() => ok({ publications: [{ documentId: "w1", created: true, publication: { publishedAt: "x" } }] })), "a1", ["w1"], [S1])).kind).toBe("nepoznato");
  });
  it("the default rubric (version 0) is published against, not refused", async () => {
    const call = callOf(answer, 0);
    expect((await publishPrepared(call, "a1", ["w1"], [S1])).kind).toBe("odgovor");
    expect(call.mock.calls[1]![1]).toMatchObject({ body: { rubricVersion: 0, works: [{ documentId: "w1", feedback: null }] } });
  });
  it("bad input and refusals are told apart; a foreign assignment reads as not found", async () => {
    expect((await publishPrepared(callOf(answer), "a1", [], [])).kind).toBe("greska");
    expect((await publishPrepared(callOf(answer), "a1", ["w1", "w1"], [S1, S1])).kind).toBe("greska");
    expect((await publishPrepared(callOf(answer), "a1", Array.from({ length: OBJAVA_MAX + 1 }, (_, i) => `w${i}`), Array.from({ length: OBJAVA_MAX + 1 }, () => S1))).kind).toBe("greska");
    const refuse = (status: number) => publishPrepared(callOf(() => ({ ok: false, status, code: "x" })), "a1", ["w1"], [S1]);
    expect(await refuse(401)).toEqual({ kind: "session-expired" });
    expect(await refuse(403)).toEqual({ kind: "greska", code: "not_found" });
    expect(await refuse(409)).toEqual({ kind: "greska", code: "conflict" });
    expect(await refuse(422)).toEqual({ kind: "greska", code: "invalid" });
    expect(await refuse(503)).toEqual({ kind: "nepoznato" });
  });
  it("the port tells the page once when the session ended", async () => {
    const onExpired = vi.fn();
    const port = objavaPort(vi.fn(async () => ({ ok: false as const, status: 401, code: "unauthorized" })) as unknown as Parameters<typeof objavaPort>[0], onExpired);
    expect((await port.publish("a1", ["w1"], [S1])).kind).toBe("session-expired");
    expect(onExpired).toHaveBeenCalledTimes(1);
  });
});

// ARH-S9b: a stand-in for the server's rule. The same key with the same body answers again and writes nothing; the
// same key with another body, or a version the rubric no longer has, is a 409.
function keyedServer(outcomes: ("lost" | "answered" | number)[]) {
  const state = { version: 2, reads: 0, bodies: [] as { rubricVersion: number; works: { documentId: string }[]; requestKey: string }[] };
  const stored = new Map<string, string>();
  const call = (async (id: string, input: { body?: unknown }) => {
    if (id === "teacher.assignment-rubric.get") { state.reads += 1; return ok({ version: state.version, criteria: [] }); }
    const body = input.body as (typeof state.bodies)[number];
    state.bodies.push(body);
    const next = outcomes.shift() ?? "answered";
    if (typeof next === "number") return { ok: false, status: next, code: "x" };
    const earlier = stored.get(body.requestKey);
    if (earlier === undefined ? body.rubricVersion !== state.version : earlier !== JSON.stringify(body)) return { ok: false, status: 409, code: "conflict" };
    stored.set(body.requestKey, JSON.stringify(body));
    if (next === "lost") throw new TypeError("connection lost");
    return answer(body.works.map((w) => w.documentId));
  }) as unknown as ObjavaTransport;
  return { call, state };
}

describe("the same publication again", () => {
  it("after a lost answer repeats the whole request, though the rubric changed meanwhile, and reads as published", async () => {
    const { call, state } = keyedServer(["lost"]);
    const port = objavaPort(call);
    expect((await port.publish("a1", ["w1", "w2"], [null, null])).kind).toBe("nepoznato");
    state.version = 3;
    expect(await port.publish("a1", ["w2", "w1"], [null, null])).toEqual({ kind: "odgovor", published: new Map([["w1", at], ["w2", at]]) });
    expect(state.bodies[1]).toEqual(state.bodies[0]);
    expect(state.reads).toBe(1);
    // The outcome is known now, so the next one is a new publication against the new rubric.
    expect((await port.publish("a1", ["w1", "w2"], [null, null])).kind).toBe("odgovor");
    expect(state.bodies[2]!.rubricVersion).toBe(3);
    expect(state.bodies[2]!.requestKey).not.toBe(state.bodies[0]!.requestKey);
  });
  it.each([409, 422])("a %i ends the repeating: the next attempt reads the version and takes a new key", async (status) => {
    const { call, state } = keyedServer([503, status]);
    const port = objavaPort(call);
    await port.publish("a1", ["w1"], [null]);
    state.version = 3;
    expect((await port.publish("a1", ["w1"], [null])).kind).toBe("greska");
    expect((await port.publish("a1", ["w1"], [null])).kind).toBe("odgovor");
    expect(state.bodies.map((b) => b.rubricVersion)).toEqual([2, 2, 3]);
    expect(state.bodies[1]!.requestKey).toBe(state.bodies[0]!.requestKey);
    expect(state.bodies[2]!.requestKey).not.toBe(state.bodies[0]!.requestKey);
  });
  it.each([401, 403, 429])("a %i after a lost answer settles nothing: the request is kept", async (status) => {
    const { call, state } = keyedServer(["lost", status]);
    const port = objavaPort(call);
    for (let i = 0; i < 2; i += 1) await port.publish("a1", ["w1"], [null]);
    state.version = 3;
    expect((await port.publish("a1", ["w1"], [null])).kind).toBe("odgovor");
    expect(state.bodies[2]).toEqual(state.bodies[0]);
  });
  it("a refusal with nothing lost before it keeps nothing", async () => {
    const { call, state } = keyedServer([429]);
    const port = objavaPort(call);
    await port.publish("a1", ["w1"], [null]);
    await port.publish("a1", ["w1"], [null]);
    expect(state.reads).toBe(2);
    expect(state.bodies[1]!.requestKey).not.toBe(state.bodies[0]!.requestKey);
  });
  it.each([
    [401, { kind: "session-expired" }], [404, { kind: "greska", code: "not_found" }],
    [409, { kind: "greska", code: "conflict" }], [422, { kind: "greska", code: "invalid" }],
  ])("a %i after a lost answer says that the earlier outcome is unknown", async (status, refused) => {
    const { call } = keyedServer([status, "lost", status]);
    const port = objavaPort(call);
    expect(await port.publish("a1", ["w1"], [null])).toEqual(refused);
    await port.publish("a1", ["w1"], [null]);
    expect(await port.publish("a1", ["w1"], [null])).toEqual({ ...refused, unconfirmed: true });
  });
  it("a 429 or an unread rubric means nothing was sent; a 429 after a lost answer stays unknown", async () => {
    const { call } = keyedServer([429, "lost", 429]);
    const port = objavaPort(call);
    expect(await port.publish("a1", ["w1"], [null])).toEqual({ kind: "greska", code: "not_sent" });
    await port.publish("a1", ["w1"], [null]);
    expect(await port.publish("a1", ["w1"], [null])).toEqual({ kind: "nepoznato" });
    for (const read of [async () => ({ ok: false, status: 503, code: "x" }), async () => ok({}), async () => { throw new TypeError("network"); }]) {
      expect(await objavaPort(read as unknown as ObjavaTransport).publish("a1", ["w1"], [null])).toEqual({ kind: "greska", code: "not_sent" });
    }
  });
  it("other works or another assignment are another request", async () => {
    const { call, state } = keyedServer(["lost", "lost"]);
    const port = objavaPort(call);
    await port.publish("a1", ["w1"], [null]);
    await port.publish("a1", ["w1", "w2"], [null, null]);
    await port.publish("a2", ["w1", "w2"], [null, null]);
    expect(new Set(state.bodies.map((b) => b.requestKey)).size).toBe(3);
  });
});

describe("model", () => {
  it("plans alphabetically and leaves out people without a work", () => {
    const plan = planOf([{ name: "Šime Novak", documentId: "w2" }, { name: "Ana Kovač", documentId: "w1" }, { name: "Bez Rada", documentId: null }]);
    expect(plan.sent.map((p) => p.name)).toEqual(["Ana Kovač", "Šime Novak"]);
    expect(plan.left).toBe(1);
  });
  it("a newer, withdrawn or unnamed submission counts as changed; an unsubmitted work that stays so does not", () => {
    const sent = ["same", "newer", "withdrawn", "unnamed", "none"].map((id) => ({ name: id, documentId: id, submissionRevision: id === "none" ? null : 1 }));
    const row = (documentId: string, revision: number | null) => [documentId, { documentId, revision, submissionId: revision === null ? null : S1 }] as const;
    expect(changedSince(sent, new Map([row("same", 1), row("newer", 2), row("withdrawn", null), row("none", null)]), new Map()).map((p) => p.name))
      .toEqual(["newer", "withdrawn", "unnamed"]);
  });
  it("another submission under the same revision counts as changed; the first one seen is never replaced", () => {
    const sent = ["same", "other", "none"].map((id) => ({ name: id, documentId: id, submissionRevision: id === "none" ? null : 1 }));
    const named = (other: string, revision = 1) => new Map([
      ["same", { documentId: "same", revision: 1, submissionId: S1 }],
      ["other", { documentId: "other", revision, submissionId: other }],
      ["none", { documentId: "none", revision: null, submissionId: null }],
    ]);
    const S2 = "00000000-0000-4000-8000-000000000052";
    const seen = remember(new Map(), sent, named(S1));
    expect([...seen]).toEqual([["same", S1], ["other", S1]]);
    expect(changedSince(sent, named(S1), seen)).toEqual([]);
    expect(changedSince(sent, named(S2), remember(seen, sent, named(S2))).map((p) => p.name)).toEqual(["other"]);
    // A submission that does not match the list is not taken as the one the teacher saw.
    expect([...remember(new Map(), sent, named(S2, 2)).keys()]).toEqual(["same"]);
  });
  it("the state is a date only when the server confirmed it", () => {
    expect(stateOf(new Map(), "w1")).toBe(objavaMessages.stateUnknown);
    expect(stateOf(new Map(), null)).toBe(objavaMessages.stateUnknown);
    expect(stateOf(new Map([["w1", at]]), "w1")).toMatch(/^Objavljeno 13\.\s*prosinca\s*2026/);
    expect(stateOf(new Map([["w1", "kvar"]]), "w1")).toBe(objavaMessages.publishedNoDate);
  });
  it("failure texts exist for every outcome and name no grade or ranking", () => {
    expect(failureText({ kind: "nepoznato" })).toContain("možda nije provedena");
    expect(failureText({ kind: "greska", code: "conflict" })).toBe(objavaMessages.failed.conflict);
    expect(failureText({ kind: "greska", code: "conflict", unconfirmed: true })).toBe(`${objavaMessages.failed.conflict} ${objavaMessages.earlierUnknown}`);
    expect(JSON.stringify(objavaMessages)).not.toMatch(/ocjen|poredak|sumnji|bod/i);
  });
});

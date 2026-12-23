// NF-N-PRIGOVOR-WEB: the teacher's side of the objections with a test double for the client. Invented data only.
import { describe, expect, it, vi } from "vitest";

import { answerObjection, readCriterionTitles, readTeacherObjections, readWorkAssignment } from "./objection-port";

const P1 = "00000000-0000-4000-8000-0000000000a1";
const P2 = "00000000-0000-4000-8000-0000000000a2";
const OID = "00000000-0000-4000-8000-0000000000b1";
const row = (over: Record<string, unknown> = {}) => ({
  id: OID, publicationId: P1, criterionId: "tema", nodeId: null, text: "Ne slažem se.", state: "received", answer: null,
  correctedPublicationId: null, createdAt: "2026-12-11T09:00:00.000Z", answeredAt: null,
  documentId: "d1", studentId: "00000000-0000-4000-8000-0000000000c1", answeredBy: null, ...over,
});
const ans = (over: Record<string, unknown> = {}) => row({ state: "answered", answer: "Pregledano.", answeredAt: "2026-12-12T09:00:00.000Z", answeredBy: "00000000-0000-4000-8000-0000000000d1", ...over });
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const bad = (status: number, code = "x") => ({ ok: false, status, code });
const call = (answer: unknown) => vi.fn(async () => answer) as never;

describe("readTeacherObjections", () => {
  it("reads the objections of an assignment, possibly none", async () => {
    expect(await readTeacherObjections(call(ok({ objections: [row()] })), "a1")).toMatchObject({ kind: "ready", objections: [{ id: OID, documentId: "d1" }] });
    expect(await readTeacherObjections(call(ok({ objections: [] })), "a1")).toEqual({ kind: "ready", objections: [] });
  });
  it("401, 403 and 404 are told apart; a broken row or any other failure is unavailable, never an empty list", async () => {
    expect(await readTeacherObjections(call(bad(401)), "a1")).toEqual({ kind: "signedOut" });
    expect(await readTeacherObjections(call(bad(403)), "a1")).toEqual({ kind: "forbidden" });
    expect(await readTeacherObjections(call(bad(404)), "a1")).toEqual({ kind: "notFound" });
    expect(await readTeacherObjections(call(bad(503)), "a1")).toEqual({ kind: "unavailable" });
    expect(await readTeacherObjections(call(ok({ objections: [row({ documentId: "" })] })), "a1")).toEqual({ kind: "unavailable" });
    expect(await readTeacherObjections(call(ok({ objections: [row({ state: "answered" })] })), "a1")).toEqual({ kind: "unavailable" });
    expect(await readTeacherObjections(vi.fn(async () => { throw new Error("net"); }) as never, "a1")).toEqual({ kind: "unavailable" });
  });
});

describe("readWorkAssignment and readCriterionTitles", () => {
  it("names the assignment of the work; a work that answers for another document is unavailable", async () => {
    expect(await readWorkAssignment(call(ok({ documentId: "d1", assignmentId: "a1" })), "d1")).toEqual({ kind: "ready", assignmentId: "a1" });
    expect(await readWorkAssignment(call(ok({ documentId: "d2", assignmentId: "a1" })), "d1")).toEqual({ kind: "unavailable" });
    expect(await readWorkAssignment(call(bad(404)), "d1")).toEqual({ kind: "notFound" });
  });
  it("gives the titles by id, empty when the read fails", async () => {
    expect([...(await readCriterionTitles(call(ok({ version: 1, criteria: [{ id: "tema", title: "Tema", levels: [] }] })), "a1"))]).toEqual([["tema", "Tema"]]);
    expect((await readCriterionTitles(call(bad(503)), "a1")).size).toBe(0);
  });
});

describe("answerObjection", () => {
  it("sends the contract body for an answer and for a correction, with the ids in the path", async () => {
    const c = vi.fn(async () => ok({ objection: ans({ answer: "Pregledano." }) }));
    await answerObjection(c as never, "a1", OID, { outcome: "answered", text: "Pregledano." });
    expect(c).toHaveBeenCalledWith("teacher.assessment-objection-answer.post", { params: { assignmentId: "a1", objectionId: OID }, query: undefined, body: { outcome: "answered", text: "Pregledano." } });
    const d = vi.fn(async () => ok({ objection: ans({ state: "corrected", correctedPublicationId: P2 }) }));
    await answerObjection(d as never, "a1", OID, { outcome: "corrected", text: "Pregledano.", correctedPublicationId: P2 });
    expect(d).toHaveBeenCalledWith("teacher.assessment-objection-answer.post", expect.objectContaining({ body: { outcome: "corrected", text: "Pregledano.", correctedPublicationId: P2 } }));
  });
  it("is recorded only when the answer names this objection in the state asked for with the text sent (B-6)", async () => {
    expect(await answerObjection(call(ok({ objection: ans() })), "a1", OID, { outcome: "answered", text: "Pregledano." })).toMatchObject({ kind: "recorded" });
    const ask = { outcome: "answered", text: "Pregledano." } as const;
    expect(await answerObjection(call(ok({ objection: ans({ id: "00000000-0000-4000-8000-0000000000b9" }) })), "a1", OID, ask)).toEqual({ kind: "unconfirmed" });
    expect(await answerObjection(call(ok({ objection: ans({ answer: "Nešto drugo." }) })), "a1", OID, ask)).toEqual({ kind: "unconfirmed" });
    expect(await answerObjection(call(ok({ objection: row() })), "a1", OID, ask)).toEqual({ kind: "unconfirmed" });
    expect(await answerObjection(call(ok({ objection: ans({ state: "corrected", correctedPublicationId: P1 }) })), "a1", OID, ask)).toEqual({ kind: "unconfirmed" });
    expect(await answerObjection(call(ok({ objection: ans() })), "a1", OID, { outcome: "corrected", text: "Pregledano.", correctedPublicationId: P2 })).toEqual({ kind: "unconfirmed" });
    expect(await answerObjection(call(ok({ objection: ans({ state: "corrected", correctedPublicationId: P1 }) })), "a1", OID, { outcome: "corrected", text: "Pregledano.", correctedPublicationId: P2 })).toEqual({ kind: "unconfirmed" });
  });
  it("a blank text never reaches the server; refusals are told apart", async () => {
    const c = vi.fn();
    expect(await answerObjection(c as never, "a1", OID, { outcome: "answered", text: " " })).toEqual({ kind: "invalid" });
    expect(c).not.toHaveBeenCalled();
    const ask = { outcome: "answered", text: "Pregledano." } as const;
    expect(await answerObjection(call(bad(409, "conflict")), "a1", OID, ask)).toEqual({ kind: "conflict" });
    expect(await answerObjection(call(bad(422, "invalid_input")), "a1", OID, ask)).toEqual({ kind: "invalid" });
    expect(await answerObjection(call(bad(401)), "a1", OID, ask)).toEqual({ kind: "signedOut" });
    expect(await answerObjection(call(bad(403, "forbidden")), "a1", OID, ask)).toEqual({ kind: "forbidden" });
    expect(await answerObjection(call(bad(404)), "a1", OID, ask)).toEqual({ kind: "notFound" });
    expect(await answerObjection(call(bad(503)), "a1", OID, ask)).toEqual({ kind: "unconfirmed" });
    expect(await answerObjection(call(bad(429)), "a1", OID, ask)).toEqual({ kind: "unavailable" });
  });
});

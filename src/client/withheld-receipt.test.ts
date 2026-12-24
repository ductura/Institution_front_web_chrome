// ARH-S8c: what the teacher's reads make of an assignment that hides its students' names, over the contract's
// own vectors, and what they still ask of a server that does not have the second routes. Invented data only.
import { describe, expect, it } from "vitest";

import { createApi, type ApiResult } from "./api";
import { createDeclarationPort } from "./declaration";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { readTeacherReceiptOrWithheld, type TeacherCall } from "./teacher-reads";
import { readTeacherWorkReceipt } from "./teacher-work";

type Vector = { route: string; name: string; response: { status: number; body: Record<string, unknown> } };
const vector = (route: string, name: string) => {
  const found = (vectors as unknown as Vector[]).find((v) => v.route === route && v.name === name);
  if (found === undefined) throw new Error(`no vector ${route} ${name}`);
  return found.response;
};
const FIRST = "teacher.submission-receipt.get";
const SECOND = "teacher.submission-receipt-second.get";
const receipt = (name: string) => vector(SECOND, name);
const signed = receipt("potvrdeno").body as { receipt: { payload: { assignmentId: string } } };
const ASSIGNMENT = signed.receipt.payload.assignmentId;
const STUDENT = "0b6f1c2e-4a5d-4e8f-9a1b-2c3d4e5f6a7b";

type Reply = { status: number; body: unknown } | Error;
function asking(replies: Record<string, Reply>) {
  const asked: string[] = [];
  const call: TeacherCall = async <Id extends Parameters<TeacherCall>[0]>(id: Id, input: unknown) => {
    asked.push(id);
    expect(input).toEqual({ params: { assignmentId: ASSIGNMENT, studentId: STUDENT } });
    const reply = replies[id];
    if (reply === undefined) throw new Error(`not expected: ${id}`);
    if (reply instanceof Error) throw reply;
    return (reply.status < 400 ? { ok: true, status: reply.status, body: reply.body } : { ok: false, status: reply.status, code: "x" }) as ApiResult<Id>;
  };
  return { asked, read: () => readTeacherReceiptOrWithheld(call, ASSIGNMENT, STUDENT) };
}
const busy = { status: 503, body: null };

describe("the teacher's receipt read while names are hidden", () => {
  it.each(["none", "ceka", "potvrdeno"])("%s from the first route asks nothing more", async (name) => {
    const { asked, read } = asking({ [FIRST]: receipt(name) });
    expect((await read()).kind).toBe(name);
    expect(asked).toEqual([FIRST]);
  });

  it.each([401, 403, 404, 500])("%i from the first route asks nothing more", async (status) => {
    const { asked, read } = asking({ [FIRST]: { status, body: null } });
    await read();
    expect(asked).toEqual([FIRST]);
  });

  it("reads both withheld states after a 503", async () => {
    const done = asking({ [FIRST]: busy, [SECOND]: receipt("zadrzano") });
    const { revision, evidenceRecord } = receipt("zadrzano").body;
    expect(await done.read()).toEqual({ kind: "zadrzano", revision, evidenceRecord });
    expect(done.asked).toEqual([FIRST, SECOND]);
    const waiting = asking({ [FIRST]: busy, [SECOND]: receipt("zadrzano-ceka") });
    expect(await waiting.read()).toEqual({ kind: "zadrzano_ceka", revision: receipt("zadrzano-ceka").body.revision });
  });

  it.each<[string, Reply]>([
    ["a server without the second route", { status: 404, body: null }],
    ["a second 503", busy],
    ["a broken connection", new TypeError("Failed to fetch")],
  ])("%s gives the outcome of the 503 alone", async (_name, second) => {
    const { read } = asking({ [FIRST]: busy, [SECOND]: second });
    const alone = asking({ [FIRST]: busy, [SECOND]: { status: 404, body: null } });
    const outcome = await read();
    expect(outcome).toEqual(await alone.read());
    expect(outcome.kind).not.toMatch(/none|ceka|potvrdeno|zadrzano/);
  });

  it("an ended session on the second route is an ended session", async () => {
    const ended = await asking({ [FIRST]: { status: 401, body: null } }).read();
    expect(await asking({ [FIRST]: busy, [SECOND]: { status: 401, body: null } }).read()).toEqual(ended);
  });

  it("names shown in between: the signed receipt passes the first route's checks", async () => {
    expect((await asking({ [FIRST]: busy, [SECOND]: receipt("potvrdeno") }).read()).kind).toBe("potvrdeno");
    const other = { ...signed, receipt: { ...signed.receipt, payload: { ...signed.receipt.payload, assignmentId: STUDENT } } };
    expect(await asking({ [FIRST]: busy, [SECOND]: { status: 200, body: other } }).read()).toEqual({ kind: "nepoznato" });
  });

  it.each([
    ["a field the contract does not have", { ...receipt("zadrzano").body, requestedAt: "2026-11-02T09:15:42.123456Z" }],
    ["no revision", { state: "zadrzano_ceka" }],
    ["revision zero", { state: "zadrzano_ceka", revision: 0 }],
  ])("a withheld answer with %s is nepoznato", async (_name, body) => {
    expect(await asking({ [FIRST]: busy, [SECOND]: { status: 200, body } }).read()).toEqual({ kind: "nepoznato" });
  });
});

/** createApi over replies by path ending; anything else fails the test. */
function api(replies: Record<string, { status: number; body: unknown }>) {
  const asked: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    const end = Object.keys(replies).sort((a, b) => b.length - a.length).find((key) => path.endsWith(key));
    if (end === undefined) throw new Error(`not expected: ${path}`);
    asked.push(end);
    return Response.json(replies[end]!.body, { status: replies[end]!.status });
  };
  return { asked, options: { baseUrl: "https://ductura.example.invalid", fetchImpl } };
}
const unavailable = vector(SECOND, "unavailable");

describe("the work's receipt page read", () => {
  const doc = "izmisljeni-rad-1";
  const work = { status: 200, body: { documentId: doc, assignmentId: ASSIGNMENT, studentId: STUDENT, studentName: null, state: "predano", prevDocumentId: null, nextDocumentId: null } };

  it("carries the withheld receipt", async () => {
    const { asked, options } = api({ [`/${doc}`]: work, "/submission": unavailable, "/submission-v2": receipt("zadrzano") });
    expect(await readTeacherWorkReceipt(doc, () => true, options)).toMatchObject({ kind: "ready", submission: { kind: "zadrzano" } });
    expect(asked).toEqual([`/${doc}`, "/submission", "/submission-v2"]);
  });

  it("without the second route it is as unavailable as before", async () => {
    const { options } = api({ [`/${doc}`]: work, "/submission": unavailable, "/submission-v2": receipt("not-found") });
    expect(await readTeacherWorkReceipt(doc, () => true, options)).toEqual({ kind: "unavailable" });
  });
});

describe("the teacher's declaration while names are hidden", () => {
  const fourth = (name: string) => vector("teacher.declaration-fourth.get", name);
  const read = (replies: Parameters<typeof api>[0]) => {
    const { asked, options } = api(replies);
    const port = createDeclarationPort(createApi(options), { teacherTarget: () => ({ assignmentId: ASSIGNMENT, studentId: STUDENT }) });
    return { asked, outcome: port.readTeacher("s-1") };
  };

  it("says what was declared and counts what opens later, without a time", async () => {
    const { asked, outcome } = read({ "/declaration-v3": unavailable, "/declaration-v4": fourth("withheld") });
    const got = await outcome;
    expect(asked).toEqual(["/declaration-v3", "/declaration-v4"]);
    if (got.kind !== "withheld") throw new Error(got.kind);
    const ai = (fourth("withheld").body.payload as { ai: { use: string; declaredTools: unknown[]; attachments: { reason: string }[] } }).ai;
    expect(got.used).toBe(ai.use === "used");
    expect(got.uses).toHaveLength(ai.declaredTools.length);
    expect(got.files).toBe(ai.attachments.filter((a) => a.reason === "external_upload").length);
    expect(got.conversations + got.files).toBe(ai.attachments.length);
    expect(got).not.toHaveProperty("confirmedAt");
  });

  it("names shown in between: the declaration reads as on the first route, with the student's reflection too", async () => {
    const { body } = fourth("bound-declaration");
    const first = await read({ "/declaration-v3": { status: 200, body } }).outcome;
    expect(["confirmed", "no_use"]).toContain(first.kind);
    for (const reflection of [undefined, null, "Primjer osvrta."]) {
      const reply = { status: 200, body: { ...body, reflection } };
      expect(await read({ "/declaration-v3": unavailable, "/declaration-v4": reply }).outcome).toEqual(first);
    }
  });

  it("without the new route it is as unavailable as before, and any other answer asks once", async () => {
    expect((await read({ "/declaration-v3": unavailable, "/declaration-v4": fourth("not-found") }).outcome).kind).toBe("unavailable");
    const missing = read({ "/declaration-v3": fourth("not-found") });
    await missing.outcome;
    expect(missing.asked).toEqual(["/declaration-v3"]);
  });
});

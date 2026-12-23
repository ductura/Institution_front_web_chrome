import { describe, expect, it } from "vitest";

import { readFrame, readRevisionDue } from "./read";

// F4-NAS-R16: the open return's deadline comes from work.revision-due.get only. Invented ids and answers.
const ORIGIN = "https://primjer.invalid";
const DOCUMENT = "izmisljeni-rad-0001";
const WORK = { documentId: DOCUMENT, studentId: "00000000-0000-4000-8000-0000000000e1", studentName: "Student A", assignmentId: "00000000-0000-4000-8000-0000000000a1", state: "nije_predano", prevDocumentId: null, nextDocumentId: null };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function server(due: () => Response) {
  const sent: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    sent.push(path);
    if (path === `/api/v1/teacher/works/${DOCUMENT}`) return json(200, WORK);
    if (path === `/api/v1/works/${DOCUMENT}/revision-due`) return due();
    return json(503, { error: "unavailable", code: "unavailable", messageKey: "errors.x", status: 503, requestId: "00000000-0000-4000-8000-000000000000" });
  };
  return { sent, options: { baseUrl: ORIGIN, fetchImpl } };
}

describe("F4-NAS-R16 revision due read", () => {
  it("returns the round and the deadline of an open return", async () => {
    const { sent, options } = server(() => json(200, { returned: { round: 2, revisionDueAt: "2026-11-20T22:59:00.000Z", returnedAt: "2026-11-10T08:00:00.000Z" } }));
    expect(await readRevisionDue(DOCUMENT, options)).toEqual({ round: 2, dueAt: "2026-11-20T22:59:00.000Z" });
    expect(sent).toEqual([`/api/v1/works/${DOCUMENT}/revision-due`]);
  });
  it("keeps a null deadline as null (no deadline), and no open return as null", async () => {
    expect(await readRevisionDue(DOCUMENT, server(() => json(200, { returned: { round: 1, revisionDueAt: null, returnedAt: "2026-11-10T08:00:00.000Z" } })).options))
      .toEqual({ round: 1, dueAt: null });
    expect(await readRevisionDue(DOCUMENT, server(() => json(200, { returned: null })).options)).toBeNull();
  });
  it("is null, never invented, when the server refuses or fails; the frame still reads", async () => {
    for (const status of [401, 403, 404, 503]) {
      const { options } = server(() => json(status, { error: "x", code: "unavailable", messageKey: "errors.x", status, requestId: "00000000-0000-4000-8000-000000000000" }));
      expect(await readRevisionDue(DOCUMENT, options)).toBeNull();
    }
    const read = await readFrame(DOCUMENT, server(() => json(503, {})).options);
    expect(read).toMatchObject({ kind: "ready", facts: { assignmentId: "00000000-0000-4000-8000-0000000000a1", revisionDue: null } });
  });
  it("puts the deadline into the frame's facts", async () => {
    const { options } = server(() => json(200, { returned: { round: 1, revisionDueAt: "2026-11-20T22:59:00.000Z", returnedAt: "2026-11-10T08:00:00.000Z" } }));
    expect(await readFrame(DOCUMENT, options)).toMatchObject({ kind: "ready", facts: { revisionDue: { round: 1, dueAt: "2026-11-20T22:59:00.000Z" } } });
  });
});

it.each([[401, "signedOut"], [403, "notFound"], [404, "notFound"], [503, "unavailable"]] as const)(
  "classifies status %i from the primary work read", async (status, kind) => {
    const sent: string[] = [];
    const result = await readFrame(DOCUMENT, { baseUrl: ORIGIN, fetchImpl: async (input) => {
      sent.push(new URL(String(input)).pathname);
      return json(status, { error: "x", code: "unexpected", messageKey: "errors.x", status, requestId: "00000000-0000-4000-8000-000000000000" });
    } });
    expect(sent).toEqual([`/api/v1/teacher/works/${DOCUMENT}`]);
    expect(result.kind).toBe(kind);
  },
);

it("does not mistake a missing revision deadline for a missing work", async () => {
  expect(await readFrame(DOCUMENT, server(() => json(404, {})).options))
    .toMatchObject({ kind: "ready", facts: { revisionDue: null } });
});

describe("ARH-S8c: the receipt is held back while the names are hidden", () => {
  const RECEIPT = `/api/v1/teacher/assignments/${WORK.assignmentId}/students/${WORK.studentId}/submission`;
  const read = async (second: () => Response) => {
    const sent: string[] = [];
    const result = await readFrame(DOCUMENT, { baseUrl: ORIGIN, fetchImpl: async (input) => {
      const path = new URL(String(input)).pathname;
      sent.push(path);
      if (path === `/api/v1/teacher/works/${DOCUMENT}`) return json(200, { ...WORK, studentName: null, state: "predano" });
      if (path === `${RECEIPT}-v2`) return second();
      return json(503, { error: "x", code: "unavailable", messageKey: "errors.x", status: 503, requestId: "00000000-0000-4000-8000-000000000000" });
    } }, false);
    return { result, sent };
  };
  it("asks the second route after a 503 and keeps the version without a time", async () => {
    const { result, sent } = await read(() => json(200, { state: "zadrzano", revision: 3, assignmentVersion: 1, evidenceRecord: "with_gaps" }));
    expect(sent.slice(1)).toEqual([RECEIPT, `${RECEIPT}-v2`]);
    expect(result).toMatchObject({ kind: "ready", facts: { receipt: null, withheld: { version: 3, record: "with_gaps" } } });
    expect(await read(() => json(200, { state: "zadrzano_ceka", revision: 2 })))
      .toMatchObject({ result: { facts: { receipt: null, withheld: { version: 2, record: null } } } });
  });
  it("claims nothing withheld when the second route does not answer", async () => {
    const { result } = await read(() => json(404, { error: "x", code: "not_found", messageKey: "errors.x", status: 404, requestId: "00000000-0000-4000-8000-000000000000" }));
    expect(result).toMatchObject({ kind: "ready", facts: { receipt: null } });
    expect(result.kind === "ready" && result.facts.withheld).toBeUndefined();
  });
});

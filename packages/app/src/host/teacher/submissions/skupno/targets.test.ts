import { describe, expect, it, vi } from "vitest";
import { createApi } from "@/client/api";
import { bodyOf, type SkupnoCall, type SkupnoRequest } from "./contract";
import { skupnoPort } from "./port";
import { readTargets } from "./targets";
import { stubCall } from "../../../shared/api-call-stub";

const assignmentId = "00000000-0000-4000-8000-0000000000aa";
const requestKey = "00000000-0000-4000-8000-0000000000ff";
const submissionId = "00000000-0000-4000-8000-0000000000a1";
const ids = ["doc-a", "doc-b"];
const submitted = { documentId: "doc-a", submissionId, revision: 3 };
const absent = { documentId: "doc-b", submissionId: null, revision: null };
const request: SkupnoRequest = { op: "return", assignmentId, requestKey, ids,
  expectedSubmissionIds: [submissionId, null], comment: "Dopunite uvod.", revisionDueAt: "2099-12-01T22:59:00.000Z" };

describe("bulk returns on the displayed submissions", () => {
  it("uses the contract client for one list read and one guarded write, without retrying a conflict", async () => {
    const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
      String(_url).endsWith("/submission-ids") ? Response.json({ items: [submitted, absent] }) :
        Response.json({ error: "conflict", code: "conflict", messageKey: "errors.conflict",
          requestId: requestKey, status: 409 }, { status: 409 }));
    const port = skupnoPort(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl }));
    const targets = await port.targets!(assignmentId, ids, () => true);
    expect(targets?.get("doc-a")).toEqual(submitted);
    expect(targets?.get("doc-b")).toEqual(absent);
    expect(await port.send(request)).toEqual({ kind: "greska", code: "conflict" });
    expect(fetchImpl.mock.calls.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([
      { documentIds: ids }, { requestKey, documentIds: ids, expectedSubmissionIds: [submissionId, null],
        comment: request.comment, revisionDueAt: request.revisionDueAt },
    ]);
  });

  it("rejects invalid targets and responses with missing, reordered or contradictory entries", async () => {
    for (const expectedSubmissionIds of [[], [submissionId], [submissionId, "bad"], [submissionId.toUpperCase(), null]]) {
      expect(bodyOf({ ...request, expectedSubmissionIds })).toBeNull();
    }
    for (const items of [[submitted], [absent, submitted], [submitted, { ...absent, revision: 1 }],
      [{ ...submitted, submissionId: null }, absent]]) {
      const read = stubCall<SkupnoCall>(async () => ({ ok: true, status: 200, body: { items } }));
      expect(await readTargets(read, assignmentId, ids, () => true, vi.fn())).toBeNull();
    }
  });

  it("batches a longer list and drops responses when its owner unmounts", async () => {
    const rows = Array.from({ length: 201 }, (_, n) => "d" + n);
    const batches: number[] = [];
    let active = true;
    const read = stubCall<SkupnoCall>(async (_, { body }) => {
      const { documentIds } = body as { documentIds: string[] };
      batches.push(documentIds.length);
      return { ok: true, status: 200, body: { items: documentIds.map(documentId => ({ ...absent, documentId })) } };
    });
    expect((await readTargets(read, assignmentId, rows, () => active, vi.fn()))?.size).toBe(201);
    expect(batches).toEqual([200, 1]);
    const old = readTargets(read, assignmentId, rows, () => active, vi.fn());
    active = false;
    expect(await old).toBeNull();
    expect(batches).toEqual([200, 1, 200]);
  });
});

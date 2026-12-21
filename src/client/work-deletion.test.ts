import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { readDeletionRequests, readTrash, requestDeletion, restoreDraft, trashDraft, type DeletionCall } from "./work-deletion";

const ORIGIN = "https://ductura.example.invalid";
const DOC = "d0000000-0000-4000-8000-000000000001";
const REQUEST = "e0000000-0000-4000-8000-000000000001";
const AT = "2026-12-01T09:00:00.000Z";
const LATER = "2026-12-31T09:00:00.000Z";
const CODES: Record<number, string> = { 401: "unauthorized", 403: "forbidden", 404: "not_found", 409: "conflict", 410: "gone", 503: "unavailable" };

function serving(status: number, body: unknown = { code: CODES[status] }) {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const call: DeletionCall = createApi({ baseUrl: ORIGIN, fetchImpl });
  return { fetchImpl, call };
}
const offline = (): DeletionCall => createApi({ baseUrl: ORIGIN, fetchImpl: vi.fn(async () => { throw new TypeError("offline"); }) });

describe("the trash and the requests", () => {
  const draft = { documentId: DOC, trashedAt: AT, purgeAfter: LATER };
  const request = { requestId: REQUEST, documentId: DOC, reason: "Ogledni razlog", state: "pending", createdAt: AT, decidedAt: null };
  it("reads both lists as the server sends them", async () => {
    const trash = serving(200, { drafts: [draft] });
    expect(await readTrash(trash.call)).toEqual({ kind: "ok", drafts: [draft] });
    expect(String(trash.fetchImpl.mock.calls[0]![0])).toBe(`${ORIGIN}/api/v1/student/trash`);
    const requests = serving(200, { requests: [request] });
    expect(await readDeletionRequests(requests.call)).toEqual({ kind: "ok", requests: [request] });
    expect(String(requests.fetchImpl.mock.calls[0]![0])).toBe(`${ORIGIN}/api/v1/student/deletion-requests`);
  });
  it("is unavailable when the answer is outside the contract", async () => {
    expect(await readTrash(serving(200, { drafts: [{ ...draft, title: "x" }] }).call)).toEqual({ kind: "unavailable" });
    expect(await readDeletionRequests(serving(200, { requests: [{ ...request, state: "erased" }] }).call)).toEqual({ kind: "unavailable" });
  });
  it.each([[401, "signedOut"], [403, "denied"], [503, "unavailable"]] as const)("status %i is %s", async (status, kind) => {
    expect(await readTrash(serving(status).call)).toEqual({ kind });
    expect(await readDeletionRequests(serving(status).call)).toEqual({ kind });
  });
});

describe("the actions", () => {
  it.each([
    ["trash", trashDraft, { outcome: "trashed", purgeAfter: LATER }],
    ["restore", restoreDraft, { outcome: "restored" }],
  ] as const)("%s sends exactly {}", async (path, action, answer) => {
    const { fetchImpl, call } = serving(200, answer);
    expect(await action(DOC, call)).toEqual({ kind: "ok" });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect([String(url), init?.method, init?.body]).toEqual([`${ORIGIN}/api/v1/student/works/${DOC}/${path}`, "POST", "{}"]);
  });
  it("sends the reason, and a request that already waits is not an error", async () => {
    const { fetchImpl, call } = serving(200, { outcome: "already_pending", requestId: REQUEST });
    expect(await requestDeletion(DOC, "Ogledni razlog", call)).toEqual({ kind: "ok" });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${ORIGIN}/api/v1/student/works/${DOC}/deletion-requests`);
    expect(JSON.parse(String(init?.body))).toEqual({ reason: "Ogledni razlog" });
  });
  it.each([[401, "signedOut"], [403, "denied"], [404, "gone"], [409, "refused"], [410, "late"], [503, "unavailable"]] as const)("status %i is %s", async (status, kind) => {
    expect(await restoreDraft(DOC, serving(status).call)).toEqual({ kind });
  });
  it("knows nothing about the outcome offline", async () => {
    expect(await trashDraft(DOC, offline())).toEqual({ kind: "unavailable" });
  });
});

import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { decideDeadlineRequest, decisionBody, readDeadlineRequests } from "./deadline-requests";

// Every id and date below is invented.
const BASE_URL = "https://ductura.example.invalid";
const A = "00000000-0000-4000-8000-0000000000a1";
const S = "00000000-0000-4000-8000-0000000000e1";
const T = "00000000-0000-4000-8000-0000000000c1";
const R = "00000000-0000-4000-8000-0000000000b1";
const REQ = {
  id: R, studentId: S, kind: "extension", proposedAt: "2026-12-27T22:59:00.000Z", reason: "Bolest u obitelji.", reasonId: "justified", state: "pending",
  response: null, decidedBy: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null, recordId: null,
};

function apiAnswering(status: number, body: unknown) {
  const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { api: createApi({ baseUrl: BASE_URL, fetchImpl }), fetchImpl };
}
const ERROR = (code: string, status: number) => ({ error: code, code, messageKey: "errors.x", status, requestId: T });

// ARH-E1: both kinds come from the extension contract (note + reasonId; extensionId or exceptionId once approved).
const F = "00000000-0000-4000-8000-0000000000f1";
const ITEM = {
  id: R, studentId: S, kind: "extension", reasonId: "justified", note: "Bolest u obitelji.", proposedAt: "2026-12-27T22:59:00.000Z", state: "pending",
  response: null, decidedBy: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null, extensionId: null, exceptionId: null,
};
const L = "00000000-0000-4000-8000-0000000000b2";
const LATE_ITEM = { ...ITEM, id: L, kind: "late_exception", reasonId: "technical", createdAt: "2026-12-09T09:00:00.000Z" };
const LATE_REQ = { ...REQ, id: L, kind: "late_exception", reasonId: "technical", createdAt: "2026-12-09T09:00:00.000Z" };

describe("decisionBody", () => {
  it("approves with a reason from the closed list and leaves an empty response out", () => {
    expect(decisionBody({ decision: "approve", reasonId: "technical", response: "  " })).toEqual({ decision: "approve", reasonId: "technical" });
    expect(decisionBody({ decision: "approve", reasonId: "justified", response: " U redu. " })).toEqual({ decision: "approve", reasonId: "justified", response: "U redu." });
  });
  it("declines without a reason", () => {
    expect(decisionBody({ decision: "decline", response: "Rok ostaje." })).toEqual({ decision: "decline", response: "Rok ostaje." });
  });
  it("refuses what cannot be sent as typed", () => {
    expect(decisionBody({ decision: "approve", reasonId: "", response: "" })).toBeNull();
    expect(decisionBody({ decision: "approve", reasonId: "all", response: "" })).toBeNull();
    expect(decisionBody({ decision: "decline", response: "x".repeat(501) })).toBeNull();
    expect(decisionBody({ decision: "decline", response: "a\u0000b" })).toBeNull();
  });
});

describe("readDeadlineRequests (teacher.extension-requests-second.get)", () => {
  it("reads both kinds from one list, in the server's order (oldest first)", async () => {
    const { api, fetchImpl } = apiAnswering(200, { requests: [LATE_ITEM, ITEM] });
    expect(await readDeadlineRequests(api, A)).toEqual({ kind: "ready", requests: [LATE_REQ, REQ] });
    expect(fetchImpl.mock.calls.map((c) => new URL(String(c[0])).pathname)).toEqual([`/api/v1/teacher/assignments/${A}/extension-requests-v2`]);
    expect(await readDeadlineRequests(apiAnswering(200, { requests: [] }).api, A)).toEqual({ kind: "ready", requests: [] });
  });
  it("maps the contract: note is the reason, the record is the extension or the exception, an absent reason stays null", async () => {
    const approved = { ...ITEM, reasonId: null, state: "approved", extensionId: F };
    const approvedLate = { ...LATE_ITEM, state: "approved", exceptionId: F };
    expect(await readDeadlineRequests(apiAnswering(200, { requests: [approvedLate, approved] }).api, A)).toEqual({
      kind: "ready", requests: [{ ...LATE_REQ, state: "approved", recordId: F }, { ...REQ, reasonId: null, state: "approved", recordId: F }],
    });
  });
  it("says session-expired, not_found and unknown, never a partial or empty list", async () => {
    expect(await readDeadlineRequests(apiAnswering(401, ERROR("unauthorized", 401)).api, A)).toEqual({ kind: "session-expired" });
    expect(await readDeadlineRequests(apiAnswering(404, ERROR("not_found", 404)).api, A)).toEqual({ kind: "greska", code: "not_found" });
    expect(await readDeadlineRequests(apiAnswering(503, ERROR("unavailable", 503)).api, A)).toEqual({ kind: "nepoznato" });
  });
  it("is unknown when a request of either kind is listed twice or an item names no kind", async () => {
    const { kind: _kind, ...bare } = ITEM;
    expect(await readDeadlineRequests(apiAnswering(200, { requests: [ITEM, ITEM] }).api, A)).toEqual({ kind: "nepoznato" });
    expect(await readDeadlineRequests(apiAnswering(200, { requests: [LATE_ITEM, LATE_ITEM] }).api, A)).toEqual({ kind: "nepoznato" });
    expect(await readDeadlineRequests(apiAnswering(200, { requests: [LATE_ITEM, bare] }).api, A)).toEqual({ kind: "nepoznato" });
  });
});

const CASES = [
  { kind: "extension", item: ITEM, req: REQ, record: { extensionId: F } },
  { kind: "late_exception", item: LATE_ITEM, req: LATE_REQ, record: { exceptionId: F } },
] as const;

describe.each(CASES)("decideDeadlineRequest, $kind (teacher.extension-request-decision.post)", ({ kind, item, req, record }) => {
  const approve = { decision: "approve", reasonId: "justified", response: "" } as const;
  const target = { id: item.id, kind };
  const decided = { decidedBy: T, decidedAt: "2026-12-10T10:00:00.000Z" };
  const approvedItem = { ...item, ...decided, ...record, state: "approved" };
  const declinedItem = { ...item, ...decided, state: "declined" };

  it("names the kind and is odluceno only for the answer naming this request in the state asked for (B-6)", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: approvedItem });
    expect(await decideDeadlineRequest(api, A, target, approve)).toEqual({ kind: "odluceno", request: { ...req, ...decided, state: "approved", recordId: F } });
    expect(new URL(String(fetchImpl.mock.calls[0]![0])).pathname).toBe(`/api/v1/teacher/assignments/${A}/extension-requests/${item.id}/decision`);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ decision: "approve", reasonId: "justified", kind });
    const otherKind = kind === "extension" ? "late_exception" : "extension";
    const { kind: _kind, ...bare } = approvedItem;
    for (const request of [item, { ...approvedItem, id: S }, { ...approvedItem, kind: otherKind }, bare]) {
      expect(await decideDeadlineRequest(apiAnswering(200, { request }).api, A, target, approve)).toEqual({ kind: "nepoznato" });
    }
    expect(await decideDeadlineRequest(apiAnswering(200, { request: approvedItem }).api, A, target, { decision: "decline", response: "" })).toEqual({ kind: "nepoznato" });
  });
  it("names the kind when it declines too", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: declinedItem });
    expect(await decideDeadlineRequest(api, A, target, { decision: "decline", response: " Rok ostaje. " })).toMatchObject({ kind: "odluceno" });
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ decision: "decline", response: "Rok ostaje.", kind });
  });
  it("does not send an unsendable decision", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: approvedItem });
    expect(await decideDeadlineRequest(api, A, target, { decision: "approve", reasonId: "", response: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("tells a decided request (409), a refused time (422), another teacher's request (404) and a lost session apart", async () => {
    expect(await decideDeadlineRequest(apiAnswering(409, ERROR("conflict", 409)).api, A, target, approve)).toEqual({ kind: "greska", code: "already_decided" });
    expect(await decideDeadlineRequest(apiAnswering(422, ERROR("invalid_input", 422)).api, A, target, approve)).toEqual({ kind: "greska", code: "invalid" });
    expect(await decideDeadlineRequest(apiAnswering(404, ERROR("not_found", 404)).api, A, target, approve)).toEqual({ kind: "greska", code: "not_found" });
    expect(await decideDeadlineRequest(apiAnswering(401, ERROR("unauthorized", 401)).api, A, target, approve)).toEqual({ kind: "session-expired" });
    expect(await decideDeadlineRequest(apiAnswering(503, ERROR("unavailable", 503)).api, A, target, approve)).toEqual({ kind: "nepoznato" });
  });
});

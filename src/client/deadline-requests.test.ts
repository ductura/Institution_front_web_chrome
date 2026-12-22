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
  id: R, studentId: S, kind: "extension", proposedAt: "2026-12-27T22:59:00.000Z", reason: "Bolest u obitelji.", state: "pending",
  response: null, decidedBy: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null, recordId: null,
};

function apiAnswering(status: number, body: unknown) {
  const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { api: createApi({ baseUrl: BASE_URL, fetchImpl }), fetchImpl };
}
const ERROR = (code: string, status: number) => ({ error: code, code, messageKey: "errors.x", status, requestId: T });

// ARH-E1: an extension comes from the extension contract (note + reasonId, extensionId); a late submission from the old list.
const L = "00000000-0000-4000-8000-0000000000b2";
const EXT_ITEM = {
  id: R, studentId: S, reasonId: "justified", note: "Bolest u obitelji.", proposedAt: "2026-12-27T22:59:00.000Z", state: "pending",
  response: null, decidedBy: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null, extensionId: null,
};
const EXT_REQ = { ...REQ, reasonId: "justified" };
const LATE_REQ = { ...REQ, id: L, kind: "late_exception", createdAt: "2026-12-09T09:00:00.000Z" };

/** Answers each path ending as given: [status, body]. */
function apiRouting(routes: Record<string, readonly [number, unknown]>) {
  const fetchImpl = vi.fn(async (url: URL | RequestInfo, _init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    const hit = Object.entries(routes).find(([end]) => path.endsWith(end));
    const [status, body] = hit ? hit[1] : [500, ERROR("unavailable", 500)];
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  return { api: createApi({ baseUrl: BASE_URL, fetchImpl }), fetchImpl };
}
const lists = (ext: readonly [number, unknown], late: readonly [number, unknown]) =>
  apiRouting({ [`/teacher/assignments/${A}/extension-requests`]: ext, [`/teacher/assignments/${A}/deadline-requests`]: late });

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

describe("readDeadlineRequests", () => {
  it("reads extensions from the extension contract with the student's reason, late submissions from the old list, oldest first", async () => {
    // The old list also names the extension (same requests); only its late submissions are taken from it.
    const { api, fetchImpl } = lists([200, { requests: [EXT_ITEM] }], [200, { requests: [REQ, LATE_REQ] }]);
    expect(await readDeadlineRequests(api, A)).toEqual({ kind: "ready", requests: [LATE_REQ, EXT_REQ] });
    const urls = fetchImpl.mock.calls.map((c) => new URL(String(c[0])).pathname).sort();
    expect(urls).toEqual([`/api/v1/teacher/assignments/${A}/deadline-requests`, `/api/v1/teacher/assignments/${A}/extension-requests`]);
  });
  it("maps the extension contract: note is the reason, extensionId the record, an absent reason stays null", async () => {
    const approved = { ...EXT_ITEM, reasonId: null, state: "approved", extensionId: "00000000-0000-4000-8000-0000000000f1" };
    const read = await readDeadlineRequests(lists([200, { requests: [approved] }], [200, { requests: [] }]).api, A);
    expect(read).toEqual({ kind: "ready", requests: [{ ...REQ, reasonId: null, state: "approved", recordId: "00000000-0000-4000-8000-0000000000f1" }] });
  });
  it("says session-expired, not_found and unknown when either read fails, never a partial or empty list", async () => {
    const ok = [200, { requests: [] }] as const;
    expect(await readDeadlineRequests(lists([401, ERROR("unauthorized", 401)], ok).api, A)).toEqual({ kind: "session-expired" });
    expect(await readDeadlineRequests(lists(ok, [401, ERROR("unauthorized", 401)]).api, A)).toEqual({ kind: "session-expired" });
    expect(await readDeadlineRequests(lists([404, ERROR("not_found", 404)], ok).api, A)).toEqual({ kind: "greska", code: "not_found" });
    expect(await readDeadlineRequests(lists([503, ERROR("unavailable", 503)], ok).api, A)).toEqual({ kind: "nepoznato" });
    expect(await readDeadlineRequests(lists(ok, [503, ERROR("unavailable", 503)]).api, A)).toEqual({ kind: "nepoznato" });
  });
  it("is unknown when a request is listed twice", async () => {
    expect(await readDeadlineRequests(lists([200, { requests: [EXT_ITEM, EXT_ITEM] }], [200, { requests: [] }]).api, A)).toEqual({ kind: "nepoznato" });
    expect(await readDeadlineRequests(lists([200, { requests: [] }], [200, { requests: [LATE_REQ, LATE_REQ] }]).api, A)).toEqual({ kind: "nepoznato" });
  });
});

describe("decideDeadlineRequest, an extension (teacher.extension-request-decision.post)", () => {
  const approve = { decision: "approve", reasonId: "justified", response: "" } as const;
  const target = { id: R, kind: "extension" } as const;
  const approvedItem = { ...EXT_ITEM, state: "approved", decidedBy: T, decidedAt: "2026-12-10T10:00:00.000Z", extensionId: "00000000-0000-4000-8000-0000000000f1" };
  const approved = { ...EXT_REQ, state: "approved", decidedBy: T, decidedAt: "2026-12-10T10:00:00.000Z", recordId: "00000000-0000-4000-8000-0000000000f1" };

  it("is odluceno only for the answer naming this request in the state asked for (B-6)", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: approvedItem });
    expect(await decideDeadlineRequest(api, A, target, approve)).toEqual({ kind: "odluceno", request: approved });
    expect(new URL(String(fetchImpl.mock.calls[0]![0])).pathname).toBe(`/api/v1/teacher/assignments/${A}/extension-requests/${R}/decision`);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ decision: "approve", reasonId: "justified" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: EXT_ITEM }).api, A, target, approve)).toEqual({ kind: "nepoznato" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: { ...approvedItem, id: S } }).api, A, target, approve)).toEqual({ kind: "nepoznato" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: approvedItem }).api, A, target, { decision: "decline", response: "" })).toEqual({ kind: "nepoznato" });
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

describe("decideDeadlineRequest, a late submission (teacher.deadline-request-decision.post)", () => {
  const approve = { decision: "approve", reasonId: "justified", response: "" } as const;
  const target = { id: L, kind: "late_exception" } as const;
  const approved = { ...LATE_REQ, state: "approved", decidedBy: T, decidedAt: "2026-12-10T10:00:00.000Z", recordId: "00000000-0000-4000-8000-0000000000f1" };

  it("is odluceno only for the answer naming this request in the state asked for (B-6)", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: approved });
    expect(await decideDeadlineRequest(api, A, target, approve)).toEqual({ kind: "odluceno", request: approved });
    expect(String(fetchImpl.mock.calls[0]![0])).toContain(`/teacher/assignments/${A}/deadline-requests/${L}/decision`);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ decision: "approve", reasonId: "justified" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: LATE_REQ }).api, A, target, approve)).toEqual({ kind: "nepoznato" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: { ...approved, kind: "extension" } }).api, A, target, approve)).toEqual({ kind: "nepoznato" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: { ...approved, id: S } }).api, A, target, approve)).toEqual({ kind: "nepoznato" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: approved }).api, A, target, { decision: "decline", response: "" })).toEqual({ kind: "nepoznato" });
  });
  it("does not send an unsendable decision", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: approved });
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

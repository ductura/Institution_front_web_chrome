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
  it("returns the requests the server lists", async () => {
    const { api } = apiAnswering(200, { requests: [REQ] });
    expect(await readDeadlineRequests(api, A)).toEqual({ kind: "ready", requests: [REQ] });
  });
  it("says session-expired, not_found and unknown, never an empty list", async () => {
    expect(await readDeadlineRequests(apiAnswering(401, ERROR("unauthorized", 401)).api, A)).toEqual({ kind: "session-expired" });
    expect(await readDeadlineRequests(apiAnswering(404, ERROR("not_found", 404)).api, A)).toEqual({ kind: "greska", code: "not_found" });
    expect(await readDeadlineRequests(apiAnswering(503, ERROR("unavailable", 503)).api, A)).toEqual({ kind: "nepoznato" });
  });
  it("is unknown when a request is listed twice", async () => {
    expect(await readDeadlineRequests(apiAnswering(200, { requests: [REQ, REQ] }).api, A)).toEqual({ kind: "nepoznato" });
  });
});

describe("decideDeadlineRequest", () => {
  const approve = { decision: "approve", reasonId: "justified", response: "" } as const;
  const approved = { ...REQ, state: "approved", decidedBy: T, decidedAt: "2026-12-10T10:00:00.000Z", recordId: "00000000-0000-4000-8000-0000000000f1" };

  it("is odluceno only for the answer naming this request in the state asked for (B-6)", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: approved });
    expect(await decideDeadlineRequest(api, A, R, approve)).toEqual({ kind: "odluceno", request: approved });
    expect(String(fetchImpl.mock.calls[0]![0])).toContain(`/teacher/assignments/${A}/deadline-requests/${R}/decision`);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ decision: "approve", reasonId: "justified" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: REQ }).api, A, R, approve)).toEqual({ kind: "nepoznato" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: { ...approved, id: S } }).api, A, R, approve)).toEqual({ kind: "nepoznato" });
    expect(await decideDeadlineRequest(apiAnswering(200, { request: approved }).api, A, R, { decision: "decline", response: "" })).toEqual({ kind: "nepoznato" });
  });
  it("does not send an unsendable decision", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: approved });
    expect(await decideDeadlineRequest(api, A, R, { decision: "approve", reasonId: "", response: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("tells a decided request (409), a refused time (422), another teacher's request (404) and a lost session apart", async () => {
    expect(await decideDeadlineRequest(apiAnswering(409, ERROR("conflict", 409)).api, A, R, approve)).toEqual({ kind: "greska", code: "already_decided" });
    expect(await decideDeadlineRequest(apiAnswering(422, ERROR("invalid_input", 422)).api, A, R, approve)).toEqual({ kind: "greska", code: "invalid" });
    expect(await decideDeadlineRequest(apiAnswering(404, ERROR("not_found", 404)).api, A, R, approve)).toEqual({ kind: "greska", code: "not_found" });
    expect(await decideDeadlineRequest(apiAnswering(401, ERROR("unauthorized", 401)).api, A, R, approve)).toEqual({ kind: "session-expired" });
    expect(await decideDeadlineRequest(apiAnswering(503, ERROR("unavailable", 503)).api, A, R, approve)).toEqual({ kind: "nepoznato" });
  });
});

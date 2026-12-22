import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import {
  fileDeadlineRequest, latestRequest, pendingRequest, readStudentRequests, requestBody, withdrawDeadlineRequest,
} from "./student-deadline-requests";

// Every id and date below is invented.
const BASE_URL = "https://ductura.example.invalid";
const A = "00000000-0000-4000-8000-0000000000a1";
const T = "00000000-0000-4000-8000-0000000000c1";
const R = "00000000-0000-4000-8000-0000000000b1";
const PROPOSED = "2026-12-27T22:59:00.000Z";
const KEY = "00000000-0000-4000-8000-0000000000d1";
// ARH-E1: both kinds go through the extension contract, whose item carries the note and the reason from the closed list.
const ITEM = { id: R, kind: "extension", reasonId: "justified", note: "Bolest u obitelji.", proposedAt: PROPOSED, state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null } as const;
const REQ = { id: R, kind: "extension", proposedAt: PROPOSED, reason: "Bolest u obitelji.", reasonId: "justified", state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null } as const;

function apiAnswering(status: number, body: unknown) {
  const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { api: createApi({ baseUrl: BASE_URL, fetchImpl }), fetchImpl };
}
const ERROR = (code: string, status: number) => ({ error: code, code, messageKey: "errors.x", status, requestId: T });
const DRAFT = { kind: "extension", proposedAt: PROPOSED, reason: "  Bolest u obitelji. ", reasonId: "justified", requestKey: KEY } as const;
const KINDS = ["extension", "late_exception"] as const;
const other = (kind: (typeof KINDS)[number]) => (kind === "extension" ? "late_exception" : "extension");
const urlOf = (fetchImpl: ReturnType<typeof apiAnswering>["fetchImpl"]) => String(fetchImpl.mock.calls[0]![0]);
const bodyOf = (fetchImpl: ReturnType<typeof apiAnswering>["fetchImpl"]) => JSON.parse(String(fetchImpl.mock.calls[0]![1]!.body));

describe.each(KINDS)("requestBody, %s", (kind) => {
  const draft = { ...DRAFT, kind };
  it("trims the note and names the kind, the reason, the date and the request key", () => {
    expect(requestBody(draft)).toEqual({ kind, reasonId: "justified", note: "Bolest u obitelji.", proposedAt: PROPOSED, requestKey: KEY });
  });
  it("refuses what cannot be sent as typed", () => {
    expect(requestBody({ ...draft, reason: "   " })).toBeNull();
    expect(requestBody({ ...draft, reason: "x".repeat(501) })).toBeNull();
    expect(requestBody({ ...draft, reason: "a\u0000b" })).toBeNull();
    expect(requestBody({ ...draft, proposedAt: "2026-12-27" })).toBeNull();
    expect(requestBody({ ...draft, proposedAt: "2026-13-45T99:99:99.000Z" })).toBeNull();
  });
  it("refuses a draft without a reason from the list or without a request key", () => {
    expect(requestBody({ ...draft, reasonId: "" })).toBeNull();
    expect(requestBody({ ...draft, reasonId: "illness" })).toBeNull();
    expect(requestBody({ ...draft, requestKey: "" })).toBeNull();
    expect(requestBody({ ...draft, requestKey: "isti-zahtjev" })).toBeNull();
  });
});

describe("requestBody, the kind", () => {
  it("refuses a kind the contract does not have", () => {
    expect(requestBody({ ...DRAFT, kind: "other" as never })).toBeNull();
  });
});

describe("readStudentRequests (student.extension-requests-second.get)", () => {
  it("reads both kinds from one list and keeps the reason the student named, none included", async () => {
    const late = { ...ITEM, id: T, kind: "late_exception", reasonId: "technical" };
    const { api, fetchImpl } = apiAnswering(200, { requests: [ITEM, late] });
    expect(await readStudentRequests(api, A)).toEqual({ kind: "ready", requests: [REQ, { ...REQ, id: T, kind: "late_exception", reasonId: "technical" }] });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(urlOf(fetchImpl)).toBe(`${BASE_URL}/api/v1/student/assignments/${A}/extension-requests-v2`);
    expect(await readStudentRequests(apiAnswering(200, { requests: [{ ...ITEM, reasonId: null }] }).api, A)).toEqual({ kind: "ready", requests: [{ ...REQ, reasonId: null }] });
    expect(await readStudentRequests(apiAnswering(200, { requests: [] }).api, A)).toEqual({ kind: "ready", requests: [] });
  });
  it("says session-expired, not_found and unknown, never an empty list", async () => {
    expect(await readStudentRequests(apiAnswering(401, ERROR("unauthorized", 401)).api, A)).toEqual({ kind: "session-expired" });
    expect(await readStudentRequests(apiAnswering(404, ERROR("not_found", 404)).api, A)).toEqual({ kind: "greska", code: "not_found" });
    expect(await readStudentRequests(apiAnswering(503, ERROR("unavailable", 503)).api, A)).toEqual({ kind: "nepoznato" });
  });
  it("is unknown when a request is listed twice or an item names no kind", async () => {
    const { kind: _kind, ...bare } = ITEM;
    expect(await readStudentRequests(apiAnswering(200, { requests: [ITEM, ITEM] }).api, A)).toEqual({ kind: "nepoznato" });
    expect(await readStudentRequests(apiAnswering(200, { requests: [bare] }).api, A)).toEqual({ kind: "nepoznato" });
  });
});

describe.each(KINDS)("fileDeadlineRequest, %s (student.extension-request.post)", (kind) => {
  const draft = { ...DRAFT, kind };
  const item = { ...ITEM, kind };
  it("sends the kind, the reason from the list (N-13) and the request key", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: item });
    expect(await fileDeadlineRequest(api, A, draft)).toEqual({ kind: "poslano", request: { ...REQ, kind } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(urlOf(fetchImpl)).toBe(`${BASE_URL}/api/v1/student/assignments/${A}/extension-requests`);
    expect(bodyOf(fetchImpl)).toEqual({ kind, reasonId: "justified", note: "Bolest u obitelji.", proposedAt: PROPOSED, requestKey: KEY });
  });
  it("is poslano only for a pending request of the kind, date and reason sent (B-6)", async () => {
    const { kind: _kind, ...bare } = item;
    const answers = [
      { ...item, state: "approved" }, { ...item, proposedAt: "2027-01-01T00:00:00.000Z" }, { ...item, reasonId: "technical" },
      { ...item, reasonId: null }, { ...item, kind: other(kind) }, bare,
    ];
    for (const request of answers) {
      expect(await fileDeadlineRequest(apiAnswering(201, { request }).api, A, draft)).toEqual({ kind: "nepoznato" });
    }
  });
  it("sends nothing without a reason from the list, a note or a request key", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: item });
    expect(await fileDeadlineRequest(api, A, { ...draft, reasonId: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(await fileDeadlineRequest(api, A, { ...draft, reason: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(await fileDeadlineRequest(api, A, { ...draft, requestKey: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("tells apart session, not found, one already open, a closed deadline, refused input and unknown", async () => {
    expect(await fileDeadlineRequest(apiAnswering(401, ERROR("unauthorized", 401)).api, A, draft)).toEqual({ kind: "session-expired" });
    expect(await fileDeadlineRequest(apiAnswering(404, ERROR("not_found", 404)).api, A, draft)).toEqual({ kind: "greska", code: "not_found" });
    expect(await fileDeadlineRequest(apiAnswering(409, ERROR("conflict", 409)).api, A, draft)).toEqual({ kind: "greska", code: "already_open" });
    expect(await fileDeadlineRequest(apiAnswering(409, ERROR("not_open", 409)).api, A, draft)).toEqual({ kind: "greska", code: "not_open" });
    expect(await fileDeadlineRequest(apiAnswering(422, ERROR("invalid_input", 422)).api, A, draft)).toEqual({ kind: "greska", code: "invalid" });
    expect(await fileDeadlineRequest(apiAnswering(503, ERROR("unavailable", 503)).api, A, draft)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { nesto: 1 }).api, A, draft)).toEqual({ kind: "nepoznato" });
  });
});

describe.each(KINDS)("withdrawDeadlineRequest, %s (student.extension-request.delete)", (kind) => {
  const item = { ...ITEM, kind };
  it("is povuceno only for this request in the withdrawn state (B-6)", async () => {
    const { api, fetchImpl } = apiAnswering(200, { request: { ...item, state: "withdrawn" } });
    expect(await withdrawDeadlineRequest(api, A, R)).toEqual({ kind: "povuceno", request: { ...REQ, kind, state: "withdrawn" } });
    expect(urlOf(fetchImpl)).toBe(`${BASE_URL}/api/v1/student/assignments/${A}/extension-requests/${R}`);
    expect(fetchImpl.mock.calls[0]![1]!.method).toBe("DELETE");
    expect(await withdrawDeadlineRequest(apiAnswering(200, { request: item }).api, A, R)).toEqual({ kind: "nepoznato" });
    expect(await withdrawDeadlineRequest(apiAnswering(200, { request: { ...item, id: T, state: "withdrawn" } }).api, A, R)).toEqual({ kind: "nepoznato" });
  });
  it("tells apart session, not found, already answered and unknown", async () => {
    expect(await withdrawDeadlineRequest(apiAnswering(401, ERROR("unauthorized", 401)).api, A, R)).toEqual({ kind: "session-expired" });
    expect(await withdrawDeadlineRequest(apiAnswering(404, ERROR("not_found", 404)).api, A, R)).toEqual({ kind: "greska", code: "not_found" });
    expect(await withdrawDeadlineRequest(apiAnswering(409, ERROR("conflict", 409)).api, A, R)).toEqual({ kind: "greska", code: "already_decided" });
    expect(await withdrawDeadlineRequest(apiAnswering(503, ERROR("unavailable", 503)).api, A, R)).toEqual({ kind: "nepoznato" });
  });
});

describe("pendingRequest and latestRequest", () => {
  const older = { ...REQ, id: T, state: "declined", createdAt: "2026-12-01T09:00:00.000Z" } as const;
  it("finds the waiting one and the newest of either kind", () => {
    expect(pendingRequest([older, REQ])).toBe(REQ);
    expect(pendingRequest([older])).toBeNull();
    expect(pendingRequest([REQ], "late_exception")).toBeNull();
    expect(latestRequest([older, REQ])).toBe(REQ);
    const late = { ...REQ, kind: "late_exception", state: "declined", createdAt: "2027-01-05T09:00:00.000Z" } as const;
    expect(latestRequest([late, older, REQ])).toBe(late);
    expect(latestRequest([])).toBeNull();
  });
});

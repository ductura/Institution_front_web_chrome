import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import {
  extensionBody, fileDeadlineRequest, latestRequest, pendingRequest, readRequestsOf, readStudentExtensionRequests,
  readStudentRequests, requestBody, withdrawDeadlineRequest,
} from "./student-deadline-requests";

// Every id and date below is invented.
const BASE_URL = "https://ductura.example.invalid";
const A = "00000000-0000-4000-8000-0000000000a1";
const T = "00000000-0000-4000-8000-0000000000c1";
const R = "00000000-0000-4000-8000-0000000000b1";
const PROPOSED = "2026-12-27T22:59:00.000Z";
const REQ = { id: R, kind: "extension", proposedAt: PROPOSED, reason: "Bolest u obitelji.", state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null } as const;

function apiAnswering(status: number, body: unknown) {
  const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { api: createApi({ baseUrl: BASE_URL, fetchImpl }), fetchImpl };
}
const ERROR = (code: string, status: number) => ({ error: code, code, messageKey: "errors.x", status, requestId: T });
const DRAFT = { kind: "extension", proposedAt: PROPOSED, reason: "  Bolest u obitelji. " } as const;
// ARH-E1: a request for a longer deadline names a reason from the closed list and goes through the extension contract.
const EXT_DRAFT = { ...DRAFT, reasonId: "justified" } as const;
const EXT_ITEM = { id: R, reasonId: "justified", note: "Bolest u obitelji.", proposedAt: PROPOSED, state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null } as const;
const EXT_REQ = { ...REQ, reasonId: "justified" } as const;
// A late submission stays on the old route (the extension contract has none).
const LATE_DRAFT = { ...DRAFT, kind: "late_exception" } as const;
const LATE_REQ = { ...REQ, kind: "late_exception" } as const;
const urlOf = (fetchImpl: ReturnType<typeof apiAnswering>["fetchImpl"]) => String(fetchImpl.mock.calls[0]![0]);
const bodyOf = (fetchImpl: ReturnType<typeof apiAnswering>["fetchImpl"]) => JSON.parse(String(fetchImpl.mock.calls[0]![1]!.body));

describe("requestBody", () => {
  it("trims the reason and keeps kind and date", () => {
    expect(requestBody(DRAFT)).toEqual({ kind: "extension", proposedAt: PROPOSED, reason: "Bolest u obitelji." });
  });
  it("refuses what cannot be sent as typed", () => {
    expect(requestBody({ ...DRAFT, reason: "   " })).toBeNull();
    expect(requestBody({ ...DRAFT, reason: "x".repeat(501) })).toBeNull();
    expect(requestBody({ ...DRAFT, reason: "a\u0000b" })).toBeNull();
    expect(requestBody({ ...DRAFT, proposedAt: "2026-12-27" })).toBeNull();
    expect(requestBody({ ...DRAFT, proposedAt: "2026-13-45T99:99:99.000Z" })).toBeNull();
  });
});

describe("readStudentRequests", () => {
  it("returns the requests the server lists, none included", async () => {
    expect(await readStudentRequests(apiAnswering(200, { requests: [REQ] }).api, A)).toEqual({ kind: "ready", requests: [REQ] });
    expect(await readStudentRequests(apiAnswering(200, { requests: [] }).api, A)).toEqual({ kind: "ready", requests: [] });
  });
  it("says session-expired, not_found and unknown, never an empty list", async () => {
    expect(await readStudentRequests(apiAnswering(401, ERROR("unauthorized", 401)).api, A)).toEqual({ kind: "session-expired" });
    expect(await readStudentRequests(apiAnswering(404, ERROR("not_found", 404)).api, A)).toEqual({ kind: "greska", code: "not_found" });
    expect(await readStudentRequests(apiAnswering(503, ERROR("unavailable", 503)).api, A)).toEqual({ kind: "nepoznato" });
  });
  it("is unknown when a request is listed twice", async () => {
    expect(await readStudentRequests(apiAnswering(200, { requests: [REQ, REQ] }).api, A)).toEqual({ kind: "nepoznato" });
  });
});

describe("extensionBody", () => {
  it("sends the reason from the list, the note trimmed and the date", () => {
    expect(extensionBody(EXT_DRAFT)).toEqual({ reasonId: "justified", note: "Bolest u obitelji.", proposedAt: PROPOSED });
  });
  it("refuses a draft without a reason from the list, or of the other kind", () => {
    expect(extensionBody(DRAFT)).toBeNull();
    expect(extensionBody({ ...EXT_DRAFT, reasonId: "illness" })).toBeNull();
    expect(extensionBody({ ...EXT_DRAFT, reason: " " })).toBeNull();
    expect(extensionBody({ ...EXT_DRAFT, kind: "late_exception" })).toBeNull();
  });
});

describe("readStudentExtensionRequests", () => {
  it("reads student.extension-requests.get and keeps the reason the student named", async () => {
    const { api, fetchImpl } = apiAnswering(200, { requests: [EXT_ITEM] });
    expect(await readStudentExtensionRequests(api, A)).toEqual({ kind: "ready", requests: [EXT_REQ] });
    expect(urlOf(fetchImpl)).toBe(`${BASE_URL}/api/v1/student/assignments/${A}/extension-requests`);
    const old = { ...EXT_ITEM, reasonId: null };
    expect(await readStudentExtensionRequests(apiAnswering(200, { requests: [old] }).api, A)).toEqual({ kind: "ready", requests: [{ ...REQ, reasonId: null }] });
  });
  it("says session-expired, not_found and unknown, never an empty list", async () => {
    expect(await readStudentExtensionRequests(apiAnswering(401, ERROR("unauthorized", 401)).api, A)).toEqual({ kind: "session-expired" });
    expect(await readStudentExtensionRequests(apiAnswering(404, ERROR("not_found", 404)).api, A)).toEqual({ kind: "greska", code: "not_found" });
    expect(await readStudentExtensionRequests(apiAnswering(503, ERROR("unavailable", 503)).api, A)).toEqual({ kind: "nepoznato" });
    expect(await readStudentExtensionRequests(apiAnswering(200, { requests: [EXT_ITEM, EXT_ITEM] }).api, A)).toEqual({ kind: "nepoznato" });
  });
  it("is the page's read of an extension; a late submission still reads the old list", async () => {
    const ext = apiAnswering(200, { requests: [] });
    await readRequestsOf(ext.api, A, "extension");
    expect(urlOf(ext.fetchImpl)).toContain("/extension-requests");
    const late = apiAnswering(200, { requests: [] });
    await readRequestsOf(late.api, A, "late_exception");
    expect(urlOf(late.fetchImpl)).toContain("/deadline-requests");
  });
});

describe("fileDeadlineRequest, a longer deadline (student.extension-request.post)", () => {
  it("sends the reason from the list to the extension route (N-13)", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: EXT_ITEM });
    expect(await fileDeadlineRequest(api, A, EXT_DRAFT)).toEqual({ kind: "poslano", request: EXT_REQ });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(urlOf(fetchImpl)).toBe(`${BASE_URL}/api/v1/student/assignments/${A}/extension-requests`);
    expect(bodyOf(fetchImpl)).toEqual({ reasonId: "justified", note: "Bolest u obitelji.", proposedAt: PROPOSED });
  });
  it("is poslano only for a pending request of the date and reason sent (B-6)", async () => {
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...EXT_ITEM, state: "approved" } }).api, A, EXT_DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...EXT_ITEM, proposedAt: "2027-01-01T00:00:00.000Z" } }).api, A, EXT_DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...EXT_ITEM, reasonId: "technical" } }).api, A, EXT_DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...EXT_ITEM, reasonId: null } }).api, A, EXT_DRAFT)).toEqual({ kind: "nepoznato" });
  });
  it("sends nothing without a reason from the list or with an empty note", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: EXT_ITEM });
    expect(await fileDeadlineRequest(api, A, DRAFT)).toEqual({ kind: "greska", code: "invalid" });
    expect(await fileDeadlineRequest(api, A, { ...EXT_DRAFT, reason: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("tells apart session, not found, one already open, a deadline that passed, refused input and unknown", async () => {
    expect(await fileDeadlineRequest(apiAnswering(401, ERROR("unauthorized", 401)).api, A, EXT_DRAFT)).toEqual({ kind: "session-expired" });
    expect(await fileDeadlineRequest(apiAnswering(404, ERROR("not_found", 404)).api, A, EXT_DRAFT)).toEqual({ kind: "greska", code: "not_found" });
    expect(await fileDeadlineRequest(apiAnswering(409, ERROR("conflict", 409)).api, A, EXT_DRAFT)).toEqual({ kind: "greska", code: "already_open" });
    expect(await fileDeadlineRequest(apiAnswering(409, ERROR("not_open", 409)).api, A, EXT_DRAFT)).toEqual({ kind: "greska", code: "not_open" });
    expect(await fileDeadlineRequest(apiAnswering(422, ERROR("invalid_input", 422)).api, A, EXT_DRAFT)).toEqual({ kind: "greska", code: "invalid" });
    expect(await fileDeadlineRequest(apiAnswering(503, ERROR("unavailable", 503)).api, A, EXT_DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { nesto: 1 }).api, A, EXT_DRAFT)).toEqual({ kind: "nepoznato" });
  });
});

describe("fileDeadlineRequest, a late submission (student.deadline-request.post)", () => {
  it("is poslano only for a pending request of the kind and date sent (B-6)", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: LATE_REQ });
    expect(await fileDeadlineRequest(api, A, LATE_DRAFT)).toEqual({ kind: "poslano", request: LATE_REQ });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(urlOf(fetchImpl)).toBe(`${BASE_URL}/api/v1/student/assignments/${A}/deadline-requests`);
    expect(bodyOf(fetchImpl)).toEqual({ kind: "late_exception", proposedAt: PROPOSED, reason: "Bolest u obitelji." });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...LATE_REQ, state: "approved" } }).api, A, LATE_DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: REQ }).api, A, LATE_DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...LATE_REQ, proposedAt: "2027-01-01T00:00:00.000Z" } }).api, A, LATE_DRAFT)).toEqual({ kind: "nepoznato" });
  });
  it("sends nothing for a draft that cannot be sent", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: LATE_REQ });
    expect(await fileDeadlineRequest(api, A, { ...LATE_DRAFT, reason: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("tells apart session, not found, one already open, refused input and unknown", async () => {
    expect(await fileDeadlineRequest(apiAnswering(401, ERROR("unauthorized", 401)).api, A, LATE_DRAFT)).toEqual({ kind: "session-expired" });
    expect(await fileDeadlineRequest(apiAnswering(404, ERROR("not_found", 404)).api, A, LATE_DRAFT)).toEqual({ kind: "greska", code: "not_found" });
    expect(await fileDeadlineRequest(apiAnswering(409, ERROR("conflict", 409)).api, A, LATE_DRAFT)).toEqual({ kind: "greska", code: "already_open" });
    expect(await fileDeadlineRequest(apiAnswering(422, ERROR("invalid_input", 422)).api, A, LATE_DRAFT)).toEqual({ kind: "greska", code: "invalid" });
    expect(await fileDeadlineRequest(apiAnswering(503, ERROR("unavailable", 503)).api, A, LATE_DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(200, { nesto: 1 }).api, A, LATE_DRAFT)).toEqual({ kind: "nepoznato" });
  });
});

describe("withdrawDeadlineRequest", () => {
  it("is povuceno only for this request in the withdrawn state (B-6)", async () => {
    expect(await withdrawDeadlineRequest(apiAnswering(200, { request: { ...REQ, state: "withdrawn" } }).api, A, R)).toMatchObject({ kind: "povuceno" });
    expect(await withdrawDeadlineRequest(apiAnswering(200, { request: REQ }).api, A, R)).toEqual({ kind: "nepoznato" });
    expect(await withdrawDeadlineRequest(apiAnswering(200, { request: { ...REQ, id: T, state: "withdrawn" } }).api, A, R)).toEqual({ kind: "nepoznato" });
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
  it("finds the waiting one and the newest of a kind", () => {
    expect(pendingRequest([older, REQ])).toBe(REQ);
    expect(pendingRequest([older])).toBeNull();
    expect(pendingRequest([REQ], "late_exception")).toBeNull();
    expect(latestRequest([older, REQ], "extension")).toBe(REQ);
    expect(latestRequest([older, REQ], "late_exception")).toBeNull();
  });
});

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
const REQ = { id: R, kind: "extension", proposedAt: PROPOSED, reason: "Bolest u obitelji.", state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null } as const;

function apiAnswering(status: number, body: unknown) {
  const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { api: createApi({ baseUrl: BASE_URL, fetchImpl }), fetchImpl };
}
const ERROR = (code: string, status: number) => ({ error: code, code, messageKey: "errors.x", status, requestId: T });
const DRAFT = { kind: "extension", proposedAt: PROPOSED, reason: "  Bolest u obitelji. " } as const;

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

describe("fileDeadlineRequest", () => {
  it("is poslano only for a pending request of the kind and date sent (B-6)", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: REQ });
    expect(await fileDeadlineRequest(api, A, DRAFT)).toEqual({ kind: "poslano", request: REQ });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...REQ, state: "approved" } }).api, A, DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...REQ, kind: "late_exception" } }).api, A, DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(201, { request: { ...REQ, proposedAt: "2027-01-01T00:00:00.000Z" } }).api, A, DRAFT)).toEqual({ kind: "nepoznato" });
  });
  it("sends nothing for a draft that cannot be sent", async () => {
    const { api, fetchImpl } = apiAnswering(201, { request: REQ });
    expect(await fileDeadlineRequest(api, A, { ...DRAFT, reason: "" })).toEqual({ kind: "greska", code: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("tells apart session, not found, one already open, refused input and unknown", async () => {
    expect(await fileDeadlineRequest(apiAnswering(401, ERROR("unauthorized", 401)).api, A, DRAFT)).toEqual({ kind: "session-expired" });
    expect(await fileDeadlineRequest(apiAnswering(404, ERROR("not_found", 404)).api, A, DRAFT)).toEqual({ kind: "greska", code: "not_found" });
    expect(await fileDeadlineRequest(apiAnswering(409, ERROR("conflict", 409)).api, A, DRAFT)).toEqual({ kind: "greska", code: "already_open" });
    expect(await fileDeadlineRequest(apiAnswering(422, ERROR("invalid_input", 422)).api, A, DRAFT)).toEqual({ kind: "greska", code: "invalid" });
    expect(await fileDeadlineRequest(apiAnswering(503, ERROR("unavailable", 503)).api, A, DRAFT)).toEqual({ kind: "nepoznato" });
    expect(await fileDeadlineRequest(apiAnswering(200, { nesto: 1 }).api, A, DRAFT)).toEqual({ kind: "nepoznato" });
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

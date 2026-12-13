import { describe, expect, it } from "vitest";

import { isRequestName, parseFacultyRequests, readFacultyRequests, sendFacultyRequest } from "./requests";

const answer = (status: number, body?: unknown) => ((async () => body === undefined ? new Response(null, { status }) : new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as unknown as typeof fetch);

describe("sendFacultyRequest", () => {
  it("rejects a blank, over-long or '@' name without calling the server", async () => {
    let calls = 0;
    const fetchImpl = (async () => { calls += 1; return new Response(null, { status: 204 }); }) as unknown as typeof fetch;
    for (const bad of ["", "   ", "x".repeat(161), "ime@primjer.hr", "a\u0000b"]) {
      expect(isRequestName(bad)).toBe(false);
      expect(await sendFacultyRequest(bad, { baseUrl: "http://localhost", fetchImpl: fetchImpl })).toEqual({ kind: "invalid" });
    }
    expect(calls).toBe(0);
    expect(isRequestName("Fakultet C")).toBe(true);
  });
  it("maps the server's answers and never reads a refusal as sent", async () => {
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: answer(204) })).toEqual({ kind: "sent" });
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: answer(401, { error: "unauthorized" }) })).toEqual({ kind: "signedOut" });
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: answer(422, { error: "invalid_input" }) })).toEqual({ kind: "invalid" });
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: answer(429, { error: "too_many_attempts" }) })).toEqual({ kind: "tooMany" });
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: answer(503, { error: "unavailable" }) })).toEqual({ kind: "unavailable" });
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: (async () => { throw new Error("offline"); }) as unknown as typeof fetch })).toEqual({ kind: "unavailable" });
  });
});

describe("readFacultyRequests", () => {
  const row = { facultyName: "Fakultet C", studyName: null, requestCount: 2, firstRequestedOn: "2026-12-01", lastRequestedOn: "2026-12-02" };
  it("reads the list, 403 as denied and a wrong shape as unavailable (not as an empty list)", async () => {
    expect(await readFacultyRequests({ baseUrl: "http://localhost", fetchImpl: answer(200, { requests: [row] }) })).toEqual({ kind: "ready", requests: [row] });
    expect(await readFacultyRequests({ baseUrl: "http://localhost", fetchImpl: answer(200, { requests: [] }) })).toEqual({ kind: "ready", requests: [] });
    expect(await readFacultyRequests({ baseUrl: "http://localhost", fetchImpl: answer(403, { error: "forbidden" }) })).toEqual({ kind: "denied" });
    expect(await readFacultyRequests({ baseUrl: "http://localhost", fetchImpl: answer(401, { error: "unauthorized" }) })).toEqual({ kind: "signedOut" });
    expect(await readFacultyRequests({ baseUrl: "http://localhost", fetchImpl: answer(200, { requests: [{ ...row, requestCount: 0 }] }) })).toEqual({ kind: "unavailable" });
  });
  it("parses strictly", () => {
    expect(parseFacultyRequests({})).toBeNull();
    expect(parseFacultyRequests({ requests: [{ ...row, firstRequestedOn: "1.12." }] })).toBeNull();
    expect(parseFacultyRequests({ requests: [{ ...row, studyName: "" }] })).toBeNull();
  });
});

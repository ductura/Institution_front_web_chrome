import { describe, expect, it } from "vitest";

import { isRequestName, sendFacultyRequest } from "./requests";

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
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: answer(503, { error: "unavailable" }) })).toEqual({ kind: "unconfirmed" });
    expect(await sendFacultyRequest("Fakultet C", { baseUrl: "http://localhost", fetchImpl: (async () => { throw new Error("offline"); }) as unknown as typeof fetch })).toEqual({ kind: "unconfirmed" });
  });
  it("repeats the same request with the same key while its outcome is unknown, and takes a new one after a 422", async () => {
    const bodies: { facultyName: string; studyName: null; requestKey: string }[] = [];
    const send = (status: number) => sendFacultyRequest("Fakultet D", { baseUrl: "http://localhost", fetchImpl: (async (_: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ error: "x" }), { status, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch });
    for (const status of [503, 500, 422, 503]) await send(status);
    expect(bodies[0]).toEqual({ facultyName: "Fakultet D", studyName: null, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
    expect(bodies[3]!.requestKey).not.toBe(bodies[0]!.requestKey);
  });
  it("after a lost answer every refusal but a sign-out stays unconfirmed", async () => {
    let n = 0;
    for (const [status, kind] of [[429, "unconfirmed"], [403, "unconfirmed"], [422, "unconfirmed"], [401, "signedOut"]] as const) {
      const name = `Fakultet E${n++}`;
      const send = (s: number) => sendFacultyRequest(name, { baseUrl: "http://localhost", fetchImpl: answer(s, { error: "x" }) });
      expect(await send(503)).toEqual({ kind: "unconfirmed" });
      expect(await send(status)).toEqual({ kind });
    }
  });
});

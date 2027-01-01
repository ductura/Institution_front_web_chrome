// @vitest-environment jsdom
// The client takes the address of the server from the page.
import { afterEach, describe, expect, it, vi } from "vitest";

import type { StateRead } from "../../auth/second-factor";
import { decide, readRequests } from "./read";

const ID = "11111111-1111-4111-8111-111111111111";
const REQUEST = { requestId: ID, documentId: "22222222-2222-4222-8222-222222222222", requesterId: "33333333-3333-4333-8333-333333333333", reason: "Ogledni razlog.", createdAt: "2026-12-01T10:00:00.000Z" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const error = (status: number) => json(status, { error: "refused" });
/** Answers in order; the last one repeats. */
const server = (...answers: (() => Response | Promise<Response>)[]) => {
  let calls = 0;
  const fetch = vi.fn(async (..._sent: Parameters<typeof globalThis.fetch>) => answers[Math.min(calls++, answers.length - 1)]!());
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const factor = (over: object): StateRead =>
  ({ kind: "ready", state: { required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 5, locked: false, ...over } });
const port = (read: StateRead) => ({ read: async () => read });

afterEach(() => vi.unstubAllGlobals());

describe("deciding on a request", () => {
  it.each([["approve", "approved"], ["reject", "rejected"]] as const)("%s goes to its own route", async (decision, outcome) => {
    const fetch = server(() => json(200, { outcome }));
    expect(await decide(decision, ID, async () => true, port(factor({})))).toEqual({ kind: "decided" });
    expect(String(fetch.mock.calls[0]![0])).toMatch(new RegExp(`/deletion-requests/${ID}/${decision}$`));
  });
  it.each([[401, "signedOut"], [404, "gone"], [409, "conflict"], [422, "invalid"], [503, "unavailable"]])("%i is %s, without asking for a code", async (status, kind) => {
    const fetch = server(() => error(status));
    const confirm = vi.fn(async () => true);
    expect(await decide("approve", ID, confirm, port(factor({})))).toEqual({ kind });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
  });
  it("a lost connection is not reported as refused", async () => {
    server(() => Promise.reject(new TypeError("network")));
    expect(await decide("reject", ID, async () => true, port(factor({})))).toEqual({ kind: "unavailable" });
  });
  it("a request the client itself refuses never leaves and is reported as refused", async () => {
    const fetch = server(() => json(200, { outcome: "approved" }));
    expect(await decide("approve", "", async () => true, port(factor({})))).toEqual({ kind: "invalid" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("a 403 asks for the code and sends the same decision once more", async () => {
    const fetch = server(() => error(403), () => json(200, { outcome: "rejected" }));
    expect(await decide("reject", ID, async () => true, port(factor({})))).toEqual({ kind: "decided" });
    expect(fetch.mock.calls.map(([to]) => String(to))).toEqual([expect.stringMatching(/reject$/), expect.stringMatching(/reject$/)]);
  });
  it("a 403 that names the factor asks for a fresh code also in a confirmed session (IDN-6)", async () => {
    const fetch = server(() => json(403, { code: "forbidden", reason: "second_factor_required" }), () => json(200, { outcome: "approved" }));
    expect(await decide("approve", ID, async () => true, port(factor({ confirmed: true })))).toEqual({ kind: "decided" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("a second 403 after the code ends there", async () => {
    const fetch = server(() => error(403));
    expect(await decide("approve", ID, async () => true, port(factor({})))).toEqual({ kind: "forbidden" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("a cancelled code sends nothing more", async () => {
    const fetch = server(() => error(403));
    expect(await decide("approve", ID, async () => false, port(factor({})))).toEqual({ kind: "stepUpCancelled" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([["enrol", { totp: "none" }], ["locked", { locked: true }], ["forbidden", { confirmed: true }]])("a 403 with the account's state gives %s", async (kind, state) => {
    server(() => error(403));
    expect(await decide("approve", ID, async () => true, port(factor(state)))).toEqual({ kind });
  });
});

describe("reading the requests", () => {
  it("keeps the server's order", async () => {
    const requests = [REQUEST, { ...REQUEST, requestId: "44444444-4444-4444-8444-444444444444" }];
    server(() => json(200, { requests }));
    expect(await readRequests(async () => true, port(factor({})))).toEqual({ kind: "ok", value: requests });
  });
  it.each([[401, "signedOut"], [403, "denied"], [503, "unavailable"]])("%i is %s", async (status, kind) => {
    const fetch = server(() => error(status));
    const confirm = vi.fn(async () => true);
    expect(await readRequests(confirm, port(factor({ confirmed: true })))).toEqual({ kind });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
  });
  it("a 403 asks for the code and reads once more", async () => {
    server(() => error(403), () => json(200, { requests: [REQUEST] }));
    expect(await readRequests(async () => true, port(factor({})))).toEqual({ kind: "ok", value: [REQUEST] });
  });
  it("a cancelled code reads nothing more", async () => {
    const fetch = server(() => error(403));
    expect(await readRequests(async () => false, port(factor({})))).toEqual({ kind: "stepUpCancelled" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([["enrol", { totp: "none" }], ["locked", { locked: true }]])("a 403 with the account's state gives %s", async (kind, state) => {
    server(() => error(403));
    expect(await readRequests(async () => true, port(factor(state)))).toEqual({ kind });
  });
});

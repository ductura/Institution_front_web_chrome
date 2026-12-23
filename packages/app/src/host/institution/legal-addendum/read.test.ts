// @vitest-environment jsdom
// The client takes the address of the server from the page.
import { afterEach, describe, expect, it, vi } from "vitest";

import type { StateRead } from "../../auth/second-factor";
import { readAddendum, sendProposal } from "./read";

const PROPOSAL = { language: "hr", content: "Ogledni tekst dodatka.", effectiveAt: "2027-01-14T23:00:00.000Z" } as const;
const CREATED = { id: "7", version: 3, contentSha256: "a".repeat(64) };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const error = (status: number) => json(status, { error: "refused" });
/** Answers in order; the last one repeats. */
const server = (...answers: (() => Response | Promise<Response>)[]) => {
  let calls = 0;
  const fetch = vi.fn(async () => answers[Math.min(calls++, answers.length - 1)]!());
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const factor = (over: object): StateRead =>
  ({ kind: "ready", state: { required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 5, locked: false, ...over } });
const port = (read: StateRead) => ({ read: async () => read });

afterEach(() => vi.unstubAllGlobals());

describe("sending a proposal", () => {
  it.each([[401, "signedOut"], [409, "conflict"], [413, "invalid"], [422, "invalid"], [503, "unavailable"]])("%i is %s, without asking for a code", async (status, kind) => {
    const fetch = server(() => error(status));
    const confirm = vi.fn(async () => true);
    expect(await sendProposal(PROPOSAL, confirm, port(factor({})))).toEqual({ kind });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
  });
  it("a lost connection is not reported as refused", async () => {
    server(() => Promise.reject(new TypeError("network")));
    expect(await sendProposal(PROPOSAL, async () => true, port(factor({})))).toEqual({ kind: "unavailable" });
  });
  it("an answer that broke off is not reported as refused: the proposal may be recorded", async () => {
    const fetch = server(() => new Response('{"id":"7","ver', { status: 201, headers: { "content-type": "application/json" } }));
    expect(await sendProposal(PROPOSAL, async () => true, port(factor({})))).toEqual({ kind: "unavailable" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("a proposal the client's own check stops is invalid and never leaves", async () => {
    const fetch = server(() => json(201, CREATED));
    expect(await sendProposal({ ...PROPOSAL, effectiveAt: 5 as unknown as string }, async () => true, port(factor({})))).toEqual({ kind: "invalid" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("an answer nobody can read is not reported as refused either", async () => {
    server(() => new Response("<html>", { status: 201, headers: { "content-type": "text/html" } }));
    expect(await sendProposal(PROPOSAL, async () => true, port(factor({})))).toEqual({ kind: "unavailable" });
  });
  it("a 403 asks for the code and sends once more", async () => {
    const fetch = server(() => error(403), () => json(201, CREATED));
    expect(await sendProposal(PROPOSAL, async () => true, port(factor({})))).toEqual({ kind: "sent", version: 3 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("a second 403 after the code ends there", async () => {
    const fetch = server(() => error(403));
    expect(await sendProposal(PROPOSAL, async () => true, port(factor({})))).toEqual({ kind: "forbidden" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("a cancelled code sends nothing more", async () => {
    const fetch = server(() => error(403));
    expect(await sendProposal(PROPOSAL, async () => false, port(factor({})))).toEqual({ kind: "stepUpCancelled" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([["enrol", { totp: "none" }], ["locked", { locked: true }], ["forbidden", { confirmed: true }]])("a 403 with the account's state gives %s", async (kind, state) => {
    server(() => error(403));
    expect(await sendProposal(PROPOSAL, async () => true, port(factor(state)))).toEqual({ kind });
  });
});

it.each([[401, "signedOut"], [403, "denied"], [503, "unavailable"]])("reading: %i is %s", async (status, kind) => {
  server(() => error(status));
  expect(await readAddendum()).toEqual({ kind });
});

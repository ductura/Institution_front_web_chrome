// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SecondFactorState } from "../../auth/second-factor";
import { decide, readProposals } from "./read";

const waiting = {
  proposals: [{
    id: "7", institutionId: "11111111-1111-4111-8111-111111111111", institutionSlug: "izm", institutionName: "Ogledni fakultet za testove", language: "hr", version: 2,
    content: "Ogledni tekst dodatka.", contentSha256: "a".repeat(64), proposedAt: "2026-12-01T10:00:00.000Z",
    effectiveAt: "2027-01-31T23:00:00.000Z", ownProposal: false,
  }],
  unreadable: [{ id: "9", institutionId: null, institutionSlug: null, institutionName: null, ownProposal: null }],
  truncated: false,
};
const approved = { id: "7", status: "approved", inForceAt: "2027-01-31T23:00:00.000Z" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refusal = (status: number, code = "forbidden") => json({ error: code, code, messageKey: `errors.${code}`, status }, status);

/** Answers in turn; the calls as "METHOD path body". */
function server(...answers: (Response | Error)[]) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), "http://localhost"), init);
    calls.push([request.method, new URL(request.url).pathname, await request.text()].join(" ").trim());
    const answer = answers.shift();
    if (answer === undefined) throw new Error("unexpected call");
    if (answer instanceof Error) throw answer;
    return answer;
  }));
  return calls;
}
const port = (over: Partial<SecondFactorState> = {}) => ({
  read: async () => ({
    kind: "ready" as const,
    state: { required: true, totp: "active" as const, webauthn: false, confirmed: false, recoveryCodesLeft: 5, locked: false, ...over },
  }),
});
const confirmed = port({ confirmed: true });
const yes = () => vi.fn(async () => true);
afterEach(() => vi.unstubAllGlobals());

describe("the waiting proposals", () => {
  it("are given as the server sends them, the unreadable ones included", async () => {
    const calls = server(json(waiting));
    expect(await readProposals(yes(), confirmed)).toEqual({ kind: "ok", value: waiting });
    expect(calls).toEqual(["GET /api/v1/institution/legal-addendum/proposals"]);
  });

  it("are refused plainly to an account that has nothing left to confirm", async () => {
    server(refusal(403));
    const confirm = yes();
    expect(await readProposals(confirm, confirmed)).toEqual({ kind: "denied" });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("are read again once the code is given", async () => {
    const calls = server(refusal(403), json(waiting));
    expect((await readProposals(yes(), port())).kind).toBe("ok");
    expect(calls).toHaveLength(2);
  });

  it.each([[401, "signedOut"], [503, "unavailable"]])("answer %i as %s", async (status, kind) => {
    server(refusal(status, status === 401 ? "unauthorized" : "unavailable"));
    expect(await readProposals(yes(), confirmed)).toEqual({ kind });
  });

  it("are unavailable without a connection", async () => {
    server(new TypeError("offline"));
    expect(await readProposals(yes(), confirmed)).toEqual({ kind: "unavailable" });
  });
});

describe("a decision", () => {
  it("is sent as approve true or false and answered with the server's status", async () => {
    const calls = server(json(approved), json({ id: "7", status: "rejected", inForceAt: null }));
    expect(await decide("7", true, yes(), confirmed)).toEqual({ kind: "approved", inForceAt: approved.inForceAt });
    expect(await decide("7", false, yes(), confirmed)).toEqual({ kind: "rejected" });
    expect(calls).toEqual([
      'POST /api/v1/institution/legal-addendum/7/decision {"approve":true}',
      'POST /api/v1/institution/legal-addendum/7/decision {"approve":false}',
    ]);
  });

  it.each([
    [400, "invalid_json", "invalid"], [401, "unauthorized", "signedOut"], [403, "forbidden", "forbidden"],
    [404, "not_found", "gone"], [422, "invalid_request", "invalid"], [503, "unavailable", "unavailable"],
  ])("refused with %i (%s) is %s", async (status, code, kind) => {
    server(refusal(status, code));
    expect(await decide("7", true, yes(), confirmed)).toEqual({ kind });
  });

  it("is not known to be recorded when the connection drops", async () => {
    server(new TypeError("offline"));
    expect(await decide("7", true, yes(), confirmed)).toEqual({ kind: "unavailable" });
  });

  it("without an id never leaves the browser", async () => {
    const calls = server();
    expect(await decide("", true, yes(), confirmed)).toEqual({ kind: "invalid" });
    expect(calls).toEqual([]);
  });

  it("asks for the code after a 403 and is sent once more, not a third time", async () => {
    const calls = server(refusal(403), refusal(403));
    const confirm = yes();
    expect(await decide("7", true, confirm, port())).toEqual({ kind: "forbidden" });
    expect(confirm).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(2);
  });

  it("is not sent again when the code is not given", async () => {
    const calls = server(refusal(403));
    expect(await decide("7", true, async () => false, port())).toEqual({ kind: "stepUpCancelled" });
    expect(calls).toHaveLength(1);
  });

  it.each([["enrol", { totp: "none" as const }], ["locked", { locked: true }]])("says %s when no code can be given", async (kind, over) => {
    server(refusal(403));
    expect(await decide("7", true, yes(), port(over))).toEqual({ kind });
  });
});

import { describe, expect, it } from "vitest";

import { createApi } from "@/client/api";
import { appMessagesEn, appMessagesHr } from "../../../i18n/catalogue";
import { refusalText, settleWrite, writeOutcome, type Refusal } from "./write-outcome";

const refused = (status: number, code = "x") => ({ ok: false as const, status, code });

describe("writeOutcome", () => {
  it("keeps the result of a confirmed write", () => {
    const result = { ok: true as const, status: 200, body: { id: "a" } };
    expect(writeOutcome(result)).toEqual({ kind: "done", result });
  });

  it.each([400, 401, 403, 404, 409, 413, 415, 422, 429])("%i is a safe refusal", (status) => {
    expect(writeOutcome(refused(status, "c"))).toEqual({ kind: "refused", status, code: "c" });
  });

  it("client_rejected was never sent, so it is a safe refusal", () => {
    expect(writeOutcome(refused(0, "client_rejected")).kind).toBe("refused");
  });

  it.each([[0, "unexpected"], [200, "unexpected"], [302, "unexpected"], [402, "x"], [408, "x"], [410, "x"], [423, "x"], [500, "internal"], [502, "x"], [503, "unavailable"], [504, "x"]])(
    "%i %s is not confirmed", (status, code) => { expect(writeOutcome(refused(status, code))).toEqual({ kind: "unconfirmed" }); });

  it("counts a 503 as refused only for the call that says so", () => {
    expect(writeOutcome(refused(503), { notWrittenAt: [503] }).kind).toBe("refused");
    expect(writeOutcome(refused(500), { notWrittenAt: [503] }).kind).toBe("unconfirmed");
    expect(writeOutcome(refused(0, "unexpected"), { notWrittenAt: [0] }).kind).toBe("unconfirmed");
  });

  it("counts an answer as done only when it is the one the page expects", () => {
    const answer = { ok: true as const, status: 200, body: { id: "a" } };
    expect(writeOutcome(answer, { expected: (result) => result.body.id === "a" })).toEqual({ kind: "done", result: answer });
    expect(writeOutcome(answer, { expected: (result) => result.body.id === "b" })).toEqual({ kind: "unconfirmed" });
  });

  it("does not ask about a refusal", () => {
    expect(writeOutcome(refused(409), { expected: () => false }).kind).toBe("refused");
  });
});

describe("settleWrite over the generated client", () => {
  const post = (answer: () => Promise<Response>) => settleWrite(() => createApi({ fetchImpl: answer as typeof fetch })(
    "profile.me.get", { params: undefined, query: undefined, body: undefined }));

  it("an interruption after sending is not confirmed", async () => {
    expect(await post(() => Promise.reject(new TypeError("network")))).toEqual({ kind: "unconfirmed" });
  });
  it("a 200 with an unreadable or wrong body is not confirmed", async () => {
    expect(await post(async () => new Response("<html>", { status: 200 }))).toEqual({ kind: "unconfirmed" });
    expect(await post(async () => Response.json({ wrong: 1 }))).toEqual({ kind: "unconfirmed" });
  });
  it("an answer the page cannot read, or none at all, is not confirmed", async () => {
    const send = async () => ({ ok: true as const, body: undefined as unknown as { id: string } });
    expect(await settleWrite(send, { expected: (result) => result.body.id === "a" })).toEqual({ kind: "unconfirmed" });
    expect(await settleWrite(async () => undefined as unknown as { ok: true })).toEqual({ kind: "unconfirmed" });
  });
  it("a gateway's 502 is not confirmed", async () => {
    expect(await post(async () => new Response("bad gateway", { status: 502 }))).toEqual({ kind: "unconfirmed" });
  });
});

describe("refusalText", () => {
  const say = (status: number, reason?: string) => refusalText({ kind: "refused", status, code: "x", ...(reason ? { reason } : {}) } satisfies Refusal, appMessagesHr.actions.refused);
  it("tells a missing second factor from a missing right", () => {
    expect(say(403, "second_factor_required")).toBe(appMessagesHr.actions.refused.secondFactor);
    expect(say(403)).toBe(appMessagesHr.actions.refused.denied);
    expect(say(403, "mentorship_not_eligible")).toBe(appMessagesHr.actions.refused.denied);
  });
  it("has its own sentence for each kind", () => {
    const t = appMessagesHr.actions.refused;
    expect([401, 404, 409, 413, 429, 400, 422, 0].map((s) => say(s))).toEqual([t.signedOut, t.missing, t.changed, t.tooLarge, t.tooMany, t.invalid, t.invalid, t.invalid]);
  });
  it("sends the person to check the state, in both languages", () => {
    expect(appMessagesHr.actions.unconfirmed).toContain("Provjerite stanje");
    expect(appMessagesEn.actions.unconfirmed).toContain("Check the current state");
  });
});

// OC-55: closing a question of the interview through the generated contract; contract vectors only.
import { describe, expect, it, vi } from "vitest";

import vectors from "./migration-contract-vectors.generated.json";
import { closeInterviewQuestion } from "./work-interview";

const DOC = "3f0c6a52-6a0b-4b53-9d5e-0f7f1c2d3e4f";
const Q = "3f0c6a52-6a0b-4b53-9d5e-0f7f1c2d3e50";
const INPUT = { systemError: false, reason: "Zapis je potpun." };
type Vector = { route: string; name: string; response: { status: number; body: unknown } };
const vector = (name: string) => (vectors as unknown as Vector[]).find((v) => v.route === "work.interview-question-close.post" && v.name === name)!.response;
const answering = (status: number, body: unknown) => {
  const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  return { baseUrl: "http://localhost", fetchImpl };
};

describe("closing a question of the interview", () => {
  it("posts only the choice and the reason to the question's own address", async () => {
    const { status, body } = vector("closed");
    const options = answering(status, body);
    expect(await closeInterviewQuestion(DOC, Q, INPUT, options)).toEqual({ kind: "ok", value: body });
    const [url, init] = options.fetchImpl.mock.calls[0]!;
    expect(String(url)).toMatch(new RegExp(`/api/v1/works/${DOC}/interview/questions/${Q}/close$`));
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(INPUT);
  });

  it.each([
    ["unauthorized", "signedOut"], ["forbidden", "rejected"], ["not-found", "notFound"], ["conflict", "conflict"], ["invalid-input", "rejected"], ["unavailable", "unavailable"],
  ])("reads %s as %s", async (name, kind) => {
    const { status, body } = vector(name);
    expect((await closeInterviewQuestion(DOC, Q, INPUT, answering(status, body))).kind).toBe(kind);
  });

  it("does not send a reason the contract refuses, and never reports a broken answer as written", async () => {
    const options = answering(200, {});
    expect((await closeInterviewQuestion(DOC, Q, { ...INPUT, reason: "a".repeat(2001) }, options)).kind).toBe("rejected");
    expect(options.fetchImpl).not.toHaveBeenCalled();
    expect((await closeInterviewQuestion(DOC, Q, INPUT, options)).kind).toBe("unavailable");
  });
});

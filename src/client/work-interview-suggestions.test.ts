// PROC-RAZGOVOR-WEB: the suggestion call through createApi over invented answers.
import { describe, expect, it } from "vitest";

import { createApi } from "./api";
import { suggestInterviewQuestions } from "./work-interview";

const DOC = "1a2b3c4d-5e6f-4a01-9c3d-4e5f6a7b8c9d";
const BASE = "https://ductura.example.invalid";
const CODES: Record<number, string> = { 401: "unauthorized", 404: "not_found", 409: "work_not_submitted", 503: "ai_disabled" };

function api(status: number, body: unknown, calls: Array<[string, string, string | undefined]> = []) {
  return {
    baseUrl: BASE,
    fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push([init?.method ?? "GET", new URL(String(input)).pathname, init?.body === undefined ? undefined : String(init.body)]);
      return new Response(JSON.stringify(status < 400 ? body : { code: CODES[status] ?? "unavailable" }), { status, headers: { "content-type": "application/json" } });
    },
  } as const;
}

describe("suggestInterviewQuestions", () => {
  it("is one POST without a body and returns the suggestion as given", async () => {
    const calls: Array<[string, string, string | undefined]> = [];
    const out = await suggestInterviewQuestions(DOC, api(200, { revision: 3, truncated: false, questions: ["Zašto?"] }, calls));
    expect(out).toEqual({ kind: "ok", value: { revision: 3, truncated: false, questions: ["Zašto?"] } });
    expect(calls).toEqual([["POST", `/api/v1/works/${DOC}/interview/question-suggestions`, undefined]]);
  });
  it.each([[401, "signedOut"], [404, "notFound"], [409, "conflict"], [503, "unavailable"]] as const)("maps %s to %s", async (status, kind) => {
    expect(await suggestInterviewQuestions(DOC, api(status, null))).toEqual({ kind });
  });
  it("answers unavailable when the network fails and when the answer has no usable shape", async () => {
    expect(await suggestInterviewQuestions(DOC, { baseUrl: BASE, fetchImpl: () => Promise.reject(new TypeError("Failed to fetch")) })).toEqual({ kind: "unavailable" });
    expect((await suggestInterviewQuestions(DOC, api(200, { revision: 3, truncated: false, questions: [] }))).kind).not.toBe("ok");
  });
});

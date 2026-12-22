// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createApi } from "@/client/api";
import { createEventDisputes } from "@/client/event-disputes";
import { sendDispute } from "./model";

const ID = "00000000-0000-4000-8000-0000000000a1";
const DOCUMENT = "izmisljeni-rad-0001";
const error = (status: number, code: string) => [status, { error: code, code, messageKey: "errors.x", status, requestId: ID }] as const;

/** Answers in order; null is a connection that broke. Returns the key of each request. */
function network(...answers: (readonly [number, unknown] | null)[]) {
  const keys: (string | undefined)[] = [];
  const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
    keys.push((JSON.parse(String(init?.body)) as { requestKey?: string }).requestKey);
    const answer = answers.shift();
    if (!answer) throw new TypeError("offline");
    return new Response(JSON.stringify(answer[1]), { status: answer[0], headers: { "content-type": "application/json" } });
  });
  return { keys, fetchImpl: fetchImpl as unknown as typeof fetch };
}

describe("sendDispute", () => {
  it("repeats the key of a text whose answer was lost, and takes a new one after 201 and 422", async () => {
    const recorded = [201, { disputeId: ID, createdAt: "2026-11-21T09:15:00.123Z" }] as const;
    const { keys, fetchImpl } = network(null, error(503, "unavailable"), recorded, error(422, "invalid_input"), recorded);
    const port = createEventDisputes(createApi({ baseUrl: "http://example.test", fetchImpl }));
    const outcomes = [];
    for (let i = 0; i < 5; i++) outcomes.push((await sendDispute(port, DOCUMENT, "pastes/0", "dispute", "tekst")).kind);
    expect(outcomes).toEqual(["unavailable", "unavailable", "ok", "invalid", "ok"]);
    expect(keys.slice(1, 3)).toEqual([keys[0], keys[0]]);
    expect(new Set(keys).size).toBe(3);
  });

  it("after a lost answer every refusal but a sign-out stays unknown", async () => {
    for (const [status, kind] of [[429, "unavailable"], [403, "unavailable"], [422, "unavailable"], [401, "signedOut"]] as const) {
      const { fetchImpl } = network(null, error(status, "x"));
      const port = createEventDisputes(createApi({ baseUrl: "http://example.test", fetchImpl }));
      expect((await sendDispute(port, DOCUMENT, `pastes/${status}`, "dispute", "tekst")).kind).toBe("unavailable");
      expect((await sendDispute(port, DOCUMENT, `pastes/${status}`, "dispute", "tekst")).kind).toBe(kind);
    }
  });
});

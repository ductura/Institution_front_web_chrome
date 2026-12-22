// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExchangeCommand } from "@/client/studio-exchange";
import { writeExchangeOnce } from "./exchange-write";

const ID = "00000000-0000-4000-8000-0000000000a1";
const DOCUMENT = "izmisljeni-rad-0001";
const entry = (text: string): ExchangeCommand => ({ op: "create", lane: "portfolio", period: "2026-11", skill: "argument", text });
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
  vi.stubGlobal("fetch", fetchImpl);
  return { keys };
}
afterEach(() => vi.unstubAllGlobals());

describe("writeExchangeOnce", () => {
  const write = (command: ExchangeCommand) => writeExchangeOnce(DOCUMENT, command, () => true);

  it("repeats the key while it is not known whether the entry was saved, then takes a new one", async () => {
    const { keys } = network(null, error(503, "unavailable"), [200, { saved: true }], error(409, "conflict"), error(422, "invalid_input"), [200, { saved: true }]);
    const outcomes = [];
    for (let i = 0; i < 6; i++) outcomes.push(await write(entry("tekst")));
    expect(outcomes).toEqual(["unknown", "unknown", "ok", "conflict", "invalid", "ok"]);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys.slice(1, 3)).toEqual([keys[0], keys[0]]);
    expect(new Set(keys).size).toBe(4);
  });

  it("other content gets another key", async () => {
    const { keys } = network(null, null);
    await write(entry("prvi")); await write(entry("drugi"));
    expect(new Set(keys).size).toBe(2);
  });

  it("a write on an entry that exists carries no key", async () => {
    const { keys } = network([200, { saved: true }]);
    expect(await write({ op: "revoke", lane: "portfolio", id: ID, revision: 1 })).toBe("ok");
    expect(keys).toEqual([undefined]);
  });

  it("after a lost answer every refusal but a sign-out stays unknown", async () => {
    for (const [status, outcome] of [[429, "unknown"], [403, "unknown"], [409, "unknown"], [413, "unknown"], [401, "signedOut"]] as const) {
      network(null, error(status, "x"));
      expect(await write(entry(`tekst ${status}`))).toBe("unknown");
      expect(await write(entry(`tekst ${status}`))).toBe(outcome);
    }
  });
});

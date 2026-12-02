// @vitest-environment node
import { describe, expect, it } from "vitest";

import { isRetryable, nextAwaitingReceipt, outcomeToEvents, type DrainOutcome, type QueuedRow } from "./drain";
import {
  MAX_RATE_LIMITED_ATTEMPTS, MAX_SERVER_WAIT_MS, nextServerWait, parseRetryAfter, rateLimitExhausted, serverWaitMs, waitInForce,
} from "./retry-after";

/** WEB-429-SYNC: the shared Retry-After wait, as pure functions over a virtual clock. */

const NOW = Date.parse("2026-11-30T10:00:00.000Z");
const limited = (retryAfter: string | null): DrainOutcome => ({ status: "rate_limited", retryAfter });

describe("parseRetryAfter", () => {
  it("reads delta-seconds", () => {
    expect(parseRetryAfter("30", NOW)).toBe(30_000);
    expect(parseRetryAfter(" 5 ", NOW)).toBe(5_000);
    expect(parseRetryAfter("0", NOW)).toBe(0);
  });

  it("reads an IMF-fixdate against the clock; a past date is 0", () => {
    expect(parseRetryAfter("Mon, 30 Nov 2026 10:00:45 GMT", NOW)).toBe(45_000);
    expect(parseRetryAfter("Mon, 30 Nov 2026 09:59:00 GMT", NOW)).toBe(0);
  });

  it("caps a wait no proxy should be trusted with", () => {
    expect(parseRetryAfter("86400", NOW)).toBe(MAX_SERVER_WAIT_MS);
    expect(parseRetryAfter("Tue, 01 Dec 2026 10:00:00 GMT", NOW)).toBe(MAX_SERVER_WAIT_MS);
  });

  it.each([null, undefined, "", "-1", "1.5", "1e3", "soon", "2026-11-30T10:01:00Z", "99999999999", "Mon, 30 Nov 2026 10:00:45 CET"])(
    "%j is no Retry-After", (value) => {
      expect(parseRetryAfter(value, NOW)).toBeNull();
    },
  );
});

describe("serverWaitMs", () => {
  it("is never earlier than the server asked; the jitter only adds up to 20%", () => {
    expect(serverWaitMs(30_000, 1, () => 0)).toBe(30_000);
    expect(serverWaitMs(30_000, 1, () => 0.5)).toBe(33_000);
    expect(serverWaitMs(30_000, 1, () => 1)).toBe(36_000);
  });

  it("without a Retry-After falls back to the drain's backoff for the attempt", () => {
    expect(serverWaitMs(null, 1, () => 0)).toBe(1_000);
    expect(serverWaitMs(null, 3, () => 0)).toBe(4_000);
  });

  it("waits at least a second, even when told 0", () => {
    expect(serverWaitMs(0, 1, () => 0)).toBe(1_000);
  });

  it("a broken jitter source counts as the middle", () => {
    expect(serverWaitMs(10_000, 1, () => Number.NaN)).toBe(11_000);
    expect(serverWaitMs(10_000, 1, () => { throw new Error("x"); })).toBe(11_000);
    expect(serverWaitMs(10_000, 1, () => -5)).toBe(10_000);
  });
});

describe("nextServerWait", () => {
  it("counts the 429 answers in a row and stores the deadline", () => {
    const first = nextServerWait(undefined, limited("30"), NOW, () => 0);
    expect(first).toEqual({ attempts: 1, notBefore: NOW + 30_000 });
    expect(nextServerWait(first, limited(null), NOW + 30_000, () => 0)).toEqual({ attempts: 2, notBefore: NOW + 32_000 });
  });

  it("any other answer ends the wait", () => {
    const prior = { attempts: 4, notBefore: NOW };
    expect(nextServerWait(prior, { status: "transport_error" }, NOW)).toBeNull();
    expect(nextServerWait(prior, { status: "not_found" }, NOW)).toBeNull();
  });

  it("an unreadable stored wait starts the count again", () => {
    expect(nextServerWait({ attempts: "4", notBefore: NOW }, limited("1"), NOW, () => 0)?.attempts).toBe(1);
    expect(nextServerWait({ attempts: 0, notBefore: NOW }, limited("1"), NOW, () => 0)?.attempts).toBe(1);
  });

  it(`gives up after ${MAX_RATE_LIMITED_ATTEMPTS} in a row`, () => {
    expect(MAX_RATE_LIMITED_ATTEMPTS).toBe(5);
    expect(rateLimitExhausted({ attempts: 4, notBefore: NOW })).toBe(false);
    expect(rateLimitExhausted({ attempts: 5, notBefore: NOW })).toBe(true);
    expect(rateLimitExhausted(null)).toBe(false);
  });
});

describe("waitInForce", () => {
  it("holds until the deadline, then lets go", () => {
    const wait = { attempts: 1, notBefore: NOW + 30_000 };
    expect(waitInForce(wait, NOW)).toBe(NOW + 30_000);
    expect(waitInForce(wait, NOW + 29_999)).toBe(NOW + 30_000);
    expect(waitInForce(wait, NOW + 30_000)).toBeNull();
  });

  it("a clock set back or a damaged record never keeps the document off the server", () => {
    expect(waitInForce({ attempts: 1, notBefore: NOW + 24 * 3_600_000 }, NOW)).toBeNull();
    expect(waitInForce({ attempts: 1, notBefore: Number.POSITIVE_INFINITY }, NOW)).toBeNull();
    expect(waitInForce({ notBefore: NOW + 1_000 }, NOW)).toBeNull();
    expect(waitInForce("soon", NOW)).toBeNull();
    expect(waitInForce(undefined, NOW)).toBeNull();
  });

  it("the longest wait the module writes is still in force", () => {
    const longest = nextServerWait(undefined, limited("999999"), NOW, () => 1)!;
    expect(waitInForce(longest, NOW)).toBe(longest.notBefore);
  });
});

describe("rate_limited in the drain's tables", () => {
  const sent = {
    documentId: "doc-izmisljeni", localSeq: 1, queuedAt: "2026-11-30T10:00:00.000Z",
    tx: { clientTransactionId: "tx-izmisljeni-1" },
  } as unknown as QueuedRow;

  it("emits no event (SYNCING), is retried and keeps the row held", async () => {
    const outcome = limited("30");
    expect(await outcomeToEvents(outcome, { expected: { documentId: "doc-izmisljeni", clientTransactionId: "tx-izmisljeni-1", revision: 0 }, verify: async () => false }, { sent, pending: [sent] })).toEqual([]);
    expect(isRetryable(outcome)).toBe(true);
    expect(nextAwaitingReceipt(sent, outcome, null)).toMatchObject({ documentId: "doc-izmisljeni", localSeq: 1, clientTransactionId: "tx-izmisljeni-1" });
  });
});

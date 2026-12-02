// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { AtomicDexieJournal } from "../../journal/atomic-dexie-journal";
import type { QueuedTransaction } from "../journal-types";
import { MAX_RATE_LIMITED_ATTEMPTS } from "../retry-after";

import { createDrainRunner, type DrainJournal } from "./drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "./evidence-transport";
import { capture, DOC, DOMAIN, journalKit, R0, save, server, trusted, UTC, type Answer, type Chain } from "./evidence-test-kit";

/**
 * WEB-429-SYNC: the evidence drain on a 429. Real journal on fake-indexeddb,
 * the real commit client over a fake `fetch`, and a virtual clock: nothing
 * goes out before the time the server asked for, not from this tab, not after
 * a reload and not from a second tab; after five answers in a row the send
 * fails and the segment stays on the device. Every key, id and text is invented.
 */

let chain: Chain;
beforeAll(async () => {
  chain = await capture(3);
}, 60_000);

// A prefix no other journal test file uses, so the files never share a database.
const { open, nextScope, cleanup } = journalKit("d");
afterEach(cleanup);

const T0 = Date.parse("2026-11-30T10:00:00.000Z");
type Clock = { t: number };

/** A 429 as the server's edge sends it; `retryAfter` null sends no header. */
const tooMany = (retryAfter: string | null, body: "json" | "none" = "json"): Answer => () => {
  const headers: Record<string, string> = retryAfter === null ? {} : { "retry-after": retryAfter };
  return body === "json"
    ? Response.json({ code: "too_many_requests" }, { status: 429, headers })
    : new Response(null, { status: 429, headers });
};

/**
 * One tab: its own journal connection on `scope` and its own runner, on the
 * shared clock. The journal goes in through an adapter as the browser's
 * (evidence-session-deps.ts, SheetPage.tsx, use-slides-session.ts): four
 * arguments forwarded, nothing else.
 */
function tab(scope: string, net: ReturnType<typeof server>, clock: Clock, jitter = 0) {
  const journal = open(scope);
  const adapter: DrainJournal = {
    read: (documentId) => journal.read(documentId),
    beginSend: (documentId, sent) => journal.beginSend(documentId, sent),
    recordAnswer: (documentId, sent, outcome, state) => journal.recordAnswer(documentId, sent, outcome, state),
  };
  const runner = createDrainRunner<QueuedTransaction>({
    journal: adapter,
    transport: createEvidenceTransport(net.fetchImpl),
    verifyFor: evidenceVerifierFor({ evidenceDomainId: DOMAIN, receiptKeys: [trusted.key] }),
    now: () => clock.t,
    jitter: () => jitter,
  });
  return { journal, runner };
}

async function withSegment(scope: string): Promise<AtomicDexieJournal> {
  const journal = open(scope);
  await journal.startEvidence(DOC, chain.opened, UTC);
  await save(journal, chain.segments[0]!);
  return journal;
}

describe("WEB-429-SYNC: the evidence drain honours Retry-After", () => {
  it("waits for Retry-After on the virtual clock, then sends the same row", async () => {
    const scope = nextScope();
    await withSegment(scope);
    const clock = { t: T0 };
    const net = server(R0, tooMany("30"));
    const { journal, runner } = tab(scope, net, clock);

    expect(await runner.step(DOC)).toMatchObject({ kind: "sent", state: "SYNCING" });
    const held = await journal.readEvidence(DOC);
    expect(held.meta?.serverWait).toEqual({ attempts: 1, notBefore: T0 + 30_000 });
    expect(held.pending).toHaveLength(1);

    clock.t = T0 + 29_999;
    expect(await runner.step(DOC)).toEqual({ kind: "waiting", notBefore: T0 + 30_000 });
    expect(await runner.step(DOC, { manual: true })).toEqual({ kind: "waiting", notBefore: T0 + 30_000 });
    expect(net.calls).toHaveLength(1);

    clock.t = T0 + 30_000;
    expect(await runner.step(DOC)).toMatchObject({ kind: "sent", state: "SYNCED", ackedRevision: R0 + 1 });
    expect(net.calls.map(({ body }) => body.clientTransactionId))
      .toEqual([net.calls[0]!.body.clientTransactionId, net.calls[0]!.body.clientTransactionId]);
    expect((await journal.readEvidence(DOC)).meta?.serverWait).toBeUndefined();
  });

  it("a second tab sends nothing before the deadline the first tab was given", async () => {
    const scope = nextScope();
    await withSegment(scope);
    const clock = { t: T0 };
    const net = server(R0, tooMany("120"));
    const first = tab(scope, net, clock);
    const second = tab(scope, net, clock);

    expect(await first.runner.step(DOC)).toMatchObject({ kind: "sent", state: "SYNCING" });
    clock.t = T0 + 60_000;
    expect(await second.runner.step(DOC)).toEqual({ kind: "waiting", notBefore: T0 + 120_000 });
    expect(await first.runner.step(DOC)).toEqual({ kind: "waiting", notBefore: T0 + 120_000 });
    expect(net.calls).toHaveLength(1);

    clock.t = T0 + 120_000;
    expect(await second.runner.step(DOC)).toMatchObject({ kind: "sent", state: "SYNCED" });
    expect(net.calls).toHaveLength(2);
  });

  it("a reload keeps the deadline: a new connection and runner still wait", async () => {
    const scope = nextScope();
    await withSegment(scope);
    const clock = { t: T0 };
    const net = server(R0, tooMany("Mon, 30 Nov 2026 10:01:00 GMT"));
    const before = tab(scope, net, clock);
    await before.runner.step(DOC);
    before.journal.close();

    clock.t = T0 + 10_000;
    const after = tab(scope, net, clock);
    expect(await after.runner.step(DOC)).toEqual({ kind: "waiting", notBefore: T0 + 60_000 });
    expect(net.calls).toHaveLength(1);
    clock.t = T0 + 60_000;
    expect(await after.runner.step(DOC)).toMatchObject({ kind: "sent", state: "SYNCED" });
  });

  it(`after ${MAX_RATE_LIMITED_ATTEMPTS} in a row: ERROR, a manual retry, and the segment stays on the device`, async () => {
    const scope = nextScope();
    await withSegment(scope);
    const clock = { t: T0 };
    const answers = Array.from({ length: MAX_RATE_LIMITED_ATTEMPTS }, () => tooMany(null, "none"));
    const net = server(R0, ...answers);
    const { journal, runner } = tab(scope, net, clock, 0.5);

    for (let attempt = 1; attempt <= MAX_RATE_LIMITED_ATTEMPTS; attempt += 1) {
      const result = await runner.step(DOC);
      const { meta, pending } = await journal.readEvidence(DOC);
      expect(result).toMatchObject({ kind: "sent", state: attempt < MAX_RATE_LIMITED_ATTEMPTS ? "SYNCING" : "ERROR" });
      expect(meta?.serverWait?.attempts).toBe(attempt);
      // Jitter only adds: never before the backoff for the attempt.
      expect(meta!.serverWait!.notBefore).toBeGreaterThanOrEqual(clock.t + 1_000 * 2 ** (attempt - 1));
      expect(pending).toHaveLength(1);
      clock.t = meta!.serverWait!.notBefore;
    }
    expect(net.calls).toHaveLength(MAX_RATE_LIMITED_ATTEMPTS);
    expect(await runner.step(DOC)).toEqual({ kind: "needs_retry", state: "ERROR" });
    expect(net.calls).toHaveLength(MAX_RATE_LIMITED_ATTEMPTS);
    const { pending, meta } = await journal.readEvidence(DOC);
    expect(pending.map((row) => row.tx.segmentHash)).toEqual([chain.segments[0]!.sha256]);
    expect(meta?.state).toBe("ERROR");

    // The manual retry (a reload of the work) sends the same row once more.
    const reloaded = tab(scope, net, clock);
    expect(await reloaded.runner.step(DOC)).toMatchObject({ kind: "sent", state: "SYNCED" });
    expect((await reloaded.journal.readEvidence(DOC)).meta?.serverWait).toBeUndefined();
  });

  it("another answer in between starts the count again", async () => {
    const scope = nextScope();
    await withSegment(scope);
    const clock = { t: T0 };
    const net = server(R0, tooMany("1"), tooMany("1"), () => new Response(null, { status: 503 }), tooMany("1"));
    const { journal, runner } = tab(scope, net, clock);

    await runner.step(DOC);
    clock.t += 1_000;
    await runner.step(DOC);
    expect((await journal.readEvidence(DOC)).meta?.serverWait?.attempts).toBe(2);
    clock.t += 1_000;
    await runner.step(DOC);
    expect((await journal.readEvidence(DOC)).meta?.serverWait).toBeUndefined();
    clock.t += 60_000;
    await runner.step(DOC);
    expect((await journal.readEvidence(DOC)).meta?.serverWait?.attempts).toBe(1);
  });

  it("a local save during the wait keeps it", async () => {
    const scope = nextScope();
    const journal = await withSegment(scope);
    const clock = { t: T0 };
    const net = server(R0, tooMany("30"));
    const { runner } = tab(scope, net, clock);
    await runner.step(DOC);
    await save(journal, chain.segments[1]!);
    clock.t = T0 + 1_000;
    expect(await runner.step(DOC)).toEqual({ kind: "waiting", notBefore: T0 + 30_000 });
    expect((await journal.readEvidence(DOC)).pending).toHaveLength(2);
  });
});

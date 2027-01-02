// @vitest-environment node
/** Exact restore labels survive a reload with their segment, inside the existing opaque owner scope. */
import Dexie from "dexie";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { EvidenceSegmentInput, EvidenceTiming, RestoreIntent } from "../sync/journal-types";
import {
  answer, capture, committed, DOC, deps, journalKit, openedAfter, R0, raw, receiptKey, save, UTC, type Chain,
} from "../sync/runner/evidence-test-kit";

import { AtomicDexieJournal } from "./atomic-dexie-journal";

const kit = journalKit("9");
const BLOCK = "aaaaaaaa-0000-4000-8000-00000000000a";
const OTHER = "33333333-3333-4333-8333-333333333333";
let chain: Chain;
beforeAll(async () => { chain = await capture(16); }, 60_000);
afterEach(kit.cleanup);

const scopeOf = (journal: AtomicDexieJournal) => raw(journal).name.slice("ductus-journal-v1-".length);
const table = (journal: AtomicDexieJournal) => raw(journal).table<RestoreIntent, [string, string]>("restoreIntents");
const intentFor = (index = 0, confirmedRevision: number | null = null): RestoreIntent => ({
  documentId: DOC, segmentHash: chain.segments[index]!.sha256, fromRevision: 1, confirmedRevision,
});

async function started(scope?: string) {
  const journal = kit.open(scope);
  await journal.startEvidence(DOC, chain.opened, UTC);
  return journal;
}

async function restore(journal: AtomicDexieJournal, index = 0, fromRevision = 1) {
  const localSeq = (await journal.readEvidence(DOC)).meta!.localSeq;
  return journal.saveSegment(DOC, { ...chain.segments[index]!, restoreFromRevision: fromRevision }, UTC, localSeq);
}

async function contents(journal: AtomicDexieJournal) {
  return {
    journal: await journal.readEvidence(DOC),
    timings: await raw(journal).table("timings").toArray(),
    intents: await table(journal).toArray(),
  };
}

/** Count actual rows returned from the table, leaving its reads and values unchanged. */
async function withTimingReads(journal: AtomicDexieJournal, check: (rows: EvidenceTiming[]) => Promise<void>) {
  const timings = raw(journal).table<EvidenceTiming, string>("timings");
  const rows: EvidenceTiming[] = [];
  const observe = (row: EvidenceTiming | undefined) => { if (row !== undefined) rows.push(row); return row; };
  timings.hook("reading", observe);
  try { await check(rows); }
  finally { timings.hook("reading").unsubscribe(observe); }
}

describe("durable restore intent", () => {
  it("saves only exact segment/source metadata atomically and waits for that segment's verified receipt across a reload", async () => {
    const journal = await started();
    const saved = await restore(journal);
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor()]);
    expect(saved.pending.tx).not.toHaveProperty("restoreFromRevision");
    expect(saved.pending.tx.segment).toEqual(chain.segments[0]!.bytes);
    expect(saved.pending.tx.document).toEqual(chain.segments[0]!.document);
    const scope = scopeOf(journal);
    journal.close();
    const reopened = kit.open(scope);
    expect(await reopened.readRestoreIntents(DOC)).toEqual([intentFor()]);
    expect((await reopened.readEvidence(DOC)).pending).toHaveLength(1);
    await answer(reopened, committed(R0 + 1));
    expect(await reopened.readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1)]);
    expect((await reopened.readEvidence(DOC)).pending).toEqual([]);
    reopened.close();
    expect(await kit.open(scope).readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1)]);
  });

  // R-205: one paragraph put back carries the same intent and, beside it, only the id of that paragraph.
  it("keeps the paragraph put back with its segment, through a reload and the verified receipt", async () => {
    const journal = await started();
    const saved = await journal.saveSegment(DOC, { ...chain.segments[0]!, restoreFromRevision: 1, restoreBlockId: BLOCK }, UTC, 0);
    expect(saved.pending.tx).not.toHaveProperty("restoreBlockId");
    expect(await journal.readRestoreIntents(DOC)).toEqual([{ ...intentFor(), blockId: BLOCK }]);
    const scope = scopeOf(journal);
    journal.close();
    const reopened = kit.open(scope);
    await answer(reopened, committed(R0 + 1));
    expect(await reopened.readRestoreIntents(DOC)).toEqual([{ ...intentFor(0, R0 + 1), blockId: BLOCK }]);
    await reopened.completeRestoreIntent(DOC, intentFor().segmentHash, R0 + 1);
    expect(await reopened.readRestoreIntents(DOC)).toEqual([]);
  });

  it.each([
    { restoreFromRevision: 1, restoreBlockId: "odlomak" }, { restoreFromRevision: 1, restoreBlockId: BLOCK.toUpperCase() },
    { restoreFromRevision: 1, restoreBlockId: null }, { restoreBlockId: BLOCK },
  ])("refuses a paragraph that is not one, or one without its version: %j", async (fields) => {
    const journal = await started();
    const before = await contents(journal);
    await expect(journal.saveSegment(DOC, { ...chain.segments[0]!, ...fields } as EvidenceSegmentInput, UTC, 0)).rejects.toMatchObject({ code: "invalid_input" });
    expect(await contents(journal)).toEqual(before);
  });

  it("ordinary typing reads no timing history when it has no restore intent", async () => {
    const journal = await started();
    for (let index = 0; index < chain.segments.length; index += 1) {
      await save(journal, chain.segments[index]!);
      await answer(journal, committed(R0 + index + 1));
      await withTimingReads(journal, async (rows) => {
        expect(await journal.readRestoreIntents(DOC)).toEqual([]);
        expect(rows).toEqual([]);
      });
    }
    expect(await raw(journal).table("timings").count()).toBe(chain.segments.length);
  });

  it("reads only one old restore's timing as unrelated confirmed history grows", async () => {
    const journal = await started();
    await restore(journal);
    await answer(journal, committed(R0 + 1));
    for (let index = 1; index < chain.segments.length; index += 1) {
      await save(journal, chain.segments[index]!);
      await answer(journal, committed(R0 + index + 1));
    }
    await withTimingReads(journal, async (rows) => {
      expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1)]);
      expect(rows.map((row) => row.segmentHash)).toEqual([intentFor().segmentHash]);
    });
    expect((await journal.readEvidence(DOC)).snapshot?.revision).toBe(R0 + chain.segments.length);
    expect(await raw(journal).table("timings").count()).toBe(chain.segments.length);
  });

  it("reads each outstanding restore's own timing and preserves confirmed-before-pending order", async () => {
    const journal = await started();
    await restore(journal);
    await answer(journal, committed(R0 + 1));
    await save(journal, chain.segments[1]!);
    await answer(journal, committed(R0 + 2));
    await restore(journal, 2);
    await withTimingReads(journal, async (rows) => {
      expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1), intentFor(2)]);
      expect(rows.map((row) => row.segmentHash).sort()).toEqual([intentFor().segmentHash, intentFor(2).segmentHash].sort());
    });
  });

  it("validates every restore intent before reading any timing record", async () => {
    const journal = await started();
    await restore(journal);
    await table(journal).add({ ...intentFor(), segmentHash: "not-a-segment-hash" });
    await withTimingReads(journal, async (rows) => {
      await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
      expect(rows).toEqual([]);
    });
    expect(await table(journal).count()).toBe(2);
  });

  it.each(["logout", "snapshot", "meta", "pending", "schema"] as const)(
    "still checks %s when there are no restore intents", async (damage) => {
      const journal = await started();
      const saved = await save(journal, chain.segments[0]!);
      await answer(journal, committed(R0 + 1));
      if (damage === "logout") await raw(journal).table("control").put({ key: "logout", state: "closing" });
      else if (damage === "snapshot") await raw(journal).table("snapshots").delete(DOC);
      else if (damage === "meta") await raw(journal).table("meta").delete(DOC);
      else if (damage === "pending") await raw(journal).table("pending").put({ ...saved.pending, localSeq: saved.localSeq + 1 });
      else await raw(journal).table("snapshots").update(DOC, { "document.schemaVersion": 4 });
      expect(await table(journal).count()).toBe(0);
      await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({
        code: damage === "logout" ? "logout_in_progress" : damage === "schema" ? "invalid_input" : "incomplete_store",
      });
    },
  );

  it.each([false, true])("rejects timing from another document, confirmed=%s", async (confirmed) => {
    const journal = await started();
    await restore(journal);
    if (confirmed) await answer(journal, committed(R0 + 1));
    await raw(journal).table("timings").update(intentFor().segmentHash, { documentId: OTHER });
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
    expect(await table(journal).toArray()).toEqual([intentFor(0, confirmed ? R0 + 1 : null)]);
  });

  it.each([
    { sequenceFrom: 0 },
    { events: [] },
    { events: [{ sequence: 2, stepOffsetsMs: [0] }] },
    { events: [{ sequence: 1, stepOffsetsMs: [0.5] }] },
  ])("rejects a damaged timing without releasing its restore: %j", async (damage) => {
    const journal = await started();
    await restore(journal);
    await raw(journal).table("timings").update(intentFor().segmentHash, damage);
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
    expect(await table(journal).toArray()).toEqual([intentFor()]);
  });

  it("keeps a confirmed restore when its own timing is missing among unrelated records", async () => {
    const journal = await started();
    await restore(journal);
    await answer(journal, committed(R0 + 1));
    await save(journal, chain.segments[1]!);
    await answer(journal, committed(R0 + 2));
    await raw(journal).table("timings").delete(intentFor().segmentHash);
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
    expect(await table(journal).toArray()).toEqual([intentFor(0, R0 + 1)]);
  });

  it.each([0, -1, R0 + 1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1, null, "1"])(
    "refuses invalid or future source %j without changing the journal", async (source) => {
      const journal = await started();
      const before = await contents(journal);
      const input = { ...chain.segments[0]!, restoreFromRevision: source } as EvidenceSegmentInput;
      await expect(journal.saveSegment(DOC, input, UTC, 0)).rejects.toMatchObject({ code: "invalid_input" });
      expect(await contents(journal)).toEqual(before);
    },
  );

  it("copies the source revision before asynchronous segment verification", async () => {
    const journal = await started();
    let reads = 0;
    const input = { ...chain.segments[0]!, get restoreFromRevision() { return ++reads === 1 ? 1 : R0 + 10; } };
    await journal.saveSegment(DOC, input, UTC, 0);
    expect(reads).toBe(1);
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor()]);
  });

  it("rolls back the snapshot, segment and timing if the intent cannot be stored", async () => {
    const journal = await started();
    const before = await contents(journal);
    const fail = () => { throw new Error("invented intent write failure"); };
    table(journal).hook("creating", fail);
    await expect(restore(journal)).rejects.toThrow("invented intent write failure");
    table(journal).hook("creating").unsubscribe(fail);
    expect(await contents(journal)).toEqual(before);
  });

  it("rolls back the intent together with the document if the later meta write fails", async () => {
    const journal = await started();
    const before = await contents(journal);
    const fail = () => { throw new Error("invented meta write failure"); };
    raw(journal).table("meta").hook("updating", fail);
    await expect(restore(journal)).rejects.toThrow("invented meta write failure");
    raw(journal).table("meta").hook("updating").unsubscribe(fail);
    expect(await contents(journal)).toEqual(before);
  });

  it("an unsigned response, a foreign signature and the wrong segment hash never confirm a label", async () => {
    const journal = await started();
    const saved = await restore(journal);
    await journal.beginSend(DOC, saved.pending);
    await expect(journal.recordAnswer(DOC, saved.pending, committed(R0 + 1)(saved.pending), "SYNCED"))
      .rejects.toMatchObject({ code: "unconfirmed_sync" });
    await answer(journal, committed(R0 + 1, {}, receiptKey("izmisljeni-tudi-kljuc")));
    await answer(journal, committed(R0 + 1, { segmentHash: "b".repeat(64) }));
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor()]);
    expect((await journal.readEvidence(DOC)).pending).toHaveLength(1);
    await expect(journal.completeRestoreIntent(DOC, intentFor().segmentHash, R0 + 1))
      .rejects.toMatchObject({ code: "unconfirmed_sync" });
  });

  it("a failure while advancing the intent retains the queued evidence and the unconfirmed target", async () => {
    const journal = await started();
    await restore(journal);
    const fail = () => { throw new Error("invented receipt persistence failure"); };
    table(journal).hook("updating", fail);
    await expect(answer(journal, committed(R0 + 1))).rejects.toThrow("invented receipt persistence failure");
    table(journal).hook("updating").unsubscribe(fail);
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor()]);
    expect((await journal.readEvidence(DOC)).snapshot?.revision).toBe(R0);
    expect((await journal.readEvidence(DOC)).pending).toHaveLength(1);
    await answer(journal, committed(R0 + 1));
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1)]);
  });

  it("later receipts never retarget an earlier restore, and only its exact revision releases it", async () => {
    const journal = await started();
    await restore(journal);
    await save(journal, chain.segments[1]!);
    await answer(journal, committed(R0 + 1));
    await answer(journal, committed(R0 + 2));
    expect((await journal.readEvidence(DOC)).snapshot?.revision).toBe(R0 + 2);
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1)]);
    await expect(journal.completeRestoreIntent(DOC, intentFor().segmentHash, R0 + 2))
      .rejects.toMatchObject({ code: "unconfirmed_sync" });
    await journal.completeRestoreIntent(DOC, intentFor().segmentHash, R0 + 1);
    await journal.completeRestoreIntent(DOC, intentFor().segmentHash, R0 + 1);
    expect(await journal.readRestoreIntents(DOC)).toEqual([]);
    expect((await journal.readEvidence(DOC)).snapshot?.revision).toBe(R0 + 2);
  });

  it.each([
    { fromRevision: 0 }, { fromRevision: R0 + 1 }, { confirmedRevision: R0 + 1 }, { extra: "unexpected" },
    { blockId: "odlomak" }, { blockId: null }, { blockId: BLOCK, extra: "unexpected" },
  ])("fails closed on a malformed or unconfirmed intent: %j", async (damage) => {
    const journal = await started();
    await restore(journal);
    await table(journal).update([DOC, intentFor().segmentHash], damage as object);
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
  });

  it.each(["pending", "timings", "snapshots", "meta"])("does not replay intent whose %s record is missing", async (store) => {
    const journal = await started();
    await restore(journal);
    await raw(journal).table(store).clear();
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
    expect(await table(journal).count()).toBe(1);
  });

  it("refuses a confirmed intent against a damaged current evidence head", async () => {
    const journal = await started();
    await restore(journal);
    await answer(journal, committed(R0 + 1));
    await raw(journal).table("meta").update(DOC, { evidenceHead: { segmentHash: null, lastSequenceTo: 1 } });
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
    expect(await table(journal).toArray()).toEqual([intentFor(0, R0 + 1)]);
  });

  it("keeps confirmed annotation work through logout, without counting its queued segment twice", async () => {
    const journal = await started();
    const scope = scopeOf(journal);
    await restore(journal);
    expect(await AtomicDexieJournal.peekLogoutHold(scope, deps)).toEqual({ pending: 1, copies: 0, kept: true });
    await answer(journal, committed(R0 + 1));
    expect((await journal.readEvidence(DOC)).meta?.state).toBe("SYNCED");
    expect(await AtomicDexieJournal.peekLogoutHold(scope, deps)).toEqual({ pending: 1, copies: 0, kept: true });
    expect(await AtomicDexieJournal.peekDocumentHold(scope, DOC, deps)).toBe(true);
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    expect(await journal.hasPendingLogout()).toBe(false);
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1)]);
    await journal.completeRestoreIntent(DOC, intentFor().segmentHash, R0 + 1);
    expect(await AtomicDexieJournal.peekDocumentHold(scope, DOC, deps)).toBe(false);
    await journal.destroyForLogout();
    expect(await AtomicDexieJournal.peekLogoutHold(scope, deps)).toEqual({ pending: 0, copies: 0, kept: false });
  });

  it("reads only the current owner and document, and respects the existing logout fence", async () => {
    const first = await started();
    await restore(first);
    const second = await started();
    expect(await second.readRestoreIntents(DOC)).toEqual([]);
    expect(await first.readRestoreIntents(OTHER)).toEqual([]);
    await raw(first).table("control").put({ key: "logout", state: "closing" });
    await expect(first.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "logout_in_progress" });
    await expect(first.completeRestoreIntent(DOC, intentFor().segmentHash, R0 + 1)).rejects.toMatchObject({ code: "logout_in_progress" });
    await expect(first.saveSegment(DOC, { ...chain.segments[1]!, restoreFromRevision: 1 }, UTC, 1))
      .rejects.toMatchObject({ code: "logout_in_progress" });
    expect(await table(first).toArray()).toEqual([intentFor()]);
  });

  it("the explicit post-submission discard removes only this document's intents", async () => {
    const journal = await started();
    await restore(journal);
    const other = { ...intentFor(), documentId: OTHER };
    await table(journal).add(other);
    await journal.discardAfterSubmission(DOC);
    expect(await journal.readRestoreIntents(DOC)).toEqual([]);
    expect(await table(journal).toArray()).toEqual([other]);
  });

  it("authorized recovery discards labels of discarded unconfirmed segments and preserves earlier confirmed labels", async () => {
    const journal = await started();
    await restore(journal);
    await answer(journal, committed(R0 + 1));
    await restore(journal, 1);
    await answer(journal, () => ({ status: "stale_base", currentRevision: 9 }));
    await journal.adoptServerEvidence(DOC, openedAfter(chain.segments[2]!, 9), true, UTC, 2);
    expect((await journal.readEvidence(DOC)).pending).toEqual([]);
    expect(await journal.readSalvage(DOC)).toHaveLength(1);
    expect(await journal.readRestoreIntents(DOC)).toEqual([intentFor(0, R0 + 1)]);
  });

  it("upgrades a version 5 journal without changing any existing record", async () => {
    const source = await started();
    await save(source, chain.segments[0]!);
    const scope = kit.nextScope();
    const old = new Dexie(`ductus-journal-v1-${scope}`, deps);
    old.version(1).stores({ snapshots: "documentId", pending: "[documentId+localSeq],documentId", meta: "documentId" });
    old.version(2).stores({ control: "key" });
    old.version(3).stores({ timings: "segmentHash,documentId" });
    old.version(4).stores({ salvage: "++id,documentId" });
    old.version(5).stores({ works: "documentId" });
    const before = new Map<string, unknown[]>();
    for (const name of ["snapshots", "pending", "meta", "control", "timings", "salvage", "works"]) {
      const rows = await raw(source).table(name).toArray();
      before.set(name, rows);
      await old.table(name).bulkPut(rows);
    }
    await old.open();
    old.close();
    const upgraded = kit.open(scope);
    expect(await upgraded.readRestoreIntents(DOC)).toEqual([]);
    expect(raw(upgraded).verno).toBe(7);
    for (const [name, rows] of before) expect(await raw(upgraded).table(name).toArray()).toEqual(rows);
  });
});

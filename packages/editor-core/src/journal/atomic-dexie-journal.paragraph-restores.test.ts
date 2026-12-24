// @vitest-environment node
/** R-12a: the label owed for one restored paragraph is kept like a restore's, in a store of its own. */
import Dexie from "dexie";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { EvidenceSegmentInput, RestoreIntent } from "../sync/journal-types";
import {
  answer, capture, committed, DOC, deps, journalKit, openedAfter, R0, raw, save, UTC, type Chain,
} from "../sync/runner/evidence-test-kit";

import { AtomicDexieJournal } from "./atomic-dexie-journal";

const kit = journalKit("7");
let chain: Chain;
beforeAll(async () => { chain = await capture(4); }, 60_000);
afterEach(kit.cleanup);

const scopeOf = (journal: AtomicDexieJournal) => raw(journal).name.slice("ductus-journal-v1-".length);
const rowsOf = (journal: AtomicDexieJournal, name = "paragraphRestoreIntents") =>
  raw(journal).table<RestoreIntent, [string, string]>(name).toArray();
const hashOf = (index: number) => chain.segments[index]!.sha256;
const paragraph = (index = 0, confirmedRevision: number | null = null): RestoreIntent => ({
  documentId: DOC, segmentHash: hashOf(index), fromRevision: 1, confirmedRevision, scope: "paragraph",
});

async function started(scope?: string) {
  const journal = kit.open(scope);
  await journal.startEvidence(DOC, chain.opened, UTC);
  return journal;
}

async function restore(journal: AtomicDexieJournal, index: number, over: Partial<EvidenceSegmentInput>) {
  const localSeq = (await journal.readEvidence(DOC)).meta!.localSeq;
  return journal.saveSegment(DOC, { ...chain.segments[index]!, ...over }, UTC, localSeq);
}
const restoreParagraph = (journal: AtomicDexieJournal, index = 0) => restore(journal, index, { restoreParagraphFromRevision: 1 });

/** What a tab of a release before this store leaves: the segment is settled, the paragraph's row untouched. */
async function settledByOlderTab(journal: AtomicDexieJournal) {
  await restoreParagraph(journal);
  await answer(journal, committed(R0 + 1));
  await raw(journal).table("paragraphRestoreIntents").update([DOC, hashOf(0)], { confirmedRevision: null });
}

describe("R-12a: durable intent of one restored paragraph", () => {
  it("is saved with its segment, survives a reload and names the receipt's revision", async () => {
    const journal = await started();
    const saved = await restoreParagraph(journal);
    expect(saved.pending.tx).not.toHaveProperty("restoreParagraphFromRevision");
    const scope = scopeOf(journal);
    journal.close();
    const reopened = kit.open(scope);
    expect(await reopened.readRestoreIntents(DOC)).toEqual([paragraph()]);
    await answer(reopened, committed(R0 + 1));
    expect(await reopened.readRestoreIntents(DOC)).toEqual([paragraph(0, R0 + 1)]);
    await reopened.completeRestoreIntent(DOC, hashOf(0), R0 + 1, "paragraph");
    expect(await reopened.readRestoreIntents(DOC)).toEqual([]);
  });

  it("is never kept as, or released by, a restore of the whole version", async () => {
    const journal = await started();
    await restoreParagraph(journal);
    await answer(journal, committed(R0 + 1));
    expect(await rowsOf(journal, "restoreIntents")).toEqual([]);
    expect((await rowsOf(journal))[0]).not.toHaveProperty("scope");
    await journal.completeRestoreIntent(DOC, hashOf(0), R0 + 1);
    expect(await journal.readRestoreIntents(DOC)).toEqual([paragraph(0, R0 + 1)]);
  });

  it("refuses both fields on one segment and an invalid source, changing nothing", async () => {
    const journal = await started();
    for (const over of [
      { restoreFromRevision: 1, restoreParagraphFromRevision: 1 }, { restoreParagraphFromRevision: 0 }, { restoreParagraphFromRevision: R0 + 1 },
    ]) await expect(restore(journal, 0, over)).rejects.toMatchObject({ code: "invalid_input" });
    expect((await journal.readEvidence(DOC)).pending).toEqual([]);
    expect(await rowsOf(journal)).toEqual([]);
  });

  it("refuses one segment marked as both kinds", async () => {
    const journal = await started();
    await restoreParagraph(journal);
    await raw(journal).table("restoreIntents").add((await rowsOf(journal))[0]);
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
  });

  it("counts as unsynced work at sign-out until its label is settled", async () => {
    const journal = await started();
    const scope = scopeOf(journal);
    await restoreParagraph(journal);
    expect(await AtomicDexieJournal.peekLogoutHold(scope, deps)).toEqual({ pending: 1, copies: 0, kept: true });
    await answer(journal, committed(R0 + 1));
    expect(await AtomicDexieJournal.peekLogoutHold(scope, deps)).toEqual({ pending: 1, copies: 0, kept: true });
    expect(await AtomicDexieJournal.peekDocumentHold(scope, DOC, deps)).toBe(true);
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    await journal.completeRestoreIntent(DOC, hashOf(0), R0 + 1, "paragraph");
    expect(await AtomicDexieJournal.peekDocumentHold(scope, DOC, deps)).toBe(false);
    await journal.destroyForLogout();
  });

  it("goes with the document's discard, and with a discarded unconfirmed segment", async () => {
    const discarded = await started();
    await restoreParagraph(discarded);
    await discarded.discardAfterSubmission(DOC);
    expect(await rowsOf(discarded)).toEqual([]);

    const adopted = await started();
    await restoreParagraph(adopted);
    await answer(adopted, committed(R0 + 1));
    await restoreParagraph(adopted, 1);
    await answer(adopted, () => ({ status: "stale_base", currentRevision: 9 }));
    await adopted.adoptServerEvidence(DOC, openedAfter(chain.segments[2]!, 9), true, UTC, 2);
    expect(await adopted.readRestoreIntents(DOC)).toEqual([paragraph(0, R0 + 1)]);
  });

  it("an intent an older tab left behind is readable and can be let go, with no revision invented", async () => {
    const journal = await started();
    await settledByOlderTab(journal);
    expect(await journal.readRestoreIntents(DOC)).toEqual([paragraph()]);
    await journal.completeRestoreIntent(DOC, hashOf(0), null, "paragraph");
    expect(await journal.readRestoreIntents(DOC)).toEqual([]);
  });

  it("an intent whose segment still waits is never let go without a revision, nor is a whole version's", async () => {
    const journal = await started();
    await restoreParagraph(journal);
    await journal.completeRestoreIntent(DOC, hashOf(0), null, "paragraph");
    expect(await journal.readRestoreIntents(DOC)).toEqual([paragraph()]);
    await expect(journal.completeRestoreIntent(DOC, hashOf(0), null)).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("a whole version's intent whose segment is gone still fails closed", async () => {
    const journal = await started();
    await restore(journal, 0, { restoreFromRevision: 1 });
    await answer(journal, committed(R0 + 1));
    await raw(journal).table("restoreIntents").update([DOC, hashOf(0)], { confirmedRevision: null });
    await expect(journal.readRestoreIntents(DOC)).rejects.toMatchObject({ code: "incomplete_store" });
  });

  it("upgrades a version 6 journal without changing a record; the older release's stores do not show the paragraph", async () => {
    const source = await started();
    await restore(source, 0, { restoreFromRevision: 1 });
    await answer(source, committed(R0 + 1));
    await save(source, chain.segments[1]!);
    const scope = kit.nextScope();
    const older = () => {
      const db = new Dexie(`ductus-journal-v1-${scope}`, deps);
      db.version(6).stores({
        snapshots: "documentId", pending: "[documentId+localSeq],documentId", meta: "documentId", control: "key",
        timings: "segmentHash,documentId", salvage: "++id,documentId", works: "documentId",
        restoreIntents: "[documentId+segmentHash],documentId",
      });
      return db;
    };
    const old = older();
    const before = new Map<string, unknown[]>();
    for (const { name } of old.tables) {
      const rows = await raw(source).table(name).toArray();
      before.set(name, rows);
      await old.table(name).bulkPut(rows);
    }
    old.close();
    const upgraded = kit.open(scope);
    expect(await upgraded.readRestoreIntents(DOC)).toEqual([{ ...paragraph(0, R0 + 1), scope: undefined }]);
    expect(raw(upgraded).verno).toBe(7);
    for (const [name, rows] of before) expect(await raw(upgraded).table(name).toArray()).toEqual(rows);

    await answer(upgraded, committed(R0 + 2));
    await restoreParagraph(upgraded, 2);
    upgraded.close();
    const tab = older();
    try {
      expect(await tab.table("restoreIntents").toArray()).toEqual(before.get("restoreIntents"));
    } finally {
      tab.close();
    }
  });
});

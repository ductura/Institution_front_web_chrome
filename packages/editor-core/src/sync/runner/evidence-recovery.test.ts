// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { emptyDocument } from "../../document/document";
import { jcsUtf8Bytes } from "../../document/forensics/jcs";
import { outcomeToEvents, type DrainOutcome } from "../drain";
import type { EvidenceOpening, EvidenceSegmentTransaction, PendingTransaction } from "../journal-types";
import type { BuiltSegment } from "../../editor";
import { AtomicDexieJournal } from "../../journal/atomic-dexie-journal";

import {
  capture, conflict, deps, DOC, journalKit, json, openedAfter, PROFILE, R0, raw, receiptKey, runnerFor, save, server, shifting, trusted, UTC,
  type Chain,
} from "./evidence-test-kit";

/**
 * F-8 3d-2b1 (DAN-285, contract #476 c.6385900370, points 1-11): a document
 * with evidence leaves CONFLICT and RECOVERY_REQUIRED only by taking the
 * server's version, with a copy of the local text kept until the author lets
 * it go. Every key, id and text is invented.
 */

const DECIDED = "2026-10-24T13:00:00.000Z";
const kit = journalKit("9");
afterEach(kit.cleanup);

let local: Chain;
let SEG: BuiltSegment[];
/** Another device's chain: what the server holds when ours is refused. */
let OTHER: BuiltSegment[];
let SERVER: EvidenceOpening;
beforeAll(async () => {
  local = await capture(4);
  SEG = local.segments;
  OTHER = (await capture(2, 1, null, "Uvod s drugog uredaja")).segments;
  SERVER = openedAfter(OTHER[1]!, R0 + 2);
}, 60_000);

async function started(): Promise<AtomicDexieJournal> {
  const journal = kit.open();
  await journal.startEvidence(DOC, local.opened, UTC);
  return journal;
}
/** Rows 1..`rows` queued, then the server refuses row 1 with `answer`. */
async function refused(rows: number, answer: Response): Promise<AtomicDexieJournal> {
  const journal = await started();
  for (const built of SEG.slice(0, rows)) await save(journal, built);
  await runnerFor(journal, server(R0, () => answer)).step(DOC);
  return journal;
}
const chainConflict = () => conflict("chain_conflict", R0 + 2);
const seqOf = async (journal: AtomicDexieJournal) => (await journal.readEvidence(DOC)).meta!.localSeq;

/** Everything the journal holds for `DOC`, to prove a refusal wrote nothing. */
async function everything(journal: AtomicDexieJournal) {
  return {
    contents: await journal.readEvidence(DOC),
    timings: await raw(journal).table("timings").toArray(),
    salvage: await raw(journal).table("salvage").toArray(),
  };
}
async function refuses(journal: AtomicDexieJournal, code: string, write: () => Promise<unknown>) {
  const before = await everything(journal);
  await expect(write()).rejects.toMatchObject({ code });
  expect(await everything(journal)).toEqual(before);
}

describe("F-8 3d-2b1: leaving CONFLICT and RECOVERY_REQUIRED", () => {
  it("#733: a confirmed take reads each field of the answer once and writes what it checked", async () => {
    const journal = await refused(2, chainConflict());
    const { opening, reads } = shifting(SERVER);
    const meta = await journal.adoptServerEvidence(DOC, opening, true, DECIDED, await seqOf(journal));
    expect(meta).toMatchObject({
      evidenceHead: { segmentHash: OTHER[1]!.sha256, lastSequenceTo: 2 }, evidenceProfileId: PROFILE,
    });
    const after = await journal.readEvidence(DOC);
    expect(after.meta).toEqual(meta);
    expect(after.snapshot?.revision).toBe(R0 + 2);
    expect(jcsUtf8Bytes(after.snapshot!.document)).toEqual(SERVER.document);
    for (const field of ["documentId", "currentRevision", "lastSequenceTo", "headSegmentHash", "evidenceProfileId", "documentHash", "document"]) {
      expect(reads[field], field).toBe(1);
    }
  });
  it.each(["stale_base", "chain_conflict", "not_continuous"] as const)("1: after %s nothing is taken without a confirmation", async (status) => {
    const journal = await refused(2, conflict(status, R0 + 2));
    expect((await journal.readEvidence(DOC)).meta?.state).toBe("CONFLICT");
    await refuses(journal, "confirmation_required", async () =>
      journal.adoptServerEvidence(DOC, SERVER, false, DECIDED, await seqOf(journal)));
  });

  it("2: a confirmed take: the server's text, revision and head, the local text kept, nothing owed", async () => {
    const journal = await refused(2, chainConflict());
    const before = await journal.readEvidence(DOC);
    const meta = await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, before.meta!.localSeq);
    expect(meta).toEqual({
      documentId: DOC, localSeq: before.meta!.localSeq + 1, state: "SYNCED",
      evidenceHead: { segmentHash: OTHER[1]!.sha256, lastSequenceTo: 2 }, evidenceProfileId: PROFILE,
    });
    const after = await journal.readEvidence(DOC);
    expect(after.pending).toEqual([]);
    expect(after.meta).toEqual(meta);
    expect(after.snapshot).toMatchObject({ revision: R0 + 2, savedAt: DECIDED });
    expect(jcsUtf8Bytes(after.snapshot!.document)).toEqual(SERVER.document);
    expect(await journal.readSalvage(DOC)).toEqual([{
      id: expect.any(Number), documentId: DOC, document: before.snapshot!.document,
      cause: "CONFLICT", localSeq: before.meta!.localSeq, decidedAt: DECIDED,
    }]);
    expect(await runnerFor(journal, server()).step(DOC)).toEqual({ kind: "idle" });
  });

  it("2b: in CONFLICT the server's version must reach the revision the conflict named", async () => {
    const journal = await refused(2, chainConflict());
    // Nothing was acknowledged, so the page-load opening is not behind this
    // device; it is behind the server that refused the row.
    await refuses(journal, "invalid_input", () => journal.adoptServerEvidence(DOC, local.opened, true, DECIDED, 2));
    await refuses(journal, "invalid_input", () =>
      journal.adoptServerEvidence(DOC, openedAfter(OTHER[0]!, R0 + 1), true, DECIDED, 2));
    await expect(journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2)).resolves.toMatchObject({ state: "SYNCED" });
  });

  it("3: RECOVERY_REQUIRED: only the diverged row owed needs no confirmation; a newer row does", async () => {
    const one = await refused(1, json(409, { status: "txid_reused" }));
    expect((await one.readEvidence(DOC)).meta?.state).toBe("RECOVERY_REQUIRED");
    await expect(one.adoptServerEvidence(DOC, SERVER, false, DECIDED, 1)).resolves.toMatchObject({ state: "SYNCED" });
    expect(await one.readSalvage(DOC)).toMatchObject([{ cause: "RECOVERY_REQUIRED" }]);
    const two = await refused(2, json(409, { status: "txid_reused" }));
    await refuses(two, "confirmation_required", () => two.adoptServerEvidence(DOC, SERVER, false, DECIDED, 2));
    await expect(two.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2)).resolves.toMatchObject({ state: "SYNCED" });
  });

  it("4: after the take the chain continues the server's head, on the server's revision", async () => {
    const journal = await refused(2, chainConflict());
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2);
    await expect(journal.saveSegment(DOC, SEG[2]!, UTC, 3)).rejects.toMatchObject({ code: "chain_broken" });
    const next = (await capture(1, 3, OTHER[1]!.sha256, "Uvod s drugog uredaja")).segments[0]!;
    await journal.saveSegment(DOC, next, UTC, 3);
    const net = server(R0 + 2);
    expect(await runnerFor(journal, net).step(DOC)).toMatchObject({ kind: "sent", state: "SYNCED", ackedRevision: R0 + 3 });
    expect(net.calls.map(({ body }) => body.baseRevision)).toEqual([R0 + 2]);
    expect((await journal.readEvidence(DOC)).meta?.evidenceHead).toEqual({ segmentHash: next.sha256, lastSequenceTo: 3 });
  });

  it("ED-POB-16: the text kept over the version taken is owed until the next write, also in a new connection", async () => {
    const scope = kit.nextScope();
    const journal = kit.open(scope);
    await journal.startEvidence(DOC, local.opened, UTC);
    for (const built of SEG.slice(0, 2)) await save(journal, built);
    await runnerFor(journal, server(R0, chainConflict)).step(DOC);
    expect(await journal.readKept(DOC)).toBeNull();
    const document = (await journal.readEvidence(DOC)).snapshot!.document;
    await refuses(journal, "invalid_input", () => journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document, over: -1 }));
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document, over: R0 });
    const kept = { document, revision: R0 + 2, over: R0 };
    // Another load of the same version changes nothing: the choice is still owed, so the work is not ready to submit.
    const again = kit.open(scope);
    await again.startEvidence(DOC, SERVER, UTC);
    expect(await again.readKept(DOC)).toEqual(kept);
    const held = () => AtomicDexieJournal.peekDocumentHold(scope, DOC, deps);
    expect(await held()).toBe(true);
    const next = (await capture(1, 3, OTHER[1]!.sha256, "Uvod s drugog uredaja")).segments[0]!;
    await again.saveSegment(DOC, next, UTC, 3);
    expect(await again.readKept(DOC)).toBeNull();
    await runnerFor(again, server(R0 + 2)).step(DOC);
    expect(await held()).toBe(false);
    expect(await again.readSalvage(DOC)).toHaveLength(1);
  });

  it("ED-POB-16: when the server moved past the version decided about, the kept text is in CONFLICT with it again", async () => {
    const journal = await refused(2, chainConflict());
    const document = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document, over: R0 });
    await refuses(journal, "invalid_input", () => journal.reopenConflict(DOC, R0 + 2, DECIDED));
    expect(await journal.reopenConflict(DOC, R0 + 3, DECIDED)).toMatchObject({ state: "CONFLICT", localSeq: 4, conflictRevision: R0 + 3 });
    expect((await journal.readEvidence(DOC)).snapshot).toEqual({ documentId: DOC, revision: R0, document, savedAt: DECIDED });
    expect(await journal.readKept(DOC)).toBeNull();
    await refuses(journal, "not_queued", () => journal.reopenConflict(DOC, R0 + 4, DECIDED));
    // The author's next decision is about the newer version only.
    await refuses(journal, "invalid_input", () => journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 4));
    await expect(journal.adoptServerEvidence(DOC, { ...SERVER, currentRevision: R0 + 3 }, true, DECIDED, 4)).resolves.toMatchObject({ state: "SYNCED" });
    // Taking the server's version keeps nothing over it.
    expect(await journal.readKept(DOC)).toBeNull();
  });

  it("ED-POB-16: a kept text equal to the server's is not owed", async () => {
    const journal = await refused(2, chainConflict());
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document: JSON.parse(new TextDecoder().decode(SERVER.document)), over: R0 });
    expect(await journal.readKept(DOC)).toBeNull();
  });

  it("5: refusals write nothing", async () => {
    const owing = await started();
    await save(owing, SEG[0]!);
    await refuses(owing, "not_in_recovery", () => owing.adoptServerEvidence(DOC, SERVER, true, DECIDED, 1));
    const plain = kit.open();
    await plain.saveLocal(DOC, {
      kind: "REPLACE_DOCUMENT", clientTransactionId: "tx-zamjena", baseRevision: R0,
      document: emptyDocument(() => "aaaaaaaa-0000-4000-8000-000000000001"), createdAt: UTC,
    }, UTC, 0);
    await expect(plain.adoptServerEvidence(DOC, SERVER, true, DECIDED, 1)).rejects.toMatchObject({ code: "mixed_queue" });
    const journal = await refused(2, chainConflict());
    const cases: [string, () => Promise<unknown>][] = [
      ["invalid_input", () => journal.adoptServerEvidence(DOC, { ...SERVER, documentId: "drugi-dokument" }, true, DECIDED, 2)],
      ["invalid_input", () => journal.adoptServerEvidence(DOC, { ...SERVER, documentHash: "a".repeat(64) }, true, DECIDED, 2)],
      ["invalid_input", () => journal.adoptServerEvidence(DOC, { ...SERVER, currentRevision: R0 - 1 }, true, DECIDED, 2)],
      ["invalid_input", () => journal.adoptServerEvidence(DOC, local.opened, true, "nije-vrijeme", 2)],
      ["stale_local_sequence", () => journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 1)],
    ];
    for (const [code, write] of cases) await refuses(journal, code, write);
    // The server's head may not fall behind a head this device already had acknowledged.
    const acked = await started();
    await save(acked, SEG[0]!);
    await save(acked, SEG[1]!);
    await runnerFor(acked, server(R0)).step(DOC);
    await runnerFor(acked, server(R0 + 1, () => chainConflict())).step(DOC);
    await refuses(acked, "invalid_input", () => acked.adoptServerEvidence(DOC, local.opened, true, DECIDED, 2));
    await raw(journal).table("control").put({ key: "logout", state: "closing" });
    await refuses(journal, "logout_in_progress", () => journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2));
  });

  it.each([
    ["salvage", "creating"], ["pending", "deleting"], ["snapshots", "updating"], ["meta", "updating"],
  ] as const)("6: a failure writing %s leaves the document in CONFLICT with its rows", async (table, hook) => {
    const journal = await refused(2, chainConflict());
    const before = await everything(journal);
    raw(journal).table(table).hook(hook as "creating", () => {
      throw new Error("synthetic IndexedDB failure");
    });
    await expect(journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2)).rejects.toThrow();
    expect(await everything(journal)).toEqual(before);
  });

  it("7: a stopped recorder: the take clears the stop and keeps the uncovered text with its cause", async () => {
    const journal = await started();
    await save(journal, SEG[0]!);
    const uncovered = (await capture(1, 1, null, "Nepokriveni tekst")).segments[0]!;
    const text = JSON.parse(new TextDecoder().decode(uncovered.document));
    await journal.saveUncovered(DOC, text, "gap", UTC, 1);
    await runnerFor(journal, server(R0, () => chainConflict())).step(DOC);
    expect((await journal.readEvidence(DOC)).meta).toMatchObject({ state: "CONFLICT", evidenceStopped: "gap" });
    const meta = await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2);
    expect(meta.evidenceStopped).toBeUndefined();
    expect(await journal.readSalvage(DOC)).toMatchObject([{ document: text, cause: "CONFLICT", evidenceStopped: "gap" }]);
  });

  it("7: a stopped recorder with nothing owed: a confirmed take is the way out, and logout opens once the copy goes", async () => {
    const journal = await started();
    await save(journal, SEG[0]!);
    const text = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.saveUncovered(DOC, text, "unsupported_step", UTC, 1);
    await refuses(journal, "not_in_recovery", () => journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2));
    await runnerFor(journal, server()).step(DOC);
    expect((await journal.readEvidence(DOC)).meta).toMatchObject({ state: "LOCAL_DURABLE", evidenceStopped: "unsupported_step" });
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    const server1 = openedAfter(SEG[0]!, R0 + 1);
    await refuses(journal, "confirmation_required", () => journal.adoptServerEvidence(DOC, server1, false, DECIDED, 2));
    expect(await journal.adoptServerEvidence(DOC, server1, true, DECIDED, 2)).toEqual({
      documentId: DOC, localSeq: 3, state: "SYNCED", evidenceHead: { segmentHash: SEG[0]!.sha256, lastSequenceTo: 1 },
      evidenceProfileId: PROFILE,
    });
    const [copy] = await journal.readSalvage(DOC);
    expect(copy).toMatchObject({ cause: "EVIDENCE_STOPPED", evidenceStopped: "unsupported_step", document: text });
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    await journal.releaseSalvage(DOC, copy!.id);
    await expect(journal.destroyForLogout()).resolves.toBeUndefined();
  });

  it("7: a stopped recorder whose owed row the server refuses for good: a confirmed take is the way out", async () => {
    const journal = await started();
    await save(journal, SEG[0]!);
    const text = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.saveUncovered(DOC, text, "unsupported_step", UTC, 1);
    await runnerFor(journal, server(R0, () => json(413, { status: "too_large" }))).step(DOC);
    expect((await journal.readEvidence(DOC)).meta).toMatchObject({ state: "ERROR", evidenceStopped: "unsupported_step" });
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    await refuses(journal, "confirmation_required", () => journal.adoptServerEvidence(DOC, local.opened, false, DECIDED, 2));
    await expect(journal.adoptServerEvidence(DOC, local.opened, true, DECIDED, 2)).resolves.toMatchObject({ state: "SYNCED" });
    expect((await journal.readEvidence(DOC)).pending).toEqual([]);
    const [copy] = await journal.readSalvage(DOC);
    expect(copy).toMatchObject({ cause: "EVIDENCE_STOPPED", evidenceStopped: "unsupported_step", document: text });
    await journal.releaseSalvage(DOC, copy!.id);
    await expect(journal.destroyForLogout()).resolves.toBeUndefined();
  });

  it("7: a stopped recorder in RECOVERY_REQUIRED: replacing its uncovered text needs a confirmation", async () => {
    const journal = await started();
    await save(journal, SEG[0]!);
    const text = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.saveUncovered(DOC, text, "gap", UTC, 1);
    await runnerFor(journal, server(R0, () => json(409, { status: "txid_reused" }))).step(DOC);
    expect((await journal.readEvidence(DOC)).meta).toMatchObject({ state: "RECOVERY_REQUIRED", evidenceStopped: "gap" });
    await refuses(journal, "confirmation_required", () => journal.adoptServerEvidence(DOC, local.opened, false, DECIDED, 2));
    await expect(journal.adoptServerEvidence(DOC, local.opened, true, DECIDED, 2)).resolves.toMatchObject({ state: "SYNCED" });
    expect(await journal.readSalvage(DOC)).toMatchObject([{ cause: "RECOVERY_REQUIRED", evidenceStopped: "gap", document: text }]);
  });

  it.each([
    ["no answer", () => new Error("connection dropped"), [trusted.key]],
    ["a refused session", () => json(401, { status: "unauthenticated" }), [trusted.key]],
    ["a commit whose receipt does not verify", undefined, [receiptKey("kljuc-izmisljeni-2").key]],
  ] as const)("7: a stopped recorder in ERROR after %s still owes its row: no take", async (_, reply, keys) => {
    const journal = await started();
    await save(journal, SEG[0]!);
    const text = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.saveUncovered(DOC, text, "unsupported_step", UTC, 1);
    await runnerFor(journal, reply ? server(R0, reply) : server(R0), [...keys]).step(DOC);
    expect((await journal.readEvidence(DOC)).meta).toMatchObject({ state: "ERROR", evidenceStopped: "unsupported_step" });
    await refuses(journal, "not_in_recovery", () => journal.adoptServerEvidence(DOC, local.opened, true, DECIDED, 2));
  });

  it("7: a refusal for good stops counting once the row is answered otherwise", async () => {
    const journal = await started();
    await save(journal, SEG[0]!);
    const text = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.saveUncovered(DOC, text, "unsupported_step", UTC, 1);
    await runnerFor(journal, server(R0, () => json(404, { status: "not_found" }))).step(DOC);
    // A refused session recorded without a hold: only the cleared refusal stops the take.
    const [row] = (await journal.readEvidence(DOC)).pending;
    await journal.recordAnswer(DOC, row!, { status: "unauthenticated" }, "ERROR");
    const meta = (await journal.readEvidence(DOC)).meta;
    expect(meta).toMatchObject({ state: "ERROR" });
    expect(meta?.awaitingReceipt).toBeUndefined();
    await refuses(journal, "not_in_recovery", () => journal.adoptServerEvidence(DOC, local.opened, true, DECIDED, 2));
  });

  it("8: a kept copy blocks logout until the author lets it go; then everything goes", async () => {
    const journal = await refused(1, chainConflict());
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 1);
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    const [copy] = await journal.readSalvage(DOC);
    await expect(journal.releaseSalvage("drugi-dokument", copy!.id)).rejects.toMatchObject({ code: "not_queued" });
    await journal.releaseSalvage(DOC, copy!.id);
    expect(await journal.readSalvage(DOC)).toEqual([]);
    const scope = raw(journal).name.slice("ductus-journal-v1-".length);
    await journal.destroyForLogout();
    const after = kit.open(scope);
    expect(await after.readEvidence(DOC)).toEqual({ snapshot: null, pending: [], meta: null });
    expect(await raw(after).table("timings").count()).toBe(0);
    expect(await after.readSalvage(DOC)).toEqual([]);
  });

  it("9: a late answer for a dropped row changes nothing", async () => {
    const journal = await refused(2, chainConflict());
    const [dropped] = (await journal.readEvidence(DOC)).pending as PendingTransaction<EvidenceSegmentTransaction>[];
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2);
    const before = await everything(journal);
    const late: DrainOutcome[] = [
      { status: "committed", revision: R0 + 1, receipt: { status: "signed", signedReceipt: trusted.sign({ documentId: DOC, clientTransactionId: dropped!.tx.clientTransactionId, revision: R0 + 1, segmentHash: dropped!.tx.segmentHash }) } },
      { status: "stale_base", currentRevision: R0 + 2 },
    ];
    for (const outcome of late) {
      const events = await outcomeToEvents(outcome, {
        expected: { documentId: DOC, clientTransactionId: dropped!.tx.clientTransactionId, revision: R0 + 1 },
        verify: async () => true,
      }, { sent: dropped!, pending: (await journal.readEvidence(DOC)).pending });
      expect(events).toEqual([]);
      await journal.recordAnswer(DOC, dropped!, outcome, null);
    }
    expect(await everything(journal)).toEqual(before);
  });

  it("9b: another tab's answer for a row the take dropped changes nothing, through the runner too", async () => {
    const journal = await started();
    await save(journal, SEG[0]!);
    await save(journal, SEG[1]!);
    const [sent] = (await journal.readEvidence(DOC)).pending;
    let taken: Awaited<ReturnType<typeof everything>> | undefined;
    // Tab B's request is out; meanwhile tab A is refused on the same row and
    // its author takes the server's version. Then B's connection drops.
    const tabB = runnerFor(journal, server(R0, async () => {
      await runnerFor(journal, server(R0, () => chainConflict())).step(DOC);
      await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2);
      taken = await everything(journal);
      return new Error("connection dropped");
    }));
    await tabB.step(DOC);
    expect(taken?.contents.meta).toMatchObject({ state: "SYNCED" });
    expect(await everything(journal)).toEqual(taken);
    // The state tab B computes when it read the CONFLICT before the take.
    await journal.recordAnswer(DOC, sent!, { status: "transport_error" }, "CONFLICT");
    expect(await everything(journal)).toEqual(taken);
  });

  it.each([
    ["CONFLICT", chainConflict], ["RECOVERY_REQUIRED", () => json(409, { status: "txid_reused" })],
  ] as const)("10: %s refuses every other write, as before", async (state, answer) => {
    const journal = await refused(1, answer());
    expect((await journal.readEvidence(DOC)).meta?.state).toBe(state);
    const text = (await journal.readEvidence(DOC)).snapshot!.document;
    await refuses(journal, "sticky_state", () => journal.saveSegment(DOC, SEG[1]!, UTC, 1));
    await refuses(journal, "sticky_state", () => journal.saveUncovered(DOC, text, "gap", UTC, 1));
    await refuses(journal, "sticky_state", () => journal.saveLocal(DOC, {
      kind: "REPLACE_DOCUMENT", clientTransactionId: "tx-zamjena", baseRevision: R0, document: text, createdAt: UTC,
    }, UTC, 1));
  });
});

describe("OPORAVAK-SLANJA: leaving a refused row by the author's decision", () => {
  const invalid = () => json(422, { status: "invalid" });
  const take = (journal: AtomicDexieJournal, seq: number, confirmed = true, opening = SERVER) =>
    journal.adoptServerEvidence(DOC, opening, confirmed, DECIDED, seq, undefined, undefined, "refused");

  it("takes the server's version only with the decision and the confirmation, and keeps a copy", async () => {
    const journal = await refused(2, invalid());
    const before = await journal.readEvidence(DOC);
    expect(before.meta).toMatchObject({ state: "ERROR", refusedLocalSeq: 1 });
    await refuses(journal, "not_in_recovery", () => journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2));
    await refuses(journal, "confirmation_required", () => take(journal, 2, false));
    await refuses(journal, "stale_local_sequence", () => take(journal, 1));
    const meta = await take(journal, 2);
    expect(meta).toMatchObject({ state: "SYNCED", localSeq: 3 });
    expect(meta).not.toHaveProperty("refusedLocalSeq");
    const after = await journal.readEvidence(DOC);
    expect(after.pending).toEqual([]);
    expect(jcsUtf8Bytes(after.snapshot!.document)).toEqual(SERVER.document);
    expect(await journal.readSalvage(DOC)).toMatchObject([{ cause: "REFUSED", document: before.snapshot!.document }]);
    expect(await journal.readKept(DOC)).toBeNull();
  });

  it("takes the version also with a change saved after the refusal", async () => {
    const journal = await refused(1, invalid());
    await save(journal, SEG[1]!);
    expect((await journal.readEvidence(DOC)).meta?.state).not.toBe("ERROR");
    await expect(take(journal, 2)).resolves.toMatchObject({ state: "SYNCED" });
  });

  it("a row that was not refused for good is never dropped", async () => {
    const waiting = await started();
    await save(waiting, SEG[0]!);
    await refuses(waiting, "not_in_recovery", () => take(waiting, 1));
    const held = await refused(1, json(503, { status: "unavailable" }));
    await refuses(held, "not_in_recovery", () => take(held, 1));
  });

  it("the kept text carries the mark, and a conflict reopened over it still does", async () => {
    const journal = await refused(2, invalid());
    const document = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document, over: R0 }, "refused");
    expect(await journal.readKept(DOC)).toEqual({ document, revision: R0 + 2, over: R0, stepsNotReceived: true });
    expect(await journal.reopenConflict(DOC, R0 + 3, DECIDED)).toMatchObject({ state: "CONFLICT", stepsNotReceived: true });
    const newer = { ...SERVER, currentRevision: R0 + 3 };
    const meta = await journal.adoptServerEvidence(DOC, newer, true, DECIDED, 4, undefined, { document, over: R0 });
    expect(meta).not.toHaveProperty("stepsNotReceived");
    expect(await journal.readKept(DOC)).toMatchObject({ revision: R0 + 3, stepsNotReceived: true });
  });

  // R-143: the cause stands only when every dropped row proves it.
  describe("R-143: the cause of the mark", () => {
    const keptAfter = async (offline: readonly boolean[]) => {
      const journal = await started();
      for (const [at, now] of offline.entries()) await journal.saveSegment(DOC, { ...SEG[at]!, offline: now }, UTC, at);
      await runnerFor(journal, server(R0, invalid)).step(DOC);
      const document = (await journal.readEvidence(DOC)).snapshot!.document;
      await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, offline.length, undefined, { document, over: R0 }, "refused");
      return { journal, document };
    };

    it("is offline when every dropped step was recorded without a network, also over a reopened conflict", async () => {
      const { journal, document } = await keptAfter([true, true]);
      expect(await journal.readKept(DOC)).toMatchObject({ stepsNotReceived: true, interruption: "offline" });
      expect(await journal.reopenConflict(DOC, R0 + 3, DECIDED)).toMatchObject({ stepsNotReceived: true, interruption: "offline" });
      const meta = await journal.adoptServerEvidence(DOC, { ...SERVER, currentRevision: R0 + 3 }, true, DECIDED, 4, undefined, { document, over: R0 });
      expect(meta).not.toHaveProperty("interruption");
      expect(await journal.readKept(DOC)).toMatchObject({ revision: R0 + 3, interruption: "offline" });
    });

    it.each([[[false, false]], [[true, false]], [[false, true]]])("stays unknown when a step was recorded with a network: %j", async (offline) => {
      const { journal } = await keptAfter(offline);
      const kept = await journal.readKept(DOC);
      expect(kept).toMatchObject({ stepsNotReceived: true });
      expect(kept).not.toHaveProperty("interruption");
    });

    it("stays unknown when the recorder stopped, whatever the network was", async () => {
      const journal = await started();
      await journal.saveSegment(DOC, { ...SEG[0]!, offline: true }, UTC, 0);
      await runnerFor(journal, server(R0, invalid)).step(DOC);
      const document = (await journal.readEvidence(DOC)).snapshot!.document;
      await journal.saveUncovered(DOC, document, "unsupported_step", UTC, 1);
      await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document, over: R0 }, "refused");
      const kept = await journal.readKept(DOC);
      expect(kept).toMatchObject({ stepsNotReceived: true });
      expect(kept).not.toHaveProperty("interruption");
    });

    it("is never stored without the mark, nor with another value", async () => {
      const journal = await started();
      for (const wrong of [{ interruption: "offline" }, { stepsNotReceived: true, interruption: "unclean_close" }]) {
        await refuses(journal, "invalid_input", () => journal.saveSegment(DOC, { ...SEG[0]!, ...wrong } as never, UTC, 0));
      }
    });

    it("goes with the mark as the client's statement, the same on every try, and a plain offline row sends none", async () => {
      const journal = await started();
      await journal.saveSegment(DOC, { ...SEG[0]!, stepsNotReceived: true, interruption: "offline" }, UTC, 0);
      await journal.saveSegment(DOC, { ...SEG[1]!, offline: true }, UTC, 1);
      const net = server(R0, () => new Error("offline"));
      const runner = runnerFor(journal, net);
      for (let step = 0; step < 3; step += 1) await runner.step(DOC);
      const causes = net.calls.map(({ text }) => (JSON.parse(text) as { interruption?: unknown }).interruption);
      expect(causes).toEqual([{ cause: "offline", statedBy: "client" }, { cause: "offline", statedBy: "client" }, undefined]);
      expect(net.calls[1]!.text).toBe(net.calls[0]!.text);
    });
  });

  it("a text kept over an ordinary conflict has no mark", async () => {
    const journal = await refused(2, chainConflict());
    const document = (await journal.readEvidence(DOC)).snapshot!.document;
    await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document, over: R0 });
    expect(await journal.readKept(DOC)).not.toHaveProperty("stepsNotReceived");
  });

  it("the row stores the mark and every try of it sends the same one", async () => {
    const journal = await started();
    await refuses(journal, "invalid_input", () => journal.saveSegment(DOC, { ...SEG[0]!, stepsNotReceived: false } as never, UTC, 0));
    await journal.saveSegment(DOC, { ...SEG[0]!, stepsNotReceived: true }, UTC, 0);
    await save(journal, SEG[1]!);
    const net = server(R0, () => new Error("offline"));
    const runner = runnerFor(journal, net);
    for (let step = 0; step < 3; step += 1) await runner.step(DOC);
    const marks = net.calls.map(({ text }) => (JSON.parse(text) as { stepsNotReceived?: unknown }).stepsNotReceived);
    expect(marks).toEqual([true, true, undefined]);
    expect(net.calls[1]!.text).toBe(net.calls[0]!.text);
  });
});

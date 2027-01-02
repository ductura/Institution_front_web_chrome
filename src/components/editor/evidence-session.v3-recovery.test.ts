// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { openWork, type OpenedWork, type OpenOutcome } from "@/client/evidence-ingest";
import { drainJournalFor } from "@/client/evidence-session-deps";
import type { CanonicalDocument, CanonicalDocumentV3 } from "@/domain/document";
import {
  REVISION_ZERO_JCS, REVISION_ZERO_SHA256, REVISION_ZERO_V3_JCS, REVISION_ZERO_V3_SHA256,
} from "@/domain/document/revision-zero";
import { canonicalizeJcs, jcsUtf8Bytes } from "@/domain/forensics/jcs";
import { createBrowserEditStepsV1Replayer } from "@/domain/forensics/replay/edit-steps-v1-browser-replayer";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import { verifyWorkOpening, type VerifiedWorkOpening } from "@/domain/serverSync/work-opening";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptap, canonicalToTiptapV3, createEditorExtensions, createEditorExtensionsV3 } from "@/editor";
import type { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { conflict, DOC, DOMAIN, journalKit, json, PROFILE, raw, server, sha256, trusted } from "@/lib/sync/evidence-test-kit";

import { EvidenceSession, type EvidenceSessionDeps, type SheetDocument } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";
import { applyKeptDocument, documentText } from "./conflict-resolution";

/**
 * PIL-K-V3-OPORAVAK: a work confirmed as schema v3 leaves CONFLICT the way a
 * v1 work does (take the server's version, keep the local text as a copy),
 * through the session and the journal's `adoptServerEvidence` and
 * `readSalvage` under a verified v3 opening; and a v3 work opened again
 * without a network opens from its stored verified opening
 * (PIL-K-V3-BEZ-MREZE) and only from it. Real recorder, headless editors,
 * journal on fake-indexeddb, the kit's commit route with an invented key.
 * Every id, key and text is invented.
 */

const { open: openJournal, cleanup } = journalKit("f");
const editors: Editor[] = [];
afterEach(async () => {
  for (const editor of editors.splice(0)) editor.destroy();
  await cleanup();
});

const encoder = new TextEncoder();
const NOW = "2026-11-23T12:00:00.000Z";
const V3_PROOF = { documentId: DOC, sha256: REVISION_ZERO_V3_SHA256 };
type Version = 1 | 3;

function revisionZero(version: Version, over: Partial<OpenedWork> = {}): OpenedWork {
  const [jcs, hash] = version === 3 ? [REVISION_ZERO_V3_JCS, REVISION_ZERO_V3_SHA256] : [REVISION_ZERO_JCS, REVISION_ZERO_SHA256];
  return {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: hash, headSegmentHash: null,
    lastSequenceTo: 0, document: encoder.encode(jcs), evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false,
    ...(version === 3 ? { schemaVersion: 3 as const } : {}), ...over,
  };
}

const offline = () => ({ online: () => false, onOnline: () => () => {} });

/** A session whose open route answers `answers` in turn (the last one again), offline unless told. */
function sessionFor(journal: AtomicDexieJournal, version: Version, answers: OpenOutcome[], over: Partial<EvidenceSessionDeps> = {}) {
  let id = 0;
  let call = 0;
  const opens: number[] = [];
  const session = new EvidenceSession({
    journal,
    documentId: DOC,
    open: async () => {
      opens.push(call);
      return answers[Math.min(call++, answers.length - 1)]!;
    },
    replayer: version === 3 ? () => createBrowserAcademicReplayer(3) : createBrowserEditStepsV1Replayer,
    createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
      journal: verified ? drainJournalFor(journal, verified) : journal,
      transport: createEvidenceTransport(server(0).fetchImpl, undefined, verified),
      verifyFor: evidenceVerifierFor(opened),
    }),
    network: offline(),
    now: () => new Date(NOW),
    newId: () => `aaaaaaaa-0000-4000-8000-${(id += 1).toString(16).padStart(12, "0")}`,
    ...(version === 3 ? { schemaVersion: 3 as const } : {}),
    ...over,
  });
  return { session, opens };
}

const opened = (work: OpenedWork): OpenOutcome => ({ status: "opened", work });

/** Loads `session`, types `text` on a headless sheet of `version` and saves it as LocalDocument does. */
async function typed(session: EvidenceSession, version: Version, text: string): Promise<SheetDocument> {
  const result = await session.load();
  if (result.kind !== "ready") throw new Error(`load: ${result.kind}`);
  const editor = new Editor({
    element: null,
    extensions: version === 3 ? createEditorExtensionsV3() : createEditorExtensions(),
    content: version === 3 ? canonicalToTiptapV3(result.document as CanonicalDocumentV3) : canonicalToTiptap(result.document as CanonicalDocument),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse(NOW);
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    session.record([transaction, ...appendedTransactions], undefined, (at += 100));
  });
  editor.view.dispatch(editor.state.tr.insertText(text));
  const candidate = sheetCandidate(editor, version);
  if (!candidate) throw new Error("the sheet cannot be stored");
  session.edit();
  await session.propose(candidate.doc);
  await session.settled();
  return candidate.doc;
}

const read = (journal: AtomicDexieJournal, verified?: VerifiedWorkOpening) =>
  verified ? journal.readEvidence(DOC, verified) : journal.readEvidence(DOC);

/** What the journal holds for `DOC`, every table, to prove a refusal wrote nothing. */
async function everything(journal: AtomicDexieJournal) {
  const db = raw(journal);
  return {
    meta: await db.table("meta").toArray(), snapshots: await db.table("snapshots").toArray(),
    pending: await db.table("pending").toArray(), salvage: await db.table("salvage").toArray(),
  };
}

/**
 * A work of `version` in CONFLICT on this device: one local row, refused by
 * the server, whose version (revision 2) another device wrote. Returns the
 * journal, the local text, and the server's open answer after the conflict.
 */
async function inConflict(version: Version, refusal: () => Response = () => conflict("chain_conflict", 2), state = "CONFLICT") {
  const zero = revisionZero(version);
  const verified0 = version === 3 ? (await verifyWorkOpening(DOC, zero))! : undefined;
  // The other device: its row is what the server holds at revision 2.
  const other = openJournal();
  await typed(sessionFor(other, version, [opened(zero)]).session, version, "Uvod s drugog uređaja");
  const { tx } = (await read(other, verified0)).pending[0]!;
  const serverWork = revisionZero(version, {
    currentRevision: 2, documentHash: sha256(tx.document), headSegmentHash: tx.segmentHash,
    lastSequenceTo: tx.sequenceTo, document: tx.document,
    ...(version === 3 ? { revisionZeroHash: REVISION_ZERO_V3_SHA256 } : {}),
  });

  const journal = openJournal();
  const first = sessionFor(journal, version, [opened(zero)]).session;
  const local = await typed(first, version, "Moj ogledni uvod");
  first.close();
  const runner = createDrainRunner<QueuedTransaction>({
    journal: verified0 ? drainJournalFor(journal, verified0) : journal,
    transport: createEvidenceTransport(server(0, refusal).fetchImpl, undefined, verified0),
    verifyFor: evidenceVerifierFor(zero),
  });
  await runner.step(DOC);
  expect((await read(journal, verified0)).meta).toMatchObject({ state });
  return { journal, local, serverWork, otherDocument: tx.document };
}

describe("PIL-K-V3-OPORAVAK: a v3 work leaves CONFLICT as a v1 work does", () => {
  it("takes the server's verified v3 version, keeps the local v3 text as a copy, and writes on", async () => {
    const { journal, local, serverWork, otherDocument } = await inConflict(3);
    const { session } = sessionFor(journal, 3, [opened(serverWork)]);
    // Sticky: the local text is shown read-only and nothing is sent.
    expect(await session.load()).toEqual({ kind: "recovery", reason: "sticky", document: local });
    expect(session.snapshot().state).toBe("CONFLICT");

    const result = await session.adoptServer(true);
    expect(result).toMatchObject({
      kind: "adopted",
      meta: { evidenceHead: { segmentHash: serverWork.headSegmentHash, lastSequenceTo: serverWork.lastSequenceTo }, evidenceProfileId: PROFILE },
    });
    const verified = (await verifyWorkOpening(DOC, serverWork, { documentId: DOC, sha256: REVISION_ZERO_V3_SHA256 }))!;
    const after = await journal.readEvidence(DOC, verified);
    expect(after.pending).toHaveLength(0);
    expect(after.snapshot?.revision).toBe(2);
    expect(jcsUtf8Bytes(after.snapshot!.document)).toEqual(otherDocument);
    // The v1 read never sees the v3 record.
    await expect(journal.readEvidence(DOC)).rejects.toMatchObject({ code: "invalid_input" });

    // A new session (the reload after the decision) opens the server's version and keeps writing v3.
    const next = sessionFor(journal, 3, [opened(serverWork)]).session;
    const copies = await next.salvage();
    expect(copies).toBeNull(); // nothing verified before load
    const written = await typed(next, 3, " i nastavak");
    expect(written.schemaVersion).toBe(3);
    const kept = await next.salvage();
    expect(kept).toHaveLength(1);
    expect(kept![0]).toMatchObject({ documentId: DOC, cause: "CONFLICT" });
    expect(canonicalizeJcs(kept![0]!.document)).toBe(canonicalizeJcs(local));
    const { pending } = await journal.readEvidence(DOC, verified);
    expect(pending).toHaveLength(1);
    expect(pending[0]!.tx.sequenceFrom).toBe(serverWork.lastSequenceTo + 1);
  });

  it("a session that met the conflict itself verifies the server's moved version again before taking it", async () => {
    const { serverWork, otherDocument } = await inConflict(3);
    const journal = openJournal();
    const zero = revisionZero(3);
    const { session, opens } = sessionFor(journal, 3, [opened(zero), opened(serverWork)], {
      createRunner: (work, verified) => createDrainRunner<QueuedTransaction>({
        journal: drainJournalFor(journal, verified!),
        transport: createEvidenceTransport(server(0, () => conflict("chain_conflict", 2)).fetchImpl, undefined, verified),
        verifyFor: evidenceVerifierFor(work),
        now: () => 0, jitter: () => 0.5,
      }),
      network: { online: () => true, onOnline: () => () => {} },
    });
    await typed(session, 3, "Moj ogledni uvod");
    await session.settled();
    expect(session.snapshot().state).toBe("CONFLICT");
    // The opening verified at load names revision 0; the server is at 2 now.
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted", meta: { evidenceProfileId: PROFILE } });
    expect(opens).toHaveLength(2);
    const verified = (await verifyWorkOpening(DOC, serverWork, { documentId: DOC, sha256: REVISION_ZERO_V3_SHA256 }))!;
    expect(jcsUtf8Bytes((await journal.readEvidence(DOC, verified)).snapshot!.document)).toEqual(otherDocument);
    expect(await session.salvage()).toHaveLength(1);
  });

  it("typing in a session halted by CONFLICT neither blocks the take nor stops the evidence it takes (review c.7099657848)", async () => {
    const { serverWork, otherDocument } = await inConflict(3);
    const base = openJournal();
    let during: (() => Promise<void>) | null = null;
    const { session } = sessionFor(base, 3, [opened(revisionZero(3)), opened(serverWork)], {
      journal: hooked(base, () => during),
      createRunner: (work, verified) => createDrainRunner<QueuedTransaction>({
        journal: drainJournalFor(base, verified!),
        transport: createEvidenceTransport(server(0, () => conflict("chain_conflict", 2)).fetchImpl, undefined, verified),
        verifyFor: evidenceVerifierFor(work),
        now: () => 0, jitter: () => 0.5,
      }),
      network: { online: () => true, onOnline: () => () => {} },
    });
    const local = await typed(session, 3, "Moj ogledni uvod");
    await session.settled();
    expect(session.snapshot().state).toBe("CONFLICT");
    // Text the halted session holds and never writes: not a pending write.
    session.edit();
    await session.propose(local);
    during = async () => {
      during = null;
      session.edit();
      await session.propose(local);
    };
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted" });
    const verified = (await verifyWorkOpening(DOC, serverWork, V3_PROOF))!;
    const after = await base.readEvidence(DOC, verified);
    expect(after.meta).not.toHaveProperty("evidenceStopped");
    expect(after.pending).toHaveLength(0);
    expect(jcsUtf8Bytes(after.snapshot!.document)).toEqual(otherDocument);
    const copies = await base.readSalvage(DOC, verified);
    expect(copies).toHaveLength(1);
    expect(canonicalizeJcs(copies[0]!.document)).toBe(canonicalizeJcs(local));
  });

  it("refuses, writing nothing, when the server's new answer is not verified as this v3 work", async () => {
    const { journal, serverWork } = await inConflict(3);
    const unverified = [
      { status: "unavailable" } as const,
      opened({ ...serverWork, revisionZeroHash: undefined }),
      opened({ ...serverWork, schemaVersion: 1 }),
      opened({ ...serverWork, revisionZeroHash: REVISION_ZERO_SHA256 }),
      opened({ ...serverWork, documentHash: "d".repeat(64) }),
    ];
    for (const answer of unverified) {
      const { session } = sessionFor(journal, 3, [opened(serverWork), answer]);
      expect((await session.load()).kind).toBe("recovery");
      const before = await everything(journal);
      expect(await session.adoptServer(true)).toEqual({ kind: "unavailable" });
      expect(await everything(journal)).toEqual(before);
      session.close();
    }
  });

  it("OPORAVAK-SLANJA: a server that does not answer lets the author decide again, writing nothing", async () => {
    const { journal, serverWork } = await inConflict(3);
    let silent = false;
    const { session } = sessionFor(journal, 3, [], { open: async () => silent ? new Promise<never>(() => {}) : opened(serverWork) });
    expect((await session.load()).kind).toBe("recovery");
    const before = await everything(journal);
    silent = true;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const taken = session.adoptServer(true);
      const read = session.readServerVersion();
      await vi.advanceTimersByTimeAsync(30_000);
      expect([await taken, await read]).toEqual([{ kind: "unavailable" }, { kind: "none" }]);
    } finally {
      vi.useRealTimers();
    }
    expect(await everything(journal)).toEqual(before);
    silent = false;
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted", keptOver: 0 });
    session.close();
  });

  it("ED-86: an ended sign-in comes back as signed-out, writes nothing, and the author can still decide later", async () => {
    const { journal, serverWork } = await inConflict(3);
    const { session } = sessionFor(journal, 3, [opened(serverWork), { status: "unauthenticated" } as const, opened(serverWork)]);
    expect((await session.load()).kind).toBe("recovery");
    const before = await everything(journal);
    expect(await session.adoptServer(true)).toEqual({ kind: "signed-out" });
    expect(await everything(journal)).toEqual(before);
    // Signed in again: the same session takes the server's version, keeping the local text over the conflict.
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted", keptOver: 0 });
    session.close();
  });

  it("ED-POB-16: a take held to one revision is refused, writing nothing, when the server holds another by now", async () => {
    const { journal, serverWork } = await inConflict(3);
    const { session } = sessionFor(journal, 3, [opened(serverWork), opened(serverWork), opened(serverWork)]);
    expect((await session.load()).kind).toBe("recovery");
    const before = await everything(journal);
    expect(await session.adoptServer(true, serverWork.currentRevision - 1)).toEqual({ kind: "refused", code: "other_revision" });
    expect(await everything(journal)).toEqual(before);
    expect(await session.adoptServer(true, serverWork.currentRevision)).toMatchObject({ kind: "adopted", keptOver: 0 });
    session.close();
  });

  describe.each([1, 3] as const)("ED-POB-16: the kept text of a v%i work outlives the page", (version) => {
    async function taken() {
      const conflicted = await inConflict(version);
      const { session } = sessionFor(conflicted.journal, version, [opened(conflicted.serverWork)]);
      expect((await session.load()).kind).toBe("recovery");
      expect(await session.adoptServer(true, 2, conflicted.local)).toMatchObject({ kind: "adopted", keptOver: 0 });
      return conflicted;
    }
    // R-143: these works are written without a network (`offline`), so the mark and its cause go with the text.
    const kept = (local: SheetDocument) => ({ document: local, over: 0, stepsNotReceived: true, interruption: "offline" });

    it("every load of the same version gives it until it is saved into the work", async () => {
      const { journal, local, serverWork } = await taken();
      // The page closed right after the take, twice; the third load writes.
      for (let load = 0; load < 2; load += 1) {
        const { session } = sessionFor(journal, version, [opened(serverWork)]);
        expect((await session.load()).kind).toBe("ready");
        expect(session.keptText()).toEqual(kept(local));
        session.close();
      }
      await typed(sessionFor(journal, version, [opened(serverWork)]).session, version, "Zadržano ");
      const { session } = sessionFor(journal, version, [opened(serverWork)]);
      expect((await session.load()).kind).toBe("ready");
      expect(session.keptText()).toBeNull();
      session.close();
    });

    it("a load that fails because the sign-in ended keeps it for the next one", async () => {
      const { journal, local, serverWork } = await taken();
      const failed = sessionFor(journal, version, [{ status: "unauthenticated" }]).session;
      await failed.load();
      failed.close();
      const { session } = sessionFor(journal, version, [opened(serverWork)]);
      expect((await session.load()).kind).toBe("ready");
      expect(session.keptText()).toEqual(kept(local));
      session.close();
    });

    it("a version the author has not decided about is not replaced: the work is in CONFLICT with it", async () => {
      const { journal, local, serverWork } = await taken();
      const newer = { ...serverWork, currentRevision: 3 };
      const { session } = sessionFor(journal, version, [opened(newer)]);
      expect(await session.load()).toEqual({ kind: "recovery", reason: "sticky", document: local });
      expect(session.snapshot().state).toBe("CONFLICT");
      expect(session.keptText()).toBeNull();
      // Deciding again takes that version, and the text goes over it.
      expect(await session.adoptServer(true, 3, local)).toMatchObject({ kind: "adopted", keptOver: 0 });
      const next = sessionFor(journal, version, [opened(newer)]).session;
      expect((await next.load()).kind).toBe("ready");
      expect(next.keptText()).toEqual(kept(local));
      next.close();
    });

    // The sequence starts again after the deletion, so it reaches the take's number a second time.
    it.each([["with", true], ["without", false]] as const)("a settled choice does not come back after the deletion that follows a submission (%s owed rows)", async (_, owed) => {
      const { journal, serverWork } = await taken();
      await typed(sessionFor(journal, version, [opened(serverWork)]).session, version, "Zadržano ");
      const [copy] = await raw(journal).table("salvage").toArray();
      const later = opened({ ...serverWork, currentRevision: 5 });
      await journal.discardAfterSubmission(DOC);
      const seq = async () => (await raw(journal).table("meta").get(DOC))?.localSeq ?? 0;
      let text: SheetDocument | null = null;
      while (await seq() < copy.localSeq + 1) {
        const { session } = sessionFor(journal, version, [later]);
        text = await typed(session, version, "Dorada ");
        session.close();
      }
      expect(await seq()).toBe(copy.localSeq + 1);
      if (!owed) {
        // As after the receipts: nothing is owed and the last text is the server's revision 5.
        await raw(journal).table("pending").clear();
        await raw(journal).table("snapshots").update(DOC, { revision: 5 });
        await raw(journal).table("meta").update(DOC, { state: "SYNCED" });
      }
      for (let load = 0; load < 2; load += 1) {
        const { session } = sessionFor(journal, version, [later]);
        const result = await session.load();
        expect(result.kind).toBe("ready");
        if (owed) expect(result).toMatchObject({ document: text });
        expect(session.keptText()).toBeNull();
        session.close();
      }
      // The copy itself stays on the device.
      expect(await raw(journal).table("salvage").count()).toBe(1);
    });

    it("an older copy with the same sequence does not hide the choice made after a submission", async () => {
      const { journal, serverWork } = await taken();
      await typed(sessionFor(journal, version, [opened(serverWork)]).session, version, "Zadržano ");
      const [copy] = await raw(journal).table("salvage").toArray();
      await journal.discardAfterSubmission(DOC);
      const seq = async () => (await raw(journal).table("meta").get(DOC))?.localSeq ?? 0;
      let text: SheetDocument | null = null;
      while (await seq() < copy.localSeq) {
        const { session } = sessionFor(journal, version, [opened({ ...serverWork, currentRevision: 5 })]);
        text = await typed(session, version, "Dorada ");
        session.close();
      }
      expect(await seq()).toBe(copy.localSeq);
      // Another device wrote revision 6 meanwhile.
      await raw(journal).table("meta").update(DOC, { state: "CONFLICT", conflictRevision: 6 });
      const newer = opened({ ...serverWork, currentRevision: 6 });
      const { session } = sessionFor(journal, version, [newer]);
      expect((await session.load()).kind).toBe("recovery");
      expect(await session.adoptServer(true, 6, text!)).toMatchObject({ kind: "adopted" });
      session.close();
      const copies = await raw(journal).table("salvage").toArray();
      expect(copies.map((row) => [row.localSeq, row.keep !== undefined])).toEqual([[copy.localSeq, false], [copy.localSeq, true]]);
      const next = sessionFor(journal, version, [newer]).session;
      expect((await next.load()).kind).toBe("ready");
      expect(next.keptText()).toMatchObject({ document: text });
      next.close();
    });

    it("taking the server's version keeps nothing over it", async () => {
      const { journal, serverWork } = await inConflict(version);
      const { session } = sessionFor(journal, version, [opened(serverWork)]);
      await session.load();
      await session.adoptServer(true);
      const next = sessionFor(journal, version, [opened(serverWork)]).session;
      expect((await next.load()).kind).toBe("ready");
      expect(next.keptText()).toBeNull();
      next.close();
    });
  });

  it("the journal's own refusals come back as codes and write nothing", async () => {
    const { journal, serverWork } = await inConflict(3);
    // A server version behind the revision the refusal named.
    const behind = sessionFor(journal, 3, [opened(serverWork), opened({ ...serverWork, currentRevision: 1 })]).session;
    expect((await behind.load()).kind).toBe("recovery");
    const before = await everything(journal);
    expect(await behind.adoptServer(true)).toEqual({ kind: "refused", code: "invalid_input" });
    expect(await everything(journal)).toEqual(before);
    // A closed session asks nothing.
    behind.close();
    expect(await behind.adoptServer(true)).toEqual({ kind: "unavailable" });
    expect(await everything(journal)).toEqual(before);
  });

  it("a v1 work leaves CONFLICT through the session exactly as through the journal itself", async () => {
    const twinA = await inConflict(1);
    const twinB = await inConflict(1);
    expect(await everything(twinA.journal)).toEqual(await everything(twinB.journal));

    const { session } = sessionFor(twinA.journal, 1, [opened(twinA.serverWork)]);
    expect((await session.load()).kind).toBe("recovery");
    expect((await session.adoptServer(true)).kind).toBe("adopted");
    const seq = (await twinB.journal.readEvidence(DOC)).meta!.localSeq;
    await twinB.journal.adoptServerEvidence(DOC, twinB.serverWork, true, NOW, seq);
    // Byte for byte the same record: the v1 way out is the journal's v1 call.
    expect(await everything(twinA.journal)).toEqual(await everything(twinB.journal));

    const copies = await sessionFor(twinA.journal, 1, [opened(twinA.serverWork)]).session.salvage();
    expect(copies).toHaveLength(1);
    expect(canonicalizeJcs(copies![0]!.document)).toBe(canonicalizeJcs(twinA.local));
    expect(copies![0]!.document.schemaVersion).toBe(1);
  });
});

describe("KR-V4-RESOLUTION: keeping the local text sends its resolution (F4-EDI-R05-SRV)", () => {
  /** Loads `session` on a headless v1 sheet that records as LocalDocument does. */
  async function sheet(session: EvidenceSession) {
    const result = await session.load();
    if (result.kind !== "ready") throw new Error(`load: ${result.kind}`);
    const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: canonicalToTiptap(result.document as CanonicalDocument) });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editors.push(editor);
    let at = Date.parse(NOW);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      session.record([transaction, ...appendedTransactions], undefined, (at += 100));
    });
    const save = async () => {
      const candidate = sheetCandidate(editor, 1);
      if (!candidate) throw new Error("the sheet cannot be stored");
      session.edit();
      await session.propose(candidate.doc);
      await session.settled();
    };
    return { editor, save };
  }

  it("names the revision the kept text began from; the next segment carries it once, the one after none", async () => {
    const { journal, local, serverWork } = await inConflict(1);
    const { session } = sessionFor(journal, 1, [opened(serverWork)]);
    expect((await session.load()).kind).toBe("recovery");
    // The local text began from revision 0; the server's version is at 2.
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted", keptOver: 0 });

    const next = sessionFor(journal, 1, [opened(serverWork)]).session;
    const { editor, save } = await sheet(next);
    expect(next.keepLocal(0, () => applyKeptDocument(editor, local, 1))).toBe(true);
    await save();
    editor.view.dispatch(editor.state.tr.insertText(" i nastavak"));
    await save();
    const { pending } = await journal.readEvidence(DOC);
    expect(pending).toHaveLength(2);
    expect(pending[0]!.tx).toMatchObject({ baseRevision: 2, resolution: { kind: "keep_local", conflictBaseRevision: 0 } });
    expect(documentText(sheetCandidate(editor, 1)!.doc)).toContain("Moj ogledni uvod");
    expect(pending[1]!.tx).not.toHaveProperty("resolution");
  });

  it("arms nothing without a recorded change, without a revision, or over a revision not below the loaded one", async () => {
    const { journal, local, serverWork } = await inConflict(1);
    const { session } = sessionFor(journal, 1, [opened(serverWork)]);
    await session.load();
    await session.adoptServer(true);
    const next = sessionFor(journal, 1, [opened(serverWork)]).session;
    const { editor, save } = await sheet(next);
    expect(next.keepLocal(0, () => true)).toBe(true); // nothing recorded
    expect(next.keepLocal(0, () => false)).toBe(false); // not applied
    expect(next.keepLocal(2, () => applyKeptDocument(editor, local, 1))).toBe(true); // 2 is the loaded revision
    await save();
    editor.view.dispatch(editor.state.tr.insertText(" i nastavak"));
    expect(next.keepLocal(undefined, () => true)).toBe(true);
    await save();
    const { pending } = await journal.readEvidence(DOC);
    expect(pending.length).toBeGreaterThan(0);
    for (const row of pending) expect(row.tx).not.toHaveProperty("resolution");
  });

  it("a take of the server's version outside CONFLICT names no revision", async () => {
    const { journal, serverWork } = await inConflict(1, () => json(409, { status: "txid_reused" }), "RECOVERY_REQUIRED");
    const { session } = sessionFor(journal, 1, [opened(serverWork)]);
    await session.load();
    const result = await session.adoptServer(false);
    expect(result).toMatchObject({ kind: "adopted" });
    expect(result).not.toHaveProperty("keptOver");
  });
});

describe("PIL-K-V3-OPORAVAK: RECOVERY_REQUIRED and the author's word", () => {
  it("a v3 work leaves RECOVERY_REQUIRED; only the diverged row owed needs no confirmation", async () => {
    const { journal, local, serverWork, otherDocument } = await inConflict(3, () => json(409, { status: "txid_reused" }), "RECOVERY_REQUIRED");
    const { session } = sessionFor(journal, 3, [opened(serverWork)]);
    expect(await session.load()).toEqual({ kind: "recovery", reason: "sticky", document: local });
    expect(await session.adoptServer(false)).toMatchObject({ kind: "adopted", meta: { state: "SYNCED" } });
    const verified = (await verifyWorkOpening(DOC, serverWork, V3_PROOF))!;
    expect(jcsUtf8Bytes((await journal.readEvidence(DOC, verified)).snapshot!.document)).toEqual(otherDocument);
    const copies = await journal.readSalvage(DOC, verified);
    expect(copies).toMatchObject([{ cause: "RECOVERY_REQUIRED" }]);
    expect(canonicalizeJcs(copies[0]!.document)).toBe(canonicalizeJcs(local));
  });

  it("without the author's word a stopped v3 text is not replaced, and writing goes on", async () => {
    const { journal, session, write } = await stoppedRecord();
    const before = await everything(journal);
    expect(await session.adoptServer(false)).toEqual({ kind: "refused", code: "confirmation_required" });
    expect(await everything(journal)).toEqual(before);
    // The take released the writes again.
    const next = await write(" i dalje");
    expect(canonicalizeJcs((await journal.readEvidence(DOC, ZERO_V3)).snapshot!.document)).toBe(canonicalizeJcs(next));
  });
});

let ZERO_V3: VerifiedWorkOpening;

/**
 * A v3 work whose recorder stopped (a change outside the recorder: `gap`) and
 * that owes nothing: the session stays alive and writes on without evidence.
 */
async function stoppedRecord(
  over: Partial<EvidenceSessionDeps> = {}, journal: AtomicDexieJournal = openJournal(), answers: OpenOutcome[] = [opened(revisionZero(3))],
) {
  ZERO_V3 = (await verifyWorkOpening(DOC, revisionZero(3)))!;
  const { session } = sessionFor(journal, 3, answers, over);
  const loaded = await session.load();
  if (loaded.kind !== "ready") throw new Error(`load: ${loaded.kind}`);
  // Not recorded: the saved text differs from what the recorder saw.
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV3(), content: canonicalToTiptapV3(loaded.document as CanonicalDocumentV3) });
  editors.push(editor);
  const write = async (text: string, settle = true) => {
    editor.view.dispatch(editor.state.tr.insertText(text));
    const candidate = sheetCandidate(editor, 3)!;
    session.edit();
    const proposed = session.propose(candidate.doc);
    if (settle) {
      await proposed;
      await session.settled();
    }
    return candidate.doc;
  };
  const first = await write("Tekst bez dokaza");
  expect(session.snapshot()).toMatchObject({ stopped: true, state: "LOCAL_DURABLE" });
  expect((await journal.readEvidence(DOC, ZERO_V3)).meta).toMatchObject({ evidenceStopped: "gap" });
  return { journal, session, write, first };
}

/** `journal` for a session, whose take runs `during()` after the journal's call began. */
function hooked(journal: AtomicDexieJournal, during: () => (() => Promise<void>) | null) {
  return {
    readEvidence: journal.readEvidence.bind(journal),
    startEvidence: journal.startEvidence.bind(journal),
    saveSegment: journal.saveSegment.bind(journal),
    saveUncovered: journal.saveUncovered.bind(journal),
    readSalvage: journal.readSalvage.bind(journal),
    adoptServerEvidence: async (...args: Parameters<AtomicDexieJournal["adoptServerEvidence"]>) => {
      const taking = journal.adoptServerEvidence(...args);
      await during()?.();
      return taking;
    },
  } as unknown as EvidenceSessionDeps["journal"];
}

describe("PIL-K-V3-OPORAVAK: no text is lost to a write the take overtakes (review c.7099383404)", () => {
  it("a text proposed while the server is asked is written first and the take is refused", async () => {
    let propose: (() => Promise<unknown>) | null = null;
    const zero = revisionZero(3);
    const { journal, session, write } = await stoppedRecord({
      open: async () => {
        await propose?.();
        return opened(zero);
      },
    });
    let late: SheetDocument | null = null;
    propose = async () => { propose = null; late = await write(" kasni tekst", false); };
    expect(await session.adoptServer(true)).toEqual({ kind: "refused", code: "pending_write" });
    await session.settled();
    const after = await journal.readEvidence(DOC, ZERO_V3);
    expect(canonicalizeJcs(after.snapshot!.document)).toBe(canonicalizeJcs(late!));
    expect(await journal.readSalvage(DOC, ZERO_V3)).toEqual([]);
    // Asked again, the take keeps that text as the copy.
    expect((await session.adoptServer(true)).kind).toBe("adopted");
    const copies = await journal.readSalvage(DOC, ZERO_V3);
    expect(copies).toHaveLength(1);
    expect(canonicalizeJcs(copies[0]!.document)).toBe(canonicalizeJcs(late!));
  });

  it("a text proposed while the journal takes the server's version stays in the journal; the earlier one is the copy", async () => {
    let during: (() => Promise<void>) | null = null;
    const base = openJournal();
    const { journal, session, write, first } = await stoppedRecord({ journal: hooked(base, () => during) }, base);
    expect(journal).toBe(base);
    let late: SheetDocument | null = null;
    during = async () => { during = null; late = await write(" za vrijeme preuzimanja", false); };
    const before = (await journal.readEvidence(DOC, ZERO_V3)).meta!.localSeq;
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted" });
    const after = await journal.readEvidence(DOC, ZERO_V3);
    expect(canonicalizeJcs(after.snapshot!.document)).toBe(canonicalizeJcs(late!));
    expect(after.meta).toMatchObject({ evidenceStopped: "gap" });
    expect(after.meta!.localSeq).toBe(before + 2);
    const copies = await journal.readSalvage(DOC, ZERO_V3);
    expect(copies).toHaveLength(1);
    expect(canonicalizeJcs(copies[0]!.document)).toBe(canonicalizeJcs(first));
  });
});

/** A network that is off until `goOnline()`, which calls every `online` listener. */
function switchable() {
  let online = false;
  const listeners = new Set<() => void>();
  return {
    network: { online: () => online, onOnline: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; } },
    goOnline: () => { online = true; for (const listener of [...listeners]) listener(); },
  };
}

/** A v3 work typed and saved on this device with the server's answer, then closed (the tab before the reload). */
async function savedV3(text = "Tekst spremljen na uređaju") {
  const journal = openJournal();
  const first = sessionFor(journal, 3, [opened(revisionZero(3))]).session;
  const doc = await typed(first, 3, text);
  first.close();
  return { journal, doc };
}

describe("PIL-K-V3-BEZ-MREZE: a v3 work opened again without a network", () => {
  it("opens from its stored verified opening after the reload, shows the saved text and writes on", async () => {
    const { journal, doc } = await savedV3();
    const runners: unknown[] = [];
    const { session, opens } = sessionFor(journal, 3, [{ status: "unavailable" }], {
      createRunner: (...args) => { runners.push(args); throw new Error("no runner without a network"); },
      // As the browser adapters do (evidence-session-deps.ts): the profile the record keeps.
      storedProfile: (meta) => meta?.evidenceProfileId ?? null,
    });
    const result = await session.load();
    expect(result.kind).toBe("ready");
    expect(canonicalizeJcs((result as { document: SheetDocument }).document)).toBe(canonicalizeJcs(doc));
    expect(session.snapshot()).toMatchObject({ failure: null, state: "LOCAL_DURABLE" });
    expect(opens).toHaveLength(1);
    expect(runners).toEqual([]);
    // Typing on goes into the same v3 chain, under the opening read from the device.
    const verified = (await journal.readVerifiedWork(DOC))!;
    const owed = (await read(journal, verified)).pending.length;
    const editor = new Editor({
      element: null, extensions: createEditorExtensionsV3(),
      content: canonicalToTiptapV3((result as { document: CanonicalDocumentV3 }).document),
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editors.push(editor);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      session.record([transaction, ...appendedTransactions], undefined, Date.parse(NOW) + 5_000);
    });
    editor.view.dispatch(editor.state.tr.insertText(" i nastavak bez mreže"));
    session.edit();
    await session.propose(sheetCandidate(editor, 3)!.doc);
    await session.settled();
    const after = await read(journal, verified);
    expect(after.pending).toHaveLength(owed + 1);
    expect(after.snapshot?.document).toMatchObject({ schemaVersion: 3 });
    expect(await session.salvage()).toEqual([]);
  });

  it("a record without a stored opening (made before version 5) stays unavailable and nothing is written", async () => {
    const { journal } = await savedV3();
    await raw(journal).table("works").delete(DOC);
    const before = await everything(journal);
    const { session, opens } = sessionFor(journal, 3, [{ status: "unavailable" }]);
    expect(await session.load()).toEqual({ kind: "unavailable" });
    expect(session.snapshot()).toMatchObject({ failure: "unavailable" });
    expect(opens).toHaveLength(1);
    expect(await session.salvage()).toBeNull();
    expect(await everything(journal)).toEqual(before);
    await expect(journal.readEvidence(DOC)).rejects.toMatchObject({ code: "invalid_input" });
  });

  it.each<[string, (row: Record<string, unknown>) => Record<string, unknown>]>([
    ["bytes that do not match the stored hash", (row) => ({ ...row, document: encoder.encode(REVISION_ZERO_JCS) })],
    ["a forged revision zero proof", (row) => ({ ...row, revisionZeroHash: "0".repeat(64) })],
    ["the opening claimed as another schema", (row) => ({ ...row, schemaVersion: 1, revisionZeroHash: REVISION_ZERO_SHA256 })],
  ])("a stored opening with %s is unavailable and nothing is written", async (_label, change) => {
    const { journal } = await savedV3();
    const works = raw(journal).table("works");
    await works.put(change(await works.get(DOC)));
    const before = await everything(journal);
    const { session } = sessionFor(journal, 3, [{ status: "unavailable" }]);
    expect(await session.load()).toEqual({ kind: "unavailable" });
    expect(session.snapshot()).toMatchObject({ failure: "unavailable" });
    expect(await everything(journal)).toEqual(before);
  });

  it("an answer of the server that refuses (not only no answer) is never replaced by the stored opening", async () => {
    const { journal } = await savedV3();
    for (const status of ["not_found", "unauthenticated", "not_accepting", "upgrade_required"] as const) {
      const { session } = sessionFor(journal, 3, [{ status }]);
      expect(await session.load()).toEqual({ kind: "unavailable" });
      session.close();
    }
  });

  // ED-POB-63: a tab with older code and a work whose form the server names is newer than that code knows.
  it.each(["at the open", "when the network comes back"])("a work in a newer form than this page knows, %s: nothing is sent and the local text stays", async (when) => {
    const { journal } = await savedV3();
    const before = await everything(journal);
    const newer = await openWork("aaaaaaaa-0000-4000-8000-0000000000f1", async () => Response.json({ status: "opened", workSchemaVersion: 6 }));
    expect(newer).toEqual({ status: "upgrade_required" });
    const { network, goOnline } = switchable();
    const created: unknown[] = [];
    const late = when !== "at the open";
    const { session, opens } = sessionFor(journal, 3, late ? [{ status: "unavailable" }, newer] : [newer], {
      ...(late ? { network } : {}),
      createRunner: (work) => { created.push(work); throw new Error("no runner for an unread work"); },
    });
    expect((await session.load()).kind).toBe(late ? "ready" : "unavailable");
    if (late) goOnline();
    await session.settled();
    expect(opens).toHaveLength(late ? 2 : 1);
    expect(created).toEqual([]);
    expect(await everything(journal)).toEqual(before);
    session.close();
  });

  it("once the network comes, the server's verified answer takes the stored opening's place", async () => {
    const { journal } = await savedV3();
    const { network, goOnline } = switchable();
    const runners: { verified?: VerifiedWorkOpening }[] = [];
    const zero = revisionZero(3);
    const { session, opens } = sessionFor(journal, 3, [{ status: "unavailable" }, opened(zero)], {
      network,
      createRunner: (work, verified) => {
        runners.push({ verified });
        return createDrainRunner<QueuedTransaction>({
          journal: drainJournalFor(journal, verified!),
          transport: createEvidenceTransport(server(0).fetchImpl, undefined, verified),
          verifyFor: evidenceVerifierFor(work),
        });
      },
    });
    expect((await session.load()).kind).toBe("ready");
    expect(runners).toEqual([]);
    goOnline();
    await vi.waitFor(() => expect(runners).toHaveLength(1));
    expect(opens).toHaveLength(2);
    const fromServer = (await verifyWorkOpening(DOC, zero))!;
    expect({ ...runners[0]!.verified }).toEqual({ ...fromServer });
    await vi.waitFor(() => expect(session.snapshot().state).toBe("SYNCED"));
  });

  it("once the network comes, a server answer not verified as this v3 work halts the session (unavailable)", async () => {
    const { journal } = await savedV3();
    const { network, goOnline } = switchable();
    const runners: unknown[] = [];
    const notV3 = revisionZero(1);
    const { session } = sessionFor(journal, 3, [{ status: "unavailable" }, opened(notV3)], {
      network, createRunner: (...args) => { runners.push(args); throw new Error("never"); },
    });
    expect((await session.load()).kind).toBe("ready");
    const before = await everything(journal);
    goOnline();
    await vi.waitFor(() => expect(session.snapshot().failure).toBe("unavailable"));
    expect(runners).toEqual([]);
    expect(await everything(journal)).toEqual(before);
  });
});

/**
 * F4-EDI-R05: the two ways out of a CONFLICT the author is offered. The
 * server's version is read for the difference without writing anything; "keep
 * the text of this device" takes the server's version as the base and sends
 * the local text as a NEW commit on it, through the existing evidence route.
 */
describe.each([1, 3] as const)("F4-EDI-R05: the author's choice in a CONFLICT (schema v%i)", (version) => {
  it("shows the server's version for the difference and writes nothing while it is read", async () => {
    const { journal, local, serverWork } = await inConflict(version);
    const { session } = sessionFor(journal, version, [opened(serverWork)]);
    expect((await session.load()).kind).toBe("recovery");
    const before = await everything(journal);
    const theirs = await session.serverVersion();
    expect(theirs).not.toBeNull();
    expect(documentText(theirs!)).toBe("Uvod s drugog uređaja");
    expect(documentText(local)).toBe("Moj ogledni uvod");
    expect(await everything(journal)).toEqual(before);
    expect(session.snapshot().state).toBe("CONFLICT");
  });

  it("says nothing when the server's answer cannot be had or is another work's", async () => {
    const { journal, serverWork } = await inConflict(version);
    const { session } = sessionFor(journal, version, [opened(serverWork), { status: "unavailable", offline: true }, opened({ ...serverWork, documentId: "bbbbbbbb-0000-4000-8000-000000000001" })]);
    await session.load();
    expect(await session.serverVersion()).toBeNull();
    expect(await session.serverVersion()).toBeNull();
  });

  it("ED-86: an ended sign-in while the server's version is read says signed-out, not 'none', and writes nothing", async () => {
    const { journal, serverWork } = await inConflict(version);
    const { session } = sessionFor(journal, version, [opened(serverWork), { status: "unauthenticated" }, { status: "unavailable", offline: true }, opened(serverWork)]);
    await session.load();
    const before = await everything(journal);
    expect(await session.readServerVersion()).toEqual({ kind: "signed-out" });
    expect(await session.readServerVersion()).toEqual({ kind: "none" });
    const read = await session.readServerVersion();
    expect(read.kind).toBe("version");
    expect(await everything(journal)).toEqual(before);
    expect(session.snapshot().state).toBe("CONFLICT");
  });

  it("keep this device: the server's version becomes the base and the local text is one new commit on it", async () => {
    const { journal, local, serverWork } = await inConflict(version);
    const verified = version === 3
      ? (await verifyWorkOpening(DOC, serverWork, V3_PROOF))! : undefined;
    const { session } = sessionFor(journal, version, [opened(serverWork)]);
    expect((await session.load()).kind).toBe("recovery");
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted" });

    // The reload after the decision: a new session on the server's version, and the kept text typed in as a change.
    const next = sessionFor(journal, version, [opened(serverWork)]).session;
    const loaded = await next.load();
    if (loaded.kind !== "ready") throw new Error(`load: ${loaded.kind}`);
    expect(documentText(loaded.document)).toBe("Uvod s drugog uređaja");
    const editor = new Editor({
      element: null,
      extensions: version === 3 ? createEditorExtensionsV3() : createEditorExtensions(),
      content: version === 3 ? canonicalToTiptapV3(loaded.document as CanonicalDocumentV3) : canonicalToTiptap(loaded.document as CanonicalDocument),
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editors.push(editor);
    let at = Date.parse(NOW);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      next.record([transaction, ...appendedTransactions], undefined, (at += 100));
    });
    expect(applyKeptDocument(editor, local, version)).toBe(true);
    const candidate = sheetCandidate(editor, version);
    if (!candidate) throw new Error("the sheet cannot be stored");
    expect(documentText(candidate.doc)).toBe("Moj ogledni uvod");
    next.edit();
    await next.propose(candidate.doc);
    await next.settled();

    const { pending, snapshot } = await read(journal, verified);
    expect(pending).toHaveLength(1);
    expect(pending[0]!.tx.sequenceFrom).toBe(serverWork.lastSequenceTo + 1);
    expect(JSON.parse(new TextDecoder().decode(pending[0]!.tx.document))).toEqual(candidate.doc);
    expect(documentText(snapshot!.document as SheetDocument)).toBe("Moj ogledni uvod");
    // The kept copy stays beside it until the author discards it.
    expect(await next.salvage()).toHaveLength(1);
  });

  it("take the server's version: the local text is discarded from the sheet and kept only as a copy", async () => {
    const { journal, serverWork } = await inConflict(version);
    const { session } = sessionFor(journal, version, [opened(serverWork)]);
    await session.load();
    expect(await session.adoptServer(true)).toMatchObject({ kind: "adopted", meta: { state: "SYNCED" } });
    const verified = version === 3 ? (await verifyWorkOpening(DOC, serverWork, V3_PROOF))! : undefined;
    const after = await read(journal, verified);
    expect(after.pending).toHaveLength(0);
    expect(documentText(after.snapshot!.document as SheetDocument)).toBe("Uvod s drugog uređaja");
  });
});

// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { loadReplay, REPLAY_PAGE_FORMAT } from "@/client/replay";
import { decodeBase64, type OpenedWork, type OpenOutcome } from "@/client/evidence-ingest";
import { drainJournalFor } from "@/client/evidence-session-deps";
import type { CanonicalDocumentV4 } from "@/domain/document";
import {
  REVISION_ZERO_V3_JCS, REVISION_ZERO_V3_SHA256, REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256, revisionZeroDocumentV4,
} from "@/domain/document/revision-zero";
import { EDIT_STEP_FORMAT_V4 } from "@/domain/document/edit-step";
import { replayEvidenceSegmentsV2 } from "@/domain/forensics/evidence-replay-v2";
import { canonicalizeJcs, jcsUtf8Bytes, type JcsJsonValue } from "@/domain/forensics/jcs";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import { verifyWorkOpening, type VerifiedWorkOpening } from "@/domain/serverSync/work-opening";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { tiptapToCanonicalV4 } from "@/editor/interop-v4";
import { canonicalToTiptapV4, createEditorExtensionsV4 } from "@/editor";
import type { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { conflict, DOC, DOMAIN, journalKit, PROFILE, raw, server, sha256, trusted } from "@/lib/sync/evidence-test-kit";

import { applyKeptDocument, documentText } from "./conflict-resolution";
import { createDocumentSaver } from "./document-saver";
import { EvidenceSession, type EvidenceSessionDeps, type SheetDocument } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";

/**
 * KR-V4-WEB part 2 (review of web#1196): the evidence session of a work the
 * server confirmed as v4 (`workSchemaVersion` 4 with the v4 revision zero
 * hash, read by `openedWorkFrom`). It opens with and without a network, records
 * v4 steps that replay, refuses an answer of another version in either
 * direction, and leaves CONFLICT through `serverVersion` and `adoptServer`.
 * Real recorder, headless v4 editors, journal on fake-indexeddb, the kit's
 * commit route with an invented key. Every id, key and text is invented.
 */

const { open: openJournal, cleanup, nextScope } = journalKit("3");
const editors: Editor[] = [];
afterEach(async () => {
  for (const editor of editors.splice(0)) editor.destroy();
  await cleanup();
});

const encoder = new TextEncoder();
const NOW = "2026-11-29T09:00:00.000Z";
const V4_PROOF = { documentId: DOC, sha256: REVISION_ZERO_V4_SHA256 };

/** Revision zero of a v4 work as `openedWorkFrom` hands it over: schema 4 and the v4 revision zero hash. */
function revisionZeroV4(over: Partial<OpenedWork> = {}): OpenedWork {
  return {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: REVISION_ZERO_V4_SHA256, headSegmentHash: null,
    lastSequenceTo: 0, document: encoder.encode(REVISION_ZERO_V4_JCS), evidenceDomainId: DOMAIN, receiptKeys: [trusted.key],
    submitted: false, schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, ...over,
  };
}

/** Revision zero of a v3 work. */
function revisionZeroV3(over: Partial<OpenedWork> = {}): OpenedWork {
  return {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: REVISION_ZERO_V3_SHA256, headSegmentHash: null,
    lastSequenceTo: 0, document: encoder.encode(REVISION_ZERO_V3_JCS), evidenceDomainId: DOMAIN, receiptKeys: [trusted.key],
    submitted: false, schemaVersion: 3, ...over,
  };
}

const offline = () => ({ online: () => false, onOnline: () => () => {} });
const opened = (work: OpenedWork): OpenOutcome => ({ status: "opened", work });

/** A session as `createDocumentSaver` makes it for a sheet of `version`, answering `answers` in turn (the last again). */
function sessionFor(journal: AtomicDexieJournal, version: 3 | 4, answers: OpenOutcome[], over: Partial<EvidenceSessionDeps> = {}) {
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
    replayer: () => createBrowserAcademicReplayer(version),
    createRunner: (work, verified) => createDrainRunner<QueuedTransaction>({
      journal: verified ? drainJournalFor(journal, verified) : journal,
      transport: createEvidenceTransport(server(0).fetchImpl, undefined, verified),
      verifyFor: evidenceVerifierFor(work),
    }),
    network: offline(),
    now: () => new Date(NOW),
    newId: () => `aaaaaaaa-0000-4000-8000-${(id += 1).toString(16).padStart(12, "0")}`,
    schemaVersion: version,
    ...over,
  });
  return { session, opens };
}

/** A headless v4 sheet holding `doc`, its changes recorded as LocalDocument records them. */
function sheetV4(session: EvidenceSession, doc: SheetDocument) {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), content: canonicalToTiptapV4(doc as CanonicalDocumentV4) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse(NOW);
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    session.record([transaction, ...appendedTransactions], undefined, (at += 100));
  });
  const save = async () => {
    const candidate = sheetCandidate(editor, 4);
    if (!candidate) throw new Error("the sheet cannot be stored");
    session.edit();
    await session.propose(candidate.doc);
    await session.settled();
    return candidate.doc;
  };
  return { editor, type: (text: string) => editor.view.dispatch(editor.state.tr.insertText(text)), save };
}

async function ready(session: EvidenceSession) {
  const result = await session.load();
  if (result.kind !== "ready") throw new Error(`load: ${result.kind}`);
  return result.document;
}

async function typedV4(session: EvidenceSession, text: string) {
  const sheet = sheetV4(session, await ready(session));
  sheet.type(text);
  return sheet.save();
}

const verifiedZero = async () => (await verifyWorkOpening(DOC, revisionZeroV4(), V4_PROOF))!;

/** What the journal holds for `DOC`, every table, to prove a refusal wrote nothing. */
async function everything(journal: AtomicDexieJournal) {
  const db = raw(journal);
  return {
    meta: await db.table("meta").toArray(), snapshots: await db.table("snapshots").toArray(),
    pending: await db.table("pending").toArray(), salvage: await db.table("salvage").toArray(),
  };
}

describe("KR-V4-WEB: a confirmed v4 work opens, records v4 steps and replays", () => {
  it("opens with the network (verifiedAs 4), records v4 steps and the stored snapshot is the saved v4 document", async () => {
    const journal = openJournal();
    const { session } = sessionFor(journal, 4, [opened(revisionZeroV4())]);
    const loaded = await ready(session);
    expect(canonicalizeJcs(loaded)).toBe(canonicalizeJcs(revisionZeroDocumentV4()));
    const sheet = sheetV4(session, loaded);
    sheet.type("Ogledni uvod");
    const saved = await sheet.save();
    expect(saved.schemaVersion).toBe(4);
    expect(session.snapshot()).toMatchObject({ state: "LOCAL_DURABLE", stopped: false, failure: null });

    const stored = await journal.readEvidence(DOC, await verifiedZero());
    expect(canonicalizeJcs(stored.snapshot!.document)).toBe(canonicalizeJcs(saved));
    expect(stored.pending).toHaveLength(1);
    // EvidenceRecorder(…, 4): the segment names the v4 step format and replays from v4 revision zero.
    const segment = JSON.parse(new TextDecoder().decode(stored.pending[0]!.tx.segment)) as {
      captureContext: { transactionFormat: string }; finalDocumentHash: string;
    };
    expect(segment.captureContext.transactionFormat).toBe(EDIT_STEP_FORMAT_V4);
    expect(sha256(encoder.encode(canonicalizeJcs(saved)))).toBe(segment.finalDocumentHash);
    const replay = await replayEvidenceSegmentsV2(
      revisionZeroDocumentV4() as unknown as JcsJsonValue, [segment as never], createBrowserAcademicReplayer(4));
    expect(replay).toMatchObject({ ok: true, documentSha256: segment.finalDocumentHash });
    // The v3 replayer is not the replayer of this work.
    const v3 = await replayEvidenceSegmentsV2(
      revisionZeroDocumentV4() as unknown as JcsJsonValue, [segment as never], createBrowserAcademicReplayer(3));
    expect(v3.ok).toBe(false);
    // Neither the v1 read nor a v3 opening sees the v4 record.
    await expect(journal.readEvidence(DOC)).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("opens again without a network from its stored v4 opening (storedAs 4) and writes on", async () => {
    const journal = openJournal();
    const first = sessionFor(journal, 4, [opened(revisionZeroV4())]).session;
    const saved = await typedV4(first, "Tekst spremljen na uređaju");
    first.close();

    const runners: unknown[] = [];
    const { session, opens } = sessionFor(journal, 4, [{ status: "unavailable" }], {
      createRunner: (...args) => { runners.push(args); throw new Error("no runner without a network"); },
      storedProfile: (meta) => meta?.evidenceProfileId ?? null,
    });
    const loaded = await ready(session);
    expect(canonicalizeJcs(loaded)).toBe(canonicalizeJcs(saved));
    expect(session.snapshot()).toMatchObject({ failure: null, state: "LOCAL_DURABLE" });
    expect(opens).toHaveLength(1);
    expect(runners).toEqual([]);
    const verified = (await journal.readVerifiedWork(DOC))!;
    expect(verified.schemaVersion).toBe(4);
    const sheet = sheetV4(session, loaded);
    sheet.type(" i nastavak bez mreže");
    await sheet.save();
    const after = await journal.readEvidence(DOC, verified);
    expect(after.pending).toHaveLength(2);
    expect(after.snapshot?.document).toMatchObject({ schemaVersion: 4 });
  });

  it.each([false, true])("reopens offline, reconnects and replays each saved change once (first commit accepted: %s)", async (accepted) => {
    const scope = nextScope();
    const firstJournal = openJournal(scope);
    let online = true;
    const listeners = new Set<() => void>();
    const network = {
      online: () => online,
      onOnline: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; },
    };
    // Simulate both loss before receipt by the server and loss of its response.
    const net = server(0, (body, accept) => {
      if (accepted) accept(body);
      online = false;
      return new Error("offline");
    });
    let clock = Date.parse(NOW);
    let serial = 0;
    const open = (journal: AtomicDexieJournal, answers: OpenOutcome[]) => sessionFor(journal, 4, answers, {
      network, storedProfile: meta => meta?.evidenceProfileId ?? null,
      newId: () => `aaaaaaaa-0000-4000-8000-${(++serial).toString(16).padStart(12, "0")}`,
      createRunner: (work, verified) => createDrainRunner<QueuedTransaction>({
        journal: drainJournalFor(journal, verified!),
        transport: createEvidenceTransport(net.fetchImpl, undefined, verified),
        verifyFor: evidenceVerifierFor(work),
        now: () => (clock += 60_000),
      }),
    }).session;
    const first = open(firstJournal, [opened(revisionZeroV4())]);
    const initial = await typedV4(first, "Ogledna rečenica.");
    expect(net.calls).toHaveLength(1);
    const queued = await firstJournal.readEvidence(DOC, await verifiedZero());
    expect(queued.pending).toHaveLength(1);
    const { tx } = queued.pending[0]!;
    first.close();
    firstJournal.close();
    expect(listeners.size).toBe(0);

    const journal = openJournal(scope);
    const remote = accepted ? revisionZeroV4({
      currentRevision: 1, documentHash: sha256(tx.document), document: tx.document,
      headSegmentHash: tx.segmentHash, lastSequenceTo: tx.sequenceTo,
    }) : revisionZeroV4();
    const second = open(journal, [{ status: "unavailable", offline: true }, opened(remote)]);
    const restored = await ready(second);
    expect(restored).toEqual(initial);
    const sheet = sheetV4(second, restored);
    sheet.type("Još jedan početak. ");
    const local = await sheet.save();
    expect(net.calls).toHaveLength(1);
    expect(second.snapshot().state).toBe("LOCAL_DURABLE");
    expect((await journal.readEvidence(DOC, await verifiedZero())).pending).toHaveLength(2);
    online = true;
    for (const f of listeners) f();
    await second.settled();
    expect(second.snapshot()).toMatchObject({ state: "SYNCED", receiptVerified: true, confirmedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d/) });
    sheet.type("Nakon spajanja. ");
    const final = await sheet.save();
    expect(second.snapshot()).toMatchObject({ state: "SYNCED", receiptVerified: true });
    expect((await journal.readEvidence(DOC, await verifiedZero())).pending).toHaveLength(0);
    second.close();

    expect(net.maxInFlight).toBe(1);
    expect(net.calls.map(c => c.body.baseRevision)).toEqual([0, 0, 1, 2]);
    expect(net.calls[0]!.body).toEqual(net.calls[1]!.body);
    expect(new Set(net.calls.map(c => c.body.clientTransactionId)).size).toBe(3);
    const segments = net.calls.slice(1).map(c => new TextDecoder().decode(decodeBase64(c.body.segments[0])!));
    const head = { segmentHash: sha256(encoder.encode(segments[2]!)), segmentCount: 3 };
    const result = await loadReplay(DOC, () => true, async () => Response.json({
      replayFormat: REPLAY_PAGE_FORMAT, segmentCount: 3, from: 0, next: null, head,
      startDocument: REVISION_ZERO_V4_JCS, segments, resumeDocuments: {},
    }));
    if (result.kind !== "ok") throw new Error(result.kind);
    expect(result.player).toMatchObject({ total: 3, end: "complete" });
    for (const [index, document] of [initial, local, final].entries()) {
      expect(tiptapToCanonicalV4(result.player.documentAt(index + 1))).toMatchObject({ ok: true, doc: document });
    }
  });

  it("a v4 session never opens on an answer that is not a confirmed v4 work, nor on a stored v3 opening", async () => {
    const unconfirmed = [
      revisionZeroV3(),
      revisionZeroV4({ schemaVersion: 3 }),
      revisionZeroV4({ schemaVersion: undefined }),
      revisionZeroV4({ revisionZeroHash: undefined }),
      revisionZeroV4({ revisionZeroHash: REVISION_ZERO_V3_SHA256 }),
      revisionZeroV4({ documentHash: "d".repeat(64) }),
    ];
    for (const work of unconfirmed) {
      const journal = openJournal();
      const { session } = sessionFor(journal, 4, [opened(work)]);
      expect(await session.load()).toEqual({ kind: "unavailable" });
      expect(session.snapshot().failure).toBe("unavailable");
      expect((await everything(journal)).meta).toEqual([]);
    }
    // A v3 work saved on this device is not opened by a v4 session without a network.
    const journal = openJournal();
    const v3 = sessionFor(journal, 3, [opened(revisionZeroV3())]).session;
    await ready(v3);
    v3.close();
    const before = await everything(journal);
    const { session } = sessionFor(journal, 4, [{ status: "unavailable" }]);
    expect(await session.load()).toEqual({ kind: "unavailable" });
    expect(await everything(journal)).toEqual(before);
  });

  it("a v3 session never opens on a confirmed v4 answer, nor on a stored v4 opening", async () => {
    const journal = openJournal();
    const { session } = sessionFor(journal, 3, [opened(revisionZeroV4())]);
    expect(await session.load()).toEqual({ kind: "unavailable" });
    expect((await everything(journal)).meta).toEqual([]);

    const stored = openJournal();
    const v4 = sessionFor(stored, 4, [opened(revisionZeroV4())]).session;
    await typedV4(v4, "Ogledni tekst");
    v4.close();
    const before = await everything(stored);
    const offlineV3 = sessionFor(stored, 3, [{ status: "unavailable" }]).session;
    expect(await offlineV3.load()).toEqual({ kind: "unavailable" });
    expect(await everything(stored)).toEqual(before);
  });

  it.each(["initial load", "online load with a brief outage", "retry"] as const)("drains the restored v4 edit if the network returns during %s", async (phase) => {
    const journal = openJournal();
    const first = sessionFor(journal, 4, [opened(revisionZeroV4())]).session;
    const saved = await typedV4(first, "Nacrt prije prekida");
    first.close();

    let online = phase === "online load with a brief outage";
    let reconnect: () => void = () => {};
    let calls = 0;
    const heldCall = phase === "retry" ? 2 : 1;
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const { session } = sessionFor(journal, 4, [], {
      network: {
        online: () => online,
        onOnline: (listen) => { reconnect = listen; return () => { reconnect = () => {}; }; },
      },
      open: async () => {
        const call = ++calls;
        if (call === heldCall) await held;
        return call <= heldCall ? { status: "unavailable" } : opened(revisionZeroV4());
      },
    });
    const loading = ready(session);
    if (phase === "online load with a brief outage") online = false;
    if (phase === "retry") {
      await loading;
      online = true;
      reconnect();
      online = false;
    }
    online = true;
    reconnect();
    reconnect();
    expect(calls).toBe(heldCall);
    release();
    expect(await loading).toEqual(saved);
    await session.settled();
    expect(calls).toBe(heldCall + 1);
    expect(session.snapshot().state).toBe("SYNCED");
    const final = await journal.readEvidence(DOC, await verifiedZero());
    expect(final.pending).toHaveLength(0);
    expect(final.snapshot?.revision).toBe(1);
    expect(final.snapshot?.document).toEqual(saved);
    session.close();
  });

  it("makes only one catch-up attempt when online but the server stays unavailable", async () => {
    const journal = openJournal();
    const first = sessionFor(journal, 4, [opened(revisionZeroV4())]).session;
    const saved = await typedV4(first, "Nacrt ostaje na uređaju");
    first.close();
    const { session, opens } = sessionFor(journal, 4, [
      { status: "unavailable" }, { status: "unavailable" }, opened(revisionZeroV4()),
    ], { network: { online: () => true, onOnline: () => () => {} } });
    expect(await ready(session)).toEqual(saved);
    await session.settled();
    expect(opens).toHaveLength(2);
    expect(session.snapshot().state).toBe("LOCAL_DURABLE");
    const final = await journal.readEvidence(DOC, await verifiedZero());
    expect(final.pending).toHaveLength(1);
    expect(final.snapshot?.document).toEqual(saved);
    session.close();
  });
});

describe("KR-V4-WEB: createDocumentSaver for a v4 sheet", () => {
  const depsOf = (session: EvidenceSession | null) => (session as unknown as { deps: EvidenceSessionDeps }).deps;

  it("hands schema 4 and the v4 replayer to the evidence session; without an assignment it stays the local saver", () => {
    const journal = openJournal();
    const { saver, evidence } = createDocumentSaver({ journal, documentId: DOC, assignmentId: "zadatak-izmisljeni", current: () => true, schemaVersion: 4 });
    expect(evidence).toBeInstanceOf(EvidenceSession);
    expect(saver).toBe(evidence);
    expect(depsOf(evidence).schemaVersion).toBe(4);
    expect(depsOf(evidence).replayer().transactionFormat).toBe(EDIT_STEP_FORMAT_V4);
    const v3 = createDocumentSaver({ journal, documentId: DOC, assignmentId: "zadatak-izmisljeni", current: () => true, schemaVersion: 3 });
    expect(depsOf(v3.evidence).schemaVersion).toBe(3);
    const none = createDocumentSaver({ journal, documentId: DOC, assignmentId: "zadatak-izmisljeni", current: () => true });
    expect(depsOf(none.evidence)).not.toHaveProperty("schemaVersion");
    expect(createDocumentSaver({ journal, documentId: DOC, assignmentId: null, current: () => true, schemaVersion: 4 }).evidence).toBeNull();
  });
});

/**
 * A v4 work in CONFLICT on this device: one local row, refused by the server,
 * whose version (revision 2) another device wrote.
 */
async function inConflictV4() {
  const zero = revisionZeroV4();
  const verified0 = await verifiedZero();
  const other = openJournal();
  await typedV4(sessionFor(other, 4, [opened(zero)]).session, "Uvod s drugog uređaja");
  const { tx } = (await other.readEvidence(DOC, verified0)).pending[0]!;
  const serverWork = revisionZeroV4({
    currentRevision: 2, documentHash: sha256(tx.document), headSegmentHash: tx.segmentHash,
    lastSequenceTo: tx.sequenceTo, document: tx.document,
  });

  const journal = openJournal();
  const first = sessionFor(journal, 4, [opened(zero)]).session;
  const local = await typedV4(first, "Moj ogledni uvod");
  first.close();
  const runner = createDrainRunner<QueuedTransaction>({
    journal: drainJournalFor(journal, verified0),
    transport: createEvidenceTransport(server(0, () => conflict("chain_conflict", 2)).fetchImpl, undefined, verified0),
    verifyFor: evidenceVerifierFor(zero),
  });
  await runner.step(DOC);
  expect((await journal.readEvidence(DOC, verified0)).meta).toMatchObject({ state: "CONFLICT" });
  return { journal, local, serverWork, otherDocument: tx.document };
}

describe("KR-V4-WEB: a v4 work leaves CONFLICT (serverVersion, adoptServer)", () => {
  it("serverVersion shows the server's verified v4 version and writes nothing; an unverified answer shows none", async () => {
    const { journal, local, serverWork } = await inConflictV4();
    const { session } = sessionFor(journal, 4, [
      opened(serverWork), opened(serverWork), opened({ ...serverWork, revisionZeroHash: REVISION_ZERO_V3_SHA256 }),
      opened({ ...serverWork, schemaVersion: 3 }), { status: "unavailable", offline: true },
    ]);
    expect(await session.load()).toEqual({ kind: "recovery", reason: "sticky", document: local });
    const before = await everything(journal);
    const theirs = await session.serverVersion();
    expect(theirs?.schemaVersion).toBe(4);
    expect(documentText(theirs!)).toBe("Uvod s drugog uređaja");
    expect(documentText(local)).toBe("Moj ogledni uvod");
    for (let i = 0; i < 3; i += 1) expect(await session.serverVersion()).toBeNull();
    expect(await everything(journal)).toEqual(before);
    expect(session.snapshot().state).toBe("CONFLICT");
  });

  it("adoptServer takes the server's v4 version, keeps the local text as a copy, and the kept text goes out as one new commit", async () => {
    const { journal, local, serverWork, otherDocument } = await inConflictV4();
    const { session } = sessionFor(journal, 4, [opened(serverWork)]);
    expect((await session.load()).kind).toBe("recovery");
    expect(await session.adoptServer(true)).toMatchObject({
      kind: "adopted",
      meta: { evidenceHead: { segmentHash: serverWork.headSegmentHash, lastSequenceTo: serverWork.lastSequenceTo }, evidenceProfileId: PROFILE },
    });
    const verified: VerifiedWorkOpening = (await verifyWorkOpening(DOC, serverWork, V4_PROOF))!;
    expect(verified.schemaVersion).toBe(4);
    const after = await journal.readEvidence(DOC, verified);
    expect(after.pending).toHaveLength(0);
    expect(jcsUtf8Bytes(after.snapshot!.document)).toEqual(otherDocument);

    // The reload after the decision: the kept text typed in as a change on the server's version.
    const next = sessionFor(journal, 4, [opened(serverWork)]).session;
    const loaded = await ready(next);
    expect(documentText(loaded)).toBe("Uvod s drugog uređaja");
    const sheet = sheetV4(next, loaded);
    expect(applyKeptDocument(sheet.editor, local, 4)).toBe(true);
    const sent = await sheet.save();
    expect(documentText(sent)).toBe("Moj ogledni uvod");
    const { pending } = await journal.readEvidence(DOC, verified);
    expect(next.snapshot()).toMatchObject({ stopped: false, failure: null });
    expect(pending).toHaveLength(1);
    expect(pending[0]!.tx.sequenceFrom).toBe(serverWork.lastSequenceTo + 1);
    const copies = await next.salvage();
    expect(copies).toHaveLength(1);
    expect(canonicalizeJcs(copies![0]!.document)).toBe(canonicalizeJcs(local));
  });

  it("adoptServer refuses, writing nothing, when the server's new answer is not verified as this v4 work", async () => {
    const { journal, serverWork } = await inConflictV4();
    const unverified = [
      { status: "unavailable" } as const,
      opened({ ...serverWork, revisionZeroHash: undefined }),
      opened({ ...serverWork, revisionZeroHash: REVISION_ZERO_V3_SHA256 }),
      opened({ ...serverWork, schemaVersion: 3 }),
      opened({ ...serverWork, documentHash: "d".repeat(64) }),
    ];
    for (const answer of unverified) {
      const { session } = sessionFor(journal, 4, [opened(serverWork), answer]);
      expect((await session.load()).kind).toBe("recovery");
      const before = await everything(journal);
      expect(await session.adoptServer(true)).toEqual({ kind: "unavailable" });
      expect(await everything(journal)).toEqual(before);
      session.close();
    }
  });
});

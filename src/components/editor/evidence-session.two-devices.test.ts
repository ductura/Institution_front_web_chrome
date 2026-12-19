// @vitest-environment node
import { Editor } from "@tiptap/core";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { expect, it } from "vitest";

import { decodeBase64, type OpenedWork } from "@/client/evidence-ingest";
import { drainJournalFor } from "@/client/evidence-session-deps";
import type { CanonicalDocumentV4 } from "@/domain/document";
import { REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256 } from "@/domain/document/revision-zero";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptapV4, createEditorExtensionsV4 } from "@/editor";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { DOC, DOMAIN, PROFILE, server, sha256, trusted, UTC, type Answer } from "@/lib/sync/evidence-test-kit";

import { documentText } from "./conflict-resolution";
import { EvidenceSession } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";

// One invented assignment, two independent browsers. Reopening reads exactly
// the bytes of the last accepted commit, never a document from another journal.
it("a phone returning from offline keeps its conflicting text and can resume the laptop's revision", async () => {
  let work: OpenedWork = {
    documentId: DOC, evidenceProfileId: PROFILE, evidenceDomainId: DOMAIN, receiptKeys: [trusted.key],
    currentRevision: 0, lastSequenceTo: 0, headSegmentHash: null, submitted: false, schemaVersion: 4,
    document: new TextEncoder().encode(REVISION_ZERO_V4_JCS), documentHash: REVISION_ZERO_V4_SHA256,
    revisionZeroHash: REVISION_ZERO_V4_SHA256,
  };
  const commit: Answer = async (body, accept) => {
    const response = accept(body);
    const result = await response.clone().json();
    if (result.status === "committed") {
      const document = decodeBase64(body.document)!;
      const segment = decodeBase64(body.segments[0])!;
      const events = JSON.parse(new TextDecoder().decode(segment)).events;
      work = { ...work, currentRevision: result.revision, document, documentHash: sha256(document),
        headSegmentHash: sha256(segment), lastSequenceTo: events.at(-1).sequence };
    }
    return response;
  };
  const net = server(0, commit, commit, commit);
  const scope = "e".repeat(64);
  const laptop = new AtomicDexieJournal(scope, { indexedDB: new IDBFactory(), IDBKeyRange });
  const phone = new AtomicDexieJournal(scope, { indexedDB: new IDBFactory(), IDBKeyRange });
  const sessions: EvidenceSession[] = [];
  let serial = 0;
  function connect(journal: AtomicDexieJournal) {
    let online = true;
    const listeners = new Set<() => void>();
    const session = new EvidenceSession({
      journal, documentId: DOC, schemaVersion: 4, now: () => new Date(UTC),
      newId: () => `aaaaaaaa-0000-4000-8000-${(++serial).toString(16).padStart(12, "0")}`,
      network: {
        online: () => online,
        onOnline: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      },
      open: async () => online ? { status: "opened", work } : { status: "unavailable", offline: true },
      replayer: () => createBrowserAcademicReplayer(4),
      createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
        journal: drainJournalFor(journal, verified!),
        transport: createEvidenceTransport(net.fetchImpl, undefined, verified),
        verifyFor: evidenceVerifierFor(opened),
      }),
    });
    sessions.push(session);
    return {
      session,
      offline() { online = false; },
      async reconnect() { online = true; listeners.forEach(fn => fn()); await session.settled(); },
    };
  }
  try {
    const desk = connect(laptop);
    const mobile = connect(phone);
    const original = await ready(desk.session);
    expect(await ready(mobile.session)).toEqual(original);
    mobile.offline();
    await append(mobile.session, original, "Bilješka s mobitela.");
    expect(mobile.session.snapshot().state).toBe("LOCAL_DURABLE");
    expect(net.calls).toHaveLength(0);

    await append(desk.session, original, "Uvod s računala.");
    expect(desk.session.snapshot().state).toBe("SYNCED");
    desk.session.close();
    await mobile.reconnect();
    expect(mobile.session.snapshot().state).toBe("CONFLICT");
    expect(work.currentRevision).toBe(1);
    mobile.session.close();

    const restart = connect(phone).session;
    const conflict = await restart.load();
    if (conflict.kind !== "recovery" || !conflict.document) throw new Error("Missing local draft");
    expect(documentText(conflict.document)).toBe("Bilješka s mobitela.");
    expect(documentText((await restart.serverVersion())!)).toBe("Uvod s računala.");
    expect((await restart.adoptServer(false)).kind).toBe("refused");
    expect((await restart.adoptServer(true)).kind).toBe("adopted");
    restart.close();

    const resumed = connect(phone).session;
    const current = await ready(resumed);
    expect(documentText(current)).toBe("Uvod s računala.");
    await append(resumed, current, " Dopuna s mobitela.");
    expect(resumed.snapshot().state).toBe("SYNCED");
    expect(work.currentRevision).toBe(2);
    expect(net.calls.map(call => call.body.baseRevision)).toEqual([0, 0, 1]);
    expect(documentText(await ready(connect(laptop).session))).toBe("Uvod s računala. Dopuna s mobitela.");
    const copies = await resumed.salvage();
    expect(copies).toHaveLength(1);
    expect(copies![0]!.document).toEqual(conflict.document);
  } finally {
    sessions.forEach(session => session.close());
    laptop.close();
    phone.close();
  }
}, 30_000);

async function ready(session: EvidenceSession) {
  const result = await session.load();
  if (result.kind !== "ready" || result.document.schemaVersion !== 4) throw new Error("Expected an editable v4 work");
  await session.settled();
  return result.document;
}

async function append(session: EvidenceSession, document: CanonicalDocumentV4, text: string) {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), content: canonicalToTiptapV4(document) });
  try {
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      session.record([transaction, ...appendedTransactions], undefined, Date.parse(UTC));
    });
    editor.view.dispatch(editor.state.tr.insertText(text, editor.state.doc.content.size - 1));
    const candidate = sheetCandidate(editor, 4);
    if (!candidate) throw new Error("Expected an editable sheet");
    session.edit();
    await session.propose(candidate.doc);
    await session.settled();
  } finally {
    editor.destroy();
  }
}

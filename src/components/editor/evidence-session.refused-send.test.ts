// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { OpenedWork, OpenOutcome } from "@/client/evidence-ingest";
import type { CanonicalDocument } from "@/domain/document";
import { REVISION_ZERO_JCS, REVISION_ZERO_SHA256 } from "@/domain/document/revision-zero";
import { createBrowserEditStepsV1Replayer } from "@/domain/forensics/replay/edit-steps-v1-browser-replayer";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptap, createEditorExtensions } from "@/editor";
import type { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { DOC, DOMAIN, journalKit, json, PROFILE, server, trusted, type Answer } from "@/lib/sync/evidence-test-kit";

import { documentText } from "./conflict-resolution";
import { EvidenceSession } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";

/**
 * OPORAVAK-SLANJA, step 1: what the session does today once the server's answer to the oldest change is final. Real
 * recorder, journal (fake-indexeddb) and drain runner; only the network is a fake. Every id, key and text is invented.
 */

const { open: openJournal, cleanup } = journalKit("9");
const editors: Editor[] = [];
const sessions: EvidenceSession[] = [];
afterEach(async () => {
  for (const session of sessions.splice(0)) session.close();
  for (const editor of editors.splice(0)) editor.destroy();
  await cleanup();
});

const zero: OpenedWork = {
  documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: REVISION_ZERO_SHA256, headSegmentHash: null,
  lastSequenceTo: 0, document: new TextEncoder().encode(REVISION_ZERO_JCS), evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false,
};
const opened: OpenOutcome = { status: "opened", work: zero };
const refuse: Answer = () => json(422, { status: "invalid" });

function sessionFor(journal: AtomicDexieJournal, net: ReturnType<typeof server>) {
  let id = 0;
  let clock = 0;
  const run = Math.random().toString(16).slice(2, 6).padEnd(4, "0");
  const session = new EvidenceSession({
    journal, documentId: DOC, open: async () => opened, replayer: createBrowserEditStepsV1Replayer,
    createRunner: (work) => createDrainRunner<QueuedTransaction>({
      journal, transport: createEvidenceTransport(net.fetchImpl), verifyFor: evidenceVerifierFor(work),
      now: () => (clock += 60_000), jitter: () => 0.5,
    }),
    network: { online: () => true, onOnline: () => () => {} },
    now: () => new Date("2026-11-23T12:00:00.000Z"),
    newId: () => `aaaaaaaa-${run}-4000-8000-${(id += 1).toString(16).padStart(12, "0")}`,
  });
  sessions.push(session);
  return session;
}

async function sheet(session: EvidenceSession) {
  const result = await session.load();
  if (result.kind !== "ready") throw new Error(`load: ${result.kind}`);
  const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: canonicalToTiptap(result.document as CanonicalDocument) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse("2026-11-23T12:00:00.000Z");
  editor.on("transaction", ({ transaction, appendedTransactions }) => session.record([transaction, ...appendedTransactions], undefined, (at += 100)));
  return {
    type: async (text: string) => {
      editor.view.dispatch(editor.state.tr.insertText(text, editor.state.doc.content.size - 1));
      session.edit();
      await session.propose(sheetCandidate(editor, 1)!.doc);
      await session.settled();
      await new Promise((done) => setTimeout(done, 50));
    },
  };
}

describe("OPORAVAK-SLANJA: the oldest change was refused for good", () => {
  it("keeps every word on the device, sends once per load and has no way out through the take", async () => {
    const journal = openJournal();
    const net = server(0, ...Array.from({ length: 20 }, () => refuse));
    let session = sessionFor(journal, net);
    const first = await sheet(session);
    await first.type("Prvi dio.");
    await first.type(" Drugi dio.");
    await first.type(" Treći dio.");
    expect(net.calls).toHaveLength(1);
    expect(session.snapshot()).toMatchObject({ refused: true, unconfirmed: true, stopped: false });

    for (const sent of [2, 3, 4]) {
      session.close();
      session = sessionFor(journal, net);
      expect((await session.load()).kind).toBe("ready");
      // The mark of the refusal is read from the device before the resend, so the send itself is awaited first.
      await vi.waitFor(() => expect(net.calls).toHaveLength(sent));
      await vi.waitFor(() => expect(session.snapshot()).toMatchObject({ state: "ERROR", refused: true, unconfirmed: true }));
      const { meta, pending, snapshot } = await journal.readEvidence(DOC);
      expect(pending).toHaveLength(3);
      expect(meta?.refusedLocalSeq).toBe(pending[0]!.localSeq);
      expect(documentText(snapshot!.document)).toBe("Prvi dio. Drugi dio. Treći dio.");
      expect(await session.adoptServer(true)).toEqual({ kind: "refused", code: "not_in_recovery" });
    }
    // The same key each time: the changes behind the first one were never sent.
    expect(new Set(net.calls.map(({ body }) => body.clientTransactionId)).size).toBe(1);
  });
});

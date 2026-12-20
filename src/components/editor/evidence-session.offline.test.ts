// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { OpenedWork } from "@/client/evidence-ingest";
import type { CanonicalDocument } from "@/domain/document";
import { createBrowserEditStepsV1Replayer } from "@/domain/forensics/replay/edit-steps-v1-browser-replayer";
import { jcsUtf8Bytes } from "@/domain/forensics/jcs";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptap, createEditorExtensions, tiptapToCanonical } from "@/editor";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { DOC, DOMAIN, journalKit, PROFILE, R0, server, sha256, trusted, type Answer } from "@/lib/sync/evidence-test-kit";

import { EvidenceSession, type NetworkSignal } from "./evidence-session";

/**
 * WEB-SAVE-STATUS-OFFLINE-UZROK: a commit sent while online and never
 * answered must not keep the chip on "Sprema se…" (SYNCING) once the browser
 * reports no network. The text is in the journal, so the session says
 * LOCAL_DURABLE ("Spremljeno na uređaju") at once and after typing offline;
 * the row stays owed and is committed once, with its own key, when an answer
 * comes. Real recorder on a headless editor, journal on fake-indexeddb, the
 * kit's commit route with an invented key. Every id, key and text is invented.
 */

const { open: openJournal, cleanup } = journalKit("d");
const editors: Editor[] = [];
afterEach(async () => {
  for (const editor of editors.splice(0)) editor.destroy();
  await cleanup();
});

const ASSIGNED: CanonicalDocument = (() => {
  const editor = new Editor({
    element: null,
    extensions: createEditorExtensions(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "aaaaaaaa-0000-4000-8000-00000000000a" }, content: [{ type: "text", text: "Uvod" }] }] },
  });
  const canonical = tiptapToCanonical(editor.getJSON());
  editor.destroy();
  if (!canonical.ok) throw new Error("test document is not canonical");
  return canonical.doc;
})();

function workFor(doc: CanonicalDocument): OpenedWork {
  const document = jcsUtf8Bytes(doc);
  return {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: R0, documentHash: sha256(document),
    headSegmentHash: null, lastSequenceTo: 0, document, evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false,
  };
}

/** The browser's network as the session sees it; `set` fires `online` or `offline` like the window. */
function network(withOffline = true) {
  let up = true;
  const online = new Set<() => void>();
  const offline = new Set<() => void>();
  const signal: NetworkSignal = {
    online: () => up,
    onOnline: (listener) => { online.add(listener); return () => { online.delete(listener); }; },
    ...(withOffline ? { onOffline: (listener: () => void) => { offline.add(listener); return () => { offline.delete(listener); }; } } : {}),
  };
  return {
    signal,
    offlineListeners: () => offline.size,
    set(value: boolean) {
      up = value;
      for (const listener of [...(value ? online : offline)]) listener();
    },
  };
}

/** A commit route whose first answer waits for `release()`; every later one answers at once. */
function heldServer() {
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const first: Answer = async (body, accept) => { await held; return accept(body); };
  return { net: server(R0, first), release };
}

function setup(net: ReturnType<typeof server>, online: ReturnType<typeof network>) {
  const journal = openJournal();
  const session = new EvidenceSession({
    journal,
    documentId: DOC,
    open: async () => ({ status: "opened", work: workFor(ASSIGNED) }),
    replayer: createBrowserEditStepsV1Replayer,
    createRunner: (work) => createDrainRunner<QueuedTransaction>({
      journal, transport: createEvidenceTransport(net.fetchImpl), verifyFor: evidenceVerifierFor(work),
    }),
    network: online.signal,
  });
  const states: string[] = [];
  session.subscribe((snapshot) => states.push(snapshot.state));
  return { session, journal, states };
}

/** A headless editor whose changes go to `session.record`. */
function sheetFor(session: EvidenceSession) {
  const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: canonicalToTiptap(ASSIGNED) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse("2026-11-30T09:00:00.000Z");
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    session.record([transaction, ...appendedTransactions], undefined, (at += 100));
  });
  /** Types `text` and hands the sheet to the session, as a pause in typing does. */
  const write = async (text: string) => {
    editor.view.dispatch(editor.state.tr.insertText(text));
    const candidate = tiptapToCanonical(editor.getJSON());
    if (!candidate.ok) throw new Error("not canonical");
    session.edit();
    await session.propose(candidate.doc);
  };
  return { write };
}

async function ready(session: EvidenceSession) {
  const result = await session.load();
  expect(result.kind).toBe("ready");
  await session.settled();
}

describe("WEB-SAVE-STATUS-OFFLINE-UZROK: a commit left hanging by the network is not SYNCING", () => {
  it("offline: LOCAL_DURABLE at once and after typing; back online the old request is not SYNCING; each row lands once", async () => {
    const { net, release } = heldServer();
    const online = network();
    const { session, journal, states } = setup(net, online);
    await ready(session);
    const sheet = sheetFor(session);
    await sheet.write("a");
    await vi.waitFor(() => expect(net.calls).toHaveLength(1));
    expect(session.snapshot().state).toBe("SYNCING");

    // The network goes while the request waits: the chip says what the journal holds, at once.
    online.set(false);
    expect(session.snapshot().state).toBe("LOCAL_DURABLE");
    expect(states.at(-1)).toBe("LOCAL_DURABLE");

    // Typing offline is saved on the device and never shown as SYNCING.
    const from = states.length;
    await sheet.write("b");
    await vi.waitFor(async () => expect((await journal.readEvidence(DOC)).pending).toHaveLength(2));
    expect(session.snapshot().state).toBe("LOCAL_DURABLE");
    expect(states.slice(from)).not.toContain("SYNCING");
    expect(states.at(-1)).toBe("LOCAL_DURABLE");

    // The network returns while the old request still waits: no second request, still not SYNCING.
    online.set(true);
    expect(session.snapshot().state).toBe("LOCAL_DURABLE");
    expect(net.calls).toHaveLength(1);

    // The answer comes: both rows land once each, in order, never two in flight, then SYNCED.
    release();
    await vi.waitFor(() => expect(net.calls).toHaveLength(2));
    await session.settled();
    expect(new Set(net.calls.map(({ body }) => body.clientTransactionId)).size).toBe(2);
    expect(net.maxInFlight).toBe(1);
    expect((await journal.readEvidence(DOC)).pending).toHaveLength(0);
    expect(session.snapshot().state).toBe("SYNCED");
  });

  it("a step that starts after the network returned is SYNCING again while it waits", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const net = server(R0, (body, accept) => accept(body), async (body, accept) => { await held; return accept(body); });
    const online = network();
    const { session } = setup(net, online);
    await ready(session);
    const sheet = sheetFor(session);
    await sheet.write("a");
    await session.settled();
    expect(session.snapshot().state).toBe("SYNCED");
    online.set(false);
    online.set(true);
    await sheet.write("b");
    await vi.waitFor(() => expect(net.calls).toHaveLength(2));
    expect(session.snapshot().state).toBe("SYNCING");
    release();
    await session.settled();
    expect(session.snapshot().state).toBe("SYNCED");
  });

  it("without an offline signal the state still reads the network: a hanging step is not SYNCING offline", async () => {
    const { net } = heldServer();
    const online = network(false);
    const { session } = setup(net, online);
    await ready(session);
    await sheetFor(session).write("a");
    await vi.waitFor(() => expect(net.calls).toHaveLength(1));
    expect(session.snapshot().state).toBe("SYNCING");
    online.set(false);
    expect(session.snapshot().state).toBe("LOCAL_DURABLE");
  });

  it("distinguishes a lost response from an HTTP error and drops the hint on the next edit", async () => {
    for (const lost of [true, false]) {
      const online = network();
      const net = server(R0, (body, accept) => {
        online.set(false);
        if (!lost) return new Response(null, { status: 503 });
        accept(body);
        return new Error("offline");
      });
      const { session, journal } = setup(net, online);
      await ready(session);
      await sheetFor(session).write("ž");
      await session.settled();
      expect(session.snapshot().state).toBe("ERROR");
      expect(session.snapshot().awaitingReply).toBe(lost ? true : undefined);
      expect(session.snapshot().receiptVerified).toBe(false);
      expect((await journal.readEvidence(DOC)).pending).toHaveLength(1);
      session.edit();
      expect(session.snapshot().awaitingReply).toBeUndefined();
      session.close();
    }
  });

  it("close() lets go of the offline listener", async () => {
    const online = network();
    const { session } = setup(server(), online);
    await ready(session);
    expect(online.offlineListeners()).toBe(1);
    session.close();
    expect(online.offlineListeners()).toBe(0);
  });
});

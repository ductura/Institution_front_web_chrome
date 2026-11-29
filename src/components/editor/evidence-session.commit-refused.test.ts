// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { encodeBase64, type FetchLike } from "@/client/evidence-ingest";
import type { CanonicalDocument } from "@/domain/document";
import { canonicalToTiptap, createEditorExtensions, tiptapToCanonical } from "@/editor";
import { capture, DOC, journalKit, json, PROFILE, R0, trusted, type Chain } from "@/lib/sync/evidence-test-kit";

import { createDocumentSaver, writingClosed } from "./document-saver";
import type { EvidenceSession } from "./evidence-session";

/**
 * MAIN-INT20-WEB (INT-34/35, Ductus#2063 c.7255134727): INT-20
 * (e2e/sistem/dvije-kartice-odjava.sistem.ts) aborts every evidence/commit of
 * its browser context. The work must still open for writing: the open does
 * not wait for a commit, and a commit that never gets an answer closes
 * nothing. The text stays in the journal on the device and is sent later
 * (A10). The session is the one LocalDocument builds (`createDocumentSaver`
 * with `browserEvidenceSessionDeps`): the open goes through createApi, the
 * commit through the real drain runner and transport. Only the network is a
 * fake: the open route reports the work, and every commit request fails as an
 * aborted fetch does. Every id, key and text is invented.
 */

const ASSIGNMENT = "44444444-4444-4444-8444-444444444444";
const source = { navigator: { onLine: true }, addEventListener: () => {}, removeEventListener: () => {} };

let chain: Chain;
beforeAll(async () => {
  chain = await capture(1);
}, 60_000);

// A prefix no other journal test uses, so the files never share a database.
const { open: openJournal, cleanup } = journalKit("6");
const editors: Editor[] = [];
const sessions: EvidenceSession[] = [];
afterEach(async () => {
  for (const session of sessions.splice(0)) session.close();
  for (const editor of editors.splice(0)) editor.destroy();
  await cleanup();
});

/** The open route's 200 for the work at R0, as the server sends it. */
function opened() {
  return json(200, {
    status: "opened", documentId: DOC, evidenceProfileId: PROFILE, currentRevision: R0,
    documentHash: chain.opened.documentHash, headSegmentHash: null, lastSequenceTo: 0,
    document: encodeBase64(chain.opened.document), receiptKeys: [trusted.key], submitted: false,
  });
}

/** The saver LocalDocument makes under the lock, over a network that aborts every commit. */
function abortedCommits() {
  const journal = openJournal();
  const sent = { open: 0, commit: 0 };
  const network: FetchLike = async (url) => {
    if (new URL(url).pathname.endsWith("/evidence/open")) {
      sent.open += 1;
      return opened();
    }
    sent.commit += 1;
    // What fetch does for `route.abort()`: no answer at all.
    throw new TypeError("Failed to fetch");
  };
  const { saver, evidence } = createDocumentSaver({
    journal, documentId: DOC, assignmentId: ASSIGNMENT, current: () => true, fetchImpl: network,
    source: source as unknown as NonNullable<Parameters<typeof createDocumentSaver>[0]["source"]>,
  });
  if (!evidence) throw new Error("an assignment makes an evidence session");
  sessions.push(evidence);
  return { saver, evidence, journal, sent };
}

/** A headless sheet holding `doc`, its changes recorded as LocalDocument records them. */
function sheetFor(session: EvidenceSession, doc: CanonicalDocument) {
  const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: canonicalToTiptap(doc) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse("2026-11-29T09:00:00.000Z");
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    session.record([transaction, ...appendedTransactions], undefined, (at += 100));
  });
  const type = async (text: string) => {
    editor.view.dispatch(editor.state.tr.insertText(text));
    const candidate = tiptapToCanonical(editor.getJSON());
    if (!candidate.ok) throw new Error("not canonical");
    session.edit();
    await session.propose(candidate.doc);
    await session.settled();
  };
  return { type };
}

describe("INT-20: the work opens for writing while every commit is aborted", () => {
  it("loads ready after one open, with no commit asked for and writing open", async () => {
    const { saver, sent } = abortedCommits();
    const result = await saver.load();
    expect(result.kind).toBe("ready");
    expect(sent).toEqual({ open: 1, commit: 0 });
    expect(writingClosed(saver.snapshot())).toBe(false);
    expect(saver.snapshot()).toMatchObject({ failure: null, closedBy: null, stopped: false });
  });

  it("keeps each change in the journal on the device, stays writable and never says it is on the server", async () => {
    const { saver, evidence, journal, sent } = abortedCommits();
    const result = await saver.load();
    if (result.kind !== "ready" || !result.document) throw new Error(`load: ${result.kind}`);
    const sheet = sheetFor(evidence, result.document as CanonicalDocument);

    await sheet.type(" Rečenica samo na uređaju.");
    expect(sent.commit).toBeGreaterThan(0);
    await sheet.type(" Još jedna.");

    const snapshot = saver.snapshot();
    expect(writingClosed(snapshot)).toBe(false);
    expect(snapshot).toMatchObject({ state: "LOCAL_DURABLE", receiptVerified: false, failure: null, closedBy: null, stopped: false });
    const held = await journal.readEvidence(DOC);
    expect(held.pending).toHaveLength(2);
    expect(JSON.stringify(held.snapshot?.document)).toContain("Još jedna.");
  });
});

// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OpenedWork } from "@/client/evidence-ingest";
import { drainJournalFor } from "@/client/evidence-session-deps";
import { REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256 } from "@/domain/document/revision-zero";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptapV4, createEditorExtensionsV4 } from "@/editor";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { DOC, DOMAIN, journalKit, PROFILE, raw, server, trusted } from "@/lib/sync/evidence-test-kit";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { EvidenceSession, type EvidenceSessionDeps } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";

/** R-12a: a restored paragraph's label goes by its own route, or waits. Every text and id is invented. */

const { open: openJournal, cleanup } = journalKit("6");
const sessions: EvidenceSession[] = [];
const editors: Editor[] = [];
afterEach(async () => {
  sessions.splice(0).forEach((session) => session.close());
  editors.splice(0).forEach((editor) => editor.destroy());
  await cleanup();
});

type Recorders = Pick<EvidenceSessionDeps, "recordRestore" | "recordParagraphRestore">;
type Scope = "paragraph" | undefined;

async function setup(recorders: Recorders) {
  const journal = openJournal();
  const net = server(0);
  const work: OpenedWork = {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: REVISION_ZERO_V4_SHA256,
    headSegmentHash: null, lastSequenceTo: 0, document: new TextEncoder().encode(REVISION_ZERO_V4_JCS),
    evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false, schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
  };
  const session = new EvidenceSession({
    journal, documentId: DOC, schemaVersion: 4, ...recorders,
    open: async () => ({ status: "opened", work }),
    replayer: () => createBrowserAcademicReplayer(4),
    createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
      journal: verified ? drainJournalFor(journal, verified) : journal,
      transport: createEvidenceTransport(net.fetchImpl, undefined, verified), verifyFor: evidenceVerifierFor(opened),
    }),
    network: { online: () => true, onOnline: () => () => {} },
  });
  sessions.push(session);
  const loaded = await session.load();
  if (loaded.kind !== "ready" || loaded.document.schemaVersion !== 4) throw Error("v4 opening refused");
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), content: canonicalToTiptapV4(loaded.document) });
  editors.push(editor);
  let at = Date.parse("2026-12-14T10:00:00Z");
  editor.on("update", () => session.edit());
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    session.record([transaction, ...appendedTransactions], undefined, at += 100);
  });
  const type = (text: string) => editor.view.dispatch(editor.state.tr.insertText(text, editor.state.doc.content.size - 1));
  const save = async () => {
    await session.propose(sheetCandidate(editor, 4)!.doc);
    await session.settled();
  };
  const revision = async () => (await raw(journal).table<{ revision: number }, string>("snapshots").get(DOC))?.revision ?? 0;
  return {
    journal, session, type, save,
    typed: async (text: string) => {
      const next = (await revision()) + 1;
      type(text); await save();
      await expect.poll(revision).toBe(next);
    },
    restored: async (from: number, scope: Scope) => {
      const base = await revision();
      expect(session.withRestore(from, base, () => { type(` vraćeno iz ${from}`); return true; }, scope)).toBe(true);
      await save();
      await expect.poll(revision).toBe(base + 1);
    },
    stored: (name: string) => raw(journal).table(name).toArray(),
  };
}

describe("R-12a: labels of restored paragraphs", () => {
  it("sends a paragraph's label only by its own recorder, with the source and the confirmed revision", async () => {
    const recordRestore = vi.fn(async () => "recorded" as const);
    const recordParagraphRestore = vi.fn(async () => "recorded" as const);
    const a = await setup({ recordRestore, recordParagraphRestore });
    await a.typed("Prvi odlomak.");
    await a.restored(1, "paragraph");
    await expect.poll(() => recordParagraphRestore.mock.calls).toEqual([[1, 2]]);
    await expect.poll(() => a.stored("paragraphRestoreIntents")).toEqual([]);
    expect(recordRestore).not.toHaveBeenCalled();
    await a.restored(1, undefined);
    await expect.poll(() => recordRestore.mock.calls).toEqual([[1, 3]]);
    expect(recordParagraphRestore).toHaveBeenCalledTimes(1);
  });

  it("keeps a paragraph's label waiting while its recorder is absent, and never sends it as a whole version", async () => {
    const recordRestore = vi.fn(async () => "recorded" as const);
    const a = await setup({ recordRestore });
    await a.typed("Prvi odlomak.");
    await a.restored(1, "paragraph");
    await a.restored(1, undefined);
    await expect.poll(() => recordRestore.mock.calls).toEqual([[1, 3]]);
    await expect.poll(() => a.stored("restoreIntents")).toEqual([]);
    expect(await a.stored("paragraphRestoreIntents")).toEqual([expect.objectContaining({ fromRevision: 1, confirmedRevision: 2 })]);
  });

  it.each([["paragraph", undefined], [undefined, "paragraph"]] as [Scope, Scope][])(
    "a label the server does not take yet (%s) does not hold back the other kind (%s)", async (stuck, free) => {
      const waits = vi.fn(async () => "retry" as const);
      const takes = vi.fn(async () => "recorded" as const);
      const a = await setup(stuck === "paragraph"
        ? { recordParagraphRestore: waits, recordRestore: takes } : { recordRestore: waits, recordParagraphRestore: takes });
      await a.typed("Prvi odlomak.");
      await a.restored(1, stuck);
      await expect.poll(() => waits.mock.calls.length).toBeGreaterThan(0);
      await a.restored(1, free);
      await expect.poll(() => takes.mock.calls).toEqual([[1, 3]]);
      const [kept, sent] = ["paragraphRestoreIntents", "restoreIntents"].sort((x) => ((x === "restoreIntents") === (stuck === undefined) ? -1 : 1));
      await expect.poll(() => a.stored(sent!)).toEqual([]);
      expect(await a.stored(kept!)).toHaveLength(1);
    });

  it("lets go of a label an older tab left without a revision, asking the server nothing", async () => {
    const recordParagraphRestore = vi.fn(async () => "retry" as const);
    const a = await setup({ recordParagraphRestore });
    await a.typed("Prvi odlomak.");
    await a.restored(1, "paragraph");
    await expect.poll(() => recordParagraphRestore.mock.calls.length).toBeGreaterThan(0);
    const [row] = await a.stored("paragraphRestoreIntents") as { documentId: string; segmentHash: string }[];
    await raw(a.journal).table("paragraphRestoreIntents").update([row!.documentId, row!.segmentHash], { confirmedRevision: null });
    const asked = recordParagraphRestore.mock.calls.length;
    await a.typed(" Nastavak.");
    await expect.poll(() => a.stored("paragraphRestoreIntents")).toEqual([]);
    expect(recordParagraphRestore).toHaveBeenCalledTimes(asked);
  });
});

// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { OpenedWork } from "@/client/evidence-ingest";
import { decodeBase64 } from "@/client/evidence-ingest";
import { EvidenceSession } from "@/components/editor/evidence-session";
import { createBrowserEditStepsV1Replayer } from "@/domain/forensics/replay/edit-steps-v1-browser-replayer";
import { validateVersionedDocument, type CanonicalDocument, type CanonicalDocumentV3, type CanonicalDocumentV4, type CanonicalDocumentV5 } from "@/domain/document";
import { FIXTURE_V4 } from "@/domain/document/fixture-v4";
import { REVISION_ZERO_V3_SHA256, REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "@/domain/document/revision-zero";
import { canonicalizeJcs, jcsUtf8Bytes } from "@/domain/forensics/jcs";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import type { Transaction } from "@tiptap/pm/state";
import { originOfChange } from "@/components/editor/origin/origin-tracker";
import {
  canonicalToTiptap, canonicalToTiptapV3, canonicalToTiptapV4, canonicalToTiptapV5, createEditorExtensions, createEditorExtensionsV3,
  createEditorExtensionsV4, createEditorExtensionsV5, NO_OBSERVATION, sourceOfChange, tiptapToCanonical, tiptapToCanonicalV3, tiptapToCanonicalV4,
  tiptapToCanonicalV5,
} from "@/editor";
import { replayEvidenceSegmentsV2 } from "@/domain/forensics/evidence-replay-v2";
import { OriginTracker } from "@/components/editor/origin/origin-tracker";
import { undoDepth } from "@tiptap/pm/history";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import { drainJournalFor } from "@/client/evidence-session-deps";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { DOC, DOMAIN, journalKit, R0, server, sha256, trusted } from "@/lib/sync/evidence-test-kit";

import { restorableDocument } from "./client-port";
import { insertParagraph } from "./paragraph";
import { applyRestoredDocument } from "./restore-editor";

/**
 * PIL-D7-OBNOVA (review c.7087841501, item 1): the restore's own editor command, run on a real editor
 * wired to a real EvidenceSession, journal and drain the way LocalDocument wires them, gives one
 * covered segment and a verified receipt, never `stopped` or a save outside the evidence. The helpers
 * follow src/components/editor/evidence-session.equivalence.test.ts. Every id, key and text is invented.
 *
 * What this test is not: it does not mount LocalDocumentProvider (that needs IndexedDB, Web Locks and
 * a signing server in a browser). It follows the provider's wiring instead: `onUpdate` calls
 * `session.edit()` and schedules the flush, `transaction` calls `session.record`, and the flush builds
 * the canonical candidate and proposes it, but only when an update was reported (`dirty`).
 */

const PROFILE = "profil-izmisljeni";
const A = "aaaaaaaa-0000-4000-8000-00000000000a";
const B = "bbbbbbbb-0000-4000-8000-00000000000b";
const C = "cccccccc-0000-4000-8000-00000000000c";
const text = (value: string) => [{ type: "text", text: value, marks: [] }];

/** The head (version 3) the editor opens with. */
const CURRENT = canonical({ type: "doc", content: [
  { type: "heading", attrs: { nodeId: A, level: 2 }, content: [{ type: "text", text: "Uvod" }] },
  { type: "paragraph", attrs: { nodeId: B }, content: [{ type: "text", text: "Novi odlomak treće verzije." }] },
] });

/** Version 1 as the server stores it: the heading's old id, and a paragraph id the head no longer has. */
const VERSION_1 = restorableDocument(JSON.stringify({ schemaVersion: 1, nodes: [
  { type: "heading", id: A, level: 2, children: text("Uvod") },
  { type: "paragraph", id: C, children: text("Ogledni odlomak prve verzije.") },
] }))! as CanonicalDocument;

function canonical(json: object): CanonicalDocument {
  const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: json });
  const doc = tiptapToCanonical(editor.getJSON());
  editor.destroy();
  if (!doc.ok) throw new Error("test document is not canonical");
  return doc.doc;
}

const { open: openJournal, cleanup } = journalKit("7");
const editors: Editor[] = [];
afterEach(async () => {
  for (const editor of editors.splice(0)) editor.destroy();
  await cleanup();
  vi.restoreAllMocks();
});

function workFor(doc: CanonicalDocument): OpenedWork {
  const document = jcsUtf8Bytes(doc);
  return {
    documentId: DOC, evidenceProfileId: PROFILE, currentRevision: R0, documentHash: sha256(document),
    headSegmentHash: null, lastSequenceTo: 0, document, evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false,
  };
}

function setup() {
  const journal = openJournal();
  const net = server();
  const session = new EvidenceSession({
    journal,
    documentId: DOC,
    open: async () => ({ status: "opened", work: workFor(CURRENT) }),
    replayer: createBrowserEditStepsV1Replayer,
    createRunner: (work) => createDrainRunner<QueuedTransaction>({
      journal, transport: createEvidenceTransport(net.fetchImpl), verifyFor: evidenceVerifierFor(work),
      now: () => 0, jitter: () => 0.5,
    }),
    network: { online: () => true, onOnline: () => () => undefined },
    clock: () => 0,
    setTimer: () => ({}),
    clearTimer: () => undefined,
  });
  return { session, journal, net };
}

/** A real editor whose every transaction goes to `session.record`, and the provider's save after a change. */
function sheetFor(session: EvidenceSession) {
  const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: canonicalToTiptap(CURRENT) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse("2026-11-22T09:00:00.000Z");
  let updates = 0;
  editor.on("update", () => { updates += 1; session.edit(); });
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    session.record([transaction, ...appendedTransactions], undefined, (at += 100));
  });
  /** The provider's flush runs only after `onUpdate`; a command that emits no update proposes nothing. */
  const flush = async () => (updates === 0 ? null : save());
  const save = async () => {
    const candidate = tiptapToCanonical(editor.getJSON());
    if (!candidate.ok) throw new Error("not canonical");
    await session.propose(candidate.doc);
    await session.settled();
    return candidate.doc;
  };
  return { editor, save, flush, updates: () => updates };
}

describe("restore through the editor's save path (PIL-D7-OBNOVA)", () => {
  it("a whole-document restore with old node ids is one covered segment, committed with a verified receipt", async () => {
    const { session, journal, net } = setup();
    expect((await session.load()).kind).toBe("ready");
    await session.settled();
    const saveSegment = vi.spyOn(journal, "saveSegment");
    const saveUncovered = vi.spyOn(journal, "saveUncovered");
    const sheet = sheetFor(session);

    expect(applyRestoredDocument(sheet.editor, VERSION_1)).toBe(true);
    // emitUpdate: the provider's onUpdate fires, so the change is proposed like typing.
    expect(sheet.updates()).toBe(1);
    const saved = (await sheet.flush())!;

    // The server binds a restore by the complete content hash: old block ids must survive too.
    expect(saved).toEqual(VERSION_1);
    expect(saved.nodes[0]!.id).toBe(A);
    expect(new Set(saved.nodes.map((n) => n.id)).size).toBe(saved.nodes.length);
    expect(saveUncovered).not.toHaveBeenCalled();
    expect(saveSegment).toHaveBeenCalledTimes(1);
    const { meta, pending, snapshot } = await journal.readEvidence(DOC);
    expect(meta?.evidenceStopped ?? null).toBeNull();
    expect(pending).toEqual([]);
    expect(canonicalizeJcs(snapshot!.document)).toBe(canonicalizeJcs(saved));

    // One commit on top of the opened head; the document it carries is version 1's text.
    expect(net.calls).toHaveLength(1);
    expect(net.calls[0]!.body.baseRevision).toBe(R0);
    expect(new TextDecoder().decode(decodeBase64(net.calls[0]!.body.document)!)).toBe(canonicalizeJcs(saved));
    const state = session.snapshot();
    expect(state).toMatchObject({ state: "SYNCED", receiptVerified: true, stopped: false, unconfirmed: false });
  });

  it("control: the same change without emitUpdate is never proposed, so nothing is committed", async () => {
    const { session, journal, net } = setup();
    await session.load();
    await session.settled();
    const saveSegment = vi.spyOn(journal, "saveSegment");
    const sheet = sheetFor(session);
    sheet.editor.commands.setContent(canonicalToTiptap(VERSION_1), { emitUpdate: false });
    expect(sheet.updates()).toBe(0);
    // The provider's flush has nothing to send; the real flush path runs and finds the sheet clean.
    expect(await sheet.flush()).toBeNull();
    await session.settled();
    expect(saveSegment).not.toHaveBeenCalled();
    expect(net.calls).toHaveLength(0);
    expect(session.snapshot().state).not.toBe("SYNCED");
    // And the same command with emitUpdate commits: the difference above is the flag, nothing else.
    const other = setup();
    await other.session.load();
    await other.session.settled();
    const again = sheetFor(other.session);
    applyRestoredDocument(again.editor, VERSION_1);
    await again.flush();
    expect(other.net.calls).toHaveLength(1);
  });

  // ORIG-VRACANJE-WEB: the restore is the application's own change, never input without a key; the kinds of the
  // restored text come from the restored revision's ranges (origin/restore.test.ts), with none unknown_input.
  it("ORIG-VRACANJE-WEB: a restore is the application's change, not input without a key; a plain insert with no key is unknown_input", async () => {
    const { session } = setup();
    await session.load();
    const sheet = sheetFor(session);
    const seen: Transaction[] = [];
    sheet.editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
    expect(applyRestoredDocument(sheet.editor, VERSION_1)).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
    const source = sourceOfChange(seen, NO_OBSERVATION);
    expect(source).toBe("unattributed");
    expect(originOfChange(seen, source)).toBeNull();

    const control: Transaction[] = [];
    sheet.editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) control.push(transaction); });
    sheet.editor.view.dispatch(sheet.editor.state.tr.insertText("Tuđi tekst", 1));
    expect(originOfChange(control, sourceOfChange(control, NO_OBSERVATION))).toBe("unknown_input");
  });

  it("a sheet that is not writable takes nothing", async () => {
    const { session } = setup();
    await session.load();
    const sheet = sheetFor(session);
    sheet.editor.setEditable(false, false);
    expect(applyRestoredDocument(sheet.editor, VERSION_1)).toBe(false);
    const shown = tiptapToCanonical(sheet.editor.getJSON());
    expect(shown.ok && canonicalizeJcs(shown.doc)).toBe(canonicalizeJcs(CURRENT));
    expect(sheet.updates()).toBe(0);
  });
});

const SOURCE = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "book", title: "Ogledni izvor", year: 2020,
  authors: [{ kind: "person", family: "Prezime", given: "Ime" }], place: "Zagreb", publisher: "Nakladnik",
} as const;
const checkedV3 = validateVersionedDocument({
  schemaVersion: 3, sources: [SOURCE], nodes: [
    { type: "heading", id: A, level: 1, children: text("Ogledni naslov") },
    { type: "paragraph", id: C, children: [
      ...text("Raniji tekst"), { type: "citation", sourceId: SOURCE.id, locator: "str. 7" },
      { type: "footnote", text: "Ogledna bilješka." }, { type: "crossReference", targetId: A },
    ] },
  ],
});
if (!checkedV3.ok || checkedV3.doc.schemaVersion !== 3) throw new Error("v3 restore fixture is not canonical");
const V3 = checkedV3.doc;
const V4 = { ...FIXTURE_V4, sources: V3.sources, nodes: [...FIXTURE_V4.nodes, ...V3.nodes] } as CanonicalDocumentV4;
const struck = [{ type: "text", text: "Ogledna stavka", marks: ["strike"] }];
const V5 = { ...V4, schemaVersion: 5, nodes: [...V4.nodes,
  { type: "paragraph", id: "dddddddd-0000-4000-8000-00000000000d", children: struck, align: "center", indent: 5 },
  { type: "orderedItem", id: "eeeeeeee-0000-4000-8000-00000000000e", children: struck, level: 8 },
] } as unknown as CanonicalDocumentV5;
/** The editor's extensions, reader and writer of a version. */
const KIT = {
  3: { zero: REVISION_ZERO_V3_SHA256, extensions: () => createEditorExtensionsV3(), read: canonicalToTiptapV3, write: tiptapToCanonicalV3 },
  4: { zero: REVISION_ZERO_V4_SHA256, extensions: () => createEditorExtensionsV4(), read: canonicalToTiptapV4, write: tiptapToCanonicalV4 },
  5: { zero: REVISION_ZERO_V5_SHA256, extensions: () => createEditorExtensionsV5(), read: canonicalToTiptapV5, write: tiptapToCanonicalV5 },
};

describe("restoring the exact canonical version", () => {
  it.each([V3, V4, V5])("preserves every id, source, atom and cover of v$schemaVersion in a signed segment", async (restored) => {
    const version = restored.schemaVersion;
    const kit = KIT[version];
    const current = { ...restored, sources: [], nodes: [CURRENT.nodes[1]!] } as typeof restored;
    if (version !== 3) delete (current as CanonicalDocumentV4).cover;
    const work: OpenedWork = {
      ...workFor(CURRENT), document: jcsUtf8Bytes(current), documentHash: sha256(jcsUtf8Bytes(current)),
      schemaVersion: version, revisionZeroHash: kit.zero,
    };
    const journal = openJournal();
    const net = server();
    const session = new EvidenceSession({
      journal, documentId: DOC, open: async () => ({ status: "opened", work }), schemaVersion: version,
      replayer: () => createBrowserAcademicReplayer(version),
      createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
        journal: verified ? drainJournalFor(journal, verified) : journal,
        transport: createEvidenceTransport(net.fetchImpl, undefined, verified), verifyFor: evidenceVerifierFor(opened),
        now: () => 0, jitter: () => 0.5,
      }),
      network: { online: () => true, onOnline: () => () => undefined }, clock: () => 0,
      setTimer: () => ({}), clearTimer: () => undefined,
    });
    expect((await session.load()).kind).toBe("ready");
    const editor = new Editor({
      element: null, extensions: kit.extensions(), content: kit.read(current as never),
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editors.push(editor);
    const update = vi.fn(() => session.edit());
    editor.on("update", update);
    editor.on("transaction", ({ transaction, appendedTransactions }) => session.record([transaction, ...appendedTransactions]));
    const saveUncovered = vi.spyOn(journal, "saveUncovered");
    expect(restorableDocument(JSON.stringify(restored))).toEqual(restored);
    expect(applyRestoredDocument(editor, restored)).toBe(true);
    const candidate = kit.write(editor.getJSON());
    expect(candidate).toEqual({ ok: true, doc: restored });
    expect(update).toHaveBeenCalledTimes(1);
    if (!candidate.ok) throw new Error("not canonical");
    await session.propose(candidate.doc);
    await session.settled();
    expect(saveUncovered).not.toHaveBeenCalled();
    expect(net.calls).toHaveLength(1);
    const body = net.calls[0]!.body;
    expect(new TextDecoder().decode(decodeBase64(body.document)!)).toBe(canonicalizeJcs(restored));
    const segment = JSON.parse(new TextDecoder().decode(decodeBase64(body.segments[0]!)!));
    expect(segment.events.map((event: { source: string }) => event.source)).toEqual(["unattributed"]);
    expect(session.snapshot()).toMatchObject({ receiptVerified: true, state: "SYNCED", stopped: false, unconfirmed: false });
    expect(editor.can().undo()).toBe(true);
    expect(editor.commands.undo()).toBe(true);
    expect(kit.write(editor.getJSON())).toEqual({ ok: true, doc: current });
    expect(editor.commands.redo()).toBe(true);
    expect(kit.write(editor.getJSON())).toEqual({ ok: true, doc: restored });
  });

  it("rejects a different sheet schema or invalid canonical content before applying it", () => {
    const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), content: canonicalToTiptapV4(V4) });
    editors.push(editor);
    const before = editor.getJSON();
    const update = vi.fn();
    editor.on("update", update);
    expect(applyRestoredDocument(editor, VERSION_1)).toBe(false);
    expect(applyRestoredDocument(editor, V3)).toBe(false);
    expect(applyRestoredDocument(editor, V5)).toBe(false);
    const repeated = { ...V4, nodes: [V4.nodes[0]!, V4.nodes[0]!] };
    expect(applyRestoredDocument(editor, repeated)).toBe(false);
    expect(restorableDocument(JSON.stringify(repeated))).toBeNull();
    expect(editor.getJSON()).toEqual(before);
    expect(update).not.toHaveBeenCalled();
  });
});

// R19: a paragraph is deleted and saved, then put back with the same id. Both changes are signed segments, and
// replaying them shows the deletion and then the return, so the record never says the paragraph had stayed.
describe("one deleted paragraph comes back through the save path (R19)", () => {
  const E = "ffffffff-0000-4000-8000-00000000000f";
  /** The real editor, session, journal and drain over one document: a paragraph that stays and one that goes. */
  async function mounted(base: typeof V3 | typeof V4 | typeof V5) {
    const recordRestore = vi.fn(async (_from: number, _revision: number, _blockId?: string) => "recorded" as const);
    const version = base.schemaVersion;
    const kit = KIT[version];
    const current = { ...base, sources: [], nodes: [CURRENT.nodes[1]!, { type: "paragraph", id: E, children: text("Obrisani odlomak.") }] } as typeof base;
    if (version !== 3) delete (current as CanonicalDocumentV4).cover;
    const work: OpenedWork = {
      ...workFor(CURRENT), document: jcsUtf8Bytes(current), documentHash: sha256(jcsUtf8Bytes(current)),
      schemaVersion: version, revisionZeroHash: kit.zero,
    };
    const journal = openJournal();
    const net = server();
    const session = new EvidenceSession({
      journal, documentId: DOC, open: async () => ({ status: "opened", work }), schemaVersion: version,
      replayer: () => createBrowserAcademicReplayer(version),
      createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
        journal: verified ? drainJournalFor(journal, verified) : journal,
        transport: createEvidenceTransport(net.fetchImpl, undefined, verified), verifyFor: evidenceVerifierFor(opened),
        now: () => 0, jitter: () => 0.5,
      }),
      recordRestore,
      network: { online: () => true, onOnline: () => () => undefined }, clock: () => 0,
      setTimer: () => ({}), clearTimer: () => undefined,
    });
    await session.load();
    const editor = new Editor({ element: null, extensions: kit.extensions(), content: kit.read(current as never) });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editors.push(editor);
    const tracker = new OriginTracker();
    editor.on("update", () => session.edit());
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) tracker.apply(all, originOfChange(all, sourceOfChange(all, NO_OBSERVATION)), undoDepth(editor.state));
      session.record(all);
    });
    const written = () => {
      const result = kit.write(editor.getJSON());
      if (!result.ok) throw new Error("not canonical");
      return result.doc;
    };
    const save = async () => { await session.propose(written()); await session.settled(); };
    const saveUncovered = vi.spyOn(journal, "saveUncovered");
    const remove = async () => {
      const first = editor.state.doc.child(0).nodeSize;
      editor.view.dispatch(editor.state.tr.delete(first, editor.state.doc.content.size));
      await save();
    };
    return { version, current, net, session, editor, tracker, written, save, remove, saveUncovered, recordRestore };
  }

  it.each([V3, V4, V5])("is deleted, restored with its id and replayed as both, then undone in one step (v$schemaVersion)", async (base) => {
    const { version, current, net, session, editor, tracker, written, save, remove, saveUncovered, recordRestore } = await mounted(base);
    await remove();
    const without = written();
    expect(without.nodes.map((n) => n.id)).toEqual([B]);

    const origins = [{ blockId: E, start: 0, end: "Obrisani odlomak.".length, kind: "pasted_unknown" as const }];
    expect(insertParagraph(editor, { document: current, origins }, 1, E)).not.toBeNull();
    expect(written()).toEqual(current);
    expect(tracker.segmentsFor(new Map([[E, "Obrisani odlomak."]])).map((s) => [s.blockId, s.kind])).toEqual([[E, "pasted_unknown"]]);
    await save();

    expect(saveUncovered).not.toHaveBeenCalled();
    expect(net.calls).toHaveLength(2);
    expect(session.snapshot()).toMatchObject({ receiptVerified: true, state: "SYNCED", stopped: false, unconfirmed: false });
    const segments = net.calls.map((call) => JSON.parse(new TextDecoder().decode(decodeBase64(call.body.segments[0]!)!)));
    const afterDelete = await replayEvidenceSegmentsV2(current as never, [segments[0]], createBrowserAcademicReplayer(version));
    expect(afterDelete).toMatchObject({ ok: true, documentSha256: sha256(jcsUtf8Bytes(without)) });
    const afterReturn = await replayEvidenceSegmentsV2(current as never, segments, createBrowserAcademicReplayer(version));
    expect(afterReturn).toMatchObject({ ok: true, documentSha256: sha256(jcsUtf8Bytes(current)) });

    // R-205: the record is told, once the signed revision is there, which paragraph came back and from where.
    await vi.waitFor(() => expect(recordRestore.mock.calls).toEqual([[1, R0 + 2, E]]));

    expect(editor.commands.undo()).toBe(true);
    expect(written()).toEqual(without);
  });

  it("names only the revision of the paragraph itself when the student types right before and after it (R-205)", async () => {
    const { current, net, session, editor, save, remove, saveUncovered, recordRestore } = await mounted(V5);
    await remove();
    editor.view.dispatch(editor.state.tr.insertText("Prije. ", 1));
    expect(insertParagraph(editor, { document: current, origins: [] }, 1, E)).not.toBeNull();
    editor.view.dispatch(editor.state.tr.insertText("Poslije. ", 1));
    await save();
    await vi.waitFor(() => expect(recordRestore).toHaveBeenCalled());
    await session.settled();
    expect(saveUncovered).not.toHaveBeenCalled();
    const documents = net.calls.map((call) => new TextDecoder().decode(decodeBase64(call.body.document)!));
    expect(documents.map((document) => [document.includes(E), document.includes("Prije."), document.includes("Poslije.")]))
      .toEqual([[false, false, false], [false, true, false], [true, true, false], [true, true, true]]);
    expect(recordRestore.mock.calls).toEqual([[1, R0 + 3, E]]);
  });

  it("gives no label to the same paragraph brought back again by redo (R-205)", async () => {
    const { current, editor, save, remove, written, recordRestore } = await mounted(V5);
    await remove();
    expect(insertParagraph(editor, { document: current, origins: [] }, 1, E)).not.toBeNull();
    await save();
    await vi.waitFor(() => expect(recordRestore).toHaveBeenCalledTimes(1));
    expect(editor.commands.undo()).toBe(true);
    await save();
    expect(editor.commands.redo()).toBe(true);
    await save();
    expect(written()).toEqual(current);
    expect(recordRestore).toHaveBeenCalledTimes(1);
  });
});

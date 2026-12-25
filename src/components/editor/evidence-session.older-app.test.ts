// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import type { OpenedWork } from "@/client/evidence-ingest";
import { drainJournalFor } from "@/client/evidence-session-deps";
import type { CanonicalDocumentV4 } from "@/domain/document";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptapV4, createEditorExtensionsV4 } from "@/editor";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { AtomicDexieJournal as OlderJournal } from "../../../packages/editor-core/e2e/atomic-dexie-journal.version-6";
import { openTab, WorkServer, type Tab } from "@/lib/journal/unsent-test-kit";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { deps as idb, DOC, DOMAIN, journalKit, raw, server as commitRoute, trusted, UTC } from "@/lib/sync/evidence-test-kit";
import { REVISION_ZERO_V4_SHA256 } from "@/domain/document/revision-zero";

import { EvidenceSession } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";

/**
 * IP-5a, attacks 10, 23 and 24 (Ductus#2083, c.8053804397): the app of version 6 on a journal of version 7. The journal is
 * the exact file of main before IP-5, only its imports lead from e2e/ (its hash is checked below), and the session is
 * today's, which IP-5 does not change. Real recorder, editors and drain on fake-indexeddb; every id, key and text is invented.
 */
it("the older journal is the file of main before IP-5", () => {
  const file = readFileSync(new URL("../../../packages/editor-core/e2e/atomic-dexie-journal.version-6.ts", import.meta.url), "utf8");
  expect(createHash("sha256").update(file.replaceAll('from "../src/', 'from "../')).digest("hex")).toBe("9eead8569ac38d0db2484523f70200778c5d6238ba05923e3abd43861745d700");
});

const kit = journalKit("6");
const editors: Editor[] = [];
const tabs: Tab[] = [];
const older: OlderJournal[] = [];
afterEach(async () => {
  for (const editor of editors.splice(0)) editor.destroy();
  for (const tab of tabs.splice(0)) tab.crash();
  for (const journal of older.splice(0)) journal.close();
  await kit.cleanup();
});
const openNew = async (work: WorkServer, scope: string) => {
  const journal = kit.open(scope);
  const tab = await openTab(work, journal);
  tabs.push(tab);
  return { journal, tab };
};
const table = <T = Record<string, unknown>>(journal: AtomicDexieJournal, name: string) => raw(journal).table<T>(name).toArray();
const NEW_TABLES = ["unsentWorks", "unsentBases", "unsentShipments", "unsentChanges"];
const newRows = async (journal: AtomicDexieJournal) => Promise.all(NEW_TABLES.map((name) => table(journal, name)));

/** What the new app may leave behind: a change, a shipment on its way, or text that left the sheet. */
type Left = "change" | "shipment" | "returned";
async function left(kind: Left) {
  const scope = kit.nextScope();
  const work = new WorkServer(4);
  const { journal, tab } = await openNew(work, scope);
  if (kind === "returned") {
    const ivo = await openNew(work, kit.nextScope());
    ivo.tab.edit((tr) => tr.insertText("Prvi", 1).split(5).insertText("Drugi", 7));
    await ivo.tab.settle();
    await tab.settle();
    tab.type("neposlano ", 7);
    await tab.keep();
    ivo.tab.edit((tr) => tr.delete(6, tr.doc.content.size));
    await ivo.tab.settle();
    await tab.pull();
    await tab.keep(true);
  } else {
    tab.type("neposlano ");
    if (kind === "shipment") await tab.unsent.next();
    await tab.keep(true);
  }
  tab.crash();
  const rows = await newRows(journal);
  journal.close();
  return { scope, work, rows };
}

/** The older app opens the work with the network on, its author writes on, and everything it can do on its own is done. */
async function olderApp(scope: string, work: WorkServer) {
  const journal = new OlderJournal(scope, idb);
  older.push(journal);
  const asToday = journal as unknown as AtomicDexieJournal;
  const { opened } = await work.opening();
  const answer: OpenedWork = {
    ...opened, evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false, schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
  };
  const route = commitRoute(opened.currentRevision);
  let id = 0;
  const session = new EvidenceSession({
    journal: asToday, documentId: DOC, open: async () => ({ status: "opened", work: answer }), replayer: () => createBrowserAcademicReplayer(4),
    createRunner: (found, verified) => createDrainRunner<QueuedTransaction>({
      journal: verified ? drainJournalFor(asToday, verified) : asToday, transport: createEvidenceTransport(route.fetchImpl, undefined, verified), verifyFor: evidenceVerifierFor(found),
    }),
    network: { online: () => true, onOnline: () => () => {} }, now: () => new Date(UTC), schemaVersion: 4,
    newId: () => `aaaaaaaa-0000-4000-8000-${(id += 1).toString(16).padStart(12, "0")}`,
  });
  const loaded = await session.load();
  if (loaded.kind !== "ready") throw new Error(`load: ${loaded.kind}`);
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), content: canonicalToTiptapV4(loaded.document as CanonicalDocumentV4) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse(UTC);
  editor.on("transaction", ({ transaction, appendedTransactions }) => { session.record([transaction, ...appendedTransactions], undefined, (at += 100)); });
  const write = async (text: string) => {
    editor.view.dispatch(editor.state.tr.insertText(text, 1));
    session.edit();
    await session.propose(sheetCandidate(editor, 4)!.doc);
    await session.settled();
    for (let turn = 0; turn < 40 && session.snapshot().state === "SYNCING"; turn++) await new Promise((resolve) => setTimeout(resolve, 5));
  };
  return { journal, asToday, session, text: () => editor.state.doc.textContent, write };
}
const words = async (journal: AtomicDexieJournal) => (await journal.readReturned(DOC)).flatMap((copy) => copy.returned.map(({ text }) => text));

describe("10: the older app while something is unsent or not taken", () => {
  it.each(["change", "shipment", "returned"] as const)("%s: shows the text, never says it is saved, and refuses the sign-out and the submission; the new rows stay", async (kind) => {
    const { scope, work, rows } = await left(kind);
    const old = await olderApp(scope, work);
    if (kind === "returned") expect((await old.session.salvage())!.map(({ document }) => JSON.stringify(document))).toEqual([expect.stringContaining("neposlano ")]);
    else expect(old.text()).toBe("neposlano ");
    expect(old.session.snapshot()).toMatchObject({ stopped: true, unconfirmed: true });
    await old.write("stara ");
    expect(old.text()).toContain("stara ");
    expect((await table<{ state: string }>(old.asToday, "meta"))[0]!.state).not.toBe("SYNCED");
    expect(old.session.snapshot().state).not.toBe("SYNCED");
    expect(await OlderJournal.peekDocumentHold(scope, DOC, idb)).toBe(true);
    expect((await OlderJournal.peekLogoutHold(scope, idb)).kept).toBe(true);
    expect(await OlderJournal.peekDocumentIds(scope, idb)).toEqual([DOC]);
    await expect(old.journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    old.session.close();
    old.journal.close();
    expect(await newRows(kit.open(scope))).toEqual(rows);
  });

  it("control: without the cover the older app replaces the text, says it is saved, and its sign-out deletes everything", async () => {
    const { scope, work } = await left("change");
    const spoiled = kit.open(scope);
    const { evidenceStopped: _stop, ...meta } = (await table(spoiled, "meta"))[0]!;
    await raw(spoiled).table("meta").put(meta);
    spoiled.close();
    const old = await olderApp(scope, work);
    expect(old.text()).toBe("");
    await old.write("stara ");
    expect(old.session.snapshot().state).toBe("SYNCED");
    old.session.close();
    await old.journal.destroyForLogout();
    expect(await newRows(kit.open(scope))).toEqual([[], [], [], []]);
  });
});

describe("23: back on the new app", () => {
  it("the older app only opened the work: it goes on as if the tab had closed", async () => {
    const { scope, work } = await left("shipment");
    const old = await olderApp(scope, work);
    old.session.close();
    old.journal.close();
    const { journal, tab } = await openNew(work, scope);
    expect(tab.opened.since).toBe("same");
    await tab.settle();
    expect([await work.times("neposlano "), await words(journal)]).toEqual([1, []]);
  });

  it("it wrote on without evidence: that text is a copy, and what was unsent goes once", async () => {
    const { scope, work } = await left("change");
    const old = await olderApp(scope, work);
    await old.write("stara ");
    old.session.close();
    old.journal.close();
    const { journal, tab } = await openNew(work, scope);
    expect(tab.opened.since).toBe("wrote");
    expect((await table<{ document: unknown }>(journal, "salvage")).map(({ document }) => JSON.stringify(document))).toEqual([expect.stringContaining("stara ")]);
    await tab.settle();
    expect([await work.times("neposlano "), await work.times("stara ")]).toEqual([1, 0]);
    // The copy holds the sign-out until the author lets it go.
    await expect(journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
  });

  it("it took the server's version: nothing goes out by itself, and what was unsent is given back", async () => {
    const { scope, work } = await left("change");
    const ivo = await openNew(work, kit.nextScope());
    ivo.tab.type("Ivo ");
    await ivo.tab.settle();
    const old = await olderApp(scope, work);
    expect(await old.session.adoptServer(true)).toMatchObject({ kind: "adopted" });
    old.session.close();
    old.journal.close();
    const journal = kit.open(scope);
    expect(await journal.openUnsent(DOC, UTC)).toMatchObject({ since: "adopted", changes: [{ part: 0 }] });
    await journal.giveBackUnsent(DOC, UTC);
    const { tab } = await openNew(work, scope);
    expect([tab.text(), await words(journal), await work.times("neposlano ")]).toEqual(["Ivo ", ["neposlano "], 0]);
    expect((await AtomicDexieJournal.peekLogoutHold(scope, idb)).kept).toBe(true);
  });

  it("condition 7, it threw the record away after a submission: named, never empty or damaged, and the text is still offered", async () => {
    const { scope, work } = await left("change");
    const old = await olderApp(scope, work);
    old.session.close();
    await old.journal.discardAfterSubmission(DOC);
    old.journal.close();
    const journal = kit.open(scope);
    expect((await journal.openUnsent(DOC, UTC)).since).toBe("discarded");
    expect((await AtomicDexieJournal.peekLogoutHold(scope, idb)).kept).toBe(true);
    await journal.giveBackUnsent(DOC, UTC);
    expect(await words(journal)).toEqual(["neposlano "]);
  });

  it("condition 8: after it took the server's version and let its copy go, returned text still stands there as a copy and holds the sign-out", async () => {
    const { scope, work } = await left("returned");
    const old = await olderApp(scope, work);
    expect(await old.session.adoptServer(true)).toMatchObject({ kind: "adopted" });
    const copies = (await old.session.salvage())!;
    const own = copies.find((copy) => !JSON.stringify(copy.document).includes("neposlano "))!;
    await old.journal.releaseSalvage(DOC, own.id);
    expect((await old.session.salvage())!.map(({ document }) => JSON.stringify(document))).toEqual([expect.stringContaining("neposlano ")]);
    await expect(old.journal.destroyForLogout()).rejects.toMatchObject({ code: "unsynced_work" });
    old.session.close();
    old.journal.close();
    expect(await words(kit.open(scope))).toEqual(["neposlano "]);
  });
});

describe("24: an older tab is open while the journal is upgraded", () => {
  it("the new app goes on at once with all of it, and the older tab says its write failed instead of keeping it nowhere", async () => {
    const scope = kit.nextScope();
    const work = new WorkServer(4);
    const old = await olderApp(scope, work);
    await old.write("stara ");
    expect(raw(old.asToday).verno).toBe(6);
    const { journal, tab } = await openNew(work, scope);
    expect(raw(journal).verno).toBe(7);
    expect(JSON.stringify(await table(journal, "snapshots"))).toContain("stara ");
    tab.type("nova ");
    await tab.keep();
    await old.write("poslije ");
    expect(old.text()).toContain("poslije ");
    expect(old.session.snapshot()).toMatchObject({ unconfirmed: true });
    expect(old.session.snapshot().state).not.toBe("SYNCED");
    tab.crash();
    const again = await openNew(work, scope);
    expect(again.tab.text()).toContain("nova ");
    old.session.close();
  });
});

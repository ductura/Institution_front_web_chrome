// @vitest-environment node
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { OpenedWork, OpenOutcome } from "@/client/evidence-ingest";
import type { CanonicalDocument } from "@/domain/document";
import { REVISION_ZERO_JCS, REVISION_ZERO_SHA256 } from "@/domain/document/revision-zero";
import { createBrowserEditStepsV1Replayer } from "@/domain/forensics/replay/edit-steps-v1-browser-replayer";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptap, createEditorExtensions } from "@/editor";
import { CaptureError, EvidenceRecorder } from "@/editor/capture";
import type { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { conflict, DOC, DOMAIN, journalKit, json, PROFILE, server, sha256, trusted, type Answer } from "@/lib/sync/evidence-test-kit";

import { canonicalizeJcs } from "../../../packages/editor-core/src/document/forensics/jcs";
import { applyKeptDocument, documentText } from "./conflict-resolution";
import { EvidenceSession, type SheetDocument } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";

/**
 * OPORAVAK-SLANJA: the author chooses between the text of this device and the server's version. Real recorder,
 * journal (fake-indexeddb) and drain runner; only the network is a fake. Every id, key and text is invented.
 */

const { open: openJournal, cleanup } = journalKit("9");
const editors: Editor[] = [];
const sessions: EvidenceSession[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const session of sessions.splice(0)) session.close();
  for (const editor of editors.splice(0)) editor.destroy();
  await cleanup();
});

type Net = ReturnType<typeof server>;
type Sent = { clientTransactionId: string; baseRevision: number; segments: string[]; document: string; stepsNotReceived?: unknown; interruption?: unknown; resolution?: unknown };
const accept: Answer = (body, take) => take(body);
const refuse: Answer = () => json(422, { status: "invalid" });
const sent = (net: Net) => net.calls.map(({ text }) => JSON.parse(text) as Sent);
const bytes = (base64: string) => new Uint8Array(Buffer.from(base64, "base64"));
const eventsOf = (body: Sent) =>
  (JSON.parse(new TextDecoder().decode(bytes(body.segments[0]!))) as { events: { source: string; sequence: number }[] }).events;

const ZERO: OpenedWork = {
  documentId: DOC, evidenceProfileId: PROFILE, currentRevision: 0, documentHash: REVISION_ZERO_SHA256, headSegmentHash: null,
  lastSequenceTo: 0, document: new TextEncoder().encode(REVISION_ZERO_JCS), evidenceDomainId: DOMAIN, receiptKeys: [trusted.key], submitted: false,
};
/** The work as the server opens it once it holds `body` as `revision`. */
const holding = (body: Sent, revision: number): OpenedWork => {
  const document = bytes(body.document);
  return { ...ZERO, currentRevision: revision, document, documentHash: sha256(document),
    headSegmentHash: sha256(bytes(body.segments[0]!)), lastSequenceTo: eventsOf(body).at(-1)!.sequence };
};

let id = 0;
function sessionFor(journal: AtomicDexieJournal, net: Net, work: () => OpenedWork | null, online: () => boolean = () => true) {
  let clock = 0;
  const session = new EvidenceSession({
    journal, documentId: DOC, replayer: createBrowserEditStepsV1Replayer,
    open: async (): Promise<OpenOutcome> => {
      const now = work();
      return now ? { status: "opened", work: now } : { status: "unavailable" };
    },
    createRunner: (now) => createDrainRunner<QueuedTransaction>({
      journal, transport: createEvidenceTransport(net.fetchImpl), verifyFor: evidenceVerifierFor(now),
      now: () => (clock += 60_000), jitter: () => 0.5,
    }),
    network: { online, onOnline: () => () => {} },
    now: () => new Date("2026-11-23T12:00:00.000Z"),
    newId: () => `aaaaaaaa-0000-4000-8000-${(id += 1).toString(16).padStart(12, "0")}`,
  });
  sessions.push(session);
  return session;
}

/** Loads `session` as the sheet does, with the kept text applied when the journal holds one. */
async function sheet(session: EvidenceSession) {
  const result = await session.load();
  if (result.kind !== "ready") throw new Error(`load: ${result.kind}`);
  const editor = new Editor({ element: null, extensions: createEditorExtensions(), content: canonicalToTiptap(result.document as CanonicalDocument) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editors.push(editor);
  let at = Date.parse("2026-11-23T12:00:00.000Z");
  editor.on("transaction", ({ transaction, appendedTransactions }) => session.record([transaction, ...appendedTransactions], undefined, (at += 100)));
  const write = (text: string) => editor.view.dispatch(editor.state.tr.insertText(text, editor.state.doc.content.size - 1));
  const save = async () => {
    session.edit();
    await session.propose(sheetCandidate(editor, 1)!.doc);
    await session.settled();
    await new Promise((done) => setTimeout(done, 50));
  };
  return {
    write, save,
    type: async (text: string) => { write(text); await save(); },
    text: () => documentText(sheetCandidate(editor, 1)!.doc),
    document: () => sheetCandidate(editor, 1)!.doc,
    keep: () => {
      const kept = session.keptText();
      return kept !== null && session.keepLocal(kept.over, () => applyKeptDocument(editor, kept.document, 1), kept.stepsNotReceived, kept.interruption);
    },
  };
}

/** Revision 1 is on the server; two later changes are only on this device. */
async function refusedAfterOne(...later: Answer[]) {
  const journal = openJournal();
  const net = server(0, accept, refuse, ...later);
  const session = sessionFor(journal, net, () => ZERO);
  const page = await sheet(session);
  await page.type("Prvi dio.");
  await page.type(" Drugi dio.");
  await page.type(" Treći dio.");
  expect(net.calls).toHaveLength(2);
  const work = holding(sent(net)[0]!, 1);
  return { journal, net, session, page, work };
}

/** Revision 1 is on the server and the recorder has stopped; the later change is only on this device. */
async function stoppedAfterOne() {
  const journal = openJournal();
  const net = server(0);
  const session = sessionFor(journal, net, () => ZERO);
  const page = await sheet(session);
  await page.type("Prvi dio.");
  vi.spyOn(EvidenceRecorder.prototype, "record").mockImplementationOnce(() => { throw new CaptureError("unsupported_step"); });
  await page.type(" Drugi dio. Treći dio.");
  expect(net.calls).toHaveLength(1);
  return { journal, net, session, page, work: holding(sent(net)[0]!, 1) };
}

const ALL = "Prvi dio. Drugi dio. Treći dio.";

describe("OPORAVAK-SLANJA: when the choice is offered", () => {
  it("is not offered while changes go through, and is after a final refusal or a stop, also after a reload", async () => {
    const plain = sessionFor(openJournal(), server(0), () => ZERO);
    const page = await sheet(plain);
    await page.type("Prvi dio.");
    expect(plain.snapshot()).not.toHaveProperty("undelivered");
    plain.close();

    for (const start of [refusedAfterOne, stoppedAfterOne]) {
      const { journal, session, work } = await start();
      expect(session.snapshot().undelivered).toBe(true);
      session.close();
      const again = sessionFor(journal, server(1, refuse), () => work);
      expect((await again.load()).kind).toBe("ready");
      await vi.waitFor(() => expect(again.snapshot().undelivered).toBe(true));
      again.close();
      await cleanup();
    }
  });

  it("is not offered once the work is submitted", async () => {
    const { journal, session, work } = await refusedAfterOne();
    session.close();
    const again = sessionFor(journal, server(1, refuse), () => ({ ...work, submitted: true }));
    await again.load();
    expect(again.snapshot()).not.toHaveProperty("undelivered");
  });
});

it("OPORAVAK-SLANJA: a kept text a submitted work does not have is told with its copy, and only then", async () => {
  const { journal, session, work } = await refusedAfterOne();
  session.close();
  const choosing = sessionFor(journal, server(1, refuse), () => work);
  const { document } = await sheet(choosing);
  await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
  expect(await choosing.adoptServer(true, 1, document(), "undelivered")).toMatchObject({ kind: "adopted" });
  expect((await choosing.salvage())!.map((copy) => copy.unreceived)).toEqual([undefined]);
  choosing.close();
  const elsewhere = sessionFor(journal, server(1, refuse), () => ({ ...work, submitted: true }));
  await elsewhere.load();
  expect((await elsewhere.salvage())!.map((copy) => documentText(copy.unreceived as SheetDocument))).toEqual([ALL]);
});

it("OPORAVAK-SLANJA: the answer that the server has the kept text was lost: it is told unless the submitted document is that text", async () => {
  const { journal, session, work } = await refusedAfterOne();
  session.close();
  const choosing = sessionFor(journal, server(1, refuse), () => work);
  const page = await sheet(choosing);
  await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
  const kept = page.document();
  expect(await choosing.adoptServer(true, 1, kept, "undelivered")).toMatchObject({ kind: "adopted" });
  choosing.close();
  const told = async (submitted: unknown) => {
    const document = new TextEncoder().encode(canonicalizeJcs(submitted));
    const opened = sessionFor(journal, server(1, refuse), () => ({ ...work, currentRevision: 3, document, documentHash: sha256(document), submitted: true }));
    await opened.load();
    const copies = (await opened.salvage())!.map((copy) => copy.unreceived && documentText(copy.unreceived as SheetDocument));
    opened.close();
    return copies;
  };
  const renamed = (text: string) => ({ ...kept, nodes: kept.nodes.map((node, at) => ({ ...node, id: `dddddddd-dddd-4ddd-8ddd-00000000000${at}`, children: [{ type: "text", text, marks: [] }] })) });
  expect(await told(kept)).toEqual([undefined]);
  // The same text that came another way has other block ids.
  expect(await told(renamed(ALL))).toEqual([undefined]);
  expect(await told(renamed(`${ALL} Nastavak.`))).toEqual([ALL]);
});

it("OPORAVAK-SLANJA: once the author deletes the changes of a submitted work, the next opening tells only the chosen text", async () => {
  const { journal, session, work } = await refusedAfterOne();
  session.close();
  const choosing = sessionFor(journal, server(1, refuse), () => work);
  const page = await sheet(choosing);
  await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
  expect(await choosing.adoptServer(true, 1, page.document(), "undelivered")).toMatchObject({ kind: "adopted" });
  choosing.close();
  // The server never answers, so nothing written from here on is received.
  const silent: Net = { ...server(1), fetchImpl: () => new Promise<Response>(() => {}) };
  const writing = sessionFor(journal, silent, () => work);
  const sheetNow = await sheet(writing);
  sheetNow.keep();
  for (const words of ["", " Kasnije riječi."]) {
    if (words !== "") sheetNow.write(words);
    writing.edit();
    void writing.propose(sheetNow.document());
    await writing.locallySettled();
  }
  expect((await journal.readEvidence(DOC)).pending).toHaveLength(2);
  writing.close();
  const told = async () => {
    const opened = sessionFor(journal, server(1, refuse), () => ({ ...work, submitted: true }));
    await opened.load();
    const copies = (await opened.salvage())!.map((copy) => copy.unreceived && documentText(copy.unreceived as SheetDocument));
    opened.close();
    return copies;
  };
  expect(await told()).toEqual([`${ALL} Kasnije riječi.`]);
  await journal.discardAfterSubmission(DOC);
  expect(await told()).toEqual([ALL]);
});

describe.each([["the server refused a change for good", refusedAfterOne], ["the recorder stopped", stoppedAfterOne]] as const)(
  "OPORAVAK-SLANJA: %s", (_name, start) => {
    it("the server's version: writing goes on from it and the text of this device stays as a copy", async () => {
      const { journal, net, session, work } = await start();
      const before = net.calls.length;
      session.close();
      const choosing = sessionFor(journal, server(1, refuse), () => work);
      await choosing.load();
      await choosing.settled();
      await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
      expect(await choosing.adoptServer(true, 1, undefined, "undelivered")).toMatchObject({ kind: "adopted" });
      expect((await journal.readSalvage(DOC)).map((copy) => documentText(copy.document))).toEqual([ALL]);

      const next = sessionFor(journal, net, () => work);
      const page = await sheet(next);
      expect(page.text()).toBe("Prvi dio.");
      expect(next.keptText()).toBeNull();
      await page.type(" Nastavak.");
      expect(net.calls).toHaveLength(before + 1);
      expect(sent(net).at(-1)).not.toHaveProperty("stepsNotReceived");
      expect(next.snapshot()).toMatchObject({ state: "SYNCED", refused: false, stopped: false });
      expect(next.snapshot()).not.toHaveProperty("undelivered");
    });

    it("my text: one new version with the mark, only unattributed events, and later writing apart from it", async () => {
      const { journal, net, session, page, work } = await start();
      const before = net.calls.length;
      session.close();
      const choosing = sessionFor(journal, server(1, refuse), () => work);
      await choosing.load();
      await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
      expect(await choosing.adoptServer(true, 1, page.document(), "undelivered")).toMatchObject({ kind: "adopted" });
      expect(await journal.readKept(DOC)).toMatchObject({ revision: 1, stepsNotReceived: true });

      // The page is closed before the text is in the sheet: the next load still has the choice.
      const interrupted = sessionFor(journal, net, () => work);
      await interrupted.load();
      expect(interrupted.keptText()).toMatchObject({ stepsNotReceived: true });
      interrupted.close();
      expect(net.calls).toHaveLength(before);

      const next = sessionFor(journal, net, () => work);
      const sheetNow = await sheet(next);
      expect(sheetNow.keep()).toBe(true);
      sheetNow.write(" Nastavak.");
      await sheetNow.save();
      await vi.waitFor(() => expect(next.snapshot().state).toBe("SYNCED"));
      const [kept, later, ...rest] = sent(net).slice(before);
      expect(rest).toEqual([]);
      expect(kept).toMatchObject({ baseRevision: 1, stepsNotReceived: true });
      expect(new Set(eventsOf(kept!).map(({ source }) => source))).toEqual(new Set(["unattributed"]));
      expect(later).toMatchObject({ baseRevision: 2 });
      expect(later).not.toHaveProperty("stepsNotReceived");
      expect(sheetNow.text()).toBe(`${ALL} Nastavak.`);
      expect(await journal.readKept(DOC)).toBeNull();
      expect((await journal.readSalvage(DOC)).map((copy) => documentText(copy.document))).toEqual([ALL]);
      // The copy says that its text was kept, also once the device holds nothing more of the submitted work.
      await journal.discardAfterSubmission(DOC);
      const [copy] = await journal.readSalvage(DOC);
      expect(copy).toMatchObject({ kept: true });
      expect(copy).not.toHaveProperty("keep");
    });

    it("nothing changes without the confirmation, with another version than the one shown, or with no server", async () => {
      const { journal, session, page, work } = await start();
      session.close();
      let now: OpenedWork | null = work;
      const choosing = sessionFor(journal, server(1, refuse), () => now);
      await choosing.load();
      await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
      const before = await journal.readEvidence(DOC);
      expect((await choosing.adoptServer(false, 1, undefined, "undelivered")).kind).not.toBe("adopted");
      expect((await choosing.adoptServer(true, 2, page.document(), "undelivered")).kind).not.toBe("adopted");
      now = null;
      expect((await choosing.adoptServer(true, 1, page.document(), "undelivered")).kind).not.toBe("adopted");
      const after = await journal.readEvidence(DOC);
      expect(after.pending).toEqual(before.pending);
      expect(after.snapshot).toEqual(before.snapshot);
      expect(await journal.readSalvage(DOC)).toEqual([]);
      expect(await journal.readKept(DOC)).toBeNull();
    });

    it("two choices at once: one is taken, one copy is written", async () => {
      const { journal, session, page, work } = await start();
      session.close();
      const choosing = sessionFor(journal, server(1, refuse), () => work);
      await choosing.load();
      await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
      const results = await Promise.all([
        choosing.adoptServer(true, 1, page.document(), "undelivered"),
        choosing.adoptServer(true, 1, undefined, "undelivered"),
      ]);
      expect(results.map(({ kind }) => kind)).toEqual(["adopted", "unavailable"]);
      expect(await journal.readSalvage(DOC)).toHaveLength(1);
      expect(await journal.readKept(DOC)).toMatchObject({ stepsNotReceived: true });
    });
  },
);

describe("OPORAVAK-SLANJA: the commit of the kept text", () => {
  it("an unanswered send is repeated with the same key, bytes and mark", async () => {
    const { journal, session, page, work } = await refusedAfterOne();
    session.close();
    const choosing = sessionFor(journal, server(1, refuse), () => work);
    await choosing.load();
    await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
    await choosing.adoptServer(true, 1, page.document(), "undelivered");
    const net = server(1, () => new Error("offline"));
    const next = sessionFor(journal, net, () => work);
    const sheetNow = await sheet(next);
    sheetNow.keep();
    await sheetNow.save();
    next.close();
    const last = sessionFor(journal, net, () => work);
    await last.load();
    await vi.waitFor(async () => expect((await journal.readEvidence(DOC)).meta?.state).toBe("SYNCED"));
    expect((await journal.readEvidence(DOC)).pending).toEqual([]);
    expect(last.snapshot().unconfirmed).toBe(false);
    expect(net.calls).toHaveLength(2);
    expect(new Set(net.calls.map(({ text }) => text)).size).toBe(1);
    expect(sent(net)[0]!.stepsNotReceived).toBe(true);
  });

  it("a newer version of another device before the marked text is accepted: kept again, it still has the mark", async () => {
    const { journal, session, page, work } = await refusedAfterOne();
    session.close();
    const choosing = sessionFor(journal, server(1, refuse), () => work);
    await choosing.load();
    await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
    await choosing.adoptServer(true, 1, page.document(), "undelivered");

    const conflicting = server(1, () => conflict("stale_base", 2));
    const queued = sessionFor(journal, conflicting, () => work);
    const first = await sheet(queued);
    first.keep();
    await first.save();
    await vi.waitFor(() => expect(queued.snapshot().state).toBe("CONFLICT"));
    expect(sent(conflicting)).toMatchObject([{ stepsNotReceived: true }]);
    expect((await journal.readEvidence(DOC)).pending.map(({ tx }) => tx.stepsNotReceived)).toEqual([true]);

    // The other device's version, on top of the same revision.
    const other = server(1);
    const otherJournal = openJournal();
    const otherSession = sessionFor(otherJournal, other, () => work);
    const otherPage = await sheet(otherSession);
    await otherPage.type(" S drugog uređaja.");
    const newer = holding(sent(other)[0]!, 2);

    const deciding = sessionFor(journal, server(2), () => newer);
    await deciding.load();
    expect(await deciding.adoptServer(true, 2, first.document())).toMatchObject({ kind: "adopted" });
    expect(await journal.readKept(DOC)).toMatchObject({ revision: 2, stepsNotReceived: true });
    const net = server(2);
    const last = sessionFor(journal, net, () => newer);
    const lastPage = await sheet(last);
    expect(lastPage.keep()).toBe(true);
    await lastPage.save();
    await vi.waitFor(() => expect(last.snapshot().state).toBe("SYNCED"));
    expect(sent(net)).toHaveLength(1);
    expect(sent(net)[0]).toMatchObject({ baseRevision: 2, stepsNotReceived: true, resolution: { kind: "keep_local" } });
    expect(lastPage.text()).toBe(ALL);
  });
});

describe("OPORAVAK-SLANJA: words written just before the choice", () => {
  it.each([["the server refused a change for good", refusedAfterOne], ["the recorder stopped", stoppedAfterOne]] as const)(
    "%s: a text proposed while the server is asked is in the copy", async (_name, start) => {
      const { journal, session, page, work } = await start();
      session.close();
      let asked: (() => void) | null = null;
      const choosing = sessionFor(journal, server(1, refuse), () => { asked?.(); return work; });
      const sheetNow = await sheet(choosing);
      await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
      await choosing.settled();
      expect(sheetNow.text()).toBe(page.text());
      asked = () => {
        asked = null;
        sheetNow.write(" Zadnje riječi.");
        choosing.edit();
        void choosing.propose(sheetNow.document());
      };
      expect(await choosing.adoptServer(true, 1, undefined, "undelivered")).toMatchObject({ kind: "adopted" });
      expect((await journal.readSalvage(DOC)).map((copy) => documentText(copy.document))).toEqual([`${ALL} Zadnje riječi.`]);
      expect(documentText((await journal.readEvidence(DOC)).snapshot!.document)).toBe("Prvi dio.");
    });

  it.each([["the server refused a change for good", refusedAfterOne], ["the recorder stopped", stoppedAfterOne]] as const)(
    "%s: an edit not proposed yet makes the choice wait, and the next choice keeps it in the copy", async (_name, start) => {
      const { journal, session, work } = await start();
      session.close();
      const choosing = sessionFor(journal, server(1, refuse), () => work);
      const sheetNow = await sheet(choosing);
      await vi.waitFor(() => expect(choosing.snapshot().undelivered).toBe(true));
      await choosing.settled();
      sheetNow.write(" Zadnje riječi.");
      choosing.edit();
      expect(await choosing.adoptServer(true, 1, undefined, "undelivered")).toEqual({ kind: "refused", code: "pending_write" });
      expect(await journal.readSalvage(DOC)).toEqual([]);
      await choosing.propose(sheetNow.document());
      await choosing.settled();
      expect(await choosing.adoptServer(true, 1, undefined, "undelivered")).toMatchObject({ kind: "adopted" });
      expect((await journal.readSalvage(DOC)).map((copy) => documentText(copy.document))).toEqual([`${ALL} Zadnje riječi.`]);
    });
});

describe("R-143: the cause goes with the mark only when this device proves it", () => {
  const OFFLINE = { cause: "offline", statedBy: "client" };

  /** Revision 1 is on the server; `later` is written here, each part with or without a network; then another device makes revision 2. */
  async function conflictAfter(later: readonly (readonly [text: string, online: boolean])[], answer: Answer = () => conflict("stale_base", 2)) {
    const journal = openJournal();
    let online = true;
    // It takes the first part and never answers again.
    const first = server(0, accept, () => new Promise<Response>(() => {}));
    const session = sessionFor(journal, first, () => ZERO, () => online);
    const page = await sheet(session);
    await page.type("Prvi dio.");
    const work = holding(sent(first)[0]!, 1);
    for (const [text, network] of later) {
      online = network;
      page.write(text);
      session.edit();
      await session.propose(page.document());
    }
    session.close();

    const back = sessionFor(journal, server(1, answer), () => work);
    await back.load();
    await vi.waitFor(() => expect(back.snapshot().state).not.toBe("LOCAL_DURABLE"));
    await back.settled();
    back.close();

    const other = server(1);
    const otherPage = await sheet(sessionFor(openJournal(), other, () => work));
    await otherPage.type(" S drugog uređaja.");
    return { journal, page, work, newer: holding(sent(other)[0]!, 2) };
  }

  /** The author keeps the text of this device over `work`; what the next session sends. */
  async function keepOver(journal: AtomicDexieJournal, document: Parameters<EvidenceSession["adoptServer"]>[2], work: OpenedWork, ...answers: Answer[]) {
    const deciding = sessionFor(journal, server(work.currentRevision), () => work);
    await deciding.load();
    expect(await deciding.adoptServer(true, work.currentRevision, document)).toMatchObject({ kind: "adopted" });
    const kept = await journal.readKept(DOC);
    const net = server(work.currentRevision, ...answers);
    const session = sessionFor(journal, net, () => work);
    const page = await sheet(session);
    expect(page.keep()).toBe(true);
    await page.save();
    await vi.waitFor(() => expect(net.calls.length).toBeGreaterThan(0));
    return { kept, net, session, page };
  }

  it("everything left behind was queued without a network: the commit names it, and the next one does not", async () => {
    const { journal, page, newer } = await conflictAfter([[" Drugi dio.", false], [" Treći dio.", false]]);
    expect((await journal.readEvidence(DOC)).pending.map((row) => row.savedOffline)).toEqual([true, true]);
    const { kept, net, session, page: now } = await keepOver(journal, page.document(), newer);
    expect(kept).toMatchObject({ stepsNotReceived: true, interruption: "offline" });
    await vi.waitFor(() => expect(session.snapshot().state).toBe("SYNCED"));
    expect(sent(net)[0]).toMatchObject({ stepsNotReceived: true, interruption: OFFLINE, resolution: { kind: "keep_local" } });
    expect(eventsOf(sent(net)[0]!).every(({ source }) => source === "unattributed")).toBe(true);
    await now.type(" Nastavak.");
    await vi.waitFor(() => expect(net.calls).toHaveLength(2));
    expect(sent(net)[1]).not.toHaveProperty("interruption");
    expect(sent(net)[1]).not.toHaveProperty("stepsNotReceived");
  });

  it("one part was queued with a network: no cause and no new mark", async () => {
    const { journal, page, newer } = await conflictAfter([[" Drugi dio.", true], [" Treći dio.", false]]);
    const { kept, net } = await keepOver(journal, page.document(), newer);
    expect(kept).not.toHaveProperty("interruption");
    expect(sent(net)[0]).not.toHaveProperty("interruption");
    expect(sent(net)[0]).not.toHaveProperty("stepsNotReceived");
  });

  it("the server refused the text for good: the mark stays without a cause, though it was written without a network", async () => {
    const { journal, page, work } = await conflictAfter([[" Drugi dio.", false]], refuse);
    const deciding = sessionFor(journal, server(1, refuse), () => work);
    await deciding.load();
    await vi.waitFor(() => expect(deciding.snapshot().undelivered).toBe(true));
    await deciding.adoptServer(true, 1, page.document(), "undelivered");
    expect(await journal.readKept(DOC)).toMatchObject({ stepsNotReceived: true });
    expect(await journal.readKept(DOC)).not.toHaveProperty("interruption");
  });

  it("kept again over a newer version, and sent again after no answer, it still names the same cause", async () => {
    const { journal, page, newer } = await conflictAfter([[" Drugi dio.", false]]);
    const again = await keepOver(journal, page.document(), newer, () => conflict("stale_base", 3));
    await vi.waitFor(() => expect(again.session.snapshot().state).toBe("CONFLICT"));
    again.session.close();
    const third = server(2);
    const thirdPage = await sheet(sessionFor(openJournal(), third, () => newer));
    await thirdPage.type(" Još jednom.");
    const newest = holding(sent(third)[0]!, 3);
    const last = await keepOver(journal, again.page.document(), newest, () => new Error("lost"));
    last.session.close();
    const reloaded = sessionFor(journal, last.net, () => newest);
    await reloaded.load();
    await vi.waitFor(() => expect(last.net.calls).toHaveLength(2));
    expect(sent(last.net).map(({ interruption }) => interruption)).toEqual([OFFLINE, OFFLINE]);
    expect(new Set(last.net.calls.map(({ text }) => text)).size).toBe(1);
  });
});

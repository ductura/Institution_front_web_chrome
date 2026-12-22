// @vitest-environment node
// NF-S-OFFLINE-WEB-2: from a cold start without a network, the desk names the device's owner only while the
// session this browser recorded last has not ended, lists only the works that person opened here and whose
// document that person's own journal holds, and never another person's on the same browser. Invented people,
// works and sessions only.
import { afterEach, describe, expect, it, vi } from "vitest";

import { claimDevice } from "../../../../../../src/client/device-forget";
import type { OpenOutcome, OpenedWork } from "../../../../../../src/client/evidence-ingest";
import { endSessions, observeSession } from "../../../../../../src/client/session-marks";
import type { ScopeRead } from "../../../../../../src/components/editor/EditorPage.scope";
import { readWork, type WorkReaders } from "../../../../../../src/components/editor/EditorPageWork";
import { frameOf, rememberFrame, type OpenStore } from "../../../../../../src/components/editor/offline-open";
import { emptyDocument, type DocumentTransaction } from "../../../../../../packages/editor-core/src/document/document";
import { AtomicDexieJournal } from "../../../../../../packages/editor-core/src/journal/atomic-dexie-journal";
// The journals run on fake-indexeddb, through editor-core's own test kit (the app has no IndexedDB fake of its own).
import { deps as idb } from "../../../../../../packages/editor-core/src/sync/runner/evidence-test-kit";
import { offlineDeskWorks, offlineStartFor, offlineStartPerson, type StartDeps } from "./offline-desk";

const ANA = "a".repeat(64);
const BOR = "b".repeat(64);
const ANA_SESSION = { tag: "izmisljena-sesija-ana-01", at: 1_000 };
const BOR_SESSION = { tag: "izmisljena-sesija-bor-01", at: 2_000 };
const DOC_1 = "11111111-1111-4111-8111-1111111111aa";
const DOC_2 = "22222222-2222-4222-8222-2222222222bb";
const DOC_B = "33333333-3333-4333-8333-3333333333cc";
const WORK_1 = "zadatak-1";
const WORK_2 = "zadatak-2";
const WORK_B = "zadatak-b";

function memory(): OpenStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
}

const deps = (store: OpenStore, online = false): StartDeps => ({ store, jar: null, online: () => online });

const assignments = (id: string, title: string) => ({
  courses: [{ id: "kolegij-1", name: "Ogledni kolegij", assignments: [{ id, title, dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false }] }],
});
const work = (id: string) => ({ assignments: [{ assignmentId: id, workState: "in_progress" }] });

/** A person signs in here (the session route claims the device, the page observes the session) and opens a work online. */
async function opensOnline(store: OpenStore, scope: string, session: { tag: string; at: number }, id: string, documentId: string, title: string) {
  claimDevice(scope, store);
  observeSession(store, session.tag, session.at);
  const readers: WorkReaders = {
    readScope: vi.fn(async (): Promise<ScopeRead> => ({ kind: "scope", scope, session })),
    open: vi.fn(async (): Promise<OpenOutcome> => ({ status: "opened", work: { documentId, schemaVersion: 3 } as OpenedWork })),
  };
  const open = { store, jar: null, person: () => scope };
  expect(await readWork(id, readers, open)).toMatchObject({ kind: "ready", documentId });
  rememberFrame(id, frameOf(id, assignments(id, title), work(id)), open);
}

const holds = (...docs: string[]) => vi.fn(async () => docs);

describe("offlineStartPerson", () => {
  it("is the device's owner while the browser is offline and the last recorded session has not ended", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    expect(offlineStartPerson(deps(store))).toBe(ANA);
  });

  it("names nobody online, without storage, without an owner or a session, or once the session ended", async () => {
    const store = memory();
    expect(offlineStartPerson(deps(store))).toBeNull();
    claimDevice(ANA, store);
    // An owner mark alone (it outlives a sign-out for the person's notes) names nobody.
    expect(offlineStartPerson(deps(store))).toBeNull();
    observeSession(store, ANA_SESSION.tag, ANA_SESSION.at);
    expect(offlineStartPerson(deps(store, true))).toBeNull();
    expect(offlineStartPerson({ store: null, jar: null, online: () => false })).toBeNull();
    expect(offlineStartPerson(deps(store))).toBe(ANA);
    // A sign-out ends the session: nobody writes here offline any more.
    endSessions(store, [ANA_SESSION.tag]);
    expect(offlineStartPerson(deps(store))).toBeNull();
  });

  it("an ended session recorded only in the cookie names nobody either", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    const jar = { read: () => `ductus-ended-${ANA_SESSION.tag}=1`, write: () => undefined, secure: false };
    expect(offlineStartPerson({ store, jar, online: () => false })).toBeNull();
  });

  it("a mark that is not an opaque scope names nobody", () => {
    const store = memory();
    store.setItem("ductura.device-owner", "Ana Ogledna");
    observeSession(store, ANA_SESSION.tag, ANA_SESSION.at);
    expect(offlineStartPerson(deps(store))).toBeNull();
  });
});

describe("offlineStartFor", () => {
  it("the home routes open the desk, a work opened here opens its workspace, any other work is not available", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    for (const route of ["/", "/student/moji-zadaci", "/fakultet/ogledni/student/moji-zadaci"]) {
      expect(offlineStartFor(route, deps(store))).toEqual({ kind: "desk", person: ANA });
    }
    expect(offlineStartFor(`/student/radni-prostor/${WORK_1}`, deps(store))).toEqual({ kind: "work", person: ANA, assignmentId: WORK_1 });
    expect(offlineStartFor("/student/radni-prostor/nikad-otvoren", deps(store))).toEqual({ kind: "unavailable", person: ANA });
    expect(offlineStartFor("/student/radni-prostor/%E0%A4%A", deps(store))).toEqual({ kind: "unavailable", person: ANA });
  });

  it("a submission step says the network is needed, with the way back to the work only when it opens here", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    expect(offlineStartFor(`/student/radni-prostor/${WORK_1}/predaja/slanje`, deps(store)))
      .toEqual({ kind: "submit", person: ANA, assignmentId: WORK_1, openable: true });
    expect(offlineStartFor("/student/radni-prostor/drugi/predaja", deps(store)))
      .toEqual({ kind: "submit", person: ANA, assignmentId: "drugi", openable: false });
  });

  it("other pages, a browser online, or nobody to name keep the host's own screen", async () => {
    const store = memory();
    expect(offlineStartFor("/student/moji-zadaci", deps(store))).toBeNull();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    expect(offlineStartFor("/student/moji-kolegiji", deps(store))).toBeNull();
    expect(offlineStartFor("/nastavnik/moji-kolegiji", deps(store))).toBeNull();
    expect(offlineStartFor("/student/moji-zadaci", deps(store, true))).toBeNull();
  });

  it("a work another person opened earlier on this browser is not available to the next one", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Anin seminar");
    await opensOnline(store, BOR, BOR_SESSION, WORK_B, DOC_B, "Borov seminar");
    expect(offlineStartFor(`/student/radni-prostor/${WORK_1}`, deps(store))).toEqual({ kind: "unavailable", person: BOR });
    expect(offlineStartFor(`/student/radni-prostor/${WORK_B}`, deps(store))).toEqual({ kind: "work", person: BOR, assignmentId: WORK_B });
  });
});

describe("offlineDeskWorks", () => {
  it("lists the works opened here whose document the person's journal holds, sorted by title, with only the frame's fields", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Zadnji po abecedi");
    await opensOnline(store, ANA, ANA_SESSION, WORK_2, DOC_2, "Ogledni esej");
    const read = holds(DOC_1, DOC_2);
    expect(await offlineDeskWorks(ANA, deps(store), read)).toEqual([
      { assignmentId: WORK_2, title: "Ogledni esej", course: "Ogledni kolegij", dueAt: "2099-12-15T22:59:00.000Z" },
      { assignmentId: WORK_1, title: "Zadnji po abecedi", course: "Ogledni kolegij", dueAt: "2099-12-15T22:59:00.000Z" },
    ]);
    expect(read).toHaveBeenCalledWith(ANA);
  });

  it("a work whose document the journal no longer holds, or without a kept frame, is not offered", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    await opensOnline(store, ANA, ANA_SESSION, WORK_2, DOC_2, "Ogledni esej");
    store.removeItem(`ductura.editor.frame:${WORK_2}`);
    expect((await offlineDeskWorks(ANA, deps(store), holds(DOC_1, DOC_2))).map((w) => w.assignmentId)).toEqual([WORK_1]);
    expect(await offlineDeskWorks(ANA, deps(store), holds(DOC_2))).toEqual([]);
  });

  it("a journal that cannot be read, no storage or a person that is not a scope lists nothing", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    expect(await offlineDeskWorks(ANA, deps(store), vi.fn(async () => { throw new Error("nečitljivo"); }))).toEqual([]);
    expect(await offlineDeskWorks(ANA, { store: null, jar: null, online: () => false }, holds(DOC_1))).toEqual([]);
    expect(await offlineDeskWorks("Ana", deps(store), holds(DOC_1))).toEqual([]);
  });

  it("after a sign-out nothing is listed", async () => {
    const store = memory();
    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Ogledni seminar");
    endSessions(store, [ANA_SESSION.tag]);
    expect(await offlineDeskWorks(ANA, deps(store), holds(DOC_1))).toEqual([]);
  });
});

describe("another person on the same browser never sees the earlier person's journal", () => {
  const journals: AtomicDexieJournal[] = [];
  afterEach(async () => {
    for (const journal of journals.splice(0)) journal.close();
    for (const scope of [ANA, BOR]) {
      await new Promise<void>((resolve) => {
        const request = idb.indexedDB.deleteDatabase(`ductus-journal-v1-${scope}`);
        request.onsuccess = request.onerror = request.onblocked = () => resolve();
      });
    }
  });
  const tx = (id: string): DocumentTransaction => ({
    kind: "REPLACE_DOCUMENT", clientTransactionId: id, baseRevision: 0, createdAt: "2026-10-25T09:00:00.000Z",
    document: emptyDocument(() => "aaaaaaaa-0000-4000-8000-000000000001"),
  });

  it("each person's desk reads only that person's journal, so the earlier person's work is never listed", async () => {
    const store = memory();
    const ana = new AtomicDexieJournal(ANA, idb);
    const bor = new AtomicDexieJournal(BOR, idb);
    journals.push(ana, bor);
    await ana.saveLocal(DOC_1, tx("ana-1"), "2026-10-25T09:00:00.000Z", 0);
    await bor.saveLocal(DOC_B, tx("bor-1"), "2026-10-25T09:00:00.000Z", 0);
    const read = vi.fn((scope: string) => AtomicDexieJournal.peekDocumentIds(scope, idb));

    await opensOnline(store, ANA, ANA_SESSION, WORK_1, DOC_1, "Anin seminar");
    expect((await offlineDeskWorks(ANA, deps(store), read)).map((w) => w.title)).toEqual(["Anin seminar"]);

    // Bor signs in on the same browser and opens his own work; Ana's journal stays on the device.
    await opensOnline(store, BOR, BOR_SESSION, WORK_B, DOC_B, "Borov seminar");
    expect(offlineStartPerson(deps(store))).toBe(BOR);
    read.mockClear();
    expect((await offlineDeskWorks(BOR, deps(store), read)).map((w) => w.title)).toEqual(["Borov seminar"]);
    expect(read.mock.calls).toEqual([[BOR]]);
    // Even asked for Ana now, the device no longer opens her work: her remembered open was forgotten.
    expect(await offlineDeskWorks(ANA, deps(store), read)).toEqual([]);
    // Ana's journal itself stays on the device (only her sign-out or her own desk would read it).
    expect(await AtomicDexieJournal.peekDocumentIds(ANA, idb)).toEqual([DOC_1]);
  });
});

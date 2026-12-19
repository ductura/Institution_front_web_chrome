import { describe, expect, it, vi } from "vitest";

import { claimDevice, DEVICE_OWNER_KEY, forgetPersonOnDevice, isKept, isPersonalNote } from "@/client/device-forget";
import type { OpenOutcome, OpenedWork } from "@/client/evidence-ingest";
import { endAfterLogout, observeSession } from "@/client/session-marks";

import type { ScopeRead } from "./EditorPage.scope";
import { readWork, type WorkReaders } from "./EditorPageWork";
import {
  FRAME_KEY_PREFIX, frameOf, OPEN_KEY_PREFIX, noteConfirmedPerson, offlineDevicePerson, offlineFrame, offlineOpen, rememberFrame, type OfflineOpenDeps, type OpenStore,
} from "./offline-open";

// ED-OFFLINE-OTVORI: a work already opened here opens offline for the same person, never for
// another (WEB#1756), and nothing of it stays after a sign-out or a change of person.
// Invented people, works and sessions only.
const ANA = "a".repeat(64);
const BOR = "b".repeat(64);
const ANA_SESSION = { tag: "izmisljena-sesija-ana-01", at: 1_000 };
const BOR_SESSION = { tag: "izmisljena-sesija-bor-01", at: 2_000 };
const DOC = "11111111-1111-4111-8111-1111111111aa";
const WORK = "zadatak-a";
const KEY = `${OPEN_KEY_PREFIX}${WORK}`;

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

const online = (scope: string, session: { tag: string; at: number }): WorkReaders => ({
  readScope: vi.fn(async (): Promise<ScopeRead> => ({ kind: "scope", scope, session })),
  open: vi.fn(async (): Promise<OpenOutcome> => ({ status: "opened", work: { documentId: DOC, schemaVersion: 3 } as OpenedWork })),
});
const offline = (): WorkReaders => ({
  readScope: vi.fn(async (): Promise<ScopeRead> => ({ kind: "unavailable", offline: true })),
  open: vi.fn(async (): Promise<OpenOutcome> => ({ status: "unavailable", offline: true })),
});

/** Ana signs in here (the session route claims the device, the page observes her session) and opens the work online. */
async function anaOpensOnline(store: OpenStore): Promise<OfflineOpenDeps> {
  claimDevice(ANA, store);
  observeSession(store, ANA_SESSION.tag, ANA_SESSION.at);
  const deps: OfflineOpenDeps = { store, person: () => ANA, jar: null };
  expect(await readWork(WORK, online(ANA, ANA_SESSION), deps)).toMatchObject({ kind: "ready", documentId: DOC });
  return deps;
}

describe("ED-OFFLINE-OTVORI: the work opens offline only for its own person", () => {
  it("the person who opened it here opens it offline, under the same scope, session and schema version", async () => {
    const deps = await anaOpensOnline(memory());
    const r = offline();
    expect(await readWork(WORK, r, deps)).toEqual({ kind: "ready", documentId: DOC, scope: ANA, session: ANA_SESSION, schemaVersion: 3 });
    expect(r.open).not.toHaveBeenCalled();
  });

  it("a work never opened here stays closed offline", async () => {
    const deps = await anaOpensOnline(memory());
    expect(await readWork("zadatak-b", offline(), deps)).toEqual({ kind: "failed", failure: "offline" });
  });

  it("only a network failure opens it: a server fault, a sign-out and a missing scope stay closed", async () => {
    const deps = await anaOpensOnline(memory());
    for (const [scope, failure] of [
      [{ kind: "unavailable" }, "server"], [{ kind: "signedOut" }, "signedOut"], [{ kind: "noScope" }, "signedOut"],
    ] as const) {
      const r = { ...offline(), readScope: vi.fn(async (): Promise<ScopeRead> => scope) };
      expect(await readWork(WORK, r, deps)).toEqual({ kind: "failed", failure });
    }
  });

  it("another person of this browser sees nothing (the page confirmed Bor), and the entry is forgotten", async () => {
    const store = memory();
    await anaOpensOnline(store);
    // Ana closed the browser without signing out; Bor's shell confirmed Bor before the network went.
    expect(await readWork(WORK, offline(), { store, person: () => BOR, jar: null })).toEqual({ kind: "failed", failure: "offline" });
    expect(store.getItem(KEY)).toBeNull();
  });

  it("a page that never confirmed anyone opens nothing", async () => {
    const store = memory();
    await anaOpensOnline(store);
    expect(offlineOpen(WORK, { store, person: () => null, jar: null })).toBeNull();
  });

  it("another person's sign-in here ends Ana's session: the work stays closed even for a page that named Ana", async () => {
    const store = memory();
    await anaOpensOnline(store);
    claimDevice(BOR, store);
    observeSession(store, BOR_SESSION.tag, BOR_SESSION.at);
    expect(offlineOpen(WORK, { store, person: () => ANA, jar: null })).toBeNull();
    expect(store.getItem(KEY)).toBeNull();
  });

  it("an owner mark of another person keeps it closed", async () => {
    const store = memory();
    await anaOpensOnline(store);
    store.setItem(DEVICE_OWNER_KEY, BOR);
    expect(offlineOpen(WORK, { store, person: () => ANA, jar: null })).toBeNull();
  });

  it("a stored entry that is not one of ours opens nothing", () => {
    const store = memory();
    store.setItem(DEVICE_OWNER_KEY, ANA);
    for (const raw of ["{", "null", JSON.stringify({ scope: "ana@example.org", documentId: DOC, session: ANA_SESSION }),
      JSON.stringify({ scope: ANA, documentId: "", session: ANA_SESSION }), JSON.stringify({ scope: ANA, documentId: DOC })]) {
      store.setItem(KEY, raw);
      expect(offlineOpen(WORK, { store, person: () => ANA, jar: null })).toBeNull();
    }
  });
});

describe("ED-OFFLINE-OTVORI: nothing of a person stays", () => {
  it("the key is removed at sign-out: neither kept nor a personal note", () => {
    expect(isKept(KEY)).toBe(false);
    expect(isPersonalNote(KEY)).toBe(false);
  });

  it("after Ana's sign-out nothing of the work is left, and it does not open offline", async () => {
    const store = memory();
    const deps = await anaOpensOnline(store);
    endAfterLogout(store, ANA_SESSION.tag, null);
    forgetPersonOnDevice(store, null);
    expect(store.getItem(KEY)).toBeNull();
    expect(await readWork(WORK, offline(), deps)).toEqual({ kind: "failed", failure: "offline" });
  });

  it("an ended session alone keeps it closed and forgets it (a sign-out in another tab)", async () => {
    const store = memory();
    const deps = await anaOpensOnline(store);
    endAfterLogout(store, ANA_SESSION.tag, null);
    expect(await readWork(WORK, offline(), deps)).toEqual({ kind: "failed", failure: "offline" });
    expect(store.getItem(KEY)).toBeNull();
  });

  it("Bor's first online open forgets every work remembered for Ana", async () => {
    const store = memory();
    await anaOpensOnline(store);
    store.setItem(`${OPEN_KEY_PREFIX}zadatak-c`, store.getItem(KEY) ?? "");
    claimDevice(BOR, store);
    observeSession(store, BOR_SESSION.tag, BOR_SESSION.at);
    await readWork("zadatak-b", online(BOR, BOR_SESSION), { store, person: () => BOR, jar: null });
    const left: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(OPEN_KEY_PREFIX)) left.push(key);
    }
    expect(left).toEqual([`${OPEN_KEY_PREFIX}zadatak-b`]);
    expect(store.getItem(`${OPEN_KEY_PREFIX}zadatak-b`)).toContain(BOR);
  });
});

// The host page's frame of one work: only that course with only that row, and only that work row.
const COURSE = { id: "kolegij-1", name: "Ogledni kolegij", assignments: [{ id: WORK, title: "Ogledni rad" }, { id: "zadatak-b", title: "Drugi rad" }] };
const ASSIGNMENTS = { courses: [{ id: "kolegij-0", name: "Drugi kolegij", assignments: [] }, COURSE] };
const WORK_ROWS = { assignments: [{ assignmentId: "zadatak-b", workState: "draft" }, { assignmentId: WORK, workState: "draft" }] };
const FRAME_KEY = `${FRAME_KEY_PREFIX}${WORK}`;

describe("ED-OFFLINE-OTVORI: the host frame opens offline only with the work, for its own person", () => {
  it("keeps only this work's course row and work row, never another work", () => {
    expect(frameOf(WORK, ASSIGNMENTS, WORK_ROWS)).toEqual({
      assignments: { courses: [{ ...COURSE, assignments: [{ id: WORK, title: "Ogledni rad" }] }] },
      work: { assignments: [{ assignmentId: WORK, workState: "draft" }] },
    });
    expect(frameOf("zadatak-x", ASSIGNMENTS, WORK_ROWS)).toBeNull();
    expect(frameOf(WORK, ASSIGNMENTS, { assignments: [] })).toBeNull();
    expect(frameOf(WORK, null, WORK_ROWS)).toBeNull();
  });

  it("keeps only the fields the page reads: a description, a note or a grade the server adds is never stored", () => {
    const course = { ...COURSE, teacherNote: "ogledna napomena", assignments: [{ id: WORK, title: "Ogledni rad", description: "ogledni opis", rubric: { points: 10 } }] };
    const rows = { assignments: [{ assignmentId: WORK, workState: "draft", grade: "ogledna ocjena" }] };
    expect(frameOf(WORK, { courses: [course] }, rows)).toEqual({
      assignments: { courses: [{ id: "kolegij-1", name: "Ogledni kolegij", assignments: [{ id: WORK, title: "Ogledni rad" }] }] },
      work: { assignments: [{ assignmentId: WORK, workState: "draft" }] },
    });
  });

  it("the person who opened the work here gets the frame offline", async () => {
    const deps = await anaOpensOnline(memory());
    rememberFrame(WORK, frameOf(WORK, ASSIGNMENTS, WORK_ROWS), deps);
    expect(offlineFrame(WORK, deps)).toEqual(frameOf(WORK, ASSIGNMENTS, WORK_ROWS));
  });

  it("a page that confirmed nobody keeps no frame", () => {
    const store = memory();
    rememberFrame(WORK, frameOf(WORK, ASSIGNMENTS, WORK_ROWS), { store, person: () => null, jar: null });
    expect(store.getItem(FRAME_KEY)).toBeNull();
  });

  it("a frame without its remembered work opens nothing and is forgotten", () => {
    const store = memory();
    claimDevice(ANA, store);
    const deps: OfflineOpenDeps = { store, person: () => ANA, jar: null };
    rememberFrame(WORK, frameOf(WORK, ASSIGNMENTS, WORK_ROWS), deps);
    expect(offlineFrame(WORK, deps)).toBeNull();
    expect(store.getItem(FRAME_KEY)).toBeNull();
  });

  it("Bor on Ana's browser gets no frame of Ana's, and both her entries are forgotten", async () => {
    const store = memory();
    const deps = await anaOpensOnline(store);
    rememberFrame(WORK, frameOf(WORK, ASSIGNMENTS, WORK_ROWS), deps);
    expect(offlineFrame(WORK, { store, person: () => BOR, jar: null })).toBeNull();
    expect(store.getItem(FRAME_KEY)).toBeNull();
    expect(store.getItem(KEY)).toBeNull();
  });

  it("a frame written for another scope than its work opens nothing", async () => {
    const store = memory();
    const deps = await anaOpensOnline(store);
    rememberFrame(WORK, frameOf(WORK, ASSIGNMENTS, WORK_ROWS), { store, person: () => BOR, jar: null });
    expect(offlineFrame(WORK, deps)).toBeNull();
    expect(store.getItem(FRAME_KEY)).toBeNull();
  });

  it("a stored frame that is not one of ours opens nothing", async () => {
    const store = memory();
    const deps = await anaOpensOnline(store);
    for (const raw of ["{", "null", JSON.stringify({ scope: ANA }), JSON.stringify({ scope: ANA, frame: { assignments: ASSIGNMENTS, work: { assignments: [] } } })]) {
      store.setItem(FRAME_KEY, raw);
      expect(offlineFrame(WORK, deps)).toBeNull();
      expect(store.getItem(FRAME_KEY)).toBeNull();
    }
  });

  it("the frame key is removed at sign-out, and Bor's online open forgets Ana's frames", async () => {
    expect(isKept(FRAME_KEY)).toBe(false);
    expect(isPersonalNote(FRAME_KEY)).toBe(false);
    const store = memory();
    const deps = await anaOpensOnline(store);
    rememberFrame(WORK, frameOf(WORK, ASSIGNMENTS, WORK_ROWS), deps);
    forgetPersonOnDevice(store, null);
    expect(store.getItem(FRAME_KEY)).toBeNull();

    const again = await anaOpensOnline(store);
    rememberFrame(WORK, frameOf(WORK, ASSIGNMENTS, WORK_ROWS), again);
    claimDevice(BOR, store);
    observeSession(store, BOR_SESSION.tag, BOR_SESSION.at);
    await readWork("zadatak-b", online(BOR, BOR_SESSION), { store, person: () => BOR, jar: null });
    expect(store.getItem(FRAME_KEY)).toBeNull();
  });
});

// NF-S-OFFLINE-WEB-2: a cold start without a network confirms nobody (the session read cannot answer). The work
// then opens for the person this browser's owner mark names, only offline and only while that session has not ended.
describe("NF-S-OFFLINE-WEB-2: the person of a page started without a network", () => {
  const coldStart = (store: OpenStore, isOnline = false): OfflineOpenDeps =>
    ({ store, person: () => offlineDevicePerson(store, null, isOnline), jar: null });

  /** Ana opens the work online; the shell's session read confirmed her. */
  async function anaConfirmedOnline(store: OpenStore) {
    await anaOpensOnline(store);
    noteConfirmedPerson(store, ANA);
  }

  it("offline, the browser's owner opens the work she opened here; online the page must confirm her", async () => {
    const store = memory();
    await anaConfirmedOnline(store);
    expect(offlineDevicePerson(store, null, false)).toBe(ANA);
    expect(await readWork(WORK, offline(), coldStart(store))).toMatchObject({ kind: "ready", documentId: DOC, scope: ANA });
    expect(offlineDevicePerson(store, null, true)).toBeNull();
    expect(offlineOpen(WORK, coldStart(store, true))).toBeNull();
  });

  it("after a sign-out nobody is named and nothing opens", async () => {
    const store = memory();
    await anaConfirmedOnline(store);
    endAfterLogout(store, ANA_SESSION.tag);
    forgetPersonOnDevice(store, null);
    expect(offlineDevicePerson(store, null, false)).toBeNull();
    expect(await readWork(WORK, offline(), coldStart(store))).toEqual({ kind: "failed", failure: "offline" });
  });

  it("an ended session names nobody even while the owner mark stays", async () => {
    const store = memory();
    await anaConfirmedOnline(store);
    endAfterLogout(store, ANA_SESSION.tag);
    expect(store.getItem(DEVICE_OWNER_KEY)).toBe(ANA);
    expect(offlineDevicePerson(store, null, false)).toBeNull();
  });

  it("after Bor signs in here, a cold start names Bor and Ana's work stays closed", async () => {
    const store = memory();
    await anaConfirmedOnline(store);
    claimDevice(BOR, store);
    observeSession(store, BOR_SESSION.tag, BOR_SESSION.at);
    await readWork("zadatak-b", online(BOR, BOR_SESSION), { store, person: () => BOR, jar: null });
    noteConfirmedPerson(store, BOR);
    expect(offlineDevicePerson(store, null, false)).toBe(BOR);
    expect(await readWork(WORK, offline(), coldStart(store))).toEqual({ kind: "failed", failure: "offline" });
    expect(await readWork("zadatak-b", offline(), coldStart(store))).toMatchObject({ kind: "ready", scope: BOR });
  });

  it("Bor signed in here and read only the home: the owner mark still names Ana, so nobody is named", async () => {
    const store = memory();
    await anaConfirmedOnline(store);
    // The shell's session read confirmed Bor; nothing opened a work, so the owner mark and the session stay Ana's.
    noteConfirmedPerson(store, BOR);
    expect(store.getItem(DEVICE_OWNER_KEY)).toBe(ANA);
    expect(offlineDevicePerson(store, null, false)).toBeNull();
    expect(await readWork(WORK, offline(), coldStart(store))).toEqual({ kind: "failed", failure: "offline" });
    // A session read without a person forgets the record too.
    noteConfirmedPerson(store, ANA);
    noteConfirmedPerson(store, null);
    expect(offlineDevicePerson(store, null, false)).toBeNull();
  });

  it("a mark that is not a scope, no mark, no recorded session and no storage name nobody", () => {
    const store = memory();
    claimDevice(ANA, store);
    noteConfirmedPerson(store, ANA);
    // Ana signed in, but no work was ever opened here: no session was recorded.
    expect(offlineDevicePerson(store, null, false)).toBeNull();
    store.removeItem(DEVICE_OWNER_KEY);
    observeSession(store, ANA_SESSION.tag, ANA_SESSION.at);
    expect(offlineDevicePerson(store, null, false)).toBeNull();
    store.setItem(DEVICE_OWNER_KEY, "ana");
    expect(offlineDevicePerson(store, null, false)).toBeNull();
    expect(offlineDevicePerson(null, null, false)).toBeNull();
  });
});

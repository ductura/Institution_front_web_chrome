// NF-S-OFFLINE-WEB-2: the desk without a network offers only works this person opened on this device, whose text is
// in that person's own journal; another person of the same browser sees none of them. Invented people and works only.
import { describe, expect, it, vi } from "vitest";

import { claimDevice, forgetPersonOnDevice } from "../../../../../../src/client/device-forget.ts";
import { endAfterLogout, observeSession } from "../../../../../../src/client/session-marks.ts";
import {
  FRAME_KEY_PREFIX, noteConfirmedPerson, OPEN_KEY_PREFIX, offlineDevicePerson, rememberFrame, rememberOpen, type OfflineOpenDeps, type OpenStore,
} from "../../../../../../src/components/editor/offline-open.ts";
import { readOfflineDesk, type OfflineDeskDeps } from "./offline-desk";

const ANA = "a".repeat(64);
const BOR = "b".repeat(64);
const ANA_SESSION = { tag: "izmisljena-sesija-ana-01", at: 1_000 };
const BOR_SESSION = { tag: "izmisljena-sesija-bor-01", at: 2_000 };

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

/** A person signs in here and opens a work online: the work, its frame and the session are remembered. */
function opens(store: OpenStore, scope: string, session: { tag: string; at: number }, id: string, title: string, documentId: string) {
  claimDevice(scope, store);
  noteConfirmedPerson(store, scope);
  observeSession(store, session.tag, session.at);
  rememberOpen(id, { scope, documentId, session }, store);
  rememberFrame(id, {
    assignments: { courses: [{ id: "kolegij-1", name: "Ogledni kolegij", assignments: [{ id, title }] }] },
    work: { assignments: [{ assignmentId: id, workState: "in_progress" }] },
  }, { store, person: () => scope, jar: null });
}

/** A cold start without a network: nobody confirmed, the browser's owner is the person. */
function coldStart(store: OpenStore, journals: Record<string, readonly string[]>): OfflineDeskDeps & { peek: ReturnType<typeof vi.fn> } {
  const offline: OfflineOpenDeps = { store, person: () => offlineDevicePerson(store, null, false), jar: null };
  return { offline, peek: vi.fn(async (scope: string) => journals[scope] ?? []) };
}

describe("NF-S-OFFLINE-WEB-2: the desk without a network", () => {
  it("offers the works this person opened here whose text is in her journal, by title, with their course", async () => {
    const store = memory();
    opens(store, ANA, ANA_SESSION, "zadatak-b", "Ogledni seminar o rijekama", "dokument-b");
    opens(store, ANA, ANA_SESSION, "zadatak-a", "Ogledni esej o gradovima", "dokument-a");
    const deps = coldStart(store, { [ANA]: ["dokument-a", "dokument-b"] });
    expect(await readOfflineDesk(deps)).toEqual({ kind: "works", works: [
      { assignmentId: "zadatak-a", title: "Ogledni esej o gradovima", course: "Ogledni kolegij" },
      { assignmentId: "zadatak-b", title: "Ogledni seminar o rijekama", course: "Ogledni kolegij" },
    ] });
    // Only her own journal is read.
    expect(deps.peek.mock.calls).toEqual([[ANA]]);
  });

  it("a work whose text is not in her journal on this device is not offered", async () => {
    const store = memory();
    opens(store, ANA, ANA_SESSION, "zadatak-a", "Ogledni esej o gradovima", "dokument-a");
    expect(await readOfflineDesk(coldStart(store, { [ANA]: [] }))).toEqual({ kind: "works", works: [] });
    // A document of the journal that was never opened as a work here is not a work to offer either.
    expect(await readOfflineDesk(coldStart(store, { [ANA]: ["dokument-z"] }))).toEqual({ kind: "works", works: [] });
  });

  it("another person of the same browser sees none of Ana's works, and Ana's journal is never read", async () => {
    const store = memory();
    opens(store, ANA, ANA_SESSION, "zadatak-a", "Ogledni esej o gradovima", "dokument-a");
    opens(store, BOR, BOR_SESSION, "zadatak-c", "Ogledni prikaz knjige", "dokument-c");
    const deps = coldStart(store, { [ANA]: ["dokument-a"], [BOR]: ["dokument-c"] });
    expect(await readOfflineDesk(deps)).toEqual({ kind: "works", works: [
      { assignmentId: "zadatak-c", title: "Ogledni prikaz knjige", course: "Ogledni kolegij" },
    ] });
    expect(deps.peek.mock.calls).toEqual([[BOR]]);
    expect(store.getItem(`${OPEN_KEY_PREFIX}zadatak-a`)).toBeNull();
  });

  it("a page that confirmed Bor never offers Ana's works, even with Ana's mark on the browser", async () => {
    const store = memory();
    opens(store, ANA, ANA_SESSION, "zadatak-a", "Ogledni esej o gradovima", "dokument-a");
    const deps = { offline: { store, person: () => BOR, jar: null }, peek: vi.fn(async () => ["dokument-a"]) };
    expect(await readOfflineDesk(deps)).toEqual({ kind: "works", works: [] });
    // Ana's entry fails its gate for Bor's page and is forgotten.
    expect(store.getItem(`${OPEN_KEY_PREFIX}zadatak-a`)).toBeNull();
  });

  it("after a sign-out nobody may open anything and no journal is read", async () => {
    const store = memory();
    opens(store, ANA, ANA_SESSION, "zadatak-a", "Ogledni esej o gradovima", "dokument-a");
    endAfterLogout(store, ANA_SESSION.tag, null);
    forgetPersonOnDevice(store, null);
    const deps = coldStart(store, { [ANA]: ["dokument-a"] });
    expect(await readOfflineDesk(deps)).toEqual({ kind: "nobody" });
    expect(deps.peek).not.toHaveBeenCalled();
  });

  it("a journal that cannot be read says so, never that nothing is here", async () => {
    const store = memory();
    opens(store, ANA, ANA_SESSION, "zadatak-a", "Ogledni esej o gradovima", "dokument-a");
    const deps = { ...coldStart(store, {}), peek: vi.fn(async () => { throw new Error("IndexedDB odbijen"); }) };
    expect(await readOfflineDesk(deps)).toEqual({ kind: "unreadable" });
  });

  it("a work without a kept frame (no title) is not offered: its page could not open offline", async () => {
    const store = memory();
    opens(store, ANA, ANA_SESSION, "zadatak-a", "Ogledni esej o gradovima", "dokument-a");
    store.removeItem(`${FRAME_KEY_PREFIX}zadatak-a`);
    opens(store, ANA, ANA_SESSION, "zadatak-b", "   ", "dokument-b");
    expect(await readOfflineDesk(coldStart(store, { [ANA]: ["dokument-a", "dokument-b"] }))).toEqual({ kind: "works", works: [] });
  });

  it("no storage offers nothing", async () => {
    const deps = { offline: { store: null, person: () => ANA, jar: null }, peek: vi.fn(async () => ["dokument-a"]) };
    expect(await readOfflineDesk(deps)).toEqual({ kind: "works", works: [] });
  });
});

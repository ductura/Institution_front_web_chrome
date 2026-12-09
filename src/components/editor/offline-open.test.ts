import { describe, expect, it, vi } from "vitest";

import { claimDevice, DEVICE_OWNER_KEY, forgetPersonOnDevice, isKept, isPersonalNote } from "@/client/device-forget";
import type { OpenOutcome, OpenedWork } from "@/client/evidence-ingest";
import { endAfterLogout, observeSession } from "@/client/session-marks";

import type { ScopeRead } from "./EditorPage.scope";
import { readWork, type WorkReaders } from "./EditorPageWork";
import { OPEN_KEY_PREFIX, offlineOpen, type OfflineOpenDeps, type OpenStore } from "./offline-open";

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

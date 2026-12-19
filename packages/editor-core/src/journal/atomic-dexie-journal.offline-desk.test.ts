// @vitest-environment node
/**
 * NF-S-OFFLINE-WEB-2: `peekDocuments` names the documents whose text one
 * principal's journal holds on this device, for the student's desk without a
 * network. It reads only that principal's database, never creates one,
 * writes nothing, takes no lock, and offers nothing while a sign-out fences
 * the journal. All data is synthetic.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { emptyDocument, type DocumentTransaction } from "../document/document";
import { AtomicDexieJournal, JournalError } from "./atomic-dexie-journal";

const DOC = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const UTC = "2026-10-25T09:00:00.000Z";
const idb = { indexedDB, IDBKeyRange };
let serial = 0x8800;
const opened: AtomicDexieJournal[] = [];
const scopes: string[] = [];

function newScope(): string {
  serial += 1;
  const scope = serial.toString(16).padStart(64, "0");
  scopes.push(scope);
  return scope;
}
const dbName = (scope: string) => `ductus-journal-v1-${scope}`;
function open(scope: string): AtomicDexieJournal {
  const journal = new AtomicDexieJournal(scope, idb);
  opened.push(journal);
  return journal;
}
function tx(id: string): DocumentTransaction {
  return {
    kind: "REPLACE_DOCUMENT", clientTransactionId: id, baseRevision: 0, createdAt: UTC,
    document: emptyDocument(() => "aaaaaaaa-0000-4000-8000-000000000001"),
  };
}
const raw = (journal: AtomicDexieJournal) => (journal as unknown as { db: Dexie }).db;
const exists = async (scope: string) => (await indexedDB.databases()).some((entry) => entry.name === dbName(scope));
const peek = (scope: string) => AtomicDexieJournal.peekDocuments(scope, idb);

async function dump(scope: string): Promise<unknown> {
  const db = new Dexie(dbName(scope), idb);
  await db.open();
  try {
    const out: Record<string, unknown> = {};
    for (const table of db.tables) out[table.name] = await table.toArray();
    return out;
  } finally {
    db.close();
  }
}

afterEach(async () => {
  vi.unstubAllGlobals();
  for (const journal of opened.splice(0)) journal.close();
  for (const scope of new Set(scopes.splice(0))) await new Dexie(dbName(scope), idb).delete();
});

describe("peekDocuments", () => {
  it("names nothing where no journal exists, and does not create one", async () => {
    const scope = newScope();
    expect(await peek(scope)).toEqual([]);
    expect(await exists(scope)).toBe(false);
  });

  it("names every document whose text is on the device, once each, and writes nothing", async () => {
    const scope = newScope();
    const journal = open(scope);
    await journal.saveLocal(OTHER, tx("other"), UTC, 0);
    await journal.saveLocal(DOC, tx("first"), UTC, 0);
    await journal.saveLocal(DOC, tx("second"), UTC, 1);
    const before = await dump(scope);
    const request = vi.fn();
    vi.stubGlobal("navigator", { locks: { request } });
    expect(await peek(scope)).toEqual([DOC, OTHER]);
    expect(await dump(scope)).toEqual(before);
    expect(request).not.toHaveBeenCalled();
  });

  it("an opened journal without any text names nothing", async () => {
    const scope = newScope();
    await open(scope).hasPendingLogout();
    expect(await peek(scope)).toEqual([]);
  });

  it("reads only its own scope: another person's journal on the same browser is never named", async () => {
    const mine = newScope();
    const theirs = newScope();
    await open(theirs).saveLocal(OTHER, tx("theirs"), UTC, 0);
    await open(mine).saveLocal(DOC, tx("mine"), UTC, 0);
    expect(await peek(mine)).toEqual([DOC]);
    expect(await peek(theirs)).toEqual([OTHER]);
    // A person who never wrote here has no journal, and the read does not make one.
    const third = newScope();
    expect(await peek(third)).toEqual([]);
    expect(await exists(third)).toBe(false);
  });

  it("a journal a sign-out has fenced offers nothing", async () => {
    const scope = newScope();
    const journal = open(scope);
    await journal.saveLocal(DOC, tx("first"), UTC, 0);
    await raw(journal).table("control").put({ key: "logout", state: "closing" });
    expect(await peek(scope)).toEqual([]);
  });

  it("a journal deleted by a sign-out offers nothing", async () => {
    const scope = newScope();
    const journal = open(scope);
    await journal.saveLocal(DOC, tx("first"), UTC, 0);
    // As the server had confirmed it: a sign-out deletes only a journal that owes nothing.
    await raw(journal).table("pending").where("documentId").equals(DOC).delete();
    await raw(journal).table("meta").update(DOC, { state: "SYNCED" });
    await journal.destroyForLogout();
    expect(await peek(scope)).toEqual([]);
    expect(await exists(scope)).toBe(false);
  });

  it("reads a version 1 journal without upgrading it", async () => {
    const scope = newScope();
    const legacy = new Dexie(dbName(scope), idb);
    legacy.version(1).stores({ snapshots: "documentId", pending: "[documentId+localSeq],documentId", meta: "documentId" });
    await legacy.table("snapshots").put({ documentId: DOC, revision: 0, document: tx("first").document, savedAt: UTC });
    const version = legacy.verno;
    legacy.close();
    expect(await peek(scope)).toEqual([DOC]);
    const after = new Dexie(dbName(scope), idb);
    await after.open();
    expect(after.verno).toBe(version);
    after.close();
  });

  it("a database of another shape (no snapshots) names nothing", async () => {
    const scope = newScope();
    const odd = new Dexie(dbName(scope), idb);
    odd.version(1).stores({ notes: "id" });
    await odd.open();
    odd.close();
    expect(await peek(scope)).toEqual([]);
  });

  it("refuses a scope that is not a digest", async () => {
    await expect(AtomicDexieJournal.peekDocuments("ductus", idb)).rejects.toBeInstanceOf(JournalError);
    await expect(AtomicDexieJournal.peekDocuments("A".repeat(64), idb)).rejects.toBeInstanceOf(JournalError);
  });
});

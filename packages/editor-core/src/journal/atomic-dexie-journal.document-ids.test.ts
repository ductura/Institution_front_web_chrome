// @vitest-environment node
/**
 * NF-S-OFFLINE-WEB-2: `peekDocumentIds` lists only the documents of the given person's journal on
 * this device, so a desk without a network offers nothing another person wrote in the same browser.
 * It never creates the database and writes nothing. All data is synthetic.
 */
import { afterEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { emptyDocument, type DocumentTransaction } from "../document/document";
import { AtomicDexieJournal, JournalError } from "./atomic-dexie-journal";

const DOC = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const UTC = "2026-10-25T09:00:00.000Z";
const idb = { indexedDB, IDBKeyRange };
let serial = 0x9900;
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
const ids = (scope: string) => AtomicDexieJournal.peekDocumentIds(scope, idb);
const exists = async (scope: string) => (await indexedDB.databases()).some((entry) => entry.name === dbName(scope));

afterEach(async () => {
  for (const journal of opened.splice(0)) journal.close();
  for (const scope of scopes.splice(0)) {
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase(dbName(scope));
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  }
});

describe("peekDocumentIds", () => {
  it("lists every document the journal holds, sorted, whether still owed or already confirmed", async () => {
    const scope = newScope();
    const journal = open(scope);
    await journal.saveLocal(OTHER, tx("b"), UTC, 0);
    await journal.saveLocal(DOC, tx("a"), UTC, 0);
    // DOC as confirmed by the server: no row owed, its local copy stays.
    await raw(journal).table("pending").where("documentId").equals(DOC).delete();
    await raw(journal).table("meta").update(DOC, { state: "SYNCED" });
    expect(await ids(scope)).toEqual([DOC, OTHER]);
  });

  it("never lists another person's journal on the same browser", async () => {
    const mine = newScope();
    const theirs = newScope();
    await open(theirs).saveLocal(OTHER, tx("theirs"), UTC, 0);
    await open(mine).saveLocal(DOC, tx("mine"), UTC, 0);
    expect(await ids(mine)).toEqual([DOC]);
    expect(await ids(theirs)).toEqual([OTHER]);
  });

  it("lists nothing for a person without a journal here, and does not create one", async () => {
    const scope = newScope();
    expect(await ids(scope)).toEqual([]);
    expect(await exists(scope)).toBe(false);
  });

  it("lists nothing once the journal is fenced for a sign-out", async () => {
    const scope = newScope();
    const journal = open(scope);
    await journal.saveLocal(DOC, tx("a"), UTC, 0);
    await raw(journal).table("control").put({ key: "logout", state: "closing" });
    expect(await ids(scope)).toEqual([]);
  });

  it("writes nothing: the journal reads the same after the peek", async () => {
    const scope = newScope();
    const journal = open(scope);
    await journal.saveLocal(DOC, tx("a"), UTC, 0);
    const before = await raw(journal).table("pending").count();
    await ids(scope);
    expect(await raw(journal).table("pending").count()).toBe(before);
    expect(await journal.read(DOC)).not.toBeNull();
  });

  it("refuses a scope that is not an opaque 64-character hex digest", async () => {
    await expect(ids("not-a-scope")).rejects.toBeInstanceOf(JournalError);
    await expect(ids("A".repeat(64))).rejects.toBeInstanceOf(JournalError);
  });
});

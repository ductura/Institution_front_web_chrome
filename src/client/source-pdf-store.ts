/**
 * ED-POB-109: the PDF a student attached to a source stays on this device, so the source opens it again after the
 * work is reopened, also without a network. The file never leaves the browser.
 *
 * Every entry is filed under the person's opaque journal scope (./device-forget, the device owner) and read only
 * for the person who is the owner now, so the next person on the same device never gets it, also after a sign-out
 * that was interrupted before the files were deleted. A sign-out deletes them all (forgetSourcePdfs).
 */
import { deviceOwner } from "./device-forget";

export const SOURCE_PDF_DB = "ductura-source-pdf";
const FILES = "files";

type Kept = { name: string; bytes: ArrayBuffer };

/** Whether `person` (the owner when the page opened) is still the one signed in on this device. */
const stillHere = (person: string | null): person is string => person !== null && deviceOwner() === person;

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(SOURCE_PDF_DB, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(FILES); };
    request.onsuccess = () => {
      // A sign-out in any tab must be able to delete the database.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * One transaction for `person`, asked again just before it starts: opening takes a moment and a sign-out may come
 * meanwhile. False when the storage is missing, refuses, or the person is no longer the owner.
 */
async function withFiles(
  person: string | null, mode: IDBTransactionMode, work: (files: IDBObjectStore) => void, factory = globalThis.indexedDB,
): Promise<boolean> {
  if (!factory || !stillHere(person)) return false;
  try {
    const db = await openDb(factory);
    try {
      if (!stillHere(person)) return false;
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(FILES, mode);
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
        work(transaction.objectStore(FILES));
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

/** Calls run in the order they were made: reading a file takes a moment, and a removal asked for meanwhile comes after it. */
let turn: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const next = turn.then(work);
  turn = next.catch(() => undefined);
  return next;
}

/** Keeps the PDF of one source. False when it is not kept (no room, private window, signed out). */
export function keepSourcePdf(person: string | null, work: string, sourceId: string, file: File): Promise<boolean> {
  return inOrder(async () => {
    if (!stillHere(person)) return false;
    let bytes: ArrayBuffer;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      return false;
    }
    return withFiles(person, "readwrite", (files) => {
      files.put({ name: file.name, bytes } satisfies Kept, [person, work, sourceId]);
    });
  });
}

/** The kept PDF of one source, or null. Files another person left on this device are deleted on the way. */
export function readSourcePdf(person: string | null, work: string, sourceId: string): Promise<File | null> {
  return inOrder(async () => {
    let kept: Kept | undefined;
    const read = await withFiles(person, "readwrite", (files) => {
      const keys = files.getAllKeys();
      keys.onsuccess = () => {
        for (const key of keys.result) if (!Array.isArray(key) || key[0] !== person) files.delete(key);
      };
      const request = files.get([person!, work, sourceId]);
      request.onsuccess = () => { kept = request.result as Kept | undefined; };
    });
    if (!read || !kept || !stillHere(person)) return null;
    return new File([kept.bytes], kept.name, { type: "application/pdf" });
  });
}

/** Removes the kept PDF of one source. */
export function dropSourcePdf(person: string | null, work: string, sourceId: string): Promise<void> {
  return inOrder(async () => {
    await withFiles(person, "readwrite", (files) => { files.delete([person!, work, sourceId]); });
  });
}

/** For the sign-out: deletes every kept PDF of this device. Never rejects and never holds the sign-out. */
export function forgetSourcePdfs(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (!factory) return resolve();
      const request = factory.deleteDatabase(SOURCE_PDF_DB);
      // A tab that does not close keeps the request waiting; it still runs when that tab goes.
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

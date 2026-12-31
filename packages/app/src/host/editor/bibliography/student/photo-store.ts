// IDE-T3: photo notes stay on this device (IndexedDB); the server has no route for a free image note.
// SIG-ODJAVA-WEB: each note belongs to the person's opaque journal scope and is read only for the same person.
import { deviceOwner } from "@/client/device-forget";

export type PhotoNote = { id: string; documentId: string; at: string; image: Blob; note: string; done: boolean };
export type PhotoStore = {
  list: (documentId: string) => Promise<PhotoNote[]>;
  put: (note: PhotoNote) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
/** The person is not known on this device (or changed since the panel opened): nothing is read or written. */
export class PhotoOwnerUnknown extends Error {}

type Row = PhotoNote & { owner: string };
const DB_NAME = "ductura-photo-notes";
const STORE = "photos";
const SCOPE = /^[0-9a-f]{64}$/;

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: "id" }); };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(request.result as T); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

/** A store for one opening of the panel: it serves only the person who was on the device at that moment. */
export function devicePhotoStore(owner: () => string | null = deviceOwner): PhotoStore {
  const opened = owner();
  const who = (): string => {
    const now = owner();
    if (now === null || !SCOPE.test(now) || now !== opened) throw new PhotoOwnerUnknown();
    return now;
  };
  return {
    list: async (documentId) => {
      const mine = who();
      const rows = await run<Row[]>("readonly", (s) => s.getAll());
      return rows.filter((n) => n.owner === mine && n.documentId === documentId)
        .map(({ owner: _, ...note }) => note)
        .sort((a, b) => a.at.localeCompare(b.at));
    },
    put: async (note) => {
      const row: Row = { ...note, owner: who() };
      await run("readwrite", (s) => s.put(row));
    },
    remove: async (id) => {
      const mine = who();
      const row = await run<Row | undefined>("readonly", (s) => s.get(id));
      if (row?.owner === mine) await run("readwrite", (s) => s.delete(id));
    },
  };
}

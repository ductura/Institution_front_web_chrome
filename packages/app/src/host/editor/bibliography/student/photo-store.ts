// IDE-T3: photo notes stay on this device (IndexedDB by document); the server has no route for a free image note.
export type PhotoNote = { id: string; documentId: string; at: string; image: Blob; note: string; done: boolean };
export type PhotoStore = {
  list: (documentId: string) => Promise<PhotoNote[]>;
  put: (note: PhotoNote) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

const STORE = "photos";

function run<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("ductura-photo-notes", 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: "id" }); };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(STORE, mode);
        const req = action(tx.objectStore(STORE));
        // A write counts only once the transaction commits (quota errors arrive here).
        tx.oncomplete = () => { db.close(); resolve(req.result); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      } catch (e) { db.close(); reject(e); }
    };
  });
}

/** No memory fallback: a photo that would vanish on reload must be reported as not saved. */
export const devicePhotoStore: PhotoStore = {
  list: async (documentId) => (await run<PhotoNote[]>("readonly", (s) => s.getAll()))
    .filter((n) => n.documentId === documentId).sort((a, b) => a.at.localeCompare(b.at)),
  put: async (note) => { await run("readwrite", (s) => s.put(note)); },
  remove: async (id) => { await run("readwrite", (s) => s.delete(id)); },
};

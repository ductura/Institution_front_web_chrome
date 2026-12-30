// Read the isolated test context's local snapshot independently of the save indicator.
export async function localCopies(marker: string) {
  let total = 0;
  for (const { name } of await indexedDB.databases()) {
    if (!name) continue;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => request.transaction?.abort();
    });
    try {
      if (!db.objectStoreNames.contains("snapshots")) continue;
      const rows = await new Promise<{ document: unknown }[]>((resolve, reject) => {
        const request = db.transaction("snapshots", "readonly").objectStore("snapshots").getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const row of rows) total += JSON.stringify((await window.readTestRow(db, "snapshots", row)).document).split(marker).length - 1;
    } finally {
      db.close();
    }
  }
  return total;
}

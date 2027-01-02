import Dexie, { type DBCoreTable, type DBCoreTransaction } from "dexie";
import { journalKey } from "./session-key";

type Row = Record<string, unknown>;
const utf8 = new TextEncoder();
const fields = ["documentId", "segmentHash", "index", "localSeq", "id"];

// Encode objects as entries so user content cannot be confused with bytes.
function pack(value: unknown): unknown {
  if (value === undefined) return ["u"];
  if (value instanceof Uint8Array) {
    let binary = "";
    for (let i = 0; i < value.length; i += 8192) binary += String.fromCharCode(...value.subarray(i, i + 8192));
    return ["b", btoa(binary)];
  }
  if (Array.isArray(value)) return ["a", value.map(pack)];
  if (value !== null && typeof value === "object") {
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new Error("unsupported journal value");
    return ["o", Object.entries(value).map(([k, v]) => [k, pack(v)])];
  }
  return value;
}

function unpack(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const [kind, data] = value;
  if (kind === "u") return undefined;
  if (kind === "b") {
    // atob emits one code unit per byte. Avoid expanding large snapshots into an iterable of characters.
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  if (kind === "a") return data.map(unpack);
  if (kind === "o") return Object.fromEntries(data.map(([k, v]: [string, unknown]) => [k, unpack(v)]));
  throw new Error("invalid journal value");
}

function aad(scope: string, store: string, row: Row) {
  // The salvage id is allocated by IndexedDB after insertion.
  return utf8.encode(JSON.stringify([1, scope, store, ...fields.slice(0,4).map(k => row[k])]));
}
async function seal(scope: string, store: string, row: Row, db: Dexie) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(scope, store, row) },
    journalKey(scope, db), utf8.encode(JSON.stringify(pack(row))));
  const indexes = Object.fromEntries(fields.filter(k => k in row).map(k => [k, row[k]]));
  return { ...indexes, iv, sealed };
}

export async function reveal<T>(scope: string, store: string, value: T, db?: Dexie): Promise<T> {
  if (Array.isArray(value)) return await Promise.all(value.map(row => reveal(scope, store, row, db))) as T;
  if (value == null || typeof value !== "object" || !("sealed" in value)) return value;
  const row = value as Row;
  const bytes = await crypto.subtle.decrypt({
    name: "AES-GCM", iv: row.iv as Uint8Array<ArrayBuffer>, additionalData: aad(scope, store, row),
  }, journalKey(scope, db), row.sealed as ArrayBuffer);
  const plain = unpack(JSON.parse(new TextDecoder().decode(bytes))) as Row;
  if (store === "salvage") plain.id = row.id;
  return plain as T;
}

// WebCrypto completes outside the IDB task. Resume each outstanding operation
// on its own request event, including parallel reads in a single transaction.
function within<T>(trans: DBCoreTransaction, name: string, operation: () => Promise<T>): Promise<T> {
  const store = (trans as IDBTransaction).objectStore(name);
  return new Dexie.Promise<T>((resolve, reject) => {
    let finish: (() => void) | undefined;
    operation().then(value => { finish = () => resolve(value); }, error => { finish = () => reject(error); });
    function spin() {
      if (finish) return finish();
      const request = store.get(0);
      request.onsuccess = spin;
      request.onerror = () => reject(request.error);
    }
    spin();
  });
}

export function protectJournal(db: Dexie, scope: string) {
  // Versionchange is atomic. Failed conversion leaves the old database intact.
  db.version(8).stores({}).upgrade(async tx => {
    for (const name of tx.storeNames) {
      if (name === "control") continue;
      const store = tx.idbtrans.objectStore(name);
      const old = await new Promise<Row[]>((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const row of old) store.put(await Dexie.waitFor(seal(scope, name, row, db)));
    }
  });
  db.use({
    stack: "dbcore",
    name: "journal-encryption",
    level: 0.1,
    create: down => ({
      ...down,
      table(name): DBCoreTable {
        const table = down.table(name);
        if (name === "control") return table;
        const read = <T>(trans: DBCoreTransaction, v: T) =>
          v == null || (Array.isArray(v) && !v.length) ? v : within(trans, name, () => reveal(scope, name, v, db));
        return {
          ...table,
          async mutate(req) {
            if (req.type !== "add" && req.type !== "put") return table.mutate(req);
            const values = await within(req.trans, name, () => Promise.all(req.values.map(row => seal(scope, name, row, db))));
            return table.mutate({ ...req, values });
          },
          async get(req) { return read(req.trans, await table.get(req)); },
          async getMany(req) { return read(req.trans, await table.getMany(req)); },
          async query(req) {
            const response = await table.query(req);
            return req.values ? { result: await read(req.trans, response.result) } : response;
          },
        };
      },
    }),
  });
}

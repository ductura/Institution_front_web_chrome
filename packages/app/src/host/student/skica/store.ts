// Skice on this device: one IndexedDB database per person scope, apart from the works' journal. Nothing here is sent
// anywhere, and how a skica was written is not recorded.

export type SkicaMeta = { readonly id: string; readonly title: string; readonly updatedAt: number };
export type SkicaDoc = SkicaMeta & {
  /** The document JSON as the editor last saved it; null before the first save. */
  readonly text: string | null;
  /** Grows with every save. A save names the revision it was typed on, so another tab's text is never overwritten. */
  readonly rev: number;
  /** The text as it was before the last change of many places at once (R-139); it goes with the skica. */
  readonly before?: string;
};

export type SaveFailure = "full" | "unavailable" | "conflict" | "gone";
export type SaveResult = { readonly kind: "saved"; readonly rev: number } | { readonly kind: SaveFailure };

const RECORDS = "skice";
export const skicaDatabase = (owner: string): string => `ductura-skice-v1-${owner}`;

const failureOf = (error: unknown): "full" | "unavailable" =>
  (error as { name?: string } | null)?.name === "QuotaExceededError" ? "full" : "unavailable";

export class SkicaStore {
  private opened: Promise<IDBDatabase> | null = null;

  /** `owner` is the opaque person scope; each person on the device has a database of their own. */
  constructor(
    private readonly owner: string,
    private readonly factory: IDBFactory | undefined = globalThis.indexedDB,
    private readonly newId: () => string = () => globalThis.crypto.randomUUID(),
  ) {}

  private database(): Promise<IDBDatabase> {
    this.opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      if (!this.factory) throw new Error("no IndexedDB");
      const request = this.factory.open(skicaDatabase(this.owner), 1);
      request.onupgradeneeded = () => { request.result.createObjectStore(RECORDS, { keyPath: "id" }); };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); this.opened = null; };
        db.onclose = () => { this.opened = null; };
        resolve(db);
      };
    }).catch((error: unknown) => { this.opened = null; throw error; });
    return this.opened;
  }

  /** One transaction; resolves only after it is committed, so "saved" is never said too early. */
  private async run<T>(mode: IDBTransactionMode, work: (records: IDBObjectStore, done: (value: T) => void, fail: (error: unknown) => void) => void): Promise<T> {
    const db = await this.database();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(RECORDS, mode);
      let value: T;
      let refused: unknown = null;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(refused ?? tx.error);
      work(tx.objectStore(RECORDS), (result) => { value = result; }, (error) => { refused = error; tx.abort(); });
    });
  }

  /** Newest first. Rejects when the storage cannot be read. */
  async list(): Promise<SkicaMeta[]> {
    const docs = await this.run<SkicaDoc[]>("readonly", (records, done) => {
      const request = records.getAll() as IDBRequest<SkicaDoc[]>;
      request.onsuccess = () => done(request.result);
    });
    return docs.map(({ id, title, updatedAt }) => ({ id, title, updatedAt })).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  read(id: string): Promise<SkicaDoc | null> {
    return this.run<SkicaDoc | null>("readonly", (records, done) => {
      const request = records.get(id) as IDBRequest<SkicaDoc | undefined>;
      request.onsuccess = () => done(request.result ?? null);
    });
  }

  /** The new skica's id, or why it could not be kept. */
  async create(now: number, title = "", text: string | null = null): Promise<{ kind: "created"; id: string } | { kind: "full" | "unavailable" }> {
    const id = this.newId();
    try {
      await this.run<void>("readwrite", (records) => { records.add({ id, title, updatedAt: now, text, rev: 0 } satisfies SkicaDoc); });
      return { kind: "created", id };
    } catch (error) {
      return { kind: failureOf(error) };
    }
  }

  /** Saves only over the revision the text was typed on: reading and writing are one transaction across all tabs. */
  async save(id: string, content: { title: string; text: string | null }, rev: number, now: number): Promise<SaveResult> {
    try {
      return await this.run<SaveResult>("readwrite", (records, done, fail) => {
        const request = records.get(id) as IDBRequest<SkicaDoc | undefined>;
        request.onsuccess = () => {
          const found = request.result;
          if (!found) return done({ kind: "gone" });
          if (found.rev !== rev) return done({ kind: "conflict" });
          // A write can also be refused on the spot; the transaction alone would then only say that it was aborted.
          try { records.put({ ...found, ...content, updatedAt: now, rev: rev + 1 } satisfies SkicaDoc); } catch (error) { return fail(error); }
          done({ kind: "saved", rev: rev + 1 });
        };
      });
    } catch (error) {
      return { kind: failureOf(error) };
    }
  }

  /** Keeps the text a change is about to replace; false when the device did not keep it. The revision does not move. */
  async keepBefore(id: string, before: string): Promise<boolean> {
    try {
      return await this.run<boolean>("readwrite", (records, done, fail) => {
        const request = records.get(id) as IDBRequest<SkicaDoc | undefined>;
        request.onsuccess = () => {
          if (!request.result) return done(false);
          try { records.put({ ...request.result, before } satisfies SkicaDoc); } catch (error) { return fail(error); }
          done(true);
        };
      });
    } catch {
      return false;
    }
  }

  remove(id: string): Promise<void> {
    return this.run<void>("readwrite", (records) => { records.delete(id); });
  }
}

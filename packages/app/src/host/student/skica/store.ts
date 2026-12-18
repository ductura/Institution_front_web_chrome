// Device-only store of skice: list entries and their hash chains. Nothing here is sent anywhere.
import { appendRecord, outgoingDelete, randomSalt, type SkicaOp, type SkicaRecord } from "./chain.ts";

export type SkicaMeta = { readonly id: string; readonly title: string; readonly updatedAt: number };

/** The slice of Storage the store needs; localStorage fits, tests pass a Map. */
export interface SkicaStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function memoryStorage(): SkicaStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

export class SkicaStore {
  /** `owner` separates people on one device; skice never share a key with the person's works. */
  constructor(private readonly storage: SkicaStorage, private readonly owner: string, private readonly newId: () => string = () => globalThis.crypto.randomUUID()) {}

  private key(suffix: string): string {
    return `ductura:skica:${this.owner}:${suffix}`;
  }

  list(): SkicaMeta[] {
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(this.key("list")) ?? "[]");
      return Array.isArray(parsed) ? (parsed as SkicaMeta[]).slice().sort((a, b) => b.updatedAt - a.updatedAt) : [];
    } catch {
      return [];
    }
  }

  private writeList(list: readonly SkicaMeta[]): void {
    this.storage.setItem(this.key("list"), JSON.stringify(list));
  }

  create(now: number, title = ""): SkicaMeta {
    const meta = { id: this.newId(), title, updatedAt: now };
    this.writeList([...this.list(), meta]);
    return meta;
  }

  get(id: string): SkicaMeta | null {
    return this.list().find((m) => m.id === id) ?? null;
  }

  rename(id: string, title: string, now: number): void {
    this.writeList(this.list().map((m) => (m.id === id ? { ...m, title, updatedAt: now } : m)));
  }

  remove(id: string): void {
    this.writeList(this.list().filter((m) => m.id !== id));
    this.storage.removeItem(this.key(`chain:${id}`));
    this.storage.removeItem(this.key(`text:${id}`));
  }

  chain(id: string): SkicaRecord[] {
    try {
      const parsed: unknown = JSON.parse(this.storage.getItem(this.key(`chain:${id}`)) ?? "[]");
      return Array.isArray(parsed) ? (parsed as SkicaRecord[]) : [];
    } catch {
      return [];
    }
  }

  /** The text of the skica as the editor last saved it (document JSON). */
  readText(id: string): string | null {
    return this.storage.getItem(this.key(`text:${id}`));
  }

  saveText(id: string, json: string, now: number): void {
    this.storage.setItem(this.key(`text:${id}`), json);
    this.writeList(this.list().map((m) => (m.id === id ? { ...m, updatedAt: now } : m)));
  }

  /** Appends one change. A delete is stored as its description plus a device-only secret. Writes are serial per store. */
  private queue: Promise<unknown> = Promise.resolve();
  append(id: string, change: { kind: "insert"; at: number; text: string } | { kind: "delete"; at: number; deleted: string }, now: number): Promise<SkicaRecord> {
    const run = async (): Promise<SkicaRecord> => {
      const chain = this.chain(id);
      let op: SkicaOp;
      let secret;
      if (change.kind === "insert") op = change;
      else {
        const salt = randomSalt();
        op = await outgoingDelete(change.at, change.deleted, salt);
        secret = { salt, deleted: change.deleted };
      }
      const record = await appendRecord(chain, op, now, secret);
      this.storage.setItem(this.key(`chain:${id}`), JSON.stringify([...chain, record]));
      this.writeList(this.list().map((m) => (m.id === id ? { ...m, updatedAt: now } : m)));
      return record;
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }
}

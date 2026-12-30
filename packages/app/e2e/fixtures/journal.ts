// Only the Playwright host with synthetic API responses. The system suite uses the real server.
// Keep the fake key stable across tabs and session rotation, but distinct for each fixture owner.
import type { BrowserContext } from "@playwright/test";

declare global {
  interface Window {
    readTestRow<T>(db: IDBDatabase, store: string, value: T): Promise<T>;
    patchTestMeta(db: IDBDatabase, fields: Record<string, unknown>): Promise<number>;
  }
}

const installed = new WeakSet<BrowserContext>();

export async function installJournalFixture(context: BrowserContext) {
  if (installed.has(context)) return;
  installed.add(context);
  await context.addInitScript(() => {
    const encoder = new TextEncoder();
    const secret = async (scope: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode("synthetic-owner:" + scope)));
    const original = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const response = await original(input, init);
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.origin !== location.origin || url.pathname !== "/api/v1/me" || response.status !== 200 ||
          new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).get("ductus-journal-key") !== "1" ||
          response.headers.has("ductus-journal-key")) return response;
      const body = await response.clone().json().catch(() => null);
      if (!body?.sessionTag || !/^[a-f0-9]{64}$/.test(body.journalScope)) return response;
      const headers = new Headers(response.headers);
      headers.set("ductus-journal-key", Array.from(await secret(body.journalScope), n => n.toString(16).padStart(2, "0")).join(""));
      headers.set("cache-control", "no-store");
      return new Response(response.body, { headers, status: response.status });
    };

    // Independent inspection of the stored envelope. Never return plaintext on a failed authentication.
    interface Envelope {
      sealed: ArrayBuffer; iv: Uint8Array<ArrayBuffer>; documentId?: string; segmentHash?: string; index?: number; localSeq?: number;
    }
    const open = async (db: IDBDatabase, store: string, row: Envelope) => {
      const scope = db.name.slice("ductus-journal-v1-".length);
      const key = await crypto.subtle.importKey("raw", await secret(scope), "AES-GCM", false, ["encrypt", "decrypt"]);
      const additionalData = encoder.encode(JSON.stringify([1, scope, store, row.documentId, row.segmentHash, row.index, row.localSeq]));
      const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: row.iv, additionalData }, key, row.sealed);
      return { packed: JSON.parse(new TextDecoder().decode(bytes)), key, additionalData };
    };
    function decode(data: unknown): unknown {
      if (!Array.isArray(data)) return data;
      const [tag, value] = data;
      if (tag === "u") return undefined;
      if (tag === "b") return Uint8Array.from(atob(value), c => c.charCodeAt(0));
      if (tag === "a") return value.map(decode);
      if (tag === "o") return Object.fromEntries(value.map(([k, v]: [string, unknown]) => [k, decode(v)]));
      throw new Error("Unexpected journal encoding");
    }
    window.readTestRow = async <T>(db: IDBDatabase, store: string, row: T) =>
      decode((await open(db, store, row as Envelope)).packed) as T;
    window.patchTestMeta = async (db, fields) => {
      const rows = await new Promise<Envelope[]>((resolve, reject) => {
        const request = db.transaction("meta").objectStore("meta").getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const row of rows) {
        const { packed, key, additionalData } = await open(db, "meta", row);
        // Only scalar fields are changed by these failure scenarios.
        const entries = new Map<string, unknown>(packed[1]);
        for (const [k, v] of Object.entries(fields)) {
          if (v !== null && typeof v === "object") throw new Error("Expected scalar meta field");
          entries.set(k, v === undefined ? ["u"] : v);
        }
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key,
          encoder.encode(JSON.stringify(["o", [...entries]])));
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction("meta", "readwrite");
          tx.objectStore("meta").put({ ...row, iv, sealed });
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
        });
      }
      return rows.length;
    };
  });
}

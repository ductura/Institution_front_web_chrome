// The scope appears in the database name. Only the authenticated response can
// supply the independent secret, which never goes into a browser store.
let current: { scope: string; tag: string; key: CryptoKey } | undefined;
let generation = 0;

/** The longest a forgotten key still seals what was typed before the session ended. */
export const LAST_WRITE_LIMIT_MS = 8_000;
const lastWrites = new Map<string, { journal: object; write: () => Promise<unknown> }>();
// The key of an ended session, kept only for the journal of the last write, while it runs. The worker never gets it.
let closing: { scope: string; journal: object; key: CryptoKey } | undefined;

/**
 * `write` runs once, synchronously, when the key of `scope` is forgotten, whoever forgets it first in this page.
 * Until its promise ends, or `LAST_WRITE_LIMIT_MS`, `journal` alone can still seal and read its rows of `scope`.
 * Returns the removal of the registration.
 */
export function beforeJournalLocks(scope: string, journal: object, write: () => Promise<unknown>): () => void {
  const last = { journal, write };
  lastWrites.set(scope, last);
  return () => {
    if (lastWrites.get(scope) === last) lastWrites.delete(scope);
  };
}

export function forgetJournalKey(tag?: string, worker?: ServiceWorker | null): void {
  generation++;
  if (!tag || current?.tag === tag) {
    const ending = current;
    current = undefined;
    if (ending) finishLastWrite(ending.scope, ending.key);
  }
  relay(worker, tag);
}

function finishLastWrite(scope: string, key: CryptoKey) {
  const last = lastWrites.get(scope);
  if (!last) return;
  lastWrites.delete(scope);
  const held = { scope, journal: last.journal, key };
  closing = held;
  const lock = () => {
    clearTimeout(timer);
    if (closing === held) closing = undefined;
  };
  const timer = setTimeout(lock, LAST_WRITE_LIMIT_MS);
  try {
    void last.write().then(lock, lock);
  } catch {
    lock();
  }
}

/** `journal` is who asks: after the session ended only the journal of the last write is answered. */
export function journalKey(scope: string, journal?: object): CryptoKey {
  if (current?.scope === scope) return current.key;
  if (closing?.scope === scope && closing.journal === journal) return closing.key;
  throw new Error("journal locked");
}

export async function receiveJournalKey(response: Response, epoch: number, worker?: ServiceWorker | null): Promise<void> {
  if (epoch !== generation) return;
  if (response.status === 401) return forgetJournalKey(undefined, worker);
  const hex = response.headers.get("ductus-journal-key");
  if (response.status !== 200 || !hex || !/^[a-f0-9]{64}$/.test(hex)) return;
  const { journalScope: scope, sessionTag: tag } = await response.clone().json();
  if (typeof scope !== "string" || typeof tag !== "string" || !tag || !/^[a-f0-9]{64}$/.test(scope)) return;
  const raw = Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  raw.fill(0);
  if (epoch === generation) {
    current = { scope, tag, key };
    relay(worker);
  }
}

export const journalEpoch = () => generation;

// The ticket alone cannot decrypt a row. It expires with either the worker
// or the device's signed-in state. Never persist a CryptoKey or its bytes.
const ticketName = "ductura.journal-ticket";
function relay(worker?: ServiceWorker | null, tag?: string) {
  try {
    if (!worker && current && !tag) return;
    if (current && !tag) {
      const ticket = crypto.randomUUID();
      localStorage.setItem(ticketName, ticket);
      worker?.postMessage({ type: "journal:hold", ...current, ticket });
    } else {
      worker?.postMessage({ type: "journal:forget", tag });
      if (!current) localStorage.removeItem(ticketName);
    }
  } catch { /* No worker or storage: online use only. */ }
}

export async function resumeJournal(scope: string, tag: string, active: () => boolean, worker: ServiceWorker | null): Promise<void> {
  const epoch = generation;
  try {
    const ticket = localStorage.getItem(ticketName);
    if (!worker || !ticket || navigator.onLine !== false || !active()) return;
    const channel = new MessageChannel();
    const key = await new Promise<CryptoKey | null>(resolve => {
      const timer = setTimeout(() => { channel.port1.close(); resolve(null); }, 1500);
      channel.port1.onmessage = event => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(event.data);
      };
      worker.postMessage({ type: "journal:resume", ticket, scope, tag }, [channel.port2]);
    });
    if (key instanceof CryptoKey && !key.extractable && key.algorithm.name === "AES-GCM" &&
        epoch === generation && localStorage.getItem(ticketName) === ticket && active()) {
      current = { scope, tag, key };
    }
  } catch { /* Require an authenticated online read when the worker is gone. */ }
}

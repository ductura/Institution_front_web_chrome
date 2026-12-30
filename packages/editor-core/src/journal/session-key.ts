// The scope appears in the database name. Only the authenticated response can
// supply the independent secret, which never goes into a browser store.
let current: { scope: string; tag: string; key: CryptoKey } | undefined;
let generation = 0;

export function forgetJournalKey(tag?: string, worker?: ServiceWorker | null): void {
  generation++;
  if (!tag || current?.tag === tag) current = undefined;
  relay(worker, tag);
}

export function journalKey(scope: string): CryptoKey {
  if (!current || current.scope !== scope) throw new Error("journal locked");
  return current.key;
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

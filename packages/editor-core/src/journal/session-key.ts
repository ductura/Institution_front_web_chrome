// The scope appears in the database name. Only the authenticated response can
// supply the independent secret, which never goes into a browser store.
let current: { scope: string; tag: string; key: CryptoKey } | undefined;
let generation = 0;

export function forgetJournalKey(tag?: string): void {
  generation++;
  if (!tag || current?.tag === tag) current = undefined;
}

export function journalKey(scope: string): CryptoKey {
  if (!current || current.scope !== scope) throw new Error("journal locked");
  return current.key;
}

export async function receiveJournalKey(response: Response, epoch: number): Promise<void> {
  if (epoch !== generation) return;
  if (response.status === 401) return forgetJournalKey();
  const hex = response.headers.get("ductus-journal-key");
  if (response.status !== 200 || !hex || !/^[a-f0-9]{64}$/.test(hex)) return;
  const { journalScope: scope, sessionTag: tag } = await response.clone().json();
  if (typeof scope !== "string" || typeof tag !== "string" || !tag || !/^[a-f0-9]{64}$/.test(scope)) return;
  const raw = Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  raw.fill(0);
  if (epoch === generation) current = { scope, tag, key };
}

export const journalEpoch = () => generation;

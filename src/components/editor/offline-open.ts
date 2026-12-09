/**
 * ED-OFFLINE-OTVORI (Daniel 9. 12.): a work this browser already opened online opens from the local
 * journal when the network is gone. What is remembered is only how to find it there: the person's
 * opaque journal scope, the work's documentId, its schema version and the session it was opened
 * under; never text. It opens offline only for the same person (WEB#1756 "Zadrži bilješke"): the
 * browser's owner mark and the person this page confirmed must both be that scope, and that
 * session must not have ended. Anything else forgets the entry and keeps the editor closed.
 *
 * The keys start with `ductura`, but are neither kept nor personal notes (device-forget.ts), so a
 * sign-out removes them; an online open under another person removes the earlier person's.
 */

import { DEVICE_OWNER_KEY } from "@/client/device-forget";
import { pagePerson } from "@/client/page-person";
import { browserCookieJar, browserMarkStore, hasEnded, type CookieJar, type MarkStore, type SessionMark } from "@/client/session-marks";

export const OPEN_KEY_PREFIX = "ductura.editor.open:";

export type RememberedOpen = {
  readonly scope: string;
  readonly documentId: string;
  readonly session: SessionMark;
  readonly schemaVersion?: number;
};

export type OpenStore = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export type OfflineOpenDeps = {
  readonly store: OpenStore | null;
  readonly person: () => string | null;
  readonly jar: CookieJar | null;
};

export function browserOfflineDeps(): OfflineOpenDeps {
  return { store: browserMarkStore() as OpenStore | null, person: pagePerson, jar: browserCookieJar() };
}

const SCOPE = /^[0-9a-f]{64}$/;

function entryOf(raw: string | null): RememberedOpen | null {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (typeof value !== "object" || value === null) return null;
    const { scope, documentId, session, schemaVersion } = value as Record<string, unknown>;
    if (typeof scope !== "string" || !SCOPE.test(scope) || typeof documentId !== "string" || documentId === "") return null;
    if (typeof session !== "object" || session === null) return null;
    const { tag, at } = session as Record<string, unknown>;
    if (typeof tag !== "string" || typeof at !== "number" || !Number.isFinite(at)) return null;
    return { scope, documentId, session: { tag, at }, ...(typeof schemaVersion === "number" ? { schemaVersion } : {}) };
  } catch {
    return null;
  }
}

function forget(store: OpenStore, key: string): void {
  try {
    store.removeItem(key);
  } catch {
    // A storage that refuses keeps nothing new either.
  }
}

/** After an online open: remembers it, and forgets every work remembered for another person. */
export function rememberOpen(assignmentId: string, open: RememberedOpen, store: OpenStore | null): void {
  if (store === null) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && key.startsWith(OPEN_KEY_PREFIX)) keys.push(key);
    }
    for (const key of keys) if (entryOf(store.getItem(key))?.scope !== open.scope) forget(store, key);
    store.setItem(`${OPEN_KEY_PREFIX}${assignmentId}`, JSON.stringify(open));
  } catch {
    // Without storage the work does not open offline; nothing else changes.
  }
}

/** The work remembered for `assignmentId`, when it may open offline for the person of this page; otherwise forgotten. */
export function offlineOpen(assignmentId: string, deps: OfflineOpenDeps): RememberedOpen | null {
  const { store } = deps;
  if (store === null) return null;
  const key = `${OPEN_KEY_PREFIX}${assignmentId}`;
  try {
    const raw = store.getItem(key);
    if (raw === null) return null;
    const entry = entryOf(raw);
    const person = deps.person();
    const own = entry !== null && person === entry.scope && store.getItem(DEVICE_OWNER_KEY) === entry.scope
      && !hasEnded(store as MarkStore, entry.session, deps.jar);
    if (own) return entry;
    forget(store, key);
    return null;
  } catch {
    return null;
  }
}

// NF-S-OFFLINE-WEB-2: the desk without a network, from a cold start. The browser opens on the kept app shell
// (NF-S-OFFLINE-WEB-1B) and cannot read the session, so the host asks here who may write on this device:
// the device's owner (the journal scope of the last person who signed in here, device-forget.ts) while the
// session this browser recorded last has not ended (session-marks.ts). Nothing else names a person offline.
// The desk lists only works this person already opened on this device (ED-OFFLINE-OTVORI, offline-open.ts)
// whose document that person's own journal still holds (`peekDocumentIds`, read-only). Another person's
// journal on the same browser is never read; a work never opened here is not offered. No time is measured.
import { DEVICE_OWNER_KEY } from "../../../../../../src/client/device-forget";
import { browserCookieJar, browserMarkStore, currentSession, hasEnded, type CookieJar, type MarkStore } from "../../../../../../src/client/session-marks";
import { OPEN_KEY_PREFIX, offlineFrame, offlineOpen, type OfflineOpenDeps, type OpenStore } from "../../../../../../src/components/editor/offline-open";
import { AtomicDexieJournal } from "../../../../../../packages/editor-core/src/journal/atomic-dexie-journal";

const SCOPE = /^[0-9a-f]{64}$/;

export type StartDeps = {
  readonly store: OpenStore | null;
  readonly jar: CookieJar | null;
  /** Whether the browser reports a network; the desk is only for a browser without one. */
  readonly online: () => boolean;
};

export function browserStartDeps(): StartDeps {
  return {
    store: browserMarkStore() as OpenStore | null,
    jar: browserCookieJar(),
    online: () => typeof navigator === "undefined" || navigator.onLine !== false,
  };
}

/**
 * The person who may write on this device without a network: the owner mark, while the session this
 * browser recorded last has not ended (a sign-out ends it). Null online, without storage, without an
 * owner or a current session, or once that session ended.
 */
export function offlineStartPerson(deps: StartDeps): string | null {
  const { store } = deps;
  if (deps.online() || store === null) return null;
  try {
    const owner = store.getItem(DEVICE_OWNER_KEY);
    if (owner === null || !SCOPE.test(owner)) return null;
    const current = currentSession(store as MarkStore);
    if (current === null || hasEnded(store as MarkStore, current, deps.jar)) return null;
    return owner;
  } catch {
    return null;
  }
}

/** The gate of offline-open.ts with the person found above in place of a session read. */
export function openDepsFor(person: string, deps: StartDeps): OfflineOpenDeps {
  return { store: deps.store, jar: deps.jar, person: () => person };
}

const WORK = /^\/student\/radni-prostor\/([^/]+)$/;
const SUBMIT = /^\/student\/radni-prostor\/([^/]+)\/predaja(?:\/.*)?$/;
const HOME = /^(?:\/|\/student\/moji-zadaci|\/fakultet\/[a-z0-9-]{2,32}\/student\/moji-zadaci)$/;

/** What the host shows for `route` when it cannot read the session and the browser has no network. */
export type OfflineStart =
  | { readonly kind: "desk"; readonly person: string }
  /** A work this person opened here: the workspace mounts from the journal. */
  | { readonly kind: "work"; readonly person: string; readonly assignmentId: string }
  /** A work never opened here (or opened by someone else): not available without a network. */
  | { readonly kind: "unavailable"; readonly person: string }
  /** A step of the submission: a submission needs the network. */
  | { readonly kind: "submit"; readonly person: string; readonly assignmentId: string; readonly openable: boolean };

function decoded(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** Null when the host's own error screen stays: online, nobody may write here, or a page the desk does not cover. */
export function offlineStartFor(route: string, deps: StartDeps): OfflineStart | null {
  const person = offlineStartPerson(deps);
  if (person === null) return null;
  if (HOME.test(route)) return { kind: "desk", person };
  const open = openDepsFor(person, deps);
  const work = WORK.exec(route);
  if (work) {
    const assignmentId = decoded(work[1]!);
    const opened = assignmentId !== null && offlineOpen(assignmentId, open) !== null && offlineFrame(assignmentId, open) !== null;
    return opened ? { kind: "work", person, assignmentId: assignmentId! } : { kind: "unavailable", person };
  }
  const submit = SUBMIT.exec(route);
  if (submit) {
    const assignmentId = decoded(submit[1]!);
    if (assignmentId === null) return { kind: "unavailable", person };
    return { kind: "submit", person, assignmentId, openable: offlineOpen(assignmentId, open) !== null };
  }
  return null;
}

/** One work of the desk: only what the kept frame names (offline-open.ts keeps no text). */
export type OfflineWork = {
  readonly assignmentId: string;
  readonly title: string;
  readonly course: string | null;
  readonly dueAt: string | null;
};

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value : null);

function workOf(assignmentId: string, frame: NonNullable<ReturnType<typeof offlineFrame>>): OfflineWork | null {
  const course = frame.assignments.courses[0] as { name?: unknown; assignments?: { title?: unknown; dueAt?: unknown; extendedDueAt?: unknown }[] } | undefined;
  const row = course?.assignments?.[0];
  const title = text(row?.title);
  if (title === null) return null;
  return { assignmentId, title, course: text(course?.name), dueAt: text(row?.extendedDueAt) ?? text(row?.dueAt) };
}

export type DocumentIds = (scope: string) => Promise<readonly string[]>;

const journalDocumentIds: DocumentIds = (scope) =>
  typeof indexedDB === "undefined" || !indexedDB ? Promise.resolve([]) : AtomicDexieJournal.peekDocumentIds(scope);

/**
 * The works of the desk for `person`: each work remembered here for that person (and only while it would
 * open offline for them), whose document that person's journal holds, sorted by title. A journal that
 * cannot be read lists nothing.
 */
export async function offlineDeskWorks(person: string, deps: StartDeps, documentIds: DocumentIds = journalDocumentIds): Promise<readonly OfflineWork[]> {
  const { store } = deps;
  if (store === null || !SCOPE.test(person)) return [];
  const held = new Set(await documentIds(person).catch((): readonly string[] => []));
  if (held.size === 0) return [];
  const ids: string[] = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && key.startsWith(OPEN_KEY_PREFIX)) ids.push(key.slice(OPEN_KEY_PREFIX.length));
    }
  } catch {
    return [];
  }
  const open = openDepsFor(person, deps);
  const works: OfflineWork[] = [];
  for (const assignmentId of ids) {
    const entry = offlineOpen(assignmentId, open);
    if (entry === null || !held.has(entry.documentId)) continue;
    const frame = offlineFrame(assignmentId, open);
    const work = frame === null ? null : workOf(assignmentId, frame);
    if (work !== null) works.push(work);
  }
  return works.sort((a, b) => a.title.localeCompare(b.title, "hr") || a.assignmentId.localeCompare(b.assignmentId));
}

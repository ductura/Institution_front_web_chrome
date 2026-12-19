/**
 * ED-OFFLINE-OTVORI (Daniel 9. 12.): a work this browser already opened online opens from the local
 * journal when the network is gone. What is remembered is only how to find it there: the person's
 * opaque journal scope, the work's documentId, its schema version and the session it was opened
 * under; never text. The host page's frame (course, title, deadlines and state of that one work,
 * as the server read them) is kept beside it, so the page can mount the editor at all; never the
 * text of the work. It opens offline only for the same person (WEB#1756 "Zadrži bilješke"): the
 * browser's owner mark and the person this page confirmed must both be that scope, and that
 * session must not have ended. Anything else forgets the entry and keeps the editor closed.
 *
 * The keys start with `ductura`, but are neither kept nor personal notes (device-forget.ts), so a
 * sign-out removes them; an online open under another person removes the earlier person's.
 */

import { DEVICE_OWNER_KEY } from "@/client/device-forget";
import { pagePerson } from "@/client/page-person";
import { readOnline } from "@/client/online-status";
import { browserCookieJar, browserMarkStore, currentSession, hasEnded, type CookieJar, type MarkStore, type SessionMark } from "@/client/session-marks";

export const OPEN_KEY_PREFIX = "ductura.editor.open:";
/** The workspace frame of one work (course, title, deadlines, state), so the host page can mount the editor offline. */
export const FRAME_KEY_PREFIX = "ductura.editor.frame:";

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
  const store = browserMarkStore() as OpenStore | null;
  const jar = browserCookieJar();
  const online = () => typeof window === "undefined" || readOnline(globalThis.window);
  return { store, person: () => pagePerson() ?? offlineDevicePerson(store, jar, online()), jar };
}

const SCOPE = /^[0-9a-f]{64}$/;

/**
 * NF-S-OFFLINE-WEB-2: the person the last answered session read of this browser confirmed (the opaque scope), kept
 * so a cold start can tell whether the owner mark is still that person. Not kept and not a note (device-forget.ts):
 * a sign-out removes it.
 */
export const PERSON_KEY = "ductura.editor.person";

/** After a session read answered: records its person, or forgets the record for an answer without one. */
export function noteConfirmedPerson(store: OpenStore | null, scope: string | null): void {
  if (store === null) return;
  try {
    if (scope !== null && SCOPE.test(scope)) store.setItem(PERSON_KEY, scope);
    else store.removeItem(PERSON_KEY);
  } catch {
    // Without the record a cold start names nobody.
  }
}

/**
 * NF-S-OFFLINE-WEB-2: the person of a page that confirmed nobody because the browser started without a network
 * (the session read cannot answer): the person this browser's owner mark names, only while the browser reports no
 * network, the last session read of this browser confirmed that same person and the session the editor recorded last
 * is still current. A sign-out removes the mark and ends the session
 * (device-forget.ts, session-marks.ts); another person's sign-in moves the mark and forgets the earlier person's
 * works (`rememberOpen`), so it never names anyone but the last person signed in here. Online it names nobody: a
 * page with a network confirms its person from the server.
 */
export function offlineDevicePerson(store: OpenStore | null, jar: CookieJar | null, online: boolean): string | null {
  if (online || store === null) return null;
  try {
    const owner = store.getItem(DEVICE_OWNER_KEY);
    if (owner === null || !SCOPE.test(owner)) return null;
    // Another person who signed in here since, even only to the home, is the last person confirmed: nobody then.
    if (store.getItem(PERSON_KEY) !== owner) return null;
    const current = currentSession(store as MarkStore);
    // The editor records the session of every work it opens (SessionObserver); a sign-out removes that mark.
    return current === null || hasEnded(store as MarkStore, current, jar) ? null : owner;
  } catch {
    return null;
  }
}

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

/** The scope an open or frame entry was written for; null when it has none. */
function scopeOf(raw: string | null): string | null {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    const scope = typeof value === "object" && value !== null ? (value as { scope?: unknown }).scope : null;
    return typeof scope === "string" && SCOPE.test(scope) ? scope : null;
  } catch {
    return null;
  }
}

/** After an online open: remembers it, and forgets every work and frame remembered for another person. */
export function rememberOpen(assignmentId: string, open: RememberedOpen, store: OpenStore | null): void {
  if (store === null) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && (key.startsWith(OPEN_KEY_PREFIX) || key.startsWith(FRAME_KEY_PREFIX))) keys.push(key);
    }
    for (const key of keys) if (scopeOf(store.getItem(key)) !== open.scope) forget(store, key);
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

/** The two reads of the host page, cut down to this one work: its course with only its row, and only its work row. */
export type RememberedFrame = {
  readonly assignments: { readonly courses: readonly object[] };
  readonly work: { readonly assignments: readonly object[] };
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const sameId = (value: unknown, assignmentId: string) => typeof value === "string" && value.toLowerCase() === assignmentId.toLowerCase();

// Only the fields the host page reads (editorWorkRead, practiceOf, workKindOf, pageKindOf, courseIdOf);
// anything else the server adds to these records is never kept.
const COURSE_FIELDS = ["id", "name"] as const;
const ASSIGNMENT_FIELDS = ["id", "title", "dueAt", "extendedDueAt", "workType", "noticeFirst", "isPractice", "workKind", "documentKind"] as const;
const ROW_FIELDS = ["assignmentId", "workState"] as const;

function pick(value: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const field of fields) {
    const given = value[field];
    if (given === null || ["string", "number", "boolean"].includes(typeof given)) kept[field] = given;
  }
  return kept;
}

/** This work's part of the two reads, cut to the fields the page reads; null when either does not name it. */
export function frameOf(assignmentId: string, assignments: unknown, work: unknown): RememberedFrame | null {
  if (!isObject(assignments) || !Array.isArray(assignments.courses) || !isObject(work) || !Array.isArray(work.assignments)) return null;
  const row = work.assignments.find((w) => isObject(w) && sameId(w.assignmentId, assignmentId));
  for (const course of assignments.courses) {
    if (!isObject(course) || !Array.isArray(course.assignments)) continue;
    const own = course.assignments.find((a) => isObject(a) && sameId(a.id, assignmentId));
    if (!isObject(own)) continue;
    if (!isObject(row)) return null;
    const kept = { ...pick(course, COURSE_FIELDS), assignments: [pick(own, ASSIGNMENT_FIELDS)] };
    return { assignments: { courses: [kept] }, work: { assignments: [pick(row, ROW_FIELDS)] } };
  }
  return null;
}

/** After an online read of the host page: keeps this work's frame for the person this page confirmed. */
export function rememberFrame(assignmentId: string, frame: RememberedFrame | null, deps: OfflineOpenDeps): void {
  const { store } = deps;
  const person = deps.person();
  if (store === null || person === null || frame === null) return;
  try {
    store.setItem(`${FRAME_KEY_PREFIX}${assignmentId}`, JSON.stringify({ scope: person, frame }));
  } catch {
    // Without storage the frame does not open offline; nothing else changes.
  }
}

/**
 * The kept frame of `assignmentId`, under the same gate as the work itself: only when the work is
 * remembered for that same person and would open offline for this page. Otherwise both are forgotten.
 */
export function offlineFrame(assignmentId: string, deps: OfflineOpenDeps): RememberedFrame | null {
  const { store } = deps;
  if (store === null) return null;
  const key = `${FRAME_KEY_PREFIX}${assignmentId}`;
  try {
    const raw = store.getItem(key);
    if (raw === null) return null;
    const scope = scopeOf(raw);
    const frame = (JSON.parse(raw) as { frame?: unknown }).frame;
    const kept = isObject(frame) ? frameOf(assignmentId, frame.assignments, frame.work) : null;
    const open = scope === null || kept === null ? null : offlineOpen(assignmentId, deps);
    if (open !== null && open.scope === scope) return kept;
    forget(store, key);
    return null;
  } catch {
    forget(store, key);
    return null;
  }
}

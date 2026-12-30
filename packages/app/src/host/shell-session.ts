import { journalController } from "../../../../src/client/shell-cache";
import { browserTransport, readSession, type SessionRead } from "../../../../src/client/api.ts";
import { announceEnded } from "../../../../src/client/logout-request.ts";
import { resumeJournal } from "../../../editor-core/src/journal/session-key";
import { DEVICE_OWNER_KEY } from "../../../../src/client/device-forget";
import { currentSession, hasEnded, browserMarkStore, endAfterLogout, type MarkStore, type SessionMark } from "../../../../src/client/session-marks.ts";
import { journalScopeOf, sessionTagOf } from "../../../../src/components/editor/EditorPage.scope.ts";

let mark: SessionMark | null = null;
let person: string | null = null;

/** Whose sessions the shell last read in this browser: the person's opaque scope, that person's tags and the time of the read. */
const PERSON_KEY = "ductus-session-person";
const TAG_LIMIT = 16;
type PersonRecord = { scope: string; tags: string[]; at: number };

function readPerson(store: MarkStore): PersonRecord | null {
  try {
    const raw: unknown = JSON.parse(store.getItem(PERSON_KEY) ?? "null");
    if (typeof raw !== "object" || raw === null) return null;
    const { scope, tags, at } = raw as Record<string, unknown>;
    return typeof scope === "string" && Array.isArray(tags) && typeof at === "number"
      ? { scope, tags: tags.filter((tag): tag is string => typeof tag === "string"), at } : null;
  } catch {
    return null;
  }
}

/**
 * A sign-in can replace the cookie without a sign-out. The first page another person opens ends the earlier person's
 * sessions here, for every tab. A new session of the same person ends nothing: the work in the other tabs goes on.
 */
export function notePerson(scope: string, { tag, at }: SessionMark, store = browserMarkStore(), announce = announceEnded): void {
  if (store === null) return;
  const last = readPerson(store);
  // A slower answer from before the other person's sign-in says nothing about now.
  if (last !== null && last.scope !== scope && last.at > at) return;
  const same = last?.scope === scope;
  if (last !== null && !same) {
    // The session just read is alive, whatever the record says of its tag.
    for (const ended of last.tags.filter((other) => other !== tag)) for (const done of endAfterLogout(store, ended)) announce(done);
  }
  const tags = [...(same ? last.tags.filter((other) => other !== tag) : []), tag].slice(-TAG_LIMIT);
  try {
    store.setItem(PERSON_KEY, JSON.stringify({ scope, tags, at } satisfies PersonRecord));
  } catch {
    // Without storage the next sign-in ends nobody here; a sign-out still does.
  }
}

/**
 * The session of the shell, with its mark kept for this page only. It is not written as the browser's current session:
 * that record also says whose works may open without a network, and only the editor sets it.
 */
export async function readShellSession(transport = browserTransport): Promise<SessionRead> {
  const at = Date.now();
  let tag: string | null = null;
  let scope: string | null = null;
  const read = await readSession({
    async fetchImpl(input, init) {
      const response = await transport(input, init);
      if (response.status === 200) {
        const body: unknown = await response.clone().json().catch(() => null);
        tag = sessionTagOf(body);
        scope = journalScopeOf(body);
      }
      return response;
    },
  });
  mark = tag !== null && read.kind === "signedIn" ? { tag, at } : null;
  person = mark === null ? null : scope;
  if (mark !== null && scope !== null) notePerson(scope, mark);
  if (read.kind === "unavailable" && !read.noRole && typeof navigator !== "undefined" && navigator.onLine === false) {
    const store = browserMarkStore();
    const recorded = currentSession(store);
    if (store && recorded) {
      try {
        const owner = store.getItem(DEVICE_OWNER_KEY);
        if (owner) await resumeJournal(owner, recorded.tag, () =>
          navigator.onLine === false && store.getItem(DEVICE_OWNER_KEY) === owner &&
          currentSession(store)?.tag === recorded.tag && !hasEnded(store, recorded), journalController());
      } catch { /* Stay locked when device state cannot be verified. */ }
    }
  }
  return read;
}

/** The opaque scope of the person this page was opened by; null without one. */
export function shellScope(): string | null {
  return person;
}

/** The mark of the session this page was opened under; null without one. */
export function shellSession(): SessionMark | null {
  return mark;
}

// NF-S-OFFLINE-WEB-2: the student's desk without a network. It offers only the works this person already opened on
// this device: a work remembered here for that person (offline-open.ts: same person, session not ended) whose kept
// frame names it, and whose text is in that person's own journal (AtomicDexieJournal.peekDocuments). A work never
// opened here, another person's work and a work whose text is not on the device are not offered. Nothing is read
// from the server and nothing is written: the remembered entries are only checked (an entry that fails its gate is
// forgotten, as offlineOpen always does).
import { AtomicDexieJournal } from "../../../../../editor-core/src/journal/atomic-dexie-journal.ts";
import {
  browserOfflineDeps, OPEN_KEY_PREFIX, offlineFrame, offlineOpen, type OfflineOpenDeps,
} from "../../../../../../src/components/editor/offline-open.ts";

/** One work the desk offers offline: its id, and the title and course its kept frame names. */
export type OfflineWork = { readonly assignmentId: string; readonly title: string; readonly course: string | null };

export type OfflineDeskRead =
  /** No person may open anything offline on this page (signed out, another person's mark, a network). */
  | { readonly kind: "nobody" }
  /** The device's journal could not be read: never shown as "nothing here". */
  | { readonly kind: "unreadable" }
  | { readonly kind: "works"; readonly works: readonly OfflineWork[] };

export type OfflineDeskDeps = {
  readonly offline: OfflineOpenDeps;
  /** The documents whose text the person's journal holds on this device. */
  readonly peek: (scope: string) => Promise<readonly string[]>;
};

export function browserDeskDeps(): OfflineDeskDeps {
  return { offline: browserOfflineDeps(), peek: (scope) => AtomicDexieJournal.peekDocuments(scope) };
}

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);

/** The title and course of the kept frame; null when the frame does not name the work's title. */
function named(assignmentId: string, offline: OfflineOpenDeps): Omit<OfflineWork, "assignmentId"> | null {
  const frame = offlineFrame(assignmentId, offline);
  const course = frame?.assignments.courses[0] as { name?: unknown; assignments?: readonly { title?: unknown }[] } | undefined;
  const title = text(course?.assignments?.[0]?.title);
  return title === null ? null : { title, course: text(course?.name) };
}

/** The ids of every work remembered on this device, read before any entry is checked (a check may forget one). */
function rememberedIds(offline: OfflineOpenDeps): string[] {
  const { store } = offline;
  if (store === null) return [];
  const ids: string[] = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && key.startsWith(OPEN_KEY_PREFIX) && key.length > OPEN_KEY_PREFIX.length) ids.push(key.slice(OPEN_KEY_PREFIX.length));
    }
  } catch {
    return [];
  }
  return ids;
}

/** What the desk offers without a network, for the person of this page. */
export async function readOfflineDesk(deps: OfflineDeskDeps): Promise<OfflineDeskRead> {
  const person = deps.offline.person();
  if (person === null) return { kind: "nobody" };
  const remembered: { assignmentId: string; documentId: string }[] = [];
  for (const assignmentId of rememberedIds(deps.offline)) {
    const open = offlineOpen(assignmentId, deps.offline);
    if (open !== null && open.scope === person) remembered.push({ assignmentId, documentId: open.documentId });
  }
  let held: ReadonlySet<string>;
  try {
    held = new Set(await deps.peek(person));
  } catch {
    return { kind: "unreadable" };
  }
  const works: OfflineWork[] = [];
  for (const { assignmentId, documentId } of remembered) {
    if (!held.has(documentId)) continue;
    const name = named(assignmentId, deps.offline);
    if (name !== null) works.push({ assignmentId, ...name });
  }
  works.sort((a, b) => a.title.localeCompare(b.title, "hr") || a.assignmentId.localeCompare(b.assignmentId));
  return { kind: "works", works };
}

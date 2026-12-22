// INT-16: the browser's side of the check in newer-local.ts. The device's journal is read (never
// written) under the person's scope, within the same limit as the sign-out's read; a scope, a store
// or a read that is missing may suppress the initial warning, but cannot confirm a later save.
import { withinHoldLimit } from "../../../../../../../src/client/logout-hold";
import { readJournalScope } from "../../../../../../../src/components/editor/EditorPage.scope";
import { readWork } from "../../../../../../../src/components/student/Submission";
import { AtomicDexieJournal } from "../../../../../../../packages/editor-core/src/journal/atomic-dexie-journal";
import { waitForLatest, type Confirmed } from "./newer-local";

/** How long "Pošalji najprije zadnju verziju" waits for the server to confirm it, and how often it looks. */
export const LATEST_LIMIT_MS = 20_000;
export const LATEST_EVERY_MS = 1_000;

async function deviceHold(documentId: string): Promise<boolean | null> {
  if (typeof indexedDB === "undefined" || !indexedDB) return null;
  const read = await readJournalScope().catch(() => null);
  if (read === null || read.kind !== "scope") return null;
  return withinHoldLimit<boolean | null>(() => AtomicDexieJournal.peekDocumentHold(read.scope, documentId), null);
}

/** INT-16: an unavailable journal does not block the initial choice to submit a confirmed version. */
export async function deviceHasNewer(documentId: string): Promise<boolean> {
  return (await deviceHold(documentId)) ?? false;
}

/** The revision the server confirmed for the newest version, or null once the limit has passed. */
export function sendLatestFromDevice(assignmentId: string, confirmed: Confirmed): Promise<Confirmed | null> {
  return waitForLatest(confirmed, {
    hasNewer: deviceHold,
    readConfirmed: async () => {
      const work = await readWork(assignmentId);
      return work.kind === "ready" ? { documentId: work.documentId, revision: work.revision } : null;
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
    limitMs: LATEST_LIMIT_MS,
    everyMs: LATEST_EVERY_MS,
  });
}

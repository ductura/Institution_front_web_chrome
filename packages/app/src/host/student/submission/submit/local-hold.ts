// INT-16: the browser's side of the check in newer-local.ts. The device's journal is read (never
// written) under the person's scope, within the same limit as the sign-out's read; a scope, a store
// or a read that is missing may suppress the initial warning, but cannot confirm a later save.
import { withinHoldLimit } from "../../../../../../../src/client/logout-hold";
import { readJournalScope } from "../../../../../../../src/components/editor/EditorPage.scope";
import { blocksIn, readWork } from "../../../../../../../src/components/student/Submission";
import { AtomicDexieJournal } from "../../../../../../../packages/editor-core/src/journal/atomic-dexie-journal";
import { wordCount } from "./model";
import { waitForLatest, type Confirmed } from "./newer-local";

/** How long "Pošalji najprije zadnju verziju" waits for the server to confirm it, and how often it looks. */
export const LATEST_LIMIT_MS = 20_000;
export const LATEST_EVERY_MS = 1_000;

async function peek<T>(read: (scope: string) => Promise<T>): Promise<T | null> {
  if (typeof indexedDB === "undefined" || !indexedDB) return null;
  const answer = await readJournalScope().catch(() => null);
  if (answer === null || answer.kind !== "scope") return null;
  return withinHoldLimit<T | null>(() => read(answer.scope), null);
}

const deviceHold = (documentId: string) => peek<boolean>((scope) => AtomicDexieJournal.peekDocumentHold(scope, documentId));

/** INT-16: an unavailable journal does not block the initial choice to submit a confirmed version. */
export async function deviceHasNewer(documentId: string): Promise<boolean> {
  return (await deviceHold(documentId)) ?? false;
}

/**
 * OPORAVAK-SLANJA: what this device holds beside the server's version. "pending": newer text on its way;
 * "undelivered": newer text the server does not take until the author chooses; "unknown": it could not be read.
 */
export type DeviceText = { readonly kind: "clear" | "pending" | "unknown" } | { readonly kind: "undelivered"; readonly words: number };

export async function deviceText(documentId: string): Promise<DeviceText> {
  const read = await peek((scope) => AtomicDexieJournal.peekDocumentText(scope, documentId));
  if (read === null) return { kind: "unknown" };
  if (read.undelivered === null) return { kind: read.held ? "pending" : "clear" };
  const nodes = blocksIn(read.undelivered);
  return nodes === null ? { kind: "unknown" } : { kind: "undelivered", words: wordCount(nodes) };
}

/** Step 3 offers to send the newest version first only when it can still be sent; the other text is asked about on step 4. */
export async function deviceHasPending(documentId: string): Promise<boolean> {
  return (await deviceText(documentId)).kind === "pending";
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

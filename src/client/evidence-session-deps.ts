/**
 * F-8 3d-2c2: the browser adapters of `EvidenceSession`, joined here so that
 * `src/components/` imports no adapter directly (Backend #711 c.6392614020,
 * B2): the open route, the browser replayer, the drain runner over the
 * evidence transport with receipts verified only under the keys of the
 * opened work, and the browser's network signal.
 *
 * Ported from Ductus 0cdb0f1 (WEB-38 2/2). The differences from the source:
 * - every request goes through `createApi` (evidence-ingest.ts), so the
 *   default transport is `browserTransport` of api.ts, and the commit route
 *   is known by the end of its path, since createApi hands over a full URL
 *   under the contract's prefix, not the Ductus path itself;
 * - imports are relative (`@/` of Ductus is not an import of the client), and
 *   the window is `globalThis.window`, as in online-status.ts, for
 *   no-direct-api.test.ts.
 */

import type { EvidenceSessionDeps } from "../components/editor/evidence-session";
import { computeInThread, replayerFor, workerCompute } from "../../packages/editor-core/src/editor/evidence-compute";
import { budgetedPause } from "../../packages/editor-core/src/editor/main-thread-pause";
import type { VerifiedWorkOpening } from "../../packages/editor-core/src/serverSync/work-opening";
import type { QueuedTransaction } from "../../packages/editor-core/src/sync/journal-types";
import { createDrainRunner, type DrainJournal } from "../../packages/editor-core/src/sync/runner/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "../../packages/editor-core/src/sync/runner/evidence-transport";

import { browserTransport, createApi, responseMatches } from "./api";
import { postParagraphRestore, postRevisionRestore } from "./revision-restore";
// SKP-8: the tab's one commit protocol state, shared with the sheet and slides pages.
import { tabCommitProtocol } from "../../packages/app/src/host/editor/evidence-protocol";

import { openWork, type FetchLike } from "./evidence-ingest";
import { startEvidenceWorker } from "./evidence-worker-start";
import { readOnline, type OnlineSource } from "./online-status";

/** The commit route: its operation and the end of its path. */
const COMMIT_OPERATION = "evidence.commit.post";
const COMMIT_ROUTE = "/evidence/commit";
const COMMIT_FOUR_ROUTE = "/evidence/commit/v4";
const COMMIT_PASTE_ROUTE = "/evidence/commit/paste";

/** Whether a request createApi makes goes to the commit route; anything unreadable does not. */
function isCommitRoute(input: string): boolean {
  try {
    const path = new URL(input, "https://route.invalid").pathname;
    // ED-D-VEZA: a segment with an AI transfer goes to the v4 commit, the same route with the same answers.
    // PASTE-IZVOR: and one that names the source of a paste to the paste commit.
    return path.endsWith(COMMIT_ROUTE) || path.endsWith(COMMIT_FOUR_ROUTE) || path.endsWith(COMMIT_PASTE_ROUTE);
  } catch {
    return false;
  }
}

/**
 * WEB-38 (#105 review): whether a commit 409 is exactly the contract's
 * `not_accepting`, read as createApi reads an error body of a protocol route
 * (JSON content type, the declared shape for the status, nothing more). An
 * answer createApi would not read, an unknown field included, closes nothing.
 */
async function declaredNotAccepting(response: Response): Promise<boolean> {
  if (!response.headers.get("content-type")?.startsWith("application/json")) return false;
  try {
    const bytes = await response.clone().arrayBuffer();
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return responseMatches(COMMIT_OPERATION, 409, body, bytes.byteLength)
      && (body as { status?: unknown }).status === "not_accepting";
  } catch {
    return false;
  }
}

/**
 * 3d-2c2a §4, O1 (a) (#476 c.6397490151): the commit client maps a 409
 * `not_accepting` to the same drain outcome as a 404, so this wrapper tells
 * the session apart before the response goes on, unread, to the commit
 * client. Only the commit route counts: a `not_accepting` from the open route
 * is an assignment not open yet.
 *
 * F-155: the commit route says `not_accepting` for three reasons (BACKEND
 * 4.13): a submission, a current version not acknowledged, or one not open
 * yet. So the 409 alone closes nothing: `isSubmitted` asks the server again,
 * and only its "submitted" closes the session by submission. An unknown
 * answer leaves the session as it is; nothing is ever offered for deletion on
 * a guess. The response waits for that answer, so the session knows before
 * the drain hears the outcome, as before, but never longer than
 * `confirmWithinMs` (Codex r4384309111): an open route that does not answer
 * counts as unknown, so the drain, and sign-out waiting on it, goes on.
 */
export const SUBMISSION_CONFIRM_MS = 5_000;
/** An owed annotation remains in the journal when its endpoint does not answer. */
export const RESTORE_LABEL_TIMEOUT_MS = 20_000;

export function watchClosedBySubmission(
  fetchImpl: FetchLike,
  isSubmitted: () => Promise<boolean>,
  confirmWithinMs: number = SUBMISSION_CONFIRM_MS,
): {
  fetchImpl: FetchLike;
  watch: NonNullable<EvidenceSessionDeps["watchSubmission"]>;
} {
  const listeners = new Set<() => void>();
  const confirmed = async (): Promise<boolean> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<false>((resolve) => { timer = setTimeout(() => resolve(false), confirmWithinMs); });
    try {
      return await Promise.race([isSubmitted().then((yes) => yes === true, () => false), late]);
    } finally {
      clearTimeout(timer);
    }
  };
  const wrapped: FetchLike = async (input, init) => {
    const response = await fetchImpl(input, init);
    if (isCommitRoute(input) && response.status === 409 && await declaredNotAccepting(response)
      && await confirmed()) {
      for (const listener of [...listeners]) listener();
    }
    return response;
  };
  return {
    fetchImpl: wrapped,
    watch: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** A request this tab did not make: its sign-in is no longer the browser's. */
export class SignedOutError extends Error {
  constructor() {
    super("signed_out");
    this.name = "SignedOutError";
  }
}

/**
 * Asks `current()` right before every request (F-154, the F-093 pattern of
 * `comments.ts` and the live publisher): once it is false nothing is sent and
 * the call throws. The open route then reads `unavailable` and the drain a
 * lost answer (`transport_error`), so no row is ever refused without an
 * answer of the server.
 */
export function guardedFetch(fetchImpl: FetchLike, current: () => boolean): FetchLike {
  return (input, init) => (current() ? fetchImpl(input, init) : Promise.reject(new SignedOutError()));
}

export type BrowserEvidenceInput = {
  journal: EvidenceSessionDeps["journal"] & DrainJournal;
  documentId: string;
  assignmentId: string;
  /** Whether this tab's sign-in is still the browser's; asked before each request. */
  current: () => boolean;
  fetchImpl?: FetchLike;
  source?: OnlineSource;
  /**
   * PIL-K-SPREMANJE-V3: 3 for a sheet built with the v3 schema, 4 for one
   * built with the v4 schema (KR-V4-WEB); absent keeps every v1 adapter.
   */
  schemaVersion?: 3 | 4 | 5;
};

/**
 * The drain's journal for a v3 or v4 work: its rows are read under the verified
 * opening, as the journal holds a v3 or v4 snapshot only under it.
 */
export function drainJournalFor(journal: DrainJournal & EvidenceSessionDeps["journal"], verified: VerifiedWorkOpening): DrainJournal {
  return {
    beginSend: (documentId, sent) => journal.beginSend(documentId, sent),
    recordAnswer: (documentId, sent, outcome, state) => journal.recordAnswer(documentId, sent, outcome, state),
    read: (documentId) => journal.readEvidence(documentId, verified) as ReturnType<DrainJournal["read"]>,
  } as DrainJournal;
}

export function browserEvidenceSessionDeps(input: BrowserEvidenceInput): EvidenceSessionDeps {
  const fetchImpl = guardedFetch(input.fetchImpl ?? browserTransport, input.current);
  const source = input.source ?? globalThis.window;
  const open = () => openWork(input.assignmentId, fetchImpl);
  // PERF-2: a flush gives the page a frame every 25 ms of work; a hidden page needs none.
  const pause = budgetedPause({ skip: () => globalThis.document?.hidden === true });
  const replayer = replayerFor(input.schemaVersion);
  // PERF-6: the hashing and replay of a save run in the evidence worker; without one (or once it fails) on this thread.
  const local = computeInThread(replayer, pause);
  const compute = typeof Worker === "undefined" ? local : workerCompute(startEvidenceWorker, input.schemaVersion, local);
  // F-155: only the open route's own "submitted" closes the session by submission.
  const closed = watchClosedBySubmission(fetchImpl, async () => {
    const outcome = await open();
    return outcome.status === "opened" && outcome.work.submitted;
  });
  return {
    journal: input.journal,
    documentId: input.documentId,
    recordRestore: async (fromRevision, revision, blockId) => {
      if (!input.current()) return "retry";
      const controller = new AbortController();
      const api = createApi({ fetchImpl: (request, init) => fetchImpl(String(request), { ...init, signal: controller.signal }) });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          blockId === undefined ? postRevisionRestore(input.documentId, fromRevision, revision, api)
            : postParagraphRestore(input.documentId, fromRevision, revision, blockId, api),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => { controller.abort(); resolve(null); }, RESTORE_LABEL_TIMEOUT_MS);
          }),
        ]);
        if (!input.current() || result === null) return "retry";
        if (result.kind === "recorded") return "recorded";
        // The server will never take this label (no matching revision, no such work, an input it refuses).
        return result.kind === "notMatched" || result.kind === "rejected" ? "final" : "retry";
      } finally { clearTimeout(timer); }
    },
    open,
    replayer,
    pause,
    compute,
    createRunner: (work, verified) => createDrainRunner<QueuedTransaction>({
      journal: verified ? drainJournalFor(input.journal, verified) : input.journal,
      transport: verified
        ? createEvidenceTransport(closed.fetchImpl, tabCommitProtocol, verified)
        : createEvidenceTransport(closed.fetchImpl, tabCommitProtocol),
      verifyFor: evidenceVerifierFor(work),
    }),
    ...(input.schemaVersion === 3 || input.schemaVersion === 4 || input.schemaVersion === 5 ? { schemaVersion: input.schemaVersion } : {}),
    watchSubmission: closed.watch,
    storedProfile: (meta) => meta?.evidenceProfileId ?? null,
    network: {
      online: () => readOnline(source),
      onOnline: (listener) => {
        source.addEventListener("online", listener);
        return () => source.removeEventListener("online", listener);
      },
      // WEB-SAVE-STATUS-OFFLINE-UZROK: a step in flight stops showing SYNCING when the network goes.
      onOffline: (listener) => {
        source.addEventListener("offline", listener);
        return () => source.removeEventListener("offline", listener);
      },
    },
  };
}

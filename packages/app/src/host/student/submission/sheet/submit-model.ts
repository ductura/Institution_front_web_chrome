// The open answer names the document, not its assignment. Bind the two through the student's own works.
import { createApi, transportWithin } from "../../../../../../../src/client/api";
import { openedWorkFrom } from "../../../../../../../src/client/evidence-ingest";
import { withinHoldLimit } from "../../../../../../../src/client/logout-hold";
import { browserMarkStore, hasEnded } from "../../../../../../../src/client/session-marks";
import { readSubmissionState, type LocalCall, type SubmitInput, type SubmissionRead, type SubmitOutcome } from "../../../../../../../src/client/submission";
import { readJournalScope } from "../../../../../../../src/components/editor/EditorPage.scope";
import { AtomicDexieJournal } from "../../../../../../editor-core/src/journal/atomic-dexie-journal";
import { sheetOf, verifySheetWorkOpening } from "../../../../../../editor-core/src/serverSync/work-opening";
import { summarizeSheet, type SheetSummary } from "./model";

export type Target = SubmitInput & {
  kind: "ready"; hash: string; head: string; dueAt: string; sequence: number; summary: SheetSummary;
};
export type SheetRead = Target | { kind: "unavailable" | "signedOut" | "submitted" | "empty" };
export const bounded = transportWithin(30_000);
export const local: LocalCall = (_id, { params }) =>
  createApi({ fetchImpl: bounded })("student.submission.get", { params, query: undefined, body: undefined });
export const stateOf = (assignmentId: string) => readSubmissionState(local, assignmentId);

const unavailable = { kind: "unavailable" } as const;

export async function readTarget(assignmentId: string, call = createApi({ protocol: "1", fetchImpl: bounded })): Promise<SheetRead> {
  try {
    const [opened, list] = await Promise.all([
      call("evidence.open.post", { params: undefined, query: undefined, body: { assignmentId } }),
      call("student-work.works.get", { params: undefined, query: undefined, body: undefined }),
    ]);
    if (!opened.ok || !list.ok) return opened.status === 401 || list.status === 401 ? { kind: "signedOut" } : unavailable;
    const rows = list.body.works.filter((row) => row.assignmentId === assignmentId);
    const row = rows[0];
    if (!row || rows.length !== 1 || row.noticeChangedSinceSeen || (row.workKind !== undefined && row.workKind !== "spreadsheet")
        || opened.body.workKind !== "spreadsheet" || opened.body.sheetSchemaVersion !== 1) return unavailable;
    const work = openedWorkFrom(opened.body);
    if (!work || row.workId !== work.documentId || row.revision !== work.currentRevision) return unavailable;
    if (work.submitted || row.state === "submitted") return { kind: "submitted" };
    const checked = await verifySheetWorkOpening(row.workId, work);
    const doc = checked && sheetOf(checked);
    if (!doc) return unavailable;
    if (work.currentRevision === 0) return { kind: "empty" };
    if (!work.headSegmentHash || work.lastSequenceTo < 1) return unavailable;
    return {
      kind: "ready", assignmentId, documentId: work.documentId, revision: work.currentRevision,
      hash: work.documentHash, head: work.headSegmentHash, dueAt: row.dueAt, sequence: work.lastSequenceTo, summary: summarizeSheet(doc),
    };
  } catch {
    return unavailable;
  }
}

export function unchanged(target: Target, read: SheetRead): boolean {
  return read.kind === "ready" && target.assignmentId === read.assignmentId && target.documentId === read.documentId
    && target.revision === read.revision && target.hash === read.hash && target.head === read.head && target.sequence === read.sequence && target.dueAt === read.dueAt;
}

// Discarded copies are not unsent edits. The journal includes pending saves, restores and unresolved choices.
export type Hold = "pending" | "unknown" | "busy";
// Same writer lock as SheetPage: an open grid can have an edit that has not reached IndexedDB yet.
export async function withSettledSheet<T>(documentId: string, run: () => Promise<T>): Promise<T | Hold> {
  const who = await readJournalScope({ transport: bounded }).catch(() => null);
  if (who?.kind !== "scope" || !navigator.locks || !globalThis.indexedDB) return "unknown";
  return navigator.locks.request(`ductus-journal:${who.scope}:${documentId}`, { ifAvailable: true }, async (lock): Promise<T | Hold> => {
    if (!lock) return "busy";
    const peek = await withinHoldLimit(() => AtomicDexieJournal.peekDocumentText(who.scope, documentId), null);
    if (!peek || hasEnded(browserMarkStore(), who.session)) return "unknown";
    if (peek.held || peek.undelivered !== null) return "pending";
    return run();
  });
}

export const hasHold = async (id: string) => await withSettledSheet(id, async () => false) !== false;

export function forTarget<T extends SubmissionRead | SubmitOutcome>(target: Target, answer: T): T | { kind: "nepoznato" } {
  const state = answer.kind === "stanje" ? answer.state : answer;
  if (state.kind === "potvrdeno" || state.kind === "predano") {
    const p = state.receipt.payload;
    if (p.assignmentId !== target.assignmentId || p.documentId !== target.documentId || p.revision !== target.revision
        || p.artifactSha256 !== target.hash || p.evidenceHeadSegmentHash !== target.head) return { kind: "nepoznato" };
  }
  return answer;
}

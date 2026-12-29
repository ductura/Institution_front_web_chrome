import type { InsertionRequest } from "@/client/replay-record/checked-insertions";
import { loadSubmittedVersion, loadTeacherReceiptReplay } from "@/client/replay-record/submitted-replay";
import type { ReplayOutcome, ShowBeginning } from "@/client/replay";
import type { ReplayProgress } from "@/client/replay-record/replay-timeline";
import { readSubmittedWork } from "../editor/mentor/work-state/submitted-work-read";

export type ReceiptScope = { role: "student"; assignmentId: string } | { role: "teacher" };

export async function readReceiptReplay(
  documentId: string, revision: number, scope: ReceiptScope, current: () => boolean,
  showBeginning?: ShowBeginning, progress?: ReplayProgress, insertions?: InsertionRequest,
): Promise<ReplayOutcome> {
  if (!current()) return { kind: "signedOut" };
  if (!Number.isSafeInteger(revision) || revision < 0) return { kind: "unavailable" };
  if (scope.role === "teacher") return loadTeacherReceiptReplay(documentId, revision, current, undefined, undefined, showBeginning, progress, insertions);
  if (!scope.assignmentId) return { kind: "unavailable" };
  const submission = await readSubmittedWork(scope.assignmentId);
  if (!current() || submission.kind === "session-expired") return { kind: "signedOut" };
  if (submission.kind !== "potvrdeno" || submission.receipt.payload.assignmentId !== scope.assignmentId) {
    return { kind: "unavailable" };
  }
  return loadSubmittedVersion(documentId, revision, submission.receipt, { role: "student", assignmentId: scope.assignmentId },
    current, undefined, showBeginning, undefined, progress, insertions);
}

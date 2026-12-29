import { createApi, type ApiOptions } from "../api";
import type { SubmissionReceipt } from "../submission";

export type HistoryScope =
  | { role: "teacher"; assignmentId: string; studentId: string }
  | { role: "student"; assignmentId: string };

export type EarlierReceipt = { kind: "ready"; receipt: SubmissionReceipt } | { kind: "signedOut" | "unavailable" };

const failed = (status = 0): EarlierReceipt => ({ kind: status === 401 ? "signedOut" : "unavailable" });

function historyOf(scope: HistoryScope, options: ApiOptions) {
  const call = createApi(options);
  const { assignmentId } = scope;
  return scope.role === "teacher"
    ? call("teacher.submission-history.get", { params: { assignmentId, studentId: scope.studentId }, query: undefined, body: undefined })
    : call("student.submission-history.get", { params: { assignmentId }, query: undefined, body: undefined });
}

/**
 * The receipt of a version submitted before the current one, from the submission
 * history (ARH-R1). A withdrawn submission is not a submitted version. A revision
 * submitted more than once is its latest attempt, as on the version route. An
 * unclear history or a version with no receipt is `unavailable`, never a guess;
 * the caller still checks the receipt's digest, head and final document.
 */
export async function readEarlierReceipt(
  documentId: string, revision: number, scope: HistoryScope, options: ApiOptions = {}, onMissing?: () => void,
): Promise<EarlierReceipt> {
  try {
    const history = await historyOf(scope, options);
    if (!history.ok) return failed(history.status);
    const events = history.body.events;
    if (new Set(events.map((event) => event.id)).size !== events.length) return failed();
    const withdrawn = new Set(events.filter((event) => event.kind === "withdrawal").map((event) => event.submissionId));
    const submitted = events.flatMap((event) => event.kind === "submission" && !withdrawn.has(event.submissionId) ? [event] : []);
    if (new Set(submitted.map((event) => event.submissionId)).size !== submitted.length ||
        new Set(submitted.map((event) => event.attempt)).size !== submitted.length) return failed();
    const chosen = submitted.filter((event) => event.revision === revision).sort((a, b) => b.attempt - a.attempt)[0];
    const receipt = chosen?.receipt;
    if (!chosen) onMissing?.();
    if (!chosen || !receipt) return failed();
    const { payload } = receipt;
    // A team's receipt may name another member, so only the teacher's read, asked for one student, compares the person.
    if (payload.documentId !== documentId || payload.assignmentId !== scope.assignmentId || payload.revision !== revision ||
        payload.submissionId !== chosen.submissionId ||
        (scope.role === "teacher" && payload.principalId !== scope.studentId)) return failed();
    return { kind: "ready", receipt };
  } catch {
    return failed();
  }
}

import { createApi, type ApiOptions } from "@/client/api";
import { readTeacherReceipt } from "@/client/teacher-reads";
import type { Facts, RevisionDue } from "./model";

export type WorkAccessLost = "signedOut" | "notFound";
export type FrameRead = { kind: "ready"; facts: Facts } | { kind: WorkAccessLost | "unavailable" };

/** work.revision-due.get: the open return of the work with its deadline; null without one or when it cannot be read (nothing is guessed). */
export async function readRevisionDue(documentId: string, options?: ApiOptions): Promise<RevisionDue | null> {
  try {
    const due = await createApi(options)("work.revision-due.get", { params: { documentId }, query: undefined, body: undefined });
    if (!due.ok) return null;
    const returned = due.body.returned;
    return returned === null ? null : { round: returned.round, dueAt: returned.revisionDueAt };
  } catch {
    return null;
  }
}

/** teacher.work.get plus, for a submitted work, its receipt. Never throws. `withRevisionDue` false skips the revision-due read (the caller reads it only when a return exists, so an empty state raises no 404). */
export async function readFrame(documentId: string, options?: ApiOptions, withRevisionDue = true): Promise<FrameRead> {
  try {
    const call = createApi(options);
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (work.status === 401) return { kind: "signedOut" };
    if (!work.ok) return { kind: work.status === 403 || work.status === 404 ? "notFound" : "unavailable" };
    const b = work.body;
    if (b.documentId !== documentId) return { kind: "unavailable" };
    const revisionDue = withRevisionDue ? await readRevisionDue(documentId, options) : null;
    let receipt: Facts["receipt"] = null;
    if (b.state === "predano" || b.state === "nakon_roka") {
      const sub = await readTeacherReceipt(
        () => call("teacher.submission-receipt.get", { params: { assignmentId: b.assignmentId, studentId: b.studentId }, query: undefined, body: undefined }),
        b.assignmentId, b.studentId,
      );
      if (sub.kind === "potvrdeno" && sub.receipt.payload.documentId === documentId) {
        const p = sub.receipt.payload;
        receipt = { submissionId: p.submissionId, submittedAt: p.requestedAt, dueAt: p.dueAt, afterDeadline: p.afterDeadline, version: p.revision, record: p.evidenceRecord };
      }
    }
    return { kind: "ready", facts: {
      studentName: b.studentName, assignmentId: b.assignmentId, state: b.state,
      previousId: b.prevDocumentId, nextId: b.nextDocumentId, receipt, revisionDue,
    } };
  } catch {
    return { kind: "unavailable" };
  }
}

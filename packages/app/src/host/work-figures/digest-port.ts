// The reads of "Sažetak rada na jednoj stranici" for the student of the work: the same live text the teacher reads, and the
// words the assignment asks for and the receipt from the student's own routes (the teacher's answer only a teacher).
import { createApi } from "@/client/api";
import { readStudentNotice } from "@/client/student-notice";
import { readSubmissionState, type LocalCall } from "@/client/submission";

import { readDigestDocument, type ContextRead, type WorkDigestPort } from "../teacher/work-digest/port";

const ALWAYS = (): boolean => true;
const submission: LocalCall = async (_id, { params }) => {
  const read = await createApi()("student.submission.get", { params, query: undefined, body: undefined });
  return read.ok ? { ok: true, status: read.status, body: read.body } : { ok: false, status: read.status, code: read.code };
};

async function readRange(assignmentId: string): Promise<ContextRead["range"]> {
  const read = await readStudentNotice(assignmentId).catch(() => null);
  return read?.kind === "available" ? { wordMin: read.view.wordMin, wordMax: read.view.wordMax } : null;
}

async function readReceipt(assignmentId: string, documentId: string): Promise<ContextRead["receipt"]> {
  const read = await readSubmissionState(submission, assignmentId);
  if (read.kind === "none") return null;
  // One that still waits for its signature, or is of another work, is not this work's receipt.
  if (read.kind !== "potvrdeno" || read.receipt.payload.documentId !== documentId) return undefined;
  const { submissionId, requestedAt, dueAt, afterDeadline, revision, evidenceRecord } = read.receipt.payload;
  return { submissionId, submittedAt: requestedAt, dueAt, afterDeadline, version: revision, record: evidenceRecord };
}

export function studentDigestPort(assignmentId: string | null): WorkDigestPort {
  return {
    document: (documentId) => readDigestDocument(documentId, ALWAYS),
    context: async (documentId) => {
      if (assignmentId === null) return { range: null, receipt: undefined };
      const [range, receipt] = await Promise.all([readRange(assignmentId), readReceipt(assignmentId, documentId)]);
      return { range, receipt };
    },
  };
}

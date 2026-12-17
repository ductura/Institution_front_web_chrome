// Expose only the document identifier, never the signed payload or the student's identity.
export function receiptWork(event: { submissionId: string; revision: number; receipt?: unknown }, assignmentId: string) {
  const payload = (event.receipt as { payload?: Record<string, unknown> } | null)?.payload;
  return payload?.assignmentId === assignmentId && payload.submissionId === event.submissionId &&
    payload.revision === event.revision && typeof payload.documentId === "string" ? { documentId: payload.documentId } : {};
}

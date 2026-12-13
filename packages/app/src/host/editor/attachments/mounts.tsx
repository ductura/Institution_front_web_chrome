"use client";

// WEB-PRILOZI-ISTR: the read-only views over the live ports. The load functions are memoised on their ids, so the
// review reads once per work and again only on "Pokušaj ponovno".
import { useCallback, useMemo } from "react";

import { AttachmentsReview } from "./AttachmentsReview";
import { attachmentsHr as t } from "./messages.hr";
import { liveAttachmentsPort, liveMentorPort, type AttachmentsPort, type MentorPort } from "./port";

/** The student's submitted work: the package as the submission fixed it. */
export function SubmittedAttachments({ assignmentId, onSignedOut, port: given }: {
  assignmentId: string; onSignedOut: () => void; port?: AttachmentsPort;
}) {
  const port = useMemo(() => given ?? liveAttachmentsPort(), [given]);
  const load = useCallback(() => port.list(assignmentId), [port, assignmentId]);
  return <AttachmentsReview title={t.title} level={3} load={load} file={port.file} onSignedOut={onSignedOut} />;
}

/** The mentor's (teacher's) view of a student's attachments, on the page of what the student submitted. */
export function MentorAttachments({ assignmentId, studentId, onSignedOut, port: given }: {
  assignmentId: string; studentId: string; onSignedOut: () => void; port?: MentorPort;
}) {
  const port = useMemo(() => given ?? liveMentorPort(), [given]);
  const load = useCallback(() => port.list(assignmentId, studentId), [port, assignmentId, studentId]);
  return <AttachmentsReview title={t.mentorTitle} level={2} load={load} file={port.file} onSignedOut={onSignedOut} />;
}

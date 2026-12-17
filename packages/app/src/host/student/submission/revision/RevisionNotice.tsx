"use client";

// Steps 2 to 4 distinguish an open return of the submission from a request
// about a passage. Formal resubmission always keeps the confirmation dialog.
import { Button, StepKv, StepPanel } from "@ductura/ui";
import { useEffect, useState } from "react";

import { createApi } from "../../../../../../../src/client/api";
import { readRevisionDue } from "../../../../../../../src/client/revision-due";
import { sendRevisionStatus } from "../../../../../../../src/client/revision-send";
import { atOf } from "../steps/time";
import { readRevisionRequest, type RevisionCall, type RevisionRead } from "./contract";
import styles from "./RevisionNotice.module.css";
import { revisionText as t } from "./messages.hr";

const defaultCall = () => createApi() as unknown as RevisionCall;

export type RevisionNoticeProps = {
  readonly assignmentId: string;
  readonly workHref?: string;
  /** On the declaration step the block also asks to look at the declaration again (PR-14, option c). */
  readonly onDeclaration?: boolean;
  /** A returned submission needs the normal confirmation step. Null means already there. */
  readonly resubmitHref?: string | null;
  readonly readDue?: typeof readRevisionDue;
  readonly call?: () => RevisionCall;
  /** The send of the revision; the HTTP status it reads (200 only for a confirmed round), null when unknown. */
  readonly send?: (documentId: string) => Promise<number | null>;
};

export default function RevisionNotice({ assignmentId, workHref, onDeclaration = false, resubmitHref, readDue = readRevisionDue, call = defaultCall, send = (documentId) => sendRevisionStatus(documentId, "") }: RevisionNoticeProps) {
  const [read, setRead] = useState<RevisionRead | null>(null);
  const [attempt, retry] = useState(0);
  const [route, setRoute] = useState<"whole" | "passage" | "unknown">("unknown");
  const [sending, setSending] = useState<"idle" | "sending" | number | null>("idle");
  useEffect(() => {
    let live = true;
    setRead(null);
    setSending("idle");
    void readRevisionRequest(call(), assignmentId).then(async (next) => {
      if (!live) return;
      // The notification alone cannot distinguish a return of the submission from
      // an individual revision request. Only the latter uses revision-send.
      const due = resubmitHref !== undefined && next.kind === "ready" && next.request
        ? await readDue(next.request.documentId).catch(() => ({ kind: "unavailable" as const })) : null;
      if (!live) return;
      setRoute(due === null ? "passage" : due.kind !== "ready" ? "unknown" : due.returned ? "whole" : "passage");
      setRead(due?.kind === "signedOut" ? { kind: "session-expired" } : next);
    });
    return () => { live = false; };
    // `call` is stable per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, resubmitHref, readDue, attempt]);
  if (read === null || read.kind !== "ready" || read.request === null) return null;
  const { comment, dueAt, documentId, createdAt } = read.request;
  const outcome = sending === "idle" || sending === "sending" ? null : sending;
  const sendNow = () => {
    if (sending === "sending" || sending === 200) return;
    setSending("sending");
    void send(documentId).then((status) => setSending(status), () => setSending(null));
  };
  const notice = sending === "sending" ? t.sending
    : sending === "idle" ? null
    : outcome === 200 ? t.sent
    : outcome === 401 ? t.sendSessionExpired
    : outcome === 403 ? t.sendForbidden
    : outcome === 409 ? t.sendConflict
    : t.sendUnknown;
  const due = dueAt === null ? null : atOf(dueAt);
  return (
    <StepPanel id="sb-revision-h" level={2} title={t.title} tag={due === null ? t.tag : t.dueTag.replace("{due}", due)}>
      <div className={styles.feedback}>
        <div className={styles.heading}><strong>{t.comment}</strong><time dateTime={createdAt}>{atOf(createdAt)}</time></div>
        <p dir="auto">{comment}</p>
        {workHref && <a href={workHref}>{t.openWork}</a>}
      </div>
      {route !== "unknown" && <p className="note">{route === "whole" ? t.lead : t.passage}</p>}
      <StepKv label={t.due}>{due ?? t.dueMissing}</StepKv>
      {onDeclaration && <p className="note">{t.declaration}</p>}
      {route === "unknown" ? <>
        <p className="note" role="status">{t.checkFailed}</p>
        <Button tone="secondary" onClick={() => retry(n => n + 1)}>{t.retry}</Button>
      </> : route === "whole" ? (
        <p>{resubmitHref ? <a href={resubmitHref}>{t.reviewSubmission}</a> : t.confirmSubmission}</p>
      ) : <>
        <p>
          <Button tone="secondary" onClick={sendNow} aria-disabled={sending === "sending" || sending === 200 ? true : undefined}>{t.send}</Button>
        </p>
        <p className="meta" role="status" aria-live="polite">{notice}</p>
      </>}
    </StepPanel>
  );
}

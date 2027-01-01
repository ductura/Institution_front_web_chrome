"use client";

// Steps 2 to 4 distinguish an open return of the submission from a request
// about a passage. Formal resubmission always keeps the confirmation dialog.
import { Button } from "@ductura/ui";
import { useEffect, useState } from "react";

import { LoadAlert } from "../../../states/States";
import { createApi } from "../../../../../../../src/client/api";
import { readRevisionDue } from "../../../../../../../src/client/revision-due";
import { sendRevisionStatus } from "../../../../../../../src/client/revision-send";
import { Fact } from "../../look/Look";
import look from "../../look/look.module.css";
import { FlowPart } from "../steps/Flow";
import { useReceiptWords } from "../receipt-words";
import { readRevisionRequest, type RevisionCall, type RevisionRead } from "./contract";
import styles from "./RevisionNotice.module.css";

const defaultCall = () => createApi();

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
  const words = useReceiptWords();
  if (words === null || read === null || read.kind !== "ready" || read.request === null) return null;
  const t = words.revision;
  const atOf = words.at;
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
    <FlowPart id="sb-revision-h" title={t.title} tag={due === null ? t.tag : t.dueTag.replace("{due}", due)}>
      <div className={styles.revision}>
        <div className={styles.comment}>
          <div><strong>{t.comment}</strong><time dateTime={createdAt}>{atOf(createdAt)}</time></div>
          <p dir="auto">{comment}</p>
        </div>
        <div className={styles.next}>
          <dl className={look.facts}><Fact name={t.due}>{due ?? t.dueMissing}</Fact></dl>
          {route !== "unknown" && <p>{route === "whole" ? t.lead : t.passage}</p>}
          {onDeclaration && <p>{t.declaration}</p>}
          {route === "unknown" ? <LoadAlert body={t.checkFailed} retry={{ label: t.retry, onRetry: () => retry(n => n + 1) }} /> : route === "whole" ? (
            <p>{resubmitHref ? <a href={resubmitHref}>{t.reviewSubmission}</a> : t.confirmSubmission}</p>
          ) : <>
            <p>
              <Button tone="secondary" onClick={sendNow} aria-disabled={sending === "sending" || sending === 200 ? true : undefined}>{t.send}</Button>
            </p>
            <p role="status" aria-live="polite">{notice}</p>
          </>}
          {workHref && <p><a href={workHref}>{t.openWork}</a></p>}
        </div>
      </div>
    </FlowPart>
  );
}

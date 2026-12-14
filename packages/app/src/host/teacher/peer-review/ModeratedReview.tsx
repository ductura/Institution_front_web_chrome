"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog, RouteLoading, TextArea } from "@ductura/ui";
import type { createApi } from "@/client/api";

import { teacherPeerReviewText as t } from "./messages.hr";
import { checkReason, fullName } from "./model";
import { moderateReview, readReview, type Allocation, type Decision, type Read, type Review } from "./read";
import styles from "./studio.module.css";

const m = t.moderation;
type Api = ReturnType<typeof createApi>;
type Notice = { tone: "alert" | "status"; text: string };

/** A single attempt, loaded only when opened by a teacher. The assignment's
 * authenticated host keeps the names, the text and all decisions outside Studio. */
export function ModeratedReview({ assignmentId, row, reviewId, closed, call, onSignedOut, onDenied, onClose }: {
  assignmentId: string; row: Allocation; reviewId: string; closed: boolean;
  call: () => Api; onSignedOut: () => void; onDenied: () => void; onClose: (note?: Notice) => void;
}) {
  const [read, setRead] = useState<Read<Review> | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pastDue, setPastDue] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    void readReview(call(), assignmentId, reviewId).then(result => {
      if (!live) return;
      if (result.kind === "signedOut") onSignedOut();
      if (result.kind === "denied") onDenied();
      setRead(result);
    });
    return () => { live = false; };
  }, [call, assignmentId, reviewId, attempt, onDenied, onSignedOut]);

  const review = read?.kind === "ok" ? read.value : null;
  const awaiting = review?.moderation === "awaiting";
  const canReturn = !closed && !pastDue;
  const title = review?.moderation === "approved" ? m.approved : review?.moderation === "returned" ? m.returned : m.open;
  async function send(body: Decision) {
    const { action } = body;
    if (busy || !awaiting || (action === "return" && !canReturn)) return;
    setBusy(true);
    const result = await moderateReview(call(), assignmentId, reviewId, body);
    setBusy(false);
    if (result === "signedOut") return onSignedOut();
    if (result === "denied") return onDenied();
    if (result === "closed" && action === "return") { setPastDue(true); return; }
    if (result === "done") onClose({ tone: "status", text: action === "approve" ? m.shared : m.sentBack });
    else onClose({ tone: "alert", text: result === "conflict" ? m.conflict : m.unknown });
  }

  function revise() {
    const checked = checkReason(reason.normalize("NFC"));
    if (checked.error !== null) {
      setError(checked.error === "empty" ? m.empty : t.withdraw.errors[checked.error]);
      field.current?.focus();
      return;
    }
    void send({ action: "return", reason: checked.reason });
  }

  return (
    <Dialog open title={title} onClose={() => onClose()} initialFocus={cancel} dismissible={!busy}
      actions={<Button ref={cancel} tone="quiet" disabled={busy} onClick={() => onClose()}>{m.close}</Button>}>
      {read === null && <RouteLoading label={t.loading} />}
      {read?.kind === "notFound" && <p role="alert">{m.conflict}</p>}
      {read?.kind === "unavailable" && <>
        <p role="alert">{t.unavailable}</p>
        <Button onClick={() => { setRead(null); setAttempt(n => n + 1); }}>{t.retry}</Button>
      </>}
      {review && <div className={styles.moderation}>
        <div className={styles.participants}>
          <span>{t.overview.reviewer} <strong>{fullName(row.reviewer)}</strong></span>
          <span>{t.overview.author} <strong>{fullName(row.author)}</strong></span>
        </div>
        <div className={styles.entry}>
          {review.byRubric.map(item => <section key={item.key}><h3>{item.label}</h3><p>{item.text}</p></section>)}
          {review.general && <section><h3>{m.general}</h3><p>{review.general}</p></section>}
        </div>
        {review.moderation === "returned" && review.reason &&
          <section className={styles.entry}><h3>{m.reasonLabel}</h3><p>{review.reason}</p></section>}
        {review.moderation === "approved" && review.response &&
          <section className={styles.entry}><h3>{m.response}</h3><p>{review.response}</p></section>}
        {awaiting && <>
          <p>{m.privacy}</p>
          <Button disabled={busy || (canReturn && !!reason.trim())} onClick={() => void send({ action: "approve" })}>{m.approve}</Button>
          {canReturn ? <details>
            <summary>{m.revise}</summary>
            <TextArea ref={field} label={m.reason} hint={m.hint} value={reason} disabled={busy} error={error}
              onChange={event => { setError(undefined); setReason(event.target.value); }} />
            <Button tone="secondary" disabled={busy} onClick={revise}>{m.request}</Button>
          </details> : <p role="status">{m.afterDeadline}</p>}
        </>}
      </div>}
    </Dialog>
  );
}

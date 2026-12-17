"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card, Dialog, RouteLoading, TextArea } from "@ductura/ui";

import { LoadAlert } from "../../states/States";

import type { createApi } from "@/client/api";
import { teacherPeerReviewText as t } from "./messages.hr";
import { checkReason, fullName, inNameOrder, mayWithdraw, type ReasonError } from "./model";
import { readOverview, withdrawReview, type Allocation, type OverviewView, type RoundView, type Read } from "./read";

import { ModeratedReview } from "./ModeratedReview";

type Api = ReturnType<typeof createApi>;

/**
 * WEB-V19-RECENZIJA-NASTAVNIK: "Dodjele" of one assignment (peer-review.teacher-overview.get): both ends of every
 * allocation, in the order of the reviewer's name and nothing else, with the state as a fact and no total, mark
 * or list by quality. A sent review may be withdrawn with a reason (peer-review.review-withdrawal.post); only
 * an explicitly moderated round allows the teacher to open a review. The list is read again
 * after any answer. A standalone component, mounted by OverviewPage; `version` asks for a new read.
 */
export function OverviewPanel({ round, assignmentId, call, version, onSignedOut, onDenied }: {
  round: RoundView | null; assignmentId: string; call: () => Api; version: number; onSignedOut: () => void; onDenied: () => void;
}) {
  const [read, setRead] = useState<Read<OverviewView> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [target, setTarget] = useState<(Allocation & { reviewId: string }) | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ReasonError | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let live = true;
    void readOverview(call(), assignmentId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") onSignedOut();
      if (result.kind === "denied") onDenied();
      setRead(result);
    });
    return () => { live = false; };
    // `call` and `onSignedOut` are stable per visit; the attempt and the round's version ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, assignmentId, version]);

  const close = () => { if (!busy) { setTarget(null); setReason(""); setError(null); } };

  async function withdraw() {
    if (busy || target === null) return;
    const checked = checkReason(reason);
    if (checked.error !== null) { setError(checked.error); return; }
    setError(null);
    setBusy(true);
    const outcome = await withdrawReview(call(), assignmentId, target.reviewId, checked.reason);
    setBusy(false);
    if (outcome.kind === "signedOut") { onSignedOut(); return; }
    setTarget(null);
    setReason("");
    if (outcome.kind === "done") setNote({ tone: "status", text: t.withdraw.done });
    else {
      const text = outcome.kind === "notFound" ? t.withdraw.notFound : outcome.kind === "conflict" || outcome.kind === "already" ? t.withdraw.conflict : t.withdraw.unknown;
      setNote({ tone: "alert", text });
    }
    setAttempt((n) => n + 1);
  }

  if (read === null || read.kind === "signedOut") return <Card level={2} title={t.overview.title}><RouteLoading label={t.loading} /></Card>;
  if (read.kind === "denied") return null;
  if (read.kind !== "ok") {
    return (
      <Card level={2} title={t.overview.title}>
        {read.kind === "unavailable"
          ? <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => { setRead(null); setAttempt((n) => n + 1); } }} />
          : <LoadAlert body={t.gone} />}
      </Card>
    );
  }
  const rows = inNameOrder(read.value.allocations);
  const active = reviewId && rows.find(a => a.reviewId === reviewId && a.moderated && a.state !== "withdrawn");
  const moderated = round?.round?.moderated || rows.some(a => a.moderated);
  return (
    <Card level={2} title={t.overview.title}>
      {note !== null && (note.tone === "alert" ? <p role="alert">{note.text}</p> : <p role="status">{note.text}</p>)}
      <p>{t.overview.lead}</p>
      <p>{moderated ? t.moderation.lead : t.overview.unreadable}</p>
      <p data-testid="overview-count">{t.overview.assigned.replace("{n}", String(rows.length))}</p>
      {rows.length === 0 ? <p data-testid="overview-none">{t.overview.none}</p> : (
        <ul>
          {rows.map((a, index) => (
            <li key={`${a.reviewer.id}-${a.author.id}-${index}`} data-testid="allocation">
              <span>{t.overview.reviewer}: {fullName(a.reviewer)}</span>{", "}
              <span>{t.overview.author}: {fullName(a.author)}</span>{", "}
              <span data-testid="allocation-state">{a.moderated && a.moderation && a.state !== "withdrawn"
                ? t.moderation.state[a.moderation] : t.overview.state[a.state]}</span>{" "}
              {a.moderated && a.reviewId && a.moderation && a.state !== "withdrawn" && (
                <Button tone="secondary" onClick={() => { setNote(null); setReviewId(a.reviewId); }}>
                  {a.moderation === "awaiting" ? t.moderation.open : t.moderation.read}
                </Button>
              )}
              {mayWithdraw(a) && (
                <Button tone="quiet" aria-label={t.overview.withdrawAria.replace("{reviewer}", fullName(a.reviewer)).replace("{author}", fullName(a.author))}
                  onClick={() => { setNote(null); setTarget(a); }}>{t.overview.withdraw}</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {active && reviewId && <ModeratedReview key={reviewId} row={active} assignmentId={assignmentId}
        reviewId={reviewId} closed={round?.state === "closed"} call={call} onSignedOut={onSignedOut}
        onDenied={onDenied} onClose={(result) => {
          setReviewId(null);
          if (result) setNote(result);
          setAttempt(n => n + 1);
        }} />}
      <Dialog open={target !== null} title={t.withdraw.title} onClose={close} dismissible={!busy} initialFocus={field}
        actions={<>
          <Button tone="secondary" disabled={busy} onClick={close}>{t.withdraw.no}</Button>
          <Button busy={busy} onClick={() => void withdraw()}>{t.withdraw.yes}</Button>
        </>}>
        <p>{t.withdraw.body}</p>
        <TextArea ref={field} label={t.withdraw.reason} hint={t.withdraw.reasonHint} value={reason} error={error === null ? undefined : t.withdraw.errors[error]}
          onChange={(e) => setReason(e.target.value)} />
      </Dialog>
    </Card>
  );
}

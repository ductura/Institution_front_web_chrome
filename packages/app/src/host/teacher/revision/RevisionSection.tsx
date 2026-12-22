"use client";

import { Button, DatePicker, Dialog, LinkArrow, TextArea } from "@ductura/ui";
import { useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import type { RevisionRequest } from "@/client/revision-requests";
import { zagrebWall } from "@/lib/i18n/zagreb";
import { watchReviewUpdates } from "@/components/review-updates";
import { appHref } from "@/components/shell/nav";
import { HostContext } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { isSubmitted, revisionDueText, type Facts, type RevisionDue } from "../n06/model";
import { readFrame, readRevisionDue } from "../n06/read";
import { TeacherToastRegion, toastWhenConfirmed, useTeacherToasts } from "../toast";
import BankPicker from "../comment-bank/BankPicker";
import type { CommentBankPort } from "../comment-bank/model";
import { workHref } from "../submissions/port";
import { revisionMessages as t } from "./messages.hr";
import { bannerOf, buildRevision, type Banner, type FormError } from "./model";
import { revisionPort, type ActionOutcome, type RevisionPort } from "./port";
import styles from "./RevisionSection.module.css";

const pad = (n: number) => String(n).padStart(2, "0");
function todayZagreb(): string {
  const w = zagrebWall(Date.now());
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}
const dateLabels = {
  field: t.dueLabel, choose: t.dateChoose, previousMonth: t.datePrevious, nextMonth: t.dateNext,
  invalid: t.invalidDate, months: [...t.months], weekdays: [...t.weekdays],
};

/** The longest instruction the server takes (buildRevision: "tooLong"). */
const INSTRUCTION_LIMIT = 2000;

type Read = { kind: "loading" } | { kind: "unavailable" } | {
  kind: "ready"; requests: RevisionRequest[]; submitted: boolean; submissionId: string | null; due: RevisionDue | null; stale?: boolean;
};

// Keep receipt and round cards expanded. Only the work reader places the request above the paper.
function RequestCard({ compact, banner, due, children }: {
  compact: boolean; banner: Banner; due?: string; children: ReactNode;
}) {
  if (!compact) return <div className={`banner ${styles.review}`}>
    <p role="status"><b>{banner.head}</b></p>
    {due && <p className="meta">{due}</p>}
    {children}
  </div>;
  return <details className={`banner ${styles.review} ${styles.compact}`}>
    <summary>
      <span role="status">
        <b className={styles.short}>{banner.title}</b>
        <b className={styles.full}>{banner.head}</b>
        {due && <span className="meta">{due}</span>}
      </span>
    </summary>
    <div className={styles.body}>{children}</div>
  </details>;
}

/**
 * N-06 teacher's revision request (WEB-2151): "Zatraži doradu" for a submitted work, the dd-h dialog with a
 * mandatory deadline and the doradaBanner with its four states. Success toasts appear only after the server
 * confirmed (B-6); a failure stays as an inline `role="alert"`.
 */
export type RevisionDraft = { instruction: string; due: string };
type ReturnDraft = RevisionDraft & { documentId: string; expectedSubmissionId: string | null; conflict?: boolean;
  /** An earlier send had no answer that proves anything, so no later message may say that nothing was sent. */
  unsure?: boolean };
export type RevisionSlots = { prepare?: (draft: RevisionDraft) => void; action: ReactNode; banner: ReactNode; dialog: ReactNode };

export default function RevisionSection({ documentId, current, port = revisionPort, bank, compareHref, onChanged, liveFacts, visibleSubmissionId, children }: {
  documentId: string; current: () => boolean; port?: RevisionPort;
  /** Only the open teacher work polls. Its own frame already reads submission and deadline. */
  liveFacts?: Facts;
  /** A work or receipt page supplies its visible target. A round card only has the frame it read itself. */
  visibleSubmissionId?: string | null;
  /** The comment bank the instruction can be filled from; the real one when absent. */
  bank?: CommentBankPort;
  /** Called after a confirmed change (new, withdrawn, accepted or reopened request), so the frame can re-read its facts. */
  onChanged?: () => void;
  /** Link of the banner to the comparison with the submitted version; none when the frame has no such page. */
  compareHref?: string;
  /** The frame places the button in the heading actions and the banner under the heading, as the prototype does. */
  children: (slots: RevisionSlots) => ReactNode;
}) {
  const region = useRegion("hr");
  const [read, setRead] = useState<Read>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<ReturnDraft | null>(null);
  // What the teacher wrote for a request that could not go out. Asking again starts from it, on the submission shown then.
  const [kept, setKept] = useState<(RevisionDraft & { documentId: string; unsure?: boolean }) | null>(null);
  // Without a visible submission (round card) the first one this card read is the only one the teacher asked about.
  // A later one counts only after the teacher opened it from here.
  const [seen, setSeen] = useState<{ documentId: string; submissionId: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Exclude<ActionOutcome, "ok"> | null>(null);
  // "Povuci zahtjev" asks first: a withdrawn request is final (#594 review, point 4).
  const [confirming, setConfirming] = useState(false);
  const toasts = useTeacherToasts();
  const base = useContext(HostContext)?.base ?? "";

  const live = liveFacts !== undefined;
  useEffect(() => {
    let previous: RevisionRequest[] | undefined;
    const subscription = watchReviewUpdates({
      automatic: live,
      current,
      read: async (valid) => {
        const list = await port.list(documentId, valid);
        if (list.kind !== "ok" || !valid()) return list.kind === "ok" ? { kind: "signedOut" as const } : list;
        // The receipt and round cards are read once and need their own facts.
        const frame = live ? null : await readFrame(documentId, undefined, false);
        const due = !live && valid() && bannerOf(list.requests) ? await readRevisionDue(documentId) : null;
        return { ...list, framed: frame?.kind === "ready", submitted: frame?.kind === "ready" && isSubmitted(frame.facts), due,
          submissionId: frame?.kind === "ready" ? frame.facts.receipt?.submissionId ?? null : null };
      },
      receive: (result) => {
        if (result.kind !== "ok") {
          setRead((prior) => prior.kind === "ready" && result.kind === "unavailable"
            ? { ...prior, stale: true } : { kind: "unavailable" });
          setConfirming(false);
          if (result.kind !== "unavailable") setDraft(null);
          return;
        }
        // The server increments rowSeq on each transition. Refresh the frame only after a remote change.
        const same = previous && previous.length === result.requests.length && previous.every((r, i) => {
          const next = result.requests[i]!;
          return r.id === next.id && r.rowSeq === next.rowSeq && r.state === next.state;
        });
        if (same) {
          setRead((prior) => prior.kind === "ready" && prior.stale ? { ...prior, stale: false } : prior);
          return;
        }
        if (previous) { setFailure(null); setConfirming(false); onChanged?.(); }
        previous = result.requests;
        if (result.framed) setSeen((prior) => prior?.documentId === documentId ? prior : { documentId, submissionId: result.submissionId });
        setRead({ kind: "ready", requests: result.requests, submitted: result.submitted, submissionId: result.submissionId, due: result.due });
      },
    });
    return subscription.stop;
  }, [documentId, port, current, attempt, live, onChanged]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const changed = useCallback(() => { setAttempt((n) => n + 1); onChanged?.(); }, [onChanged]);

  if (read.kind === "loading") return <>{children({ action: null, banner: <p role="status">{t.loading}</p>, dialog: null })}</>;
  if (read.kind === "unavailable") {
    return <>{children({ action: null, dialog: null, banner: (
      <div className="banner"><p role="alert">{t.unavailable}</p>
        <div className="acts"><Button tone="quiet" onClick={() => { setRead({ kind: "loading" }); reload(); }}>{t.retry}</Button></div></div>
    ) })}</>;
  }
  const submitted = liveFacts ? isSubmitted(liveFacts) : read.submitted;
  const due = liveFacts ? liveFacts.revisionDue : read.due;
  const banner = bannerOf(read.requests);
  const request = read.requests.find((r) => r.id === banner?.requestId);
  const version = request?.versions.at(-1);
  const response = version?.response;
  const acceptedRevision = version?.closed?.acceptedRevision;
  const previous = request?.versions.slice(0, -1) ?? [];
  const needsRefresh = read.stale || failure === "conflict";
  const receiptId = liveFacts ? liveFacts.receipt?.submissionId : read.submissionId;
  const shown = visibleSubmissionId !== undefined ? visibleSubmissionId
    : liveFacts ? receiptId : seen?.documentId === documentId ? seen.submissionId : null;
  const target = submitted && !needsRefresh && receiptId && shown === receiptId ? receiptId : null;
  // The submission the server has now, also when it is not the one the page shows.
  const newest = submitted && !read.stale && receiptId ? receiptId : null;
  // Freeze the receipt on opening, including when a plan prepares the instruction. A refresh cannot retarget it.
  const prepare = (input: RevisionDraft & { unsure?: boolean }) => setDraft({ ...input, documentId, expectedSubmissionId: target });
  const act = async (run: () => Promise<ActionOutcome>, done: string) => {
    if (busy || needsRefresh || !current()) return;
    setBusy(true); setFailure(null);
    const outcome = await toastWhenConfirmed(async () => { const o = await run(); return { ok: o === "ok", o }; }, toasts.show, done);
    setBusy(false);
    if (outcome.o === "ok") changed(); else setFailure(outcome.o);
  };
  const banners = (
    <>
      {read.stale && <p role="status">{t.stale}</p>}
      {needsRefresh && <Button tone="quiet" disabled={busy} onClick={() => {
        setConfirming(false); setFailure(null); setRead({ kind: "loading" }); reload();
      }}>{t.refresh}</Button>}
      {banner !== null && (
        <RequestCard key={banner.requestId} compact={live} banner={banner} due={due ? revisionDueText(due, region) : undefined}>
          {request?.anchor?.quote && <details>
            <summary>{t.excerpt}</summary>
            <blockquote>{request.anchor.quote}</blockquote>
          </details>}
          {version && <p className="meta">{t.instructionVersion(version.requestedRevision)}</p>}
          <p className="note">{t.studentSees} „{banner.instruction}”</p>
          {response && <div className={styles.response}>
            <p className="meta">{t.responseVersion(response.revision)}</p>
            <p className="note"><b>{t.response}</b> „{response.explanation}”</p>
          </div>}
          {previous.length > 0 && <details key={banner.requestId}>
            <summary>{t.previous(previous.length)}</summary>
            {previous.map(round => <div key={round.version} className={styles.response}>
              <p><b>{t.instructionVersion(round.requestedRevision)}</b> „{round.instruction}”</p>
              {round.response && <p><b>{t.responseVersion(round.response.revision)}</b> „{round.response.explanation}”</p>}
            </div>)}
          </details>}
          {acceptedRevision != null && <p>{t.acceptedVersion(acceptedRevision)}</p>}
          {compareHref !== undefined && <a className={styles.compare} href={compareHref}>{t.compare}<LinkArrow /></a>}
          {banner.canWithdraw && request && (
            <div className="acts">
              <Button tone="quiet" size="small" disabled={busy || needsRefresh} onClick={() => setConfirming(true)}>{t.withdraw}</Button>
            </div>
          )}
          {banner.canClose && request && response && (
            <div>
              <p className="meta">{t.decision(response.revision)}</p>
              <div className={`acts ${styles.actions}`}>
                <Button size="small" disabled={busy || needsRefresh} onClick={() => void act(() => port.accept(request), t.accepted)}>{t.accept}</Button>
                <Button tone="quiet" size="small" disabled={busy || needsRefresh} onClick={() => void act(() => port.reopen(request), t.reopened)}>{t.reopen}</Button>
              </div>
            </div>
          )}
        </RequestCard>
      )}
      {failure !== null && <p role="alert">{t.errors[failure]}</p>}
      <TeacherToastRegion toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </>
  );
  const withdrawDialog = confirming && !needsRefresh && banner?.canWithdraw && request ? (
    <Dialog open title={t.withdrawTitle} onClose={() => setConfirming(false)}
      actions={<>
        <Button tone="quiet" onClick={() => setConfirming(false)}>{t.cancel}</Button>
        <Button onClick={() => { setConfirming(false); void act(() => port.withdraw(request), t.withdrawn); }}>{t.withdrawConfirm}</Button>
      </>}>
      <p>{t.withdrawExplain}</p>
    </Dialog>
  ) : null;
  return <>{children({
    prepare: submitted && !needsRefresh && !draft && !busy ? prepare : undefined,
    action: submitted ? <Button disabled={busy || needsRefresh || !!draft} onClick={() => prepare(kept?.documentId === documentId ? { instruction: kept.instruction, due: kept.due, unsure: kept.unsure } : { instruction: "", due: "" })}>{t.ask}</Button> : null,
    banner: banners,
    dialog: <>
      {draft && draft.documentId === documentId && <AskDialog draft={draft} target={target} update={setDraft} current={current} port={port} bank={bank}
        newest={newest} unseen={visibleSubmissionId === undefined && newest !== null && newest !== shown} href={appHref(base, workHref(documentId))} onConflict={changed}
        onOpenNewest={() => { if (newest) setSeen({ documentId, submissionId: newest }); }}
        onClose={(blocked) => {
          if (blocked && (draft.instruction.trim() || draft.due)) setKept({ instruction: draft.instruction, due: draft.due, documentId, unsure: draft.unsure });
          setDraft(null);
        }}
        onSent={() => { setDraft(null); setKept(null); toasts.show(t.sent); changed(); }} />}
      {withdrawDialog}
    </>,
  })}</>;
}

function AskDialog({ draft, target, newest, unseen, href, update, current, port, bank, onConflict, onOpenNewest, onClose, onSent }: {
  draft: ReturnDraft; target: string | null; update: (next: ReturnDraft) => void;
  /** The submission the server has now, or null when it is not known. */
  newest: string | null;
  /** A page without the work on it (a round card): the teacher has not opened that newest submission. */
  unseen: boolean;
  /** The work page, which shows the newest submission. */
  href: string;
  current: () => boolean;
  port: RevisionPort; bank?: CommentBankPort;
  /** The server refused the frozen submission: the page reads the newest one, nothing is sent again. */
  onConflict: () => void;
  onOpenNewest: () => void;
  onClose: (blocked: boolean) => void; onSent: () => void;
}) {
  const { instruction, due, documentId, expectedSubmissionId } = draft;
  const setInstruction = (text: string) => update({ ...draft, instruction: text });
  const blocked = draft.conflict === true || !target || target !== expectedSubmissionId;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormError | Exclude<ActionOutcome, "ok"> | "sendUnavailable" | null>(null);
  const isNew = blocked && newest !== null && (expectedSubmissionId === null ? unseen : newest !== expectedSubmissionId);
  const today = todayZagreb();
  const submit = async () => {
    if (busy || blocked || !expectedSubmissionId || !current()) return;
    const built = buildRevision({ instruction, due, today });
    if (!built.ok) return setError(built.error);
    setBusy(true);
    const outcome = await port.create(documentId, { ...built.body, expectedSubmissionId });
    setBusy(false);
    if (!current()) return;
    if (outcome === "ok") return onSent();
    if (outcome === "conflict") { update({ ...draft, conflict: true }); return onConflict(); }
    if (outcome === "unconfirmed") { setError(null); return update({ ...draft, unsure: true }); }
    setError(outcome === "unavailable" ? "sendUnavailable" : outcome);
  };
  const message = draft.unsure && (blocked || error === null) ? (isNew ? t.newSubmissionUnsure : t.unsure)
    : isNew ? t.newSubmission : blocked ? t.receiptChanged : error === null ? undefined : error === "sendUnavailable" ? t.sendUnavailable : t.errors[error];
  return (
    <Dialog open title={t.title} onClose={() => onClose(blocked)} dismissible={!busy} error={message}
      actions={<>
        <Button tone="quiet" onClick={() => onClose(blocked)} disabled={busy}>{t.cancel}</Button>
        <Button onClick={() => void submit()} disabled={blocked} busy={busy}>{busy ? t.sending : t.send}</Button>
      </>}>
      {blocked && <p><a href={href} target="_blank" rel="noopener noreferrer" onClick={onOpenNewest} onAuxClick={onOpenNewest}>{t.openNewest}<LinkArrow /></a></p>}
      <p>{t.explain}</p>
      <TextArea label={t.instructionLabel} value={instruction} busy={busy} onChange={(e) => setInstruction(e.target.value)} />
      <BankPicker value={instruction} limit={INSTRUCTION_LIMIT} onChange={setInstruction} port={bank} disabled={busy} />
      {/* Remount to close an already open grid whose day buttons are independent of disabled. */}
      <DatePicker key={busy ? "sending" : "editing"} disabled={busy} value={due} onChange={(value) => update({ ...draft, due: value })} labels={dateLabels} min={today} today={today} />
      <p>{t.dueHint}</p>
    </Dialog>
  );
}

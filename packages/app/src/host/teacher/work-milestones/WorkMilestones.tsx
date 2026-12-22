"use client";

import { Button, DatePicker, Dialog, parseHrDate, TextArea } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { notifyWorkMilestonesChanged } from "../../../../../../src/client/work-milestones-changed";
import { useFocusAfterWrite } from "../../shared/actions/focus-after-write";
import { LoadAlert } from "../../states/States";
import { workMilestonesMessages as t } from "./messages.hr";
import { dueText } from "../../shared/milestone-due";
import { buildDue, rowsOf, todayZagreb, withDue, type Milestone, type MilestoneRow } from "./model";
import { readMilestones, saveDue, type Call, type MilestonesRead } from "./port";
import { approveStage, readStates, requestStageRevision, type ReviewResult, type StageEntry, type StatesRead } from "./review";
import { StageVersions, WorkVersions } from "../../shared/milestone-versions/StageVersions";

const dateLabels = {
  field: t.dateLabel, choose: t.dateChoose, previousMonth: t.datePrevious, nextMonth: t.dateNext,
  invalid: t.invalidDate, months: [...t.months], weekdays: [...t.weekdays],
};

/** A review is about the version shown when its dialog was opened, whatever is read afterwards. */
type Review = { readonly row: MilestoneRow; readonly revisionId: number | null };
type RevisionDraft = { readonly comment: string; readonly day: string };
const EMPTY_DRAFT: RevisionDraft = { comment: "", day: "" };

/**
 * The teacher's milestones on one work of a course assignment: title, description and this work's deadline,
 * and "Promijeni rok za ovaj rad" for one milestone of this work only. Renders nothing for a mentoring work or
 * when no milestone is set. Shows nothing of the student's planner (no word per day, progress or rhythm).
 */
export function WorkMilestones({ documentId, call, onSessionEnd }: { documentId: string; call: Call; onSessionEnd?: () => void }) {
  const [read, setRead] = useState<MilestonesRead | null>(null);
  const [list, setList] = useState<readonly Milestone[]>([]);
  const [editing, setEditing] = useState<MilestoneRow | null>(null);
  const [states, setStates] = useState<ReadonlyMap<string, StageEntry>>(new Map());
  const [revising, setRevising] = useState<Review | null>(null);
  const [approving, setApproving] = useState<Review | null>(null);
  /** The note and the date written for a stage, kept until a review with them is saved: a refused one loses nothing. */
  const [drafts, setDrafts] = useState<ReadonlyMap<string, RevisionDraft>>(new Map());
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; reload: boolean } | null>(null);
  /** The stage a review write was about: its heading takes the focus when the row's buttons are gone. */
  const [reviewed, setReviewed] = useState<string | null>(null);
  const focus = useFocusAfterWrite<HTMLHeadingElement>(read);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async (): Promise<StatesRead | null> => {
    let answer: StatesRead | null = null;
    setRead(null);
    const result = await readMilestones(call, documentId);
    if (!alive.current) return null;
    if (result.kind === "ready") {
      setList(result.milestones);
      // The states are read beside the list; when they cannot be read the list stays, without state and buttons.
      const st = await readStates(call, documentId);
      if (!alive.current) return null;
      answer = st;
      setStates(st.kind === "ready" ? st.states : new Map());
      if (st.kind === "signedOut") onSessionEnd?.();
    }
    if (result.kind === "signedOut") onSessionEnd?.();
    setRead(result);
    return answer;
  }, [call, documentId, onSessionEnd]);
  useEffect(() => { setEditing(null); setRevising(null); setApproving(null); setNotice(null); setDrafts(new Map()); void load(); }, [load]);

  // One answer of a review write: saved keeps the new entry; 409 and 404 read again; the rest is a message.
  const afterReview = async ({ row: { id }, revisionId }: Review, result: ReviewResult) => {
    const key = id.toLowerCase();
    setReviewed(id);
    focus.answered();
    if (result.kind === "saved") {
      setStates((all) => new Map(all).set(result.entry.id.toLowerCase(), result.entry));
      setDrafts((all) => new Map([...all].filter(([stage]) => stage !== key)));
      setNotice(null);
      // The mentor panel and the timeline of the same page keep their own copy of the milestones.
      notifyWorkMilestonesChanged(documentId);
      return;
    }
    if (result.kind === "signedOut") onSessionEnd?.();
    setNotice({ text: t.reviewErrors[result.kind], reload: false });
    if (result.kind !== "conflict" && result.kind !== "gone" && result.kind !== "unknown") return;
    const states = await load();
    if (!alive.current || result.kind !== "conflict") return;
    // The list may be there without the states: then nothing was refreshed, and the message must not say so.
    if (states?.kind !== "ready") { setNotice({ text: t.reviewErrors.conflictUnread, reload: true }); return; }
    const now = states.states.get(key);
    if (now?.state === "submitted" && now.submittedRevisionId !== revisionId) setNotice({ text: t.reviewErrors.newVersion, reload: false });
  };
  const approve = async (review: Review) => {
    if (reviewing !== null) return;
    setReviewing(review.row.id);
    const result = await approveStage(call, documentId, review.row.id, review.revisionId);
    if (!alive.current) return;
    setReviewing(null);
    setApproving(null);
    void afterReview(review, result);
  };

  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "none") return null;
  if (read.kind === "signedOut") return <p role="status">{t.signedOut}</p>;
  if (read.kind === "unavailable") {
    return <section aria-label={t.heading}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => void load() }} /></section>;
  }
  const rows = rowsOf(list);
  if (rows.length === 0) return null;

  // The dialogs are siblings of the card: the card gives its children margins, which would move a centred dialog.
  return (
    <>
      <section aria-label={t.heading}>
        <h2 ref={rows.some((row) => row.id === reviewed) ? undefined : focus.ref} tabIndex={-1}>{t.heading}</h2>
        <WorkVersions documentId={documentId} call={call} student={false} onSessionEnd={onSessionEnd}>
          <ul>
            {rows.map((row) => {
              const entry = states.get(row.id.toLowerCase());
              const review: Review = { row, revisionId: entry?.submittedRevisionId ?? null };
              const unsent = drafts.get(row.id.toLowerCase())?.comment.trim() ?? "";
              return (
              <li key={row.id}>
                <h3 ref={row.id === reviewed ? focus.ref : undefined} tabIndex={-1}>{row.title}</h3>
                {row.description !== "" && <p>{row.description}</p>}
                <p>{row.due === null ? t.notSet : t.due(row.due)}</p>
                <Stage entry={entry} />
                {/* The stage can no longer be returned from here; the written note stays readable. */}
                {unsent !== "" && entry?.state !== "submitted" && entry?.revisionComment !== unsent ? <p data-testid="stage-unsent">{t.unsentComment(unsent)}</p> : null}
                {entry?.state === "submitted" ? (
                  <>
                    <Button aria-label={t.approveFor(row.title)} disabled={reviewing !== null} onClick={() => setApproving(review)}>{t.approve}</Button>
                    <Button tone="quiet" aria-label={t.askRevisionFor(row.title)} disabled={reviewing !== null} onClick={() => setRevising(review)}>{t.askRevision}</Button>
                  </>
                ) : null}
                <Button tone="quiet" aria-label={t.changeFor(row.title)} onClick={() => setEditing(row)}>{t.change}</Button>
                <StageVersions milestoneId={row.id} stage={row.title} level={4} />
              </li>
              );
            })}
          </ul>
        </WorkVersions>
        {notice !== null && <p role="alert">{notice.text}{reviewed !== null && drafts.has(reviewed.toLowerCase()) ? ` ${t.draftKept}` : ""}</p>}
        {notice?.reload === true && <Button tone="quiet" onClick={() => { setNotice(null); void load(); }}>{t.reload}</Button>}
      </section>
      {approving !== null && (
        <Dialog open title={t.approveTitle(approving.row.title)} onClose={() => setApproving(null)} dismissible={reviewing === null}
          actions={<>
            <Button tone="quiet" onClick={() => setApproving(null)} disabled={reviewing !== null}>{t.cancel}</Button>
            <Button onClick={() => void approve(approving)} busy={reviewing !== null}>{reviewing !== null ? t.approving : t.approve}</Button>
          </>}>
          <p>{t.approveExplain}</p>
        </Dialog>
      )}
      {revising !== null && <RevisionDialog key={revising.row.id} documentId={documentId} call={call} review={revising}
        draft={drafts.get(revising.row.id.toLowerCase()) ?? EMPTY_DRAFT}
        onDraft={(draft) => setDrafts((all) => new Map(all).set(revising.row.id.toLowerCase(), draft))}
        onClose={() => setRevising(null)} onSessionEnd={onSessionEnd}
        onDone={(result) => { void afterReview(revising, result); setRevising(null); }} />}
      {editing !== null && <DueDialog key={editing.id} documentId={documentId} call={call} row={editing}
        onClose={() => setEditing(null)} onSessionEnd={onSessionEnd}
        onSaved={(milestone) => { setList((all) => withDue(all, milestone.id, milestone.dueAt)); setEditing(null); notifyWorkMilestonesChanged(documentId); }}
        onGone={() => { setEditing(null); void load(); }} />}
    </>
  );
}

function DueDialog({ documentId, call, row, onClose, onSaved, onGone, onSessionEnd }: {
  documentId: string; call: Call; row: MilestoneRow; onClose: () => void;
  onSaved: (milestone: Milestone) => void; onGone: () => void; onSessionEnd?: () => void;
}) {
  const [day, setDay] = useState(row.dueDay);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const today = todayZagreb();

  const submit = async () => {
    if (sending.current) return;
    // The picker keeps the last valid day when the typed text is not a date; the text on screen must be the day sent.
    const shown = field.current?.querySelector<HTMLInputElement>('input[type="text"]')?.value.trim() ?? "";
    if (shown !== "" && parseHrDate(shown) !== day) { setError(t.invalidDate); return; }
    const built = buildDue(day, today);
    if (!built.ok) { setError(t.errors[built.error]); return; }
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await saveDue(call, documentId, row.id, built.dueAt);
    sending.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (result.kind === "saved") return onSaved(result.milestone);
    if (result.kind === "signedOut") onSessionEnd?.();
    if (result.kind === "gone") return onGone();
    setError(t.errors[result.kind]);
  };

  return (
    <Dialog open title={t.dialogTitle(row.title)} onClose={onClose} dismissible={!busy} error={error ?? undefined}
      actions={<>
        <Button tone="quiet" onClick={onClose} disabled={busy}>{t.cancel}</Button>
        <Button onClick={() => void submit()} busy={busy}>{busy ? t.saving : t.save}</Button>
      </>}>
      <p>{t.explain}</p>
      <div ref={field}><DatePicker value={day} onChange={setDay} labels={dateLabels} min={today} today={today} /></div>
    </Dialog>
  );
}

function Stage({ entry }: { entry: StageEntry | undefined }) {
  if (entry === undefined) return null;
  const when = (iso: string | null) => (iso === null ? null : dueText(iso));
  const submitted = when(entry.submittedAt);
  const approved = when(entry.approvedAt);
  const revisionDue = when(entry.revisionDueAt);
  return (
    <>
      <p data-testid="stage-state">{t.states[entry.state]}</p>
      {entry.state === "submitted" && submitted !== null ? <p>{t.submittedAt(submitted)}</p> : null}
      {entry.state === "approved" && approved !== null ? <p>{t.approvedAt(approved)}</p> : null}
      {entry.state === "revision_requested" ? (
        <>
          {entry.revisionComment !== null && entry.revisionComment !== "" ? <p>{t.revisionComment(entry.revisionComment)}</p> : null}
          {revisionDue !== null ? <p>{t.revisionDue(revisionDue)}</p> : null}
        </>
      ) : null}
    </>
  );
}

function RevisionDialog({ documentId, call, review: { row, revisionId }, draft: { comment, day }, onDraft, onClose, onDone, onSessionEnd }: {
  documentId: string; call: Call; review: Review; draft: RevisionDraft; onDraft: (draft: RevisionDraft) => void; onClose: () => void;
  onDone: (result: ReviewResult) => void; onSessionEnd?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const today = todayZagreb();

  const field = useRef<HTMLDivElement>(null);
  const send = async () => {
    if (sending.current) return;
    if (comment.trim() === "") { setError(t.reviewErrors.noComment); return; }
    // The picker keeps the last valid day when the typed text is not a date; the text on screen must be the day sent.
    const shown = field.current?.querySelector<HTMLInputElement>('input[type="text"]')?.value.trim() ?? "";
    if (shown !== "" && parseHrDate(shown) !== day) { setError(t.invalidDate); return; }
    const built = buildDue(day, today);
    if (!built.ok) { setError(t.reviewErrors[built.error]); return; }
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await requestStageRevision(call, documentId, row.id, revisionId, comment, built.dueAt);
    sending.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (result.kind === "saved" || result.kind === "conflict" || result.kind === "gone" || result.kind === "unknown" || result.kind === "signedOut") {
      if (result.kind === "signedOut") onSessionEnd?.();
      return onDone(result);
    }
    setError(t.reviewErrors[result.kind]);
  };

  return (
    <Dialog open title={t.revisionTitle(row.title)} onClose={onClose} dismissible={!busy} error={error ?? undefined}
      actions={<>
        <Button tone="quiet" onClick={onClose} disabled={busy}>{t.cancel}</Button>
        <Button onClick={() => void send()} busy={busy}>{busy ? t.sending : t.sendRevision}</Button>
      </>}>
      <p>{t.revisionExplain}</p>
      <TextArea label={t.commentLabel} value={comment} onChange={(e) => onDraft({ comment: e.target.value, day })} maxLength={2000} />
      <div ref={field}><DatePicker value={day} onChange={(next) => onDraft({ comment, day: next })} labels={{ ...dateLabels, field: t.revisionDateLabel }} min={today} today={today} /></div>
    </Dialog>
  );
}

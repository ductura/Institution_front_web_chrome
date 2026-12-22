"use client";

import { Button, DatePicker, Dialog, formatHrDate, parseHrDate, TextArea } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { notifyWorkMilestonesChanged, onWorkMilestonesChanged } from "../../../../../../src/client/work-milestones-changed";
import { LoadAlert } from "../../states/States";
import { workMilestonesMessages as t } from "./messages.hr";
import { dueText } from "../../shared/milestone-due";
import { buildDue, rowsOf, todayZagreb, withDue, type Milestone, type MilestoneRow } from "./model";
import { readMilestones, saveDue, type Call, type MilestonesRead } from "./port";
import { approveStage, readStates, requestStageRevision, type ReviewResult, type StageEntry } from "./review";
import { StageVersions, WorkVersions } from "../../shared/milestone-versions/StageVersions";

const dateLabels = {
  field: t.dateLabel, choose: t.dateChoose, previousMonth: t.datePrevious, nextMonth: t.dateNext,
  invalid: t.invalidDate, months: [...t.months], weekdays: [...t.weekdays],
};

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
  const [revising, setRevising] = useState<MilestoneRow | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // Only the newest read may answer: a slower, older one would bring back what has changed since.
  const turn = useRef(0);
  const reading = useRef(false);

  // `quiet`: a read behind what is shown. The section and any open dialog stay, and a failed read keeps what is shown.
  const load = useCallback(async (quiet = false) => {
    const mine = ++turn.current;
    reading.current = true;
    const old = () => !alive.current || mine !== turn.current;
    if (!quiet) setRead(null);
    const result = await readMilestones(call, documentId);
    if (old()) return;
    if (result.kind === "ready") {
      setList(result.milestones);
      // The states are read beside the list; when they cannot be read the list stays, without state and buttons.
      const st = await readStates(call, documentId);
      if (old()) return;
      if (st.kind === "ready") setStates(st.states);
      else if (!quiet) setStates(new Map());
      if (st.kind === "signedOut") onSessionEnd?.();
    }
    reading.current = false;
    if (result.kind === "signedOut") onSessionEnd?.();
    setRead((now) => quiet && now?.kind === "ready" && result.kind !== "signedOut" ? now : result);
  }, [call, documentId, onSessionEnd]);
  useEffect(() => { setEditing(null); setRevising(null); setNotice(null); void load(); }, [load]);
  // The "Etape" card of the same page saves the same milestones. A mentoring work has no section here, so nothing to read.
  const listens = read?.kind !== "none";
  const refresh = useCallback(() => { void load(true); }, [load]);
  useEffect(() => (listens ? onWorkMilestonesChanged(documentId, refresh) : undefined), [documentId, listens, refresh]);
  // After an own save: the others read again; here only when a read already on its way may be older than the save.
  const saved = () => {
    if (reading.current) refresh();
    notifyWorkMilestonesChanged(documentId, refresh);
  };

  // One answer of a review write: saved keeps the new entry; 409 and 404 read again; the rest is a message.
  const afterReview = (result: ReviewResult): boolean => {
    if (result.kind === "saved") {
      setStates((all) => new Map(all).set(result.entry.id.toLowerCase(), result.entry));
      setNotice(null);
      // The "Etape" card, the mentor panel and the timeline of the same page keep their own copy of the milestones.
      saved();
      return true;
    }
    if (result.kind === "signedOut") onSessionEnd?.();
    setNotice(t.reviewErrors[result.kind]);
    if (result.kind === "conflict" || result.kind === "gone" || result.kind === "unknown") void load();
    return false;
  };
  const approve = async (row: MilestoneRow) => {
    if (reviewing !== null) return;
    setReviewing(row.id);
    const result = await approveStage(call, documentId, row.id);
    if (!alive.current) return;
    setReviewing(null);
    afterReview(result);
  };

  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "none") return null;
  if (read.kind === "signedOut") return <p role="status">{t.signedOut}</p>;
  if (read.kind === "unavailable") {
    return <section aria-label={t.heading}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => void load() }} /></section>;
  }
  const rows = rowsOf(list);
  if (rows.length === 0) return null;

  return (
    <section aria-label={t.heading}>
      <h2>{t.heading}</h2>
      <WorkVersions documentId={documentId} call={call} student={false} onSessionEnd={onSessionEnd}>
        <ul>
          {rows.map((row) => (
            <li key={row.id}>
              <h3>{row.title}</h3>
              {row.description !== "" && <p>{row.description}</p>}
              <p>{row.due === null ? t.notSet : t.due(row.due)}</p>
              <Stage entry={states.get(row.id.toLowerCase())} />
              {states.get(row.id.toLowerCase())?.state === "submitted" ? (
                <>
                  <Button aria-label={t.approveFor(row.title)} busy={reviewing === row.id} disabled={reviewing !== null} onClick={() => void approve(row)}>{reviewing === row.id ? t.approving : t.approve}</Button>
                  <Button tone="quiet" aria-label={t.askRevisionFor(row.title)} disabled={reviewing !== null} onClick={() => setRevising(row)}>{t.askRevision}</Button>
                </>
              ) : null}
              <Button tone="quiet" aria-label={t.changeFor(row.title)} onClick={() => setEditing(row)}>{t.change}</Button>
              <StageVersions milestoneId={row.id} stage={row.title} level={4} />
            </li>
          ))}
        </ul>
      </WorkVersions>
      {notice !== null && <p role="alert">{notice}</p>}
      {revising !== null && <RevisionDialog key={revising.id} documentId={documentId} call={call} row={revising}
        onClose={() => setRevising(null)} onSessionEnd={onSessionEnd}
        onDone={(result) => { afterReview(result); setRevising(null); }} />}
      {editing !== null && <DueDialog key={editing.id} documentId={documentId} call={call} row={rows.find((row) => row.id === editing.id) ?? editing}
        onClose={() => setEditing(null)} onSessionEnd={onSessionEnd}
        onSaved={(milestone) => { setList((all) => withDue(all, milestone.id, milestone.dueAt)); setEditing(null); saved(); }}
        onGone={() => { setEditing(null); void load(); }} />}
    </section>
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
  // The deadline changed elsewhere while the dialog is open: a day nobody touched follows it, a typed one stays.
  const [start, setStart] = useState(row.dueDay);
  const refocus = useRef(false);
  useEffect(() => {
    const input = field.current?.querySelector<HTMLInputElement>('input[type="text"]');
    if (row.dueDay === start || day !== start || !input || input.value !== formatHrDate(start)) return;
    refocus.current = document.activeElement === input;
    setStart(row.dueDay);
    setDay(row.dueDay);
  }, [row.dueDay, start, day]);
  useEffect(() => {
    if (refocus.current) field.current?.querySelector<HTMLInputElement>('input[type="text"]')?.focus();
    refocus.current = false;
  }, [start]);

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
      <div ref={field}><DatePicker key={start} value={day} onChange={setDay} labels={dateLabels} min={today} today={today} /></div>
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

function RevisionDialog({ documentId, call, row, onClose, onDone, onSessionEnd }: {
  documentId: string; call: Call; row: MilestoneRow; onClose: () => void;
  onDone: (result: ReviewResult) => void; onSessionEnd?: () => void;
}) {
  const [comment, setComment] = useState("");
  const [day, setDay] = useState("");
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
    const result = await requestStageRevision(call, documentId, row.id, comment, built.dueAt);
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
      <TextArea label={t.commentLabel} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
      <div ref={field}><DatePicker value={day} onChange={setDay} labels={{ ...dateLabels, field: t.revisionDateLabel }} min={today} today={today} /></div>
    </Dialog>
  );
}

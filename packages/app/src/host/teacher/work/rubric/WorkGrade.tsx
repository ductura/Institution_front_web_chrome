"use client";

import { Button, Checkbox, Dialog, OptionGroup, TextArea, TextField } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { secondFactorPort } from "../../../auth/second-factor";
import { useStepUp } from "../../../auth/StepUp";
import { withStepUp, type StepUpPort, type StepUpProblem } from "../../../auth/with-step-up";
import { LoadAlert } from "../../../states/States";
import { WorkPoints } from "../../../shared/points-rule/WorkPoints";
import { SubmissionNotice } from "../SubmissionNotice";
import { shownSubmissionHr } from "../shown-submission.messages.hr";
import { judge, sendForSubmission, type ShownSubmission } from "../shown-submission";
import styles from "./WorkGrade.module.css";
import { dropGradeDraft, keepGradeDraft, readGradeDraft } from "./grade-draft";
import { workGradeHr as t } from "./messages.hr";
import { readWorkGrade, saveWorkGrade, type Call, type GradeRead } from "../../../shared/work-grade/work-grade-port";
import { buildPut, changesEntry, formOf, GRADE_VALUES, historyOf, isGradeValue, REASON_MAX, type FormState, type GradeEntry, type Points, type PutBody } from "../../../shared/work-grade/work-grade-model";

type Ready = Extract<GradeRead, { kind: "ready" }>;

/** The grade alone. `previousGrade` also counts entries the student never saw, so it stays out of what the student sees. */
const gradeOnly = (e: { readonly grade: GradeEntry["grade"]; readonly points: Points | null }): string => {
  const name = t.gradeNames[e.grade] ?? e.grade;
  return e.points ? `${name}, ${t.points(e.points.value, e.points.max)}` : name;
};
const grade = (e: GradeEntry): string =>
  e.previousGrade === null ? gradeOnly(e) : `${gradeOnly(e)}, ${t.from(t.gradeNames[e.previousGrade] ?? e.previousGrade)}`;
const line = (e: GradeEntry): string => `${grade(e)}, ${e.published ? t.published : t.unpublished}`;

const isStepUpProblem = (kind: string): kind is StepUpProblem => Object.hasOwn(t.stepUp, kind);

/** The newest grade and what the student sees: `shown` is the last published entry, so a saved one may not be it. */
const status = ({ current, shown }: Pick<Ready, "current" | "shown">): string => {
  if (current === null) return t.none;
  if (current.published) return line(current);
  const saved = `${grade(current)}. ${t.savedUnseen}`;
  return shown === null || shown.id === current.id ? saved : `${saved} ${t.stillShown(gradeOnly(shown))}`;
};

/**
 * The teacher's working grade on one work and its history (NF-N-OCJENA-WEB). The grade is not official and not final;
 * the state changes only after the server confirmed. It goes to the submission that was on screen when it was entered
 * (ARH-C2); a work that was not submitted takes no grade. No average, no order by grade.
 */
export function WorkGrade({ documentId, call, submission, onSessionEnd, secondFactor }: {
  documentId: string; call: Call; submission: ShownSubmission; onSessionEnd?: () => void;
  /** Read when the server asks for a fresh code before the change. */
  secondFactor?: StepUpPort;
}) {
  const stepUp = useStepUp();
  const [read, setRead] = useState<GradeRead | null>(null);
  const [form, setForm] = useState<FormState>(formOf(null));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  /** The submission the first input was for; undefined while the form is untouched. */
  const [bound, setBound] = useState<string | undefined>(undefined);
  /** A send of this input got no answer, so the grade may already be saved. */
  const [unsure, setUnsure] = useState(false);
  /** The form shows what was typed before the page was loaded again. */
  const [restored, setRestored] = useState(false);
  /** A change of a recorded grade waits here until the teacher confirms it (E30). */
  const [confirming, setConfirming] = useState<PutBody | null>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const alive = useRef(true);
  const sending = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    setRead(null);
    const result = await readWorkGrade(call, documentId);
    if (!alive.current) return;
    if (result.kind === "ready") {
      const typed = readGradeDraft(documentId, result.current);
      setForm({ ...formOf(result.current), ...typed?.form }); setBound(typed?.submissionId); setRestored(typed !== null);
      setUnsure(false); setMessage(null);
    }
    if (result.kind === "signedOut") onSessionEnd?.();
    setRead(result);
  }, [call, documentId, onSessionEnd]);
  useEffect(() => { void load(); }, [load]);

  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "signedOut") return <p role="status">{t.signedOut}</p>;
  if (read.kind === "notFound") return <LoadAlert body={t.notFound} />;
  if (read.kind === "unavailable") {
    return <section aria-label={t.heading}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => void load() }} /></section>;
  }
  const state: Ready = read;

  const draft = submission.target.kind === "none";
  const shown = submission.target.kind === "ready" ? submission.target.id : undefined;
  const verdict = judge(bound, submission.target);
  // Input waits until the submission on screen is confirmed; a started one stays editable.
  const closed = busy || (bound === undefined && shown === undefined);
  // aria-disabled, not disabled: the Save button keeps the focus while it saves and after the dialog returns to it.
  const inert = closed || verdict !== "ok";
  /** The first input fixes the submission; a later one keeps it, even after a new submission arrived. */
  const enter = (next: Partial<FormState>) => {
    setForm({ ...form, ...next }); setMessage(null);
    if (bound === undefined) setBound(shown);
    const submissionId = bound ?? shown;
    if (submissionId !== undefined) keepGradeDraft(documentId, state.current, { submissionId, form: { ...form, ...next } });
  };
  const discard = () => {
    dropGradeDraft(documentId);
    setForm(formOf(state.current)); setBound(undefined); setRestored(false); setMessage(null);
  };

  const save = async (confirmed?: PutBody) => {
    const target = bound ?? shown;
    if (target === undefined || verdict !== "ok") return;
    const built = confirmed === undefined ? buildPut(form, state.current) : { ok: true as const, body: confirmed };
    if (!built.ok) {
      setMessage({ ok: false, text: built.error === "reasonTooLong" ? t.errors.reasonTooLong(REASON_MAX) : t.errors[built.error] });
      return;
    }
    if (confirmed === undefined && changesEntry(built.body, state.current)) {
      setBound(target); setMessage(null); setConfirming(built.body);
      return;
    }
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setMessage(null); setBound(target);
    const sent = await sendForSubmission(target, submission.recheck, () =>
      withStepUp(() => saveWorkGrade(call, documentId, { ...built.body, expectedSubmissionId: target }), "denied", stepUp.confirm, secondFactor ?? secondFactorPort()));
    sending.current = false;
    if (!alive.current) return;
    setBusy(false); setConfirming(null);
    if ("refused" in sent) return;
    const { result } = sent;
    if (result.kind === "saved") {
      setRead({ kind: "ready", current: result.current, shown: result.shown, history: result.history });
      dropGradeDraft(documentId);
      setForm(formOf(result.current)); setBound(undefined); setUnsure(false); setRestored(false);
      setMessage({ ok: true, text: t.saved });
      return;
    }
    if (result.kind === "signedOut") onSessionEnd?.();
    if (result.kind === "unconfirmed") setUnsure(true);
    if (isStepUpProblem(result.kind)) {
      setMessage({ ok: false, text: unsure ? `${shownSubmissionHr.unconfirmed} ${t.stepUp[result.kind]}` : t.stepUp[result.kind] });
      return;
    }
    // A refusal says nothing about an earlier send that got no answer.
    if (result.kind === "unconfirmed" || (unsure && (result.kind === "conflict" || result.kind === "failed" || result.kind === "denied"))) {
      setMessage({ ok: false, text: shownSubmissionHr.unconfirmed });
      return;
    }
    setMessage({ ok: false, text: result.kind === "signedOut" ? t.signedOut : result.kind === "conflict" ? t.conflict : result.kind === "invalid" ? t.invalid : result.kind === "gone" ? t.notFound : t.failed });
  };

  const history = historyOf(state.history);
  return (<>
    <section aria-label={t.heading}>
      <h2>{t.heading}</h2>
      <p>{t.note}</p>
      <p role="status">{status(state)}</p>
      <WorkPoints documentId={documentId} call={call} />
      {restored && <>
        <p role="status">{t.restored}</p>
        <Button type="button" tone="secondary" disabled={busy} onClick={discard}>{t.discard}</Button>
      </>}
      <OptionGroup legend={t.gradeLegend} name={`work-grade-${documentId}`} disabled={closed}
        value={form.grade ?? ""} options={GRADE_VALUES.map((v) => ({ value: v, label: t.gradeNames[v] ?? v }))}
        onChange={(v) => { if (isGradeValue(v)) enter({ grade: v }); }} />
      <TextField label={t.pointsValue} hint={t.pointsHint} inputMode="decimal" value={form.pointsValue} disabled={closed}
        onChange={(e) => enter({ pointsValue: e.target.value })} />
      <TextField label={t.pointsMax} inputMode="decimal" value={form.pointsMax} disabled={closed}
        onChange={(e) => enter({ pointsMax: e.target.value })} />
      <TextArea label={t.reasonLabel} hint={t.reasonHint} rows={2} maxLength={REASON_MAX} value={form.reason} disabled={closed}
        onChange={(e) => enter({ reason: e.target.value })} />
      <Checkbox label={t.publish} hint={t.publishHint} checked={form.publish} disabled={closed}
        onChange={(e) => enter({ publish: e.target.checked })} />
      {/* A new notice for each input, so what it said about the last one does not stay. */}
      <SubmissionNotice key={bound === undefined ? "before" : "input"} verdict={verdict} submission={submission} unsure={unsure}
        draft={bound === undefined ? t.draft : undefined} onContinue={draft ? undefined : () => { setBound(shown); setMessage(null); }} />
      <Button type="button" aria-disabled={inert || undefined} onClick={() => { if (!inert) void save(); }}>{t.save}</Button>
      {message !== null && (message.ok ? <p role="status" aria-live="polite">{message.text}</p> : <LoadAlert body={message.text} />)}
      <h3>{t.historyHeading}</h3>
      {history.length === 0 ? <p>{t.historyEmpty}</p> : (
        <ul>
          {history.map((e) => (
            <li key={e.id}>
              <time dateTime={e.recordedAt}>{e.recordedAt.slice(0, 10)}</time>{" "}{line(e)}
              {e.reason !== null && <p>{t.reasonIs(e.reason)}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
    {/* Outside the section: the fold indents what stands inside a card, and a dialog belongs in the middle of the window. */}
      <Dialog open={confirming !== null} title={t.changeTitle} initialFocus={safe} dismissible={!busy} onClose={() => { if (!busy) setConfirming(null); }}
        actions={<>
          <Button tone="primary" busy={busy} disabled={verdict !== "ok"} onClick={() => { if (confirming !== null) void save(confirming); }}>{t.changeConfirm}</Button>
          <Button ref={safe} tone="secondary" disabled={busy} onClick={() => setConfirming(null)}>{t.changeCancel}</Button>
        </>}>
        {confirming !== null && state.current !== null && <div className={styles.confirm}>
          <p className={styles.change} data-change="">
            <span className="visually-hidden">{t.changeBefore}</span>{gradeOnly(state.current)}
            <span aria-hidden="true"> → </span>
            <span className="visually-hidden">{t.changeAfter}</span>{gradeOnly({ grade: confirming.grade, points: confirming.points === undefined ? state.current.points : confirming.points })}
          </p>
          {confirming.reason !== null && <p>{t.reasonIs(confirming.reason)}</p>}
          <p>{confirming.publish ? t.changePublished : t.changeUnpublished}</p>
          <p>{t.changeTrace}</p>
          {/* Why the confirm button is off is said where the teacher is looking, not only behind the dialog. */}
          {verdict !== "ok" && <SubmissionNotice verdict={verdict} submission={submission} unsure={unsure} />}
        </div>}
      </Dialog>
    {stepUp.dialog}
  </>);
}

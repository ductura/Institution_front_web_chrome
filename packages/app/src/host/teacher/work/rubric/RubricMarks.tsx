"use client";

import { WorkingTools, CriterionTools } from "./CriterionTools";
import { Button, OptionGroup, TextArea } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { LoadAlert } from "../../../states/States";
import { SubmissionNotice } from "../SubmissionNotice";
import { shownSubmissionHr } from "../shown-submission.messages.hr";
import { boundOf, judge, sendForSubmission, type Bound, type ShownSubmission } from "../shown-submission";
import { AiContext } from "./AiContext";
import { AssessmentPublication } from "./AssessmentPublication";
import type { Facts } from "../../n06/model";
import { canReplayPassage } from "./criterion-passages";
import { CriterionPassages, useCriterionPassages } from "./CriterionPassages";
import { criterionPassagesHr } from "./criterion-passages.messages.hr";
import { ObjectionAnswers } from "./ObjectionAnswers";
import { rubricMarksHr as t } from "./messages.hr";
import { MARKS_SAVED } from "../../../shared/points-rule/port";
import { useWorkPoints } from "../../../shared/points-rule/WorkPoints";
import { readRubricMarks, saveMark, type Call, type MarksRead } from "./port";
import { isChanged, joinRows, noteValue, NOTE_MAX, withMark, type Level, type Mark } from "./rubric-marks-model";

const NONE = "none";

type PublishProps = Parameters<typeof AssessmentPublication>[0];

/**
 * NF-N-PRIGOVOR-WEB: the publication to the student and, under it, the student's objections to it. A publication that
 * replaces an earlier one (a correction, confirmed by the server) is what an answer "Ispravio sam procjenu" names.
 */
function PublishAndAnswer(props: Omit<PublishProps, "onPublished">) {
  const [corrected, setCorrected] = useState<string | null>(null);
  return <>
    <AssessmentPublication {...props} onPublished={(p) => { if (p.replaces !== null) setCorrected(p.id); }} />
    <ObjectionAnswers documentId={props.documentId} call={props.call} correctedPublicationId={corrected} onSessionEnd={props.onSessionEnd} />
  </>;
}
/** `bound`: the submission the first input was for; undefined while the form is untouched. `unsure`: a send of it got no answer. */
type Form = { level: Level | null; note: string; busy: boolean; message: string | null; bound?: Bound; unsure?: boolean };

/**
 * The teacher's level mark per criterion of the assignment's rubric, on one work (WEB-V17-RUBRIC-MARK).
 * A mark goes to the submission that was on screen when it was entered (ARH-C2).
 * Without a rubric only the text for the student can be published. Never shows a number, a sum, a grade or an order.
 */
export function RubricMarks({ documentId, call, submission, onSessionEnd, replayFacts }: { replayFacts?: Pick<Facts, "state" | "receipt" | "withheld"> | null; documentId: string; call: Call; submission: ShownSubmission; onSessionEnd?: () => void }) {
  const [read, setRead] = useState<MarksRead | null>(null);
  const points = useWorkPoints(call, documentId);
  const passages = useCriterionPassages(call, documentId);
  const [marks, setMarks] = useState<readonly Mark[]>([]);
  const [forms, setForms] = useState<Record<string, Form>>({});
  const alive = useRef(true);
  const sending = useRef(new Set<string>());
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    setRead(null);
    const result = await readRubricMarks(call, documentId);
    if (!alive.current) return;
    if (result.kind === "ready") { setMarks(result.marks); setForms({}); }
    if (result.kind === "signedOut") onSessionEnd?.();
    setRead(result);
  }, [call, documentId, onSessionEnd]);
  useEffect(() => { void load(); }, [load]);

  // Input the server does not hold yet: closing or reloading the tab asks first.
  const unsaved = read?.kind === "ready" && marks.some((m) => Object.hasOwn(forms, m.criterionId) && isChanged(m, forms[m.criterionId]!.level, forms[m.criterionId]!.note));
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "textOnly") {
    const target = boundOf(submission.target);
    return (
      <section aria-label={t.heading}>
        <AiContext documentId={documentId} call={call} />
        {target !== undefined && read.rubricVersion === 0 && <WorkingTools key={target ?? "draft"} bound={target} documentId={documentId} call={call} />}
        <PublishAndAnswer documentId={documentId} call={call} submission={submission} rubric={[]} rubricVersion={read.rubricVersion} marks={[]} onSessionEnd={onSessionEnd} />
      </section>
    );
  }
  if (read.kind === "signedOut") return <p role="status">{t.signedOut}</p>;
  if (read.kind === "notFound") return <LoadAlert body={t.notFound} />;
  if (read.kind === "unavailable") {
    return <section aria-label={t.heading}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => void load() }} /></section>;
  }

  const own = (all: Record<string, Form>, m: Mark): Form => (Object.hasOwn(all, m.criterionId) ? all[m.criterionId] : undefined) ?? { level: m.level, note: m.note ?? "", busy: false, message: null };
  const form = (m: Mark): Form => own(forms, m);
  // From the state at the time of the change, so an answer never undoes the input of another criterion.
  const patch = (m: Mark, next: Partial<Form>) => setForms((all) => ({ ...all, [m.criterionId]: { ...own(all, m), ...next } }));

  const shown = boundOf(submission.target);
  /** The first input fixes the submission; a later one keeps it, even after a new submission arrived. */
  const enter = (m: Mark, next: Partial<Form>) => {
    const { bound } = form(m);
    patch(m, { ...next, message: null, bound: bound === undefined ? shown : bound });
  };

  const save = async (m: Mark) => {
    const f = form(m);
    const bound = f.bound === undefined ? shown : f.bound;
    if (bound === undefined || judge(bound, submission.target) !== "ok") return;
    const note = noteValue(f.note);
    if (!note.ok) { patch(m, { message: t.noteTooLong(NOTE_MAX) }); return; }
    if (sending.current.has(m.criterionId)) return;
    sending.current.add(m.criterionId);
    patch(m, { busy: true, message: null, bound });
    const sent = await sendForSubmission(bound, submission.recheck, (expected) => saveMark(call, documentId, m.criterionId, f.level, note.note, expected));
    sending.current.delete(m.criterionId);
    if (!alive.current) return;
    if ("refused" in sent) { patch(m, { busy: false }); return; }
    const { result } = sent;
    if (result.kind === "saved") {
      window.dispatchEvent(new Event(MARKS_SAVED));
      setMarks((all) => withMark(all, result.mark));
      setForms((all) => ({ ...all, [m.criterionId]: { level: result.mark.level, note: result.mark.note ?? "", busy: false, message: t.saved } }));
    } else {
      const unsure = f.unsure === true || result.kind === "unconfirmed";
      const unconfirmed = result.kind === "unconfirmed" || (unsure && (result.kind === "conflict" || result.kind === "failed"));
      patch(m, { busy: false, unsure, message: unconfirmed ? shownSubmissionHr.unconfirmed : result.kind === "gone" ? t.conflictGone : result.kind === "signedOut" ? t.signedOut : result.kind === "conflict" ? t.conflict : t.failed });
      if (result.kind === "signedOut") onSessionEnd?.();
    }
  };

  const sameRubric = read.rubricVersion === read.currentVersion && passages.read?.kind === "ready"
    && passages.read.rubricVersion === read.currentVersion;
  const started = Object.values(forms).some((f) => f.bound !== undefined);
  return (
    <section aria-label={t.heading}>
      <h2>{t.heading}</h2>
      <p>{points?.sum ? t.note : `${t.note} ${t.noSum}`}</p>
      <AiContext documentId={documentId} call={call} />
      {read.rubricVersion !== read.currentVersion && <p role="status">{t.versionNote}</p>}
      {passages.read?.kind === "ready" && !sameRubric && <p role="status">{criterionPassagesHr.versionMismatch}</p>}
      {passages.read?.kind === "unavailable" && <div role="status">{criterionPassagesHr.unavailable} <Button type="button" tone="secondary" onClick={passages.reload}>{criterionPassagesHr.retry}</Button></div>}
      {!started && <SubmissionNotice verdict={judge(undefined, submission.target)} submission={submission} />}
      <ul>
        {joinRows(read.rubric, marks).map(({ criterion, mark }) => {
          const f = form(mark);
          // Input waits until the submission on screen is confirmed; a started one stays editable. While a save is on its
          // way level and note are both closed: the answer replaces the form, so anything entered meanwhile would be lost.
          const closed = f.busy || (f.bound === undefined && shown === undefined);
          const verdict = judge(f.bound, submission.target);
          // aria-disabled, not disabled: the button the teacher just pressed keeps the focus while it saves and after.
          const inert = closed || verdict !== "ok" || !isChanged(mark, f.level, f.note);
          const title = criterion?.title ?? t.unknownCriterion;
          // M30: leaving the criterion saves it; the mark stays hidden from the student until the publication.
          return (
            <li key={mark.criterionId} onMouseDown={(event) => {
              // A press on a control of this criterion moves the focus straight to it. Left to the browser, a label takes
              // the focus away first (relatedTarget null), the save locks the group and the click that follows is lost.
              const pressed = (event.target as Element).closest<HTMLElement>("label, input, button, a");
              if (!pressed) return;
              event.preventDefault();
              (pressed instanceof HTMLLabelElement ? pressed.control : pressed)?.focus({ preventScroll: true });
            }} onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget) && isChanged(mark, f.level, f.note)) void save(mark);
            }}>
              <OptionGroup legend={title} name={`rubric-${mark.criterionId}`} disabled={closed}
                value={f.level === null ? NONE : String(f.level)}
                options={[
                  ...(criterion?.levels.map((level, i) => ({ value: String(i), label: level.descriptor !== "" ? `${level.label} — ${level.descriptor}` : level.label })) ?? []),
                  { value: NONE, label: t.noLevel },
                ]}
                onChange={(value) => enter(mark, { level: value === NONE ? null : (Number(value) as Level) })} />
              {sameRubric && criterion !== null && <CriterionPassages key={read.currentVersion} passages={passages} criterionId={mark.criterionId} title={title} documentId={documentId} call={call}
                canReplay={verdict === "ok" && canReplayPassage(replayFacts, submission)} workHref={submission.href} revision={submission.revision} shown={shown} onSessionEnd={onSessionEnd} />}
              {sameRubric && criterion !== null && shown !== undefined && <CriterionTools key={JSON.stringify([shown,read.currentVersion])} bound={shown} criterionId={mark.criterionId} version={read.currentVersion} documentId={documentId} call={call} />}
              <TextArea label={t.noteLabel(title)} rows={2} value={f.note} maxLength={NOTE_MAX} disabled={closed}
                onChange={(event) => enter(mark, { note: event.target.value })} />
              <Button type="button" aria-disabled={inert || undefined} onClick={() => { if (!inert) void save(mark); }}>{t.save}</Button>
              {f.bound !== undefined && <SubmissionNotice verdict={verdict} submission={submission} unsure={f.unsure} onContinue={() => patch(mark, { bound: shown, message: null })} />}
              {f.message !== null && f.message !== t.saved
                ? <LoadAlert body={f.message} />
                : <p role="status" aria-live="polite">{f.message}</p>}
            </li>
          );
        })}
      </ul>
      <PublishAndAnswer documentId={documentId} call={call} submission={submission} rubric={read.rubric} rubricVersion={read.rubricVersion}
        marks={marks} onSessionEnd={onSessionEnd} />
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog, OptionGroup, TextArea } from "@ductura/ui";
import type { createApi } from "@/client/api";
import { readAssignmentVersion } from "../../../../../../../src/client/teacher-assignment";

import { useLocale, type AppMessages } from "../../../../i18n";
import { useFocusAfterWrite } from "../../../shared/actions/focus-after-write";
import { LoadAlert } from "../../../states/States";
import { SubmissionNotice } from "../SubmissionNotice";
import { boundOf, judge, sendForSubmission, type Bound, type ShownSubmission } from "../shown-submission";
import {
  FEEDBACK_MAX, defaultExerciseCriteria, feedbackOf, publishExerciseRubric, readTeacherExerciseRubric,
  type ExerciseLevel, type PublicationInput,
} from "../../../exercise-rubric/publication";

type Props = { documentId: string; call: ReturnType<typeof createApi>; current: () => boolean; submission: ShownSubmission; assignmentId?: string };
type Answer = Awaited<ReturnType<typeof publishExerciseRubric>>["kind"];

function messageOf(t: AppMessages["exercisePublication"], answer: Answer): string {
  switch (answer) {
    case "published": return t.published;
    case "conflict": return t.conflict;
    case "invalid": return t.invalid;
    case "signedOut": return t.signedOut;
    case "notFound": return t.notFound;
    case "unavailable": return t.unavailable;
    case "unconfirmed": return t.unconfirmed;
  }
}

export function ExerciseRubricPublication({ documentId, call, current, submission, assignmentId }: Props) {
  const { exercisePublication: t, exerciseRubricDefaults } = useLocale().app;
  const [read, setRead] = useState<Awaited<ReturnType<typeof readTeacherExerciseRubric>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [selections, setSelections] = useState<ReadonlyMap<string, ExerciseLevel>>(new Map());
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  /** The submission the first input was for; undefined while nothing was entered (ARH-C1). */
  const [bound, setBound] = useState<Bound | undefined>(undefined);
  /** A send of this input got no answer, so nobody may say that nothing was published. */
  const [unsure, setUnsure] = useState(false);
  const focus = useFocusAfterWrite<HTMLDivElement>(answer);
  const safe = useRef<HTMLButtonElement>(null);
  const sending = useRef(false);
  const generation = useRef(0);
  const version = useRef<number | null>(null);

  useEffect(() => {
    const request = ++generation.current;
    setRead(null);
    if (current()) {
      // Only a practice work has this rubric: an assignment the server says is not one is not asked about.
      const rubric = () => readTeacherExerciseRubric(call, documentId);
      const answered = assignmentId === undefined ? rubric() : readAssignmentVersion(assignmentId, call).then(
        (flag) => (flag.kind === "ready" && flag.value.isPractice === false ? { kind: "hidden" as const } : rubric()), rubric);
      void answered.then((next) => {
        if (generation.current !== request || !current()) return;
        if (next.kind === "ready" && version.current !== next.version) {
          version.current = next.version;
          setSelections(new Map());
        }
        setRead(next);
      });
    }
    return () => { generation.current++; };
  }, [assignmentId, attempt, call, current, documentId]);

  const reload = () => { setAnswer(null); setAttempt((n) => n + 1); };
  if (read === null || read.kind === "hidden") return null;
  if (read.kind !== "ready") {
    return <section aria-label={t.heading}><LoadAlert body={messageOf(t, read.kind)}
      retry={read.kind === "unavailable" ? { label: t.retry, onRetry: reload } : undefined} /></section>;
  }

  const criteria = read.version === 0 ? defaultExerciseCriteria(exerciseRubricDefaults) : read.criteria;
  const normalized = feedbackOf(feedback);
  const selectedLevels: PublicationInput["selectedLevels"] = criteria.flatMap(({ id }) => {
    const level = selections.get(id);
    return level === undefined ? [] : [{ criterionId: id, level }];
  });
  const shown = boundOf(submission.target);
  const verdict = judge(bound, submission.target);
  // Input waits until the submission on screen is confirmed; a started one stays editable.
  const closed = busy || answer === "signedOut" || answer === "notFound" || (bound === undefined && shown === undefined);
  // The first input fixes the submission; a later one keeps it, even after a new submission arrived.
  const entered = () => { if (answer !== "conflict") setAnswer(null); if (bound === undefined) setBound(shown); };
  // A published or unconfirmed answer stays final until the teacher changes something: no second publication by accident.
  const canSend = !closed && verdict === "ok" && answer !== "published" && answer !== "unconfirmed" && answer !== "conflict"
    && normalized !== undefined && (selectedLevels.length > 0 || normalized !== null);
  const send = async () => {
    if (!current() || sending.current) return;
    if (!canSend || normalized === undefined || bound === undefined) { setConfirming(false); focus.answered(); return; }
    const request = generation.current;
    sending.current = true;
    setBusy(true);
    setAnswer(null);
    const input = { rubricVersion: read.version, selectedLevels, feedback: normalized };
    const sent = await sendForSubmission(bound, submission.recheck, (expected) => publishExerciseRubric(call, documentId, input, expected ?? null));
    sending.current = false;
    if (generation.current !== request || !current()) return;
    setBusy(false);
    setConfirming(false);
    focus.answered();
    if ("refused" in sent) return;
    const { kind } = sent.result;
    setUnsure(kind === "unconfirmed" || (unsure && kind !== "published"));
    setAnswer(kind);
    if (kind === "published") setBound(undefined);
  };
  const select = (id: string, value: string) => {
    entered();
    setSelections((before) => {
      const next = new Map(before);
      if (value === "0" || value === "1" || value === "2") next.set(id, Number(value) as ExerciseLevel);
      else next.delete(id);
      return next;
    });
  };

  // The confirmation is a sibling of the card: the card gives its children margins, which would move a centred dialog.
  return <>
    <section aria-label={t.heading}>
      <h2>{t.heading}</h2>
      <p>{t.help}</p>
      {criteria.map((criterion) => <OptionGroup key={criterion.id}
        legend={criterion.title}
        name={`exercise-publication-${criterion.id}`}
        value={String(selections.get(criterion.id) ?? "none")}
        disabled={closed}
        options={[
          ...criterion.levels.map(({ label, descriptor }, index) => ({
            value: String(index), label: descriptor === "" ? label : `${label} — ${descriptor}`,
          })),
          { value: "none", label: t.skip },
        ]}
        onChange={(value) => select(criterion.id, value)}
      />)}
      <TextArea label={t.feedback} rows={3} maxLength={FEEDBACK_MAX} value={feedback}
        disabled={closed}
        onChange={(event) => {
          entered();
          setFeedback(event.target.value);
        }} />
      <Button type="button" disabled={!canSend} onClick={() => setConfirming(true)}>{t.publish}</Button>
      {busy && <p role="status">{t.working}</p>}
      {normalized === undefined && <LoadAlert body={t.invalid} />}
      <div ref={focus.ref} tabIndex={-1}>
        <SubmissionNotice verdict={verdict} submission={submission} unsure={unsure} onContinue={bound === undefined ? undefined : () => setBound(shown)} />
        {answer !== null && (answer === "published" ? <p role="status">{t.published}</p> : <LoadAlert body={messageOf(t, answer)}
          retry={answer === "conflict" ? { label: t.retry, onRetry: reload } : undefined} />)}
      </div>
    </section>
    <Dialog open={confirming} title={t.confirmTitle} initialFocus={safe} dismissible={!busy} onClose={() => { if (!busy) setConfirming(false); }}
      actions={<>
        <Button ref={safe} tone="secondary" disabled={busy} onClick={() => setConfirming(false)}>{t.cancel}</Button>
        <Button tone="primary" busy={busy} onClick={() => void send()}>{t.confirmSend}</Button>
      </>}>
      {selectedLevels.length === 0 ? <p>{t.confirmNoLevels}</p>
        : <ul>{criteria.flatMap(({ id, title, levels }) => {
          const level = selections.get(id);
          return level === undefined ? [] : [<li key={id}>{`${title}: ${levels[level]?.label ?? ""}`}</li>];
        })}</ul>}
      <p>{normalized ?? t.confirmNoText}</p>
    </Dialog>
  </>;
}

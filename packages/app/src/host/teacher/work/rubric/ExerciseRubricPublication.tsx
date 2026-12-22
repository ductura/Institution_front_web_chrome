"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog, OptionGroup, TextArea } from "@ductura/ui";
import type { createApi } from "@/client/api";

import { useLocale, type AppMessages } from "../../../../i18n";
import { useFocusAfterWrite } from "../../../shared/actions/focus-after-write";
import { LoadAlert } from "../../../states/States";
import {
  FEEDBACK_MAX, defaultExerciseCriteria, feedbackOf, publishExerciseRubric, readTeacherExerciseRubric,
  type ExerciseLevel, type PublicationInput,
} from "../../../exercise-rubric/publication";

type Props = { documentId: string; call: ReturnType<typeof createApi>; current: () => boolean };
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

export function ExerciseRubricPublication({ documentId, call, current }: Props) {
  const { exercisePublication: t, exerciseRubricDefaults } = useLocale().app;
  const [read, setRead] = useState<Awaited<ReturnType<typeof readTeacherExerciseRubric>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [selections, setSelections] = useState<ReadonlyMap<string, ExerciseLevel>>(new Map());
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const focus = useFocusAfterWrite<HTMLDivElement>(answer);
  const safe = useRef<HTMLButtonElement>(null);
  const sending = useRef(false);
  const generation = useRef(0);
  const version = useRef<number | null>(null);

  useEffect(() => {
    const request = ++generation.current;
    setRead(null);
    if (current()) {
      void readTeacherExerciseRubric(call, documentId).then((next) => {
        if (generation.current !== request || !current()) return;
        if (next.kind === "ready" && version.current !== next.version) {
          version.current = next.version;
          setSelections(new Map());
        }
        setRead(next);
      });
    }
    return () => { generation.current++; };
  }, [attempt, call, current, documentId]);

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
  // A published or unconfirmed answer stays final until the teacher changes something: no second publication by accident.
  const canSend = !busy && answer !== "published" && answer !== "unconfirmed" && answer !== "conflict" && answer !== "signedOut" && answer !== "notFound"
    && normalized !== undefined && (selectedLevels.length > 0 || normalized !== null);
  const send = async () => {
    if (!current() || !canSend || sending.current || normalized === undefined) return;
    const request = generation.current;
    sending.current = true;
    setBusy(true);
    setAnswer(null);
    const outcome = await publishExerciseRubric(call, documentId, {
      rubricVersion: read.version, selectedLevels, feedback: normalized,
    });
    sending.current = false;
    if (generation.current !== request || !current()) return;
    setBusy(false);
    setConfirming(false);
    setAnswer(outcome.kind);
    focus.answered();
  };
  const select = (id: string, value: string) => {
    if (answer !== "conflict") setAnswer(null);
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
        disabled={busy || answer === "signedOut" || answer === "notFound"}
        options={[
          ...criterion.levels.map(({ label, descriptor }, index) => ({
            value: String(index), label: descriptor === "" ? label : `${label} — ${descriptor}`,
          })),
          { value: "none", label: t.skip },
        ]}
        onChange={(value) => select(criterion.id, value)}
      />)}
      <TextArea label={t.feedback} rows={3} maxLength={FEEDBACK_MAX} value={feedback}
        disabled={busy || answer === "signedOut" || answer === "notFound"}
        onChange={(event) => {
          setFeedback(event.target.value);
          if (answer !== "conflict") setAnswer(null);
        }} />
      <Button type="button" disabled={!canSend} onClick={() => setConfirming(true)}>{t.publish}</Button>
      {busy && <p role="status">{t.working}</p>}
      {normalized === undefined && <LoadAlert body={t.invalid} />}
      {answer !== null && <div ref={focus.ref} tabIndex={-1}>
        {answer === "published" ? <p role="status">{t.published}</p> : <LoadAlert body={messageOf(t, answer)}
          retry={answer === "conflict" ? { label: t.retry, onRetry: reload } : undefined} />}
      </div>}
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

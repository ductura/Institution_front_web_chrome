"use client";

// STU-PLANER: "Moj plan do roka" beside the writing planner. The student's own steps of this assignment, each with its
// own mini deadline, kept by the existing student.assignment-plan.get/put (the same plan "Zadaci" shows). The steps
// keep the student's own order, so a row never moves under the focus while its date is typed.
import { Button, Checkbox, TextField } from "@ductura/ui";
import { useRef, useState, type FormEvent } from "react";

import { MAX_STEP_LENGTH, MAX_STEPS, isPlanDay } from "../../student/home/plan";
import { homeText } from "../../student/home/messages.hr";
import { usePlan } from "../../student/home/PlanParts";
import { chapterLengthHr } from "./messages.hr";
import { deadlineLine, nextDated, shortDay, stepStanding } from "./personal-steps";
import styles from "./PersonalSteps.module.css";

const t = chapterLengthHr.mine;
const p = homeText.plan;

export function PersonalSteps({ assignmentId, dueAt, now = Date.now() }: { assignmentId: string; dueAt?: string | null; now?: number }) {
  const plan = usePlan(assignmentId);
  const [day, setDay] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { steps, status } = plan;
  // A list that was never read is not an empty one, and writing onto it could replace what the server keeps.
  const read = status === "ready" || status === "unsaved";
  const full = steps.length >= MAX_STEPS;
  const next = nextDated(steps, now);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (plan.draft.trim() === "" || full) return;
    plan.add(plan.draft, isPlanDay(day) ? day : undefined);
    plan.setDraft("");
    setDay("");
    input.current?.focus();
  };
  return (
    <section className={styles.plan} aria-label={t.title} data-personal-plan={status}>
      <h3 className={styles.head}>{t.title}</h3>
      <p className={styles.note}>{deadlineLine(dueAt, now)}</p>
      {status === "loading" ? <p className={styles.note} role="status">{t.loading}</p> : null}
      {status === "unavailable" ? (
        <>
          <p className={styles.note} role="alert">{t.unavailable}</p>
          <Button tone="quiet" onClick={plan.retry}>{t.retry}</Button>
        </>
      ) : null}
      {read ? (
        <>
          {plan.temporary ? <p className={styles.note} role="alert">{p.temporary}</p> : <p className={styles.note}>{p.note}</p>}
          {next ? <p className={styles.note}>{t.next(shortDay(next.day), next.text)}</p> : null}
          {steps.length === 0 ? <p className={styles.note}>{p.empty}</p> : (
            <ul className={styles.rows} aria-label={p.listLabel}>
              {steps.map((step) => (
                <li key={step.id} className={styles.row}>
                  <Checkbox className={styles.check} label={step.text} checked={step.done} hint={stepStanding(step, dueAt, now)}
                    onChange={(event) => plan.toggle(step.id, event.target.checked)} />
                  <TextField className={styles.day} type="date" label={t.stepDay(step.text)} value={step.day ?? ""}
                    onChange={(event) => {
                      const { value } = event.target;
                      if (value === "" || isPlanDay(value)) plan.schedule(step.id, value || null);
                    }} />
                  <Button tone="quiet" className={styles.remove} aria-label={p.remove.replace("{text}", step.text)}
                    onClick={() => { plan.remove(step.id); input.current?.focus(); }}>{p.remove.replace(": {text}", "")}</Button>
                </li>
              ))}
            </ul>
          )}
          <form className={styles.add} onSubmit={submit}>
            <TextField ref={input} label={p.inputLabel} value={plan.draft} maxLength={MAX_STEP_LENGTH} autoComplete="off"
              onChange={(event) => plan.setDraft(event.target.value)} />
            <TextField type="date" label={t.newDay} value={day} onChange={(event) => setDay(event.target.value)} />
            <Button tone="quiet" type="submit" disabled={full || plan.draft.trim() === ""}>{p.add}</Button>
          </form>
          {full ? <p className={styles.note}>{p.full}</p> : null}
          <Button tone="quiet" disabled={full} onClick={() => { void plan.suggest(); }}>{p.suggest}</Button>
          {plan.suggestion === null ? null : <p className={styles.note} role="status">{p.suggestion[plan.suggestion]}</p>}
        </>
      ) : null}
    </section>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { homeText as t } from "./messages.hr";
import { addStep, isPlanDay, isTemporaryPlan, loadSteps, MAX_STEP_LENGTH, MAX_STEPS, nextStep, planKey, progress, removeStep, saveSteps, setDay, setDone, type Step } from "./plan";
import styles from "./TasksDesk.module.css";

export type PlanState = {
  readonly temporary: boolean;
  readonly steps: readonly Step[];
  /** The step just marked from the card, offered once for undo. */
  readonly last: Step | null;
  add: (text: string) => void;
  remove: (id: string) => void;
  toggle: (id: string, done: boolean) => void;
  /** Plans the step for a day (`YYYY-MM-DD`), or clears the day with null. The deadline never moves. */
  schedule: (id: string, day: string | null) => void;
  /** Marks the next step done from the card and remembers it for undo. */
  complete: () => void;
  undo: () => void;
};

/**
 * FUN-MOJ-PLAN: the student's own steps of one task. The first render (and the server's) has none; the saved ones
 * are read after mount, so the markup never differs between the two.
 */
export function usePlan(taskId: string): PlanState {
  const [steps, setSteps] = useState<readonly Step[]>([]);
  const [temporary, setTemporary] = useState(false);
  const [last, setLast] = useState<Step | null>(null);
  useEffect(() => {
    setSteps(loadSteps(taskId));
    setTemporary(isTemporaryPlan(taskId));
    // Another tab of this browser changed the same plan (or cleared the store): show what is saved now.
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === planKey(taskId)) setSteps(loadSteps(taskId));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [taskId]);
  // Each change is made to the plan as saved now, never to this tab's older copy, so a step added in another tab stays.
  const change = useCallback((edit: (saved: Step[]) => Step[]) => {
    const next = edit(loadSteps(taskId));
    setSteps(next);
    saveSteps(taskId, next);
    setTemporary(isTemporaryPlan(taskId));
  }, [taskId]);
  return {
    steps,
    temporary,
    last,
    add: (text) => { setLast(null); change((saved) => addStep(saved, text)); },
    remove: (id) => { setLast(null); change((saved) => removeStep(saved, id)); },
    toggle: (id, done) => { setLast(null); change((saved) => setDone(saved, id, done)); },
    schedule: (id, day) => { setLast(null); change((saved) => setDay(saved, id, day)); },
    complete: () => {
      const step = nextStep(loadSteps(taskId));
      if (step === null) return;
      setLast(step);
      change((saved) => setDone(saved, step.id, true));
    },
    undo: () => {
      if (last === null) return;
      change((saved) => setDone(saved, last.id, false));
      setLast(null);
    },
  };
}

/** Done of all steps as a small dial; the text beside it says the same, so it is hidden from assistive technology. */
function Dial({ done, total }: { done: number; total: number }) {
  return (
    <svg className={styles.ring} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle className={styles.rtrack} cx="10" cy="10" r="8" pathLength="100" />
      <circle className={styles.rfill} cx="10" cy="10" r="8" pathLength="100" strokeDasharray={`${total === 0 ? 0 : Math.round((done / total) * 100)} 100`} />
    </svg>
  );
}

const progressText = (done: number, total: number) => total === 1 ? t.plan.progressOne : t.plan.progress.replace("{done}", String(done)).replace("{total}", String(total));

/** On the "Sljedeći rok" card: the next unfinished step with a quiet button to mark it, and the progress that opens the plan. */
export function HeroPlan({ plan, title, panelId, open, onOpen, unknown = false }: { plan: PlanState; title: string; panelId: string; open: boolean; onOpen: () => void; unknown?: boolean }) {
  const { steps, last } = plan;
  const next = nextStep(steps);
  const { done, total } = progress(steps);
  const markRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<"undo" | "mark" | null>(null);
  // The button that was pressed leaves the page, so the focus goes to its counterpart.
  useEffect(() => {
    if (focusAfter.current === "undo") undoRef.current?.focus();
    else if (focusAfter.current === "mark") markRef.current?.focus();
    focusAfter.current = null;
  }, [steps]);
  if (total === 0) {
    return (
      <span className={styles.plan}>
        {/* Opens the plan (never closes it), so no aria-expanded; it points at the panel only while that exists. */}
        <button type="button" className={styles.planLink} aria-controls={open ? panelId : undefined}
          aria-label={t.plan.addStepsFor.replace("{title}", title)} onClick={onOpen}>
          {t.plan.addSteps}
        </button>
      </span>
    );
  }
  return (
    <span className={styles.plan}>
      <button type="button" className={styles.planProgress} aria-controls={open ? panelId : undefined}
        aria-label={t.plan.openPlan.replace("{progress}", progressText(done, total))} onClick={onOpen}>
        <Dial done={done} total={total} />
        <span aria-hidden="true">{progressText(done, total)}</span>
      </button>
      {/* With the work's state not known the card says nothing of the submission (DIZ-ZADACI-STATUS). */}
      {next === null ? <span className={styles.planNote}>{unknown ? t.plan.allDoneOnly : t.plan.allDone}</span> : (
        <>
          <span className={styles.planNote}>{t.plan.next.replace("{text}", next.text)}</span>
          <button ref={markRef} type="button" className={styles.planAct} aria-label={t.plan.markDoneFor.replace("{text}", next.text)}
            onClick={() => { focusAfter.current = "undo"; plan.complete(); }}>{t.plan.markDone}</button>
        </>
      )}
      <span className={styles.sr} role="status" aria-live="polite">{last === null || plan.temporary ? "" : t.plan.undone.replace("{text}", last.text)}</span>
      {last === null ? null : (
        <button ref={undoRef} type="button" className={styles.planAct} aria-label={t.plan.undoFor.replace("{text}", last.text)}
          onClick={() => { focusAfter.current = "mark"; plan.undo(); }}>{t.plan.undo}</button>
      )}
    </span>
  );
}

/** In the instructions panel: the checklist of the student's steps, a field to add one and a button to remove each. */
export function PlanSection({ plan, taskId, focusKey = 0 }: { plan: PlanState; taskId: string; focusKey?: number }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // Each request from the card's plan line moves the focus to the field; the instructions button only opens the panel.
  useEffect(() => { if (focusKey > 0) input.current?.focus(); }, [focusKey]);
  const full = plan.steps.length >= MAX_STEPS;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() === "" || full) return;
    plan.add(text);
    setText("");
    input.current?.focus();
  };
  const headingId = `po-plan-${taskId}`;
  return (
    // aria-live off: the panel around it is a live region for the instructions; editing steps must not re-read them.
    <section className={styles.planBox} aria-labelledby={headingId} aria-live="off">
      <h4 id={headingId} className={styles.planHead}>{t.plan.heading}</h4>
      {plan.temporary ? <p className={styles.dnote} role="alert">{t.plan.temporary}</p> : <p className={styles.dnote}>{t.plan.note}</p>}
      {plan.steps.length === 0 ? <p className={styles.dnote}>{t.plan.empty}</p> : (
        <ul className={styles.steps} aria-label={t.plan.listLabel}>
          {plan.steps.map((step) => (
            <li key={step.id} className={styles.step}>
              <label className={styles.stepLabel} data-done={step.done || undefined}>
                <input type="checkbox" checked={step.done} onChange={(event) => plan.toggle(step.id, event.target.checked)} />
                <span>{step.text}</span>
              </label>
              <input type="date" className={styles.stepDay} value={step.day ?? ""} aria-label={t.plan.dayFor.replace("{text}", step.text)}
                onChange={(event) => {
                  // A partially typed date can look empty without being a request to clear it.
                  const { value, validity } = event.currentTarget;
                  if (validity.badInput || (value !== "" && !isPlanDay(value))) return;
                  plan.schedule(step.id, value || null);
                }} />
              <button type="button" className={styles.stepRemove} aria-label={t.plan.remove.replace("{text}", step.text)}
                onClick={() => { plan.remove(step.id); input.current?.focus(); }}>
                <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className={styles.stepForm} onSubmit={submit}>
        <input ref={input} className={styles.stepInput} type="text" value={text} maxLength={MAX_STEP_LENGTH}
          aria-label={t.plan.inputLabel} placeholder={t.plan.inputPlaceholder} autoComplete="off" onChange={(event) => setText(event.target.value)} />
        <button type="submit" className={styles.planAct} disabled={full || text.trim() === ""}>{t.plan.add}</button>
      </form>
      {full ? <p className={styles.dnote}>{t.plan.full}</p> : null}
    </section>
  );
}

"use client";

import { completionColor } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { homeText as t } from "./messages.hr";
import { addStep, isPlanDay, MAX_STEP_LENGTH, MAX_STEPS, removeStep, setDay, setDone, type Step } from "./plan";
import { changePlan, planSnapshot, readSuggestion, refreshPlan, serverPlanSnapshot, subscribePlan, withSuggestion, type PlanStatus } from "./plan-store";
import styles from "./Plan.module.css";

export type PlanState = {
  /** The page holds changes the server did not take (or could not read the plan): they last only while it is open. */
  readonly temporary: boolean;
  /** Whether the plan was read: an empty list means "no steps" only when it is "ready" or "unsaved". */
  readonly status: PlanStatus;
  /** Reads the plan again after a failed read. */
  retry: () => void;
  /** Unsaved text belongs to this task while its row stays mounted. */
  readonly draft: string;
  setDraft: (value: string) => void;
  readonly steps: readonly Step[];
  /** What the last request for an automatic plan came to, until the next edit. */
  readonly suggestion: SuggestOutcome | null;
  /** Adds a step, with its day (its own mini deadline) when one is given. */
  add: (text: string, day?: string) => void;
  remove: (id: string) => void;
  toggle: (id: string, done: boolean) => void;
  /** Plans the step for a day (`YYYY-MM-DD`), or clears the day with null. The deadline never moves. */
  schedule: (id: string, day: string | null) => void;
  /** Adds the automatic plan worked backwards from the deadline and the word goal (the assignment's, unless given). */
  suggest: (wordGoal?: number) => Promise<SuggestOutcome>;
};

export type SuggestOutcome = "added" | "none_added" | "deadline_passed" | "no_goal" | "unavailable";

const suggestedText = (words: number) => t.plan.suggestedStep.replace("{words}", String(words));

/**
 * FUN-MOJ-PLAN, STU-PLAN-WEB: the student's own steps of one task, as the server keeps them (plan-store). The first
 * render (and the server's) has none; the plan is read after mount, so the markup never differs between the two.
 */
export function usePlan(taskId: string): PlanState {
  const subscribe = useCallback((listener: () => void) => subscribePlan(taskId, listener), [taskId]);
  const snap = useSyncExternalStore(subscribe, () => planSnapshot(taskId), serverPlanSnapshot);
  const [draft, setDraft] = useState("");
  const [suggestion, setSuggestion] = useState<SuggestOutcome | null>(null);
  useEffect(() => {
    // Another tab or device may have changed the plan while this window was away.
    const onFocus = () => { void refreshPlan(taskId); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [taskId]);
  const change = (edit: (saved: Step[]) => Step[]) => { setSuggestion(null); void changePlan(taskId, edit); };
  return {
    steps: snap.steps,
    draft, setDraft,
    temporary: snap.status === "unsaved",
    status: snap.status,
    retry: () => { void refreshPlan(taskId); },
    suggestion,
    add: (text, day) => {
      change((saved) => {
        const next = addStep(saved, text);
        const added = next.length > saved.length ? next[next.length - 1] : undefined;
        return added && day ? setDay(next, added.id, day) : next;
      });
    },
    remove: (id) => change((saved) => removeStep(saved, id)),
    toggle: (id, done) => change((saved) => setDone(saved, id, done)),
    schedule: (id, day) => change((saved) => setDay(saved, id, day)),
    suggest: async (wordGoal) => {
      const read = await readSuggestion(taskId, wordGoal);
      let outcome: SuggestOutcome;
      if (read.kind !== "planned") outcome = read.kind;
      else {
        const before = planSnapshot(taskId).steps;
        const after = withSuggestion(before, read.steps, suggestedText);
        outcome = after.length > before.length ? "added" : "none_added";
        if (outcome === "added") void changePlan(taskId, (saved) => withSuggestion(saved, read.steps, suggestedText));
      }
      setSuggestion(outcome);
      return outcome;
    },
  };
}

/** In the instructions panel: the checklist of the student's steps, a field to add one and a button to remove each. */
export function PlanSection({ plan, taskId, focusKey = 0 }: { plan: PlanState; taskId: string; focusKey?: number }) {
  const { draft: text, setDraft: setText } = plan;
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
    <section style={{ accentColor: completionColor(plan.steps.filter(step => step.done).length, plan.steps.length) }} className={styles.planBox} aria-labelledby={headingId} aria-live="off">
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
          aria-label={t.plan.inputLabel} placeholder={t.plan.inputPlaceholder} autoComplete="off" enterKeyHint="done" onChange={(event) => setText(event.target.value)} />
        <button type="submit" className={styles.planAct} disabled={full || text.trim() === ""}>{t.plan.add}</button>
      </form>
      {full ? <p className={styles.dnote}>{t.plan.full}</p> : null}
      {/* STU-PLAN-WEB: the automatic plan back from the deadline; its look is Design Studio's (-IZGLED). */}
      <button type="button" className={styles.planAct} disabled={full} onClick={() => { void plan.suggest(); }}>{t.plan.suggest}</button>
      {plan.suggestion === null ? null : <p className={styles.dnote} role="status">{t.plan.suggestion[plan.suggestion]}</p>}
    </section>
  );
}

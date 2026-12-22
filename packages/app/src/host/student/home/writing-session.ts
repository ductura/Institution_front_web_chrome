/**
 * STE-TJE-1: "Dodaj termin pisanja" from an empty day of Moj tjedan. A writing session is one step of Moj plan
 * (FUN-MOJ-PLAN) with that day set, on a task the student still writes: so it shows on the day, in the task's plan and
 * on the card, and it is kept on the server the same way (plan-store, STU-PLAN-WEB). It never moves a deadline.
 * Pure logic, plus the one edit through changePlan.
 */
import type { DayItems } from "./WeekPage";
import type { TaskRow } from "./model";
import { addStep, MAX_STEPS, setDay, type Step } from "./plan";
import { changePlan, isPlanTask } from "./plan-store";
import { zagrebDayOf } from "./week";

/** A task a session can go to; `full` when its plan already holds MAX_STEPS steps. */
export type SessionTarget = { readonly row: TaskRow; readonly full: boolean };

/** Only an empty day from today on opens the dialog; a past day cannot be planned. */
export function opensSession(items: Pick<DayItems, "day" | "deadlines" | "steps">, today: string): boolean {
  return items.deadlines.length === 0 && items.steps.length === 0 && items.day >= today;
}

/**
 * The tasks a session on `day` can go to: a task or a work (the rows with a plan), not submitted, kept on the server,
 * whose deadline is that day or later. A deadline that does not parse leaves the task in, last. Nearest deadline first.
 */
export function sessionTargets(rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>, day: string): SessionTarget[] {
  const due = (row: TaskRow) => zagrebDayOf(row.dueAt);
  return rows
    .filter((row) => (row.kind === "zadatak" || row.kind === "rad") && row.unknown !== true && isPlanTask(row.id))
    .filter((row) => { const d = due(row); return d === null || d >= day; })
    .map((row) => ({ row, full: (plans.get(row.id)?.length ?? 0) >= MAX_STEPS }))
    .sort((a, b) => {
      const da = Date.parse(a.row.dueAt), db = Date.parse(b.row.dueAt);
      if (Number.isNaN(da) || Number.isNaN(db)) return Number.isNaN(da) ? (Number.isNaN(db) ? 0 : 1) : -1;
      return da - db;
    });
}

/** The plan with one more step on `day`; unchanged when the text is empty, the plan is full or the day is not real. */
export function withSession(steps: readonly Step[], text: string, day: string): Step[] {
  const added = addStep(steps, text);
  if (added.length === steps.length) return [...steps];
  const step = added[added.length - 1]!;
  const dated = setDay(added, step.id, day);
  return dated[dated.length - 1]!.day === day ? dated : [...steps];
}

/** Adds the session to the task's plan as the server keeps it. */
export function addWritingSession(taskId: string, day: string, text: string): Promise<void> {
  return changePlan(taskId, (saved) => withSession(saved, text, day));
}

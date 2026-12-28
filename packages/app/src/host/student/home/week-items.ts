/** FUN-MOJ-TJEDAN: what stands on each day of Moj tjedan and what comes after the shown week. Pure logic. */
import type { TaskRow } from "./model";
import type { Step } from "./plan";
import { zagrebDayOf } from "./week";

export type DayDeadline = { readonly row: TaskRow };
export type DayStep = { readonly row: TaskRow; readonly step: Step };
export type DayItems = { readonly day: string; readonly deadlines: readonly DayDeadline[]; readonly steps: readonly DayStep[] };

/** The deadlines due on each day and the steps planned for it, in the order of the day (deadlines by time). */
export function itemsByDay(days: readonly string[], rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>): DayItems[] {
  const buckets = new Map(days.map(day => [day, { day, deadlines: [] as DayDeadline[], steps: [] as DayStep[] }]));
  for (const row of rows) {
    const due = zagrebDayOf(row.dueAt);
    if (due) buckets.get(due)?.deadlines.push({ row });
    for (const step of plans.get(row.id) ?? []) {
      if (step.day) buckets.get(step.day)?.steps.push({ row, step });
    }
  }
  for (const { deadlines } of buckets.values()) {
    deadlines.sort((a, b) => Date.parse(a.row.dueAt) - Date.parse(b.row.dueAt));
  }
  return [...buckets.values()];
}

/** DIZ-POPISI-KONTROLE: without submitted works and finished steps, unless what is done is shown. */
export function withoutDone(rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>, completed: boolean) {
  if (completed) return { rows, plans };
  return {
    rows: rows.filter((row) => row.kind !== "predano"),
    plans: new Map([...plans].map(([id, steps]) => [id, steps.filter((step) => !step.done)] as const)),
  };
}

/** The nearest open deadlines after `day`, each with its Zagreb day. */
export function deadlinesAfter(day: string, rows: readonly TaskRow[], limit: number): { readonly row: TaskRow; readonly day: string }[] {
  return rows
    .flatMap((row) => { const due = zagrebDayOf(row.dueAt); return row.kind !== "predano" && due !== null && due > day ? [{ row, day: due }] : []; })
    .sort((a, b) => Date.parse(a.row.dueAt) - Date.parse(b.row.dueAt))
    .slice(0, limit);
}

/** How much of the Zagreb day has passed, 0 to 1. */
export function dayFraction(now: number): number {
  const [hour, minute] = clock.format(now).split(":").map(Number) as [number, number];
  return (hour * 60 + minute) / 1440;
}
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

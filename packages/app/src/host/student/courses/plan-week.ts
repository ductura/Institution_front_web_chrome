// Which week of the course's plan the student is in: from the days the plan gives, never counted from a week number.
import { zagrebDayOf } from "../home/week";
import type { Week } from "./weekly-plan/model";

const DAY = 86_400_000;
export type PlanWeek = { readonly week: Week; /** Its first day is still ahead. */ readonly ahead: boolean };

/** The week whose seven days hold today, else the nearest one ahead; null when the plan gives no such day. */
export function currentWeek(weeks: readonly Week[], now: number): PlanWeek | null {
  const today = Date.parse(zagrebDayOf(now) ?? "");
  const dated = weeks.flatMap((week) => {
    const at = Date.parse(week.startsOn ?? "");
    return Number.isNaN(at) || Number.isNaN(today) ? [] : [{ week, from: (today - at) / DAY }];
  }).sort((a, b) => a.from - b.from);
  const running = dated.find((one) => one.from >= 0 && one.from < 7);
  if (running) return { week: running.week, ahead: false };
  const next = dated.filter((one) => one.from < 0).at(-1);
  return next ? { week: next.week, ahead: true } : null;
}

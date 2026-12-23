// STU-PLANER: how a step's mini deadline (its planned day) stands against today and the work's deadline. Pure;
// every day is a Zagreb calendar day, `YYYY-MM-DD`. Nothing here moves a deadline or judges the student.
import { dayDiff } from "../../teacher/key-dates/model";
import { isPlanDay, type Step } from "../../student/home/plan";
import { zagrebDay } from "../left/left-model";
import { chapterLengthHr } from "./messages.hr";

const t = chapterLengthHr.mine;

/** Noon UTC falls on the same calendar day in Zagreb. */
const noon = (day: string): number => Date.parse(`${day}T12:00:00Z`);

export const shortDay = (day: string): string => new Intl.DateTimeFormat("hr-HR", { dateStyle: "long", timeZone: "Europe/Zagreb" }).format(noon(day));

/** "Rok predaje: …" or the honest sentence that there is none. */
export function deadlineLine(dueAt: string | null | undefined, now: number): string {
  const day = dueAt ? zagrebDay(dueAt) : null;
  if (day === null) return t.noDeadline;
  const days = dayDiff(noon(day), now);
  return t.deadline(shortDay(day), days < 0 ? t.deadlinePassed : days === 0 ? t.deadlineToday : t.deadlineIn(days));
}

export function stepStanding(step: Step, dueAt: string | null | undefined, now: number): string {
  if (step.done) return t.done;
  if (!isPlanDay(step.day)) return t.undated;
  const days = dayDiff(noon(step.day), now);
  const own = days < 0 ? t.passed : days === 0 ? t.today : t.inDays(days);
  const due = dueAt ? zagrebDay(dueAt) : null;
  return due !== null && step.day > due ? `${own}, ${t.afterDeadline}` : own;
}

/** The open step whose mini deadline comes first from today on; a passed one is not "next". */
export function nextDated(steps: readonly Step[], now: number): (Step & { readonly day: string }) | null {
  const ahead = steps.filter((s): s is Step & { day: string } => !s.done && isPlanDay(s.day) && dayDiff(noon(s.day), now) >= 0);
  return ahead.sort((a, b) => a.day.localeCompare(b.day))[0] ?? null;
}

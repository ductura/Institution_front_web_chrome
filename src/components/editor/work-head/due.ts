import { daysUntil, zagrebDay } from "../../../../packages/app/src/host/editor/left/left-model";

const WHEN = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** The days left and the time of handing in; null without a due date or once it has passed. Counted by the day in Zagreb. */
export function dueOf(read: { kind: string; view?: { dueAt: string | null } } | null, now: Date): { days: number; when: string } | null {
  const at = read?.kind === "available" && read.view?.dueAt ? new Date(read.view.dueAt) : null;
  if (at === null || Number.isNaN(at.getTime()) || at.getTime() < now.getTime()) return null;
  const today = zagrebDay(now.toISOString())?.split("-").map(Number);
  const day = zagrebDay(at.toISOString());
  if (!today || day === null) return null;
  const days = daysUntil(day, new Date(today[0]!, today[1]! - 1, today[2]!));
  if (days === null) return null;
  const part = Object.fromEntries(WHEN.formatToParts(at).map((p) => [p.type, p.value]));
  return { days, when: `${part.day}. ${part.month} u ${part.hour}:${part.minute}` };
}

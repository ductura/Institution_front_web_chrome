import { zagrebDay } from "../../../../packages/app/src/host/editor/left/left-model";

const WHEN = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const DAY = 86_400_000;

/** The days left and the time of handing in; null without a due date or once it has passed. Counted by the day in Zagreb. */
export function dueOf(read: { kind: string; view?: { dueAt: string | null } } | null, now: Date): { days: number; when: string } | null {
  const at = read?.kind === "available" && read.view?.dueAt ? new Date(read.view.dueAt) : null;
  if (at === null || Number.isNaN(at.getTime()) || at.getTime() < now.getTime()) return null;
  // Both are whole calendar days, read as UTC midnights, so a change of the clock takes no hour off.
  const [today, day] = [zagrebDay(now.toISOString()), zagrebDay(at.toISOString())];
  if (today === null || day === null) return null;
  const part = Object.fromEntries(WHEN.formatToParts(at).map((p) => [p.type, p.value]));
  return { days: Math.round((Date.parse(day) - Date.parse(today)) / DAY), when: `${part.day}. ${part.month} u ${part.hour}:${part.minute}` };
}

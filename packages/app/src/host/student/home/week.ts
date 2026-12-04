import type { TaskRow } from "./model";

// The weekly strip and the hero's next deadline, over the rows the home already builds. Days are Zagreb days.

const DAY_MS = 86_400_000;
const zagrebKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" });

/** The Zagreb calendar day of a moment as `YYYY-MM-DD`; "" for an unreadable one. */
export function dayKey(ms: number): string {
  return Number.isFinite(ms) ? zagrebKey.format(ms) : "";
}

/** Whole Zagreb days from `from` to `to` (0 = the same day). */
export function dayGap(from: number, to: number): number {
  const a = Date.parse(`${dayKey(from)}T12:00:00Z`);
  const b = Date.parse(`${dayKey(to)}T12:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

export type WeekDay = { readonly key: string; readonly weekday: number; readonly day: number; readonly count: number; readonly today: boolean };

/** Seven days from today with the number of open (not submitted) deadlines on each; `weekday` is 0 = Sunday. */
export function weekDays(rows: readonly Pick<TaskRow, "kind" | "dueAt">[], now: number): WeekDay[] {
  const open = new Map<string, number>();
  for (const row of rows) {
    if (row.kind === "predano") continue;
    const key = dayKey(Date.parse(row.dueAt));
    if (key !== "") open.set(key, (open.get(key) ?? 0) + 1);
  }
  const start = Date.parse(`${dayKey(now)}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, i) => {
    const at = new Date(start + i * DAY_MS);
    const key = at.toISOString().slice(0, 10);
    return { key, weekday: at.getUTCDay(), day: at.getUTCDate(), count: open.get(key) ?? 0, today: i === 0 };
  });
}

/** The nearest open deadline that has not passed yet, or null. */
export function nextDeadline<T extends Pick<TaskRow, "kind" | "dueAt">>(rows: readonly T[], now: number): { row: T; dueAt: number } | null {
  let best: { row: T; dueAt: number } | null = null;
  for (const row of rows) {
    if (row.kind === "predano") continue;
    const due = Date.parse(row.dueAt);
    if (Number.isNaN(due) || due < now) continue;
    if (best === null || due < best.dueAt) best = { row, dueAt: due };
  }
  return best;
}

/** The day filter of the strip: an open (not submitted) task due on that Zagreb day. */
export function dueOnDay(row: Pick<TaskRow, "kind" | "dueAt">, key: string): boolean {
  return row.kind !== "predano" && dayKey(Date.parse(row.dueAt)) === key;
}

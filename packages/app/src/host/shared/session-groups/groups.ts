// The sessions of a long work put together by day, week or month, for every screen that lists them (the overview, the replay).
// Pure, without React. A session belongs to the day it began on in Zagreb time, also when it runs over midnight. A period
// without a session stays in the list, empty: it says that nothing was recorded, never why.
import { zagrebWall } from "../../../../../../src/lib/i18n/zagreb";

export type GroupUnit = "session" | "day" | "week" | "month";
export type SessionGroup = {
  /** "12. 10.", "12.–18. 10." or "10. 2026."; for a single session its day. */
  readonly label: string;
  /** The first day of the period, for a narrow axis; the month as it is. */
  readonly short: string;
  /** The places of its sessions in the list given, in order; empty for a period without one. */
  readonly sessions: readonly number[];
};
export type SessionGroups = { readonly unit: GroupUnit; readonly groups: readonly SessionGroup[] };

/** Up to this many sessions each has its own column. */
export const MOST_SESSIONS = 20;
/** Half a year of weeks still fits one chart. */
export const MOST_PERIODS = 26;

const DAY = 86_400_000;
type Period = Exclude<GroupUnit, "session">;
const START: Record<Period, (day: number) => number> = {
  day: (day) => day,
  week: (day) => day - ((new Date(day).getUTCDay() + 6) % 7) * DAY,
  month: (day) => { const d = new Date(day); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); },
};
const next = (unit: Period, start: number): number => {
  const d = new Date(start);
  return unit === "month" ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) : start + (unit === "week" ? 7 : 1) * DAY;
};
const dayMonth = (day: number): string => { const d = new Date(day); return `${d.getUTCDate()}. ${d.getUTCMonth() + 1}.`; };
function labelOf(unit: Period, start: number): string {
  const d = new Date(start);
  if (unit === "month") return `${d.getUTCMonth() + 1}. ${d.getUTCFullYear()}.`;
  if (unit === "day") return dayMonth(start);
  const last = start + 6 * DAY;
  return new Date(last).getUTCMonth() === d.getUTCMonth() ? `${d.getUTCDate()}.–${dayMonth(last)}` : `${dayMonth(start)}–${dayMonth(last)}`;
}

/** The Zagreb day of an instant, as midnight UTC of the same date. */
const dayOf = (iso: string): number => { const w = zagrebWall(Date.parse(iso)); return Date.UTC(w.year, w.month - 1, w.day); };

function periods(days: readonly number[], unit: Period, most: number): readonly number[] | null {
  const starts: number[] = [], end = START[unit](days.at(-1)!);
  for (let at = START[unit](days[0]!); at <= end; at = next(unit, at)) {
    starts.push(at);
    if (starts.length > most && unit !== "month") return null;
  }
  return starts;
}

/**
 * `from` are the starts of the sessions, oldest first. The smallest period that fits is chosen, so a column is always one
 * session, one day, one week or one month in the whole chart.
 */
export function groupSessions(from: readonly string[], mostSessions = MOST_SESSIONS, mostPeriods = MOST_PERIODS): SessionGroups {
  const days = from.map(dayOf);
  if (from.length <= mostSessions) return { unit: "session", groups: days.map((day, i) => ({ label: dayMonth(day), short: dayMonth(day), sessions: [i] })) };
  return makeGroups(days, ["day", "week", "month"], mostPeriods);
}

/** Fixed weeks for the replay, including weeks without recorded sessions. */
export function calendarWeeks(from: readonly string[]): SessionGroups {
  if (!from.length) return { unit: "week", groups: [] };
  return makeGroups(from.map(dayOf), ["week"], Infinity);
}

function makeGroups(days: readonly number[], units: readonly Period[], mostPeriods: number): SessionGroups {
  for (const unit of units) {
    const starts = periods(days, unit, mostPeriods);
    if (starts === null) continue;
    const place = new Map(starts.map((start, i) => [start, i]));
    const sessions: number[][] = starts.map(() => []);
    days.forEach((day, i) => sessions[place.get(START[unit](day))!]!.push(i));
    return { unit, groups: starts.map((start, i) => ({ label: labelOf(unit, start), short: unit === "month" ? labelOf(unit, start) : dayMonth(start), sessions: sessions[i]! })) };
  }
  throw new Error("a month always fits");
}

/** "14–27", or "14" for one: the numbers the sessions have in the whole work. */
export const numbersOf = ({ sessions }: SessionGroup): string =>
  sessions.length === 0 ? "" : sessions.length === 1 ? `${sessions[0]! + 1}` : `${sessions[0]! + 1}–${sessions.at(-1)! + 1}`;

/** The place of the group that holds a session. */
export const groupOf = (groups: readonly SessionGroup[], session: number): number => groups.findIndex((g) => g.sessions.includes(session));

/**
 * FUN-MOJ-TJEDAN: the weeks of "Moj tjedan". Days are plain `YYYY-MM-DD` strings in Zagreb time; the arithmetic
 * is done on UTC dates at midnight, so a change of summer time never moves a day.
 */
const zagrebDayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" });

const MONTH_GEN = ["siječnja", "veljače", "ožujka", "travnja", "svibnja", "lipnja", "srpnja", "kolovoza", "rujna", "listopada", "studenoga", "prosinca"] as const;
const WEEKDAYS = ["Ponedjeljak", "Utorak", "Srijeda", "Četvrtak", "Petak", "Subota", "Nedjelja"] as const;

const toUtc = (day: string): Date => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUtc = (at: Date): string => at.toISOString().slice(0, 10);

/** The Zagreb calendar day of an instant; null when the instant does not parse. */
export function zagrebDayOf(instant: string | number): string | null {
  const at = typeof instant === "number" ? instant : Date.parse(instant);
  return Number.isFinite(at) ? zagrebDayFormat.format(at) : null;
}

export function addDays(day: string, n: number): string {
  const at = toUtc(day);
  at.setUTCDate(at.getUTCDate() + n);
  return fromUtc(at);
}

/** Same day next or previous month, clamped to its last day. */
export function adjacentMonth(day: string, direction: -1 | 1): string {
  const at = toUtc(day);
  const number = at.getUTCDate();
  at.setUTCMonth(at.getUTCMonth() + direction + 1, 0);
  at.setUTCDate(Math.min(number, at.getUTCDate()));
  return fromUtc(at);
}

/** Monday of the week the day is in (a week runs Monday to Sunday). */
export function weekStart(day: string): string {
  const weekday = (toUtc(day).getUTCDay() + 6) % 7; // Monday 0 .. Sunday 6
  return addDays(day, -weekday);
}

/** The seven days of the week starting on `start`, Monday first. */
export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** "Ponedjeljak" .. "Nedjelja" for a day. */
export function weekdayName(day: string): string {
  return WEEKDAYS[(toUtc(day).getUTCDay() + 6) % 7] ?? "";
}

/** "14. 12." for a day. */
export function shortDay(day: string): string {
  const [, m, d] = day.split("-").map(Number) as [number, number, number];
  return `${d}. ${m}.`;
}

/** "14. prosinca 2026." for a day. */
export function longDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return `${d}. ${MONTH_GEN[m - 1] ?? ""} ${y}.`;
}

/** The week as its title says it: "14. do 20. prosinca 2026.", across a month or a year with both ends in full. */
export function weekTitle(start: string): string {
  const end = addDays(start, 6);
  const [sy, sm, sd] = start.split("-").map(Number) as [number, number, number];
  const [ey, em, ed] = end.split("-").map(Number) as [number, number, number];
  if (sy !== ey) return `${longDay(start)} do ${longDay(end)}`;
  if (sm !== em) return `${sd}. ${MONTH_GEN[sm - 1] ?? ""} do ${ed}. ${MONTH_GEN[em - 1] ?? ""} ${ey}.`;
  return `${sd}. do ${ed}. ${MONTH_GEN[em - 1] ?? ""} ${ey}.`;
}

/** Nearest occupied days on either side of the selection. Only visible assignments and steps count. */
export function adjacentActivity(
  selected: string,
  rows: readonly { readonly id: string; readonly dueAt: string }[],
  plans: ReadonlyMap<string, readonly { readonly day?: string }[]>,
): { previous: string | null; next: string | null } {
  let previous: string | null = null;
  let next: string | null = null;
  const consider = (day: string | null | undefined) => {
    if (!day) return;
    if (day < selected && (!previous || day > previous)) previous = day;
    if (day > selected && (!next || day < next)) next = day;
  };
  for (const row of rows) {
    consider(zagrebDayOf(row.dueAt));
    for (const step of plans.get(row.id) ?? []) consider(step.day);
  }
  return { previous, next };
}

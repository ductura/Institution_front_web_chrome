/**
 * The semester on top of "Moji zadaci": every deadline is a small sheet on a line of four months, last month to the
 * second next one; later deadlines stand together after a dashed gap. Places are percentages of the line. Pure.
 */
import { semesterLoad, type Clash } from "./load";
import type { TaskRow } from "./model";
import { zagrebDayOf } from "./week";

const MONTHS = 4;
/** The sheets stand at least this far apart, and this far from today (percent of the line). */
const GAP = 4;
const TODAY_GAP = 2.8;
/** At most this many later deadlines are drawn; the list has them all. */
const MAX_FAR = 4;

export type Mark = { readonly row: TaskRow; readonly day: string; readonly at: number };
export type Busy = { readonly at: number; readonly clash: Clash; /** There is room for the words beside the sheets. */ readonly fits: boolean };
export type Axis = {
  readonly now: number;
  /** Where the line ends and the gap begins; 100 without later deadlines. */
  readonly end: number;
  readonly months: readonly { readonly month: number; readonly at: number }[];
  /** The month of the later deadlines (1 to 12), or null when they are in more than one. */
  readonly far: { readonly at: number; readonly month: number | null } | null;
  readonly marks: readonly Mark[];
  readonly busy: readonly Busy[];
};

const serial = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
const monthStart = (day: string, by: number): string => {
  const [y, m] = day.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 10);
};

/** The first day of the line and the first day after it. */
export function semesterWindow(today: string): { from: string; to: string } {
  return { from: monthStart(today, -1), to: monthStart(today, MONTHS - 1) };
}

/** Moves the sheets apart, evenly to both sides, never over today and never off the line. */
export function spread(at: readonly number[], gap: number, wall: number, side: number, max: number): number[] {
  const p = [...at];
  const before = at.filter((v) => v < wall).length;
  for (let k = 0; k < 60; k += 1) {
    for (let i = 0; i < p.length; i += 1) {
      if (i > 0) {
        const short = gap - (p[i]! - p[i - 1]!);
        if (short > 0.001) { p[i - 1]! -= short / 2; p[i]! += short / 2; }
      }
      p[i] = i < before ? Math.min(p[i]!, wall - side - (before - 1 - i) * gap) : Math.max(p[i]!, wall + side + (i - before) * gap);
      p[i] = Math.min(Math.max(p[i]!, 1.5 + i * gap), max - (p.length - 1 - i) * gap);
    }
  }
  return p;
}

export function semesterAxis(rows: readonly TaskRow[], now: number): Axis | null {
  const today = zagrebDayOf(now);
  if (today === null) return null;
  const { from, to } = semesterWindow(today);
  const dated = rows.flatMap((row) => {
    const day = zagrebDayOf(row.dueAt);
    return day === null || day < from ? [] : [{ row, day }];
  }).sort((a, b) => Date.parse(a.row.dueAt) - Date.parse(b.row.dueAt));
  if (dated.length === 0) return null;
  const near = dated.filter((item) => item.day < to);
  const far = dated.slice(near.length, near.length + MAX_FAR);
  const end = far.length === 0 ? 100 : 100 - 5 - 4 * far.length;
  const x = (day: string) => ((serial(day) - serial(from)) / (serial(to) - serial(from))) * end;
  const max = end - 1.5;
  const wall = x(today);
  const places = spread(near.map((item) => x(item.day)), Math.min(GAP, (max - 7) / Math.max(1, near.length)), wall, TODAY_GAP, max);
  const marks: Mark[] = [
    ...near.map((item, i) => ({ ...item, at: places[i]! })),
    ...far.map((item, i) => ({ ...item, at: end + 6 + 4 * i })),
  ];
  const busy = semesterLoad(rows, now).clashes.flatMap((clash): Busy[] => {
    const last = clash.kind === "week" ? clash.rows.at(-1) : clash.second;
    const i = marks.findIndex((mark) => mark.row === last);
    if (i < 0 || i >= near.length) return [];
    const at = marks[i]!.at + 2.4;
    return [{ at, clash, fits: (marks[i + 1]?.at ?? 100) - at >= 11.5 }];
  });
  const farMonths = new Set(far.map((item) => item.day.slice(0, 7)));
  return {
    now: wall, end, marks, busy,
    months: Array.from({ length: MONTHS }, (_, i) => ({ month: Number(monthStart(from, i).slice(5, 7)), at: x(monthStart(from, i)) })),
    far: far.length === 0 ? null : { at: end + 3, month: farMonths.size === 1 ? Number(far[0]!.day.slice(5, 7)) : null },
  };
}

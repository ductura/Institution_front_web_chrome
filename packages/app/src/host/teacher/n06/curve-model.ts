// PRIKAZ-RADA-GRAF (Daniel 5. 12. 2026.): "Kako je rad nastao" drawn as the curve of the public page's "Kako radi":
// how much of the work stood after each session, against calendar time, in that chart's 1000 × 300 units. Words when
// every session has them; otherwise the minutes of writing, so nothing is made up. Pins name facts only (D-317).
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import type { SessionRow } from "./timeline-model";

export type Pt = readonly [number, number];
export type CurvePinKind = "first" | "paste" | "longest" | "last";
/** Where the pin's words stand from its point, as the public chart's pins. */
export type CurveSide = "upRight" | "left" | "down" | "upLeft";
export type CurvePin = { readonly kind: CurvePinKind; readonly session: number; readonly at: Pt; readonly side: CurveSide };
export type CurveLabel = { readonly x: number; readonly text: string };

export type Curve = {
  readonly unit: "words" | "minutes";
  readonly total: number;
  /** The line through the sessions, from the base to the right edge. */
  readonly points: readonly Pt[];
  /** Index pairs into `points`: the rise of a session with a listed paste, drawn in gold. */
  readonly gold: readonly (readonly [number, number])[];
  /** The end of each session on the line, where the pointer stops. */
  readonly ends: readonly Pt[];
  /** How much stood after each session. */
  readonly amounts: readonly number[];
  readonly levels: readonly { readonly y: number; readonly value: number }[];
  readonly ticks: readonly number[];
  /** Month names centred between ticks, or dates under the ticks. */
  readonly labels: readonly CurveLabel[];
  readonly centred: boolean;
  readonly pins: readonly CurvePin[];
};

const LEFT = 10, RIGHT = 960, END = 975, DAY = 86_400_000;

/** The public chart's height rule: the base at 290, the top of the work at 62. */
export const yOf = (value: number, total: number): number => Math.max(40, 290 - (total <= 0 ? 0 : (value / total) * 228));

/** A round step so three levels read the curve: 1, 2, 3 or 5 times a power of ten, at most a third of the top. */
export function niceStep(peak: number): number {
  const raw = peak / 3;
  if (raw < 1) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 3, 5].filter((k) => k * p <= raw).pop()! * p;
}

const midnight = (ms: number) => { const w = zagrebWall(ms); return ms - (ms % 60_000) - (w.hour * 60 + w.minute) * 60_000; };
const nextMidnight = (ms: number) => midnight(midnight(ms) + 30 * 3_600_000);

/** The time axis: month names between month boundaries when the work spans more than a month, otherwise dated ticks. */
function axis(t0: number, t1: number, X: (t: number) => number, months: readonly string[]) {
  const first = zagrebWall(t0), last = zagrebWall(t1);
  if ((t1 - t0) / DAY > 31 && (first.year !== last.year || first.month !== last.month)) {
    const ticks: number[] = [];
    for (let m = nextMidnight(t0); m < t1; m = nextMidnight(m)) if (zagrebWall(m).day === 1) ticks.push(X(m));
    const edges = [LEFT, ...ticks, RIGHT];
    const labels: CurveLabel[] = [];
    let month = first.month;
    for (let i = 0; i < edges.length - 1; i++, month = (month % 12) + 1) {
      if (edges[i + 1]! - edges[i]! >= 40) labels.push({ x: (edges[i]! + edges[i + 1]!) / 2, text: months[month - 1]! });
    }
    return { ticks, labels, centred: true };
  }
  const days = Math.max(1, Math.round((midnight(t1) - midnight(t0)) / DAY) + 1);
  const step = [1, 2, 7, 14, 28].find((s) => days / s <= 7) ?? 28;
  const ticks: number[] = [], labels: CurveLabel[] = [];
  let k = 0;
  for (let m = midnight(t0); m <= t1; m = nextMidnight(m), k++) {
    if (k % step !== 0) continue;
    const x = Math.max(LEFT, X(m)), w = zagrebWall(m);
    ticks.push(x);
    labels.push({ x, text: `${w.day}. ${w.month}.` });
  }
  return { ticks, labels, centred: false };
}

/** The curve of the sessions, oldest first; null when there is nothing to draw. */
export function curveOf(rows: readonly SessionRow[], months: readonly string[]): Curve | null {
  const read = rows.flatMap((r) => {
    const from = zagrebEpochMs(r.from), to = zagrebEpochMs(r.to);
    return from === null || to === null ? [] : [{ r, from, to }];
  });
  if (read.length === 0) return null;
  const unit = read.every(({ r }) => r.words !== null) ? "words" : "minutes";
  const amount = ({ r }: (typeof read)[number]) => (unit === "words" ? r.words! : r.minutes);
  const total = Math.max(1, read.reduce((n, s) => n + amount(s), 0));
  const t0 = read[0]!.from, t1 = Math.max(read[read.length - 1]!.to, t0 + 60_000);
  const X = (t: number) => LEFT + ((t - t0) / (t1 - t0)) * (RIGHT - LEFT);

  const points: Pt[] = [[LEFT, 290]], gold: [number, number][] = [], ends: Pt[] = [], amounts: number[] = [];
  let before = 0;
  read.forEach((s, i) => {
    const x = X(s.from);
    const next = i + 1 < read.length ? X(read[i + 1]!.from) : END;
    // The public chart's rise: 4 units and one more for each half hour, never into the next session.
    const sw = Math.max(1, Math.min(Math.max(4 + s.r.minutes / 30, X(s.to) - x), next - x - 1));
    const after = before + amount(s);
    if (s.r.pastes.length > 0) gold.push([points.length, points.length + 1]);
    points.push([x, yOf(before, total)], [x + sw, yOf(after, total)]);
    ends.push([x + sw, yOf(after, total)]);
    amounts.push(after);
    before = after;
  });
  points.push([END, yOf(total, total)]);

  const step = niceStep(total);
  const levels = [1, 2, 3].map((k) => ({ value: k * step, y: yOf(k * step, total) })).filter((l) => l.value <= total);

  // Pins: the first session, the largest listed paste, the longest session, the last; each session named once.
  const n = read.length;
  const largest = read.reduce<{ i: number; chars: number } | null>((best, s, i) => {
    const chars = Math.max(0, ...s.r.pastes.map((p) => p.characters));
    return s.r.pastes.length > 0 && (best === null || chars > best.chars) ? { i, chars } : best;
  }, null);
  const longest = read.reduce((b, s, i) => (s.r.minutes > read[b]!.r.minutes ? i : b), 0);
  const wanted: [CurvePinKind, number | null][] = [["first", 0], ["paste", largest?.i ?? null], ["longest", longest], ["last", n - 1]];
  const taken = new Set<number>();
  const chosen = wanted.flatMap(([kind, i]) => (i === null || taken.has(i) ? [] : (taken.add(i), [{ kind, i }])));
  chosen.sort((a, b) => a.i - b.i);
  let lastX = -Infinity;
  const pins = chosen.map(({ kind, i }): CurvePin => {
    const at: Pt = kind === "paste" ? [ends[i]![0], (yOf(amounts[i]! - amount(read[i]!), total) + ends[i]![1]) / 2] : ends[i]!;
    const side: CurveSide = i === 0 && kind !== "last" ? "upRight" : i === n - 1 ? "upLeft" : at[0] - lastX < 300 ? "down" : "left";
    lastX = at[0];
    return { kind, session: read[i]!.r.index, at, side };
  });

  return { unit, total, points, gold, ends, amounts, levels, ...axis(t0, t1, X, months), pins };
}

/** Prefer a dot within a 44 px touch target. Else keep the calendar position along the x axis. */
export function nearestSession(ends: readonly Pt[], x: number, y?: number): number {
  let best = 0;
  let hit: number | null = null;
  let distance = 22;
  ends.forEach(([ex, ey], i) => {
    if (Math.abs(ex - x) < Math.abs(ends[best]![0] - x)) best = i;
    if (y === undefined) return;
    const d = Math.hypot(ex - x, ey - y);
    if (d < distance) { hit = i; distance = d; }
  });
  return hit ?? best;
}

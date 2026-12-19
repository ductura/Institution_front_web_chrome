/** Pure numbers behind the charts (DIZ-INFRA): no DOM, no formatting, so each rule has its own test. */

/** The state a value is in, from fine to on fire. It only picks a colour; the page says the state in words. */
export type Tone = "ok" | "medium" | "high" | "critical";

/**
 * The state of a share of a whole, in percent, the same on every board: under 60 is fine, under 80 middling,
 * under 92 high, above that on fire. Nothing known gives no state. A measure with limits of its own keeps
 * them beside the page that shows it.
 */
export function levelOfShare(percent: number | null | undefined): Tone | undefined {
  if (percent == null || !Number.isFinite(percent)) return undefined;
  return percent < 60 ? "ok" : percent < 80 ? "medium" : percent < 92 ? "high" : "critical";
}

export type Reading = number | null;

export type Summary = { min: number; max: number; average: number; last: number };

const present = (values: readonly Reading[]): number[] =>
  values.filter((value): value is number => value !== null && Number.isFinite(value));

/** Min, max, average and the last known value; null when the series has no value at all. */
export function summaryOf(values: readonly Reading[]): Summary | null {
  const known = present(values);
  if (known.length === 0) return null;
  const sum = known.reduce((total, value) => total + value, 0);
  return { min: Math.min(...known), max: Math.max(...known), average: sum / known.length, last: known[known.length - 1]! };
}

/** The axis top: the smallest 1, 2, 2.5 or 5 times a power of ten that is not below the value. */
export function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * power >= value) ?? 10;
  return step * power;
}

/** Evenly spaced axis values from zero to the top, both ends included. */
export function ticksOf(ceiling: number, parts = 4): number[] {
  return Array.from({ length: parts + 1 }, (_, index) => (ceiling * index) / parts);
}

/** Averages of consecutive groups, so a long series fits a row of bars; a group with no value stays null. */
export function binned(values: readonly Reading[], bars: number): Reading[] {
  if (bars <= 0 || values.length === 0) return [];
  const size = Math.max(1, Math.ceil(values.length / bars));
  const out: Reading[] = [];
  for (let start = 0; start < values.length; start += size) {
    const known = present(values.slice(start, start + size));
    out.push(known.length === 0 ? null : known.reduce((total, value) => total + value, 0) / known.length);
  }
  return out;
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** A line path over x and y positions; a missing value ends the stroke and the next value starts a new one. */
export function linePath(xs: readonly number[], ys: readonly Reading[]): string {
  let path = "";
  let open = false;
  ys.forEach((y, index) => {
    if (y === null) { open = false; return; }
    path += `${open ? "L" : "M"}${round(xs[index]!)} ${round(y)}`;
    open = true;
  });
  return path;
}

/** The filled shape under the same line, closed down to the baseline, one shape per unbroken run. */
export function areaPath(xs: readonly number[], ys: readonly Reading[], baseline: number): string {
  let path = "";
  let first: number | null = null;
  let last = 0;
  const close = () => { if (first !== null) path += `L${round(last)} ${round(baseline)}L${round(first)} ${round(baseline)}Z`; first = null; };
  ys.forEach((y, index) => {
    if (y === null) { close(); return; }
    const x = xs[index]!;
    path += `${first === null ? "M" : "L"}${round(x)} ${round(y)}`;
    if (first === null) first = x;
    last = x;
  });
  close();
  return path;
}

/** The arc of a half-circle gauge from the left end, for a share between 0 and 1. */
export function gaugeArc(share: number, cx: number, cy: number, radius: number): string {
  const part = Math.min(1, Math.max(0, share));
  const angle = Math.PI * (1 - part);
  const x = cx + radius * Math.cos(angle);
  const y = cy - radius * Math.sin(angle);
  return `M${round(cx - radius)} ${round(cy)}A${radius} ${radius} 0 0 1 ${round(x)} ${round(y)}`;
}

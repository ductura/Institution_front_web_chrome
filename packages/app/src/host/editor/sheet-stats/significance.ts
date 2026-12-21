// LM-N1-WEB: independent and paired t-test and the Pearson chi-square test of independence on sheet columns. Pure.
// A case with a missing value in either column is left out and counted; a value of the wrong kind is refused with
// its cell, never skipped.
import { roundResult } from "../../../../../editor-core/src/sheet/index.ts";
import { parseNumber } from "../../analysis/dataset/infer-kinds";
import type { Column, Value } from "./columns";
import { chiSquareUpperTail, studentTTwoTailed } from "./distributions";

export type Refusal =
  | { readonly ok: false; readonly code: "notNumber"; readonly ref: string }
  | { readonly ok: false; readonly code: "groups"; readonly found: number }
  | { readonly ok: false; readonly code: "tooFew" | "noVariance" };

export type Group = { readonly label: string; readonly n: number; readonly mean: number; readonly sd: number };
export type TValue = { readonly t: number; readonly df: number; readonly p: number };
export type IndependentT = {
  readonly ok: true;
  readonly missing: number;
  readonly groups: readonly [Group, Group];
  /** Equal variances assumed (Student). */
  readonly student: TValue;
  /** Equal variances not assumed (Welch). */
  readonly welch: TValue;
};
export type PairedT = TValue & {
  readonly ok: true;
  readonly missing: number;
  readonly n: number;
  readonly meanDifference: number;
  readonly sdDifference: number;
};
export type ChiSquare = {
  readonly ok: true;
  readonly missing: number;
  readonly n: number;
  readonly rowLabels: readonly string[];
  readonly columnLabels: readonly string[];
  readonly observed: readonly (readonly number[])[];
  readonly expected: readonly (readonly number[])[];
  readonly statistic: number;
  readonly df: number;
  readonly p: number;
  /** Cells with an expected count under 5; the test is then unreliable. */
  readonly smallExpected: number;
};

function describe(values: readonly number[]) {
  const n = values.length;
  // Equal values are told apart from rounding noise by comparing them, not the computed variance.
  const constant = values.every((v) => v === values[0]);
  const mean = constant ? values[0]! : values.reduce((a, b) => a + b, 0) / n;
  const variance = constant ? 0 : values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1);
  return { n, mean, variance, sd: Math.sqrt(variance) };
}

const numberOf = (value: Value): number | undefined => (typeof value === "string" ? parseNumber(value) : (value ?? undefined));
const labelOf = (value: Value): string => (typeof value === "number" ? String(value).replace(".", ",") : value!);
const tValue = (t: number, df: number): TValue => ({ t, df, p: studentTTwoTailed(t, df) });

/** Two groups named by `group` (in order of first appearance) compared on the numbers in `value`. */
export function independentTTest(group: Column, value: Column): IndependentT | Refusal {
  const samples = new Map<string, number[]>();
  let missing = 0;
  for (let i = 0; i < group.values.length; i += 1) {
    const key = group.values[i] ?? null;
    const raw = value.values[i] ?? null;
    if (key === null || raw === null) { missing += 1; continue; }
    const number = numberOf(raw);
    if (number === undefined) return { ok: false, code: "notNumber", ref: value.refs[i]! };
    const label = labelOf(key);
    const sample = samples.get(label);
    if (sample === undefined) samples.set(label, [number]);
    else sample.push(number);
  }
  if (samples.size !== 2) return { ok: false, code: "groups", found: samples.size };
  const [[labelA, a], [labelB, b]] = [...samples] as [[string, number[]], [string, number[]]];
  if (a.length < 2 || b.length < 2) return { ok: false, code: "tooFew" };
  const x = describe(a);
  const y = describe(b);
  if (x.variance === 0 && y.variance === 0) return { ok: false, code: "noVariance" };
  const difference = x.mean - y.mean;
  const df = x.n + y.n - 2;
  const pooled = ((x.n - 1) * x.variance + (y.n - 1) * y.variance) / df;
  const vx = x.variance / x.n;
  const vy = y.variance / y.n;
  const welchDf = (vx + vy) ** 2 / (vx ** 2 / (x.n - 1) + vy ** 2 / (y.n - 1));
  return {
    ok: true,
    missing,
    groups: [{ label: labelA, n: x.n, mean: x.mean, sd: x.sd }, { label: labelB, n: y.n, mean: y.mean, sd: y.sd }],
    student: tValue(difference / Math.sqrt(pooled * (1 / x.n + 1 / y.n)), df),
    welch: tValue(difference / Math.sqrt(vx + vy), welchDf),
  };
}

/** The same cases measured twice: the difference is `first` minus `second`. */
export function pairedTTest(first: Column, second: Column): PairedT | Refusal {
  const differences: number[] = [];
  let missing = 0;
  for (let i = 0; i < first.values.length; i += 1) {
    const pair = [first.values[i] ?? null, second.values[i] ?? null] as const;
    if (pair[0] === null || pair[1] === null) { missing += 1; continue; }
    const a = numberOf(pair[0]);
    const b = numberOf(pair[1]);
    if (a === undefined) return { ok: false, code: "notNumber", ref: first.refs[i]! };
    if (b === undefined) return { ok: false, code: "notNumber", ref: second.refs[i]! };
    differences.push(roundResult(a - b));
  }
  if (differences.length < 2) return { ok: false, code: "tooFew" };
  const d = describe(differences);
  if (d.variance === 0) return { ok: false, code: "noVariance" };
  return { ok: true, missing, n: d.n, meanDifference: d.mean, sdDifference: d.sd, ...tValue(d.mean / (d.sd / Math.sqrt(d.n)), d.n - 1) };
}

/** Pearson chi-square without continuity correction on the cross table of two category columns. */
export function chiSquareTest(rows: Column, columns: Column): ChiSquare | Refusal {
  const pairs: [string, string][] = [];
  let missing = 0;
  for (let i = 0; i < rows.values.length; i += 1) {
    const a = rows.values[i] ?? null;
    const b = columns.values[i] ?? null;
    if (a === null || b === null) missing += 1;
    else pairs.push([labelOf(a), labelOf(b)]);
  }
  const rowLabels = [...new Set(pairs.map(([a]) => a))];
  const columnLabels = [...new Set(pairs.map(([, b]) => b))];
  if (rowLabels.length < 2) return { ok: false, code: "groups", found: rowLabels.length };
  if (columnLabels.length < 2) return { ok: false, code: "groups", found: columnLabels.length };
  const observed = rowLabels.map(() => columnLabels.map(() => 0));
  for (const [a, b] of pairs) observed[rowLabels.indexOf(a)]![columnLabels.indexOf(b)]! += 1;
  const n = pairs.length;
  const rowTotals = observed.map((line) => line.reduce((a, b) => a + b, 0));
  const columnTotals = columnLabels.map((_, c) => observed.reduce((a, line) => a + line[c]!, 0));
  const expected = rowTotals.map((r) => columnTotals.map((c) => (r * c) / n));
  let statistic = 0;
  let smallExpected = 0;
  expected.forEach((line, r) => line.forEach((e, c) => {
    statistic += (observed[r]![c]! - e) ** 2 / e;
    if (e < 5) smallExpected += 1;
  }));
  const df = (rowLabels.length - 1) * (columnLabels.length - 1);
  return { ok: true, missing, n, rowLabels, columnLabels, observed, expected, statistic, df, p: chiSquareUpperTail(statistic, df), smallExpected };
}

"use client";

// 3-R12: a period of the work, chosen on the chart of the sessions and read by every view of the page that can be narrowed to
// it. What cannot be narrowed says that it is of the whole work, so a narrowed page is never read as the whole one.
import { createContext, useContext } from "react";

import { zagrebEpochMs } from "../../../../../../src/lib/i18n/zagreb";
import type { SessionRow } from "../n06/timeline-model";
import { overviewMessages as m } from "./messages.hr";
import styles from "./overview.module.css";

export type Period = {
  /** The first and the last session of it, by their place in the work. */
  readonly first: number;
  readonly last: number;
  /** From the start of the first session to the start of the one after the last. */
  readonly since: number;
  readonly before: number | null;
  readonly label: string;
};

export const PeriodContext = createContext<{ readonly period: Period | null; readonly choosePeriod: (period: Period | null) => void } | null>(null);

export const usePeriod = (): Period | null => useContext(PeriodContext)?.period ?? null;

export function periodOf(rows: readonly SessionRow[], first: number, last: number): Period | null {
  const from = rows[first], to = rows[last], next = rows[last + 1];
  if (from === undefined || to === undefined) return null;
  return { first, last, since: zagrebEpochMs(from.from)!, before: next === undefined ? null : zagrebEpochMs(next.from)!,
    label: m.periodLabel(first + 1, last + 1, from.day, to.day) };
}

/** Whether a moment of the record falls in the period; `late` allows for a time the server names only to the minute. */
export function inPeriod(period: Period | null, iso: string, late = 0): boolean {
  if (period === null) return true;
  const at = zagrebEpochMs(iso);
  return at !== null && at + late >= period.since && (period.before === null || at + late < period.before);
}

/** Over a part of the page that stays of the whole work while a period is chosen. */
export function WholeWork() {
  return usePeriod() === null ? null : <p className={styles.whole} data-whole="">{m.wholeWork}</p>;
}

/** What a narrowed part is narrowed to, with the one way back. */
export function PeriodLine() {
  const context = useContext(PeriodContext);
  if (context?.period == null) return null;
  return (
    <p className={styles.period} data-period="">
      <b>{context.period.label}</b>
      <button type="button" className="btn secondary" onClick={() => context.choosePeriod(null)}>{m.wholeAgain}</button>
    </p>
  );
}

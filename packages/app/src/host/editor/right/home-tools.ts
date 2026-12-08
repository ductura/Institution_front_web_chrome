"use client";

import { useEffect, useState } from "react";

import type { ReviewDoc } from "../../../../../../src/components/editor/review/model";
import type { PregledScope } from "./pregled-model";
import { consistency, numbersWithoutSource, quotations, repeatedWords, sentenceStarts } from "./pregled-tools";

/**
 * PERF-7: the first screen of Pregled counts what each tool found. Every count walks the whole work, so together they
 * took one long task (52–71 ms at 14.500 words). Each count is now its own step, run in its own task: the counts of the
 * last finished read stay on screen until every step of the new read is done, so the rows never show a mix of two reads.
 */
export type HomeStep<V, D, S> = readonly [view: V, count: (doc: D, scope: S) => number];

/** What each tool on the first screen of Pregled counts; steps of one view add up. */
export const HOME_STEPS: readonly HomeStep<"ponavljanja" | "dosljednost" | "brojke" | "navodi", ReviewDoc, PregledScope>[] = [
  ["ponavljanja", (doc, scope) => sentenceStarts(doc, scope).length],
  ["ponavljanja", (doc, scope) => repeatedWords(doc, scope).length],
  ["dosljednost", (doc, scope) => consistency(doc, scope).mixed.length],
  ["brojke", (doc, scope) => numbersWithoutSource(doc, scope).length],
  ["navodi", (doc, scope) => quotations(doc, scope).long.length],
];

/** The rows in step order, sorted by count, highest first (a stable sort keeps the step order between equal counts). */
export function homeRows<V>(views: readonly V[], counts: readonly number[]): Array<[V, number]> {
  return views.map((view, i): [V, number] => [view, counts[i] ?? 0]).sort((x, y) => y[1] - x[1]);
}

/** Sums the counts of steps that share a view, in the order the views first appear. */
function rowsOf<V, D, S>(steps: readonly HomeStep<V, D, S>[], counts: readonly number[]): Array<[V, number]> {
  const views: V[] = [];
  const sums: number[] = [];
  steps.forEach(([view], i) => {
    const at = views.indexOf(view);
    if (at < 0) { views.push(view); sums.push(counts[i] ?? 0); } else sums[at] = (sums[at] ?? 0) + (counts[i] ?? 0);
  });
  return homeRows(views, sums);
}

/** Every step at once, in one task (the first read, and tests of equality). */
export function homeToolsAtOnce<V, D, S>(steps: readonly HomeStep<V, D, S>[], doc: D, scope: S): Array<[V, number]> {
  return rowsOf(steps, steps.map(([, count]) => count(doc, scope)));
}

/** The rows of the last finished read, with the document, scope and owner they were counted for. */
export type HomeRead<V, D, S, O> = { readonly doc: D; readonly scope: S; readonly owner: O; readonly rows: Array<[V, number]> };

/**
 * The first read is at once; every later read runs one step per task and shows its rows only when all are done.
 * `owner` (the work the document belongs to) travels with the rows, so the caller can tell whose counts it shows;
 * `reading` is true while a newer read is under way.
 */
export function useHomeTools<V, D, S, O = undefined>(steps: readonly HomeStep<V, D, S>[], doc: D, scope: S, owner?: O): HomeRead<V, D, S, O | undefined> & { reading: boolean } {
  const [shown, setShown] = useState<HomeRead<V, D, S, O | undefined>>(() => ({ doc, scope, owner, rows: homeToolsAtOnce(steps, doc, scope) }));
  const current = Object.is(shown.doc, doc) && Object.is(shown.scope, scope) && Object.is(shown.owner, owner);
  useEffect(() => {
    if (current) return;
    const counts: number[] = [];
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const step = steps[counts.length];
      if (step === undefined) { setShown({ doc, scope, owner, rows: rowsOf(steps, counts) }); return; }
      counts.push(step[1](doc, scope));
      timer = setTimeout(next, 0);
    };
    timer = setTimeout(next, 0);
    return () => clearTimeout(timer);
    // `shown` is only compared, never a reason to start a new read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, doc, scope, owner]);
  return { ...shown, reading: !current };
}

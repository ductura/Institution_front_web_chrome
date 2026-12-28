"use client";

// The days for writing over the week: for the nearest work with a word goal, what is not written yet is spread from today
// to the day before the deadline. The goal and the deadline (an extension when there is one) are the server's
// (student.assignment-plan-suggestion.get). Nothing enters the plan until the student adds it; a plan moves no deadline.
import { useEffect, useMemo, useState } from "react";
import { hrCount } from "@ductura/ui";

import { useReturnState } from "../../shared/return-state";
import look from "../look/look.module.css";
import { shortDate, wholeNumber } from "./format";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import type { Step } from "./plan";
import { changePlan, isPlanTask, readSuggestion, withSuggestion } from "./plan-store";
import { addDays, shortDay, zagrebDayOf } from "./week";
import styles from "./WeekPage.module.css";

const p = t.week.propose;
/** A work due later than this waits; the nearest ones come first. */
const HORIZON_DAYS = 60;
/** At most this many tasks are asked about. */
const MAX_ASKED = 5;

export type Goal = { readonly day: string; readonly words: number };
export type ProposedDay = { readonly row: TaskRow; readonly words: number };

const wordCount = (n: number) => `${wholeNumber(n)} ${hrCount(n, t.wordForms).replace(/^\S+\s/u, "")}`;
/** The step as the plan keeps it, in the words of the plan's own suggestion. */
const goalText = (words: number) => t.plan.suggestedStep.replace("{words}", String(words));

/** The tasks a proposal may be about: still written, with a plan that was read and has no open step on a day: one ahead is a plan, a passed one is first ticked or moved (WeekLeftover). */
export function openToProposal(rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>, settled: ReadonlySet<string>, today: string): TaskRow[] {
  const last = Date.parse(`${today}T00:00:00Z`) + HORIZON_DAYS * 86_400_000;
  return rows.filter((row) => {
    const due = zagrebDayOf(row.dueAt);
    return (row.kind === "rad" || row.kind === "zadatak") && !row.unknown && !row.revision && isPlanTask(row.id) && settled.has(row.id)
      && due !== null && due >= today && Date.parse(`${due}T00:00:00Z`) <= last
      && !(plans.get(row.id) ?? []).some((step) => !step.done && step.day !== undefined);
  }).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)).slice(0, MAX_ASKED);
}

/** About what one sitting brings; fewer words to go make fewer days. */
const WORDS_A_DAY = 300;
const MAX_DAYS = 10;

/**
 * What is left to write, spread evenly over the days before the deadline (on the day itself only when it is today). Days in
 * `busy` (another deadline) are left free while others remain. `words` is the total of the work by the end of that day,
 * rounded up to 50, the last one is the goal.
 */
export function writingDays({ goal, written, today, due, busy }: { goal: number; written: number; today: string; due: string; busy: ReadonlySet<string> }): Goal[] {
  const left = goal - written;
  if (left <= 0 || due < today) return [];
  const all: string[] = [];
  for (let day = today; day < due && all.length <= HORIZON_DAYS; day = addDays(day, 1)) all.push(day);
  if (all.length === 0) all.push(today);
  const free = all.filter((day) => !busy.has(day));
  const days = free.length > 0 ? free : all;
  const count = Math.min(days.length, MAX_DAYS, Math.ceil(left / WORDS_A_DAY));
  return Array.from({ length: count }, (_, i) => ({
    day: days[Math.round(((i + 1) * days.length) / count) - 1]!,
    words: i === count - 1 ? goal : Math.min(goal, Math.ceil((written + (left * (i + 1)) / count) / 50) * 50),
  }));
}

/** "do 1.500 riječi": how far the work comes that day. */
export const goalOn = (words: number) => p.day.replace("{words}", wordCount(words));

export type Proposal = {
  readonly row: TaskRow | null;
  readonly steps: readonly Goal[];
  readonly byDay: ReadonlyMap<string, ProposedDay>;
  readonly added: boolean;
  add: () => void;
  later: () => void;
};

export function useProposal(rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>, settled: ReadonlySet<string>, today: string): Proposal {
  const [put, setPut] = useReturnState<readonly string[]>("week:proposal-later", []);
  const [answers, setAnswers] = useState<ReadonlyMap<string, { readonly goal: number; readonly due: string } | null>>(new Map());
  const [added, setAdded] = useState(false);
  const open = openToProposal(rows, plans, settled, today).filter((row) => !put.includes(row.id));
  const steps = (row: TaskRow) => {
    const answer = answers.get(row.id);
    // A started work whose words are not known gets no days: they would count what is already written.
    if (!answer || (row.kind === "rad" && row.words === undefined)) return [];
    const busy = new Set(rows.filter((one) => one.id !== row.id && one.kind !== "predano").flatMap((one) => zagrebDayOf(one.dueAt) ?? []));
    return writingDays({ ...answer, written: row.words ?? 0, today, busy });
  };
  const row = open.find((one) => !answers.has(one.id) || steps(one).length > 0) ?? null;
  const asked = row !== null && !answers.has(row.id) ? row.id : null;
  useEffect(() => {
    if (asked === null) return;
    let live = true;
    void readSuggestion(asked).then((read) => {
      const last = read.kind === "planned" ? read.steps.at(-1) : undefined;
      if (live) setAnswers((known) => new Map(known).set(asked, last === undefined ? null : { goal: last.words, due: last.day }));
    });
    return () => { live = false; };
  }, [asked]);
  const shown = row !== null && asked === null ? row : null;
  const ahead = shown === null ? [] : steps(shown);
  const key = ahead.map((step) => `${step.day}:${step.words}`).join(" ");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the steps; the list is new on every render.
  const byDay = useMemo(() => new Map(shown === null ? [] : ahead.map((step) => [step.day, { row: shown, words: step.words }] as const)), [shown, key]);
  return {
    row: shown, steps: ahead, byDay, added,
    add: () => { if (shown !== null) { setAdded(true); void changePlan(shown.id, (saved) => withSuggestion(saved, ahead, goalText)); } },
    later: () => { if (shown !== null) { setAdded(false); setPut([...put, shown.id]); } },
  };
}

/** One quiet strip over the week: what is left, the days, and one button that puts them in the plan. */
export function ProposalStrip({ proposal: { row, steps, added, add, later }, slots }: { proposal: Proposal; slots: ReadonlyMap<string, number> }) {
  const goal = steps.at(-1)?.words;
  return (
    <>
      <p role="status" className={added ? styles.proposalDone : look.sr}>{added ? p.added : ""}</p>
      {row === null || goal === undefined ? null : (
        <section className={styles.proposal} aria-label={p.heading} data-slot={slots.get(row.course)}>
          <div>
            <h2>{p.heading}</h2>
            <p>{(row.words ? p.left : p.start).replace("{title}", row.title).replace("{left}", wordCount(goal - (row.words ?? 0))).replace("{goal}", row.words ? wholeNumber(goal) : wordCount(goal)).replace("{due}", shortDate(row.dueAt))}</p>
          </div>
          <ol>{steps.map((step) => <li key={step.day}><b>{shortDay(step.day)}</b><span>{goalOn(step.words)}</span></li>)}</ol>
          <div className={styles.proposalEnd}>
            <button type="button" className={`${look.btn} ${look.main}`} onClick={add}>{p.add}</button>
            <button type="button" className={look.btn} onClick={later}>{p.later}</button>
          </div>
        </section>
      )}
    </>
  );
}

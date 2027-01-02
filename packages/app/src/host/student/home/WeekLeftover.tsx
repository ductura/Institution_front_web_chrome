"use client";

// Steps of the plan whose day has passed: they stand in a week that is no longer on the screen, so the page shows them
// over the present one. The student ticks what is done, or moves the rest to the days before the deadline.
import { Checkbox } from "@ductura/ui";
import { useContext, useState } from "react";

import look from "../look/look.module.css";
import type { TaskRow } from "./model";
import { setDay, type Step } from "./plan";
import { changePlan } from "./plan-store";
import { addDays, zagrebDayOf } from "./week";
import { WeekWordsContext } from "./week-words";
import styles from "./WeekPage.module.css";

/** The strip names this many steps; the button moves them all. */
const SHOWN = 3;

export type Left = { readonly row: TaskRow; readonly step: Step & { readonly day: string } };

const isLeft = (step: Step, today: string): step is Left["step"] => !step.done && step.day !== undefined && step.day < today;

/** The unfinished steps of past days, oldest first, of the works still written and not past their deadline. */
export function leftSteps(rows: readonly TaskRow[], plans: ReadonlyMap<string, readonly Step[]>, today: string): Left[] {
  return rows.flatMap((row) => {
    const due = zagrebDayOf(row.dueAt);
    if ((row.kind !== "rad" && row.kind !== "zadatak") || row.unknown || due === null || due < today) return [];
    return (plans.get(row.id) ?? []).flatMap((step) => (isLeft(step, today) ? [{ row, step }] : []));
  }).sort((a, b) => a.step.day.localeCompare(b.step.day));
}

/**
 * The left steps of one plan, in their order, each on the next day without a step of this plan, from today to the day
 * before the deadline (the day itself only when it is today). When the days run out, the rest stand on the last one.
 */
export function moveAhead(steps: readonly Step[], today: string, due: string): Step[] {
  const last = due > today ? addDays(due, -1) : today;
  const taken = new Set(steps.flatMap((step) => (!step.done && step.day !== undefined && step.day >= today ? [step.day] : [])));
  let day = today;
  return steps.filter((step) => isLeft(step, today)).sort((a, b) => a.day!.localeCompare(b.day!)).reduce<Step[]>((out, step) => {
    while (day < last && taken.has(day)) day = addDays(day, 1);
    taken.add(day);
    return setDay(out, step.id, day);
  }, [...steps]);
}

export function LeftoverStrip({ left, today, toggle }: { left: readonly Left[]; today: string; toggle: (taskId: string, stepId: string, done: boolean) => void }) {
  const t = useContext(WeekWordsContext);
  const p = t.week.leftover;
  const [moved, setMoved] = useState(false);
  const move = () => {
    setMoved(true);
    for (const row of new Set(left.map((one) => one.row))) void changePlan(row.id, (saved) => moveAhead(saved, today, zagrebDayOf(row.dueAt)!));
  };
  return (
    <>
      <p role="status" className={moved && left.length === 0 ? styles.proposalDone : look.sr}>{moved && left.length === 0 ? p.moved : ""}</p>
      {left.length === 0 ? null : (
        <section className={`${styles.proposal} ${styles.leftover}`} aria-label={p.heading}>
          <div><h2>{p.heading}</h2><p>{p.body}</p></div>
          <div className={styles.proposalEnd}><button type="button" className={`${look.btn} ${look.main}`} onClick={move}>{p.move}</button></div>
          <ul>
            {left.slice(0, SHOWN).map(({ row, step }) => (
              <li key={`${row.id} ${step.id}`}>
                <Checkbox label={step.text} checked={false} onChange={() => toggle(row.id, step.id, true)} />
                <span>{p.of.replace("{title}", row.title).replace("{day}", t.shortDay(step.day).replaceAll(" ", "\u00a0"))}</span>
              </li>
            ))}
            {left.length > SHOWN ? <li>{t.moreSteps(left.length - SHOWN)}</li> : null}
          </ul>
        </section>
      )}
    </>
  );
}

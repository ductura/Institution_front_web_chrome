"use client";

import { useContext, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import type { TaskRow } from "./model";
import { setDay, type Step } from "./plan";
import { changePlan } from "./plan-store";
import { addDays, zagrebDayOf } from "./week";
import { WeekWordsContext } from "./week-words";
import styles from "./WeekPage.module.css";

/** The last day a step may stand on: the day of the deadline, or null when the task has none. A move never changes it. */
const lastDay = (row: TaskRow) => zagrebDayOf(row.dueAt);

/**
 * "Rasporedi do roka": the unfinished steps, in the order of their days, spread evenly from today to the day before the
 * deadline (today, when the deadline is today). Finished steps stay where they are.
 */
export function spread(steps: readonly Step[], today: string, due: string): Step[] {
  const open = steps.filter((step) => !step.done).sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999"));
  let span = 1;
  while (addDays(today, span) < due) span += 1;
  return open.reduce<Step[]>((out, step, i) => setDay(out, step.id, addDays(today, Math.floor((i * span) / open.length))), [...steps]);
}

/** The moves of a week, what a screen reader hears of them, and the handle that keeps the focus on the moved step. */
export function useMoves(today: string) {
  const t = useContext(WeekWordsContext);
  const m = t.week.move;
  const [said, setSaid] = useState("");
  const focus = useRef<string | null>(null);
  useEffect(() => {
    if (focus.current === null) return;
    // One try, on the render that moved the step: a step moved out of the shown week takes no focus later.
    document.querySelector<HTMLElement>(`[data-move="${focus.current}"]`)?.focus();
    focus.current = null;
  });
  const move = (row: TaskRow, step: Step, day: string) => {
    const last = lastDay(row);
    if (day === step.day || day < today || (last !== null && day > last)) return;
    focus.current = step.id;
    setSaid(m.moved.replace("{text}", step.text).replace("{day}", t.longDay(day)));
    void changePlan(row.id, (saved) => setDay(saved, step.id, day));
  };
  const all = (row: TaskRow) => {
    const last = lastDay(row);
    if (last === null) return;
    setSaid(m.spreadDone.replace("{title}", row.title));
    void changePlan(row.id, (saved) => spread(saved, today, last));
  };
  return { said, move, spread: all };
}

export type Moves = ReturnType<typeof useMoves>;

/**
 * STE-TJE-2: under an unfinished step, a handle and "Prebaci". The handle is dragged onto another day, or moved by the
 * arrow keys; "Prebaci" opens "Na sutra" and "Rasporedi do roka", the same by one press.
 */
export function StepMove({ row, step, today, moves }: { row: TaskRow; step: Step; today: string; moves: Moves }) {
  const m = useContext(WeekWordsContext).week.move;
  const [open, setOpen] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const last = lastDay(row);
  if (step.done || (last !== null && last < today)) return null;
  const tomorrow = addDays(today, 1);
  const byKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const by = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    const from = step.day ?? today;
    moves.move(row, step, from < today ? today : addDays(from, by));
  };
  const drag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    let over: HTMLElement | null = null;
    const mark = (next: HTMLElement | null) => { over?.removeAttribute("data-over"); over = next; over?.setAttribute("data-over", ""); };
    const move = (at: PointerEvent) => mark(document.elementFromPoint?.(at.clientX, at.clientY)?.closest<HTMLElement>("[data-day]") ?? null);
    const end = (at?: PointerEvent) => {
      const day = over?.dataset.day;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = null;
      mark(null);
      if (at?.type === "pointerup" && day !== undefined) moves.move(row, step, day);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stop.current = () => end();
  };
  return (
    <div className={styles.move}>
      <button type="button" className={styles.grip} data-move={step.id} aria-label={m.handle.replace("{text}", step.text)} onPointerDown={drag} onKeyDown={byKey}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" /></svg>
      </button>
      <button type="button" className={look.go} aria-expanded={open} aria-label={m.openFor.replace("{text}", step.text)} onClick={() => setOpen(!open)}>{m.open}{ICONS.arrow}</button>
      {!open ? null : (
        <>
          {step.day === tomorrow || (last !== null && tomorrow > last) ? null : (
            <button type="button" className={look.go} onClick={() => moves.move(row, step, tomorrow)}>{m.tomorrow}{ICONS.arrow}</button>
          )}
          {last === null || last <= today ? null : <button type="button" className={look.go} onClick={() => moves.spread(row)}>{m.spread}{ICONS.arrow}</button>}
        </>
      )}
    </div>
  );
}

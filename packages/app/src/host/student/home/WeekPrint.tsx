"use client";

import { useContext, useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";

import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import { rowClock } from "./format";
import type { DayItems } from "./week-items";
import { WeekWordsContext } from "./week-words";
import styles from "./WeekPrint.module.css";

/**
 * STE-TJE-2: the shown week on one A4 page. The sheet exists only while printing (the button, or the browser's own
 * print), so it is never read twice on the screen; on paper it stands alone.
 */
export function WeekPrint({ title, days, now }: { title: string; days: readonly DayItems[]; now: number }) {
  const t = useContext(WeekWordsContext);
  const w = t.week;
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);
  return (
    <>
      <button type="button" className={look.go} onClick={() => { flushSync(() => setPrinting(true)); window.print(); }}>{w.move.print}{ICONS.arrow}</button>
      {!printing ? null : createPortal(
        <div className={styles.sheet} data-week-print="">
          <h1>{title}</h1>
          {days.map(({ day, deadlines, steps }) => (
            <section key={day}>
              <h2>{t.longDay(day)}</h2>
              <ul>
                {deadlines.map(({ row }) => (
                  <li key={row.id}><b>{t.due.replace("{due}", rowClock(row.dueAt, now)?.time ?? "")}</b> {row.title}, {row.course}</li>
                ))}
                {steps.map(({ row, step }) => (
                  <li key={`${row.id}:${step.id}`}><i aria-hidden="true">{step.done ? "☒" : "☐"}</i> {step.text} <span>({row.title})</span></li>
                ))}
              </ul>
              {deadlines.length + steps.length === 0 ? <p>{w.empty}</p> : null}
            </section>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}

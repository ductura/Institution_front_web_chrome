"use client";

import { useId, useMemo, useState } from "react";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { deadlinesIcs, exportable, ICS_FILE } from "../home/calendar";
import { courseSlots } from "../home/desk";
import { leafDate, rowClock } from "../home/format";
import type { TaskRow } from "../home/model";
import { zagrebDayOf } from "../home/week";
import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import study from "../study/study.module.css";
import styles from "./DeadlinesExport.module.css";
import { deadlineWordsHr, type DeadlineWords } from "./words";

/** Hands the text to the browser as a file through the one download helper (no-direct-api); nothing leaves the browser. */
function saveFile(text: string): void {
  downloadBlob(new Blob([text], { type: "text/calendar;charset=utf-8" }), ICS_FILE);
}

/** The deadlines by month, nearest first. */
export function byMonth(rows: readonly TaskRow[], month: DeadlineWords["month"] = deadlineWordsHr.month): { readonly key: string; readonly title: string; readonly rows: TaskRow[] }[] {
  const months: { key: string; title: string; rows: TaskRow[] }[] = [];
  for (const row of [...rows].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))) {
    const key = zagrebDayOf(row.dueAt)!.slice(0, 7);
    if (months.at(-1)?.key !== key) months.push({ key, title: month(Number(key.slice(5)), key.slice(0, 4)), rows: [] });
    months.at(-1)!.rows.push(row);
  }
  return months;
}

/**
 * F4-STU-R12 (NF-1 P-14, E-2f, R-49): "Dodaj rokove u kalendar" saves `ductura-rokovi.ics` with the deadlines of the
 * unsubmitted tasks; the sheet shows exactly the deadlines that will be in the file. With none left the button stays
 * focusable but dimmed and says why.
 */
export function DeadlinesExport({ rows, save = saveFile, words = deadlineWordsHr }: { rows: readonly TaskRow[]; save?: (text: string) => void; words?: DeadlineWords }) {
  const { home: t, page: d } = words;
  const note = useId();
  const [result, setResult] = useState<"empty" | "failed" | number | null>(null);
  // STE-KAL-1: the student picks which courses go into the file; all are picked until they say otherwise.
  const all = useMemo(() => exportable(rows), [rows]);
  const courses = [...new Set(all.map(row => row.course))];
  const slots = useMemo(() => courseSlots(rows.map(row => row.course)), [rows]);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const chosen = rows.filter(row => !skipped.has(row.course));
  const listed = exportable(chosen);
  const open = listed.length > 0;
  const noneChosen = courses.length > 0 && courses.every(course => skipped.has(course));
  const toggle = (course: string) => {
    setResult(null);
    setSkipped(prev => { const next = new Set(prev); if (!next.delete(course)) next.add(course); return next; });
  };
  const failed = open && result === "failed";
  const allSubmitted = rows.length > 0 && rows.every(row => row.kind === "predano");
  const none = noneChosen ? t.icsNoCourse : allSubmitted ? t.icsAllSubmitted : t.icsNone;
  const run = () => {
    try {
      const file = deadlinesIcs(chosen, Date.now(), words.event);
      if (!file) { setResult("empty"); return; }
      save(file.text);
      setResult(file.count);
    } catch {
      setResult("failed");
    }
  };
  return (
    <div className={look.desk}>
      <div className={styles.choice}>
        {courses.length > 1 ? (
          <fieldset>
            <legend>{t.icsCourses}</legend>
            {courses.map(course => (
              <label key={course} className={styles.course} data-slot={slots.get(course)}>
                <input type="checkbox" checked={!skipped.has(course)} onChange={() => toggle(course)} />
                <span className={styles.box} aria-hidden="true">{ICONS.tick}</span>
                <span>{course}</span>
                <span className={look.end}>{words.count(all.filter(row => row.course === course).length)}</span>
              </label>
            ))}
          </fieldset>
        ) : null}
        <button type="button" className={`${look.btn} ${look.main}`} aria-disabled={!open || undefined} aria-describedby={failed ? note + "-error" : note} onClick={run}>
          {failed ? t.retry : t.icsButton}
        </button>
        {failed ? <p className={study.fine} role="alert" id={note + "-error"}>{t.icsFailed}</p> : null}
        <p className={styles.done} role="status">
          {open && typeof result === "number" ? t.icsDone.replace("{n}", String(result))
            : !open && result === "empty" ? t.icsNone : null}
        </p>
        <p className={study.fine} id={note}>{open ? <><span className={look.sr}>{words.count(listed.length)}. </span>{t.icsNote}</> : none}</p>
      </div>
      <section className={styles.sheet} aria-label={d.inFile}>
        <header>
          <h2>{d.inFile}</h2>
          <span>{ICS_FILE}</span>
        </header>
        {open ? byMonth(listed, words.month).map(month => (
          <div key={month.key} className={styles.month}>
            <h3>{month.title}</h3>
            <ul>
              {month.rows.map(row => (
                <li key={row.id}>
                  <span className={look.day}><b>{words.leafDay(leafDate(row.dueAt)?.day ?? "")}</b><small>{words.weekday(row.dueAt)}</small></span>
                  <span><strong>{row.title}</strong><span className={look.course} data-slot={slots.get(row.course)}>{row.course}</span></span>
                  <time dateTime={row.dueAt}>{rowClock(row.dueAt, 0)?.time}</time>
                </li>
              ))}
            </ul>
          </div>
        )) : <p className={styles.none}>{none}</p>}
      </section>
    </div>
  );
}

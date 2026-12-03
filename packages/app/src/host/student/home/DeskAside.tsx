"use client";

import { useEffect, useRef } from "react";

import { zagrebWall } from "../../../../../../src/lib/i18n/zagreb.ts";
import { deadlineDays, monthGrid, type CourseStat } from "./desk";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import styles from "./TasksDesk.module.css";

const o = t.overview;

/** The month of today (Zagreb time), each day with an open deadline marked in the colour of its urgency. */
export function MonthDeadlines({ rows, now }: { rows: readonly TaskRow[]; now: number }) {
  const today = zagrebWall(now);
  const grid = monthGrid(today.year, today.month);
  const marked = deadlineDays(rows, today.year, today.month, now);
  return (
    <table className={styles.month}>
      <caption className={styles.monthTitle}>{`${o.months[today.month - 1]} ${today.year}.`}</caption>
      <thead>
        <tr>{o.weekdays.map((day) => <th key={day} scope="col" abbr={day}>{day.charAt(0).toUpperCase()}</th>)}</tr>
      </thead>
      <tbody>
        {grid.weeks.map((week, w) => (
          <tr key={w}>
            {week.map((day, d) => {
              if (day === null) return <td key={d} />;
              const level = marked.get(day);
              return (
                <td key={d} data-u={level} aria-current={day === today.day ? "date" : undefined}>
                  <span className={styles.day}>{day}</span>
                  {level === undefined ? null : <span className={styles.sr}>{`, ${level === "late" ? o.deadlinePassed : o.deadline}`}</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The share of submitted tasks as the width of a thin bar; set through the CSSOM (`style-src 'self'`). */
function Share({ part }: { part: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { ref.current?.style.setProperty("--p", String(part)); }, [part]);
  return <span ref={ref} className={styles.share} aria-hidden="true" />;
}

/** The courses with their hue, each "n od m predano"; pressing one shows only its tasks, pressing it again all. */
export function CourseList({ stats, course, onCourse }: { stats: readonly CourseStat[]; course: string | null; onCourse: (course: string | null) => void }) {
  return (
    <section className={styles.panel} aria-labelledby="po-kol">
      <h3 id="po-kol" className={styles.panelTitle}>{o.courses}</h3>
      <ul className={styles.courses}>
        {stats.map((stat) => (
          <li key={stat.course} data-slot={stat.slot}>
            <button type="button" className={styles.courseBtn} aria-pressed={course === stat.course}
              onClick={() => onCourse(course === stat.course ? null : stat.course)}>
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.courseName}>{stat.course}</span>
              <span className={styles.courseCount}>{o.submittedOf.replace("{n}", String(stat.submitted)).replace("{total}", String(stat.total))}</span>
              <Share part={stat.total === 0 ? 0 : stat.submitted / stat.total} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

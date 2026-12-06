"use client";

// VIZ-KARTICA-KOLEGIJA (Plan 8, stol-kartica.html, odobreno 30. 11.), Daniel 6. 12. (Moji kolegiji a, b, c): the
// course tile is no longer a separate grid above the courses; its summary is the head of the course's own card, on
// the same glass. Only real data: the next deadline and the progress come from the same read as the page. The
// "Poslije toga" panel is gone, since the whole task list now sits in the same card. The teacher is not in
// student.assignments.get (waits for SRV), so no teacher line is drawn.
import { useEffect, useRef } from "react";

import { protoDateTime as whenHr } from "../home/format";
import { coursesText as t } from "./messages.hr";
import { daysBadge, daysUntil, isNearDays, openDeadlines, progressOf, type CardWorkState } from "./model";
import type { Course } from "./read";
import card from "./courseCard.module.css";

/** The bar's width is a CSS variable set through the CSSOM (CSP style-src 'self' forbids a style attribute). */
function Bar({ done, total }: { done: number; total: number }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { bar.current?.style.setProperty("--p", `${Math.round((done / total) * 100)}%`); }, [done, total]);
  return <span className={card.bar} aria-hidden="true"><i ref={bar} /></span>;
}

/** The summary line under the course's title: the next deadline with its days badge, and the progress. Nothing for a course with no task. */
export function CourseSummary({ course, states, now }: { course: Course; states: ReadonlyMap<string, CardWorkState> | null | undefined; now: Date }) {
  if (course.assignments.length === 0) return null;
  const next = openDeadlines(course.assignments, states, now)[0] ?? null;
  const progress = progressOf(course.assignments, states);
  const days = next === null ? null : daysUntil(next.dueAt, now);
  const allDone = progress !== null && progress.done === progress.total;
  return (
    <div className={card.summary}>
      {next === null || days === null ? (
        <span className={card.none}>{allDone ? t.cardAllSubmitted : t.cardNoDeadlines}</span>
      ) : (
        <span className={card.next}>
          <span className={card.nextText}>{t.cardNext}: <b>{next.title}</b></span>
          <span className={card.days} data-near={isNearDays(days) ? "true" : "false"} title={whenHr(next.dueAt)}>{daysBadge(days)}</span>
        </span>
      )}
      {progress === null ? null : (
        <span className={card.progress}>
          <span>{t.cardProgress}</span>
          <span className={card.count}>{progress.done}/{progress.total}</span>
          <Bar done={progress.done} total={progress.total} />
        </span>
      )}
    </div>
  );
}

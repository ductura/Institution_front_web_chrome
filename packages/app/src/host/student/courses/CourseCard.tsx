"use client";

// VIZ-KARTICA-KOLEGIJA (Plan 8, stol-kartica.html, odobreno 30. 11.): the glass course card. The whole card is one
// link (no button inside), it lifts under the mouse, and under the mouse or the keyboard focus the "Poslije toga"
// panel opens below it. Only real data: the next deadline, the later ones and the progress come from the same read
// as the page. The teacher is not in student.assignments.get (waits for SRV), so no teacher line is drawn.
import { useEffect, useRef, useState } from "react";

import { PlaceArt } from "@ductura/ui";

import { protoDateTime as whenHr } from "../home/format";
import { coursesText as t } from "./messages.hr";
import { daysBadge, daysLater, daysUntil, isNearDays, openDeadlines, progressOf, type CardWorkState } from "./model";
import type { Course } from "./read";
import card from "./courseCard.module.css";

const MAX_LATER = 3;

/** The bar's width is a CSS variable set through the CSSOM (CSP style-src 'self' forbids a style attribute). */
function Bar({ done, total }: { done: number; total: number }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { bar.current?.style.setProperty("--p", `${Math.round((done / total) * 100)}%`); }, [done, total]);
  return <span className={card.bar} aria-hidden="true"><i ref={bar} /></span>;
}

export function CourseCard({ course, states, now }: { course: Course; states: ReadonlyMap<string, CardWorkState> | null | undefined; now: Date }) {
  const open = openDeadlines(course.assignments, states, now);
  const next = open[0] ?? null;
  const later = open.slice(1, 1 + MAX_LATER);
  const progress = progressOf(course.assignments, states);
  const days = next === null ? null : daysUntil(next.dueAt, now);
  const allDone = progress !== null && progress.done === progress.total;
  const hasPanel = course.assignments.length > 0;
  return (
    <a className={card.card} href={`#kolegij-${course.id}`}>
      <span className={card.head}>
        <PlaceArt name="courses" />
        <h2 className={card.name}>{course.name}</h2>
      </span>
      {next === null || days === null ? (
        <span className={card.none}>{t.cardNoDeadlines}</span>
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
      {hasPanel ? (
        <span className={card.more}>
          <span className={card.moreTitle}>{t.cardLater}</span>
          {later.length > 0 ? later.map((d) => (
            <span key={d.id} className={card.laterRow}>
              <span>{d.title}</span>
              <span className={card.count}>{daysLater(daysUntil(d.dueAt, now))}</span>
            </span>
          )) : <span className={card.laterRow}>{next === null && allDone ? t.cardAllSubmitted : next === null ? t.cardNoDeadlines : t.cardNoMore}</span>}
        </span>
      ) : null}
    </a>
  );
}

/** The list of cards; the stagger (35 ms, at most the first 8) starts once after mount, through a class, no keyframes. */
export function CourseCards({ courses, states, now }: { courses: readonly Course[]; states: ReadonlyMap<string, CardWorkState> | null | undefined; now: Date }) {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <ul className={`${card.list} ${entered ? card.entered : ""}`} aria-label={t.cardsLabel}>
      {courses.map((c) => <li key={c.id} className={card.item}><CourseCard course={c} states={states} now={now} /></li>)}
    </ul>
  );
}

/** Same height as a card (§3/3), so nothing moves when the data arrives. */
export function CourseCardsSkeleton() {
  return (
    <div className={card.list} aria-busy="true" role="status">
      <span className={card.hidden}>{t.loading}</span>
      {[0, 1].map((i) => (
        <div key={i} className={`${card.card} ${card.skeleton}`} aria-hidden="true">
          <i className={card.sk1} /><i className={card.sk2} /><i className={card.sk3} />
        </div>
      ))}
    </div>
  );
}
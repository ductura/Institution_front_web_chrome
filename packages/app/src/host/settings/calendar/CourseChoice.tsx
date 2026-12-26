"use client";

import { useEffect, useState } from "react";

import styles from "./CourseChoice.module.css";
import { calendarFeedMessages as t } from "./messages.hr";
import type { CalendarFeedPort, FeedCourse, FeedCourses } from "./port";

/**
 * STE-KAL-1: a link with the deadlines of some courses only. The list is read when asked for, and again when
 * `stale` moves. The server never says which courses an existing link has, so nothing is shown as chosen before.
 */
export function CourseChoice({ port, open, stale, disabled, onToggle, onCreate }: {
  port: CalendarFeedPort; open: boolean; stale: number; disabled: boolean;
  onToggle: () => void; onCreate: (courses: readonly FeedCourse[]) => void;
}) {
  const [read, setRead] = useState<FeedCourses | null>(null);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setRead(null);
    void port.courses().then((next) => {
      if (live) setRead(next);
    });
    return () => {
      live = false;
    };
  }, [port, open, stale, attempt]);

  const toggle = (id: string) => setSkipped((was) => {
    const next = new Set(was);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const action = (text: string, onClick: () => void, off = false) => (
    <button type="button" className={styles.action} disabled={off} onClick={onClick}>{text}</button>
  );
  if (!open) return <div className={styles.closed}>{action(t.some, onToggle, disabled)}</div>;

  const courses = read?.kind === "ready" ? read.courses : [];
  const chosen = courses.filter((course) => !skipped.has(course.id));
  const why = chosen.length === 0 ? t.coursesNone : chosen.length > 100 ? t.coursesTooMany : null;
  let body;
  if (read === null) body = <p role="status">{t.coursesLoading}</p>;
  else if (read.kind !== "ready") {
    body = (
      <>
        <p role="alert">{read.kind === "signedOut" ? t.signedOut : read.kind === "denied" ? t.denied : t.coursesUnavailable}</p>
        {read.kind === "unavailable" ? action(t.retry, () => setAttempt((n) => n + 1)) : null}
      </>
    );
  } else if (courses.length === 0) body = <p>{t.coursesEmpty}</p>;
  else {
    body = (
      <>
        <fieldset className={styles.list}>
          <legend>{t.coursesLegend}</legend>
          {courses.map((course) => (
            <label key={course.id}>
              <input type="checkbox" checked={!skipped.has(course.id)} onChange={() => toggle(course.id)} />
              <span>{course.name}</span>
            </label>
          ))}
        </fieldset>
        <p className={styles.note}>{t.coursesNote}</p>
        {why === null ? null : <p className={styles.note} role="status">{why}</p>}
        {action(t.createSome, () => onCreate(chosen), disabled || why !== null)}
      </>
    );
  }
  return (
    <div className={styles.open}>
      {body}
      {action(t.close, onToggle)}
    </div>
  );
}

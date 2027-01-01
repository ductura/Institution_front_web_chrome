"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { CalendarAction } from "./CalendarAction";
import styles from "./CourseChoice.module.css";
import type { CalendarFeedPort, FeedCourse, FeedCourses } from "./port";
import type { CalendarWords } from "./words";

/**
 * STE-KAL-1: what goes into the next link. "Svi kolegiji" (nothing picked) is the default and needs no list; the
 * list is read again when `stale` moves. The server never says which courses an existing link has.
 */
export function CourseChoice({ words: t, port, stale, picked, onPick }: {
  words: CalendarWords;
  port: CalendarFeedPort; stale: number; picked: readonly FeedCourse[];
  onPick: Dispatch<SetStateAction<readonly FeedCourse[]>>;
}) {
  const [read, setRead] = useState<FeedCourses | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setRead(null);
    void port.courses().then((next) => {
      if (!live) return;
      setRead(next);
      // A course that left the list leaves the choice too.
      if (next.kind === "ready") onPick((was) => was.filter((one) => next.courses.some((course) => course.id === one.id)));
    });
    return () => {
      live = false;
    };
  }, [port, stale, attempt, onPick]);

  const toggle = (course: FeedCourse) => onPick((was) =>
    was.some((one) => one.id === course.id) ? was.filter((one) => one.id !== course.id) : [...was, course]);
  const row = (key: string, name: string, checked: boolean, onChange: () => void) => (
    <label key={key}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{name}</span>
    </label>
  );

  return (
    <>
      <fieldset className={styles.list}>
        <legend>{t.coursesLegend}</legend>
        {row("all", t.all, picked.length === 0, () => onPick([]))}
        {read?.kind === "ready" ? read.courses.map((course) =>
          row(course.id, course.name, picked.some((one) => one.id === course.id), () => toggle(course))) : null}
      </fieldset>
      {read === null ? <p className={styles.note} role="status">{t.coursesLoading}</p> : null}
      {read?.kind === "ready" && read.courses.length === 0 ? <p className={styles.note}>{t.coursesEmpty}</p> : null}
      {read !== null && read.kind !== "ready" ? (
        <div className={styles.line}>
          <p role="alert">{read.kind === "signedOut" ? t.signedOut : read.kind === "denied" ? t.denied : t.coursesUnavailable}</p>
          {read.kind === "unavailable" ? <CalendarAction onClick={() => setAttempt((n) => n + 1)}>{t.retry}</CalendarAction> : null}
        </div>
      ) : null}
      {picked.length === 0 ? null : <p className={styles.note}>{t.coursesNote}</p>}
    </>
  );
}

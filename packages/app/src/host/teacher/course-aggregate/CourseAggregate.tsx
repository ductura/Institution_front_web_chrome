"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card } from "@ductura/ui";

import { loadAggregate, type AggregateView, type CourseAggregatePort, type CourseAssignment, type MeasureView } from "./model";
import { courseAggregateMessages as text } from "./messages.hr";
import styles from "./course-aggregate.module.css";

/**
 * The course aggregate (WEB-1706; M6.10, N-17): shares of a closed list of measures, no names and no
 * scale. Below the threshold the suppressed state is shown instead of any number. The chart has a
 * text alternative and the same numbers are also in the list below it. Practice assignments never enter it (P-D1).
 */
export default function CourseAggregate(
  { courseId, assignments, port, onSignedOut }: {
    courseId: string; assignments: readonly CourseAssignment[]; port: CourseAggregatePort;
    /** Called once a read answers signed out (the page sends the teacher to sign-in). */
    onSignedOut?: () => void;
  },
) {
  const [view, setView] = useState<AggregateView | null>(null);
  const [attempt, setAttempt] = useState(0);
  const signedOut = useRef(onSignedOut);
  useEffect(() => { signedOut.current = onSignedOut; }, [onSignedOut]);

  useEffect(() => {
    let active = true;
    setView(null);
    void loadAggregate(port, courseId, assignments).then((next) => {
      if (!active) return;
      if (next.kind === "signedOut") signedOut.current?.();
      setView(next);
    });
    return () => { active = false; };
  }, [courseId, assignments, port, attempt]);

  const share = (m: MeasureView) => (m.shown
    ? (
      <span className={styles.share}>
        <progress className={styles.track} max={100} value={m.percent} aria-label={text.chartPart(m.label, m.percent)} />
        <span className={styles.value}>{m.percent} %</span>
      </span>
    )
    : <span className={styles.quiet}>{text.measureHidden}</span>);

  const retry =<Button onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button>;

  return (
    <section aria-label={text.title}>
      <Card level={2} title={text.title}>
        {view === null ? <p role="status">{text.loading}</p> : null}
        {view?.kind === "empty" ? <p>{text.empty}</p> : null}
        {view?.kind === "practiceOnly" ? <p role="status">{text.practiceOnly}</p> : null}
        {view?.kind === "suppressed" ? (
          <div data-state="suppressed" role="status" className={styles.suppressed}>
            <h3>{text.suppressedTitle}</h3>
            <p>{text.suppressedBody}</p>
          </div>
        ) : null}
        {view?.kind === "signedOut" ? <p role="alert">{text.signedOut}</p> : null}
        {view?.kind === "unavailable" ? <><p role="alert">{text.unavailable}</p>{retry}</> : null}
        {view?.kind === "ready" ? (
          <>
            <p className={styles.note}>{text.note}</p>
            {view.practiceLeftOut > 0 ? <p className={styles.note}>{text.practiceLeftOut}</p> : null}
            <div data-chart="aggregate" aria-label={view.chartAlt} role="group" className={styles.table}>
              <ul aria-label={text.chartTitle} className={styles.list}>
                {view.measures.map((m) => (
                  <li key={m.key} data-measure={m.key} className={styles.row}>
                    <div className={styles.name}>
                      <span className={styles.title}>{m.label}</span>
                      <span className={styles.count}>{m.shown ? text.countOf(m.count, view.students) : text.measureSuppressedNote}</span>
                    </div>
                    {share(m)}
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}
      </Card>
    </section>
  );
}

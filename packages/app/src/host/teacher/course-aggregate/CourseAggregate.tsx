"use client";

import { useEffect, useRef, useState } from "react";
import { Card, TaskCard, TaskCardList } from "@ductura/ui";

import { loadAggregate, type AggregateView, type CourseAggregatePort, type CourseAssignment, type MeasureKey, type MeasureView } from "./model";
import { courseAggregateMessages as text } from "./messages.hr";
import styles from "./course-aggregate.module.css";
import { LoadAlert } from "../../states/States";

/** Use only disclosed counts. The SVG encodes exact proportions independently of rounded labels. */
function Composition({ measures, students }: { measures: readonly MeasureView[]; students: number }) {
  if (!measures.every(m => m.shown)) return null;
  let start = 0;
  return (
    <svg viewBox={`0 0 ${students} 1`} preserveAspectRatio="none" className={styles.composition} aria-hidden="true">
      {measures.map(m => {
        if (!m.shown) return null;
        const x = start;
        start += m.count;
        return <rect key={m.key} data-stage={m.key} x={x} width={m.count} height={1} />;
      })}
    </svg>
  );
}

/** The hue of each measure's card (Daniel 8. 12.: the task cards of "Moji zadaci"); the title carries the meaning. */
const SLOTS: Readonly<Record<MeasureKey, number>> = { submitted: 2, inProgress: 0, notStarted: 4 };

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

  const retry = { label: text.retry, onRetry: () => setAttempt((n) => n + 1) };

  return (
    <section className={styles.overview} aria-label={text.title}>
      <Card level={2} title={text.chartTitle}>
        {view === null ? <p role="status">{text.loading}</p> : null}
        {view?.kind === "empty" ? <p>{text.empty}</p> : null}
        {view?.kind === "practiceOnly" ? <p role="status">{text.practiceOnly}</p> : null}
        {view?.kind === "suppressed" ? (
          <div data-state="suppressed" role="status">
            <h3>{text.suppressedTitle}</h3>
            <p>{text.suppressedBody}</p>
          </div>
        ) : null}
        {view?.kind === "signedOut" ? <p role="alert">{text.signedOut}</p> : null}
        {view?.kind === "unavailable" ? <LoadAlert body={text.unavailable} retry={retry} /> : null}
        {view?.kind === "ready" ? (
          <>

            {view.practiceLeftOut > 0 ? <p className={styles.note}>{text.practiceLeftOut}</p> : null}
            <div data-chart="aggregate" aria-label={view.chartAlt} role="group" className={styles.table}>
              <Composition measures={view.measures} students={view.students} />
              <TaskCardList label={text.chartTitle}>
                {view.measures.map((m) => (
                  <TaskCard key={m.key} as="li" slot={SLOTS[m.key]} marks={{ "data-measure": m.key }} title={m.label}
                    meta={m.shown ? text.countOf(m.count, view.students) : text.measureSuppressedNote} action={share(m)} />
                ))}
              </TaskCardList>
            </div>
          </>
        ) : null}
      </Card>
    </section>
  );
}

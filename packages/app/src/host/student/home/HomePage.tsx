"use client";

import { useEffect, useMemo, useState } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { MyCourse } from "../read/assignments.ts";
import { readWorksProgress, type WorksProgress } from "../read/progress";
import { readMyWorks, type WorksRead } from "../read/works.ts";
import { createApi, signInHref } from "../../../../../../src/client/api.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";

import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { useHost } from "../../context";
import { useSkice } from "../skica/use-skice";
import { useHomeClock } from "./clock";
import { CodeForm } from "./CodeForm";
import { Desk } from "./lazy-desk";
import { ListSkeleton } from "../../states/ListSkeleton";
import styles from "./Home.module.css";
import { homeText as t } from "./messages.hr";
import { mergeEnrollments, readEnrollments, type EnrollmentsCall } from "../courses/enrollments";
import { readHomeExtras, serverHistory } from "../courses/read";
import { coursesWithoutTask, flatRows, nextStep, withRevisions, type Extras, type ReturnedWork } from "./model";
import { readReturns } from "./next-read";


function Empty() {
  return (
    <div className={`${styles.card} ${styles.center}`}>
      <h2>{t.emptyHeading}</h2>
      <p className={styles.note}>{t.emptyBody}</p>
      <h3>{t.emptyCode}</h3>
      <CodeForm />
      <h3>{t.emptyNext}</h3>
      <div className={styles.steps}>
        {t.steps.map((step) => (
          <div key={step.title} className={styles.step}><h3>{step.title}</h3><span className={styles.meta}>{step.body}</span></div>
        ))}
      </div>
    </div>
  );
}

/**
 * P-12: every course without a task, each with its message. Daniel 6. 12.: no code card on this
 * page; a new course is enrolled at /upis and on Kolegiji.
 */
function CoursesWithoutTask({ courses }: { courses: readonly MyCourse[] }) {
  const { base } = useHost();
  return (
    <>
      {courses.length > 1 ? <h2 className={styles.hidden}>{t.coursesWithoutTask}</h2> : null}
      {courses.map((course) => (
        <div className={styles.course} key={course.id}>
          <span className={styles.eyebrow}>{t.courseLabel}</span>
          <h2>{course.name}</h2>
          <p className={styles.note}>{t.noTask}</p>
          <a className={styles.openCourse} href={appHref(base, `/student/moji-kolegiji/${encodeURIComponent(course.id)}`)}>
            {t.openCourse}<span className={styles.hidden}> {course.name}</span>
          </a>
        </div>
      ))}
    </>
  );
}

/**
 * E-2 "Početna" (WEB-2102, S-02): "Moji zadaci" (TaskDesk.tsx) over student.assignments.get and student.assignment-work.get. A state
 * the work-state read did not give is not guessed: those rows say the state is not known
 * (DIZ-ZADACI-STATUS), are never late, and a notice above the list reads again. The error
 * state asks again with a real re-read.
 */
export function HomePage() {
  const { base } = useHost();
  const now = useHomeClock();
  const [read, setRead] = useState<WorksRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const skice = useSkice();
  useEffect(() => {
    let live = true;
    setRead(null);
    void (async () => {
      const result = await readMyWorks(withMentoredAssignments(createApi()));
      if (!live) return;
      if (result.kind !== "ready") return setRead(result);
      // Only the no-task view needs courses missing from the assignments response.
      if (result.courses.some(course => course.assignments.length > 0)) return setRead(result);
      const enrollments = await readEnrollments(() => createApi());
      if (!live) return;
      // Preserve known courses, but never infer zero courses from a failed enrollment read.
      setRead(enrollments === null && result.courses.length === 0
        ? { kind: "unavailable" }
        : { ...result, courses: mergeEnrollments(result.courses, enrollments) });
    })();
    return () => {
      live = false;
    };
  }, [attempt]);
  // Undefined is pending. A settled failure stays null so it cannot hide the next action forever.
  const [extras, setExtras] = useState<Extras>(undefined);
  useEffect(() => {
    setExtras(undefined);
    if (read === null || read.kind !== "ready") return;
    let live = true;
    const call = createApi();
    void readHomeExtras(call, serverHistory, read.courses, read.states)
      .then((result) => { if (live) setExtras(result); }).catch(() => { if (live) setExtras(null); });
    return () => { live = false; };
  }, [read]);

  // IDE-T8: the words, the last writing and the comments. The page does not wait for them; without them it says only the state.
  const [progress, setProgress] = useState<WorksProgress | null>(null);
  useEffect(() => {
    setProgress(null);
    if (read === null || read.kind !== "ready") return;
    let live = true;
    void readWorksProgress().then((result) => { if (live) setProgress(result); });
    return () => { live = false; };
  }, [read]);

  // IDE-F3-WEB-POCETNA-SLJEDECE: the returns decide which task the page opens on, so it waits for them to settle.
  const [returns, setReturns] = useState<ReadonlyMap<string, ReturnedWork> | null>(null);
  const [returnsRead, setReturnsRead] = useState(false);
  useEffect(() => {
    setReturns(null);
    setReturnsRead(false);
    if (read === null || read.kind !== "ready") return;
    let live = true;
    void readReturns().then((result) => { if (live) setReturns(result); }).catch(() => undefined).finally(() => { if (live) setReturnsRead(true); });
    return () => { live = false; };
  }, [read]);

  const ready = read !== null && read.kind === "ready" ? read : null;
  const rows = useMemo(() => (ready === null ? [] : withRevisions(flatRows(ready.courses, ready.states, extras, progress), returns)), [ready, extras, progress, returns]);
  // A submitted row with a return needs its submission time before we can say all work is done.
  const checking = !returnsRead || (extras === undefined && rows.some((row) => row.kind === "predano" && returns?.has(row.id.toLowerCase())));

  let instead;
  if (read === null || now === null) instead = <ListSkeleton label={t.loading} />;
  else if (read.kind === "signedOut") {
    instead = (
      <div className={`${styles.card} ${styles.center}`}>
        <p role="status">{t.signedOut}</p>
        <p><a className="btn" href={signInHref(appHref(base, "/student/moji-zadaci"))}>{t.signIn}</a></p>
      </div>
    );
  } else if (read.kind === "denied") return <StudentDenied base={base} />;
  else if (read.kind === "unavailable") {
    // DIZ S-02 (Z4, K3): the alert frame with "Pokušaj ponovno" as the link under it.
    instead = <LoadAlert title={t.errorHeading} body={t.errorBody} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  } else if (read.courses.length === 0) instead = <Empty />;
  else if (rows.length === 0) instead = <CoursesWithoutTask courses={coursesWithoutTask(read.courses)} />;
  return (
    <Desk rows={rows} now={now} base={base} skice={skice} instead={instead} checking={checking} canStart={read?.kind !== "signedOut"}
      step={checking || now === null ? null : nextStep({ rows, now, returns })}
      onRetryStates={rows.length > 0 && ready?.states === null ? () => setAttempt((n) => n + 1) : undefined} />
  );
}

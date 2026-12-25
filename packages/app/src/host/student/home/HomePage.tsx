"use client";

import { useEffect, useState } from "react";
import { LinkArrow } from "@ductura/ui";


import { appHref } from "../../../../../../src/components/index.ts";
import type { MyCourse } from "../read/assignments.ts";
import { readWorkWords, type WorkWords } from "../read/progress";
import { readMyWorks, type WorksRead } from "../read/works.ts";
import { createApi, signInHref } from "../../../../../../src/client/api.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";

import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { useHost } from "../../context";
import { SkicaHome } from "../skica/SkicaHome";
import { useHomeClock } from "./clock";
import { CodeForm } from "./CodeForm";
import { protoDateTime, todayLine } from "./format";
import { useStoredChoice } from "./stored";
import { TasksDesk, TasksSkeleton } from "./TasksDesk";
import { SemesterLoad } from "./SemesterLoad";
import styles from "./Home.module.css";
import { homeText as t } from "./messages.hr";
import { mergeEnrollments, readEnrollments, type EnrollmentsCall } from "../courses/enrollments";
import { readHomeExtras, serverHistory } from "../courses/read";
import { coursesWithoutTask, flatRows, nextStep, withRevisions, ORDERS, type Extras, type NextStep, type Order, type ReturnedWork, type UnreadNotice } from "./model";
import { readReturns, readUnread } from "./next-read";


/** DIZ-ZADACI-SREDINA (Daniel 13. 12.): one title, today's date under it. */
function Hero({ now }: { now: number | null }) {
  return (
    <div className={styles.hero}>
      <h1>{t.heading}</h1>
      {now === null ? null : <p className={styles.today}>{todayLine(now)}</p>}
    </div>
  );
}

/**
 * IDE-F3-WEB-POCETNA-SLJEDECE (idea 19): the one main action, "što mi je sljedeće". Only the logic is wired
 * here; the look is Design Studio's.
 */
function Next({ step }: { step: NextStep }) {
  const { base } = useHost();
  const due = step.reason === "dorada" && step.dueAt ? protoDateTime(step.dueAt) : "";
  return (
    <section className={styles.next} aria-labelledby="home-next" data-next-step={step.reason}>
      <div className={styles.nextText}>
        <h2 id="home-next">{t.next.heading}</h2>
        {step.row && <strong>{step.row.title}</strong>}
        <p className={styles.note}>{t.next.reasons[step.reason]}</p>
        {due && <p className={styles.note}>{t.revisionDue.replace("{due}", due)}</p>}
      </div>
      {step.route === null || step.label === null ? null : (
        <a className="btn" href={appHref(base, step.route)} aria-label={t.next.linkName(step.label, step.row === null ? null : step.row.title)}>{step.label}<LinkArrow /></a>
      )}
    </section>
  );
}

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
 * E-2 "Početna" (WEB-2102, S-02): the flat "Moji zadaci" with the work to continue on top, and
 * under it the code card, over student.assignments.get and student.assignment-work.get. A state
 * the work-state read did not give is not guessed: those rows say the state is not known
 * (DIZ-ZADACI-STATUS), are never late, and a notice above the list reads again. The error
 * state asks again with a real re-read.
 */
export function HomePage() {
  const { base } = useHost();
  const now = useHomeClock();
  const [read, setRead] = useState<WorksRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Daniel 4. 12. (4): the chosen order is remembered in this browser.
  const [order, setOrder] = useStoredChoice<Order>("order", "rok", ORDERS);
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

  // IDE-T8: the words of the started works. The list does not wait for them; without them the row says only its state.
  const [words, setWords] = useState<WorkWords | null>(null);
  useEffect(() => {
    setWords(null);
    if (read === null || read.kind !== "ready") return;
    let live = true;
    void readWorkWords().then((result) => { if (live) setWords(result); });
    return () => { live = false; };
  }, [read]);

  // IDE-F3-WEB-POCETNA-SLJEDECE: the returns and the bell, read once the works are; either failing stays null.
  const [returns, setReturns] = useState<ReadonlyMap<string, ReturnedWork> | null>(null);
  const [unread, setUnread] = useState<UnreadNotice[] | null>(null);
  // The section waits for both reads to settle, so its one action does not jump once they arrive.
  const [sideReads, setSideReads] = useState(0);
  useEffect(() => {
    setReturns(null);
    setUnread(null);
    setSideReads(0);
    if (read === null || read.kind !== "ready") return;
    let live = true;
    const settled = () => { if (live) setSideReads((n) => n + 1); };
    void readReturns().then((result) => { if (live) setReturns(result); }).catch(() => undefined).finally(settled);
    void readUnread(Date.now()).then((result) => { if (live) setUnread(result); }).catch(() => undefined).finally(settled);
    return () => { live = false; };
  }, [read]);

  let body;
  if (read === null || now === null) {
    body = (
      <TasksSkeleton label={t.loading} />
    );
  }
  else if (read.kind === "signedOut") {
    body = (
      <div className={`${styles.card} ${styles.center}`}>
        <p role="status">{t.signedOut}</p>
        <p><a className="btn" href={signInHref(appHref(base, "/student/moji-zadaci"))}>{t.signIn}</a></p>
      </div>
    );
  } else if (read.kind === "denied") body = <StudentDenied base={base} />;
  else if (read.kind === "unavailable") {
    // DIZ S-02 (Z4, K3): the alert frame with "Pokušaj ponovno" as the link under it.
    body = <LoadAlert title={t.errorHeading} body={t.errorBody} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  } else if (read.courses.length === 0) body = <Empty />;
  else {
    const rows = withRevisions(flatRows(read.courses, read.states, extras, words), returns);
    // A submitted row with a return needs its submission time before we can say all work is done.
    const checkingReturns = sideReads < 2 || (extras === undefined &&
      rows.some(row => row.kind === "predano" && returns?.has(row.id.toLowerCase())));
    const step = checkingReturns ? null : nextStep({ rows, now, returns, unread });
    body = rows.length === 0 ? <CoursesWithoutTask courses={coursesWithoutTask(read.courses)} /> : (
      <>
      <TasksDesk checkingReturns={checkingReturns} rows={rows} now={now} base={base} order={order} onOrder={setOrder}
        suggestion={step && { step, content: <Next step={step} /> }}
        onRetryStates={read.states === null ? () => setAttempt((n) => n + 1) : undefined} />
      {/* STU-OPTERECENJE-WEB: its own region after the task list, from every row (not the search or the filter). */}
      <SemesterLoad rows={rows} now={now} />
      </>
    );
  }
  return (
    <div className={styles.wrap}>
      <Hero now={now} />
      <SkicaHome />
      {body}
    </div>
  );
}


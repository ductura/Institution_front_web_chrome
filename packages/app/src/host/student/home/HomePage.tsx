"use client";

import { Button } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { MyCourse } from "../read/assignments.ts";
import { createApi, signInHref } from "../../../../../../src/client/api.ts";

import { nextPath, type Base } from "../../../bases";
import { useLocale } from "../../../i18n";
import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { useHost } from "../../context";
import { CodeCard, CodeForm } from "./CodeForm";
import { DeadlinesExport } from "./DeadlinesExport";
import { TasksDesk } from "./TasksDesk";
import { protoDateTime, protoToday } from "./format";
import { readHomeAssignments, type HomeAssignmentsRead } from "./read";
import styles from "./Home.module.css";
import { homeText as t } from "./messages.hr";
import { readHomeExtras, serverHistory } from "../courses/read";
import { continueRow, coursesWithoutTask, flatRows, rowRoute, type Extras, type Order, type RowKind } from "./model";

const dueText = protoDateTime;
const CLOCK_REFRESH_MS = 30_000;

function useHomeClock(): number | null {
  // Leave the date unset during server rendering and the first browser render.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const refreshVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    const timer = window.setInterval(refreshVisible, CLOCK_REFRESH_MS);
    document.addEventListener("visibilitychange", refreshVisible);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return now;
}

function Hero({ now }: { now: number | null }) {
  const today = now === null ? "" : protoToday(new Date(now));
  return (
    <div className={styles.hero}>
      <span className={styles.meta}>{today}</span>
      <h1>{t.heading} <em>{t.headingEm}</em></h1>
      <p className={styles.lede}>{t.lede}</p>
    </div>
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

/** P-12: every course without a task, each with its message, then the one code card. */
function CoursesWithoutTask({ courses }: { courses: readonly MyCourse[] }) {
  return (
    <>
      {courses.length > 1 ? <h2 className={styles.hidden}>{t.coursesWithoutTask}</h2> : null}
      {courses.map((course) => (
        <div className={styles.course} key={course.id}>
          <span className={styles.eyebrow}>{t.courseLabel}</span>
          <h2>{course.name}</h2>
          <p className={styles.note}>{t.noTask}</p>
        </div>
      ))}
      <CodeCard />
    </>
  );
}

/**
 * E-2 "Početna" (WEB-2102, S-02): "nastavak rada", the flat "Moji zadaci" and the
 * code card, over the owner list and the separate mentoring source. A mentor's
 * work without a proven state still has its ordinary task or notice link.
 * The error state asks again with a real re-read.
 */
export function HomePage() {
  const { base } = useHost();
  const router = useRouter();
  const { homeAssignments } = useLocale().app;
  const now = useHomeClock();
  const [read, setRead] = useState<HomeAssignmentsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [order, setOrder] = useState<Order>("rok");
  useEffect(() => {
    let live = true;
    setRead(null);
    void readHomeAssignments(createApi()).then((result) => {
      if (live) setRead(result);
    });
    return () => {
      live = false;
    };
  }, [attempt]);
  const [extras, setExtras] = useState<Extras>(null);
  useEffect(() => {
    setExtras(null);
    if (read === null || read.kind !== "ready") return;
    let live = true;
    const call = createApi();
    void readHomeExtras(call as unknown as Parameters<typeof readHomeExtras>[0], serverHistory, read.courses as unknown as Parameters<typeof readHomeExtras>[2], read.states)
      .then((result) => { if (live) setExtras(result); }).catch(() => undefined);
    return () => { live = false; };
  }, [read]);
  const go = (route: string) => router.push(nextPath(base, route));

  let body;
  if (read === null || now === null) {
    body = (
      <div className={styles.course} aria-busy="true" role="status">
        <span className={styles.hidden}>{t.loading}</span>
        <div className={styles.skel} data-w="40" />
        <div className={styles.item}><div className={styles.skel} data-w="80" /><div className={styles.skel} data-w="60" /></div>
        <div className={styles.item}><div className={styles.skel} data-w="80" /><div className={styles.skel} data-w="40" /></div>
      </div>
    );
  }
  else if (read.kind === "signedOut") {
    body = (
      <div className={`${styles.card} ${styles.center}`}>
        <p role="status">{t.signedOut}</p>
        <p><a className="btn" href={signInHref(appHref(base, "/zadaci"))}>{t.signIn}</a></p>
      </div>
    );
  } else if (read.kind === "denied") body = <StudentDenied base={base} />;
  else if (read.kind === "unavailable") {
    // DIZ S-02 (Z4, K3): the alert frame with "Pokušaj ponovno" as the link under it.
    body = <LoadAlert title={t.errorHeading} body={t.errorBody} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  } else if (read.courses.length === 0) body = <Empty />;
  else {
    const rows = flatRows(read.courses, read.states, extras, read.ownerByAssignment);
    const current = continueRow(rows);
    body = rows.length === 0 ? <CoursesWithoutTask courses={coursesWithoutTask(read.courses)} /> : (
      <>
        {current === null ? null : (
          <section className={styles.continue} aria-labelledby="po-n">
            <span className={styles.eyebrow}><span>{current.typeLabel}</span><span>{current.course}</span></span>
            <b id="po-n">{current.title}</b>
            <span className={`${styles.meta} ${styles.parts}`}><span>{current.ownerWorkState === "returned" ? homeAssignments.returned : t.continueMeta}</span>{dueText(current.dueAt) === "" ? null : <span>{t.due.replace("{due}", dueText(current.dueAt))}</span>}</span>
            <Button aria-label={t.openFor.replace("{action}", t.openWork).replace("{title}", current.title)}
              onClick={() => go(rowRoute(current))}>{t.openWork}</Button>
          </section>
        )}
        <TasksDesk rows={rows} now={now} base={base} order={order} onOrder={setOrder}>
          <DeadlinesExport rows={rows} />
        </TasksDesk>
        <CodeCard />
      </>
    );
  }
  return (
    <div className={styles.wrap}>
      <Hero now={now} />
      {body}
    </div>
  );
}

export type { RowKind };

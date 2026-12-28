"use client";

// STE-KOL-1: who holds the course and where a consultation is asked for. A consultation slot belongs to a work
// (work.consultation-slot*), so "Rezerviraj" opens the slots of the student's own work of this course. The slots
// themselves are the editor's ConsultSlots, loaded only when opened.
import { Dialog } from "@ductura/ui";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { pageSlotsCall } from "../../../../../../src/client/consultation-slots";
import { LoadAlert } from "../../states/States";
import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import type { CourseAssignment } from "./courseRead";
import { coursePageText as t, coursesText } from "./messages.hr";
import styles from "./CourseSections.module.css";

const ConsultSlots = lazy(() => import("../../editor/work/consult/ConsultSlots").then((m) => ({ default: m.ConsultSlots })));

type CourseWork = { readonly workId: string; readonly title: string; readonly submitted: boolean };
type Works = { kind: "loading" } | { kind: "ready"; works: readonly CourseWork[] } | { kind: "unavailable" | "signedOut" };

/** The student's started works among this course's assignments. */
function useCourseWorks(assignments: readonly CourseAssignment[]): [Works, () => void] {
  const [read, setRead] = useState<Works>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead({ kind: "loading" });
    const titles = new Map(assignments.map((a) => [a.assignmentId, a]));
    void (async () => {
      try {
        const r = await createApi()("student-work.works.get", { params: undefined, query: undefined, body: undefined });
        if (!live) return;
        if (!r.ok) { setRead({ kind: r.status === 401 ? "signedOut" : "unavailable" }); return; }
        setRead({ kind: "ready", works: r.body.works.flatMap((w) => {
          const task = titles.get(w.assignmentId);
          return task === undefined ? [] : [{ workId: w.workId, title: task.title, submitted: task.workState === "submitted" }];
        }) });
      } catch {
        if (live) setRead({ kind: "unavailable" });
      }
    })();
    return () => { live = false; };
  }, [assignments, attempt]);
  return [read, useCallback(() => setAttempt((n) => n + 1), [])];
}

export function CourseMentors({ holder, assignments }: { holder: string | null; assignments: readonly CourseAssignment[] }) {
  const [read, retry] = useCourseWorks(assignments);
  const [open, setOpen] = useState<CourseWork | null>(null);
  return (
    <section className={styles.section} aria-labelledby="kolegij-nastavnici">
      <div className={styles.head}><h2 tabIndex={-1} id="kolegij-nastavnici">{t.teachers}</h2></div>
      {holder === null ? <p className={look.quiet}>{t.teachersNoHolder}</p> : <p><b>{holder}</b> <span className={look.quiet}>{t.holder}</span></p>}
      {read.kind === "loading" ? <p role="status" className={look.quiet}>{t.teachersLoading}</p> : null}
      {read.kind === "signedOut" ? <p role="status">{coursesText.signedOut}</p> : null}
      {read.kind === "unavailable" ? <LoadAlert body={t.teachersError} retry={{ label: coursesText.retry, onRetry: retry }} /> : null}
      {read.kind !== "ready" ? null : read.works.length === 0 ? <p className={look.quiet} role="status">{t.teachersEmpty}</p> : (
        <ul className={styles.consults}>
          {read.works.map((work) => {
            const action = work.submitted ? t.slots : t.book;
            return (
              <li key={work.workId}>
                <span>{work.title}</span>
                <button type="button" aria-label={t.bookNamed.replace("{action}", action).replace("{title}", work.title)} onClick={() => setOpen(work)}>{action}{ICONS.arrow}</button>
              </li>
            );
          })}
        </ul>
      )}
      {open === null ? null : (
        <Dialog sheet open title={t.consultTitle.replace("{title}", open.title)} onClose={() => setOpen(null)}>
          <Suspense fallback={<p role="status">{t.consultLoading}</p>}>
            <ConsultSlots documentId={open.workId} role="student" call={pageSlotsCall} readOnly={open.submitted} />
          </Suspense>
        </Dialog>
      )}
    </section>
  );
}

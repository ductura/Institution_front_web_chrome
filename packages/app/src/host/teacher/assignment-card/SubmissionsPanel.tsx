"use client";

import { useEffect, useState } from "react";
import { createApi } from "../../../../../../src/client/api";
import type { TeachingTeamView } from "../../../../../../src/client/teaching-team";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { aggregatePath } from "../course-aggregate/model";
import { ProgressBar, useCourseProgress } from "./CourseProgress";
import { useIdlePrefetch } from "../shell/useIdlePrefetch";
import { reviewQueue } from "./dashboard-queue";
import { useReviewLedger } from "./review-ledger";
import { courseOverviewPath, taskPaths } from "./model";
import { assignmentCardMessages as t } from "./messages.hr";
import ui from "./TeacherDashboard.module.css";
import styles from "./AssignmentCards.module.css";
import panel from "./SubmissionsPanel.module.css";

export function SubmissionsPanel({ course, team, requests, onRequests }: {
  course: TeacherCourse; team: TeachingTeamView | null; requests: number | undefined; onRequests: () => void;
}) {
  const { base } = useHost();
  const ledger = useReviewLedger();
  const progress = useCourseProgress(course);
  const [queue, setQueue] = useState<Awaited<ReturnType<typeof reviewQueue>>>();
  const holder = team?.role === "holder";
  const tasks = course.assignments;
  useEffect(() => {
    let live = true;
    setQueue(undefined);
    if (!team || !tasks.length) return;
    const call = createApi();
    void reviewQueue([course], Date.now(), call, ledger, () => live).then(result => {
      if (live) setQueue(result);
    });
    return () => { live = false; };
  }, [course, tasks, team, holder, ledger]);
  const first = queue?.rows[0];
  const count = queue && !queue.incomplete && queue.rows.every(r => r.count !== null)
    ? queue.rows.reduce((n, r) => n + (r.count ?? 0), 0) : null;
  const name = holder && first ? team.students.find(s => s.id === first.student)?.name : null;
  const overview = appHref(base, courseOverviewPath(course.id));
  const pending = first ? appHref(base, taskPaths(first.assignmentId).fastPath) + "&student=" + encodeURIComponent(first.student) : overview;
  useIdlePrefetch(first ? pending : undefined);
  return <div className={panel.panel}>
    <div className={styles.between}>
      <h2>Predaje</h2>
      <a aria-label="Stanje kolegija" href={appHref(base, aggregatePath(course.id))}>Stanje <span aria-hidden="true">→</span></a>
    </div>
    <div className={ui.meter}><ProgressBar view={progress} /></div>
    {tasks.length > 0 && <a className={styles.entry} href={pending}>
      <span>Za pregled{count !== null && <> <b>{count}</b></>}
        {first && <small>{name ? "Sljedeći rad: " + name : first.title}</small>}
      </span>
    </a>}
    <a className={styles.entry} href={overview} aria-label={"Sve predaje, " + t.overview}>Sve predaje</a>
    {holder && tasks.length > 0 && <button className={panel.requests} type="button" aria-haspopup="dialog" onClick={onRequests}>
      <span>Zahtjevi studenata</span>{requests !== undefined && <b>{requests}</b>}<span aria-hidden="true">→</span>
    </button>}
  </div>;
}

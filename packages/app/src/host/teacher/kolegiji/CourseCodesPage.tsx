"use client";

import { RowAction } from "@ductura/ui";

import step from "../n04/FirstStep.module.css";

import { useEffect, useState } from "react";

import { appHref } from "../../../../../../src/components/shell/nav";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import { codeStateOf, type CodeState } from "../assignment-card/code-state";
import { assignmentCardMessages as card } from "../assignment-card/messages.hr";
import type { readTeam } from "../teaching-team/team-read";
import { roleOf, type CardRole } from "../assignment-card/model";
import { codeFieldText, issueCodeHref } from "./model";
import { courseCodesMessages as t } from "./messages.hr";
import styles from "./CourseCodes.module.css";

type Answer = Parameters<typeof codeStateOf>[0];
export type TeamAnswer = Awaited<ReturnType<typeof readTeam>>;

/** What the page reads about one course, besides the list: both routes are the ones N-01 already asks. */
export interface CourseCodesPorts {
  /** teacher.courses.{id}.team.view: the caller's role on the course. */
  readTeam(courseId: string): Promise<TeamAnswer>;
  /** institution.enrollment-code-state.get: only asked of the holder. */
  readCodeState(courseId: string): Promise<Answer>;
}

function CourseRow({ course, ports }: { course: TeacherCourse; ports: CourseCodesPorts }) {
  const { base } = useHost();
  const [role, setRole] = useState<CardRole>("unknown");
  const [state, setState] = useState<CodeState | null>(null);
  useEffect(() => {
    let live = true;
    void ports.readTeam(course.id).then(async (answer) => {
      const next = roleOf(answer.kind === "ready" ? answer.view : null);
      if (!live) return;
      setRole(next);
      if (next !== "holder") return;
      const code = await ports.readCodeState(course.id).catch((): Answer => ({ ok: false, status: 0, code: "unexpected" }));
      if (live) setState(codeStateOf(code, Date.now()));
    }).catch(() => undefined);
    return () => { live = false; };
  }, [course.id, ports]);
  const id = `kodovi-${course.id}`;
  const roleText = role === "holder" ? card.roleHolder : role === "collaborator" ? card.roleCollaborator : t.roleUnknown;
  return (
    <li className={styles.row} data-testid="kolegij-kod" aria-labelledby={id}>
      <div className={styles.identity}>
        <h2 id={id}>{course.name}</h2>
        <p><span>{course.academicYear}</span><span>{roleText}</span></p>
      </div>
      <div className={styles.state}>
        <span>{card.codeField}</span>
        <strong data-valid={state?.kind === "valid" || undefined} data-testid="kolegij-kod-stanje">{codeFieldText(role, state)}</strong>
      </div>
      <div className={styles.actions}>
        <RowAction href={appHref(base, `/nastavnik/moji-kolegiji/${encodeURIComponent(course.id)}/popis-studenata`)}
          label={`${t.students}: ${course.name}`}>{t.students}</RowAction>
        {role === "holder"
          ? <RowAction href={appHref(base, issueCodeHref(course))} label={`${t.issueCode}: ${course.name}`}>{t.issueCode}</RowAction>
          : null}
      </div>
    </li>
  );
}

/** The list of the teacher's courses with the state of each code; a course the server did not return is never shown. */
export default function CourseCodesPage({ courses, ports }: { courses: readonly TeacherCourse[]; ports: CourseCodesPorts }) {
  const { base } = useHost();
  if (courses.length === 0) {
    return (
      <section className={step.start} data-testid="kolegiji-prazno">
        <h2>{t.empty}</h2>
        <p className="note">{t.emptyLead}</p>
        <a className="btn" href={appHref(base, "/nastavnik/moji-kolegiji")}>{t.toCourses}</a>
      </section>
    );
  }
  return <ul aria-label={t.listLabel} className={styles.list} role="list">{courses.map((course) => <CourseRow key={course.id} course={course} ports={ports} />)}</ul>;
}

"use client";

// WEB-2145: the tasks of one N-01 course card with their facts, and the banner of an interrupted publish.
// Layout only: the classes are those of the course card (assignment-card) and @ductura/ui components.
import { LinkArrow, Skeleton, TaskCardList } from "@ductura/ui";
import { useContext, useEffect, useState } from "react";

import { createApi, goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import cardStyles from "../assignment-card/AssignmentCards.module.css";
import desk from "../../student/home/TasksDesk.module.css";
import { AssignmentTaskCard } from "../assignment-card/AssignmentCards";
import { RequestCountContext } from "../assignment-card/CourseProgress";
import { usePractice } from "../assignment-card/practice";
import { LateException, type LateResult } from "./LateException";
import { offersLate } from "./late-exception";
import { assignmentFactsMessages as text } from "./messages.hr";
import { codeTestsText } from "../code-tests/messages.hr";
import { factsOf, type AssignmentReads } from "./model";
import { readCourseFacts, type CourseFactsRead } from "./read";
import { AssignmentRhythm } from "../input-rhythm/mounts";
import { teacherTeamText } from "../work-team/messages.hr";
import { teacherPeerReviewText } from "../peer-review/messages.hr";

/** The facts of one course, read once per visit and per "Pokušaj ponovno". */
function useCourseFacts(course: TeacherCourse): [CourseFactsRead | null, () => void, () => void] {
  const { base } = useHost();
  const [read, setRead] = useState<CourseFactsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void readCourseFacts(createApi(), course.id, course.assignments).then((answer) => {
      if (!live) return;
      if (answer.kind === "signedOut") goToSignIn(appHref(base, "/nastavnik/moji-kolegiji"));
      setRead(answer);
    });
    return () => {
      live = false;
    };
    // The course id and its assignments are what is read; `attempt` asks again.
  }, [base, course.id, course.assignments, attempt]);
  // `retry` shows the loading state again; `reload` reads again and keeps what is on screen until the answer.
  return [read, () => { setRead(null); setAttempt((n) => n + 1); }, () => setAttempt((n) => n + 1)];
}

function Facts({ reads, assignmentId, assignmentTitle, onResult }: { reads: AssignmentReads; assignmentId: string; assignmentTitle: string; onResult: (result: LateResult) => void }) {
  const { base } = useHost();
  const facts = factsOf(reads, Date.now());
  if (facts.opened === null) return <p className="note">{text.noStudents}</p>;
  return (
    <>
      <div className={cardStyles.factsRow}>
      <p className="note">{facts.opened}</p>
      <p className="note">{facts.sum}</p>
      {reads.openRequests === undefined ? null : reads.openRequests === null ? (
        <p className="note" data-testid="open-requests">{text.requests.unavailable}</p>
      ) : (
        <p className="note" data-testid="open-requests">
          {text.requests.open(reads.openRequests)}
          {reads.openRequests > 0 ? <> <a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/produljenje`)} aria-label={text.requests.linkOf(assignmentTitle)}>{text.requests.link}<LinkArrow /></a></> : null}
        </p>
      )}
      </div>
      {facts.rows.map((row) => (
        <div key={row.studentId} className={cardStyles.subRow}>
          <span className={cardStyles.who}>{row.name}</span>
          <span className={cardStyles.factsLine}>{row.line}</span>
          {row.kind === "notOpened" ? <span className="meta">{text.notStarted}</span>
            : row.documentId !== null ? (
              <a className={desk.open} href={appHref(base, `/nastavnik/rad/${encodeURIComponent(row.documentId)}`)}
                aria-label={`${text.openWork}: ${row.name}`}>{text.openWork}<LinkArrow /></a>
            ) : null}
          {offersLate(row, reads) ? <LateException assignmentId={assignmentId} studentId={row.studentId} name={row.name} onResult={onResult} /> : null}
        </div>
      ))}
    </>
  );
}

/** The tasks of one course card (N-01 korak A i B): title, deadline, facts and a row per student. */
export function CourseTasks({ course }: { course: TeacherCourse }) {
  const [read, retry, reload] = useCourseFacts(course);
  const report = useContext(RequestCountContext);
  useEffect(() => {
    if (!report) return;
    if (read?.kind !== "ready") return report(undefined);
    let count = 0;
    for (const task of course.assignments) {
      const n = read.reads.get(task.id)?.openRequests;
      if (n == null) return report(undefined);
      count += n;
    }
    report(count);
  }, [course, read, report]);
  const [late, setLate] = useState<LateResult | null>(null);
  const { base } = useHost();
  const practice = usePractice(course.assignments);
  return (
    <>
      {late ? (
        <p className="note" role={late.tone === "alert" ? "alert" : "status"}>
          {late.text}{late.assignmentId ? <> <a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(late.assignmentId)}/produljenje`)}>{text.late.list}<LinkArrow /></a></> : null}
        </p>
      ) : null}
      <TaskCardList>
      {course.assignments.map((assignment) => (
        <AssignmentTaskCard key={assignment.id} course={course} assignment={assignment} practice={practice.get(assignment.id)}>
          {read === null || read.kind === "signedOut" ? (
            <div><p className="meta">{text.loading}</p><Skeleton label={text.loading} lines={2} /></div>
          ) : read.kind === "unavailable" ? (
            <div>
              <p role="alert" className="note">{text.unavailable}</p>
              <div className={cardStyles.taskLinks}><button type="button" className={desk.open} onClick={retry}>{text.retry}</button></div>
            </div>
          ) : read.reads.get(assignment.id) ? <Facts reads={read.reads.get(assignment.id) as AssignmentReads} assignmentId={assignment.id} assignmentTitle={assignment.title} onResult={(result) => { setLate(result); reload(); }} /> : null}
          {/* WEB-V19-GRUPA: the way into the teams of this task. */}
          <div className={cardStyles.taskLinks}><a className={desk.open} href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignment.id)}/timovi`)} data-testid="work-teams-link"
            aria-label={`${teacherTeamText.title}: ${assignment.title}`}>{teacherTeamText.title}<LinkArrow /></a>
          {/* WEB-V19-RECENZIJA-NASTAVNIK: the way into the peer-review round of this task. */}
          <a className={desk.open} href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignment.id)}/recenzija`)} data-testid="peer-review-link"
            aria-label={`${teacherPeerReviewText.link}: ${assignment.title}`}>{teacherPeerReviewText.link}<LinkArrow /></a>
          {/* WEB-DIZ-B-V21: the way into the code tests of this task. */}
          <a className={desk.open} href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignment.id)}/testovi`)} data-testid="code-tests-link"
            aria-label={`${codeTestsText.link}: ${assignment.title}`}>{codeTestsText.link}<LinkArrow /></a></div>
          <AssignmentRhythm courseId={course.id} assignmentId={assignment.id} title={assignment.title} />
        </AssignmentTaskCard>
      ))}
      </TaskCardList>
    </>
  );
}

export { InterruptedPublish } from "./InterruptedPublish";

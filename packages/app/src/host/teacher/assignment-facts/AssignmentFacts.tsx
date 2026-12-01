"use client";

// WEB-2145: the tasks of one N-01 course card with their facts, and the banner of an interrupted publish.
// Layout only: the classes are those of the course card (assignment-card) and @ductura/ui components.
import { PracticeBadge, Skeleton } from "@ductura/ui";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import { createApi, goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { readTeacherCourses, type TeacherAssignment, type TeacherCourse, type TeacherCoursesCall } from "../../../../../../src/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import cardStyles from "../assignment-card/AssignmentCards.module.css";
import { assignmentCardMessages as card } from "../assignment-card/messages.hr";
import { dueText } from "../assignment-card/model";
import { TaskActions } from "../assignment-card/AssignmentCards";
import { usePractice } from "../assignment-card/practice";
import { TeacherToastRegion, useTeacherToasts } from "../toast";
import { publishHr } from "../publish/messages.hr";
import { takePublished } from "../publish/published-handoff";
import { LateException, type LateResult } from "./LateException";
import { offersLate } from "./late-exception";
import { assignmentFactsMessages as text } from "./messages.hr";
import { codeTestsText } from "../code-tests/messages.hr";
import { factsOf, interruptedOf, publishedIn, type AssignmentReads } from "./model";
import { readCourseFacts, type CourseFactsRead } from "./read";
import { forgetPublishAttempt, recoverPublishKey } from "./publish-recovery";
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
      if (answer.kind === "signedOut") goToSignIn(appHref(base, "/nastavnik"));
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

function Facts({ reads, assignmentId, onResult }: { reads: AssignmentReads; assignmentId: string; onResult: (result: LateResult) => void }) {
  const { base } = useHost();
  const facts = factsOf(reads, Date.now());
  if (facts.opened === null) return <p className="note">{text.noStudents}</p>;
  return (
    <>
      <p className="note">{facts.opened}</p>
      <p className="note">{facts.sum}</p>
      {facts.rows.map((row) => (
        <div key={row.studentId} className={cardStyles.subRow}>
          <span className={cardStyles.who}>{row.name}</span>
          <span className={cardStyles.factsLine}>{row.line}</span>
          {row.kind === "notOpened" ? <span className="meta">{text.notStarted}</span>
            : row.documentId !== null ? (
              <a className="btn secondary small" href={appHref(base, `/nastavnik/rad/${encodeURIComponent(row.documentId)}`)}
                aria-label={`${text.openWork}: ${row.name}`}>{text.openWork}</a>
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
  const [late, setLate] = useState<LateResult | null>(null);
  const { base } = useHost();
  const practice = usePractice(course.assignments);
  return (
    <>
      {late ? (
        <p className="note" role={late.tone === "alert" ? "alert" : "status"}>
          {late.text}{late.assignmentId ? <> <a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(late.assignmentId)}/produljenje`)}>{text.late.list}</a></> : null}
        </p>
      ) : null}
      {course.assignments.map((assignment) => (
        <div key={assignment.id} className={cardStyles.task}>
          <h3>{assignment.title}</h3>
          <p className="meta">{card.due} {dueText(assignment.dueAt)}{Date.parse(assignment.dueAt) < Date.now() ? `, ${text.deadlinePassed}` : ""}{" "}
            <PracticeBadge practice={practice.get(assignment.id)} /></p>
          {read === null || read.kind === "signedOut" ? (
            <div><p className="meta">{text.loading}</p><Skeleton label={text.loading} lines={2} /></div>
          ) : read.kind === "unavailable" ? (
            <div>
              <p role="alert" className="note">{text.unavailable}</p>
              <div className="acts"><button type="button" className="btn secondary small" onClick={retry}>{text.retry}</button></div>
            </div>
          ) : read.reads.get(assignment.id) ? <Facts reads={read.reads.get(assignment.id) as AssignmentReads} assignmentId={assignment.id} onResult={(result) => { setLate(result); reload(); }} /> : null}
          {/* WEB-V19-GRUPA: the way into the teams of this task. */}
          <p className="note"><a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignment.id)}/timovi`)} data-testid="work-teams-link"
            aria-label={`${teacherTeamText.title}: ${assignment.title}`}>{teacherTeamText.title}</a></p>
          {/* WEB-V19-RECENZIJA-NASTAVNIK: the way into the peer-review round of this task. */}
          <p className="note"><a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignment.id)}/recenzija`)} data-testid="peer-review-link"
            aria-label={`${teacherPeerReviewText.link}: ${assignment.title}`}>{teacherPeerReviewText.link}</a></p>
          {/* WEB-DIZ-B-V21: the way into the code tests of this task. */}
          <p className="note"><a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignment.id)}/testovi`)} data-testid="code-tests-link"
            aria-label={`${codeTestsText.link}: ${assignment.title}`}>{codeTestsText.link}</a></p>
          <AssignmentRhythm courseId={course.id} assignmentId={assignment.id} title={assignment.title} />
          <TaskActions assignment={assignment} />
        </div>
      ))}
    </>
  );
}

/** The prototype banner `prekinuto`: the teacher checks the list before publishing again. */
export function InterruptedPublish({ onChecked }: { onChecked: () => void }) {
  const { base } = useHost();
  const which = interruptedOf(useSearchParams());
  const [completed, setCompleted] = useState<TeacherAssignment | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { toasts, show, dismiss } = useTeacherToasts();

  // NAS-19: the assignment form came back here after the server confirmed a publish.
  useEffect(() => { if (takePublished()) show(publishHr.published); }, [show]);

  async function check() {
    if (busy || which === null) return;
    setBusy(true);
    setFailed(false);
    const read = await readTeacherCourses(createApi() as unknown as TeacherCoursesCall).catch(() => ({ kind: "unavailable" }) as const);
    setBusy(false);
    if (read.kind === "signedOut") return goToSignIn(appHref(base, "/nastavnik"));
    if (read.kind !== "ready") return setFailed(true);
    const found = publishedIn(read.courses, which.courseId, recoverPublishKey(which.recoveryId, which.courseId));
    onChecked();
    if (found === null) {
      show(text.checkedUnknown);
      return;
    }
    forgetPublishAttempt(which.recoveryId);
    setCompleted(found);
    const url = new URL(window.location.href);
    for (const field of ["objava", "kolegij", "zadatak", "pokusaj"]) url.searchParams.delete(field);
    window.history.replaceState(null, "", url);
    show(text.checkedPublished);
  }

  return (
    <>
      {which !== null && completed === null ? (
        <div className={`${cardStyles.banner}`} role="status">
          <p><b>{text.interruptedTitle(which.title)}</b> {text.interruptedBody}</p>
          {failed ? <p role="alert" className="err">{text.checkUnavailable}</p> : null}
          <div className="acts">
            <button type="button" className="btn secondary" disabled={busy} onClick={() => void check()}>{busy ? text.checking : text.check}</button>
          </div>
        </div>
      ) : null}
      {completed !== null && (
        <p className="note">
          {text.checkSettings}{" "}
          <a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(completed.id)}/uredi`)}>{text.openSettings}</a>
        </p>
      )}
      <TeacherToastRegion toasts={toasts} onDismiss={dismiss} />
    </>
  );
}

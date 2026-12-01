"use client";

import { useEffect, useState } from "react";

import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import { loadRoster, rosterPath, unavailablePort, type CourseStudentsPort, type RosterRead } from "../n04/model";
import { goToSignIn } from "../../../../../../src/client/api";
import { groupOverview, groupPath, stateWords, type GroupOverview as Overview } from "./model";
import { groupOverviewMessages as text } from "./messages.hr";

/**
 * "Pregled grupe" (FUN-GRUPA-WEB): one page per group over the roster the teacher of the group already reads (N-04).
 * Students of the group alphabetically, the state of each work in words, exact numbers of submitted and
 * not submitted works per assignment and the names of those who have not submitted. A failed read says
 * "unavailable" with a button, never an empty list; an unknown group is said, not shown as empty.
 */
export default function GroupOverview({ courseId, group, port = unavailablePort, leave }: {
  courseId: string; group: string; port?: CourseStudentsPort;
  /** Where the browser goes to sign in; tests replace it. */
  leave?: (href: string) => void;
}) {
  const { base } = useHost();
  const [read, setRead] = useState<RosterRead | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setRead(null);
    void loadRoster(port, courseId).then((next) => {
      if (!live) return;
      // A signed-out read returns here, to this group, not to the roster of N-04.
      if (next.kind === "signedOut") goToSignIn(appHref(base, groupPath(courseId, group)), leave);
      setRead(next);
    });
    return () => { live = false; };
  }, [courseId, group, port, attempt, base, leave]);

  const teacherRead: TeacherRead<Overview> | null = read === null ? null
    : read.kind === "ready" ? { kind: "ready", value: groupOverview(read.data.students, group) } : { kind: read.kind };
  const back = <a className="btn secondary" href={appHref(base, rosterPath(courseId))}>{text.backToRoster}</a>;

  return (
    <TeacherPage title={group === "" ? text.titleFallback : text.title(group)} lead={text.lead} loading={text.loading}
      read={teacherRead} retry={() => setAttempt((n) => n + 1)} unavailable={text.unavailable} retryLabel={text.retry}
      actions={() => back}
      ready={(overview) => overview.kind === "notFound" ? (
        <section className="card center" aria-labelledby="grupa-nema" data-testid="grupa-nema">
          <h2 id="grupa-nema">{text.notFoundTitle}</h2>
          <p className="note">{text.notFoundBody}</p>
        </section>
      ) : (
        <>
          <section aria-labelledby="grupa-brojke" data-testid="grupa-brojke">
            <h2 id="grupa-brojke">{text.countsHeading}</h2>
            <ul className="list" role="list">
              {overview.assignments.map((a) => (
                <li key={a.assignmentId} className="item" data-testid="grupa-zadatak">
                  <span className="title">{a.label}</span>
                  <span className="note">
                    {text.submittedCount(a.submitted)}. {text.notSubmittedCount(a.notSubmitted)}.
                    {a.unknown > 0 ? ` ${text.unknownCount(a.unknown)}.` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="grupa-nisu" data-testid="grupa-nisu">
            <h2 id="grupa-nisu">{text.missingHeading}</h2>
            {overview.allSubmitted && <p className="note" role="status">{text.everyoneSubmitted}</p>}
            {overview.assignments.length === 0 && <p className="note" role="status">{text.noAssignments}</p>}
            <ul className="list" role="list">
              {overview.assignments.filter((a) => a.missing.length > 0).map((a) => (
                <li key={a.assignmentId} className="item" data-testid="grupa-nepredano">
                  <span className="title">{a.label}</span>
                  <span className="note">{a.missing.join(", ")}</span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="grupa-studenti">
            <h2 id="grupa-studenti">{text.studentsHeading}</h2>
            <ul className="list" role="list">
              {overview.students.map((s) => (
                <li key={s.studentId} className="item" data-testid="grupa-student">
                  <span className="title">{s.name}</span>
                  {s.works.length === 0 && <span className="note">{text.noWorks}</span>}
                  {s.works.map((w) => <span key={w.assignmentId} className="note" data-testid="grupa-rad">{w.label}: {stateWords(w.state)}</span>)}
                </li>
              ))}
            </ul>
          </section>
        </>
      )} />
  );
}


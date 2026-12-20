"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Card, TaskCard, TaskCardList } from "@ductura/ui";
import layout from "./GroupOverview.module.css";

import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import { loadRoster, rosterPath, unavailablePort, type CourseStudentsPort, type RosterRead } from "../n04/model";
import { goToSignIn } from "../../../../../../src/client/api";
import { groupOverview, groupPath, stateWords, type GroupOverview as Overview } from "./model";
import { groupOverviewMessages as text } from "./messages.hr";
import { courseSlot } from "../../student/home/desk";
import { rubricAnalyticsPath } from "../rubric-analytics/model";

/**
 * "Pregled grupe" (FUN-GRUPA-WEB): one page per group over the roster the teacher of the group already reads (N-04).
 * Students of the group alphabetically, the state of each work in words, exact numbers of submitted and
 * not submitted works per assignment and the names of those who have not submitted. A failed read says
 * "unavailable" with a button, never an empty list; an unknown group is said, not shown as empty.
 */
export default function GroupOverview({ courseId, group, port = unavailablePort, leave, announcements }: {
  courseId: string; group: string; port?: CourseStudentsPort;
  /** NF-N-OBJAVA-WEB: "Nova objava" for this group and the list of its announcements; the route passes it. */
  announcements?: ReactNode;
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
  // Every card of the group in the course's hue, as on the student's own cards (DIZ-KARTICE-GRUPA).
  const slot = courseSlot(read?.kind === "ready" ? read.data.courseName ?? "" : "");
  const back = <a className="btn secondary" href={appHref(base, rosterPath(courseId))}>{text.backToRoster}</a>;

  return (
    <TeacherPage title={group === "" ? text.titleFallback : text.title(group)} lead={text.lead} loading={text.loading}
      read={teacherRead} retry={() => setAttempt((n) => n + 1)} unavailable={text.unavailable} retryLabel={text.retry}
      actions={() => back}
      ready={(overview) => overview.kind === "notFound" ? (
        <div data-testid="grupa-nema"><Card title={text.notFoundTitle} level={2} center empty={text.notFoundBody} /></div>
      ) : (
        <>
          <div className={layout.summary}>
          <div data-testid="grupa-brojke"><Card title={text.countsHeading} level={2}>
            <TaskCardList>
              {overview.assignments.map((a) => (
                <TaskCard key={a.assignmentId} as="li" slot={slot} marks={{ "data-testid": "grupa-zadatak" }}
                  title={<a className="title" data-testid="grupa-rubrika" href={appHref(base, rubricAnalyticsPath(courseId, a.assignmentId, group))}>{a.label}</a>}
                  meta={`${text.submittedCount(a.submitted)}. ${text.notSubmittedCount(a.notSubmitted)}.${a.unknown > 0 ? ` ${text.unknownCount(a.unknown)}.` : ""}`} />
              ))}
            </TaskCardList>
          </Card></div>
          <div data-testid="grupa-nisu"><Card title={text.missingHeading} level={2}>
            {overview.allSubmitted && <p className="note" role="status">{text.everyoneSubmitted}</p>}
            {overview.assignments.length === 0 && <p className="note" role="status">{text.noAssignments}</p>}
            <TaskCardList>
              {overview.assignments.filter((a) => a.missing.length > 0).map((a) => (
                <TaskCard key={a.assignmentId} as="li" slot={slot} marks={{ "data-testid": "grupa-nepredano" }}
                  title={<span className="title">{a.label}</span>} meta={a.missing.join(", ")} />
              ))}
            </TaskCardList>
          </Card></div>
          <Card title={text.studentsHeading} level={2}>
            <TaskCardList>
              {overview.students.map((s) => (
                <TaskCard key={s.studentId} as="li" slot={slot} marks={{ "data-testid": "grupa-student" }}
                  title={<span className="title">{s.name}</span>}
                  meta={s.works.length === 0 ? text.noWorks
                    : s.works.map((w) => <span key={w.assignmentId} data-testid="grupa-rad">{w.label}: {stateWords(w.state)}</span>)} />
              ))}
            </TaskCardList>
          </Card>
          </div>
          {announcements}
        </>
      )} />
  );
}


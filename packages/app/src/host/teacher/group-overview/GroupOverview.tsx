"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Card } from "@ductura/ui";
import layout from "./GroupOverview.module.css";

import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import { groupOptions, loadRoster, rosterPath, unavailablePort, type CourseStudentsPort, type RosterRead } from "../n04/model";
import { goToSignIn } from "../../../../../../src/client/api";
import { groupOverview, groupPath, stateWords, type GroupOverview as Overview } from "./model";
import { groupTitle, groupOverviewMessages as text } from "./messages.hr";
import { coursePagePath, taskPaths } from "../assignment-card/model";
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
  if (teacherRead?.kind === "ready" && teacherRead.value.kind === "ready" && read?.kind === "ready") {
    return <GroupDesk key={JSON.stringify([courseId, group])} courseId={courseId} overview={teacherRead.value}
      courseName={read.data.courseName} groups={groupOptions(read.data.students).map(option => option.value).filter(Boolean)}
      announcements={announcements} />;
  }
  return (
    <TeacherPage title={group === "" ? text.titleFallback : text.title(group)} lead={text.lead} loading={text.loading}
      read={teacherRead} retry={() => setAttempt((n) => n + 1)} unavailable={text.unavailable} retryLabel={text.retry}
      actions={() => <a className="btn secondary" href={appHref(base, rosterPath(courseId))}>{text.backToRoster}</a>}
      ready={() => <div data-testid="grupa-nema"><Card title={text.notFoundTitle} level={2} center empty={text.notFoundBody} /></div>} />
  );
}

function GroupDesk({ overview, courseId, groups, courseName, announcements }: {
  overview: Extract<Overview, { kind: "ready" }>; courseId: string; courseName: string | undefined;
  groups: readonly string[]; announcements: ReactNode;
}) {
  const { base } = useHost();
  const [picked, pick] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "done">("all");
  const { group, assignments, students } = overview;
  const task = assignments.find(a => a.assignmentId === picked) ?? assignments[0];
  const roster = appHref(base, rosterPath(courseId));
  const rubric = (id: string) => appHref(base, rubricAnalyticsPath(courseId, id, group));
  const rows = students.map(s => ({ ...s, work: s.works.find(w => w.assignmentId === task?.assignmentId) }))
    .filter(({ work }) => filter === "all" || (filter === "done" ? work?.state === "submitted"
      : work?.state === "started" || work?.state === "notStarted"));

  return <div className={layout.summary}>
    <div className={layout.back}>
      <a href={roster}><span aria-hidden="true">← </span>{text.back}</a>
      <a href={appHref(base, coursePagePath(courseId))}>{courseName || text.course}</a>
    </div>
    <header className={layout.header}>
      <div>
        <h1>{text.titleFallback}<span className={layout.sr}> {groupTitle(group)}</span></h1>
        {courseName && <p>{courseName}</p>}
      </div>
      <nav className={layout.segments} aria-label={text.groups}>
        {groups.map(name => <a key={name} aria-current={name === group ? "page" : undefined}
          href={appHref(base, groupPath(courseId, name))}>{groupTitle(name)}</a>)}
      </nav>
    </header>
    <div className={layout.columns}>
      <section aria-label={text.studentsHeading}>
        {task ? <>
          <div className={layout.pick}>
            <h2>{task.label}</h2>
            {assignments.length > 1 && <select value={task.assignmentId} aria-label={text.assignment}
              onChange={event => { pick(event.target.value); setFilter("all"); }}>
              {assignments.map(a => <option key={a.assignmentId} value={a.assignmentId}>{a.label}</option>)}
            </select>}
          </div>
          <div className={layout.meter} aria-hidden="true">
            {task.submitted > 0 && <i style={{ flex: task.submitted }} data-state="submitted" />}
            {task.notSubmitted > 0 && <i style={{ flex: task.notSubmitted }} data-state="started" />}
            {task.unknown > 0 && <i style={{ flex: task.unknown }} />}
          </div>
          <p className={layout.totals}>
            <span>Predano <b data-state="submitted">{task.submitted}</b></span>
            {task.unknown > 0 && <span>{text.unknownCount(task.unknown)}</span>}
            <span>Nepredano <b data-state="started">{task.notSubmitted}</b></span>
          </p>
          <div className={layout.toolbar}>
            <div className={layout.segments} role="group" aria-label={text.filter}>
              {(["all", "pending", "done"] as const).map(key =>
                <button key={key} type="button" aria-pressed={key === filter} onClick={() => setFilter(key)}>{text[key]}</button>)}
            </div>
            <span role="status">{text.count} {rows.length}</span>
          </div>
        </> : <p role="status">{text.noAssignments}</p>}
        {overview.allSubmitted && <p role="status">{text.everyoneSubmitted}</p>}
        {rows.length === 0 && <p role="status">{text.none}</p>}
        <ul className={layout.list}>
          {rows.map(({ studentId, name, works, work }) => (
            <li key={studentId} data-testid="grupa-student">
              <details>
                <summary>
                  <span className="title">{name}</span>
                  <span data-state={work?.state}>{work?.state === "started" ? text.writing : work ? stateWords(work.state) : works.length ? text.notAssigned : text.noWorks}</span>
                  <span aria-hidden="true">→</span>
                </summary>
                {works.length ? works.map(w => <p key={w.assignmentId} data-testid="grupa-rad">{w.label}: <span data-state={w.state}>{stateWords(w.state)}</span></p>) : <p>{text.noWorks}</p>}
              </details>
            </li>
          ))}
        </ul>
        {task && <details className={layout.breakdown} data-testid="grupa-brojke">
          <summary>{text.countsHeading}</summary>
          {assignments.map(a => <div key={a.assignmentId} data-testid="grupa-zadatak">
            <a data-testid="grupa-rubrika" href={rubric(a.assignmentId)}>{a.label}</a>
            <p>{text.submittedCount(a.submitted)}. {text.notSubmittedCount(a.notSubmitted)}.{a.unknown > 0 && ` ${text.unknownCount(a.unknown)}.`}</p>
            {a.missing.length > 0 && <p data-testid="grupa-nepredano">{text.missingHeading}: {a.missing.join(", ")}</p>}
          </div>)}
        </details>}
      </section>
      <div className={layout.side}>
        {announcements}
        <nav aria-label={text.titleFallback} className={layout.links}>
          <a href={roster}>{text.backToRoster}</a>
          {task && <>
            <a href={rubric(task.assignmentId)}>{text.rubric}</a>
            <a href={appHref(base, taskPaths(task.assignmentId).submissions)}>{text.submissions}</a>
          </>}
        </nav>
      </div>
    </div>
  </div>;
}

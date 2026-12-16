"use client";

import { useEffect, useMemo, useState } from "react";
import { appHref } from "../../../../../../src/components/shell/nav";
import step from "../n04/FirstStep.module.css";
import { coursePagePath } from "../assignment-card/model";
import { rosterPath } from "../n04/model";
import { courseStudentsMessages } from "../n04/messages.hr";
import styles from "./course-aggregate.module.css";

import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import CourseAggregate from "./CourseAggregate";
import { courseAggregateMessages as text } from "./messages.hr";
import type { ReadAssignment } from "../assignment-card/model";
import { courseAggregatePort, readCourseAssignments, signInToAggregate, type AggregateCall, type CourseAssignmentsRead } from "./port";

type Course = Extract<CourseAssignmentsRead, { kind: "ready" }>["value"];

/**
 * "Zbirni pregled kolegija" (PIL-K-ZBIRNO, N-17): the course's assignments and their practice flag first,
 * then the aggregate over the ones that are not practice. A signed-out read goes to sign-in and back here.
 */
export default function CourseAggregatePage({ courseId, client, readAssignment, leave }: {
  courseId: string;
  /** The tests' stand-in for createApi; without it the ports make createApi per read, in the browser. */
  client?: () => AggregateCall; readAssignment?: ReadAssignment; leave?: (href: string) => void;
}) {
  const { base } = useHost();
  const port = useMemo(() => courseAggregatePort(client), [client]);
  const [read, setRead] = useState<TeacherRead<Course> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setRead(null);
    void readCourseAssignments(courseId, client, readAssignment).catch((): CourseAssignmentsRead => ({ kind: "unavailable" })).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") signInToAggregate(base, courseId, leave);
      setRead(next);
    });
    return () => { live = false; };
  }, [courseId, base, attempt, client, readAssignment, leave]);

  const title = read?.kind === "ready" ? text.courseTitle(read.value.courseName) : text.title;
  return (
    <TeacherPage align="start" title={title} lead={text.lead} loading={text.loading} read={read} retry={() => setAttempt((n) => n + 1)}
      unavailable={text.unavailable} retryLabel={text.retry}
      actions={() => <a className={styles.back} href={appHref(base, rosterPath(courseId))}><span aria-hidden="true">←</span> {courseStudentsMessages.link}</a>}
      ready={(course) => course.assignments.length === 0 ? (
        <section className={step.start} aria-labelledby="course-first-assignment">
          <h2 id="course-first-assignment">{text.empty}</h2>
          <p>{text.firstAssignment}</p>
          <a className="btn" href={appHref(base, coursePagePath(courseId))}>{text.openCourse}</a>
        </section>
      ) : (
        <CourseAggregate courseId={courseId} assignments={course.assignments} port={port} onSignedOut={() => signInToAggregate(base, courseId, leave)} />
      )} />
  );
}

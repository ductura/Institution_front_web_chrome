"use client";

// "Moji kolegiji" and the read states it shares with "Moji radovi"; expired session signs in with AAI@EduHr only (D-09).
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import { studentHostHr as messagesHr } from "../i18n/messages.hr.ts";

import { nextPath, type Base } from "../../../bases";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { useHost } from "../../context";
import { homeText } from "../home/messages.hr";
import { useCourseRevisionState } from "./useCourseRevisions";
import { useHomeClock } from "../home/clock";
import { courseSlots } from "../home/desk";
import { mergeEnrollments, readEnrollments, type EnrollmentsCall } from "./enrollments";
import { Find, ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import styles from "./CourseDesk.module.css";
import { CourseDesk } from "./CourseDesk";
import { factsLine, yearOf } from "./course-tasks";
import { UnrecognisedNotice, useEnrolRoute } from "./EnrolFallback";
import { ownColors, useStudyMarks } from "./study-marks";
import { coursesText as t } from "./messages.hr";
import { groupSummary } from "./semesters";
import { matchCourses, yearLabel, type ExtensionNote } from "./model";
import { readCourses, readExtensions, serverHistory, type CoursesRead } from "./read";

const home = messagesHr.student.home;

/** One read per visit and per "Pokušaj ponovno"; null while it runs. */
function useCoursesRead(withStates: boolean): [CoursesRead | null, () => void] {
  const [read, setRead] = useState<CoursesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void (async () => {
      const r = await readCourses(createApi(), withStates);
      // WEB-STUDENT-KOLEGIJI: add the enrolled courses without a task; a failed read leaves the task-only list.
      const merged: CoursesRead = r.kind === "ready"
        ? { ...r, courses: mergeEnrollments(r.courses, await readEnrollments(() => createApi())) }
        : r;
      if (live) setRead(merged);
    })();
    return () => { live = false; };
  }, [withStates, attempt]);
  return [read, useCallback(() => setAttempt((n) => n + 1), [])];
}

/** NF-1 P-7: the history of each extended deadline of a ready read; empty until (and unless) it answers. */
export function useExtensions(read: CoursesRead | null): ReadonlyMap<string, ExtensionNote> {
  const [notes, setNotes] = useState<ReadonlyMap<string, ExtensionNote>>(new Map());
  useEffect(() => {
    if (read === null || read.kind !== "ready") { setNotes(new Map()); return; }
    let live = true;
    void readExtensions(serverHistory, read.courses).then((n) => { if (live) setNotes(n); });
    return () => { live = false; };
  }, [read]);
  return notes;
}

/** The states shared by both pages; null when the read is ready. */
export function State({ read, retry, here, base, signedOut = t.signedOut }: { read: CoursesRead | null; retry: () => void; here: string; base: string; signedOut?: string }) {
  if (read === null) {
    return <ListSkeleton label={t.loading} />;
  }
  if (read.kind === "signedOut") {
    return (
      <>
        <p role="status">{signedOut}</p>
        <p><button type="button" className={`${look.btn} ${look.main}`} onClick={() => goToSignIn(appHref(base, here))}>{t.signIn}</button></p>
      </>
    );
  }
  if (read.kind === "denied") return <StudentDenied base={base} here={here} />;
  if (read.kind === "unavailable") {
    // DIZ S-02 (Z4, R6): one alert frame; "Pokušaj ponovno" is the link under it, not a button.
    return <LoadAlert title={home.unavailableHeading} body={home.unavailableBody} retry={{ label: t.retry, onRetry: retry }} />;
  }
  return null;
}

/** VIZ-UPIS-KODOM: enrolling by code is a fallback, so even in an empty state it is the quiet (ghost) button, never the gold one. */
export function EnrollLink({ base }: { base: Base }) {
  const router = useRouter();
  return <Button tone="ghost" onClick={() => router.push(nextPath(base, "/student/upis-u-kolegij"))}>{t.enroll}</Button>;
}

/** E-3 "Moji kolegiji": the courses in the look of "Moji zadaci" (CourseDesk.tsx); enrolling by code stays a quiet way beside the search. */
export function MyCoursesPage({ unrecognised }: { unrecognised?: number | null }) {
  const { base } = useHost();
  const now = useHomeClock();
  const [read, retry] = useCoursesRead(true);
  const { revisions, settled } = useCourseRevisionState(read);
  const enrol = useEnrolRoute(base);
  const [query, setQuery] = useReturnState("courses:query", "");
  const ready = read !== null && read.kind === "ready" && now !== null ? read : null;
  useReturnScroll(ready !== null && settled);
  const courses = ready?.courses ?? [];
  const marks = useStudyMarks();
  const slots = useMemo(() => ownColors(courseSlots((ready?.courses ?? []).map((course) => course.name)), ready?.courses ?? [], marks), [ready?.courses, marks]);
  const years = new Set(courses.map((course) => course.academicYear ?? ""));
  const year = years.size === 1 ? yearOf([...years][0]) : null;
  const asked = query.trim();
  const shown = asked === "" ? courses : matchCourses(courses.map((course) => {
    const year = course.academicYear;
    return { name: year ? `${course.name} ${yearLabel(year)} ${year}` : course.name, course };
  }), query).map((one) => one.course);
  if (read?.kind === "denied") return <div className="page"><StudentDenied base={base} here="/student/moji-kolegiji" /></div>;
  return (
    <LookPage title={home.courses} sub={courses.length === 0 ? null : factsLine([groupSummary(courses), year])} actions={courses.length === 0 ? undefined : (
      <>
        <Find value={query} onChange={setQuery} label={t.searchLabel} />
        <button type="button" className={look.btn} onClick={enrol}>{ICONS.plus}{t.enroll}</button>
      </>
    )}>
      {ready === null ? <div className={look.state}><State read={read?.kind === "ready" ? null : read} retry={retry} here="/student/moji-kolegiji" base={base} /></div> : (
        <>
          <UnrecognisedNotice base={base} count={unrecognised} />
          {ready.states === null && courses.some((course) => course.assignments.length > 0)
            ? <div className={look.notice}><LoadAlert body={homeText.desk.unknownNotice} retry={{ label: t.retry, onRetry: retry }} /></div> : null}
          {courses.length === 0 ? (
            <div className={look.state}><p className={look.quiet} role="status">{t.coursesEmpty}</p>
              <button type="button" className={look.btn} onClick={enrol}>{t.enroll}</button></div>
          ) : shown.length === 0 ? (
            <div className={look.none}><p className={styles.asked} role="status">{t.searchNone.replace("{q}", asked)}</p>
              <button type="button" className={look.link} onClick={enrol}>{t.searchEnrol}</button></div>
          ) : (
            <CourseDesk courses={shown} states={ready.states} submitted={ready.submitted} revisions={revisions} slots={slots} settled={settled} now={now!} base={base} searching={asked !== ""} />
          )}
        </>
      )}
    </LookPage>
  );
}

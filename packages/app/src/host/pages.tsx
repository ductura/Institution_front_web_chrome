"use client";

import { PageFrame, PageState } from "@ductura/ui";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { todayLine } from "./student/home/format";

import {
  appHref, MentoredWorks, readMentoredWorks, readTeacherCourses, TeacherCourses,
  type MentoredWorksCall, type TeacherCoursesCall,
} from "../../../../src/components/index.ts";
import { messagesHr as t } from "../../../../locales/hr.ts";
import { createApi, goToSignIn, leaveFor, readSession, signInHref } from "../../../../src/client/api.ts";

import type { Base } from "../bases";
import { internalRoute, routeOf } from "../routes";
import { hostText } from "../text";
import { useHost } from "./context";
import { AssignmentCards, CourseListCards, NewCourseLink } from "./teacher/assignment-card/AssignmentCards";
import { coursePagePath } from "./teacher/assignment-card/model";
import { courseCopyMessages } from "./teacher/course-copy/messages.hr";
import { courseCopyPath } from "./teacher/course-copy/model";
import { courseRulesMessages } from "./teacher/course-rules/messages.hr";
import { courseRulesPath } from "./teacher/course-rules/model";
import { CourseTasks, InterruptedPublish } from "./teacher/assignment-facts/AssignmentFacts";
import { assignmentCardMessages as card } from "./teacher/assignment-card/messages.hr";
import { teacherShellHr } from "./teacher/shell/messages.hr";
import { TeacherPage, type TeacherRead } from "./teacher/shell/TeacherPage";
import { CourseQuestionnaires } from "./teacher/questionnaire/Questionnaires";
import { CourseTeachingTeam } from "./teacher/teaching-team/TeachingTeam";
import { CourseRhythm } from "./teacher/input-rhythm/mounts";
import { WeeklyPlan } from "./student/courses/weekly-plan/WeeklyPlan";
import desk from "./student/home/TasksDesk.module.css";
import SignInScreen from "./signin/SignInScreen";
import { signInViewOf, skipTarget } from "./signin/sign-in-view";

// The pages the host shows, one per route of app/(host)/. Each reads the
// institution server only through src/client.

/** A page of the navigation not yet connected to the institution server: its heading and a note. */
export function PendingPage() {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <h1>{page.label}</h1>
      <p>{hostText.pending}</p>
    </section>
  );
}

/** A public page not yet connected: outside the shell, so with its own main. */
export function PublicPendingPage() {
  return (
    <main id="sadrzaj" tabIndex={-1}>
      <PendingPage />
    </main>
  );
}

/**
 * Ductus /prijava (E-1, paritet 2101): the sign-in screen with the states of
 * the prototype. Sign-in is AAI@EduHr only (D-09): the button, and "Pokušaj
 * ponovno" in the error states, show "preusmjeravanje" and leave for the login
 * of the institution server. A returnTo of the app ("/student/moji-zadaci" or
 * "/aplikacija/student/moji-zadaci") comes back under this base; any other goes to its home.
 * `?stanje=` and the login route's `?greska=` ask for a state.
 */
export function SignInPage() {
  const { base } = useHost();
  const query = useSearchParams();
  const [leaving, setLeaving] = useState(false);
  const returnTo = query.get("returnTo");
  const route = returnTo === null ? null : internalRoute(returnTo, base);
  const href = signInHref(appHref(base, route ?? "/"));
  const start = () => {
    setLeaving(true);
    leaveFor(href);
  };
  // KA-05-WEB: a visitor who already has a session does not see the screen.
  const asked = signInViewOf(query);
  useEffect(() => {
    if (asked === "noRole" || asked === "refused") return;
    let live = true;
    void readSession().then((result) => {
      if (live && result.kind === "signedIn") leaveFor(appHref(base, skipTarget(route)));
    });
    return () => {
      live = false;
    };
  }, [base, route, asked]);
  return <SignInScreen view={leaving ? "redirecting" : asked} href={href} onStart={start} base={base} />;
}

export { TeacherPage, type TeacherRead } from "./teacher/shell/TeacherPage";

/** One read per visit and per "Pokušaj ponovno"; a signed-out answer goes to sign-in. */
export function useTeacherRead<T>(base: Base, read: () => Promise<TeacherRead<T>>): [TeacherRead<T> | null, () => void] {
  const [result, setResult] = useState<TeacherRead<T> | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setResult(null);
    void read().then((value) => {
      if (!live) return;
      if (value.kind === "signedOut") goToSignIn(appHref(base, routeOf(window.location.pathname, base)));
      setResult(value);
    });
    return () => {
      live = false;
    };
    // `read` is a fresh closure each render; the attempt is what asks again.
  }, [base, attempt]);
  return [result, () => setAttempt((n) => n + 1)];
}

const coursesCall = () => createApi() as unknown as TeacherCoursesCall;
const mentorshipsCall = () => createApi() as unknown as MentoredWorksCall;

function useTeacherCourses(base: Base) {
  return useTeacherRead(base, async () => {
    const result = await readTeacherCourses(coursesCall());
    return result.kind === "ready" ? { kind: "ready", value: result.courses } : result;
  });
}

/** N-01 "Moji kolegiji" over teacher.courses.get: one compact card per course (Daniel 9. 12.). */
export function TeacherCoursesPage() {
  const { base } = useHost();
  const [read, retry] = useTeacherCourses(base);
  // DIZ-MIRNO-KOLEGIJI: the calm header, the title with today's date; the date is set after mount so the server page and the first paint agree.
  const [today, setToday] = useState("");
  useEffect(() => { setToday(todayLine(Date.now())); }, []);
  return <TeacherPage align="start" title={card.title} lead={today} loading={card.loading} read={read} retry={retry}
    unavailable={card.unavailable} retryLabel={card.retry} notice={<><p className="meta">{card.lead}</p><InterruptedPublish onChecked={retry} /></>}
    actions={(courses) => (courses.length > 0 ? <NewCourseLink /> : null)}
    ready={(courses) => <CourseListCards courses={courses} />} />;
}

/** Daniel 9. 12.: the page of one teacher's course, opened from its card on N-01: its tasks, entries and "Više za kolegij". */
export function TeacherCoursePage({ courseId }: { courseId: string }) {
  const { base } = useHost();
  const [read, retry] = useTeacherCourses(base);
  const course = read?.kind === "ready" ? read.value.find((c) => c.id === courseId) ?? null : null;
  const here = appHref(base, coursePagePath(courseId));
  // The student's course page frame (PageFrame): the back link, the course as h1, its year and a line.
  return <PageFrame title={course?.name ?? card.title} lede={course ? `${course.academicYear}. ${card.courseLead}` : undefined}
    back={{ href: appHref(base, "/nastavnik/moji-kolegiji"), label: card.backToCourses }}>
    <InterruptedPublish onChecked={retry} />
    {read === null || read.kind === "signedOut" ? <PageState kind="loading" label={card.loading} />
      : read.kind === "notTeacher" ? <section className="card"><p className="note" role="status">{t.teacher.signedOut}</p></section>
      : read.kind === "unavailable" ? <section className="card">
        <p className="note" role="alert">{card.unavailable}</p>
        <div className="acts"><button type="button" className="btn secondary" onClick={retry}>{card.retry}</button></div>
      </section>
      : course === null
        ? <section className="card"><p className="note" role="status">{card.courseMissing}</p></section>
        : <AssignmentCards courses={[course]} here={here} head={false}
          tasks={(c) => <CourseTasks course={c} />}
          extra={(c) => <>
            <CourseRhythm courseId={c.id} name={c.name} />
            <div className="acts"><a className={desk.open} href={appHref(base, courseRulesPath(c.id))} aria-label={courseRulesMessages.cardLink + ", " + c.name + ", " + c.academicYear}>
              {courseRulesMessages.cardLink}
            </a></div>
            {c.assignments.length > 0 && <div className="acts"><a className={desk.open} href={appHref(base, courseCopyPath(c.id))} aria-label={courseCopyMessages.cardLink + " " + c.name + ", " + c.academicYear}>
              {courseCopyMessages.cardLink}
            </a></div>}
            <CourseTeachingTeam courseId={c.id} courseName={c.name} />
            <CourseQuestionnaires courseId={course.id} courseName={course.name} />
            <WeeklyPlan courseId={c.id} role="teacher" assignments={c.assignments.map((a) => ({ id: a.id, title: a.title }))} />
          </>} />}
  </PageFrame>;
}

/** N-16 "Radovi uz mentora" over teacher.mentorships.get. */
export function MentoredWorksPage() {
  const { base } = useHost();
  const [read, retry] = useTeacherRead(base, async () => {
    const result = await readMentoredWorks(mentorshipsCall());
    return result.kind === "ready" ? { kind: "ready", value: result.works } : result;
  });
  const mw = t.mentoredWorks;
  return <TeacherPage title={mw.title} lead={mw.lead} loading={teacherShellHr.loadingMentorships} read={read} retry={retry} unavailable={mw.unavailable} retryLabel={mw.retry}
    ready={(works) => <MentoredWorks works={works} />} />;
}

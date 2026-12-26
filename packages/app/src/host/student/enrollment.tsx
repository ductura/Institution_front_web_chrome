"use client";

// HOST-S3 (graditelj, 20. 11. 2026.): enrolment by the teacher's code in the
// host (E-5, WEB-11, F-7), read only through src/client, with the host's base
// on every link.
import { Button, PageState } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { appHref } from "../../../../../src/components/index.ts";
import EnrolForm from "./enrol/EnrolForm";
import styles from "./enrol/Enrol.module.css";
import { EnrolDesk } from "./enrol/EnrolDesk";
import { courseHref, noticeHref, readCourse, type CourseRead } from "./enrol/course-read.ts";
import { createApi, leaveFor, signInHref } from "../../../../../src/client/api.ts";
import { studentHostHr as t } from "./i18n/messages.hr.ts";
import { LoadAlert } from "../states/States";
import { StudentDenied } from "./read/denied";
import { courseSlot } from "./home/desk";
import { coursePageText } from "./courses/messages.hr";
import { LookPage } from "./look/Look";
import look from "./look/look.module.css";

import { hostText } from "../../text";
import { useLocale } from "../../i18n";
import { nextPath } from "../../bases";
import { useHost } from "../context";
import { enrolText } from "./enrol/messages.hr";
import { enrolledToast } from "./toast/messages.hr";
import { useStudentToast } from "./toast/StudentToasts";

/** A navigation of a screen (written without the base) under the host's base. */
function useGo() {
  const { base } = useHost();
  const router = useRouter();
  return (href: string, replace = false) => (replace ? router.replace(nextPath(base, href)) : router.push(nextPath(base, href)));
}

/**
 * The course the student has just enrolled in (set by the form's replace-navigation, read once by the
 * step after it): the toast waits for that step because only its read knows the course's name (P-B1).
 */
let justEnrolled: string | null = null;

function Frame({ title = t.student.enroll.title, sub, back, children }: { title?: string; sub?: string; back?: { href: string; label: string }; children: ReactNode }) {
  const { base } = useHost();
  return <LookPage title={title} sub={sub} back={back ?? { href: appHref(base, "/student/moji-kolegiji"), label: coursePageText.back }}>{children}</LookPage>;
}

/** "Upis u kolegij": the code form; after enrolment the next screen is the course's notice (PRODUCT §5 rule 6). */
export function EnrollPage() {
  const { base, accounts = [] } = useHost();
  const { app } = useLocale();
  const go = useGo();
  // IDN-17: without the student role the course list is not theirs yet, and the new role shows after a fresh load.
  const staff = accounts.length > 0 && !accounts.includes("student");
  // PD-7: after enrolment (the form's replace-navigation to the course) the next step says so, with the name.
  const navigate = (href: string, replace = false) => {
    justEnrolled = replace && href.startsWith(courseHref("")) ? href : null;
    go(href, replace);
  };
  return (
    <Frame title={staff ? enrolText.staffEntry : t.student.enroll.heading} sub={enrolText.sub}
      back={staff ? { href: appHref(base, "/profil"), label: app.profile.title } : undefined}>
      <EnrolForm signInHref={signInHref(appHref(base, "/student/upis-u-kolegij"))} navigate={navigate}
        onStaffEnrolled={staff ? (courseId) => leaveFor(appHref(base, courseHref(courseId))) : undefined} />
    </Frame>
  );
}

const c = t.student.enroll.course;

/**
 * The step between the enrolment and the notice: straight to the notice of the
 * course's open assignment; this page only shows something when there is no
 * notice to go to. An unavailable read is said as such.
 */
export function EnrolledCoursePage({ courseId }: { courseId: string }) {
  const { base } = useHost();
  const go = useGo();
  const toast = useStudentToast();
  const [read, setRead] = useState<CourseRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readCourse(createApi(), courseId).then((value) => {
      if (live) setRead(value);
    });
    return () => {
      live = false;
    };
  }, [courseId, attempt]);
  useEffect(() => {
    // Once, and only straight after an enrolment, never on a reload or a link to this step.
    if ((read?.kind === "assignment" || read?.kind === "none") && justEnrolled === courseHref(courseId)) {
      justEnrolled = null;
      toast(enrolledToast(read.courseName));
    }
    if (read?.kind === "assignment") go(noticeHref(read.assignmentId), true);
    if (read?.kind === "signedOut") leaveFor(signInHref(appHref(base, courseHref(courseId))));
    // go and base are stable for this page; the read is what moves on.
  }, [read]);
  if (read === null || read.kind === "assignment" || read.kind === "signedOut") return <Frame><div className={look.state}><PageState kind="loading" label={hostText.loading} /></div></Frame>;
  // DIZ S-05 (KU4): 403 is not a read error; the heading and the way back, no further text.
  if (read.kind === "denied") return <div className="page"><StudentDenied base={base} /></div>;
  return (
    <Frame>
      <EnrolDesk course={read.kind === "none" ? read.courseName : undefined} slot={read.kind === "none" && read.courseName ? courseSlot(read.courseName) : undefined}>
        {/* KU3: "unavailable" is a read error, so an alert in the error colour; the others are plain statuses. */}
        {read.kind === "unavailable"
          ? <LoadAlert body={c.unavailable} retry={{ label: c.retry, onRetry: () => setAttempt((n) => n + 1) }} />
          : <p className={styles.say} role="status">{c[read.kind]}</p>}
        <div className={styles.actions}><Button tone="secondary" onClick={() => go("/student/upis-u-kolegij")}>{c.another}</Button></div>
      </EnrolDesk>
    </Frame>
  );
}


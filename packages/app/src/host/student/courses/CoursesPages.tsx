"use client";

// WEB-2103 (paritet E-3 "Moji kolegiji" and E-4 "Moji radovi"): the student's
// courses and works in the host, over student.assignments.get and
// student.assignment-work.get through src/client only. States: skeleton
// (aria-busy), error with a real "Pokušaj ponovno" button (reads again),
// expired session (AAI@EduHr only, D-09), empty with the enrol link.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Button, PageFrame, PageState, PracticeBadge, Tag, TaskCard, TaskCardLink, TaskCardList, timeLeftOf } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import { studentHostHr as messagesHr } from "../i18n/messages.hr.ts";

import { nextPath, type Base } from "../../../bases";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { useHost } from "../../context";
import { PinButton } from "../../shell/pins/PinButton";
import { homeText } from "../home/messages.hr";
import { rowRoute, type ReturnedWork } from "../home/model";
import { revisionView, useCourseRevisionState } from "./useCourseRevisions";
import { courseSlot } from "../home/desk";
import { protoDateTime } from "../home/format";
import { leafOf, timeLabels } from "../home/taskCard";
import { useAppearance } from "../../settings/display/Appearance";
import { FocusList } from "../../shared/Grouped";
import { CourseSearch } from "./CourseSearch";
import { CourseSummary, nextDeadline } from "./CourseCard";
import { mergeEnrollments, readEnrollments, type EnrollmentsCall } from "./enrollments";
import { AddCourseSlot, MissingButton, MoreMenu, UnrecognisedNotice } from "./EnrolFallback";
import { numberHr } from "./courseRead";
import { coursePageText, coursesText as t } from "./messages.hr";
import { bySemester, groupSummary } from "./semesters";
import { rowKind, daysUntil, deadlineTagOf, effectiveDue, isNearDays, extensionText, groupLabels, nearTag, practiceOf, ROW_ACTION, submittedLine, workMeta, yearLabel, type ExtensionNote, type RowKind, type Submitted } from "./model";
import { readCourses, readExtensions, serverHistory, type Assignment, type Course, type CoursesCall, type CoursesRead } from "./read";
import own from "./courses.module.css";

const home = messagesHr.student.home;

export const whenHr = protoDateTime;
const yearHr = yearLabel;
export { yearLabel };

/** One read per visit and per "Pokušaj ponovno"; null while it runs. */
function useCoursesRead(withStates: boolean): [CoursesRead | null, () => void] {
  const [read, setRead] = useState<CoursesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void (async () => {
      const r = await readCourses(createApi() as unknown as CoursesCall, withStates);
      // WEB-STUDENT-KOLEGIJI: add the enrolled courses without a task; a failed read leaves the task-only list.
      const merged: CoursesRead = r.kind === "ready"
        ? { ...r, courses: mergeEnrollments(r.courses, await readEnrollments(() => createApi() as unknown as EnrollmentsCall)) }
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

/**
 * Wave 2 (Daniel 4. 12.): the shared student page frame, the title centred like the home's. `meta` (the sync line)
 * and `actions` (the "Više" menu) sit on one line under the title; both optional.
 */
export function Frame({ title, lede, actions, meta, align, children }: { title: string; lede: string | null; actions?: ReactNode; meta?: ReactNode; align?: "center" | "start"; children: ReactNode }) {
  return (
    <PageFrame title={title} lede={lede ?? undefined} align={align}>
      {actions === undefined && meta === undefined ? null : <div className={own.tools}>{meta ?? <span />}{actions}</div>}
      {children}
    </PageFrame>
  );
}

/** The states shared by both pages; null when the read is ready. */
export function State({ read, retry, here, base, signedOut = t.signedOut }: { read: CoursesRead | null; retry: () => void; here: string; base: string; signedOut?: string }) {
  if (read === null) {
    return <ListSkeleton label={t.loading} />;

  }
  if (read.kind === "signedOut") {
    return (
      <div className={`${own.card} ${own.center}`}>
        <p className={own.note} role="status">{signedOut}</p>
        <Button onClick={() => goToSignIn(appHref(base, here))}>{t.signIn}</Button>
      </div>
    );
  }
  if (read.kind === "denied") return <StudentDenied base={base} here={here} />;
  if (read.kind === "unavailable") {
    // DIZ S-02 (Z4, R6): one alert frame; "Pokušaj ponovno" is the link under it, not a button.
    return <LoadAlert title={home.unavailableHeading} body={home.unavailableBody} retry={{ label: t.retry, onRetry: retry }} />;
  }
  return null;
}

/**
 * One task row, as the prototype's `task()` draws it: the course (if asked), the title, the date line, the button.
 * One primary button per row (P-13); its name carries the title and its description is the date line, so a screen
 * reader hears the state and the deadline with the button (E-2h). NF-1 P-6/P-7: the submission time where the
 * server gave one, and the history of an extended deadline where the history read answered.
 */
export function TaskItem({ a, course, slot, kind, now, line, extension, submitted, revision, showWork, foot, returnRow }: {
  a: Assignment; course: ReactNode | null; slot?: number; kind: RowKind; now: Date; line?: ReactNode;
  extension?: ExtensionNote | null; submitted?: Submitted | null; revision?: Pick<ReturnedWork, "dueAt"> | undefined;
  /** STU-R14: E-3 only, the work kind and the mentor from the server's answer. */
  showWork?: boolean;
  /** DIZ-POPIS-RADOVI: what stays open under the card (the work's figures and stages on "Moji radovi"). */
  foot?: ReactNode;
  /** Only the works list restores the row after navigating away. */
  returnRow?: boolean;
}) {
  const { base } = useHost();
  const due = revision ? revision.dueAt ?? "" : effectiveDue(a.dueAt, a.extendedDueAt);
  const near = kind === "submitted" ? null : nearTag(due, now);
  const deadline = deadlineTagOf({ submitted: kind === "submitted", dueAt: due, extended: !revision && typeof a.extendedDueAt === "string" && a.extendedDueAt !== "", originalDueAt: a.dueAt }, now.getTime());
  const action = revision ? { label: homeText.next.revise, primary: true } : ROW_ACTION[kind];
  const route = kind === "submitted" ? `/student/radni-prostor/${encodeURIComponent(a.id)}/predaja/potvrda` : kind === "notice" ? `/student/zadatak/${encodeURIComponent(a.id)}` : `/student/radni-prostor/${encodeURIComponent(a.id)}`;
  const extended = !revision && typeof a.extendedDueAt === "string" && a.extendedDueAt !== "" && kind !== "submitted";
  const work = showWork === true ? workMeta(a) : null;
  const whenId = `kad-${a.id}`;
  const late = deadline?.kind === "late";
  // DIZ-KARTICE-RADOVI (Daniel 8. 12.): the row is the "Moji zadaci" card in the course's hue: the deadline's leaf,
  // the title, one line (the course, the state, the deadline and its tags, an extension's history), the pin beside
  // the link and the time left under it. The facts and the link's name and description are the same as before.
  return (
    <TaskCard as="li" marks={{ "data-row-kind": kind, "data-id": a.id, ...(returnRow ? { "data-return-row": a.id } : {}) }}
      slot={slot} leaf={leafOf(due, late ? "late" : near === null ? undefined : "near")} title={a.title} metaId={whenId}
      meta={<>
        {course}
        {work === null ? null : <span data-work-meta>{work}</span>}
        {revision ? <>
          <span>{homeText.revisionState}</span>
          {whenHr(due) && <span>{homeText.revisionDue.replace("{due}", whenHr(due))}</span>}
          {submitted && <a className={own.previousReceipt} href={appHref(base, rowRoute({ id: a.id, kind: "predano" }))}
            aria-label={t.openNamed.replace("{action}", homeText.previousReceipt).replace("{title}", a.title)}>{homeText.previousReceipt}</a>}
        </> : line ?? (kind === "submitted" ? <span>{submittedLine(submitted, whenHr)}</span> : whenHr(due) === "" ? null : <span>{t.dueLabel.replace("{time}", whenHr(due))}</span>)}
        {line === undefined && near !== null ? <Tag tone="warn">{near}</Tag> : null}
        {deadline === null ? null : <Tag tone={late ? "warn" : "neutral"}>{deadline.text}</Tag>}
        {line === undefined && kind === "notice" ? <span className={own.noticePill}>{t.noticeFirst}</span> : null}
        {extended ? <Tag tone="open">{t.extended}</Tag> : null}
        <PracticeBadge practice={practiceOf(a)} />
        {extended && extension ? <span>{extensionText(extension, whenHr)}</span> : null}
      </>}
      tools={kind === "notice" ? null : <PinButton href={`/student/radni-prostor/${encodeURIComponent(a.id)}`} label={a.title} />}
      action={
        <TaskCardLink href={appHref(base, route)} tone={action.primary ? "primary" : "secondary"}
          aria-label={t.openNamed.replace("{action}", action.label).replace("{title}", a.title)} aria-describedby={whenId}>{action.label}</TaskCardLink>
      }
      time={kind === "submitted" ? null : timeLeftOf(due, now.getTime(), timeLabels)}
      foot={foot}
    />
  );
}

/** VIZ-UPIS-KODOM: enrolling by code is a fallback, so even in an empty state it is the quiet (ghost) button, never the gold one. */
export function EnrollLink({ base }: { base: Base }) {
  const router = useRouter();
  return <Button tone="ghost" onClick={() => router.push(nextPath(base, "/student/upis-u-kolegij"))}>{t.enroll}</Button>;
}

/**
 * E-3 "Moji kolegiji": a card per course with year, seminar groups and the course's summary (Daniel 6. 12.: the tile
 * and the card are one, no separate grid above). Daniel 6. 12. (rehaul): the page lists only the courses, no task
 * rows and no "Otvori rad"; the tasks stay in Moji zadaci. Courses come from ISVU, so the enrol-by-code fallback is
 * quiet and at the foot of the page: the dashed slot, "Nešto nedostaje?" and the "Više" menu, and (only when
 * `unrecognised` says ISVU did not recognise something, which the app cannot tell yet) a notice.
 */
/** One course of "Moji kolegiji"; its name is an h3 under a semester heading and an h2 in the flat list. */
// Daniel 8. 12. (DIZ-KARTICE-KOLEGIJI): each course is the "Moji zadaci" card in its course hue: the next deadline's
// leaf, the name, one line (year, ECTS, groups, the next task and the progress), "Otvori kolegij" and the time left.
function MyCourseCard({ c, states, now, heading, revisions, submitted }: {
  revisions: ReadonlyMap<string, ReturnedWork>; submitted: ReadonlyMap<string, Submitted> | undefined;
  c: Course; states: Parameters<typeof CourseSummary>[0]["states"]; now: Date; heading: 2 | 3 }) {
  const { base } = useHost();
  const id = `kolegij-${c.id}`;
  const [open, onChange] = useReturnState("courses:card:" + c.id, false);
  const next = nextDeadline(c, states, now);
  const days = next === null ? null : daysUntil(next.dueAt, now);
  return (
    <li className={own.courseRow} data-return-row={`course:${c.id}`}><section aria-labelledby={id}>
      <TaskCard
        slot={courseSlot(c.name)}
        leaf={next === null ? null : leafOf(next.dueAt, days !== null && isNearDays(days) ? "near" : undefined)}
        title={c.name}
        expansion={{ open, onChange }}
        detailsLabel={`Zadaci · ${c.name}`}
        detailsId={`zadaci-${c.id}`}
        details={c.assignments.length ? (
          <TaskCardList label={c.name}>
            {c.assignments.map(a => <TaskItem key={a.id} a={a} course={null} returnRow revision={revisions.get(a.id)} submitted={submitted?.get(a.id) ?? null}
              kind={rowKind(a.noticeFirst, states?.get(a.id) ?? null)} now={now} />)}
          </TaskCardList>
        ) : undefined}
        heading={{ level: heading, id }}
        meta={<>
          {c.academicYear ? <span>{yearHr(c.academicYear)}</span> : null}
          {typeof c.ects === "number" ? <span>{t.ectsLabel.replace("{ects}", numberHr(c.ects))}</span> : null}
          {groupLabels(c.groups).map((g) => <span key={g}>{g}</span>)}
          <CourseSummary course={c} states={states} now={now} />
          {c.assignments.length === 0 ? <span>{messagesHr.student.assignments.noAssignments}</span> : null}
        </>}
        action={
          <TaskCardLink href={appHref(base, `/student/moji-kolegiji/${encodeURIComponent(c.id)}`)} tone="secondary"
            aria-label={t.openNamed.replace("{action}", t.openCourse).replace("{title}", c.name)}>{t.openCourse}</TaskCardLink>
        }
        time={next === null ? null : timeLeftOf(next.dueAt, now.getTime(), timeLabels)}
      />
    </section></li>
  );
}

export function MyCoursesPage({ unrecognised }: { unrecognised?: number | null }) {
  const { base } = useHost();
  const [source, retry] = useCoursesRead(true);
  const { revisions, settled } = useCourseRevisionState(source);
  const read = source?.kind === "ready" ? { ...source, ...revisionView(source.courses, source.states, revisions) } : source;
  const now = new Date();
  const shown = read !== null && read.kind === "ready";
  const focus = useAppearance().look === "Focus";
  useReturnScroll(shown && settled);
  const [target, setTarget] = useReturnState("courses:target", "");
  const groups = shown && !focus ? bySemester(read.courses) : null;
  return (
    <Frame title={home.courses} lede={home.coursesLede} align="start">
      <State read={read} retry={retry} here="/student/moji-kolegiji" base={base} />
      {shown && read.courses.length > 0 ? <CourseSearch base={base} courses={read.courses} onFocusCourse={focus ? setTarget : undefined} /> : null}
      {shown ? <UnrecognisedNotice base={base} count={unrecognised} /> : null}
      {shown && read.courses.length === 0 ? (
        <PageState kind="empty" text={t.coursesEmpty} action={<EnrollLink base={base} />} />

      ) : null}
      {shown && groups === null && read.courses.length > 0 ? (
        <FocusList items={read.courses} pager={[
          Math.max(0, read.courses.findIndex(c => c.id === target)),
          index => setTarget(read.courses[index]!.id),
        ]}>
          {courses => <TaskCardList label={home.courses}>{courses.map((c: Course) => <MyCourseCard key={c.id} c={c} states={read.states} revisions={revisions} submitted={read.submitted} now={now} heading={2} />)}</TaskCardList>}
        </FocusList>
      ) : null}
      {shown && groups !== null ? groups.map((g) => {
        const id = `semestar-${g.semester ?? "ostali"}`;
        return (
          <section key={id} className={own.semester} aria-labelledby={id}>
            <div className={own.semesterHead}>
              <h2 id={id}>{g.semester === null ? t.semesterOther : coursePageText.semester[g.semester]}</h2>
              <span className={own.semesterMeta}>{groupSummary(g.courses)}</span>
            </div>
            <TaskCardList label={g.semester === null ? t.semesterOther : coursePageText.semester[g.semester]}>
              {g.courses.map((c) => <MyCourseCard key={c.id} c={c} states={read.states} revisions={revisions} submitted={read.submitted} now={now} heading={3} />)}
            </TaskCardList>
          </section>
        );
      }) : null}
      {shown && read.courses.length > 0 ? (
        <>
          <AddCourseSlot base={base} />
          <div className={own.tools}><MissingButton base={base} /><MoreMenu base={base} /></div>
        </>
      ) : null}
    </Frame>
  );
}

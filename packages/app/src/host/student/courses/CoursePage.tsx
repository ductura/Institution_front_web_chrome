"use client";

// KOL-WEB-STRANICA (nacrt-kolegij, Daniel 6. 12., variant b): one course of the student, over student.course.get
// through src/client only. The header (year, semester, the facts from ISVU), the student's own tasks of the course
// and how the course is passed. Every value the source leaves null is left out, and a section with nothing in it
// is not drawn. States: skeleton, expired session, denied, not the caller's course (one answer), unavailable.
import { useCallback, useEffect, useState } from "react";

import { hrCount, LinkArrow, PageState } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import { studentHostHr as messagesHr } from "../i18n/messages.hr.ts";

import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { useHost } from "../../context";
import { courseSlot } from "../home/desk";
import { protoDateTime, protoToday } from "../home/format";
import { useHomeClock } from "../home/clock";
import { homeText } from "../home/messages.hr";
import { LookPage } from "../look/Look";
import look from "../look/look.module.css";
import { AnnouncementList } from "./AnnouncementList";
import { hoursLabel, numberHr, readCourseLiterature, readCoursePage, type CourseAssignment, type CourseHeader, type CoursePageRead, type LiteratureItem } from "./courseRead";
import { factsLine, type Returns } from "./course-tasks";
import { CourseMarks } from "./CourseMarks";
import { CourseMentors } from "./CourseMentors";
import { CourseRules } from "./CourseRules";
import { CourseTasks } from "./CourseTasks";
import { coursesText, coursePageText as t } from "./messages.hr";
import { yearLabel } from "./model";
import { syllabusText } from "./syllabus/messages.hr";
import { Syllabus } from "./syllabus/Syllabus";
import { usePendingReturns } from "./useCourseRevisions";
import { useStudyMarks } from "./study-marks";
import { weeklyPlanText } from "./weekly-plan/messages.hr";
import { WeeklyPlan } from "./weekly-plan/WeeklyPlan";
import styles from "./CourseSections.module.css";

const NO_RETURNS: Returns = new Map();
const home = messagesHr.student.home;

function useCoursePage(courseId: string): [CoursePageRead | null, () => void] {
  const [read, setRead] = useState<CoursePageRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readCoursePage(() => createApi(), courseId).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [courseId, attempt]);
  return [read, useCallback(() => setAttempt((n) => n + 1), [])];
}

const dayOf = (iso: string): string => { const at = Date.parse(iso); return Number.isFinite(at) ? protoToday(new Date(at)) : ""; };

function sourceLine(c: CourseHeader): string | null {
  if (c.source === null) return null;
  const when = c.retrievedAt === null ? "" : dayOf(c.retrievedAt);
  if (c.source === "isvu_public") return when === "" ? t.sourceIsvuNoDate : t.sourceIsvu.replace("{when}", when);
  return when === "" ? t.sourceTeacherNoDate : t.sourceTeacher.replace("{when}", when);
}

/** The basic facts of the course, or that they have not come yet. */
function Facts({ c }: { c: CourseHeader }) {
  const hours = hoursLabel(c.hours);
  const facts: [string, string][] = [];
  if (c.ects !== null) facts.push([t.ects, numberHr(c.ects)]);
  if (c.status !== null) facts.push([t.status, t.statuses[c.status]]);
  if (c.holder !== null) facts.push([t.holder, c.holder]);
  if (hours !== null) facts.push([t.hours, hours]);
  const source = sourceLine(c);
  return (
    <section aria-label={t.facts}>
      <h3>{t.facts}</h3>
      {facts.length === 0 && source === null ? <p>{t.factsEmpty}</p> : (
        <>
          {facts.length === 0 ? null : <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
          {source === null ? null : <p>{source}</p>}
        </>
      )}
    </section>
  );
}

function taskPath(a: CourseAssignment) {
  const work = `/student/radni-prostor/${encodeURIComponent(a.assignmentId)}`;
  return a.workState === "submitted" ? `${work}/predaja/potvrda` : work;
}

function Literature({ items }: { items: LiteratureItem[] }) {
  return (
    <section className={styles.section} aria-labelledby="kolegij-literatura">
      <div className={styles.head}>
        <h2 tabIndex={-1} id="kolegij-literatura">{t.literature}</h2>
        <span>{hrCount(items.length, [t.titleOne, t.titleMany, t.titleMany])}</span>
      </div>
      <ol className={styles.books}>
        {items.map((s) => <li key={s.id}><b>{s.title}</b>{s.detail === null ? null : <span>{s.detail}</span>}</li>)}
      </ol>
    </section>
  );
}

type Section = { readonly id: string; readonly label: string };
/** The links stand beside the text, not in it. */
const LINKS = "kolegij-vise";

/** The section the reader is in: the last one whose heading has passed the upper part of the window. */
function useCurrent(ids: string): string | undefined {
  const [current, setCurrent] = useState<string>();
  useEffect(() => {
    const find = () => {
      const passed = ids.split(" ").filter((id) => { const node = document.getElementById(id); return node !== null && node.getBoundingClientRect().top < window.innerHeight * 0.4; });
      setCurrent(passed.at(-1));
    };
    find();
    window.addEventListener("scroll", find, { passive: true });
    window.addEventListener("resize", find);
    return () => { window.removeEventListener("scroll", find); window.removeEventListener("resize", find); };
  }, [ids]);
  return current;
}

function Index({ name, sections }: { name: string; sections: readonly Section[] }) {
  const current = useCurrent(sections.filter((one) => one.id !== LINKS).map((one) => one.id).join(" "));
  return (
    <nav aria-label={name}>
      <h3 aria-hidden="true">{t.index}</h3>
      <ul>{sections.map(({ id, label }) => <li key={id}><a href={`#${id}`} aria-current={id === current ? "location" : undefined}>{label}</a></li>)}</ul>
    </nav>
  );
}

/** One line for all that the teacher has not published yet, in place of an empty section for each. */
function NotYet({ parts }: { parts: readonly (string | false)[] }) {
  const missing = parts.filter((part) => part !== false);
  if (missing.length === 0) return null;
  const last = missing.at(-1)!;
  const list = missing.length === 1 ? last : `${missing.slice(0, -1).join(", ")} ${t.notYet.nor} ${last}`;
  return <p className={`${styles.line} ${look.quiet}`} data-testid="jos-nije-objavljeno">{t.notYet.text.replace("{list}", list)}</p>;
}

type LinkKey = keyof CourseHeader["links"];

function Links({ links }: { links: CourseHeader["links"] }) {
  const shown = (Object.keys(t.links) as LinkKey[]).filter((k) => links[k] !== null);
  return shown.length === 0 ? null : (
    <section aria-labelledby={LINKS}>
      <h2 tabIndex={-1} id={LINKS}>{t.more}</h2>
      <ul>
        {shown.map((k) => <li key={k}><a href={links[k] ?? undefined} target="_blank" rel="noopener noreferrer">{t.links[k]}<LinkArrow external /></a><span>{t.linkNotes[k]}</span></li>)}
      </ul>
    </section>
  );
}

function useLiterature(courseId: string, ready: boolean): LiteratureItem[] {
  const [items, setItems] = useState<LiteratureItem[]>([]);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void readCourseLiterature(() => createApi(), courseId).then((r) => { if (live) setItems(r); });
    return () => { live = false; };
  }, [courseId, ready]);
  return items;
}

/** KOL-WEB-STRANICA: /zadaci/kolegiji/{courseId}. */
export function CoursePage({ courseId }: { courseId: string }) {
  // Reset the optional sections and jump targets together when switching courses.
  return <CourseDetail key={courseId} courseId={courseId} />;
}

function CourseDetail({ courseId }: { courseId: string }) {
  const { base } = useHost();
  const [hasPlan, setHasPlan] = useState(false);
  const [hasMaterials, setHasMaterials] = useState(false);
  const [hasSyllabus, setHasSyllabus] = useState(false);
  const [noPlan, setNoPlan] = useState(false);
  const [noSyllabus, setNoSyllabus] = useState(false);
  const [read, retry] = useCoursePage(courseId);
  const here = `/student/moji-kolegiji/${encodeURIComponent(courseId)}`;
  const ready = read !== null && read.kind === "ready" ? read.page : null;
  const literature = useLiterature(courseId, ready !== null);
  const now = useHomeClock() ?? Date.now();
  const marks = useStudyMarks();
  const slot = ready === null ? 0 : marks.colors[courseId] ?? courseSlot(ready.course.name);
  const assignments = ready?.assignments;
  const returned = assignments?.some((a) => a.workState === "returned") === true;
  const answer = usePendingReturns(returned && assignments ? assignments : null);
  const returns = answer ?? NO_RETURNS;
  // Only link a week to tasks actually available on this student's course page.
  const taskLinks = new Map(assignments?.filter((a) => a.courseId === ready?.course.courseId).map((a) => {
    const revision = a.workState === "returned";
    const due = revision ? returns.get(a.assignmentId.toLowerCase())?.dueAt : a.dueAt;
    const when = due ? protoDateTime(due) : "";
    const detail = revision ? (when ? homeText.revisionDue.replace("{due}", when) : homeText.revisionState)
      : a.workState === "submitted" ? t.submitted : when ? t.due.replace("{when}", when) : "";
    return [a.assignmentId, { href: appHref(base, taskPath(a)), detail }] as const;
  }));
  const sections: Section[] = ready === null ? [] : [
    ready.assignments.length > 0 && { id: "kolegij-zadaci", label: t.tasks },
    hasPlan && { id: "kolegij-tjedni-plan", label: weeklyPlanText.title },
    hasMaterials && { id: "kolegij-materijali", label: weeklyPlanText.materials },
    hasSyllabus && { id: "kolegij-silabus", label: syllabusText.title },
    { id: "kolegij-nastavnici", label: t.teachers },
    ready.passingRules !== null && { id: "kolegij-polaganje", label: t.passing },
    literature.length > 0 && { id: "kolegij-literatura", label: t.literature },
    Object.values(ready.course.links).some((link) => link !== null) && { id: LINKS, label: t.more },
  ].filter((one) => one !== false);
  if (read?.kind === "denied") return <div className="page"><StudentDenied base={base} here={here} /></div>;
  return (
    <LookPage title={ready?.course.name ?? t.title} back={{ href: appHref(base, "/student/moji-kolegiji"), label: t.back, inBar: true }}
      sub={ready === null ? undefined : factsLine([ready.course.semester === null ? null : t.semester[ready.course.semester], yearLabel(ready.course.academicYear)])}>
      {ready !== null ? null : (
        <div className={look.state}>
          {read === null ? <PageState kind="loading" label={coursesText.loading} /> : null}
          {read?.kind === "signedOut" ? (
            <>
              <p role="status">{coursesText.signedOut}</p>
              <p><button type="button" className={`${look.btn} ${look.main}`} onClick={() => goToSignIn(appHref(base, here))}>{coursesText.signIn}</button></p>
            </>
          ) : null}
          {read?.kind === "notFound" ? <p className={look.quiet} role="status">{t.notFound}</p> : null}
          {read?.kind === "unavailable" ? <LoadAlert title={home.unavailableHeading} body={home.unavailableBody} retry={{ label: coursesText.retry, onRetry: retry }} /> : null}
        </div>
      )}
      {ready === null ? null : (
        <div className={styles.course} data-slot={slot}>
          <CourseMarks courseId={courseId} own={courseSlot(ready.course.name)} />
          <CourseTasks courseId={courseId} assignments={ready.assignments} returns={returns} settled={!returned || answer !== null} slot={slot} now={now} base={base}>
            <AnnouncementList role="student" courseId={courseId} />
          </CourseTasks>
          <aside className={styles.rail}>
            <div>
              {sections.length < 2 ? null : <Index name={ready.course.name} sections={sections} />}
              <Links links={ready.course.links} />
              <Facts c={ready.course} />
            </div>
          </aside>
          <div className={styles.rest}>
            <WeeklyPlan courseId={courseId} role="student" onPublished={setHasPlan} onEmpty={setNoPlan} onMaterials={setHasMaterials} taskLinks={taskLinks} now={now} />
            <Syllabus courseId={courseId} onPublished={setHasSyllabus} onEmpty={setNoSyllabus} />
            <CourseMentors holder={ready.course.holder} assignments={ready.assignments} />
            {ready.passingRules === null ? null : <CourseRules rules={ready.passingRules} slot={slot} />}
            {literature.length === 0 ? null : <Literature items={literature} />}
            <NotYet parts={[noPlan && t.notYet.plan, noSyllabus && t.notYet.syllabus, ready.passingRules === null && t.notYet.passing]} />
          </div>
        </div>
      )}
    </LookPage>
  );
}

"use client";

// KOL-WEB-STRANICA (nacrt-kolegij, Daniel 6. 12., variant b): one course of the student, over student.course.get
// through src/client only. The header (year, semester, the facts from ISVU), the student's own tasks of the course
// and how the course is passed. Every value the source leaves null is left out, and a section with nothing in it
// is not drawn. States: skeleton, expired session, denied, not the caller's course (one answer), unavailable.
import { useCallback, useEffect, useState } from "react";

import { Button, LinkArrow, PageFrame, PageState, TaskCard, TaskCardLink, TaskCardList, timeLeftOf } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import { studentHostHr as messagesHr } from "../i18n/messages.hr.ts";

import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { useHost } from "../../context";
import { courseSlot } from "../home/desk";
import { protoDateTime, protoToday, relativeDateTime } from "../home/format";
import { useHomeClock } from "../home/clock";
import { leafOf, timeLabels } from "../home/taskCard";
import { hoursLabel, numberHr, pointsTotal, readCourseLiterature, readCoursePage, thresholdLabel, whenLabel, type CourseAssignment, type CourseHeader, type CoursePageCall, type CoursePageRead, type LiteratureCall, type LiteratureItem, type PassingElement, type PassingRules } from "./courseRead";
import { coursesText, coursePageText as t } from "./messages.hr";
import { TaskItem } from "./CoursesPages";
import { PreviousSubmission } from "./PreviousSubmission";
import { useReturnsFor } from "./useCourseRevisions";
import { AnnouncementList } from "./AnnouncementList";
import RequestPanel from "./extension-request/RequestPanel";
import { homeText } from "../home/messages.hr";
import { weeklyPlanText } from "./weekly-plan/messages.hr";
import { syllabusText } from "./syllabus/messages.hr";
import { WeeklyPlan } from "./weekly-plan/WeeklyPlan";
import { Syllabus } from "./syllabus/Syllabus";
import { daysUntil, isNearDays, yearLabel } from "./model";
import own from "./courses.module.css";
import page from "./coursePage.module.css";

const home = messagesHr.student.home;

function useCoursePage(courseId: string): [CoursePageRead | null, () => void] {
  const [read, setRead] = useState<CoursePageRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readCoursePage(() => createApi() as unknown as CoursePageCall, courseId).then((r) => { if (live) setRead(r); });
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

function Header({ c }: { c: CourseHeader }) {
  const hours = hoursLabel(c.hours);
  const facts: [string, string][] = [];
  if (c.ects !== null) facts.push([t.ects, numberHr(c.ects)]);
  if (c.status !== null) facts.push([t.status, t.statuses[c.status]]);
  if (c.holder !== null) facts.push([t.holder, c.holder]);
  if (hours !== null) facts.push([t.hours, hours]);
  const source = sourceLine(c);
  const term = (
    <span className={own.eyebrow}>
      <span>{yearLabel(c.academicYear)}</span>
      {c.semester === null ? null : <span>{t.semester[c.semester]}</span>}
    </span>
  );
  return (
    <section className={page.info} aria-label={t.facts}>
      {facts.length === 0 && source === null ? (
        <>{term}<p className={own.note}>{t.factsEmpty}</p></>
      ) : (
        <details>
          <summary>{term}<span>{t.facts}</span></summary>
          {facts.length > 0 && (
            <dl className={page.facts}>
              {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
          {source !== null && <p className={page.muted}>{source}</p>}
        </details>
      )}
    </section>
  );
}

function taskPath(a: CourseAssignment) {
  const work = `/student/radni-prostor/${encodeURIComponent(a.assignmentId)}`;
  return a.workState === "submitted" ? `${work}/predaja/potvrda` : work;
}

// A shortcut above the announcements. Leave the full list and any open request forms mounted.
// A returned work belongs to one group only, even when its revision deadline is near.
function CourseActions({ tasks, returns, now }: {
  tasks: CourseAssignment[]; returns: ReturnType<typeof useReturnsFor>; now: Date;
}) {
  const { base } = useHost();
  const at = now.getTime();
  const actions = tasks.flatMap(task => {
    if (task.workState === "submitted") return [];
    const revision = task.workState === "returned";
    const due = revision ? returns.get(task.assignmentId.toLowerCase())?.dueAt : task.dueAt;
    const end = due ? Date.parse(due) : NaN;
    if (!revision) {
      const open = Date.parse(task.opensAt) <= at && end >= at;
      if (!open || !isNearDays(daysUntil(task.dueAt, now))) return [];
    }
    return [{ task, revision, due, end: Number.isFinite(end) ? end : Infinity }];
  });
  if (!actions.length) return null;
  const revisions = actions.filter(a => a.revision).length;
  const soon = actions.length - revisions;
  return (
    <details className={page.actions}>
      <summary>
        <span>
          {revisions > 0 && <span>{t.forRevision} <b>{revisions}</b></span>}
          {soon > 0 && <span>{t.dueSoon} <b>{soon}</b></span>}
        </span>
      </summary>
      <ul>
        {actions.sort((a, b) => a.end - b.end).map(({ task, revision, due }) => {
          const when = due ? relativeDateTime(due, at) : "";
          return (
            <li key={task.assignmentId}>
              <a href={appHref(base, taskPath(task))}>
                <span>{task.title}</span>
                <span>{revision ? homeText.next.revise : t.open[task.workState]}
                  {due && when && <> · <time dateTime={due}>{t.due.replace("{when}", when)}</time></>}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

// Daniel 8. 12. (DIZ-KARTICE-KOLEGIJI): each task of the course is the "Moji zadaci" card in the course's hue: the
// deadline's leaf, the title, one line (the deadline, and the state or that it passed), the link and the time left.
function TaskRow({ a, slot, now }: { a: CourseAssignment; slot: number; now: Date }) {
  const { base } = useHost();
  const done = a.workState === "submitted";
  const days = done ? null : daysUntil(a.dueAt, now);
  const late = days !== null && Date.parse(a.dueAt) < now.getTime();
  const route = taskPath(a);
  const action = t.open[a.workState];
  const whenId = `rok-${a.assignmentId}`;
  const tone = late ? "late" : days !== null && isNearDays(days) ? "near" : undefined;
  return (
    <TaskCard as="li" slot={slot} leaf={leafOf(a.dueAt, tone)} title={a.title} metaId={whenId}
      meta={<>
        <span>{t.due.replace("{when}", protoDateTime(a.dueAt))}</span>
        {done ? <span>{t.submitted}</span>
          : late ? <span data-tone="late">{coursesText.deadlinePassed.replace("{date}", dayOf(a.dueAt))}</span> : null}
      </>}
      action={
        <TaskCardLink href={appHref(base, route)} tone={done ? "secondary" : "primary"}
          aria-label={t.openNamed.replace("{action}", action).replace("{title}", a.title)} aria-describedby={whenId}>{action}</TaskCardLink>
      }
      time={done ? null : timeLeftOf(a.dueAt, now.getTime(), timeLabels)}
      // NF-S-PRODULJ-WEB: "Zatraži produljenje" opens in place under a task that is still open; once the deadline
      // has passed the same place asks for a late submission (ARH-E1).
      details={done ? undefined : <RequestPanel assignmentId={a.assignmentId} kind={late ? "late_exception" : "extension"} dueAt={a.dueAt} />}
      detailsLabel={done ? undefined : (late ? t.requestDetailsLate : t.requestDetails).replace("{title}", a.title)} detailsId={done ? undefined : `zahtjev-${a.assignmentId}`}
    />
  );
}

function Tasks({ assignments, slot, now, returns }: { assignments: CourseAssignment[]; slot: number; now: Date; returns: ReturnType<typeof useReturnsFor> }) {
  // The course contract distinguishes a live return from a resubmission. Never reuse
  // the original task deadline if the revision deadline cannot be read.
  const done = assignments.filter((a) => a.workState === "submitted").length;
  return (
    <section className={page.tasks} aria-labelledby="kolegij-zadaci">
      <div className={page.head}>
        <h2 tabIndex={-1} className={page.target} id="kolegij-zadaci">{t.tasks}</h2>
        {assignments.length === 0 ? null : <span className={page.muted}>{t.tasksDone.replace("{n}", String(done)).replace("{total}", String(assignments.length))}</span>}
      </div>
      {assignments.length === 0 ? <p className={own.note}>{t.noTasks}</p> : (
        <TaskCardList label={t.tasks}>{assignments.map((a) => a.workState === "returned"
          ? <TaskItem key={a.assignmentId} kind="work" course={null} slot={slot} now={now}
              a={{ id: a.assignmentId, title: a.title, noticeFirst: false, dueAt: a.dueAt }}
              foot={<PreviousSubmission task={a} returnedAt={returns.get(a.assignmentId.toLowerCase())?.createdAt} />}
              revision={returns.get(a.assignmentId.toLowerCase()) ?? { dueAt: null }} />
          : <TaskRow key={a.assignmentId} a={a} slot={slot} now={now} />)}</TaskCardList>
      )}
    </section>
  );
}

/**
 * Daniel 8. 12. (DIZ-KARTICE-KOLEGIJ-STUDENT): each element of the check is a card in the course's hue, its date on
 * the leaf; points, share, threshold and the week on the line under the name. The sum and the pass mark follow the
 * cards. Literature and links stay plain lines, as the undated facts of the process summary do.
 */
function ElementCard({ e, slot }: { e: PassingElement; slot: number }) {
  // The leaf is hidden from screen readers, so they hear the whole label (week and date) in place of the week alone.
  const full = whenLabel(e);
  const seen = e.date === null ? full : e.week === null ? null : t.week.replace("{n}", String(e.week));
  const when = seen === full ? <span>{full}</span>
    : <>{seen === null ? null : <span aria-hidden="true">{seen}</span>}<span className="visually-hidden">{full}</span></>;
  return (
    <TaskCard as="li" slot={slot} leaf={e.date === null ? null : leafOf(`${e.date}T12:00:00Z`)} title={e.name ?? t.element}
      meta={<>
        {e.points === null ? null : <span>{t.pointsOf.replace("{v}", numberHr(e.points))}</span>}
        {e.sharePercent === null ? null : <span>{t.shareOf.replace("{v}", `${numberHr(e.sharePercent)} %`)}</span>}
        <span>{t.thresholdOf.replace("{v}", e.threshold === null ? t.noThreshold : thresholdLabel(e.threshold))}</span>
        {full === null ? null : when}
      </>}
    />
  );
}

function Passing({ rules, slot }: { rules: PassingRules; slot: number }) {
  const total = pointsTotal(rules.elements);
  const sum = [total === null ? null : `${t.total} ${numberHr(total)}`, rules.passThreshold === null ? null : t.toPass.replace("{v}", thresholdLabel(rules.passThreshold))].filter((x): x is string => x !== null);
  const who = rules.enteredByRole === null ? null : t.enteredBy[rules.enteredByRole];
  const when = rules.enteredAt === null ? "" : dayOf(rules.enteredAt);
  const entered = who === null ? null : when === "" ? t.entered.replace("{who}", who) : t.enteredAt.replace("{who}", who).replace("{when}", when);
  const terms: [string, string][] = [];
  if (rules.signatureCondition !== null) terms.push([t.signature, rules.signatureCondition]);
  if (rules.examCondition !== null) terms.push([t.exam, rules.examCondition]);
  if (rules.partialValidity !== null) terms.push([t.validity, rules.partialValidity]);
  return (
    <section className={own.course} aria-labelledby="kolegij-polaganje">
      <div className={page.head}>
        <h2 tabIndex={-1} className={page.target} id="kolegij-polaganje">{t.passing}</h2>
        {entered === null ? null : <span className={page.muted}>{entered}</span>}
      </div>
      {rules.elements.length === 0 ? null : (
        <>
          <TaskCardList label={t.elements}>{rules.elements.map((e, i) => <ElementCard key={i} e={e} slot={slot} />)}</TaskCardList>
          {sum.length === 0 ? null : <p className={page.sum}>{sum.join(", ")}</p>}
        </>
      )}
      {rules.elements.length === 0 && rules.passThreshold !== null ? <p className={own.note}>{t.toPass.replace("{v}", thresholdLabel(rules.passThreshold))}</p> : null}
      {terms.length === 0 && rules.gradeScale.length === 0 ? null : (
        <div className={page.terms}>
          {terms.map(([k, v]) => <div key={k} className={page.term}><h3>{k}</h3><p>{v}</p></div>)}
          {rules.gradeScale.length === 0 ? null : (
            <div className={page.term}>
              <h3>{t.grades}</h3>
              <ul className={page.scale}>
                {rules.gradeScale.map((g) => <li key={g.grade}>{g.minPoints === null ? null : <>{numberHr(g.minPoints)} </>}<b>{t.gradeNames[g.grade]}</b></li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** DIZ-KOLEGIJ-STRANICA: no rules entered yet; the section stays, so the student knows where they will be. */
function PassingEmpty() {
  return (
    <section className={own.course} aria-labelledby="kolegij-polaganje">
      <h2 tabIndex={-1} className={page.target} id="kolegij-polaganje">{t.passing}</h2>
      <p className={own.note}>{t.passingEmpty}</p>
    </section>
  );
}

function Literature({ items }: { items: LiteratureItem[] }) {
  const unit = items.length % 10 === 1 && items.length % 100 !== 11 ? t.titleOne : t.titleMany;
  return (
    <section className={own.course} aria-labelledby="kolegij-literatura">
      <div className={page.head}>
        <h2 tabIndex={-1} className={page.target} id="kolegij-literatura">{t.literature}</h2>
        <span className={page.muted}>{t.literatureCount.replace("{n}", String(items.length)).replace("{unit}", unit)}</span>
      </div>
      <ol className={page.lit}>
        {items.map((s) => <li key={s.id}><b>{s.title}</b>{s.detail === null ? null : <span className={page.muted}>{s.detail}</span>}</li>)}
      </ol>
    </section>
  );
}

function Links({ shown, links }: { shown: LinkKey[]; links: CourseHeader["links"] }) {
  return (
    <section className={own.course} aria-labelledby="kolegij-vise">
      <h2 tabIndex={-1} className={page.target} id="kolegij-vise">{t.more}</h2>
      <ul className={page.links}>
        {shown.map((k) => <li key={k}><a href={links[k] ?? undefined} target="_blank" rel="noopener noreferrer">{t.links[k]}<LinkArrow external /></a><span className={page.muted}>{t.linkNotes[k]}</span></li>)}
      </ul>
    </section>
  );
}

type LinkKey = keyof CourseHeader["links"];

/** Literature and links side by side (one column when narrow); each is left out when empty. */
function Reading({ literature, links }: { literature: LiteratureItem[]; links: CourseHeader["links"] }) {
  const shown = (Object.keys(t.links) as LinkKey[]).filter((k) => links[k] !== null);
  if (literature.length === 0 && shown.length === 0) return null;
  return (
    <div className={literature.length > 0 && shown.length > 0 ? page.duo : page.one}>
      {literature.length === 0 ? null : <Literature items={literature} />}
      {shown.length === 0 ? null : <Links shown={shown} links={links} />}
    </div>
  );
}

function useLiterature(courseId: string, ready: boolean): LiteratureItem[] {
  const [items, setItems] = useState<LiteratureItem[]>([]);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void readCourseLiterature(() => createApi() as unknown as LiteratureCall, courseId).then((r) => { if (live) setItems(r); });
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
  const [read, retry] = useCoursePage(courseId);
  const here = `/student/moji-kolegiji/${encodeURIComponent(courseId)}`;
  const ready = read !== null && read.kind === "ready" ? read.page : null;
  const literature = useLiterature(courseId, ready !== null);
  const now = new Date(useHomeClock() ?? Date.now());
  const slot = ready === null ? 0 : courseSlot(ready.course.name);
  const assignments = ready?.assignments;
  const returns = useReturnsFor(assignments?.some(a => a.workState === "returned") ? assignments : null);
  const hasLinks = ready && Object.values(ready.course.links).some(link => link !== null);
  // Only link a week to tasks actually available on this student's course page.
  const taskLinks = new Map(assignments?.filter(a => a.courseId === ready?.course.courseId).map(a => {
    const revision = a.workState === "returned";
    const due = revision ? returns.get(a.assignmentId.toLowerCase())?.dueAt : a.dueAt;
    const when = due ? protoDateTime(due) : "";
    const detail = revision ? (when ? homeText.revisionDue.replace("{due}", when) : homeText.revisionState)
      : a.workState === "submitted" ? t.submitted : when ? t.due.replace("{when}", when) : "";
    return [a.assignmentId, { href: appHref(base, taskPath(a)), detail }] as const;
  }));
  return (
    <PageFrame title={ready?.course.name ?? t.title} back={{ href: appHref(base, "/student/moji-kolegiji"), label: t.back }}>
      {read === null ? <PageState kind="loading" label={coursesText.loading} /> : null}
      {read?.kind === "signedOut" ? (
        <div className={`${own.card} ${own.center}`}>
          <p className={own.note} role="status">{coursesText.signedOut}</p>
          <Button onClick={() => goToSignIn(appHref(base, here))}>{coursesText.signIn}</Button>
        </div>
      ) : null}
      {read?.kind === "denied" ? <StudentDenied base={base} here={here} /> : null}
      {read?.kind === "notFound" ? <PageState kind="empty" text={t.notFound} /> : null}
      {read?.kind === "unavailable" ? <LoadAlert title={home.unavailableHeading} body={home.unavailableBody} retry={{ label: coursesText.retry, onRetry: retry }} /> : null}
      {ready === null ? null : (
        <>
          <Header c={ready.course} />
          {ready.assignments.length || hasPlan || hasSyllabus || literature.length || hasLinks ? (
            <nav className={page.jumps} aria-label={ready.course.name}>
              {ready.assignments.length > 0 && <a href="#kolegij-zadaci">{t.tasks}</a>}
              {hasPlan && <a href="#kolegij-tjedni-plan">{weeklyPlanText.title}</a>}
              {hasMaterials && <a href="#kolegij-materijali">{weeklyPlanText.materials}</a>}
              {hasSyllabus && <a href="#kolegij-silabus">{syllabusText.title}</a>}
              <a href="#kolegij-polaganje">{t.passing}</a>
              {literature.length > 0 ? <a href="#kolegij-literatura">{t.literature}</a> : null}
              {hasLinks ? <a href="#kolegij-vise">{t.more}</a> : null}
            </nav>
          ) : null}
          <CourseActions tasks={ready.assignments.filter(a => a.courseId === ready.course.courseId)} returns={returns} now={now} />
          <AnnouncementList role="student" courseId={courseId} />
          <Tasks assignments={ready.assignments} slot={slot} now={now} returns={returns} />
          <WeeklyPlan courseId={courseId} role="student" onPublished={setHasPlan} onMaterials={setHasMaterials} taskLinks={taskLinks} />
          <Syllabus courseId={courseId} onPublished={setHasSyllabus} />
          {ready.passingRules === null ? <PassingEmpty /> : <Passing rules={ready.passingRules} slot={slot} />}
          <Reading literature={literature} links={ready.course.links} />
        </>
      )}
    </PageFrame>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog, hrCount, Select } from "@ductura/ui";
import { appHref } from "../../../../../../src/components/shell/nav";
import { createApi } from "../../../../../../src/client/api";
import { readAssignmentVersion } from "../../../../../../src/client/teacher-assignment";
import { readMentorshipRequests, type MentorshipCall, type MentorshipRequest } from "../../../../../../src/client/mentorship-requests";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import { useReturnState } from "../../shared/return-state";
import { relativeDateTime } from "../../student/home/format";
import { readEntries, readPlacements, type Placement } from "../practice-journal/read";
import { readCalendar, type CalendarRead } from "../calendar/port";
import { addDays, dayText, groupByDay, itemHref, metaText, rangeOf, timeText, weekdayText, weekStart } from "../calendar/model";
import { loadAggregate, type AggregateView } from "../course-aggregate/model";
import { courseAggregatePort } from "../course-aggregate/port";
import { AnnouncementComposer, useAnnouncementDraft } from "../n04/announcements/CourseAnnouncements";
import { waitingFor } from "../practice-journal/model";
import { coursePagePath, nextDeadline, taskPaths } from "./model";
import { assignmentCardMessages as t } from "./messages.hr";
import { useReviewLedger } from "./review-ledger";
import { reviewQueue, type ReviewRow } from "./dashboard-queue";
import { DashboardSection } from "./DashboardSection";
import ui from "./TeacherDashboard.module.css";

type Courses = { courses: readonly TeacherCourse[] };
const calendar = "/nastavnik/kalendar";
const mentoring = "/nastavnik/radovi-uz-mentora";
const todayOf = (now: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zagreb" }).format(now);

export function NewAnnouncement({ courses }: Courses) {
  const [chosen, select] = useState<string>();
  const course = courses.find(c => c.id === chosen) ?? courses[0];
  const selected = course?.id;
  // The dialog unmounts on close. Keep drafts on this page, not in browser storage.
  const { draftKey, draft, setDraft } = useAnnouncementDraft(selected);
  const resume = Boolean(draft.title.trim() || draft.body.trim());
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const close = () => { if (!sending) setOpen(false); };
  return <>
    <button className="btn" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>{resume ? "Nastavi objavu" : <><span aria-hidden="true">＋ </span>Nova objava</>}</button>
    <Dialog sheet title="Nova objava" open={open} dismissible={!sending} onClose={close}>
      {open && <div className={ui.compose}>
        <Select label="Kolegij" value={selected} disabled={sending} onChange={event => { if (!sending) select(event.target.value); }}
          options={courses.map(c => ({ value: c.id, label: c.name + ", " + c.academicYear }))} />
        {selected && <AnnouncementComposer key={draftKey} courseId={selected} courseName={course?.name}
          draft={draft} setDraft={setDraft} closeComposer={close} onBusyChange={setSending} />}
      </div>}
    </Dialog>
  </>;
}

function Week({ today }: { today: string }) {
  const { base } = useHost();
  const [selected, select] = useReturnState("teacher-courses:day", today);
  const [read, setRead] = useState<CalendarRead | null>(null);
  const [attempt, retry] = useState(0);
  const first = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const day = days.includes(selected) ? selected : today;
  const fullDay = appHref(base, calendar) + "?dan=" + day;
  useEffect(() => {
    let live = true;
    setRead(null);
    void readCalendar(rangeOf(first, "week")).then(result => { if (live) setRead(result); });
    return () => { live = false; };
  }, [first, attempt]);
  const month = new Intl.DateTimeFormat("hr-HR", { month: "long", timeZone: "UTC" }).format(new Date(day));
  const entries = read?.kind === "ready" ? groupByDay(read.items).find(group => group.day === day)?.items ?? [] : null;
  return <DashboardSection className={ui.week} label="Ovaj tjedan"
    title={month.charAt(0).toUpperCase() + month.slice(1)}
    action={<a href={fullDay}>Kalendar <span aria-hidden="true">→</span></a>}>
    <div className={ui.days}>{days.map(d =>
      <button key={d} type="button" onClick={() => select(d)} aria-label={weekdayText(d).slice(0, 2) + " " + Number(d.slice(-2)) + ", " + weekdayText(d) + " " + dayText(d)}
        aria-pressed={day === d} aria-current={d === today ? "date" : undefined}>
        <small>{weekdayText(d).slice(0, 2)}</small>{" "}{Number(d.slice(-2))}
      </button>)}</div>
    <div aria-live="polite">
      {!read ? <p>Učitavanje rasporeda…</p> : entries === null ?
        <p>Raspored nije dostupan. <button type="button" onClick={() => retry(n => n + 1)}>Pokušaj ponovno</button></p> :
        entries.length === 0 ? <p>Nema obveza za odabrani dan.</p> :
        entries.slice(0, 3).map((item, index) => <a className={ui.event} key={index} title={metaText(item)} href={appHref(base, item.kind === "assignment_due" && item.assignmentId ? taskPaths(item.assignmentId).fastPath : itemHref(item))}>
          <time dateTime={item.at}>{timeText(item.at)}</time>
          <span>{item.title}<small>{item.courseName ?? metaText(item)}</small></span>
        </a>)}
      {entries && entries.length > 3 && <a href={fullDay}>Sve obveze ({entries.length})</a>}
    </div>
  </DashboardSection>;
}

const digits = (n: number | null) => n === null ? "–" : String(n).padStart(2, "0");

export function UpcomingDeadlines({ courses, now }: Courses & { now: number }) {
  const { base } = useHost();
  const due = courses.flatMap(course => course.assignments.map(task => ({
    course, task, at: Date.parse(task.dueAt),
  }))).filter(item => item.at >= now).sort((a, b) => a.at - b.at);
  return <section aria-label="Najbliži rokovi">
    <details className={ui.due}>
      <summary className={ui.row}><b>{digits(due.length)}</b><span>Predstojeći rokovi
        <small>{due[0] ? due[0].task.title + ", " + relativeDateTime(due[0].task.dueAt, now) : "Nema novih rokova"}</small></span>
        <i aria-hidden="true">⌄</i>
      </summary>
      {due.slice(0,3).map(({course,task}) => <a className={ui.choice} key={course.id + ":" + task.id} href={appHref(base, taskPaths(task.id).fastPath)}>
        {course.name}, {task.title} <time dateTime={task.dueAt}>{relativeDateTime(task.dueAt, now)}</time>
      </a>)}
      <a className={ui.choice} href={appHref(base, calendar)}>Otvori kalendar</a>
    </details>
  </section>;
}

type Journals = {
  unsigned: Placement[];
  check: Placement[];
  incomplete: boolean;
};

function Priorities({ courses }: Courses) {
  const { base } = useHost();
  const ledger = useReviewLedger();
  const [attempt, retry] = useState(0);
  const [requests, setRequests] = useState<readonly MentorshipRequest[] | null>();
  const [journals, setJournals] = useState<Journals>();
  const [review, setReview] = useState<Awaited<ReturnType<typeof reviewQueue>>>();
  const [checking, setChecking] = useState(false);
  const journalHref = appHref(base, mentoring + "/dnevnik-prakse");
  const inbox = appHref(base, mentoring) + "#zahtjevi";
  useEffect(() => {
    let live = true;
    const call = createApi();
    setRequests(undefined);
    setJournals(undefined);
    setReview(undefined);
    void readMentorshipRequests(call as unknown as MentorshipCall).then(r => {
      if (live) setRequests(r.kind === "ready" ? r.requests : null);
    });
    void readPlacements(call).then(r => {
      if (!live) return;
      const nonempty = r.kind === "ok" ? r.placements.filter(p => p.entryCount > 0) : [];
      setJournals({
        unsigned: nonempty.filter(p => p.signedThrough === null),
        check: nonempty.filter(p => p.signedThrough !== null),
        incomplete: r.kind !== "ok",
      });
    });
    void reviewQueue(courses, Date.now(), call, ledger, () => live).then(result => {
      if (live) setReview(result);
    });
    return () => { live = false; };
  }, [attempt, courses, ledger]);

  // A signature date alone cannot tell whether a later correction still needs a signature.
  // Read journal entries only on demand and in small batches.
  async function checkSignatures(current: Journals) {
    if (checking) return;
    setChecking(true);
    const call = createApi();
    const batch = current.check.slice(0, 3);
    const answers = await Promise.all(batch.map(p => readEntries(call, p.placementId)));
    const extra = batch.filter((_, i) => {
      const r = answers[i];
      return r?.kind === "ok" && waitingFor(r.entries, r.signoffs).length > 0;
    });
    setJournals(old => old !== current ? old : {
      unsigned: [...old.unsigned, ...extra], check: old.check.slice(batch.length),
      incomplete: old.incomplete || answers.some(r => r.kind !== "ok"),
    });
    setChecking(false);
  }

  const busy = !review || requests === undefined || !journals;
  const failed = review?.incomplete || requests === null || journals?.incomplete;
  const waiting = journals?.unsigned ?? [];
  const work = (row: ReviewRow) => <a key={row.assignmentId} className={ui.row}
    href={appHref(base, taskPaths(row.assignmentId).fastPath) + "&student=" + encodeURIComponent(row.student)}>
    <b title={row.count === null ? "Otvori predane radove" : "Nepregledani radovi"}>{digits(row.count)}</b>
    <span>Pregled radova<small>{row.title}</small></span><i aria-hidden="true">→</i></a>;
  const journal = (p: Placement) => <a className={ui.row} key={p.placementId} href={journalHref + "#praksa-" + p.placementId}>
    <b>01</b><span>Dnevnik za potpis<small>{p.organisationName}</small></span><i aria-hidden="true">→</i></a>;
  const rows = review?.rows ?? [];
  const remaining = Math.max(0, rows.length - 1) + Math.max(0, waiting.length - 1);
  return <DashboardSection label="Na redu" title="Na redu" action={<small>Danas</small>}>
    {rows[0] && work(rows[0])}
    {requests?.length ? <a className={ui.row} href={inbox}><b>{digits(requests.length)}</b>
      <span>{requests.length === 1 ? "Zahtjev za mentorstvo" : "Zahtjevi za mentorstvo"}<small>{requests[0]?.studentName || "Pregled zahtjeva studenata"}</small></span><i aria-hidden="true">→</i></a> : null}
    {waiting[0] && journal(waiting[0])}
    {remaining > 0 && <details><summary className={ui.choice}>Ostale obveze ({remaining})</summary>
      {rows.slice(1).map(work)}{waiting.slice(1).map(journal)}
    </details>}
    {busy && <p role="status">Učitavanje obveza…</p>}
    {!busy && !failed && !rows.length && !requests?.length && !waiting.length && !journals.check.length &&
      <p role="status">Nema obveza za danas.</p>}
    {journals?.check.length ? <button className="btn secondary small" type="button" disabled={checking}
      onClick={() => void checkSignatures(journals)}>{checking ? "Provjera potpisa…" : "Provjeri potpise u dnevnicima"}</button> : null}
    {failed && <div>
      <p role="status">Neke obveze nisu dostupne.</p>
      {review?.incomplete && <a className={ui.choice} href={appHref(base, "/nastavnik/brz-put")}>Otvori Brzi put</a>}
      {requests === null && <a className={ui.choice} href={inbox}>Otvori zahtjeve za mentorstvo</a>}
      {journals?.incomplete && <a className={ui.choice} href={journalHref}>Otvori dnevnike prakse</a>}
      <button className="btn secondary small" type="button" disabled={busy || checking} onClick={() => retry(n => n + 1)}>Pokušaj ponovno</button>
    </div>}
  </DashboardSection>;
}

export function TeacherDashboard({ courses, now }: Courses & { now: number }) {
  return <div className={ui.layout}>
    <Priorities courses={courses} />
    {courses.length > 0 && <DashboardSection className={ui.catalogue} label="Kolegiji"
      title={<>Kolegiji <b>{courses.length}</b></>}
      action={<div className={ui.legend}><span>Predano</span><span>U pisanju</span><span>Nije započelo</span></div>}>
      {courses.map(course => <CourseRow key={course.id} course={course} now={now} />)}
    </DashboardSection>}
    <Week today={todayOf(now)} />
  </div>;
}

/** Only visible groups read a summary. Stop checking flags at the first non-practice task.
 * The aggregate endpoint is course-scoped and the same suppression rules apply as on N-05. */
function CourseRow({ course, now }: { course: TeacherCourse; now: number }) {
  const { base } = useHost();
  const due = nextDeadline(course, now);
  const node = useRef<HTMLElement>(null);
  const [view, setView] = useState<AggregateView | null>(null);
  useEffect(() => {
    let live = true;
    setView(null);
    async function read() {
      for (const task of course.assignments) {
        const flag = await readAssignmentVersion(task.id);
        if (!live || flag.kind !== "ready") return;
        if (flag.value.isPractice) continue;
        const result = await loadAggregate(courseAggregatePort(), course.id, [{ assignmentId: task.id }]);
        if (live) setView(result);
        return;
      }
    }
    const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        observer?.disconnect();
        void read().catch(() => undefined);
      }
    }) : null;
    if (node.current && observer) observer.observe(node.current);
    return () => { live = false; observer?.disconnect(); };
  }, [course]);
  const submitted = view?.kind === "ready" ? view.measures[0] : null;
  return <a className={ui.course} href={appHref(base, coursePagePath(course.id))}>
    <span>{course.name}<small>{view?.kind === "ready" ? hrCount(view.students, [t.students.one, t.students.few, t.students.many]) : course.academicYear}</small></span>
    <small className={ui.meter} ref={node}>
      {view?.kind === "ready" && submitted?.shown ?
        <><i role="img" aria-label={view.chartAlt}>{view.measures.map(m => m.shown && <i key={m.key} style={{flex: m.count}} />)}</i>
          {submitted.count} od {view.students} predano</> :
        hrCount(course.assignments.length, t.taskForms)}
    </small>
    <small className={ui.date}>{due ? new Intl.DateTimeFormat("hr-HR", {
      day: "numeric", month: "long", timeZone: "Europe/Zagreb",
    }).format(new Date(due.dueAt)) : "Bez roka"}</small>
    <i aria-hidden="true">→</i>
  </a>;
}

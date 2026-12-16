"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog, hrCount, Select } from "@ductura/ui";
import { appHref } from "../../../../../../src/components/shell/nav";
import { createApi } from "../../../../../../src/client/api";
import { readAssignmentVersion } from "../../../../../../src/client/teacher-assignment";
import { readMentorshipRequests, type MentorshipCall } from "../../../../../../src/client/mentorship-requests";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import { useReturnState } from "../../shared/return-state";
import { relativeDateTime } from "../../student/home/format";
import { readEntries, readPlacements } from "../practice-journal/read";
import { readCalendar, type CalendarRead } from "../calendar/port";
import { addDays, dayText, groupByDay, itemHref, metaText, rangeOf, timeText, weekdayText, weekStart } from "../calendar/model";
import { loadAggregate, type AggregateView } from "../course-aggregate/model";
import { courseAggregatePort } from "../course-aggregate/port";
import CourseAnnouncements from "../n04/announcements/CourseAnnouncements";
import { waitingFor } from "../practice-journal/model";
import { coursePagePath, nextDeadline, taskPaths } from "./model";
import { assignmentCardMessages as t } from "./messages.hr";
import ui from "./TeacherDashboard.module.css";

type Courses = { courses: readonly TeacherCourse[] };
const calendar = "/nastavnik/kalendar";
const mentoring = "/nastavnik/radovi-uz-mentora";
const todayOf = (now: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zagreb" }).format(now);

export function NewAnnouncement({ courses }: Courses) {
  const [chosen, select] = useState<string>();
  const selected = courses.find(c => c.id === chosen)?.id ?? courses[0]?.id;
  const [open, setOpen] = useState(false);
  return <>
    <button className="btn" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}><span aria-hidden="true">＋ </span>Nova objava</button>
    <Dialog sheet title="Nova objava" open={open} onClose={() => setOpen(false)}>
      {open && <div className={ui.compose}>
        <Select label="Kolegij" value={selected} onChange={event => select(event.target.value)}
          options={courses.map(c => ({ value: c.id, label: c.name + ", " + c.academicYear }))} />
        {selected && <CourseAnnouncements key={selected} courseId={selected} closeComposer={() => setOpen(false)} />}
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
  return <section className={ui.week} aria-label="Ovaj tjedan">
    <div className={ui.line}><h2>{month.charAt(0).toUpperCase() + month.slice(1)}</h2>
      <a href={fullDay}>Kalendar <span aria-hidden="true">→</span></a>
    </div>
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
          <span>{item.title}</span>
        </a>)}
      {entries && entries.length > 3 && <a href={fullDay}>Sve obveze ({entries.length})</a>}
    </div>
  </section>;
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
      {due.slice(0,3).map(({course,task}) => <a className={ui.choice} key={task.id} href={appHref(base, taskPaths(task.id).fastPath)}>
        {course.name}, {task.title} <time dateTime={task.dueAt}>{relativeDateTime(task.dueAt, now)}</time>
      </a>)}
      <a className={ui.choice} href={appHref(base, calendar)}>Otvori kalendar</a>
    </details>
  </section>;
}

export function TeacherDashboard({ courses, now }: Courses & { now: number }) {
  const { base } = useHost();
  const [requests, setRequests] = useState<{ count: number; name?: string | null } | null>(null);
  const [journal, setJournal] = useState<{ count: number; id?: string; label?: string } | null>(null);
  const [counts, setCounts] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    const call = createApi();
    void readMentorshipRequests(call as unknown as MentorshipCall).then(r => {
      if (live && r.kind === "ready") setRequests({ count: r.requests.length, name: r.requests[0]?.studentName ?? null });
    });
    void readPlacements(call).then(async r => {
      if (!live || r.kind !== "ok") return;
      const candidate = r.placements.find(p => p.entryCount > 0 && !p.signedThrough)
        ?? r.placements.find(p => p.entryCount > 0);
      setJournal({ count: r.placements.length });
      if (!candidate) return;
      const read = await readEntries(call, candidate.placementId);
      if (!live || read.kind !== "ok") return;
      const pending = waitingFor(read.entries, read.signoffs);
      const hours = pending.reduce((total, entry) => total + entry.hours, 0);
      if (pending.length) setJournal({ count: 1, id: candidate.placementId,
        label: candidate.organisationName + ", " + hours.toLocaleString("hr-HR") + " h" });
    });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    let live = true;
    setCounts(null);
    const ids = [...new Set(courses.flatMap(c => c.assignments.map(a => a.id)))];
    async function read() {
      const result = new Map<string, number>();
      for (let i = 0; live && i < ids.length; i += 500) {
        const response = await createApi()("teacher.assignment-submissions.post", {
          params: undefined, query: undefined, body: { assignmentIds: ids.slice(i, i + 500) },
        });
        if (!response.ok) return;
        for (const a of response.body.assignments) {
          result.set(a.assignmentId.toLowerCase(), a.submissions.filter(s => s.submitted).length);
        }
      }
      if (live) setCounts(result);
    }
    void read().catch(() => undefined);
    return () => { live = false; };
  }, [courses]);
  const tasks = courses.flatMap(c => c.assignments).sort((a, b) => {
    const x = Date.parse(a.dueAt) - now, y = Date.parse(b.dueAt) - now;
    return (x < 0 ? 1 : 0) - (y < 0 ? 1 : 0) || Math.abs(x) - Math.abs(y);
  });
  const task = tasks.find(a => counts?.get(a.id.toLowerCase())) ?? tasks.find(a => !counts?.has(a.id.toLowerCase()));
  return <>
    <div className={ui.layout}>
      <section aria-label="Na redu">
        <div className={ui.line}><h2>Na redu</h2><small>Danas</small></div>
        {task && <a className={ui.row} href={appHref(base, taskPaths(task.id).fastPath)}>
          <b title="Predani radovi">{digits(counts?.get(task.id.toLowerCase()) ?? null)}</b>
          <span>Pregled radova<small>{task.title}</small></span><i aria-hidden="true">→</i></a>}
        {requests?.count !== 0 && <a className={ui.row} href={appHref(base, mentoring) + "#zahtjevi"}><b>{digits(requests?.count ?? null)}</b>
          <span>{requests?.count === 1 ? "Zahtjev za mentorstvo" : "Zahtjevi za mentorstvo"}<small>{requests?.name || "Pregled zahtjeva studenata"}</small></span><i aria-hidden="true">→</i></a>}
        {journal?.count !== 0 && <a className={ui.row} href={appHref(base, mentoring + "/dnevnik-prakse") + (journal?.id ? "#praksa-" + journal.id : "")}><b>{digits(journal?.count ?? null)}</b>
          <span>{journal?.id ? "Dnevnik za potpis" : "Dnevnici prakse"}<small>{journal?.label ?? "Pregled zapisa i potpisa"}</small></span><i aria-hidden="true">→</i></a>}
        {!task && requests?.count === 0 && journal?.count === 0 && <p>Nema obveza za danas.</p>}
      </section>
      <Week today={todayOf(now)} />
    </div>
    <div className={ui.line}>
      <h2>Kolegiji <b>{courses.length}</b></h2>
      <div className={ui.legend}><span>Predano</span><span>U pisanju</span><span>Nije započelo</span></div>
    </div>
    {courses.map(course => <CourseRow key={course.id} course={course} now={now} />)}
  </>;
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

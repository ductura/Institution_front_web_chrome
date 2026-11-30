"use client";

import { SearchField, SegmentedControl, hrCount } from "@ductura/ui";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { messagesHr as webHr } from "../../lib/i18n/messages.hr";
import { zagrebParts } from "../summary/zagreb-time.ts";

import {
  counts,
  deskCourses,
  groupByCourse,
  groupByDue,
  isUrgent,
  matchesFilter,
  narrow,
  nextDeadline,
  relativeDue,
  shortDay,
  academicYearHr,
  teacherLine,
  workHref,
  type Bucket,
  type DeskCourse,
  type DeskFilter,
  type DeskGrouping,
  type DeskTask,
} from "./assignments-desk";
import styles from "./AssignmentsDesk.module.css";
import type { MyCourse } from "./my-assignments-read";

// VIZ-MOJI-ZADACI: the glass list of /zadaci. Only what student.assignments.get gives:
// deadline (the extended one in force), teachers, notice state, kind of work. Nothing else is drawn.
const t = webHr.student.desk;
const home = webHr.student.home;
const workTypes = webHr.teacher.assignment.workTypes as Record<string, string>;

const BUCKET_TEXT: Record<Bucket, string> = {
  urgent: t.bucketUrgent,
  week: t.bucketWeek,
  later: t.bucketLater,
  past: t.bucketPast,
};

/** `30. studenoga 2026. u 23:59`; a time that cannot be read is left out, never shown raw. */
function fullDue(iso: string): string | null {
  const parts = zagrebParts(iso);
  return parts === null ? null : `${parts.date} u ${parts.time}`;
}

/** The count in a capsule rolls through a registered integer property; the real number stays for assistive technology. */
function Num({ n }: { n: number }) {
  // Set through the CSSOM, not a style attribute: the page policy is `style-src 'self'`, which drops inline styles.
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { ref.current?.style.setProperty("--n", String(n)); }, [n]);
  return (
    <>
      <span ref={ref} className={styles.num} aria-hidden="true" />
      <span className={styles.sr}>{n}</span>
    </>
  );
}

function Calendar() {
  return (
    <svg className={styles.glyph} viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <rect x="40" y="48" width="176" height="168" rx="12" />
      <path d="M176 28v40M80 28v40M40 108h176" />
    </svg>
  );
}

function Caret() {
  return (
    <svg className={styles.chev} viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <path d="M208 96l-80 80-80-80" />
    </svg>
  );
}

function Card({ task, now, open, onToggle, href, words }: {
  task: DeskTask;
  now: number;
  open: boolean;
  onToggle: () => void;
  href: string;
  words: Parameters<typeof relativeDue>[2];
}) {
  const panelId = useId();
  const urgent = isUrgent(task, now);
  const due = relativeDue(task, now, words);
  const full = fullDue(task.dueIso);
  const original = task.originalDueIso === null ? null : fullDue(task.originalDueIso);
  const kind = task.workType === null ? null : (workTypes[task.workType] ?? null);
  return (
    <li
      className={styles.card}
      data-slot={task.slot}
      data-state={task.state ?? undefined}
      data-open={open || undefined}
      data-urgent={urgent || undefined}
    >
      <div className={styles.row}>
        <span className={styles.ring} aria-hidden="true">
          <Calendar />
        </span>
        <div className={styles.main}>
          <h3 className={styles.name}>
            <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
              {task.title}
            </button>
          </h3>
          <p className={styles.meta}>
            <span className={styles.course}>{task.courseName}</span>
            {kind === null ? null : <span>{kind}</span>}
          </p>
          <a className={styles.step} href={href}>{task.noticeFirst ? home.readNotice : home.open}</a>
        </div>
        <div className={styles.due}>
          <span className={styles.dueMain}>{due}</span>
          <span className={styles.dueDay}>{shortDay(task, words)}</span>
        </div>
        <Caret />
      </div>
      <div className={styles.panel}>
        <div className={styles.panelIn} id={panelId} inert={open ? undefined : true}>
          <dl className={styles.facts}>
            {full === null ? null : (<><dt>{original === null ? t.dueFull : t.extendedDue}</dt><dd>{full}</dd></>)}
            {original === null ? null : (<><dt>{t.originalDue}</dt><dd>{original}</dd></>)}
            {kind === null ? null : (<><dt>{t.workType}</dt><dd>{kind}</dd></>)}
            {task.noticeFirst ? (<><dt>{home.readNotice}</dt><dd>{t.noticePending}</dd></>) : null}
          </dl>
        </div>
      </div>
    </li>
  );
}

export default function AssignmentsDesk({ courses, nowIso }: {
  courses: MyCourse[];
  nowIso: string;
}) {
  const [filter, setFilter] = useState<DeskFilter>("all");
  const [grouping, setGrouping] = useState<DeskGrouping>("course");
  const [courseId, setCourseId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useMemo(() => {
    const parsed = Date.parse(nowIso);
    return Number.isNaN(parsed) ? 0 : parsed;
  }, [nowIso]);

  const desk = useMemo<DeskCourse[]>(() => deskCourses(courses), [courses]);
  const all = useMemo(() => desk.flatMap((c) => c.tasks), [desk]);
  const narrowed = useMemo(() => narrow(all, courseId, query, desk), [all, courseId, query, desk]);
  const count = useMemo(() => counts(narrowed, now), [narrowed, now]);
  const shown = useMemo(() => narrowed.filter((task) => matchesFilter(task, filter, now)), [narrowed, filter, now]);
  const next = useMemo(() => nextDeadline(all, now), [all, now]);
  const course = courseId === null ? null : (desk.find((c) => c.id === courseId) ?? null);

  const words = { today: t.today, tomorrow: t.tomorrow, inDays: t.inDays, pastDue: t.pastDue, weekdays: t.weekdays };
  const hrefOf = (task: DeskTask) => workHref(task.id);
  const toggle = (id: string) => setOpenId((current) => (current === id ? null : id));
  const cards = (tasks: readonly DeskTask[]) => (
    <ul className={styles.cards}>
      {tasks.map((task) => (
        <Card key={task.id} task={task} now={now} open={openId === task.id} onToggle={() => toggle(task.id)} href={hrefOf(task)} words={words} />
      ))}
    </ul>
  );

  const byCourse = grouping === "course" ? groupByCourse(shown, desk) : [];
  const byDue = grouping === "due" ? groupByDue(shown, now) : [];

  return (
    <section
      className={styles.desk}
      aria-label={t.title}
      onKeyDown={(event) => {
        if (event.key === "Escape" && openId !== null) setOpenId(null);
      }}
    >
      <header className={styles.head}>
        <div className={styles.heading}>
          <h1 className={styles.title}>{t.title}</h1>
          {next === null ? null : (
            <p className={styles.next}>
              {t.nextDue} <strong>{next.title}</strong>, {relativeDue(next, now, words)}
            </p>
          )}
        </div>
        <SearchField
          className={styles.search}
          label={t.search}
          size="medium"
          value={query}
          onChange={setQuery}
          clearLabel={t.searchClear}
          resultCount={shown.length}
          countText={(n) => hrCount(n, t.taskForms)}
        />
      </header>

      <div className={styles.bar}>
        <SegmentedControl
          label={t.filterLabel}
          value={filter}
          onChange={(value) => setFilter(value as DeskFilter)}
          options={[
            { value: "all", label: <>{t.filterAll}<Num n={count.all} /></> },
            { value: "week", label: <>{t.filterWeek}<Num n={count.week} /></> },
            {
              value: "submitted",
              label: <>{t.filterSubmitted}<Num n={count.submitted} /></>,
              disabled: all.every((task) => task.state === null),
              title: t.filterSubmittedOff,
            },
          ]}
        />
        <SegmentedControl
          label={t.groupLabel}
          value={grouping}
          onChange={(value) => setGrouping(value as DeskGrouping)}
          options={[
            { value: "course", label: t.groupByCourse },
            { value: "due", label: t.groupByDue },
          ]}
        />
      </div>

      {course === null ? null : (
        <p className={styles.banner} data-slot={course.slot}>
          <span>{t.showingCourse.replace("{name}", course.name)}</span>
          <button type="button" className={styles.link} onClick={() => setCourseId(null)}>{t.allCourses}</button>
        </p>
      )}

      <div className={styles.sr} role="status" aria-live="polite">
        {hrCount(shown.length, t.taskForms)}
      </div>

      {shown.length === 0 ? (
        <p className={styles.empty}>{t.empty}</p>
      ) : (
        <ul className={styles.lists} aria-label={grouping === "course" ? t.listByCourse : t.listByDue}>
          {byCourse.map(({ course: group, tasks }) => (
            <li key={group.id} className={styles.group} data-slot={group.slot}>
              <h2 className={styles.ghead}>
                <button
                  type="button"
                  className={styles.gbutton}
                  aria-pressed={courseId === group.id}
                  title={courseId === group.id ? t.allCourses : t.showOnlyCourse.replace("{name}", group.name)}
                  onClick={() => setCourseId((current) => (current === group.id ? null : group.id))}
                >
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.gname}>{group.name}</span>
                  {group.academicYear === null ? null : <span className={styles.gteach}>{academicYearHr(group.academicYear)}</span>}
                  {group.teachers.length === 0 ? null : (
                    <span className={styles.gteach}>
                      {teacherLine(group.teachers, home.teacherRole)}
                    </span>
                  )}
                  <span className={styles.gcount}>{hrCount(tasks.length, t.taskForms)}</span>
                </button>
              </h2>
              {cards(tasks)}
            </li>
          ))}
          {byDue.map(({ bucket, tasks }) => (
            <li key={bucket} className={styles.group} data-bucket={bucket}>
              <h2 className={styles.ghead}>
                <span className={styles.gname}>{BUCKET_TEXT[bucket]}</span>
                <span className={styles.gcount}>{hrCount(tasks.length, t.taskForms)}</span>
              </h2>
              {cards(tasks)}
            </li>
          ))}
        </ul>
      )}
      <a className={styles.enroll} href="/upis">{home.enrollLink}</a>
    </section>
  );
}

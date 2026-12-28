"use client";

import { PracticeBadge } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { PinButton } from "../../shell/pins/PinButton";
import { leafDate, shortDateTime, weekdayOf } from "../home/format";
import { ordered } from "../home/groups";
import { homeText as home } from "../home/messages.hr";
import { nextStep, rowRoute, type TaskRow } from "../home/model";
import { TaskSheet } from "../home/Sheet";
import { actionOf } from "../home/TaskPanel";
import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import { paperReader, type PaperReader } from "../read/paper";
import { CourseNews, newsReads, type NewsReads } from "./CourseNews";
import { courseRows, dueIn, factsLine, taskLine, yearOf, type Returns } from "./course-tasks";
import { numberHr } from "./courseRead";
import { coursePageText, coursesText as t } from "./messages.hr";
import { useStudyMarks } from "./study-marks";
import { groupLabels, type Submitted } from "./model";
import { Notebook } from "./Notebook";
import type { Course, WorkState } from "./read";
import { useChoice } from "./useChoice";
import { bySemester, groupSummary } from "./semesters";
import styles from "./CourseDesk.module.css";

const PANEL = "odabrani-kolegij";
const rowId = (id: string) => `kolegij-${id}`;

type Item = { readonly course: Course; readonly rows: readonly TaskRow[]; /** The task the course asks for next. */ readonly next: TaskRow | null; readonly sent: number; readonly known: boolean };

const named = (action: string, title: string) => t.openNamed.replace("{action}", action).replace("{title}", title);
const sentOf = (item: Item) => t.sentOf.replace("{n}", String(item.sent)).replace("{total}", String(item.rows.length));

function RowText({ item, now }: { item: Item; now: number }) {
  const starred = useStudyMarks().stars.includes(item.course.id);
  const { next, rows } = item;
  const day = next === null ? null : leafDate(next.dueAt);
  const due = next === null ? null : dueIn(next, now);
  return (
    <>
      <Notebook>{day === null ? null : <><b>{day.day}.</b><small>{weekdayOf(next!.dueAt)?.short}</small></>}</Notebook>
      <span>
        <strong>{item.course.name}{starred ? <><span aria-hidden="true" className={styles.star}>★</span><span className={look.sr}>, {coursePageText.starred}</span></> : null}</strong>
        <span className={styles.next}>{next !== null ? next.title : rows.length === 0 ? t.noTasksShort : t.cardAllSubmitted}</span>
      </span>
      <span className={due?.soon ? `${look.end} ${look.soon}` : look.end}>
        {due?.text}
        {item.known && rows.length > 0 ? (
          <span className={look.pips} role="img" aria-label={sentOf(item)}>
            {rows.map((row, i) => <i key={row.id} className={i < item.sent ? look.on : undefined} />)}
          </span>
        ) : null}
      </span>
    </>
  );
}

function CoursePanel({ item, slot, now, base, reader, kept }: { item: Item; slot: number | undefined; now: number; base: Base; reader: PaperReader; kept: NewsReads }) {
  const { course, rows, next } = item;
  const bar = useRef<HTMLElement>(null);
  const share = rows.length === 0 ? 0 : (item.sent / rows.length) * 100;
  useEffect(() => { bar.current?.style.setProperty("width", `${share}%`); }, [share]);
  const href = appHref(base, `/student/moji-kolegiji/${encodeURIComponent(course.id)}`);
  // With everything submitted the sheet is the last submitted work.
  const sheet = next ?? ordered(rows, "sent")[0];
  const due = next === null ? null : dueIn(next, now);
  const tasks = [...ordered(rows, "open"), ...ordered(rows, "sent")];
  const facts = factsLine([typeof course.ects === "number" ? t.ectsLabel.replace("{ects}", numberHr(course.ects)) : null, ...groupLabels(course.groups), yearOf(course.academicYear)]);
  return (
    <div data-slot={slot}>
      <div className={look.top}>
        <div><h2>{course.name}</h2>{facts === "" ? null : <p className={look.course}>{facts}</p>}</div>
        {next === null ? null : (
          <p className={look.when} data-appearance-element="course-deadline"><b>{due === null ? (next.revision ? null : home.mz.noDue) : due.text.charAt(0).toUpperCase() + due.text.slice(1)}</b>
            {Date.parse(next.dueAt) ? <>{weekdayOf(next.dueAt)?.full}, {shortDateTime(next.dueAt)}</> : null}</p>
        )}
        <div className={look.pin}><PinButton href={`/student/moji-kolegiji/${encodeURIComponent(course.id)}`} label={course.name} /></div>
      </div>
      {sheet === undefined ? null : <TaskSheet key={sheet.id} row={sheet} reader={reader} href={appHref(base, rowRoute(sheet))} />}
      <div className={look.act}>
        <div data-appearance-element="course-progress">
          {rows.length === 0 ? <p>{t.noTasks}</p> : !item.known ? <p>{home.stateUnknown}</p> : (
            <><p><b>{sentOf(item)}</b></p><div className={look.bar} aria-hidden="true"><i ref={bar} /></div></>
          )}
        </div>
        <a className={`${look.btn} ${look.main}`} href={href} aria-label={named(t.openCourse, course.name)}>{t.openCourse}{ICONS.arrow}</a>
      </div>
      <div className={look.more}>
        {tasks.length === 0 ? null : (
          <div>
            <h3>{t.tasksOfCourse}</h3>
            <ul className={styles.tasks}>
              {tasks.map((row) => (
                <li key={row.id} data-id={row.id} data-return-row={row.id} data-row-kind={row.kind}>
                  <a href={appHref(base, rowRoute(row))} aria-label={named(actionOf(row), row.title)} aria-describedby={`stanje-${row.id}`}>{row.title}</a>
                  <PracticeBadge practice={row.practice} />
                  <span id={`stanje-${row.id}`} className={look.quiet}>{taskLine(row)}</span>
                  {row.revision && row.submitted ? (
                    <a className={look.link} href={appHref(base, rowRoute({ id: row.id, kind: "predano" }))} aria-label={named(home.previousReceipt, row.title)}>{home.previousReceipt}</a>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className={tasks.length === 0 ? styles.pair : undefined}><CourseNews courseId={course.id} href={href} now={now} kept={kept} /></div>
      </div>
    </div>
  );
}

export type CourseDeskProps = {
  readonly courses: readonly Course[];
  readonly states: ReadonlyMap<string, WorkState> | null;
  readonly submitted: ReadonlyMap<string, Submitted> | undefined;
  readonly revisions: Returns;
  /** The colours are of all the courses, so a search does not repaint them. */
  readonly slots: ReadonlyMap<string, number>;
  /** The returns decide which course the page opens on, so nothing is chosen before they settle. */
  readonly settled: boolean;
  readonly now: number;
  readonly base: Base;
  readonly searching: boolean;
};

/** The student's courses in their notebooks, and the chosen one beside them with what is next in it. */
export function CourseDesk({ courses, states, submitted, revisions, slots, settled, now, base, searching }: CourseDeskProps) {
  const [reader] = useState(() => paperReader());
  const [kept] = useState(newsReads);
  const items = useMemo(() => courses.map((course): Item => {
    const rows = courseRows(course, states, submitted, revisions);
    return { course, rows, next: nextStep({ rows, now })?.row ?? null, sent: rows.filter((row) => row.kind === "predano").length, known: states !== null };
  }), [courses, states, submitted, revisions, now]);
  const groups = bySemester(items.map((item) => ({ item, semester: item.course.semester ?? null, ects: item.course.ects ?? null })));
  const shown = groups === null ? items : groups.flatMap((group) => group.courses.map((one) => one.item));
  // The page opens on the course whose task leads on "Moji zadaci" too.
  const lead = nextStep({ rows: items.flatMap((item) => item.next ?? []), now })?.row;
  const suggested = settled ? (searching ? undefined : shown.find((item) => lead !== undefined && item.next === lead)) ?? shown[0] : undefined;
  const { chosen: id, narrow, pick, onKeyDown } = useChoice({ field: "courses:picked", ids: shown.map((item) => item.course.id), suggested: suggested?.course.id, rowId });
  const chosen = shown.find((item) => item.course.id === id);

  const back = (item: Item) => `course:${item.course.id}`;
  const panel = chosen === undefined ? null : (
    <section className={look.panel} id={PANEL} key={chosen.course.id} aria-label={t.chosen} data-return-row={narrow ? undefined : back(chosen)}>
      <CoursePanel item={chosen} slot={slots.get(chosen.course.name)} now={now} base={base} reader={reader} kept={kept} />
    </section>
  );
  const list = (some: readonly Item[]) => (
    <ul>
      {some.map((item) => {
        const { id, name } = item.course;
        const open = id === chosen?.course.id;
        return (
          <li key={id} data-slot={slots.get(name)} data-return-row={narrow ? back(item) : undefined}>
            <button type="button" id={rowId(id)} className={`${look.row} ${styles.row}`} aria-expanded={open} aria-controls={open ? PANEL : undefined} onClick={() => pick(id)}>
              <RowText item={item} now={now} />
            </button>
            {narrow && open ? panel : null}
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className={look.desk}>
      <section className={`${look.list} ${look.items}`} aria-labelledby="kolegiji-popis" onKeyDown={onKeyDown}>
        <h2 id="kolegiji-popis" className={look.sr}>{t.list}</h2>
        {groups === null ? list(items) : groups.map((group) => (
          <div key={group.semester ?? "ostali"} className={look.items} data-semester={group.semester ?? "ostali"}>
            <h3 className={styles.semester}>{group.semester === null ? t.semesterOther : coursePageText.semester[group.semester]}<span>{groupSummary(group.courses)}</span></h3>
            {list(group.courses.map((one) => one.item))}
          </div>
        ))}
      </section>
      {narrow ? null : panel}
    </div>
  );
}

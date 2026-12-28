"use client";

// The student's tasks of one course: the list and the chosen task on its sheet, as on "Moji zadaci".
import { useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { PinButton } from "../../shell/pins/PinButton";
import { leafDate, shortDate, shortDateTime, weekdayOf } from "../home/format";
import { ordered } from "../home/groups";
import { homeText as home } from "../home/messages.hr";
import { nextStep, rowRoute, type TaskRow } from "../home/model";
import { TaskSheet } from "../home/Sheet";
import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import { paperReader } from "../read/paper";
import type { CourseAssignment } from "./courseRead";
import { dueIn, pageRows, stateLine, type Returns } from "./course-tasks";
import RequestPanel from "./extension-request/RequestPanel";
import { coursePageText as t } from "./messages.hr";
import { PreviousSubmission } from "./PreviousSubmission";
import { useChoice } from "./useChoice";
import styles from "./CourseSections.module.css";

const PANEL = "odabrani-zadatak";
const rowId = (id: string) => `zadatak-${id}`;

function Panel({ row, task, now, base, returnedAt }: { row: TaskRow; task: CourseAssignment; now: number; base: Base; returnedAt: string | undefined }) {
  const [reader] = useState(() => paperReader());
  const href = appHref(base, rowRoute(row));
  const action = row.revision ? home.revise : t.open[task.workState];
  const due = dueIn(row, now);
  const late = Date.parse(row.dueAt) < now;
  return (
    <>
      <div className={look.top}>
        <div><h2>{row.title}</h2></div>
        <p className={look.when} data-appearance-element="assignment-deadline">
          <b>{row.kind === "predano" ? home.mz.stamp : due === null ? (row.revision ? null : home.mz.noDue) : due.text.charAt(0).toUpperCase() + due.text.slice(1)}</b>
          {shortDateTime(row.dueAt) === "" ? null : <time dateTime={row.dueAt}>{row.kind === "predano" ? t.due.replace("{when}", shortDate(row.dueAt)) : `${weekdayOf(row.dueAt)?.full}, ${shortDateTime(row.dueAt)}`}</time>}
        </p>
        <div className={look.pin}><PinButton href={`/student/radni-prostor/${encodeURIComponent(row.id)}`} label={row.title} /></div>
      </div>
      <TaskSheet row={row} reader={reader} href={href} />
      <div className={look.act}>
        <div data-appearance-element="assignment-progress">{row.revision ? <p><b>{home.revisionState}</b></p> : task.workState === "not_started" ? <p><b>{home.mz.notStarted}</b></p> : row.kind === "predano" ? <p><b>{home.mz.received}</b></p> : null}</div>
        <a className={`${look.btn} ${look.main}`} href={href} aria-label={t.openNamed.replace("{action}", action).replace("{title}", row.title)}>{action}{ICONS.arrow}</a>
      </div>
      {row.revision ? <PreviousSubmission task={task} returnedAt={returnedAt} /> : null}
      {/* NF-S-PRODULJ-WEB, ARH-E1: a longer deadline while the task is open, a late submission after it. */}
      {row.kind === "predano" || row.revision ? null : (
        <div className={styles.request}><RequestPanel assignmentId={row.id} taskTitle={row.title} kind={late ? "late_exception" : "extension"} dueAt={row.dueAt} /></div>
      )}
    </>
  );
}

export function CourseTasks({ courseId, assignments, returns, settled, slot, now, base, children }: {
  courseId: string; assignments: readonly CourseAssignment[]; returns: Returns;
  /** The returned works' deadlines are read, so the nearest task is known. */
  settled: boolean; slot: number; now: number; base: Base;
  /** What stands under the list. */
  children?: ReactNode;
}) {
  const all = pageRows(assignments, returns);
  const rows = [...ordered(all, "open"), ...ordered(all, "sent")];
  const opens = (row: TaskRow) => { const at = assignments.find((a) => a.assignmentId === row.id)?.opensAt ?? ""; return Date.parse(at) > now ? at : null; };
  const lead = nextStep({ rows: rows.filter((row) => opens(row) === null), now, returns })?.row ?? rows[0];
  const { chosen: id, narrow, pick, onKeyDown } = useChoice({ field: `course:picked:${courseId}`, ids: rows.map((row) => row.id), suggested: settled ? lead?.id : undefined, rowId });
  const chosen = rows.find((row) => row.id === id);
  const task = assignments.find((a) => a.assignmentId === id);
  const sent = rows.filter((row) => row.kind === "predano").length;
  const panel = chosen === undefined || task === undefined ? null : (
    <section className={look.panel} id={PANEL} key={chosen.id} data-slot={slot} aria-label={home.mz.chosen} data-return-row={narrow ? undefined : chosen.id}>
      <Panel row={chosen} task={task} now={now} base={base} returnedAt={returns.get(chosen.id.toLowerCase())?.createdAt} />
    </section>
  );
  return (
    <div className={look.desk}>
      <div>
        <section className={`${look.list} ${look.items}`} aria-labelledby="kolegij-zadaci" onKeyDown={onKeyDown}>
          <div className={styles.head}>
            <h2 id="kolegij-zadaci" tabIndex={-1}>{t.tasks}</h2>
            {rows.length === 0 ? null : <span>{t.tasksDone.replace("{n}", String(sent)).replace("{total}", String(rows.length))}</span>}
          </div>
          {rows.length === 0 ? <p className={look.quiet}>{t.noTasks}</p> : (
            <ul aria-label={t.tasks}>
              {rows.map((row) => {
                const day = leafDate(row.dueAt);
                const due = dueIn(row, now);
                const at = opens(row);
                const open = row.id === chosen?.id;
                return (
                  <li key={row.id} data-id={row.id} data-return-row={narrow ? row.id : undefined}>
                    <button type="button" id={rowId(row.id)} className={look.row} aria-expanded={open} aria-controls={open ? PANEL : undefined} onClick={() => pick(row.id)}>
                      <span className={look.day}>{day === null ? null : <><b>{day.day}.</b><small>{weekdayOf(row.dueAt)?.short}</small></>}</span>
                      <span><strong>{row.title}</strong><span className={look.quiet}>{at === null ? stateLine(row) : t.opens.replace("{when}", shortDateTime(at))}</span></span>
                      <span className={due?.soon && at === null ? `${look.end} ${look.soon}` : look.end}>{due?.text}</span>
                    </button>
                    {narrow && open ? panel : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {children}
      </div>
      {narrow ? null : panel}
    </div>
  );
}

"use client";

import { hrCount, PracticeBadge } from "@ductura/ui";
import type { ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { PinButton } from "../../shell/pins/PinButton";
import { pastDateTime, protoDateTime, shortDate, shortDateTime, weekdayOf, wholeNumber } from "../home/format";
import { daysTo } from "../home/groups";
import { homeText } from "../home/messages.hr";
import { extensionLine, rowRoute, type TaskRow } from "../home/model";
import { TaskSheet } from "../home/Sheet";
import { actionOf } from "../home/TaskPanel";
import { Fact, ICONS } from "../look/Look";
import { PUBLISHED_QUERY, PUBLISHED_TITLE, READ_EXPLANATION } from "../rubric/published";
import type { PaperReader } from "../read/paper";
import { coursesText as t } from "./messages.hr";
import { yearLabel } from "./model";
import type { Work } from "./works-list";
import { worksText as w } from "./WorksPage.messages.hr";
import look from "../look/look.module.css";

const m = homeText.mz;
const named = (action: string, title: string) => t.openNamed.replace("{action}", action).replace("{title}", title);

/** The deadline or the submission, which also describes the main button. */
function When({ row, now, id }: { row: TaskRow; now: number; id: string }) {
  if (row.kind === "predano") {
    return <p id={id} className={look.when} data-appearance-element="work-deadline"><b>{m.stamp}</b>{row.submitted ? <>{shortDateTime(row.submitted.submittedAt)}{row.submitted.afterDeadline ? `, ${m.afterDeadline}` : null}</> : null}</p>;
  }
  const days = daysTo(row.dueAt, now);
  if (days === null) return <p id={id} className={look.when} data-appearance-element="work-deadline"><b>{m.noDue}</b></p>;
  const lead = Date.parse(row.dueAt) < now ? m.passed : days === 0 ? m.today : m.left.replace("{n}", hrCount(days, homeText.dayForms));
  return <p id={id} className={look.when} data-appearance-element="work-deadline"><b>{lead}</b>{weekdayOf(row.dueAt)?.full}, {shortDateTime(row.dueAt)}</p>;
}

const wordCount = (n: number) => hrCount(n, homeText.wordForms).replace(String(n), wholeNumber(n));

function state(row: TaskRow, now: number): { lead: string; note?: string } {
  if (row.unknown) return { lead: homeText.stateUnknown };
  if (row.kind === "predano") return { lead: m.received, note: m.receipt };
  if (row.kind === "obavijest") return { lead: m.noticeTitle, note: m.noticeNote };
  if (row.kind === "zadatak") return { lead: m.notStarted };
  if (row.revision) return { lead: homeText.revisionState, note: pastDateTime(row.revision.createdAt, now) };
  const lead = row.words === undefined ? homeText.continueMeta : wordCount(row.words);
  return row.editedAt === undefined ? { lead } : { lead, note: m.lastWriting.replace("{when}", pastDateTime(row.editedAt, now)) };
}

export type WorkPanelProps = {
  readonly work: Work;
  readonly slot: number | undefined;
  readonly now: number;
  readonly base: Base;
  readonly reader: PaperReader;
  /** The work the student had open last: its main button is the shortcut back to it. */
  readonly last: boolean;
  /** The figures of the saved versions, and the stages of the work. */
  readonly figures: ReactNode;
  readonly stages: ReactNode;
  /** STE-RAD-1: the student's own tags of this work. */
  readonly tags: ReactNode;
};

/** The chosen work: its sheet, the one main action, its figures, what is known of its deadline and submission, its stages. */
export function WorkPanel({ work, slot, now, base, reader, last, figures, stages, tags }: WorkPanelProps) {
  const { row, item } = work;
  const own = { href: appHref(base, rowRoute(row)), action: actionOf(row) };
  const { published } = work;
  // The published grade takes the place of the receipt, which stays one link below.
  const graded = published !== undefined && (work.leads || row.kind === "predano");
  const { href, action } = graded ? { href: appHref(base, `/student/radni-prostor/${encodeURIComponent(row.id)}`) + `?${PUBLISHED_QUERY}=1`, action: READ_EXPLANATION } : own;
  const said = graded ? { lead: PUBLISHED_TITLE[published.kind], note: [published.grade, protoDateTime(published.publishedAt)].filter(Boolean).join(", ") } : state(row, now);
  const history = extensionLine(row, protoDateTime);
  const facts: [string, string][] = [];
  if (row.submitted) facts.push([w.facts.sent, `${protoDateTime(row.submitted.submittedAt)}${row.submitted.afterDeadline ? `, ${m.afterDeadline}` : ""}`]);
  const due = protoDateTime(row.dueAt);
  // An open work's plain deadline stands beside its title.
  if (due !== "" && (row.kind === "predano" || row.revision || row.extended)) facts.push([row.revision ? w.facts.revision : row.extended ? w.facts.extended : w.facts.due, due]);
  if (row.feedback === "new") facts.push([w.facts.comments, m.comments[row.feedback]]);
  if (published && !graded) facts.push([PUBLISHED_TITLE[published.kind], published.grade ?? protoDateTime(published.publishedAt)]);
  if (row.words !== undefined && row.kind === "predano") facts.push([m.facts.range, wordCount(row.words)]);
  const about = `rad-${work.id}`;
  return (
    <div data-slot={slot} data-kind={row.kind}>
      <div className={look.top}>
        <div>
          <h2>{row.title}</h2>
          <p className={look.course}>{row.course}{item.academicYear === "" ? null : `, ${yearLabel(item.academicYear)}`} <PracticeBadge practice={row.practice} /></p>
        </div>
        <When row={row} now={now} id={about} />
        {row.kind === "obavijest" ? null : <div className={look.pin}><PinButton href={`/student/radni-prostor/${encodeURIComponent(row.id)}`} label={row.title} /></div>}
      </div>
      <TaskSheet row={row} reader={reader} href={own.href} />
      <div className={look.act}>
        <div data-appearance-element="work-progress"><p><b>{said.lead}</b></p>{said.note === undefined ? null : <small>{said.note}</small>}</div>
        <a className={`${look.btn} ${look.main}`} href={href} aria-label={named(action, row.title)} aria-describedby={about} data-resume-work={last && (row.kind === "rad" || row.revision !== undefined) ? "" : undefined}>{action}{ICONS.arrow}</a>
      </div>
      {figures}
      {facts.length === 0 && history === null && stages === null ? null : (
        <div className={look.more}>
          {facts.length === 0 && history === null ? null : (
            <div className={look.wide}>
              <h3>{w.about}</h3>
              <dl className={look.facts}>{facts.map(([name, value]) => <Fact key={name} name={name}>{value}</Fact>)}</dl>
              {history === null ? null : <p className={look.told}>{history}</p>}
            </div>
          )}
          {stages === null ? null : <div className={look.wide}>{stages}</div>}
        </div>
      )}
      {tags}
      <div className={look.under}>
        {graded ? <a className={look.link} href={own.href} aria-label={named(own.action, row.title)}>{own.action}</a> : null}
        {row.revision && row.submitted ? (
          <a className={look.link} href={appHref(base, rowRoute({ id: row.id, kind: "predano" }))} aria-label={named(homeText.previousReceipt, row.title)}>{homeText.previousReceipt}, {shortDate(row.submitted.submittedAt)}</a>
        ) : null}
        {row.feedback === "new" || row.feedback === "read" ? (
          <a className={look.link} href={appHref(base, `/student/radni-prostor/${encodeURIComponent(row.id)}/povratno`)} aria-label={named(w.feedback, row.title)}>{w.feedback}</a>
        ) : null}
      </div>
    </div>
  );
}

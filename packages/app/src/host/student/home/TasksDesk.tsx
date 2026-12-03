"use client";

import { Button, PracticeBadge, SearchField, SegmentedControl, Tag, hrCount } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { CourseList, MonthDeadlines } from "./DeskAside";
import { counts, courseSlot, courseStats, groupByCourse, matchesFilter, matchesQuery, urgency, type DeskFilter } from "./desk";
import { protoDateTime } from "./format";
import { homeText as t } from "./messages.hr";
import { continueRow, deadlineTag, extensionLine, nearTag, ORDERS, rowAction, rowRoute, sections, submittedText, type Order, type TaskRow } from "./model";
import styles from "./TasksDesk.module.css";

const dueText = protoDateTime;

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

/**
 * One primary button per row (STU-R07, P-13, PAR2-A4): "Započni rad" is not drawn here; it stays on the
 * course's own task cards (E-3), and the row's one link leads to the task. Where it leads is `rowRoute`:
 * an open notice first, a submitted work its receipt, else the work.
 */
export function Row({ row, now, base, lead = false }: { row: TaskRow; now: number; base: Base; lead?: boolean }) {
  const { label, primary } = rowAction(row.kind);
  const near = row.kind === "predano" ? null : nearTag(row.dueAt, now);
  const deadline = deadlineTag(row, now);
  const extension = extensionLine(row, dueText);
  // E-2h: the row's link names the task and is described by the line with the deadline and its tags.
  const whenId = lead ? `po-rok-n-${row.id}` : `po-rok-${row.id}`;
  // The work to continue stands above the list as its own region named by the task; the list keeps the row too.
  const Item = lead ? "section" : "li";
  return (
    <Item className={styles.item} aria-labelledby={lead ? "po-n" : undefined} data-slot={courseSlot(row.course)} data-kind={row.kind} data-u={urgency(row, now) ?? undefined} data-lead={lead || undefined}>
      <span className={styles.disc} aria-hidden="true"><Calendar /></span>
      <span className={styles.body}>
        <span className={styles.eyebrow}>{lead ? <><b>{t.continueHeading}</b><span>{row.course}</span></> : row.course}</span>
        <span className={styles.title} id={lead ? "po-n" : undefined}>{row.title}</span>
        <span className={styles.when} id={whenId}>
          {lead ? <span>{t.continueMeta}</span> : null}
          {row.kind === "predano" ? <span>{submittedText(row, dueText)}</span> : dueText(row.dueAt) === "" ? null : <span>{(row.extended ? t.extendedDue : t.due).replace("{due}", dueText(row.dueAt))}</span>}
          {near === null ? null : <Tag tone="warn">{near}</Tag>}
          {deadline === null ? null : <Tag tone={deadline.kind === "late" ? "warn" : "neutral"}>{deadline.text}</Tag>}
          {extension === null ? null : <span className={styles.meta}>{extension}</span>}
          {row.kind === "obavijest" ? <Tag tone="open">{t.noticeFirst}</Tag> : null}
          <PracticeBadge practice={row.practice} />
        </span>
      </span>
      <span className={styles.actions}>
        <a className={styles.open} data-tone={primary ? "primary" : "secondary"} aria-label={t.openFor.replace("{action}", label).replace("{title}", row.title)}
          aria-describedby={whenId} href={appHref(base, rowRoute(row))}>{label}</a>
      </span>
    </Item>
  );
}

type Group = { readonly key: string; readonly heading: string; readonly slot: number | null; readonly rows: readonly TaskRow[] };

/**
 * E-2 "Moji zadaci" in glass, laid out as B: the list with one bar (search, the three views, the order), the
 * work to continue as the first row, then the rows; beside it the overview (the month of deadlines, `children`
 * such as the deadlines export, the courses with what is submitted, `footer` such as the code card).
 */
export function TasksDesk({ rows, now, base, order, onOrder, children, footer }: {
  rows: readonly TaskRow[];
  now: number;
  base: Base;
  order: Order;
  onOrder: (order: Order) => void;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DeskFilter>("all");
  const [course, setCourse] = useState<string | null>(null);
  const stats = useMemo(() => courseStats(rows), [rows]);
  const searched = useMemo(() => rows.filter((row) => matchesQuery(row, query) && (course === null || row.course === course)), [rows, query, course]);
  const count = useMemo(() => counts(searched, now), [searched, now]);
  const shown = useMemo(() => searched.filter((row) => matchesFilter(row, filter, now)), [searched, filter, now]);
  const current = continueRow(shown);
  const groups: Group[] = order === "rok"
    ? sections(shown, now, "rok").map((section) => ({ key: section.key, heading: t.sections[section.key], slot: null, rows: section.rows }))
    : groupByCourse(shown).map((group) => ({ key: group.course, heading: group.course, slot: group.slot, rows: group.rows }));
  const narrowed = query.trim() !== "" || filter !== "all" || course !== null;
  const showAll = () => { setQuery(""); setFilter("all"); setCourse(null); };
  return (
    <div className={styles.layout}>
      <section className={styles.desk} aria-labelledby="po-h">
        <h2 id="po-h">{t.tasksHeading}</h2>
        <div className={styles.bar}>
          <SearchField
            className={styles.search}
            label={t.desk.search}
            size="medium"
            value={query}
            onChange={setQuery}
            clearLabel={t.desk.searchClear}
            resultCount={shown.length}
            countText={(n) => hrCount(n, t.desk.taskForms)}
          />
          <SegmentedControl
            label={t.desk.filterLabel}
            value={filter}
            onChange={(value) => setFilter(value as DeskFilter)}
            options={[
              { value: "all", label: <>{t.desk.filterAll}<Num n={count.all} /></> },
              { value: "week", label: <>{t.desk.filterWeek}<Num n={count.week} /></> },
              { value: "submitted", label: <>{t.desk.filterSubmitted}<Num n={count.submitted} /></>, disabled: rows.every((row) => row.kind !== "predano") },
            ]}
          />
          <SegmentedControl label={t.orderLabel} value={order} onChange={(value) => onOrder(value as Order)}
            options={ORDERS.map((value) => ({ value, label: t.orders[value] }))} />
        </div>
        {course === null ? null : (
          <p className={styles.only} data-slot={courseSlot(course)}>
            <span className={styles.dot} aria-hidden="true" />{t.desk.courseOnly.replace("{course}", course)}
            <button type="button" className={styles.linkBtn} onClick={() => setCourse(null)}>{t.desk.showAll}</button>
          </p>
        )}
        {shown.length === 0 ? (
          <div className={styles.empty}>
            <p>{t.desk.empty}</p>
            {narrowed ? <Button tone="secondary" onClick={showAll}>{t.desk.showAll}</Button> : null}
          </div>
        ) : (
          <>
            {current === null ? null : (
              <Row row={current} now={now} base={base} lead />
            )}
            {groups.map((group) => (
              <div className={styles.group} key={group.key}>
                <h3 className={styles.ghead} data-slot={group.slot ?? undefined}>
                  {group.slot === null ? null : <span className={styles.dot} aria-hidden="true" />}
                  {group.heading}
                </h3>
                <ul className={styles.list}>
                  {group.rows.map((row) => <Row key={row.id} row={row} now={now} base={base} />)}
                </ul>
              </div>
            ))}
          </>
        )}
      </section>
      <aside className={styles.aside} aria-label={t.overview.label}>
        <section className={styles.panel}>
          <MonthDeadlines rows={rows} now={now} />
          {children}
        </section>
        <CourseList stats={stats} course={course} onCourse={setCourse} />
        {footer}
      </aside>
    </div>
  );
}
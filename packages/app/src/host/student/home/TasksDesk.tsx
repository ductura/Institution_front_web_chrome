"use client";

import { Button, PracticeBadge, SearchField, SegmentedControl, Tag, hrCount } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { counts, courseSlot, courseStats, groupByCourse, matchesFilter, matchesQuery, urgency, type DeskFilter } from "./desk";
import { protoDateTime, shortDate, shortDateTime } from "./format";
import { homeText as t } from "./messages.hr";
import { continueRow, deadlineTag, extensionLine, nearTag, ORDERS, rowAction, rowRoute, sections, submittedText, type Order, type TaskRow } from "./model";
import { TaskArt } from "./TaskArt";
import { dueOnDay, weekDays } from "./week";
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

/** Seven days from today, a dot under each day with an open deadline; informative only, read out as a list. */
function WeekStrip({ rows, now, day: chosen, onDay }: { rows: readonly TaskRow[]; now: number; day: string | null; onDay: (key: string | null) => void }) {
  const days = useMemo(() => weekDays(rows, now), [rows, now]);
  return (
    <div className={styles.weekWrap}>
      <ol className={styles.week} aria-label={t.weekLabel} aria-describedby="po-week-h">
        {days.map((day) => {
          const label = `${day.today ? `${t.weekToday}, ` : `${t.weekdays[day.weekday]} `}${day.day}.: ${day.count === 0 ? t.weekNone : hrCount(day.count, t.deadlineForms)}`;
          const inner = (
            <>
              <span className={styles.wname} aria-hidden="true">{t.weekdays[day.weekday]}</span>
              <span className={styles.wnum} aria-hidden="true">{day.day}</span>
              <span className={styles.wdot} aria-hidden="true" />
            </>
          );
          return (
            <li key={day.key} className={styles.wday} data-today={day.today || undefined} data-has={day.count > 0 || undefined}>
              {day.count === 0 ? (
                <span className={styles.wcell}>{inner}<span className={styles.sr}>{label}</span></span>
              ) : (
                <button type="button" className={styles.wcell} aria-pressed={chosen === day.key} aria-label={label}
                  onClick={() => onDay(chosen === day.key ? null : day.key)}>{inner}</button>
              )}
            </li>
          );
        })}
      </ol>
      <span className={styles.sr} id="po-week-h">{t.weekHint}</span>
    </div>
  );
}

/** Submitted of all, as a small ring in the course hue; the text beside it says the same, so it is hidden from assistive technology. */
function Ring({ submitted, total }: { submitted: number; total: number }) {
  return (
    <svg className={styles.ring} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle className={styles.rtrack} cx="10" cy="10" r="8" pathLength="100" />
      <circle className={styles.rfill} cx="10" cy="10" r="8" pathLength="100" strokeDasharray={`${total === 0 ? 0 : Math.round((submitted / total) * 100)} 100`} />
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
  // The deadline is said once: a near one as its phrase with the short date and time, a passed one as its own phrase with the day.
  const nearText = near === null ? null : t.deadlineBadge.replace("{when}", near).replace("{date}", shortDateTime(row.dueAt));
  const lateText = deadline?.kind === "late" ? t.deadlinePassedShort.replace("{date}", shortDate(row.dueAt)) : null;
  const extension = extensionLine(row, dueText);
  const state = row.kind === "rad" ? t.continueMeta : row.kind === "zadatak" ? t.notStarted : null;
  // E-2h: the row's link names the task and is described by the line with the deadline and its tags.
  const whenId = lead ? `po-rok-n-${row.id}` : `po-rok-${row.id}`;
  // The work to continue stands above the list as its own region named by the task; the list does not repeat it.
  const Item = lead ? "section" : "li";
  return (
    <Item className={styles.item} aria-labelledby={lead ? "po-n" : undefined} data-slot={courseSlot(row.course)} data-kind={row.kind} data-u={urgency(row, now) ?? undefined} data-lead={lead || undefined}>
      <span className={styles.disc} aria-hidden="true"><TaskArt kind={row.kind} late={deadline?.kind === "late"} className={styles.glyph} /></span>
      <span className={styles.body}>
        <span className={styles.eyebrow}>{lead ? <><b>{t.continueHeading}</b><span>{row.course}</span></> : row.course}</span>
        <span className={styles.title} id={lead ? "po-n" : undefined}>{row.title}</span>
        <span className={styles.when} id={whenId}>
          {state === null ? null : <span>{state}</span>}
          {/* The deadline is said once: by its badge when it is near or passed, else as the plain date. */}
          {row.kind === "predano" ? <span>{submittedText(row, dueText)}</span> : dueText(row.dueAt) === "" || deadline?.kind === "late" || near !== null ? null : <span>{(row.extended ? t.extendedDue : t.due).replace("{due}", shortDateTime(row.dueAt))}</span>}
          {nearText === null ? null : <Tag tone="warn">{nearText}</Tag>}
          {deadline === null ? null : <Tag tone={deadline.kind === "late" ? "warn" : "neutral"}>{lateText ?? deadline.text}</Tag>}
          {extension === null ? null : <span className={styles.meta}>{extension}</span>}
          {row.kind === "obavijest" ? <Tag tone="open">{t.noticeFirst}</Tag> : null}
          <PracticeBadge practice={row.practice} />
        </span>
      </span>
      <span className={styles.actions}>
        <a className={styles.open} data-tone={lead && primary ? "primary" : "secondary"} aria-label={t.openFor.replace("{action}", label).replace("{title}", row.title)}
          aria-describedby={whenId} href={appHref(base, rowRoute(row))}>{label}</a>
      </span>
    </Item>
  );
}

const shareText = (stat: { submitted: number; total: number } | undefined) =>
  stat === undefined ? null : t.submittedOf.replace("{n}", String(stat.submitted)).replace("{total}", String(stat.total));

type Group = { readonly key: string; readonly heading: string; readonly slot: number | null; readonly share: string | null; readonly progress: { readonly submitted: number; readonly total: number } | null; readonly rows: readonly TaskRow[] };

/**
 * E-2 "Moji zadaci" in glass, one column of the current tasks: one bar (search, the three views, the order),
 * the work to continue leading once, then the other rows; by course each course says what is submitted.
 * `children` (the deadlines export) closes the list.
 */
export function TasksDesk({ rows, now, base, order, onOrder, children }: {
  rows: readonly TaskRow[];
  now: number;
  base: Base;
  order: Order;
  onOrder: (order: Order) => void;
  children?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DeskFilter>("all");
  // A day chosen in the week strip; any filter of the bar clears it.
  const [day, setDay] = useState<string | null>(null);
  const stats = useMemo(() => new Map(courseStats(rows).map((stat) => [stat.course, stat])), [rows]);
  const searched = useMemo(() => rows.filter((row) => matchesQuery(row, query)), [rows, query]);
  const count = useMemo(() => counts(searched, now), [searched, now]);
  const shown = useMemo(() => searched.filter((row) => matchesFilter(row, filter, now) && (day === null || dueOnDay(row, day))), [searched, filter, now, day]);
  const current = continueRow(shown);
  // The work to continue leads the list once; the groups below hold the rest.
  const listed = current === null ? shown : shown.filter((row) => row !== current);
  const groups: Group[] = order === "rok"
    ? sections(listed, now, "rok").map((section) => ({ key: section.key, heading: t.sections[section.key], slot: null, share: null, progress: null, rows: section.rows }))
    : groupByCourse(listed).map((group) => ({ key: group.course, heading: group.course, slot: group.slot, share: shareText(stats.get(group.course)), progress: stats.get(group.course) ?? null, rows: group.rows }));
  const narrowed = query.trim() !== "" || filter !== "all" || day !== null;
  const showAll = () => { setQuery(""); setFilter("all"); setDay(null); };
  return (
    <section className={styles.desk} aria-labelledby="po-h">
      <h2 id="po-h">{t.tasksHeading}</h2>
      <WeekStrip rows={rows} now={now} day={day} onDay={setDay} />
      <div className={styles.bar}>
        <SegmentedControl
          slide
          label={t.desk.filterLabel}
          value={filter}
          onChange={(value) => { setFilter(value as DeskFilter); setDay(null); }}
          options={[
            { value: "all", label: <>{t.desk.filterAll}<Num n={count.all} /></> },
            { value: "week", label: <>{t.desk.filterWeek}<Num n={count.week} /></> },
            { value: "submitted", label: <>{t.desk.filterSubmitted}<Num n={count.submitted} /></>, disabled: rows.every((row) => row.kind !== "predano") },
          ]}
        />
        {/* Daniel 4. 12.: the search stays, as the magnifier at the end of the bar that opens in place. */}
        <SearchField
          className={styles.search}
          label={t.desk.search}
          size="compact"
          value={query}
          onChange={setQuery}
          clearLabel={t.desk.searchClear}
          resultCount={shown.length}
          countText={(n) => hrCount(n, t.desk.taskForms)}
        />
        <SegmentedControl slide label={t.orderLabel} value={order} onChange={(value) => onOrder(value as Order)}
          options={ORDERS.map((value) => ({ value, label: t.orders[value] }))} />
      </div>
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
            <div className={styles.group} key={group.key} data-slot={group.slot ?? undefined}>
              <div className={styles.gtop}>
                <h3 className={styles.ghead}>
                  {group.slot === null ? null : <span className={styles.dot} aria-hidden="true" />}
                  {group.heading}
                  {/* The count is quiet to the eye and read as "3 zadatka" after the name. */}
                  <span className={styles.gcount} aria-hidden="true">{group.rows.length}</span>
                  <span className={styles.sr}>{`, ${hrCount(group.rows.length, t.desk.taskForms)}`}</span>
                </h3>
                {group.progress === null ? null : <Ring submitted={group.progress.submitted} total={group.progress.total} />}
                {group.share === null ? null : <span className={styles.gshare}>{group.share}</span>}
              </div>
              <ul className={styles.list}>
                {group.rows.map((row) => <Row key={row.id} row={row} now={now} base={base} />)}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

"use client";

import { Button, PracticeBadge, SearchField, SegmentedControl, Tag, hrCount } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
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
  const state = row.kind === "rad" ? t.continueMeta : row.kind === "zadatak" ? t.notStarted : null;
  // E-2h: the row's link names the task and is described by the line with the deadline and its tags.
  const whenId = lead ? `po-rok-n-${row.id}` : `po-rok-${row.id}`;
  // The work to continue stands above the list as its own region named by the task; the list does not repeat it.
  const Item = lead ? "section" : "li";
  return (
    <Item className={styles.item} aria-labelledby={lead ? "po-n" : undefined} data-slot={courseSlot(row.course)} data-kind={row.kind} data-u={urgency(row, now) ?? undefined} data-lead={lead || undefined}>
      <span className={styles.disc} aria-hidden="true"><Calendar /></span>
      <span className={styles.body}>
        <span className={styles.eyebrow}>{lead ? <><b>{t.continueHeading}</b><span>{row.course}</span></> : row.course}</span>
        <span className={styles.title} id={lead ? "po-n" : undefined}>{row.title}</span>
        <span className={styles.when} id={whenId}>
          {state === null ? null : <span>{state}</span>}
          {/* A passed deadline is said once, by its tag with the date; the plain "Rok: …" would repeat it. */}
          {row.kind === "predano" ? <span>{submittedText(row, dueText)}</span> : dueText(row.dueAt) === "" || deadline?.kind === "late" ? null : <span>{(row.extended ? t.extendedDue : t.due).replace("{due}", dueText(row.dueAt))}</span>}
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

type Group = { readonly key: string; readonly heading: string; readonly slot: number | null; readonly share: string | null; readonly rows: readonly TaskRow[] };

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
  const shares = useMemo(() => new Map(courseStats(rows).map((stat) => [stat.course,
    t.submittedOf.replace("{n}", String(stat.submitted)).replace("{total}", String(stat.total))])), [rows]);
  const searched = useMemo(() => rows.filter((row) => matchesQuery(row, query)), [rows, query]);
  const count = useMemo(() => counts(searched, now), [searched, now]);
  const shown = useMemo(() => searched.filter((row) => matchesFilter(row, filter, now)), [searched, filter, now]);
  const current = continueRow(shown);
  // The work to continue leads the list once; the groups below hold the rest.
  const listed = current === null ? shown : shown.filter((row) => row !== current);
  const groups: Group[] = order === "rok"
    ? sections(listed, now, "rok").map((section) => ({ key: section.key, heading: t.sections[section.key], slot: null, share: null, rows: section.rows }))
    : groupByCourse(listed).map((group) => ({ key: group.course, heading: group.course, slot: group.slot, share: shares.get(group.course) ?? null, rows: group.rows }));
  const narrowed = query.trim() !== "" || filter !== "all";
  const showAll = () => { setQuery(""); setFilter("all"); };
  return (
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
          slide
          label={t.desk.filterLabel}
          value={filter}
          onChange={(value) => setFilter(value as DeskFilter)}
          options={[
            { value: "all", label: <>{t.desk.filterAll}<Num n={count.all} /></> },
            { value: "week", label: <>{t.desk.filterWeek}<Num n={count.week} /></> },
            { value: "submitted", label: <>{t.desk.filterSubmitted}<Num n={count.submitted} /></>, disabled: rows.every((row) => row.kind !== "predano") },
          ]}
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
                </h3>
                {group.share === null ? null : <span className={styles.gshare}>{group.share}</span>}
              </div>
              <ul className={styles.list}>
                {group.rows.map((row) => <Row key={row.id} row={row} now={now} base={base} />)}
              </ul>
            </div>
          ))}
        </>
      )}
      {children}
    </section>
  );
}

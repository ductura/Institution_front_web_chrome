"use client";

import { PracticeBadge, SearchField, SegmentedControl, Tag, hrCount } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { useLocale } from "../../../i18n";
import { counts, courseSlot, groupByCourse, matchesFilter, matchesQuery, type DeskFilter } from "./desk";
import { protoDateTime } from "./format";
import { homeText as t } from "./messages.hr";
import { deadlineTag, extensionLine, nearTag, ORDERS, rowAction, rowRoute, sections, submittedText, type Order, type TaskRow } from "./model";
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
export function Row({ row, now, base }: { row: TaskRow; now: number; base: Base }) {
  const { homeAssignments } = useLocale().app;
  const { label, primary } = rowAction(row.kind);
  const state = row.ownerWorkState;
  const opens = row.opensAt === undefined ? "" : dueText(row.opensAt);
  const near = row.kind === "predano" ? null : nearTag(row.dueAt, now);
  const deadline = deadlineTag(row, now);
  const extension = extensionLine(row, dueText);
  // E-2h: the row's link names the task and is described by the line with the deadline and its tags.
  const whenId = `po-rok-${row.id}`;
  return (
    <li className={styles.item} data-slot={courseSlot(row.course)} data-kind={row.kind}>
      <span className={styles.disc} aria-hidden="true"><Calendar /></span>
      <span className={styles.body}>
        <span className={styles.eyebrow}>{row.course}</span>
        <span className={styles.title}>{row.title}</span>
        <span className={styles.when} id={whenId}>
          {opens === "" ? null : <time dateTime={row.opensAt}>{homeAssignments.opensAt.replace("{date}", opens)}</time>}
          {state === undefined || state === "submitted" ? null : <Tag tone={state === "returned" ? "warn" : "neutral"}>{homeAssignments[state]}</Tag>}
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
    </li>
  );
}

type Group = { readonly key: string; readonly heading: string; readonly slot: number | null; readonly rows: readonly TaskRow[] };

/**
 * E-2 "Moji zadaci" in glass: search, the three views (all, this week, submitted), the order (by deadline or
 * by course) and the rows. Only the flat list is replaced; `children` (the deadlines export) stay in the section.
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
  const searched = useMemo(() => rows.filter((row) => matchesQuery(row, query)), [rows, query]);
  const count = useMemo(() => counts(searched, now), [searched, now]);
  const shown = useMemo(() => searched.filter((row) => matchesFilter(row, filter, now)), [searched, filter, now]);
  const groups: Group[] = order === "rok"
    ? sections(shown, now, "rok").map((section) => ({ key: section.key, heading: t.sections[section.key], slot: null, rows: section.rows }))
    : groupByCourse(shown).map((group) => ({ key: group.course, heading: group.course, slot: group.slot, rows: group.rows }));
  return (
    <section className={styles.desk} aria-labelledby="po-h">
      <h2 id="po-h">{t.tasksHeading}</h2>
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
      <div className={styles.bar}>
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
      {shown.length === 0 ? <p className={styles.empty}>{t.desk.empty}</p> : groups.map((group) => (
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
      {children}
    </section>
  );
}

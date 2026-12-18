"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, PageState, Select } from "@ductura/ui";

import { goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { TeacherFrame } from "../shell/TeacherPage";
import { hostText } from "../../../text";
import { messagesHr as hr } from "../../../../../../locales/hr";
import { calendarText as t } from "./messages.hr";
import styles from "./calendar.module.css";
import {
  applyFilters, courseOptions, dayText, groupByDay, itemHref, kindOptions, metaText, NO_COURSE, NO_FILTERS, rangeOf, stepAnchor,
  timeText, weekdayText, weekStart, type CalendarItem, type Filters, type ViewMode,
} from "./model";
import { readCalendar, type CalendarCall, type CalendarRead } from "./port";

/** Today in Europe/Zagreb as YYYY-MM-DD. */
function zagrebToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now());
}

function Days({ items, today }: { items: readonly CalendarItem[]; today: string }) {
  const { base } = useHost();
  return (
    <div className={styles.days}>
      {groupByDay(items).map((group) => {
        const weekday = new Date(`${group.day}T00:00:00Z`).getUTCDay();
        return (
          <section key={group.day} aria-labelledby={`kal-${group.day}`} className={styles.day}
            data-weekend={weekday === 0 || weekday === 6} data-today={group.day === today}>
            <h3 id={`kal-${group.day}`} className={styles.dayName}>{`${weekdayText(group.day)}, ${dayText(group.day)}`}</h3>
            <ul aria-label={`${weekdayText(group.day)}, ${dayText(group.day)}`} className={styles.items}>
              {group.items.map((item, i) => (
                <li key={`${item.kind}-${item.assignmentId}-${item.at}-${i}`} className={styles.item}>
                  <a href={appHref(base, itemHref(item))} aria-label={t.open(item.title)}>{item.title}</a>
                  <p className={styles.meta}>{`${t.at(timeText(item.at))}, ${metaText(item)}`}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/**
 * Teacher: "Kalendar" (NF-N-KAL-WEB). By weeks or as a list, filtered by course and kind; each item links to its
 * assignment or to the mentored works. Loading, signed out, not a teacher and unavailable are different states;
 * the unavailable one reads again. Nothing is ranked or coloured by lateness (PRODUCT §5.2, §6.4).
 */
export default function TeacherCalendarPage({ client, today, leave }: { client?: () => CalendarCall; today?: string; leave?: (href: string) => void }) {
  const { base } = useHost();
  const filterGroup = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useReturnState<ViewMode>("teacher-calendar:mode", "week");
  const [anchor, setAnchor] = useReturnState("teacher-calendar:anchor", () => weekStart(today ?? zagrebToday()));
  const [filters, setFilters] = useReturnState<Filters>("teacher-calendar:filters", NO_FILTERS);
  const [read, setRead] = useState<CalendarRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const range = useMemo(() => rangeOf(anchor, mode), [anchor, mode]);

  useEffect(() => {
    let live = true;
    setRead(null);
    void readCalendar(range, client).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(appHref(base, "/nastavnik/kalendar"), leave);
      setRead(next);
    });
    return () => { live = false; };
  }, [range, client, base, attempt, leave]);

  useReturnScroll(read?.kind === "ready");
  const items = read?.kind === "ready" ? read.items : [];
  const shown = useMemo(() => applyFilters(items, filters), [items, filters]);
  const courses = useMemo(() => {
    const options = courseOptions(items);
    // Keep an active filter visible when the new period has no matching course.
    if (!filters.course || options.some(option => option.value === filters.course)) return options;
    return [{ value: filters.course, label: filters.course === NO_COURSE ? t.filters.noCourse : t.filters.missingCourse }, ...options];
  }, [items, filters.course]);
  const heading = mode === "week" ? t.weekOf(dayText(range.from), dayText(range.to)) : t.listOf(dayText(range.from), dayText(range.to));

  let body;
  if (read === null || read.kind === "signedOut") body = <PageState kind="loading" label={read === null ? t.loading : hostText.signingIn} />;
  else if (read.kind === "notTeacher") body = <PageState kind="empty" text={hr.teacher.signedOut} />;
  else if (read.kind === "unavailable") body = <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => setAttempt((n) => n + 1)} />;
  else if (items.length === 0) body = <PageState kind="empty" text={t.empty} />;
  else if (shown.length === 0) body = (
    <PageState kind="empty" text={t.emptyFiltered} action={
      <Button tone="secondary" onClick={() => {
        setFilters(NO_FILTERS);
        filterGroup.current?.querySelector("select")?.focus();
      }}>{t.filters.reset}</Button>
    } />
  );
  else body = <><p role="status" className={styles.count}>{t.resultCount(shown.length)}</p><Days items={shown} today={today ?? zagrebToday()} /></>;

  return (
    <TeacherFrame title={t.title} lead={t.lead}>
      <div className={styles.bar}>
      <div role="group" aria-label={t.views.label} className="segmented">
        <Button tone="segment" aria-pressed={mode === "week"} onClick={() => setMode("week")}>{t.views.week}</Button>
        <Button tone="segment" aria-pressed={mode === "list"} onClick={() => setMode("list")}>{t.views.list}</Button>
      </div>
      <div role="group" aria-label={t.nav.label} className={styles.nav}>
        <Button tone="secondary" onClick={() => setAnchor((a) => stepAnchor(a, mode, -1))}>{t.nav.previous}</Button>
        <Button tone="secondary" onClick={() => setAnchor(weekStart(today ?? zagrebToday()))}>{t.nav.today}</Button>
        <Button tone="secondary" onClick={() => setAnchor((a) => stepAnchor(a, mode, 1))}>{t.nav.next}</Button>
      </div>
      <div ref={filterGroup} role="group" aria-label={t.filters.label} className={styles.filters}>
        <Select label={t.filters.course} value={filters.course} onChange={(e) => setFilters((f) => ({ ...f, course: e.target.value }))}
          placeholder={t.filters.allCourses} options={courses} />
        <Select label={t.filters.kind} value={filters.kind} onChange={(e) => setFilters((f) => ({ ...f, kind: e.target.value }))}
          placeholder={t.filters.allKinds} options={kindOptions()} />
      </div>
      </div>
      <h2 className={styles.heading}>{heading}</h2>
      <div aria-live="polite">{body}</div>
    </TeacherFrame>
  );
}

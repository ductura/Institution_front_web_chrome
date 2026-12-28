"use client";

import { Consultations } from "./Consultations";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalmFilters, LinkArrow, PageState, RowAction, Select } from "@ductura/ui";

import { goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useDefaultedState } from "../../settings/views/use-default-state";
import { useViewDefaults } from "../../settings/views/use-view-defaults";
import { TeacherFrame } from "../shell/TeacherPage";
import { hostText } from "../../../text";
import { messagesHr as hr } from "../../../../../../locales/hr";
import styles from "./Calendar.module.css";
import { calendarText as t } from "./messages.hr";
import {
  addDays, applyFilters, busyWeeks, courseOptions, dayText, groupByDay, itemHref, kindOptions, metaText, NO_COURSE, NO_FILTERS, rangeOf, stepAnchor,
  timeText, weekdayText, weekStart, type CalendarItem, type Filters, type ViewMode,
} from "./model";
import { readCalendar, type CalendarCall, type CalendarRead } from "./port";

/** Today in Europe/Zagreb as YYYY-MM-DD. */
function zagrebToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now());
}

/** A plain notice of the weeks in which deadlines of several courses meet; it follows the period, not the filters. */
function BusyWeeks({ items, current }: { items: readonly CalendarItem[]; current: string }) {
  const weeks = busyWeeks(items);
  if (weeks.length === 0) return null;
  const lines = weeks.map(w => ({ key: w.from, text: w.from === current ? t.busy.current(w.courses.join(", "))
    : t.busy.week(dayText(w.from), dayText(w.to), w.courses.join(", ")) }));
  return (
    <section className={styles.busy} aria-labelledby="calendar-busy">
      <h2 id="calendar-busy">{t.busy.heading}</h2>
      {lines.length === 1 ? <p>{lines[0]!.text}</p> : <ul>{lines.map(line => <li key={line.key}>{line.text}</li>)}</ul>}
    </section>
  );
}

function Days({ items }: { items: readonly CalendarItem[] }) {
  const { base } = useHost();
  return (
    <div className={styles.agenda}>
      {groupByDay(items).map((group) => (
        <section key={group.day} aria-labelledby={`kal-${group.day}`}>
          <h3 id={`kal-${group.day}`}>{weekdayText(group.day)} <time dateTime={group.day}>{dayText(group.day)}</time></h3>
          <ul aria-label={`${weekdayText(group.day)}, ${dayText(group.day)}`}>
            {group.items.map((item, i) => (
              <li key={`${item.kind}-${item.assignmentId}-${item.at}-${i}`}>
                <a href={appHref(base, itemHref(item))} aria-label={t.open(item.title)}>{item.title}</a>
                <time dateTime={item.at}>{timeText(item.at)}</time>
                <p>{metaText(item)}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Selecting a day narrows the existing week in memory. Selecting it again returns to the full week. */
function Week({ items, anchor, today, selected, onSelect }: {
  items: readonly CalendarItem[]; anchor: string; today: string;
  selected: string; onSelect: (date: string) => void;
}) {
  const counts = new Map(groupByDay(items).map(group => [group.day, group.items.length]));
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(anchor, index);
    const count = counts.get(day) ?? 0;
    const label = weekdayText(day);
    return { day, count, label, props: {
      "aria-label": `${label.slice(0, 2)} ${Number(day.slice(-2))} ${count || "–"}, ${label}, ${dayText(day)} ${t.resultCount(count)}`,
      "aria-pressed": selected === day,
      onClick: () => onSelect(day === selected ? "" : day),
    } };
  });
  const visible = selected ? items.filter(item => item.day === selected) : items;
  return (
    <div className={styles.week}>
      <section aria-labelledby="calendar-schedule">
        <div className={styles.head}>
          <h2 id="calendar-schedule">{t.schedule}</h2>
          <button type="button" aria-pressed={!selected} onClick={() => onSelect("")}>{t.wholeWeek}</button>
        </div>
        <div role="group" aria-label={t.chooseDay} className={styles.dates}>
          {days.map(({ day, count, label, props }) => (
            <button type="button" key={day} {...props} aria-current={day === today ? "date" : undefined}>
              <span>{label.slice(0, 2)}</span>{" "}
              <time dateTime={day}>{Number(day.slice(-2))}</time>{" "}
              <small aria-hidden="true">{count || "–"}</small>
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {visible.length > 0 && <p className={styles.count}>{selected ? weekdayText(selected) + ", " : ""}{t.resultCount(visible.length)}</p>}
          {visible.length ? <Days items={visible} key={selected} /> : <p className={styles.empty}>{items.length ? t.emptyDay : t.empty}</p>}
        </div>
      </section>
    </div>
  );
}

/**
 * Teacher: "Kalendar" (NF-N-KAL-WEB). By weeks or as a list, filtered by course and kind; each item links to its
 * assignment or to the mentored works. Loading, signed out, not a teacher and unavailable are different states;
 * the unavailable one reads again. Nothing is ranked or coloured by lateness (PRODUCT §5.2, §6.4).
 */
export default function TeacherCalendarPage({ client, today, leave, initialDay = "" }: { initialDay?: string; client?: () => CalendarCall; today?: string; leave?: (href: string) => void }) {
  const { base } = useHost();
  const filterGroup = useRef<HTMLDivElement>(null);
  const [day, selectDay] = useReturnState("teacher-calendar:day", initialDay);
  // POST-WEB-ZADANI-PRIKAZI-POPISI-LOGIKA: the person's default calendar view (the month is not offered here: the week).
  const views = useViewDefaults(null);
  const [mode, setMode] = useDefaultedState<ViewMode>("teacher-calendar:mode", views.calendar.effective === "popis" ? "list" : "week");
  const [anchor, setAnchor] = useReturnState("teacher-calendar:anchor", () => weekStart(initialDay || today || zagrebToday()));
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
  const date = today ?? zagrebToday();
  const current = weekStart(date);
  const step = (direction: -1 | 0 | 1) => {
    selectDay("");
    setAnchor((a) => direction === 0 ? current : stepAnchor(a, mode, direction));
  };
  const heading = mode === "week" ? t.weekOf(dayText(range.from), dayText(range.to)) : t.listOf(dayText(range.from), dayText(range.to));

  let body;
  if (read === null || read.kind === "signedOut") body = <PageState kind="loading" label={read === null ? t.loading : hostText.signingIn} />;
  else if (read.kind === "notTeacher") body = <PageState kind="empty" text={hr.teacher.signedOut} />;
  else if (read.kind === "unavailable") body = <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => setAttempt((n) => n + 1)} />;
  else if (mode === "week" && (shown.length > 0 || items.length === 0)) body = (
    <Week items={shown} anchor={anchor} today={date} selected={day} onSelect={selectDay} />
  );
  else if (items.length === 0) body = <PageState kind="empty" text={t.empty} />;
  else if (shown.length === 0) body = (
    <PageState kind="empty" text={t.emptyFiltered} action={
      <RowAction onClick={() => {
        setFilters(NO_FILTERS);
        filterGroup.current?.querySelector("select")?.focus();
      }}>{t.filters.reset}</RowAction>
    } />
  );
  else body = <><p className={styles.count} role="status">{t.resultCount(shown.length)}</p><Days items={shown} /></>;

  return (
    <TeacherFrame compact title={t.title} lead={heading} align="start">
      <div className={styles.calendar}>
        <CalmFilters label={t.views.label} value={mode}
          filters={[{ value: "week", label: t.views.week }, { value: "list", label: t.views.list }]}
          onChange={(value) => { selectDay(""); setMode(value === "week" ? "week" : "list"); }}
          end={
            <span className={styles.period} role="group" aria-label={t.nav.label}>
              <button type="button" className={styles.previous} onClick={() => step(-1)}><LinkArrow /><span className={styles.hidden}>{t.nav.previous}</span></button>
              <button type="button" aria-pressed={anchor === current} onClick={() => step(0)}>{t.nav.today}</button>
              <button type="button" className={styles.next} onClick={() => step(1)}><LinkArrow /><span className={styles.hidden}>{t.nav.next}</span></button>
            </span>
          } />

        <div className={styles.filters} ref={filterGroup} role="group" aria-label={t.filters.label}>
          <Select label={t.filters.course} value={filters.course} onChange={(e) => { selectDay(""); setFilters({ ...filters, course: e.target.value }); }}
            placeholder={t.filters.allCourses} options={courses} />
          <Select label={t.filters.kind} value={filters.kind} onChange={(e) => { selectDay(""); setFilters({ ...filters, kind: e.target.value }); }}
            placeholder={t.filters.allKinds} options={kindOptions()} />
        </div>
        <div className={styles.filters}>
          <RowAction onClick={() => { selectDay(""); setMode("list"); setFilters({ ...filters, kind: "consultation" }); }}>Termini konzultacija</RowAction>
          {filters.kind === "consultation" && <RowAction href={appHref(base, "/nastavnik/radovi-uz-mentora")}>Zapisnici po mentoriranom radu</RowAction>}
        </div>
        {read?.kind === "ready" && filters.kind === "consultation" && <Consultations client={client} base={base} />}
        {read?.kind === "ready" && <BusyWeeks items={items} current={current} />}
        <div aria-live={mode === "week" && read?.kind === "ready" && shown.length > 0 ? undefined : "polite"}>{body}</div>
      </div>
    </TeacherFrame>
  );
}

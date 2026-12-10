"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, PageState, Select } from "@ductura/ui";

import { goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { TeacherFrame } from "../shell/TeacherPage";
import { hostText } from "../../../text";
import { messagesHr as hr } from "../../../../../../locales/hr";
import { calendarText as t } from "./messages.hr";
import {
  applyFilters, courseOptions, dayText, groupByDay, itemHref, kindOptions, metaText, NO_FILTERS, rangeOf, stepAnchor,
  timeText, weekdayText, weekStart, type CalendarItem, type Filters, type ViewMode,
} from "./model";
import { readCalendar, type CalendarCall, type CalendarRead } from "./port";

/** Today in Europe/Zagreb as YYYY-MM-DD. */
function zagrebToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now());
}

function Days({ items }: { items: readonly CalendarItem[] }) {
  const { base } = useHost();
  return (
    <div>
      {groupByDay(items).map((group) => (
        <section key={group.day} aria-labelledby={`kal-${group.day}`}>
          <h3 id={`kal-${group.day}`}>{`${weekdayText(group.day)}, ${dayText(group.day)}`}</h3>
          <ul aria-label={`${weekdayText(group.day)}, ${dayText(group.day)}`} className="list">
            {group.items.map((item, i) => (
              <li key={`${item.kind}-${item.assignmentId}-${item.at}-${i}`}>
                <a href={appHref(base, itemHref(item))} aria-label={t.open(item.title)}>{item.title}</a>
                <p className="meta">{`${t.at(timeText(item.at))}, ${metaText(item)}`}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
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
  const [mode, setMode] = useState<ViewMode>("week");
  const [anchor, setAnchor] = useState(() => weekStart(today ?? zagrebToday()));
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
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

  const items = read?.kind === "ready" ? read.items : [];
  const shown = useMemo(() => applyFilters(items, filters), [items, filters]);
  const courses = useMemo(() => courseOptions(items), [items]);
  const heading = mode === "week" ? t.weekOf(dayText(range.from), dayText(range.to)) : t.listOf(dayText(range.from), dayText(range.to));

  let body;
  if (read === null || read.kind === "signedOut") body = <PageState kind="loading" label={read === null ? t.loading : hostText.signingIn} />;
  else if (read.kind === "notTeacher") body = <PageState kind="empty" text={hr.teacher.signedOut} />;
  else if (read.kind === "unavailable") body = <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => setAttempt((n) => n + 1)} />;
  else if (items.length === 0) body = <PageState kind="empty" text={t.empty} />;
  else if (shown.length === 0) body = <PageState kind="empty" text={t.emptyFiltered} />;
  else body = <><p role="status">{t.resultCount(shown.length)}</p><Days items={shown} /></>;

  return (
    <TeacherFrame title={t.title} lead={t.lead}>
      <div role="group" aria-label={t.views.label} className="segmented">
        <Button tone="segment" aria-pressed={mode === "week"} onClick={() => setMode("week")}>{t.views.week}</Button>
        <Button tone="segment" aria-pressed={mode === "list"} onClick={() => setMode("list")}>{t.views.list}</Button>
      </div>
      <div role="group" aria-label={t.nav.label}>
        <Button tone="secondary" onClick={() => setAnchor((a) => stepAnchor(a, mode, -1))}>{t.nav.previous}</Button>
        <Button tone="secondary" onClick={() => setAnchor(weekStart(today ?? zagrebToday()))}>{t.nav.today}</Button>
        <Button tone="secondary" onClick={() => setAnchor((a) => stepAnchor(a, mode, 1))}>{t.nav.next}</Button>
      </div>
      <h2>{heading}</h2>
      <div role="group" aria-label={t.filters.label}>
        <Select label={t.filters.course} value={filters.course} onChange={(e) => setFilters((f) => ({ ...f, course: e.target.value }))}
          placeholder={t.filters.allCourses} options={courses} />
        <Select label={t.filters.kind} value={filters.kind} onChange={(e) => setFilters((f) => ({ ...f, kind: e.target.value }))}
          placeholder={t.filters.allKinds} options={kindOptions()} />
      </div>
      <div aria-live="polite">{body}</div>
    </TeacherFrame>
  );
}

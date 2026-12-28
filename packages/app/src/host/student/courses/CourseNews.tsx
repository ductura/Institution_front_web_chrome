"use client";

// The last announcement and this week of the chosen course on "Moji kolegiji", through the same reads as its own page.
import { LinkArrow } from "@ductura/ui";
import { useEffect, useState } from "react";

import { LoadAlert } from "../../states/States";
import { pastDateTime } from "../home/format";
import look from "../look/look.module.css";
import { announcementsText } from "./announcements.messages.hr";
import { readAnnouncements, type AnnouncementsRead } from "./announcements";
import styles from "./CourseDesk.module.css";
import { coursesText as t } from "./messages.hr";
import { currentWeek } from "./plan-week";
import { materialHref, weekLabel } from "./weekly-plan/model";
import { weeklyPlanText } from "./weekly-plan/messages.hr";
import { planPort, type PlanRead } from "./weekly-plan/port";

export type NewsReads = { announcements: Map<string, AnnouncementsRead>; plans: Map<string, PlanRead> };
export const newsReads = (): NewsReads => ({ announcements: new Map(), plans: new Map() });

/** One read per course and visit; a failed one is not kept, so choosing the course again asks again. */
function useKept<T extends { readonly kind: string }>(kept: Map<string, T>, id: string, read: () => Promise<T>): [T | null, () => void, boolean] {
  const [answer, setAnswer] = useState<T | null>(() => kept.get(id) ?? null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (kept.has(id)) return;
    let live = true;
    void read().then((value) => {
      if (value.kind === "ready") kept.set(id, value);
      if (live) setAnswer(value);
    });
    return () => { live = false; };
    // The course is this component's key; `attempt` asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  return [answer, () => { setAnswer(null); setAttempt((n) => n + 1); }, answer === null && attempt > 0];
}

export function CourseNews({ courseId, href, now, kept }: { courseId: string; href: string; now: number; kept: NewsReads }) {
  const [news, retry, again] = useKept(kept.announcements, courseId, () => readAnnouncements("student", courseId));
  const [plan] = useKept(kept.plans, courseId, () => planPort.read("student", courseId));
  const last = news?.kind === "ready" ? news.page.announcements[0] : undefined;
  const at = plan?.kind === "ready" ? currentWeek(plan.plan.weeks, now) : null;
  const files = at?.week.materials.flatMap((m) => { const to = materialHref(courseId, m); return to === null ? [] : [{ m, to }]; }) ?? [];
  return (
    <>
      <section className={styles.news} aria-busy={news === null}>
        <h3>{t.lastNews}</h3>
        {news === null && !again ? <p className={look.quiet} role="status">{t.loading}</p>
          : last !== undefined ? (
            <>
              <a href={`${href}#objava-${last.announcementId}`}>{last.title}</a>
              <p className={look.quiet}>{pastDateTime(last.createdAt, now)}</p>
              <p className={look.text} data-short="">{last.body}</p>
            </>
          ) : news?.kind === "ready" ? <p className={look.quiet}>{t.noNews}</p>
            : news === null || news.kind === "unavailable" ? <LoadAlert body={t.newsUnavailable} retry={{ label: t.retry, onRetry: retry, busy: again ? t.loading : undefined }} />
            : <p className={look.quiet} role="alert">{news.kind === "denied" ? announcementsText.denied : t.newsUnavailable}</p>}
      </section>
      {at === null ? null : (
        <section className={styles.news}>
          <h3>{at.ahead ? t.nextWeek : t.thisWeek}</h3>
          <a href={`${href}#kolegij-tjedni-plan`}>{weekLabel(at.week)}</a>
          {at.week.note === null ? null : <p className={look.text} data-short="">{at.week.note}</p>}
          {files.length === 0 ? null : (
            <ul className={styles.files} aria-label={weeklyPlanText.materials}>
              {files.slice(0, 3).map(({ m, to }) => (
                <li key={m.materialId}>
                  {/^https:/.test(to) ? <a href={to} target="_blank" rel="noopener noreferrer">{m.title}<LinkArrow external /></a> : <a href={to} rel="noopener noreferrer">{m.title}</a>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

"use client";

import { hrCount } from "@ductura/ui";
import { useMemo } from "react";

import { CLASH_HOURS, semesterLoad, type Clash } from "./load";
import type { TaskRow } from "./model";
import { homeText as t } from "./messages.hr";
import { weekTitle } from "./week";
import styles from "./TasksDesk.module.css";

const l = t.load;

function clashText(clash: Clash): string {
  if (clash.kind === "week") {
    return l.clashWeek
      .replace("{week}", weekTitle(clash.start))
      .replace("{count}", hrCount(clash.rows.length, t.desk.deadlineForms))
      .replace("{titles}", clash.rows.map((row) => row.title).join(", "));
  }
  return l.clashClose.replace("{first}", clash.first.title).replace("{second}", clash.second.title).replace("{hours}", String(CLASH_HOURS));
}

/**
 * STU-OPTERECENJE-WEB: the semester's load by week and the clashes of deadlines, from the rows the page already has.
 * Logic only, with the page's existing classes; its look is Design Studio's (-IZGLED). Nothing when no deadline is
 * ahead.
 */
export function SemesterLoad({ rows, now }: { rows: readonly TaskRow[]; now: number }) {
  const { weeks, clashes } = useMemo(() => semesterLoad(rows, now), [rows, now]);
  if (weeks.length === 0) return null;
  return (
    <section aria-labelledby="po-opterecenje">
      <h3 id="po-opterecenje" className={styles.planHead}>{l.heading}</h3>
      <p className={styles.dnote}>{l.note}</p>
      {clashes.length === 0 ? <p className={styles.dnote}>{l.noClash}</p> : (
        // Paragraphs, not list items: a clash names tasks, and the task list's rows are found as list items by title.
        <div role="group" aria-label={l.clashLabel}>
          {clashes.map((clash) => (
            <p key={clash.kind === "week" ? `w:${clash.start}` : `c:${clash.first.id}:${clash.second.id}`} className={styles.dnote}>{clashText(clash)}</p>
          ))}
        </div>
      )}
      <ul aria-label={l.weeksLabel}>
        {weeks.map((week) => (
          <li key={week.start} className={styles.dnote} data-crowded={week.crowded || undefined}>
            {l.week
              .replace("{week}", weekTitle(week.start))
              .replace("{deadlines}", week.deadlines === 0 ? l.noDeadline : hrCount(week.deadlines, t.desk.deadlineForms))
              .replace("{open}", String(week.open))}
            {week.crowded ? ` ${l.crowded}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

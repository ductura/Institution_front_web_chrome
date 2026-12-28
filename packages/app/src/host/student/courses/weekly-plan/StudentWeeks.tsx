"use client";

// The weekly plan as the student reads it: a small ruler of the semester that leads to the materials, and a row a week.
import { LinkArrow } from "@ductura/ui";

import { protoDateTime } from "../../home/format";
import look from "../../look/look.module.css";
import { currentWeek } from "../plan-week";
import { materialHref, sizeLabel, weekLabel, type Week } from "./model";
import { weeklyPlanText as t } from "./messages.hr";
import styles from "./StudentWeeks.module.css";

const shortDay = (iso: string): string => { const [, m, d] = iso.split("-"); return `${Number(d)}. ${Number(m)}.`; };

export type TaskLinks = ReadonlyMap<string, { href: string; detail: string }>;

export function StudentWeeks({ courseId, weeks, taskLinks, now }: { courseId: string; weeks: readonly Week[]; taskLinks: TaskLinks | undefined; now: number }) {
  const at = currentWeek(weeks, now);
  const running = at !== null && !at.ahead ? at.week.weekNumber : null;
  // Only a week with something to open has a target; the first one is where the index of the page leads.
  const usable = weeks.filter((w) => w.materials.some((m) => materialHref(courseId, m) !== null));
  const target = (w: Week) => (w === usable[0] ? "kolegij-materijali" : `kolegij-materijali-${w.weekNumber}`);
  return (
    <>
      {usable.length < 2 ? null : (
        <nav className={styles.ruler} aria-label={t.materials}>
          <span aria-hidden="true">{t.materials}</span>
          {weeks.map((w) => {
            const marks = <><b>{w.weekNumber}.</b><span className={styles.marks} aria-hidden="true">{w.materials.slice(0, 4).map((m) => <i key={m.materialId} />)}</span></>;
            const here = w.weekNumber === running || undefined;
            return usable.includes(w) ? <a key={w.weekNumber} href={`#${target(w)}`} data-now={here} aria-label={t.materialsOf.replace("{week}", weekLabel(w))}>{marks}</a>
              : <span key={w.weekNumber} data-now={here} aria-hidden="true">{marks}</span>;
          })}
        </nav>
      )}
      <ol className={styles.weeks} aria-label={t.title}>
        {weeks.map((w) => (
          <li key={w.weekNumber} data-testid="tjedan" data-week={w.weekNumber} data-now={w.weekNumber === running || undefined}>
            <span className={look.day} aria-hidden="true"><b>{w.weekNumber}.</b><small>{w.startsOn === null ? null : shortDay(w.startsOn)}</small></span>
            <div>
              <h3><span className={look.sr}>{w.title === null ? weekLabel(w) : weekLabel(w).slice(0, -w.title.length)}</span>{w.title ?? <span aria-hidden="true">{t.untitled}</span>}</h3>
              {w.startsOn === null ? null : <p className={look.sr}>{t.startsOn.replace("{date}", shortDay(w.startsOn))}</p>}
              {w.weekNumber === running ? <p className={styles.now}>{t.now}</p> : null}
              {w.note === null ? null : <p className={look.told}>{w.note}</p>}
            </div>
            {w.materials.length === 0 && w.assignments.length === 0 ? null : (
              <div>
                {w.materials.length === 0 ? null : (
                  <ul id={usable.includes(w) ? target(w) : undefined} tabIndex={-1} aria-label={t.materials}>
                    {w.materials.map((m) => {
                      const href = materialHref(courseId, m);
                      const about = [t.kind[m.kind], m.fileName, sizeLabel(m.byteSize)].filter((x) => x !== null && x !== "").join(", ");
                      return (
                        <li key={m.materialId} data-testid="tjedan-materijal">
                          {href === null ? <b>{m.title}</b> : /^https:/i.test(href)
                            ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={t.openNamedNewTab.replace("{title}", m.title)}>{m.title}<LinkArrow external /></a>
                            : <a href={href} rel="noopener noreferrer" aria-label={t.openNamed.replace("{title}", m.title)}>{m.title}<LinkArrow /></a>}
                          <span>{about}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {w.assignments.length === 0 ? null : (
                  <ul aria-label={t.assignments}>
                    {w.assignments.map((a) => {
                      const link = taskLinks?.get(a.assignmentId);
                      const detail = link ? link.detail : t.due.replace("{when}", protoDateTime(a.dueAt));
                      return (
                        <li key={a.assignmentId}>
                          {link ? <a href={link.href}>{a.title}<LinkArrow /></a> : <b>{a.title}</b>}
                          <span>{detail === "" ? t.task : `${t.task}, ${detail.charAt(0).toLowerCase()}${detail.slice(1)}`}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

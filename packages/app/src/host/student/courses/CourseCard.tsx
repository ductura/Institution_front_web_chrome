"use client";

// VIZ-KARTICA-KOLEGIJA (Plan 8, stol-kartica.html, odobreno 30. 11.), Daniel 6. 12. (Moji kolegiji a, b, c): the
// course tile is no longer a separate grid above the courses; its summary is the head of the course's own card, on
// the same glass. Only real data: the next deadline and the progress come from the same read as the page. The
// teacher is not in student.assignments.get (waits for SRV), so no teacher line is drawn.
// Daniel 8. 12. (DIZ-KARTICE-KOLEGIJI): the course is the "Moji zadaci" task card, so the summary is two plain parts
// of the card's one line; the next deadline's date is the card's leaf and its time left the bar under the link.
// The leaf and the bar are for the eye only, so the line keeps the deadline's days badge for every reader.
import { protoDateTime as whenHr } from "../home/format";
import { coursesText as t } from "./messages.hr";
import { daysBadge, daysUntil, isNearDays, openDeadlines, progressOf, type CardWorkState } from "./model";
import type { Course } from "./read";

/** The next open deadline of a course, or null; the card draws its leaf and its time left from it. */
export function nextDeadline(course: Course, states: ReadonlyMap<string, CardWorkState> | null | undefined, now: Date) {
  return openDeadlines(course.assignments, states, now)[0] ?? null;
}

/** The summary in the card's line: the next deadline's task, or why there is none, and the progress. Nothing for a course with no task. */
export function CourseSummary({ course, states, now }: { course: Course; states: ReadonlyMap<string, CardWorkState> | null | undefined; now: Date }) {
  if (course.assignments.length === 0) return null;
  const next = nextDeadline(course, states, now);
  const progress = progressOf(course.assignments, states);
  const allDone = progress !== null && progress.done === progress.total;
  const days = next === null ? null : daysUntil(next.dueAt, now);
  return (
    <>
      <span>{next === null ? (allDone ? t.cardAllSubmitted : t.cardNoDeadlines) : <>{t.cardNext}: <b>{next.title}</b></>}</span>
      {next === null || days === null ? null : (
        <span data-tone={isNearDays(days) ? "near" : undefined} title={whenHr(next.dueAt)}>{daysBadge(days)}</span>
      )}
      {progress === null ? null : <span>{t.cardProgress} {progress.done}/{progress.total}</span>}
    </>
  );
}

// WEB-2113: the student host's own copy of src/components/student/AccessLogView.tsx, on the host catalogue.
import { MONTHS_GENITIVE_HR } from "../../../../../../src/components/i18n/hr.ts";
import { LoadAlert } from "../../states/States";
import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import type { AccessLogDay, AccessLogRow } from "./days";
import styles from "./AccessLogView.module.css";
import { studentHostHr as t } from "../i18n/messages.hr.ts";

/**
 * DAN-294 (S-42, contract on #1836, c.6814737263): the student's own access
 * log as the server read it. Each stored opening is one row of five minutes
 * under its Zagreb day, the newest first; nothing is summed, counted or timed
 * (D-274 MQ10, PRODUCT §5 rule 17). A reader without a name pair is shown by
 * role alone. No state of its own: the caller gives it the days of one page (readAccessLogPage).
 */

const a = t.accessLog;

export function dayHeading(day: AccessLogDay): string {
  // S-42: the full month name, "Četvrtak, 26. studenoga 2026.".
  return `${a.weekdays[day.weekday]}, ${day.day}. ${MONTHS_GENITIVE_HR[day.month - 1]} ${day.year}.`;
}

/** The reader's text parts: name and role are separate elements (no "·"); a reader without a name is the role alone. */
export function readerParts(row: AccessLogRow): string[] {
  if (row.reader === null) return [a.roleAlone[row.role]];
  return [`${row.reader.givenName} ${row.reader.familyName}`, a.roles[row.role]];
}

export function readerLabel(row: AccessLogRow) {
  return <span className={styles.reader}>{readerParts(row).map((part, i) => <span key={i}>{part}</span>)}</span>;
}

/** The newest opening in one sentence, for the head of the first page: "Posljednji put: Nastavnik B, mentor, 9. studenoga 2026. u 11:00." */
export function lastOpening(days: readonly AccessLogDay[]): string | null {
  const day = days[0];
  const row = day?.entries[0];
  if (day === undefined || row === undefined) return null;
  return a.last.replace("{who}", readerParts(row).join(", ")).replace("{date}", `${day.day}. ${MONTHS_GENITIVE_HR[day.month - 1]} ${day.year}.`).replace("{time}", row.from);
}

// `datetime` is the UTC instant: on the autumn change two windows share a Zagreb wall clock.
function Row({ row }: { row: AccessLogRow }) {
  return (
    <li>
      <time dateTime={new Date(row.at).toISOString()}>{`${row.from}–${row.to}`}</time>
      {readerLabel(row)}
      <span>{a.surfaces[row.surface]}</span>
    </li>
  );
}

/**
 * `olderHref` is the next older page when there is one; `newestHref` is set on
 * a continuation, which leads back to the newest days and, when empty, says no
 * older openings exist rather than that the log is empty.
 */
export function AccessLogDays({ days, olderHref, newestHref = null }: { days: AccessLogDay[]; olderHref: string | null; newestHref?: string | null }) {
  const newest = newestHref === null ? null : <a className={look.btn} href={newestHref}>{a.newest}</a>;
  if (days.length === 0) {
    return newest === null ? <p className={look.state}>{a.empty}</p> : <><p className={look.state}>{a.noOlder}</p><p className={sheet.gap}>{newest}</p></>;
  }
  return (
    <>
      {days.map((day) => (
        <section key={day.key} className={styles.day}>
          <h2>
            <span className={look.sr}>{dayHeading(day)}</span>
            <span className={sheet.big} aria-hidden="true"><b>{day.day}</b><span><strong>{MONTHS_GENITIVE_HR[day.month - 1]} {day.year}.</strong>{a.weekdays[day.weekday]}</span></span>
          </h2>
          <ul>
            {day.entries.map((row) => <Row key={row.id} row={row} />)}
          </ul>
        </section>
      ))}
      {/* Plain links read on the server; the older one carries the cursor of the oldest row shown. */}
      {(olderHref !== null || newest !== null) && (
        <p className={`${sheet.wrap} ${styles.more}`}>
          {olderHref !== null && <a className={look.btn} href={olderHref}>{a.older}{ICONS.arrow}</a>}
          {newest}
        </p>
      )}
    </>
  );
}

/** S-42: the frame in the error colour with "Pokušaj ponovno" under it (the shared LoadAlert). */
export function AccessLogUnavailable({ onRetry }: { onRetry: () => void }) {
  return <LoadAlert body={a.unavailable} retry={{ label: a.retry, onRetry }} />;
}

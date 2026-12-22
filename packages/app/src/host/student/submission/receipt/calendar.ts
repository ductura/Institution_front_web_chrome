// STE-PRE-1 (logic): "Dodaj u kalendar" on the submission's confirmation: one iCalendar file (RFC 5545) for the
// deadline of this work, made in the browser. Only the title, the course and the deadline go in; nothing is
// sent to the server (as the deadlines of the home, P-14).
import { foldLine, icsDate, icsText } from "../../home/calendar";

export type DeadlineEvent = {
  readonly assignmentId: string;
  readonly title: string;
  readonly course: string;
  /** The deadline that applies, an instant. */
  readonly dueAt: string;
};

export const receiptIcsFile = (assignmentId: string): string =>
  `ductura-rok-${assignmentId.replace(/[^A-Za-z0-9_-]/g, "") || "rad"}.ics`;

/** The file for one deadline, or null when the deadline is no instant (nothing to add). */
export function receiptIcs(event: DeadlineEvent, now: number): { readonly text: string; readonly file: string } | null {
  const due = Date.parse(event.dueAt);
  if (Number.isNaN(due)) return null;
  const at = icsDate(due);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ductura//student//HR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${icsText(event.assignmentId)}@ductura.invalid`, `DTSTAMP:${icsDate(now)}`, `DTSTART:${at}`, `DTEND:${at}`,
    `SUMMARY:${icsText(`Rok: ${event.title} (${event.course})`)}`, "END:VEVENT", "END:VCALENDAR",
  ];
  return { text: `${lines.map(foldLine).join("\r\n")}\r\n`, file: receiptIcsFile(event.assignmentId) };
}

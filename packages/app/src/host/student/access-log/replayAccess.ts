import type { ReplaySession } from "@/client/replay";
import { WINDOW_MS, zagrebDate, type AccessLogDay, type AccessLogRow } from "./days";
import type { AccessLogCursor, AccessLogRead } from "./read";

/** One line of the timeline: the start of a writing session or an opening of the work. */
export type ReplayAccessMoment =
  | { readonly kind: "start"; readonly at: number; readonly session: ReplaySession }
  | { readonly kind: "opening"; readonly at: number; readonly row: AccessLogRow };
export type ReplayAccessDay = Omit<AccessLogDay, "entries"> & { readonly moments: readonly ReplayAccessMoment[] };

/**
 * One page of the student's log and the starts of writing sessions as one timeline, newest first.
 * Both times are the server's clock. `documentId` and `cursor` are the ones the page was requested with.
 *
 * An opening is known only to five minutes, so a session that started in the same window has no known
 * order to it; it is listed below the opening and the screen says so. An opening never names a session
 * or a revision. The server ends a page on a whole window, so each session belongs to exactly one page:
 * from the window where the older page starts up to the window of the cursor.
 */
export function replayAccessDays(
  documentId: string,
  sessions: readonly ReplaySession[],
  page: { readonly documentId: string; readonly cursor: AccessLogCursor | null; readonly log: AccessLogRead },
): ReplayAccessDay[] | null {
  if (!documentId || page.documentId !== documentId || page.log.kind !== "ok") return null;
  const oldest = page.log.next === null ? -Infinity : Date.parse(page.log.next.beforeAt);
  const before = page.cursor === null ? Infinity : Date.parse(page.cursor.beforeAt);
  const window = (at: number) => Math.floor(at / WINDOW_MS) * WINDOW_MS;
  const moments: ReplayAccessMoment[] = page.log.days.flatMap(day => day.entries).map(row => ({ kind: "opening", at: row.at, row }));
  for (const session of sessions) {
    const at = Date.parse(session.startedAt);
    if (window(at) >= oldest && window(at) < before) moments.push({ kind: "start", at, session });
  }
  // Stable: openings of one window keep the log's order; the later of two sessions comes first.
  moments.sort((a, b) => window(b.at) - window(a.at)
    || Number(a.kind === "start") - Number(b.kind === "start")
    || (a.kind === "start" && b.kind === "start" ? b.at - a.at || b.session.number - a.session.number : 0));
  const days: (ReplayAccessDay & { moments: ReplayAccessMoment[] })[] = [];
  for (const moment of moments) {
    const date = zagrebDate(moment.at);
    let day = days.at(-1);
    if (day?.key !== date.key) days.push(day = { ...date, moments: [] });
    day.moments.push(moment);
  }
  return days;
}

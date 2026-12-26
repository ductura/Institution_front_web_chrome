import type { ReplaySession } from "@/client/replay";
import { zagrebLocalMinute } from "@/lib/i18n/zagreb";
import type { AccessLogDay } from "../../student/access-log/days";
import type { AccessLogRead } from "../../student/access-log/read";

export type ReplayAccessDay = AccessLogDay & { readonly starts: readonly ReplaySession[] };

/**
 * One page of the student's log, tagged with the documentId used for the request.
 * Five-minute access windows identify neither a writing session nor a revision.
 * Keep the two lists separate, sharing only the Zagreb date of their starts.
 */
export function replayAccessDays(
  documentId: string,
  sessions: readonly ReplaySession[],
  page: { readonly documentId: string; readonly log: AccessLogRead },
): ReplayAccessDay[] | null {
  if (!documentId || page.documentId !== documentId || page.log.kind !== "ok") return null;
  const starts = new Map<string, ReplaySession[]>();
  for (const session of sessions) {
    const key = zagrebLocalMinute(session.startedAt).slice(0, 10);
    const day = starts.get(key);
    if (day) day.push(session);
    else starts.set(key, [session]);
  }
  return page.log.days.map(day => ({ ...day, starts: starts.get(day.key) ?? [] }));
}

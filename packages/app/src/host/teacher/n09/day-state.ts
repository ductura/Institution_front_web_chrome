import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { zagrebInstant, zagrebLocalMinute } from "@/lib/i18n/zagreb";
import { sessionDate, sessionSpans } from "./model";
import { shownRecord } from "./shown-record";

type Player = Extract<ReplayPlayer, { ok: true }>;
export const localDay = (iso: string) => zagrebLocalMinute(iso).slice(0, 10);

// Session minutes say when the server received the record. They cannot place
// individual steps either side of midnight inside a session. Use the same
// grouped changes as the slider and never attribute an unseen step to a day.
export function dayState(record: Player, sessions: readonly ReplaySession[], day: string) {
  if (!zagrebInstant(day + "T00:00") || record.end !== "complete" || !sessions.length
    || record.entries.some(e => e.entry === "gap" || e.change.stepsNotReceived)) return null;
  const { player } = shownRecord(record, sessions);
  const changes = player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
  const spans = sessionSpans(sessions, changes);
  let covered = 0;
  let previous = "";
  let result = null;
  for (const span of spans) {
    const start = localDay(span.startedAt);
    const end = localDay(span.endedAt);
    if (!start || !end || span.first !== covered + 1 || span.startedAt < previous
      || span.endedAt < span.startedAt || (start <= day && day < end)) return null;
    previous = span.endedAt;
    covered = span.last;
    if (end <= day) result = { change: span.last, date: sessionDate(span.endedAt), earlier: end < day };
  }
  return covered === player.total && day <= localDay(previous) ? result : null;
}

// One session is a stretch of writing with pauses of at most thirty minutes, everywhere in the app; opening the work is not a
// session (orchestrator, 25. 12. 2026.). The rule of the process summary (`sessionsOf` of process-summary.ts on the server),
// so a screen that holds only the verified record numbers the sessions as the summary does. Pure, without React.

export const SESSION_BREAK_MINUTES = 30;

/** A session of the record: numbered from 1, by the places of its first and last segment, with the minutes they were seen in. */
export type WritingSession = { readonly number: number; readonly firstIndex: number; readonly lastIndex: number; readonly startedAt: string; readonly endedAt: string };

/**
 * The sessions of consecutive segments. A pause of exactly the threshold does not end one, and a session is only widened: a
 * clock that moved back, or two tabs at once, stay in the session they were seen in.
 */
export function writingSessions(segments: readonly { readonly from: string; readonly to: string }[], breakMinutes = SESSION_BREAK_MINUTES): readonly WritingSession[] {
  const found: { first: number; last: number; start: number; end: number }[] = [];
  for (const [i, segment] of segments.entries()) {
    const start = Date.parse(segment.from), end = Date.parse(segment.to), current = found.at(-1);
    if (current !== undefined && Math.max(0, start - current.end, current.start - end) <= breakMinutes * 60_000) {
      current.last = i;
      current.start = Math.min(current.start, start);
      current.end = Math.max(current.end, end);
    } else found.push({ first: i, last: i, start, end });
  }
  return found.map((s, i) => ({ number: i + 1, firstIndex: s.first, lastIndex: s.last, startedAt: new Date(s.start).toISOString(), endedAt: new Date(s.end).toISOString() }));
}

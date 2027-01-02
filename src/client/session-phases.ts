// 3-R05. Session boundaries are the replay's. Only verified PL-3R03 activity may subdivide them.
// Minutes are never inferred from events, elapsed time or the dates of the student's statements.
import { PHASE_TEXT, phaseOf, trailsIn, type NoteRow, type Phase, type Segments } from "./session-notes";

type Timed = Segments & { readonly activeMinutes?: number };
export type PhaseActivity = {
  readonly sessions: readonly (Timed & { readonly parts?: readonly Timed[] })[];
  readonly total: number;
};
export type PhaseRange = Timed & { readonly session: number; readonly valid: boolean; readonly phase: Phase | "none" | "unknown" };
const safe = (n: number | undefined): n is number => n !== undefined && Number.isSafeInteger(n) && n >= 0;

export function phaseRanges(sessions: readonly Segments[], rows: readonly NoteRow[], activity?: PhaseActivity | null): PhaseRange[] {
  let index = 0;
  for (const s of sessions) {
    if (s.firstIndex !== index || !safe(s.lastIndex) || s.lastIndex < index || s.lastIndex > 999999999) return [];
    index = s.lastIndex + 1;
  }
  const timed = activity?.sessions.length === sessions.length && activity.sessions.every((s, i) =>
    s.firstIndex === sessions[i]!.firstIndex && s.lastIndex === sessions[i]!.lastIndex) ? activity.sessions : null;
  const ranges = sessions.flatMap((s, i) => {
    const opening = timed?.[i];
    return (opening?.parts ?? [opening ?? { firstIndex: s.firstIndex, lastIndex: s.lastIndex }]).map(part =>
      ({ ...part, session: i + 1, rows: [] as NoteRow[] }));
  });
  // An anchor follows its own segment across splits and joins. Group once, even on a long record.
  for (const row of rows) {
    const match = /^session-phase\/(0|[1-9]\d{0,8})$/.exec(row.eventId);
    if (!match) continue;
    const at = Number(match[1]);
    let low = 0, high = ranges.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (ranges[mid]!.lastIndex < at) low = mid + 1;
      else high = mid;
    }
    const range = ranges[low];
    if (range && range.firstIndex <= at) range.rows.push(row);
  }
  return ranges.map(({ rows: local, ...part }) => {
    const trails = trailsIn(local, "phase", part);
    const valid = new Set(local.map(r => r.id)).size === local.length &&
      new Set(trails.map(t => t.head.eventId)).size === trails.length &&
      trails.every(({ head, earlier }) => (earlier.at(-1) ?? head).supersedes === null) &&
      trails.reduce((count, t) => count + t.earlier.length + 1, 0) === local.length;
    const active = trails.filter(t => t.head.text !== PHASE_TEXT.none);
    const phase = !valid || active.length > 1 ? "unknown" :
      active.length === 0 ? "none" : phaseOf(active[0]!.head) ?? "unknown";
    return { ...part, valid, phase };
  });
}

/** Only an exact reconciliation permits a bar. A pause between openings can make the totals differ. */
export function phaseMinutes(parts: readonly PhaseRange[], total: number | undefined) {
  if (!parts.length || !safe(total)) return null;
  const minutes = { draft: 0, development: 0, revision: 0, final: 0, none: 0, unknown: 0 };
  let sum = 0;
  for (const part of parts) {
    if (!safe(part.activeMinutes)) return null;
    minutes[part.phase] += part.activeMinutes;
    sum += part.activeMinutes;
  }
  return sum === total ? minutes : null;
}

// IDE-F4-WEB-NACRT-SREDINA-ROKA (idea 5, Daniel 17. 12., Ductus#2074 c.7807481355): from the middle of the
// assignment's period until its deadline, a draft the student has not yet sent is a prompt to send it to the
// mentor for review. The period comes from the assignment's notice (student.notice.get: opensAt, dueAt); a
// period the page does not know, or one that does not hold together, prompts nothing (B-6: no guessed value).

/** The assignment's period as the student's notice gives it; null where the notice is unread or gives none. */
export type WorkPeriod = { readonly opensAt: string | null; readonly dueAt: string | null };

const instant = (iso: string | null): number | null => {
  if (iso === null) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
};

/** The middle of the period, or null when either end is missing or invalid or the deadline is not after the opening. */
export function midDeadline(period: WorkPeriod | null): Date | null {
  if (period === null) return null;
  const opens = instant(period.opensAt);
  const due = instant(period.dueAt);
  if (opens === null || due === null || due <= opens) return null;
  return new Date(opens + Math.floor((due - opens) / 2));
}

/** True from the middle of the period up to (not including) the deadline. */
export function draftReviewDue(period: WorkPeriod | null, now: Date): boolean {
  const mid = midDeadline(period);
  const due = period === null ? null : instant(period.dueAt);
  if (mid === null || due === null) return false;
  const t = now.getTime();
  return t >= mid.getTime() && t < due;
}

/** The period of a notice read; anything but an available notice is unknown. */
export function periodOf(read: { kind: string; view?: { opensAt: string | null; dueAt: string | null } }): WorkPeriod | null {
  return read.kind === "available" && read.view ? { opensAt: read.view.opensAt, dueAt: read.view.dueAt } : null;
}

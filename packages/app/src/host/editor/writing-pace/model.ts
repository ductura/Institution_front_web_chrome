// WEB-TEMPO-PISANJA: what the pace says in words. Pure: the server's answer plus (in the editor) the words now.
import { writingPaceHr as t } from "./messages.hr";
import type { PaceBody } from "./read";

export type PaceView = {
  readonly state: "planned" | "reached" | "late" | "noScope" | "unavailable";
  /** The one sentence of the state; "" when the server has none. */
  readonly line: string;
  /** Present only when behind the plan after the deadline; a plain count, never a mark. */
  readonly remaining: number | null;
};

/** Day "2026-12-13" as "13. 12. 2026." (the text of the page; no time zone arithmetic). */
export function dayHr(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d}. ${m}. ${y}.`;
}

/**
 * `liveWords` (the editor's own count, when known) replaces the server's `wordsNow`; only the remaining words and
 * the daily pace are recomputed from it, the days left are the server's.
 */
export function paceView(body: PaceBody, liveWords?: number | null): PaceView {
  const pace = body.pace;
  const min = body.scope.wordMin;
  if (pace.status === "no_scope") return { state: "noScope", line: t.noScope, remaining: null };
  // WEB-PREGLED-PRAZNA-STANJA: no pace from the server is no line, not a sentence saying so.
  if (pace.status === "unavailable") return { state: "unavailable", line: "", remaining: null };
  if (min !== null && liveWords !== undefined && liveWords !== null) {
    const left = Math.max(0, min - liveWords);
    if (left === 0) return { state: "reached", line: t.reached, remaining: null };
    // The server's own days left when it planned; otherwise from its two days (a goal reached earlier can be lost again).
    const passed = pace.status === "deadline_passed" || (pace.status === "reached" && body.today > body.deadlineDay);
    if (passed) return { state: "late", line: t.late(left), remaining: left };
    const days = pace.status === "planned" ? pace.daysLeft : Math.max(1, daysBetween(body.today, body.deadlineDay));
    return { state: "planned", line: t.planned(Math.max(1, Math.ceil(left / days)), left, days), remaining: null };
  }
  if (pace.status === "reached") return { state: "reached", line: t.reached, remaining: null };
  if (pace.status === "deadline_passed") return { state: "late", line: t.late(pace.remainingWords), remaining: pace.remainingWords };
  return { state: "planned", line: t.planned(pace.wordsPerDay, pace.remainingWords, pace.daysLeft), remaining: null };
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

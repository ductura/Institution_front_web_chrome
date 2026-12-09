/**
 * How old the shown live text is, as the teacher's page can know it (ED-NASTAVNIK-UZIVO). The
 * route sends no time of the student's last edit, so the age is counted from when THIS page
 * received the change (`changedAt`), or from when it first received the text (`shownAt`). It
 * therefore never claims more than "no change reached this page".
 */

import type { LiveView } from "@/client/live-reader";

/** After this long without a change, a live text is called idle. A client constant, not a threshold P-01..P-04. */
export const LIVE_IDLE_AFTER_MS = 30_000;

export type LiveAge =
  | { kind: "changed"; ageMs: number; idle: boolean }
  | { kind: "sinceOpen"; ageMs: number; idle: boolean };

/** The age line for a view, or null when none applies (nothing shown, submitted, or the page stopped). */
export function liveAge(view: LiveView, nowMs: number): LiveAge | null {
  if (view.document === null || view.submitted || view.connection === "signedOut" || view.connection === "notFound") return null;
  const changedAt = view.changedAt ?? null;
  const shownAt = view.shownAt ?? null;
  const from = changedAt ?? shownAt;
  if (from === null) return null;
  const ageMs = Math.max(0, nowMs - from);
  return { kind: changedAt !== null ? "changed" : "sinceOpen", ageMs, idle: view.connection === "live" && ageMs >= LIVE_IDLE_AFTER_MS };
}

/** "manje od minute", "5 min", "2 h": whole units, rounded down. */
export function ageWords(ageMs: number, words: { lessThanMinute: string; minutes: string; hours: string }): string {
  const minutes = Math.floor(ageMs / 60_000);
  if (minutes < 1) return words.lessThanMinute;
  if (minutes < 60) return words.minutes.replace("{n}", String(minutes));
  return words.hours.replace("{n}", String(Math.floor(minutes / 60)));
}

/** A catalogue line with its `{when}` filled in. */
export function withWhen(line: string, when: string): string {
  return line.replace("{when}", when);
}

// The time left until the deadline as step 4 shows it: one large number with its unit, and the smaller unit beside it.
// The person's own clock counts it down; whether the submission is on time is still the server's answer.
import { hrPlural } from "@ductura/ui";

import type { Timing } from "./timing";

export type TimeLeft = { readonly value: number; readonly unit: string; readonly rest: string | null };

const DAYS = ["dan", "dana", "dana"] as const;
const HOURS = ["sat", "sata", "sati"] as const;
const MINUTES = ["minuta", "minute", "minuta"] as const;

const MINUTE = 60_000;

/** Null once the deadline has passed or cannot be read. Whole units only, never rounded up, so nothing is promised that is not there. */
export function timeLeft(dueAt: string, now: number): TimeLeft | null {
  const minutes = Math.floor((Date.parse(dueAt) - now) / MINUTE);
  if (!(minutes >= 0)) return null;
  const of = (value: number, unit: readonly [string, string, string], next: number, small: readonly [string, string, string]): TimeLeft =>
    ({ value, unit: hrPlural(value, unit), rest: next === 0 ? null : `${next} ${hrPlural(next, small)}` });
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return of(Math.floor(hours / 24), DAYS, hours % 24, HOURS);
  if (hours >= 1) return of(hours, HOURS, minutes % 60, MINUTES);
  return of(minutes, MINUTES, 0, MINUTES);
}

/** The deadline that counts for this student now; null when it has passed for them or is not known. */
export function deadlineNow(timing: Timing, dueAt: string | null): string | null {
  if (timing.kind === "extended" || timing.kind === "exception") return timing.until;
  return timing.kind === "open" ? dueAt : null;
}

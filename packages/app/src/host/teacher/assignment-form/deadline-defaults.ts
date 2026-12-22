// POST-WEB-NASTAVNIK-ZADANO-LOGIKA (Daniel 12. 12. 2026., settings and sounds): the teacher's own defaults,
// the section "Za nastavu" (default deadline, late rule, start of the review, notice about submissions).
// Logic only: the values come from the person's settings (teacher.* keys, written only with the confirmed
// teacher role), and a default never binds: it fills the new-assignment form, which the teacher can always change.
import { useCallback } from "react";

import type { PersonalSetting } from "@/client/personal-settings";
import type { PersonalProblem, PersonalStore } from "../../settings/personal/store";
import { usePersonalSetting } from "../../settings/personal/use-personal-setting";
import { zagrebWall } from "@/lib/i18n/zagreb";

export const TEACHER_DEFAULT_KEYS = {
  deadlineDays: "teacher.default_deadline_days",
  deadlineHour: "teacher.default_deadline_hour",
  late: "teacher.default_late",
  reviewStart: "teacher.review_start",
  submissionNotify: "teacher.submission_notify",
} as const;

export const LATE_CHOICES = ["ne_prima", "prima_s_oznakom"] as const;
export const REVIEW_START_CHOICES = ["prvi_neprocitani", "popis"] as const;
export const SUBMISSION_NOTIFY_CHOICES = ["svaka", "sazetak"] as const;
export type LateChoice = (typeof LATE_CHOICES)[number];
export type ReviewStartChoice = (typeof REVIEW_START_CHOICES)[number];
export type SubmissionNotifyChoice = (typeof SUBMISSION_NOTIFY_CHOICES)[number];

/** The server's own defaults and limits (catalogue of settings); used when no answer has come yet. */
export const DEADLINE_DAYS = { fallback: 7, min: 1, max: 120 } as const;
export const DEADLINE_HOUR = { fallback: 23, min: 0, max: 23 } as const;
export const LATE_FALLBACK: LateChoice = "ne_prima";
export const REVIEW_START_FALLBACK: ReviewStartChoice = "prvi_neprocitani";
export const SUBMISSION_NOTIFY_FALLBACK: SubmissionNotifyChoice = "svaka";

const inRange = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
function oneOf<T extends string>(value: string, choices: readonly T[], fallback: T): T {
  return (choices as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** A whole number inside its limits, else the fallback: a bad or stale value never makes a bad deadline. */
export function clampedDays(value: number): number {
  return inRange(value, DEADLINE_DAYS.min, DEADLINE_DAYS.max) ? value : DEADLINE_DAYS.fallback;
}
export function clampedHour(value: number): number {
  return inRange(value, DEADLINE_HOUR.min, DEADLINE_HOUR.max) ? value : DEADLINE_HOUR.fallback;
}

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

/**
 * The deadline a new assignment starts from, as the `datetime-local` text of the form (Zagreb time): `days`
 * calendar days after today in Zagreb, at `hour`:00. Calendar days, not 24-hour steps, so the hour holds
 * across the change of summer time.
 */
export function defaultDueLocal(nowMs: number, days: number, hour: number): string {
  const today = zagrebWall(nowMs);
  const day = new Date(Date.UTC(today.year, today.month - 1, today.day + clampedDays(days)));
  return `${pad(day.getUTCFullYear(), 4)}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}T${pad(clampedHour(hour))}:00`;
}

/** True when the late rule of the default lets a late submission in (marked as late). */
export const lateAllowedBy = (late: LateChoice): boolean => late === "prima_s_oznakom";

type Save<V> = (value: V | null) => Promise<"saved" | PersonalProblem>;
type Field<V> = { readonly value: V; readonly saving: boolean; readonly problem: PersonalProblem | null; readonly locked: boolean; readonly save: Save<V> };

export type TeacherDefaults = {
  /** True once the server (or this browser's copy of its answer) has said what the teacher's defaults are. */
  readonly known: boolean;
  /** True when the teacher chose the late rule (or the institution did): a bare default does not change the form. */
  readonly lateChosen: boolean;
  readonly deadlineDays: Field<number>;
  readonly deadlineHour: Field<number>;
  readonly late: Field<LateChoice>;
  readonly reviewStart: Field<ReviewStartChoice>;
  readonly submissionNotify: Field<SubmissionNotifyChoice>;
  /** Saves several defaults one after another; the first one the server does not keep stops the run. */
  readonly saveAll: (changes: Partial<{ deadlineDays: number; deadlineHour: number; late: LateChoice; reviewStart: ReviewStartChoice; submissionNotify: SubmissionNotifyChoice }>) => Promise<"saved" | PersonalProblem>;
};

function narrowed<V extends string>(setting: PersonalSetting | null, choices: readonly V[], fallback: V, shown: string): V {
  return setting === null ? fallback : oneOf(shown, choices, fallback);
}

/**
 * The five defaults of "Za nastavu". Each value is the server's (this browser's copy draws the first frame); a
 * value the contract would not allow is shown as the default, never as a limit-crossing number. A save keeps the
 * old value on screen until the server answers (B-6); a refusal leaves `problem` set on that field.
 */
export function useTeacherDefaults(store?: PersonalStore): TeacherDefaults {
  const days = usePersonalSetting(TEACHER_DEFAULT_KEYS.deadlineDays, DEADLINE_DAYS.fallback, store);
  const hour = usePersonalSetting(TEACHER_DEFAULT_KEYS.deadlineHour, DEADLINE_HOUR.fallback, store);
  const late = usePersonalSetting(TEACHER_DEFAULT_KEYS.late, LATE_FALLBACK, store);
  const review = usePersonalSetting(TEACHER_DEFAULT_KEYS.reviewStart, REVIEW_START_FALLBACK, store);
  const notify = usePersonalSetting(TEACHER_DEFAULT_KEYS.submissionNotify, SUBMISSION_NOTIFY_FALLBACK, store);

  const saveAll = useCallback<TeacherDefaults["saveAll"]>(async (changes) => {
    const steps: Array<() => Promise<"saved" | PersonalProblem>> = [];
    if (changes.deadlineDays !== undefined) steps.push(() => days.save(changes.deadlineDays!));
    if (changes.deadlineHour !== undefined) steps.push(() => hour.save(changes.deadlineHour!));
    if (changes.late !== undefined) steps.push(() => late.save(changes.late!));
    if (changes.reviewStart !== undefined) steps.push(() => review.save(changes.reviewStart!));
    if (changes.submissionNotify !== undefined) steps.push(() => notify.save(changes.submissionNotify!));
    for (const step of steps) {
      const outcome = await step();
      if (outcome !== "saved") return outcome;
    }
    return "saved";
  }, [days.save, hour.save, late.save, review.save, notify.save]);

  const field = <V,>(view: { saving: boolean; problem: PersonalProblem | null; locked: boolean; save: Save<V> }, value: V): Field<V> =>
    ({ value, saving: view.saving, problem: view.problem, locked: view.locked, save: view.save });

  return {
    known: days.setting !== null && hour.setting !== null,
    lateChosen: late.setting !== null && late.setting.source !== "default",
    deadlineDays: field(days, clampedDays(days.value)),
    deadlineHour: field(hour, clampedHour(hour.value)),
    late: field(late, narrowed(late.setting, LATE_CHOICES, LATE_FALLBACK, late.value)),
    reviewStart: field(review, narrowed(review.setting, REVIEW_START_CHOICES, REVIEW_START_FALLBACK, review.value)),
    submissionNotify: field(notify, narrowed(notify.setting, SUBMISSION_NOTIFY_CHOICES, SUBMISSION_NOTIFY_FALLBACK, notify.value)),
    saveAll,
  };
}

/** What a new-assignment form takes from the defaults: only a field the teacher has not touched. */
export type FormPrefill = { readonly dueAt: string; readonly lateAllowed: boolean | null };

export function formPrefill(defaults: Pick<TeacherDefaults, "known" | "lateChosen" | "deadlineDays" | "deadlineHour" | "late">, nowMs: number): FormPrefill | null {
  if (!defaults.known) return null;
  return {
    dueAt: defaultDueLocal(nowMs, defaults.deadlineDays.value, defaults.deadlineHour.value),
    lateAllowed: defaults.lateChosen ? lateAllowedBy(defaults.late.value) : null,
  };
}

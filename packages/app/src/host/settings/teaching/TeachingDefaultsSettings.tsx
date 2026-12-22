"use client";

import { Card } from "@ductura/ui";

import fields from "../../shared/form/form-fields.module.css";
import { useLocale } from "../../../i18n";
import type { PersonalStore } from "../personal/store";
import { ViewChoice } from "../views/ViewDefaultsSettings";
import {
  DEADLINE_HOUR,
  LATE_CHOICES,
  REVIEW_START_CHOICES,
  SUBMISSION_NOTIFY_CHOICES,
  useTeacherDefaults,
} from "../../teacher/assignment-form/deadline-defaults";

/** The deadline days on offer; a saved number outside them (any whole 1–120) still shows as its own choice. */
const DAYS = [1, 3, 7, 10, 14, 21, 30] as const;
const HOURS = Array.from({ length: DEADLINE_HOUR.max - DEADLINE_HOUR.min + 1 }, (_, i) => DEADLINE_HOUR.min + i);

/** "1 dan", "3 dana", "21 dan": Croatian takes "dan" after 1, 21, 31 … and "dana" after every other number. */
export function daysText(n: number, one: string, many: string): string {
  return `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;
}

/**
 * POST-WEB-NASTAVNIK-ZADANO-IZGLED: "Za nastavu" in the profile, only for the teacher. The default deadline
 * (days after today and the hour), the late rule, where the review starts and how submissions are announced,
 * kept on the teacher's account (POST-WEB-NASTAVNIK-ZADANO-LOGIKA). A default fills the new-assignment form;
 * every assignment can still change it.
 */
export function TeachingDefaultsSettings({ store }: { store?: PersonalStore }) {
  const t = useLocale().app.profile.teaching;
  const defaults = useTeacherDefaults(store);
  const days: number[] = DAYS.includes(defaults.deadlineDays.value as (typeof DAYS)[number])
    ? [...DAYS]
    : [...DAYS, defaults.deadlineDays.value].sort((a, b) => a - b);

  return (
    <Card level={2} title={t.heading}>
      <p>{t.hint}</p>
      <div className={fields.fields}>
        <ViewChoice label={t.deadlineDays} value={defaults.deadlineDays.value} values={days}
          names={(n) => daysText(n, t.day, t.days)} view={defaults.deadlineDays} />
        <ViewChoice label={t.deadlineHour} value={defaults.deadlineHour.value} values={HOURS}
          names={(h) => `${String(h).padStart(2, "0")}:00`} view={defaults.deadlineHour} />
        <ViewChoice label={t.late} value={defaults.late.value} values={LATE_CHOICES}
          names={(value) => t.lates[value]} view={defaults.late} />
        <ViewChoice label={t.reviewStart} value={defaults.reviewStart.value} values={REVIEW_START_CHOICES}
          names={(value) => t.reviewStarts[value]} view={defaults.reviewStart} />
        <ViewChoice label={t.submissionNotify} value={defaults.submissionNotify.value} values={SUBMISSION_NOTIFY_CHOICES}
          names={(value) => t.submissionNotifies[value]} view={defaults.submissionNotify} />
      </div>
    </Card>
  );
}

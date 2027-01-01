import { useEffect, useState } from "react";
import { zagrebDayOf } from "./week";

export function daysToFirstDeadline(official: number, personal: number | null, now: number) {
  const end = Math.min(Number.isFinite(official) ? official : Infinity, personal ?? Infinity);
  return Math.ceil((end - now) / 86_400_000);
}

/** Store only the first word count of the Zagreb day, scoped to this person and task. */
export function useDailyWords(storageKey: string, now: number, words: number | undefined) {
  const day = zagrebDayOf(now);
  const [base, setBase] = useState<{day: string; words: number} | null>(null);
  useEffect(() => {
    if (!day || words === undefined || !Number.isInteger(words)) return;
    const key = storageKey + ":baseline";
    try {
      const first = JSON.parse(localStorage.getItem(key) ?? "null");
      if (first?.day === day && Number.isInteger(first.words) && first.words >= 0) {
        setBase({ day, words: first.words });
      } else {
        localStorage.setItem(key, JSON.stringify({ day, words }));
        setBase({ day, words });
      }
    } catch { setBase(null); }
  }, [storageKey, day, words]);
  return base && base.day === day && words !== undefined ? Math.max(0, words - base.words) : null;
}

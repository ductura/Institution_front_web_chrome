import type { Entry } from "../../shared/practice-journal/read";
import { correctedIds } from "../../shared/practice-journal/model";

/** The hours recorded up to and including each day. An entry that a newer one corrects does not count. */
export function runningHours(entries: readonly Entry[]): { readonly byDay: ReadonlyMap<string, number>; readonly total: number } {
  const replaced = correctedIds(entries);
  const byDay = new Map<string, number>();
  let total = 0;
  for (const entry of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!replaced.has(entry.entryId)) total += entry.hours;
    byDay.set(entry.date, total);
  }
  return { byDay, total };
}

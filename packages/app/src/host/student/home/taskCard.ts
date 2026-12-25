// Daniel 8. 12.: what every page needs to draw the shared task card (@ductura/ui TaskCard) in the words of
// "Moji zadaci": the deadline's calendar leaf.
import type { TaskCardProps } from "@ductura/ui";

import { leafDate } from "./format";
import { homeText } from "./messages.hr";

/** The leaf of a deadline, the day over the short month; null when the date cannot be read. */
export function leafOf(dueAt: string, tone?: "near" | "late"): TaskCardProps["leaf"] {
  const date = leafDate(dueAt);
  return date === null ? null : { day: date.day, month: homeText.monthsShort[date.month - 1] ?? "", tone };
}

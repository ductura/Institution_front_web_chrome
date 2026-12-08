// Daniel 8. 12.: what every page needs to draw the shared task card (@ductura/ui TaskCard) in the words of
// "Moji zadaci": the time left under the link and the deadline's calendar leaf.
import { hrCount, type TaskCardProps, type TimeLeftLabels } from "@ductura/ui";

import { leafDate } from "./format";
import { homeText } from "./messages.hr";

export const timeLabels: TimeLeftLabels = {
  days: (days) => homeText.timeLeft.replace("{n}", hrCount(days, homeText.dayForms)),
  hours: (hours, minutes) => homeText.timeLeftHours.replace("{h}", String(hours)).replace("{m}", String(minutes)),
};

/** The leaf of a deadline, the day over the short month; null when the date cannot be read. */
export function leafOf(dueAt: string, tone?: "near" | "late"): TaskCardProps["leaf"] {
  const date = leafDate(dueAt);
  return date === null ? null : { day: date.day, month: homeText.monthsShort[date.month - 1] ?? "", tone };
}

// The deadline of a milestone as both roles read it, in Zagreb time. No network call here.
import { zagrebWall } from "@/lib/i18n/zagreb";

/** "d. M. gggg." of an instant, or null when it is not one. */
export function dueText(iso: string | null): string | null {
  if (iso === null) return null;
  const epoch = Date.parse(iso);
  if (Number.isNaN(epoch)) return null;
  const w = zagrebWall(epoch);
  return `${w.day}. ${w.month}. ${w.year}.`;
}

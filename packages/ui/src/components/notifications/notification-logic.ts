import { formatTime, zagrebWall } from "../../i18n/format";

/** The count shown on the bell: nothing for none, "99+" beyond two digits. */
export function badgeText(unread: number): string {
  if (!Number.isFinite(unread) || unread <= 0) return "";
  return unread > 99 ? "99+" : String(Math.floor(unread));
}

/** The text read out when the count changes, or "" when it did not (no announcement on first render). */
export function announcement(previous: number | null, unread: number, say: (unread: number) => string): string {
  if (previous === null || previous === unread) return "";
  return say(unread);
}

export type NotificationGroup = "today" | "yesterday" | "earlier";

/** The calendar day of an instant in Zagreb, as "YYYY-MM-DD" (the glass panel groups by the person's day, not UTC's). */
function zagrebDay(instant: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const at = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${at("year")}-${at("month")}-${at("day")}`;
}

/** "Danas", "Jučer" or "Ranije" for an ISO instant; an instant that cannot be read, or one in the future, is not claimed to be today. */
export function groupOf(at: string | undefined, now: Date): NotificationGroup {
  if (at === undefined) return "earlier";
  const then = new Date(at);
  if (Number.isNaN(then.getTime())) return "earlier";
  const day = zagrebDay(then);
  if (day === zagrebDay(now)) return "today";
  // Noon of the previous Zagreb day, found from the day's own digits (no 24 h arithmetic across a clock change).
  const [y, m, d] = zagrebDay(now).split("-").map(Number) as [number, number, number];
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1, 12));
  return day === yesterday.toISOString().slice(0, 10) ? "yesterday" : "earlier";
}

export const GROUP_ORDER: readonly NotificationGroup[] = ["today", "yesterday", "earlier"];

/**
 * The time on the right of a line (R1, Daniel 3 Dec 2026), short because the group above already names the day:
 * "09:00" under Danas and Jučer, "21. 11." under Ranije ("21. 11. 2025." from another year). Without a readable
 * instant it is the host's full text.
 */
export function shortWhen(at: string | undefined, full: string, now: Date): string {
  const wall = at === undefined ? null : zagrebWall(at);
  if (wall === null) return full;
  if (groupOf(at, now) !== "earlier") return formatTime(at!);
  const year = zagrebWall(now)?.year;
  return `${wall.day}. ${wall.month}.${wall.year === year ? "" : ` ${wall.year}.`}`;
}

/** The entries kept by the choice ("all" or "unread"), grouped by day in the order of the panel; empty groups are left out. */
export function groupEntries<T extends { read: boolean; at?: string | undefined }>(
  entries: readonly T[], filter: "all" | "unread", now: Date,
): { group: NotificationGroup; entries: T[] }[] {
  const kept = filter === "unread" ? entries.filter((e) => !e.read) : entries;
  return GROUP_ORDER.map((group) => ({ group, entries: kept.filter((e) => groupOf(e.at, now) === group) })).filter((g) => g.entries.length > 0);
}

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

/** The entries kept by the choice ("all", "unread" or "read"), grouped by day in the order of the panel; empty groups are left out. */
export function groupEntries<T extends { read: boolean; at?: string | undefined }>(
  entries: readonly T[], filter: "all" | "unread" | "read", now: Date,
): { group: NotificationGroup; entries: T[] }[] {
  const kept = filter === "all" ? entries : entries.filter((e) => e.read === (filter === "read"));
  return GROUP_ORDER.map((group) => ({ group, entries: kept.filter((e) => groupOf(e.at, now) === group) })).filter((g) => g.entries.length > 0);
}

/** Lines about the same thing (one place, one kind) in one card (Daniel 3. 12.): the newest leads, the rest open under it. */
export type Bundle<T> = { head: T; rest: T[]; read: boolean };

export function bundleEntries<T extends { read: boolean; href: string; kind?: string | undefined; subject?: string; archivable?: boolean | undefined }>(entries: readonly T[]): Bundle<T>[] {
  const out: Bundle<T>[] = [];
  const byKey = new Map<string, Bundle<T>>();
  for (const entry of entries) {
    // Group actions must never include a neighbour that cannot be archived.
    const key = JSON.stringify([entry.kind, entry.href, entry.subject, entry.archivable !== false]);
    const found = byKey.get(key);
    if (found === undefined) {
      const bundle = { head: entry, rest: [], read: entry.read };
      byKey.set(key, bundle);
      out.push(bundle);
    } else {
      found.rest.push(entry);
      found.read = found.read && entry.read;
    }
  }
  return out;
}

/** Whole Zagreb days from today to the day of a deadline: 0 on the day itself, negative once it is past, null when it cannot be read. */
export function daysUntil(due: string | undefined, now: Date): number | null {
  if (due === undefined) return null;
  const then = new Date(due);
  if (Number.isNaN(then.getTime())) return null;
  const day = (instant: Date) => Date.parse(`${zagrebDay(instant)}T12:00:00Z`);
  return Math.round((day(then) - day(now)) / 86_400_000);
}

import type { SystemEvent } from "./read";

/** Newest first; a filter keeps the events whose kind starts with the typed text (case does not matter). */
export function visibleEvents(events: readonly SystemEvent[], prefix: string): SystemEvent[] {
  const wanted = prefix.trim().toLowerCase();
  return [...events].sort((a, b) => b.seq - a.seq).filter((event) => event.kind.startsWith(wanted));
}

const HOUR = 60 * 60 * 1000;
const HOURS = 24;
const hour = new Intl.DateTimeFormat("hr-HR", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Zagreb" });

export type HourCount = { id: string; label: string; value: number };

/**
 * OP-EKRAN-DOGADAJI: events per hour, counted only from the rows already loaded. The row starts at the hour of
 * the oldest loaded event and ends at the hour of `now`, so hours the page has not loaded yet never show as a
 * false zero. The last 24 hours off the full hour touch 25 clock hours, so the partial first hour is kept too.
 * Hours are whole in Zagreb too, so the hour names are Zagreb time.
 */
export function eventsPerHour(events: readonly SystemEvent[], now: Date): HourCount[] {
  if (events.length === 0) return [];
  const last = Math.floor(now.getTime() / HOUR);
  const hourOf = (event: SystemEvent) => Math.floor(Date.parse(event.at) / HOUR);
  let oldest = last;
  for (const event of events) oldest = Math.min(oldest, hourOf(event));
  const first = Math.max(last - HOURS, oldest);
  const counts = new Map<number, number>();
  for (const event of events) {
    const at = hourOf(event);
    if (at >= first && at <= last) counts.set(at, (counts.get(at) ?? 0) + 1);
  }
  const row: HourCount[] = [];
  for (let at = first; at <= last; at += 1) row.push({ id: String(at), label: `${hour.format(new Date(at * HOUR))} h`, value: counts.get(at) ?? 0 });
  return row;
}

export type EventsSummary = { total: number; latest: SystemEvent | null; common: { kind: string; count: number } | null };

/** The three numbers above the list: how many are loaded, the newest one and the kind seen most (ties go to the first name). */
export function eventsSummary(events: readonly SystemEvent[]): EventsSummary {
  const counts = new Map<string, number>();
  let latest: SystemEvent | null = null;
  for (const event of events) {
    counts.set(event.kind, (counts.get(event.kind) ?? 0) + 1);
    if (latest === null || event.seq > latest.seq) latest = event;
  }
  let common: EventsSummary["common"] = null;
  for (const [kind, count] of [...counts].sort(([a], [b]) => a.localeCompare(b))) {
    if (common === null || count > common.count) common = { kind, count };
  }
  return { total: events.length, latest, common };
}

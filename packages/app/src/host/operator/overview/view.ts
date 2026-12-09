import { overviewMessages as t } from "./messages.hr";
import type { Overview } from "./read";

const fill = (text: string, count: number) => text.replace("{count}", String(count));

type Health = Extract<Overview["health"], { kind: "ready" }>["data"];

/** What the health card says: the server's own state first, then the parts not in order, else "all in order". */
export function healthLine(data: Health): { text: string; bad: boolean } {
  if (data.notReady !== null) return { text: data.notReady === "draining" ? t.health.draining : t.health.notReady, bad: true };
  return data.problems > 0 ? { text: fill(t.health.problems, data.problems), bad: true } : { text: t.health.ok, bad: false };
}

export const sessionsLine = (data: { total: number; institutions: number }) => [fill(t.sessions.total, data.total), fill(t.sessions.institutions, data.institutions)];

export function eventsLine(data: { count: number; more: boolean }): string {
  if (data.count === 0) return t.events.none;
  return fill(data.more ? t.events.countMore : t.events.count, data.count);
}

export function reportsLine(data: { open: number; truncated: boolean }): string {
  if (data.open === 0 && !data.truncated) return t.reports.none;
  return fill(data.truncated ? t.reports.truncated : t.reports.open, data.open);
}

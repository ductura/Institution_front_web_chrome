import type { ApiOptions } from "@/client/api";

import { readEvents } from "../events/read";
import { readSystemHealth } from "../health/read";
import { readReports } from "../problem-reports/read";
import { readLiveSessions } from "../sessions-live/read";

export type Part<T> = { kind: "ready"; data: T } | { kind: "denied" | "unavailable" };

export type Overview = {
  readonly health: Part<{ problems: number; notReady: "not_ready" | "draining" | null }>;
  readonly sessions: Part<{ total: number; institutions: number }>;
  readonly events: Part<{ count: number; more: boolean }>;
  readonly reports: Part<{ open: number; truncated: boolean }>;
};

const STATES_OK = new Set(["ok", "nije_konfigurirano"]);

/**
 * MI-POCETNA: one summary of the four reads the operator's pages already make (health, live sessions, the
 * events of the last 24 hours, the problem reports), each through its own read.ts and so the shared client.
 * A part that fails stays its own "unavailable"/"denied"; no part is ever filled in from another. Only counts
 * leave this function: no description, name or any other text of a report or an event.
 */
export async function readOverview(options?: ApiOptions): Promise<Overview> {
  const [health, sessions, events, reports] = await Promise.all([
    readSystemHealth(options),
    readLiveSessions("all", options),
    readEvents(options),
    readReports(options),
  ]);
  return {
    health: health.kind === "ready"
      ? {
          kind: "ready",
          data: {
            notReady: health.data.notReady,
            problems: Object.values(health.data.ready?.capabilities ?? {}).filter((state) => !STATES_OK.has(state)).length
              + (health.data.health.state === "degraded" ? 1 : 0),
          },
        }
      : { kind: "unavailable" },
    sessions: sessions.kind === "ready" ? { kind: "ready", data: { total: sessions.data.total, institutions: sessions.data.byInstitution.length } } : { kind: sessions.kind },
    events: events.kind === "ready" ? { kind: "ready", data: { count: events.data.events.length, more: events.data.next !== null } } : { kind: events.kind },
    reports: reports.kind === "ready"
      ? { kind: "ready", data: { open: reports.data.reports.filter((r) => r.status === "received").length, truncated: reports.data.truncated } }
      : { kind: reports.kind },
  };
}

import type { ApiOptions } from "@/client/api";

import { readEvents } from "../events/read";
import { partCards } from "../health/board";
import { readSystemHealth } from "../health/read";
import { countParts } from "../health/summary";
import { readInfrastructure } from "../infrastructure/read";
import { memoryCeiling, shareOf } from "../infrastructure/view";
import { readLiveSessions, type Scope } from "../sessions-live/read";

export type Part<T> = { kind: "ready"; data: T } | { kind: "denied" | "unavailable" };

export type Overview = {
  /** `unchecked`: parts the server did not report on (AAI never is); they are never counted as working. */
  readonly health: Part<{ problems: number; unchecked: number; notReady: "not_ready" | "draining" | null }>;
  readonly sessions: Part<{ total: number; institutions: number }>;
  readonly events: Part<{ count: number; more: boolean; last: string | null }>;
  readonly load: Part<{ cpuPercent: number | null; memoryPercent: number | null }>;
};

const STATES_OK = new Set(["ok", "nije_konfigurirano"]);

/**
 * MI-POCETNA, OP-EKRAN-MJERILA: one summary of the four reads the operator's pages already make (health, live
 * sessions in the account's own scope, the events of the last 24 hours, the load of the servers; the problem
 * reports are not read, the server refuses them to the operator), each through its own read.ts and so the shared
 * client. A part that fails stays its own "unavailable"/"denied"; no part is ever filled in from another. Only
 * counts, shares and the time of the newest event leave this function: no description, name or any other text
 * of a report or an event.
 */
export async function readOverview(options?: ApiOptions & { scope?: Scope }): Promise<Overview> {
  const [health, sessions, events, load] = await Promise.all([
    readSystemHealth(options),
    readLiveSessions(options?.scope ?? "all", options),
    readEvents(options),
    readInfrastructure("5m", options),
  ]);
  return {
    health: health.kind === "ready"
      ? {
          kind: "ready",
          data: {
            notReady: health.data.notReady,
            unchecked: countParts(partCards(health.data).map((card) => card.status)).unchecked,
            problems: Object.values(health.data.ready?.capabilities ?? {}).filter((state) => !STATES_OK.has(state)).length
              + (health.data.health.state === "degraded" ? 1 : 0),
          },
        }
      : { kind: "unavailable" },
    sessions: sessions.kind === "ready" ? { kind: "ready", data: { total: sessions.data.total, institutions: sessions.data.byInstitution.length } } : { kind: sessions.kind },
    events: events.kind === "ready"
      ? { kind: "ready", data: { count: events.data.events.length, more: events.data.next !== null, last: events.data.events.reduce<string | null>((last, event) => (last === null || event.at > last ? event.at : last), null) } }
      : { kind: events.kind },
    load: load.kind === "ready"
      ? { kind: "ready", data: { cpuPercent: load.data.host.cpuBusyPercent ?? null, memoryPercent: shareOf(load.data.host.memoryUsedBytes, memoryCeiling(load.data.host)) } }
      : { kind: load.kind },
  };
}

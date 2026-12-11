import { sampleMetrics } from "./sample";

export type InfrastructureRange = "5m" | "15m" | "1h";
export type ConnectionState = "ok" | "nedostupno" | "nije_konfigurirano" | "nije_provjereno";

/**
 * The body of infrastructure.metrics.get (server contract 1.278.0). Written out here only until the
 * contract extract in src/client carries the operation; then this type is the generated one and the
 * read below goes through the shared client. No host name, address or person is in it.
 */
export type InfrastructureMetrics = {
  permission: "infrastructure";
  at: string;
  range: InfrastructureRange;
  sampleIntervalSeconds: number;
  cluster: { serversReporting: number };
  host: {
    cores: number | null;
    coreLimit: number | null;
    cpuBusyPercent: number | null;
    load1: number | null;
    load5: number | null;
    load15: number | null;
    memoryTotalBytes: number | null;
    memoryAvailableBytes: number | null;
    memoryLimitBytes: number | null;
    memoryUsedBytes: number | null;
    uptimeSeconds: number | null;
  } | null;
  process: { uptimeSeconds: number; residentBytes: number | null };
  connections: Record<"mainDatabase" | "logsDatabase" | "legalDatabase" | "storage" | "signing" | "queue", ConnectionState>;
  series: { at: string; cpuBusyPercent: number | null; load1: number | null; memoryUsedBytes: number | null; residentBytes: number | null }[];
};

type InfrastructureRead =
  | { kind: "ready"; data: InfrastructureMetrics }
  | { kind: "denied" | "unavailable" };

export type InfrastructureState = InfrastructureRead | { kind: "loading" };

/**
 * DIZ-INFRA: the measures of the board. Until the extract carries infrastructure.metrics.get, the
 * development build draws sample numbers (`?infra=odbijeno` and `?infra=nedostupno` show the other
 * states) and every other build says the measures are not available; nothing is invented in production.
 */
export async function readInfrastructure(range: InfrastructureRange, now: number = Date.now()): Promise<InfrastructureRead> {
  if (process.env.NODE_ENV !== "development") return { kind: "unavailable" };
  const wanted = new URLSearchParams(globalThis.location?.search).get("infra");
  if (wanted === "odbijeno") return { kind: "denied" };
  if (wanted === "nedostupno") return { kind: "unavailable" };
  return { kind: "ready", data: sampleMetrics(range, now) };
}

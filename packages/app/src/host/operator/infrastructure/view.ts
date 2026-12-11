import type { ConnectionState, InfrastructureMetrics } from "./read";

/** Share of a whole in percent, null when either side is unknown or the whole is nothing. */
export function shareOf(part: number | null | undefined, whole: number | null | undefined): number | null {
  if (part == null || whole == null || !(whole > 0)) return null;
  return Math.min(100, Math.max(0, (part / whole) * 100));
}

const UNITS = ["B", "kB", "MB", "GB", "TB"] as const;
const decimal = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 1 });

/** Bytes in the largest unit that keeps the number at one or more (1024 steps), Croatian decimal comma. */
export function bytesText(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) { value /= 1024; unit += 1; }
  return `${decimal.format(value)} ${UNITS[unit]}`;
}

/** Running time in its two largest parts: "3 d 4 h", "4 h 12 min", "12 min", "40 s". */
export function durationText(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes} min`;
  if (minutes > 0) return `${minutes} min`;
  return `${total} s`;
}

/** The memory the host may use: its limit when one is set, else all of it. */
export function memoryCeiling(host: InfrastructureMetrics["host"]): number | null {
  return host.memoryLimitBytes ?? host.memoryTotalBytes;
}

/** Whether the server sent any measure of the machine it runs on; the contract leaves each one empty when it has none. */
export function hostReports(host: InfrastructureMetrics["host"]): boolean {
  return Object.values(host).some((value) => value !== null);
}

export const CONNECTION_ORDER = ["mainDatabase", "logsDatabase", "legalDatabase", "storage", "signing", "queue"] as const;
export type ConnectionId = (typeof CONNECTION_ORDER)[number];

/** How a connection's state reads at a glance: fine, broken, or not known. */
export function toneOf(state: ConnectionState): "ok" | "down" | "unknown" {
  if (state === "ok") return "ok";
  return state === "nedostupno" ? "down" : "unknown";
}

/** The series as columns, oldest first, the times in milliseconds. */
export function columnsOf(series: InfrastructureMetrics["series"]) {
  return {
    times: series.map((point) => Date.parse(point.at)),
    cpu: series.map((point) => point.cpuBusyPercent),
    load: series.map((point) => point.load1),
    memory: series.map((point) => point.memoryUsedBytes),
    resident: series.map((point) => point.residentBytes),
  };
}

/** The state of a measured value, from fine to on fire; the board colours by it and says it in words. */
export type Level = "ok" | "medium" | "high" | "critical";

/** A share of the whole in percent: under 60 is fine, under 80 middling, under 92 high, above that on fire. */
export function levelOfShare(percent: number | null | undefined): Level | undefined {
  if (percent == null || !Number.isFinite(percent)) return undefined;
  return percent < 60 ? "ok" : percent < 80 ? "medium" : percent < 92 ? "high" : "critical";
}

/** Load against the cores it runs on: under 0.7 per core is fine, under 1 middling, under 1.5 high, above on fire. */
export function levelOfLoad(load: number | null | undefined, cores: number | null | undefined): Level | undefined {
  if (load == null || cores == null || !Number.isFinite(load) || cores <= 0) return undefined;
  const perCore = load / cores;
  return perCore < 0.7 ? "ok" : perCore < 1 ? "medium" : perCore < 1.5 ? "high" : "critical";
}

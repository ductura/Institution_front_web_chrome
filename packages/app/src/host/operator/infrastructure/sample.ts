import type { InfrastructureMetrics, InfrastructureRange } from "./read";

const GB = 1024 ** 3;
const SECONDS: Record<InfrastructureRange, number> = { "5m": 300, "15m": 900, "1h": 3600 };

/** A wave that repeats for the same moment, so the sample board does not jump between reads. */
function wave(step: number, slow: number, fast: number): number {
  return Math.sin(step / slow) * 0.6 + Math.sin(step / fast + 1.7) * 0.4;
}

/** Sample numbers for the development build only (read.ts): the shape of the contract, no real machine. */
export function sampleMetrics(range: InfrastructureRange, now: number): InfrastructureMetrics {
  const interval = 15;
  const last = Math.floor(now / 1000 / interval);
  const count = SECONDS[range] / interval;
  const series = Array.from({ length: count }, (_, index) => {
    const step = last - (count - 1 - index);
    const gap = step % 97 === 0;
    return {
      at: new Date(step * interval * 1000).toISOString(),
      cpuBusyPercent: gap ? null : Math.round((34 + wave(step, 19, 5) * 22 + (step % 41 === 0 ? 30 : 0)) * 10) / 10,
      load1: gap ? null : Math.round((1.4 + wave(step, 23, 7) * 0.9) * 100) / 100,
      memoryUsedBytes: gap ? null : Math.round((6.8 + wave(step, 61, 13) * 0.7) * GB),
      residentBytes: gap ? null : Math.round((0.62 + wave(step, 47, 11) * 0.08) * GB),
    };
  });
  const latest = series.findLast((point) => point.cpuBusyPercent !== null) ?? series[series.length - 1]!;
  return {
    permission: "infrastructure",
    at: new Date(now).toISOString(),
    range,
    sampleIntervalSeconds: interval,
    cluster: { serversReporting: 2 },
    host: {
      cores: 4,
      coreLimit: null,
      cpuBusyPercent: latest.cpuBusyPercent,
      load1: latest.load1,
      load5: 1.32,
      load15: 1.18,
      memoryTotalBytes: 16 * GB,
      memoryAvailableBytes: 16 * GB - (latest.memoryUsedBytes ?? 0),
      memoryLimitBytes: null,
      memoryUsedBytes: latest.memoryUsedBytes,
      uptimeSeconds: 23 * 86400 + 5 * 3600,
    },
    process: { uptimeSeconds: 2 * 86400 + 7 * 3600, residentBytes: latest.residentBytes },
    connections: { mainDatabase: "ok", logsDatabase: "ok", legalDatabase: "ok", storage: "ok", signing: "nije_provjereno", queue: "nedostupno" },
    series,
  };
}

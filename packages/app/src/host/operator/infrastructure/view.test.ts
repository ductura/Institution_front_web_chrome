import { describe, expect, it } from "vitest";

import { sampleMetrics } from "./sample";
import { bytesText, columnsOf, CONNECTION_ORDER, durationText, hostReports, levelOfLoad, levelOfShare, memoryCeiling, shareOf, toneOf } from "./view";

const GB = 1024 ** 3;

describe("infrastruktura: prikaz mjerenja", () => {
  it("računa udio samo kad su poznata oba broja i ne prelazi 100 %", () => {
    expect(shareOf(4, 16)).toBe(25);
    expect(shareOf(20, 16)).toBe(100);
    expect([shareOf(null, 16), shareOf(4, null), shareOf(4, 0), shareOf(undefined, undefined)]).toEqual([null, null, null, null]);
  });

  it("piše bajtove u najvećoj jedinici s decimalnim zarezom", () => {
    expect([0, 512, 1536, 6.75 * GB, 16 * GB].map(bytesText)).toEqual(["0 B", "512 B", "1,5 kB", "6,8 GB", "16 GB"]);
  });

  it("piše trajanje u dva najveća dijela", () => {
    expect([40, 12 * 60, 4 * 3600 + 12 * 60, 3 * 86400 + 4 * 3600 + 59].map(durationText)).toEqual(["40 s", "12 min", "4 h 12 min", "3 d 4 h"]);
  });

  it("uzima ograničenje memorije kad postoji, inače ukupnu memoriju", () => {
    const host = sampleMetrics("5m", Date.UTC(2026, 11, 11)).host;
    expect(memoryCeiling(host)).toBe(16 * GB);
    expect(memoryCeiling({ ...host, memoryLimitBytes: 8 * GB })).toBe(8 * GB);
    expect(memoryCeiling({ ...host, memoryTotalBytes: null })).toBeNull();
  });

  it("zna kad poslužitelj ne javlja nijednu mjeru računala", () => {
    const host = sampleMetrics("5m", Date.UTC(2026, 11, 11)).host;
    const empty = Object.fromEntries(Object.keys(host).map((key) => [key, null])) as typeof host;
    expect(hostReports(host)).toBe(true);
    expect(hostReports(empty)).toBe(false);
    expect(hostReports({ ...empty, load15: 0 })).toBe(true);
  });

  it("razlikuje vezu koja radi, vezu koja ne radi i nepoznato stanje", () => {
    expect((["ok", "nedostupno", "nije_konfigurirano", "nije_provjereno"] as const).map(toneOf)).toEqual(["ok", "down", "unknown", "unknown"]);
    expect(CONNECTION_ORDER).toHaveLength(6);
  });

  it("slaže niz u stupce i čuva prazninu kao prazninu", () => {
    const columns = columnsOf([
      { at: "2026-12-11T10:00:00.000Z", cpuBusyPercent: 12, load1: 0.5, memoryUsedBytes: GB, residentBytes: 100 },
      { at: "2026-12-11T10:00:15.000Z", cpuBusyPercent: null, load1: null, memoryUsedBytes: null, residentBytes: null },
    ]);
    expect(columns.times[1]! - columns.times[0]!).toBe(15000);
    expect(columns.cpu).toEqual([12, null]);
    expect(columns.resident).toEqual([100, null]);
  });
});

describe("infrastruktura: probni podaci za testove", () => {
  it("imaju oblik ugovora i onoliko mjerenja koliko stane u razdoblje", () => {
    const now = Date.UTC(2026, 11, 11, 10, 0, 7);
    expect(sampleMetrics("5m", now).series).toHaveLength(20);
    expect(sampleMetrics("15m", now).series).toHaveLength(60);
    expect(sampleMetrics("1h", now).series).toHaveLength(240);
    expect(sampleMetrics("15m", now)).toEqual(sampleMetrics("15m", now));
  });

  it("ne sadrže ime računala, adresu ni osobu", () => {
    expect(JSON.stringify(sampleMetrics("1h", Date.UTC(2026, 11, 11)))).not.toMatch(/hostname|address|@|\d+\.\d+\.\d+\.\d+|name"/i);
  });
});

describe("infrastruktura: stanje vrijednosti", () => {
  it("udio: do 60 u redu, do 80 srednje, do 92 visoko, iznad kritično", () => {
    expect([0, 59.9, 60, 79.9, 80, 91.9, 92, 100].map((value) => levelOfShare(value)))
      .toEqual(["ok", "ok", "medium", "medium", "high", "high", "critical", "critical"]);
    expect(levelOfShare(null)).toBeUndefined();
    expect(levelOfShare(Number.NaN)).toBeUndefined();
  });

  it("opterećenje se mjeri prema broju jezgri", () => {
    expect([2.7, 2.8, 3.9, 4, 5.9, 6].map((value) => levelOfLoad(value, 4))).toEqual(["ok", "medium", "medium", "high", "high", "critical"]);
    expect(levelOfLoad(1, null)).toBeUndefined();
    expect(levelOfLoad(null, 4)).toBeUndefined();
    expect(levelOfLoad(1, 0)).toBeUndefined();
  });
});
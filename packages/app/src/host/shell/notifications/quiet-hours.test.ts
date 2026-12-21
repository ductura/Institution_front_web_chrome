// POST-WEB-TIHI-SATI-LOGIKA: the period rule. Every instant is written in UTC; Zagreb is UTC+1 in winter, UTC+2 in summer.
import { describe, expect, it } from "vitest";

import type { PersonalSetting } from "@/client/personal-settings";
import { DEFAULT_QUIET, isQuietAt, minuteOfTime, quietHoursOf, timeOfMinute, type QuietHours } from "./quiet-hours";

const night: QuietHours = { ...DEFAULT_QUIET, enabled: true, timeZone: "Europe/Zagreb" };
const at = (iso: string, quiet: QuietHours = night) => isQuietAt(quiet, Date.parse(iso));

describe("quiet hours across midnight", () => {
  it("starts at 22:00 and ends before 07:00, on both sides of midnight", () => {
    // Monday 14 December 2026 to Tuesday 15 December.
    expect(["2026-12-14T20:59:59Z", "2026-12-14T21:00:00Z", "2026-12-14T22:59:00Z", "2026-12-14T23:00:00Z", "2026-12-15T05:59:59Z", "2026-12-15T06:00:00Z"].map((i) => at(i)))
      .toEqual([false, true, true, true, true, false]);
  });
  it("a period within one day", () => {
    const day = { ...night, startMinute: 540, endMinute: 600 };
    expect(["2026-12-14T07:59:00Z", "2026-12-14T08:00:00Z", "2026-12-14T09:00:00Z"].map((i) => at(i, day))).toEqual([false, true, false]);
  });
  it("moves with summer time", () => {
    expect(at("2026-07-13T20:00:00Z")).toBe(true);
    expect(at("2026-01-12T20:00:00Z")).toBe(false);
  });
  it("is read in the person's zone", () => {
    expect(at("2026-12-14T21:30:00Z", { ...night, timeZone: "Europe/London" })).toBe(false);
  });
  it("equal start and end is an empty period; off and a bad instant are never quiet", () => {
    expect(at("2026-12-14T12:00:00Z", { ...night, startMinute: 0, endMinute: 0 })).toBe(false);
    expect(at("2026-12-14T23:00:00Z", { ...night, enabled: false })).toBe(false);
    expect(isQuietAt(night, Number.NaN)).toBe(false);
  });
});

describe("weekend", () => {
  const weekend = { ...night, weekend: true };
  it("is the whole Saturday and Sunday of the person's zone", () => {
    // Friday 18 December 2026, 23:00 UTC is already Saturday in Zagreb; noon of Saturday and Sunday; Monday noon.
    expect(["2026-12-18T11:00:00Z", "2026-12-19T11:00:00Z", "2026-12-20T11:00:00Z", "2026-12-21T11:00:00Z"].map((i) => at(i, weekend)))
      .toEqual([false, true, true, false]);
    expect(at("2026-12-19T11:00:00Z")).toBe(false);
  });
});

describe("values and time fields", () => {
  const row = (key: string, value: PersonalSetting["value"]): [string, PersonalSetting] => [key, { key, value, source: "personal", bound: null, updatedAt: null }];
  it("takes the server's values and falls back on a misfit one", () => {
    expect(quietHoursOf(new Map())).toEqual({ ...DEFAULT_QUIET, timeZone: "Europe/Zagreb" });
    expect(quietHoursOf(new Map([
      row("notifications.quiet.enabled", true), row("notifications.quiet.start_minute", 1440), row("notifications.quiet.end_minute", 480),
      row("notifications.quiet.weekend", "da"), row("locale.time_zone", "Mars/Base"),
    ]))).toEqual({ enabled: true, startMinute: 1320, endMinute: 480, weekend: false, timeZone: "Europe/Zagreb" });
  });
  it("converts a time field both ways", () => {
    expect([timeOfMinute(0), timeOfMinute(1320), timeOfMinute(1439)]).toEqual(["00:00", "22:00", "23:59"]);
    expect(["00:00", "22:00", "", "24:00", "12:60", "7:00"].map(minuteOfTime)).toEqual([0, 1320, null, null, null, null]);
  });
});

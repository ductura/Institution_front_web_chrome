import { describe, expect, it } from "vitest";

import { dayGap, dueOnDay, nextDeadline, weekDays } from "./week";

const NOW = Date.parse("2026-11-20T10:00:00Z");
const r = (dueAt: string, kind: "zadatak" | "predano" = "zadatak") => ({ kind, dueAt });

describe("weekDays", () => {
  it("gives seven days from today and marks today", () => {
    const days = weekDays([], NOW);
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ key: "2026-11-20", day: 20, weekday: 5, today: true });
    expect(days[6]).toMatchObject({ key: "2026-11-26", day: 26, today: false });
  });

  it("counts open deadlines per Zagreb day and ignores submitted and unreadable ones", () => {
    const days = weekDays([
      r("2026-11-22T10:00:00Z"), r("2026-11-22T20:00:00Z"), r("2026-11-23T10:00:00Z", "predano"),
      r("nije datum"), r("2026-12-30T10:00:00Z"),
      // 23:30 UTC is already the next day in Zagreb
      r("2026-11-20T23:30:00Z"),
    ], NOW);
    expect(days.map((d) => d.count)).toEqual([0, 1, 2, 0, 0, 0, 0]);
  });
});

describe("nextDeadline", () => {
  it("picks the nearest future open deadline", () => {
    const a = r("2026-11-25T10:00:00Z");
    const b = r("2026-11-22T10:00:00Z");
    expect(nextDeadline([a, b, r("2026-11-19T10:00:00Z"), r("2026-11-21T10:00:00Z", "predano")], NOW)?.row).toBe(b);
  });
  it("is null with nothing ahead", () => {
    expect(nextDeadline([], NOW)).toBeNull();
    expect(nextDeadline([r("2026-11-19T10:00:00Z")], NOW)).toBeNull();
  });
});

describe("dayGap", () => {
  it("counts Zagreb days", () => {
    expect(dayGap(NOW, Date.parse("2026-11-20T23:30:00Z"))).toBe(1);
    expect(dayGap(NOW, Date.parse("2026-11-20T18:00:00Z"))).toBe(0);
    expect(dayGap(NOW, Date.parse("2026-11-22T10:00:00Z"))).toBe(2);
  });
});

describe("dueOnDay", () => {
  it("matches open tasks due that Zagreb day only", () => {
    expect(dueOnDay(r("2026-11-22T10:00:00Z"), "2026-11-22")).toBe(true);
    expect(dueOnDay(r("2026-11-22T23:30:00Z"), "2026-11-22")).toBe(false);
    expect(dueOnDay(r("2026-11-22T23:30:00Z"), "2026-11-23")).toBe(true);
    expect(dueOnDay(r("2026-11-22T10:00:00Z", "predano"), "2026-11-22")).toBe(false);
    expect(dueOnDay(r("nije datum"), "2026-11-22")).toBe(false);
  });
});

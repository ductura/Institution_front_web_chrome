import { describe, expect, it } from "vitest";

import { sessionRows, totals } from "./timeline-model";

const s = (from: string, to: string) => ({ from, to });

describe("Kako je rad nastao (PRIKAZ-RADA-GRAF)", () => {
  it("orders the sessions, gives Zagreb day and time and the minutes", () => {
    const rows = sessionRows([s("2026-11-03T17:20:00Z", "2026-11-03T19:00:00Z"), s("2026-11-02T13:05:00Z", "2026-11-02T14:10:00Z")], []);
    expect(rows.map((r) => [r.index, r.day, r.time, r.minutes])).toEqual([
      [0, "2. 11.", "14:05 – 15:10", 65],
      [1, "3. 11.", "18:20 – 20:00", 100],
    ]);
    expect(rows.map((r) => r.words)).toEqual([null, null]);
    expect(rows[1]!.level).toBe(10);
  });

  it("gives words per minute and scales the bars by words when every session has them", () => {
    const rows = sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-03T13:00:00Z", "2026-11-03T13:30:00Z")], [], [600, 300]);
    expect(rows.map((r) => [r.perMinute, r.level])).toEqual([[10, 10], [10, 5]]);
  });

  it("puts a listed paste into the session whose minutes hold it", () => {
    const paste = { at: s("2026-11-02T13:20:00Z", "2026-11-02T13:20:00Z"), characters: 640, origin: "not_observed" as const };
    const rows = sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-03T13:00:00Z", "2026-11-03T14:00:00Z")], [paste]);
    expect(rows.map((r) => r.pastes.length)).toEqual([1, 0]);
  });

  it("leaves out a span that cannot be read", () => {
    expect(sessionRows([s("nije vrijeme", "2026-11-02T14:00:00Z"), s("2026-11-02T15:00:00Z", "2026-11-02T14:00:00Z")], [])).toEqual([]);
  });

  it("sums the days from first to last, the minutes and the words", () => {
    const rows = sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-13T19:00:00Z", "2026-11-13T19:30:00Z")], [], [540, 360]);
    expect(totals(rows)).toEqual({ days: 12, minutes: 90, words: 900, perMinute: 10 });
    expect(totals(sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z")], []))).toEqual({ days: 1, minutes: 60, words: null, perMinute: null });
    expect(totals([])).toBeNull();
  });
});

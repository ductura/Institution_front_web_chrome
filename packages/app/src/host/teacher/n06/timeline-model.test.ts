import { describe, expect, it } from "vitest";

import { gapOf, pauseText, rhythmOf, sessionRows, shareSegments, totals } from "./timeline-model";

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

  it("gives the pause since the previous session in words a reader reads", () => {
    const rows = sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-02T14:45:00Z", "2026-11-02T15:00:00Z"), s("2026-11-04T19:00:00Z", "2026-11-04T19:30:00Z")], []);
    expect(rows.map((r) => r.pauseBefore)).toEqual([null, 45, 2880 + 240]);
    expect([45, 185, 1440, 3120, 21 * 1440].map(pauseText)).toEqual(["45 min", "3 h 05 min", "1 dan", "2 dana 4 h", "21 dan"]);
  });


  it("gives each session the typing bursts recorded inside it, with the median gap", () => {
    const rows = sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-03T13:00:00Z", "2026-11-03T14:00:00Z")], []);
    const bursts = [
      { gapsMs: [100, 300, 200], recordedAt: "2026-11-02T13:10:00Z" },
      { gapsMs: [400], recordedAt: "2026-11-02T14:00:30Z" },
      { gapsMs: [90], recordedAt: "2026-11-05T10:00:00Z" },
    ];
    expect(rhythmOf(rows, bursts)).toEqual([{ bursts: 2, keys: 4, medianGapMs: 250 }, { bursts: 0, keys: 0, medianGapMs: null }]);
  });

  it("sizes each session on the time axis by its minutes and the room before it by the pause", () => {
    const rows = sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T15:00:00Z"), s("2026-11-02T15:30:00Z", "2026-11-02T16:00:00Z"),
      s("2026-11-05T16:00:00Z", "2026-11-05T17:00:00Z")], []);
    expect(rows.map((r) => [r.dur, r.gap])).toEqual([[10, 0], [3, 0], [5, 5]]);
    expect([null, 59, 60, 179, 720, 1440, 2880, 7200, 30_000].map(gapOf)).toEqual([0, 0, 1, 1, 3, 4, 5, 6, 6]);
  });

  it("lays the shares out as one bar in the screen's order, leaving out empty kinds", () => {
    const share = (kind: "typed" | "pasted_known" | "assistant_inserted", codePoints: number) => ({ kind, codePoints, percent: 0 });
    const c = { totalCodePoints: 0, segments: [], rhythmRecorded: false,
      shares: [share("pasted_known", 200), share("typed", 1700), share("assistant_inserted", 100)] };
    expect(shareSegments(c)).toEqual([
      { kind: "typed", from: 0, width: 85 }, { kind: "assistant_inserted", from: 85, width: 5 }, { kind: "pasted_known", from: 90, width: 10 },
    ]);
    expect(shareSegments({ ...c, shares: [share("typed", 0)] })).toEqual([]);
  });
});

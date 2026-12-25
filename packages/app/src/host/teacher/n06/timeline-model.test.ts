import { describe, expect, it } from "vitest";

import { pauseText, rhythmOf, sessionRows, sessionShare, shareSegments, totals } from "./timeline-model";

const s = (from: string, to: string) => ({ from, to });

describe("Kako je rad nastao (PRIKAZ-RADA-GRAF)", () => {
  it("orders the sessions, gives Zagreb day and time and the minutes", () => {
    const rows = sessionRows([s("2026-11-03T17:20:00Z", "2026-11-03T19:00:00Z"), s("2026-11-02T13:05:00Z", "2026-11-02T14:10:00Z")], []);
    expect(rows.map((r) => [r.index, r.day, r.time, r.minutes])).toEqual([
      [0, "2. 11.", "14:05 – 15:10", 65],
      [1, "3. 11.", "18:20 – 20:00", 100],
    ]);
    expect(rows.map((r) => r.words)).toEqual([null, null]);
  });

  it("gives words per minute when every session has its words", () => {
    const rows = sessionRows([s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-03T13:00:00Z", "2026-11-03T13:30:00Z")], [], [600, 300]);
    expect(rows.map((r) => [r.words, r.perMinute])).toEqual([[600, 10], [300, 10]]);
  });

  it("gives no speed for a session with an insertion, and leaves it out of the speed of the work", () => {
    const spans = [s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-03T13:00:00Z", "2026-11-03T13:30:00Z"), s("2026-11-04T13:00:00Z", "2026-11-04T13:30:00Z")];
    const paste = { at: s("2026-11-03T13:10:00Z", "2026-11-03T13:10:00Z"), characters: 6400, origin: "not_observed" as const };
    const rows = sessionRows(spans, [paste], [600, 1500, 2000], ["2026-11-04T13:05:00Z"]);
    expect(rows.map((r) => [r.inserted, r.perMinute])).toEqual([[false, 10], [true, null], [true, null]]);
    expect(totals(rows)).toMatchObject({ words: 4100, perMinute: 10 });
  });

  // VR-2c (Ductus#2104). The words of a restored version were written earlier.
  const three = [s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-03T13:00:00Z", "2026-11-03T13:30:00Z"), s("2026-11-04T13:00:00Z", "2026-11-04T13:30:00Z")];

  it("gives no speed for a session with a restored version, and leaves it out of the speed of the work, not of its words (T1)", () => {
    const rows = sessionRows(three, [], [600, 9000, 300], [], [false, true, false]);
    expect(rows.map((r) => [r.restored, r.inserted, r.perMinute, r.words])).toEqual([[false, false, 10, 600], [true, false, null, 9000], [false, false, 10, 300]]);
    expect(totals(rows)).toMatchObject({ words: 9900, perMinute: 10 });
  });

  it("ties the restore to its session, not to its minute, whatever order the sessions come in (T2)", () => {
    const same = s("2026-11-02T13:00:00Z", "2026-11-02T13:00:00Z");
    expect(sessionRows([same, same], [], [5, 5], [], [false, true]).map((r) => [r.restored, r.perMinute])).toEqual([[false, 5], [true, null]]);
    expect(sessionRows([...three].reverse(), [], [1, 2, 3], [], [true, false, false]).map((r) => r.restored)).toEqual([false, false, true]);
  });

  it("keeps both events of a session with an insertion and a restore (T4)", () => {
    expect(sessionRows(three, [], [600, 600, 600], ["2026-11-03T13:05:00Z"], [false, true, false])[1]).toMatchObject({ inserted: true, restored: true, perMinute: null });
  });

  it("gives no speed at all when the restores could not be read, and the speed as before when the server does not say (T7)", () => {
    const unread = sessionRows(three, [], [600, 300, 300], [], null);
    expect(unread.map((r) => [r.perMinute, r.restored])).toEqual([[null, false], [null, false], [null, false]]);
    expect(totals(unread)).toMatchObject({ words: 1200, perMinute: null });
    expect(sessionRows(three, [], [600, 300, 300], [], undefined).map((r) => r.perMinute)).toEqual([10, 10, 10]);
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

  it("gives a session's part of the work by words, or by minutes while words are missing", () => {
    const spans = [s("2026-11-02T13:00:00Z", "2026-11-02T14:00:00Z"), s("2026-11-03T13:00:00Z", "2026-11-03T13:30:00Z")];
    expect(sessionShare(sessionRows(spans, [], [540, 360]), 1)).toEqual({ percent: 40, unit: "words" });
    expect(sessionShare(sessionRows(spans, []), 0)).toEqual({ percent: 67, unit: "minutes" });
    expect(sessionShare([], 0)).toBeNull();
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

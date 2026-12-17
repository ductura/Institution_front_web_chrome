import { describe, expect, it } from "vitest";

import { curveOf, nearestSession, niceStep, yOf } from "./curve-model";
import { sessionRows } from "./timeline-model";

const MONTHS = ["sij", "velj", "ožu", "tra", "svi", "lip", "srp", "kol", "ruj", "lis", "stu", "pro"];
const span = (from: string, to: string) => ({ from: `${from}:00.000Z`, to: `${to}:00.000Z` });
const paste = (at: string, characters: number) => ({ at: { from: `${at}:00.000Z`, to: `${at}:00.000Z` }, characters, origin: "not_observed" as const });

describe("the curve of Kako je rad nastao (PRIKAZ-RADA-GRAF)", () => {
  const items = [span("2026-11-02T13:00", "2026-11-02T14:00"), span("2026-11-05T09:00", "2026-11-05T11:00"), span("2026-11-09T18:00", "2026-11-09T18:30")];

  it("rises by the words of each session and ends at the top of the public chart", () => {
    const c = curveOf(sessionRows(items, [], [300, 600, 100]), MONTHS)!;
    expect(c.unit).toBe("words");
    expect(c.total).toBe(1000);
    expect(c.amounts).toEqual([300, 900, 1000]);
    expect(c.points[0]).toEqual([10, 290]);
    expect(c.points[c.points.length - 1]).toEqual([975, 62]);
    expect(c.ends.map(([, y]) => y)).toEqual([yOf(300, 1000), yOf(900, 1000), 62]);
    expect(c.levels.map((l) => l.value)).toEqual([300, 600, 900]);
  });

  it("falls back to the minutes of writing when the server gives no words, and draws a pasting session in gold", () => {
    const c = curveOf(sessionRows(items, [paste("2026-11-05T10:00", 640)]), MONTHS)!;
    expect(c.unit).toBe("minutes");
    expect(c.amounts).toEqual([60, 180, 210]);
    expect(c.gold).toEqual([[3, 4]]);
  });

  it("names the first, the largest paste, the longest and the last session once each", () => {
    const c = curveOf(sessionRows(items, [paste("2026-11-05T10:00", 640)]), MONTHS)!;
    expect(c.pins.map((p) => [p.kind, p.session, p.side])).toEqual([["first", 0, "upRight"], ["paste", 1, "left"], ["last", 2, "upLeft"]]);
  });

  it("dates the ticks of a short work and names the months of a long one", () => {
    expect(curveOf(sessionRows(items, []), MONTHS)!.labels.map((l) => l.text)).toEqual(["2. 11.", "4. 11.", "6. 11.", "8. 11."]);
    const long = curveOf(sessionRows([span("2026-10-03T10:00", "2026-10-03T11:00"), span("2027-01-20T10:00", "2027-01-20T11:00")], []), MONTHS)!;
    expect(long.centred).toBe(true);
    expect(long.labels.map((l) => l.text)).toEqual(["lis", "stu", "pro", "sij"]);
  });

  it("finds the session nearest to the pointer and rounds the levels", () => {
    expect(nearestSession([[100, 0], [400, 0], [900, 0]], 620)).toBe(1);
    expect([9140, 3610, 555, 2].map(niceStep)).toEqual([3000, 1000, 100, 1]);
    expect(curveOf([], MONTHS)).toBeNull();
  });
});

it("distinguishes vertically stacked dots and keeps horizontal selection away from the dots", () => {
  const ends = [[100, 160], [102, 40], [104, 20]] as const;
  expect(nearestSession(ends, 100, 43)).toBe(1);
  expect(nearestSession(ends, 101, 19)).toBe(2);
  expect(nearestSession(ends, 100, 90)).toBe(0);
});

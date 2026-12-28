import { describe, expect, it } from "vitest";

import { matchesAge, ageOf, pendingItems, PENDING_PATH, type PendingInput } from "./model";
import { pendingFixture } from "./pending.fixture";

const empty: PendingInput = { candidates: [], openings: [], other: [] };

describe("pendingItems", () => {
  it("is empty when nothing waits", () => {
    expect(pendingItems(empty)).toEqual([]);
  });
  it("makes one row per waiting item and leaves out decided openings", () => {
    const rows = pendingItems({
      candidates: [{ personId: "a", name: "Ana Primjer" }],
      openings: [
        { courseId: "c1", name: "Kolegij 1", openedAt: "2026-12-01T00:00:00.000Z", state: "pending" },
        { courseId: "c2", name: "Kolegij 2", openedAt: "2026-12-02T00:00:00.000Z", state: "kept" },
      ],
      other: pendingFixture,
    });
    expect(rows.map((r) => r.kind).sort()).toEqual(["candidate", "courseRequest", "export", "problem"]);
    for (const r of rows) expect(r.path).toBe(PENDING_PATH[r.kind]);
  });
  it("puts the longest waiting first and rows without a time last", () => {
    const rows = pendingItems({
      candidates: [{ personId: "a", name: "Ana" }],
      openings: [{ courseId: "c1", name: "K", openedAt: "2026-12-01T00:00:00.000Z", state: "pending" }],
      other: pendingFixture,
    });
    expect(rows.map((r) => r.id)).toEqual(["course-c1", "export-fixture-1", "problem-fixture-1", "candidate-a"]);
  });
});

describe("ageOf", () => {
  const now = Date.parse("2026-12-19T12:00:00.000Z");
  it("reads unknown, now, hours and days", () => {
    expect(ageOf(null, now).unit).toBe("unknown");
    expect(ageOf("2026-12-19T11:30:00.000Z", now).unit).toBe("now");
    expect(ageOf("2026-12-19T07:00:00.000Z", now)).toEqual({ unit: "hours", n: 5 });
    expect(ageOf("2026-12-14T12:00:00.000Z", now)).toEqual({ unit: "days", n: 5 });
  });
});

it("keeps unknown dates separate and handles the exact day and week boundaries", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  expect(matchesAge(null, now, "unknown")).toBe(true);
  expect(matchesAge(null, now, "day")).toBe(false);
  expect(matchesAge("2026-12-27T12:00:01Z", now, "day")).toBe(true);
  expect(matchesAge("2026-12-27T12:00:00Z", now, "week")).toBe(true);
  expect(matchesAge("2026-12-21T12:00:00Z", now, "week")).toBe(false);
  expect(matchesAge("2026-12-21T12:00:00Z", now, "older")).toBe(true);
});

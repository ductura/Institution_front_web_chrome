import { describe, expect, it } from "vitest";

import type { LiveView } from "@/client/live-reader";

import { ageWords, liveAge, LIVE_IDLE_AFTER_MS } from "./live-age";

const base: LiveView = { document: {} as never, hash: "a".repeat(64), empty: false, connection: "live", submitted: false, shownAt: 0 };
const words = { lessThanMinute: "<1", minutes: "{n}m", hours: "{n}h" };

describe("liveAge", () => {
  it("is idle exactly at the threshold while live", () => {
    expect(liveAge(base, LIVE_IDLE_AFTER_MS - 1)).toMatchObject({ kind: "sinceOpen", idle: false });
    expect(liveAge(base, LIVE_IDLE_AFTER_MS)).toMatchObject({ idle: true });
  });
  it("prefers the last change over the first receipt", () => {
    expect(liveAge({ ...base, changedAt: 40_000 }, 100_000)).toEqual({ kind: "changed", ageMs: 60_000, idle: true });
  });
  it("never goes negative when the clock steps back", () => {
    expect(liveAge(base, -5)?.ageMs).toBe(0);
  });
  it("has nothing to say without a stamp", () => {
    expect(liveAge({ ...base, shownAt: null }, 1e6)).toBeNull();
  });
});

describe("ageWords", () => {
  it.each([[0, "<1"], [59_999, "<1"], [60_000, "1m"], [59 * 60_000, "59m"], [3_600_000, "1h"], [7_300_000, "2h"]])("%i ms → %s", (ms, out) => {
    expect(ageWords(ms, words)).toBe(out);
  });
});

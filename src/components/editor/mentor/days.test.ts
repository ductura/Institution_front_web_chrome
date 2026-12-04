// Review fix: relative deadline days are counted in Europe/Zagreb, whatever the browser's time zone is.
import { describe, expect, it } from "vitest";

import { inDaysText } from "./days";

describe("inDaysText (Zagreb days)", () => {
  it("counts 23:30Z on 3 December (4 December in Zagreb) as tomorrow for 22:00Z on 3 December (23:00 in Zagreb)", () => {
    expect(inDaysText("2026-12-03T23:30:00Z", new Date("2026-12-03T22:00:00Z"))).toBe("za 1 dan");
  });
  it("the reviewer's case: at 22:30Z on 4 December a 23:30Z deadline falls on the next Zagreb day", () => {
    expect(inDaysText("2026-12-04T23:30:00Z", new Date("2026-12-04T22:30:00Z"))).toBe("za 1 dan");
  });
  it("stays today within one Zagreb day and counts past days", () => {
    expect(inDaysText("2026-12-04T08:00:00Z", new Date("2026-12-04T22:30:00Z"))).toBe("danas");
    // 23:30Z on 2 December is already 3 December in Zagreb.
    expect(inDaysText("2026-12-02T23:30:00Z", new Date("2026-12-04T12:00:00Z"))).toBe("prije 1 dan");
    expect(inDaysText("2026-12-02T10:00:00Z", new Date("2026-12-04T12:00:00Z"))).toBe("prije 2 dana");
  });
});
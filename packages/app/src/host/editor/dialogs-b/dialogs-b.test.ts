import { describe, expect, it } from "vitest";

import { clock, pageEstimate, readingMinutes } from "./open";
import { dialogsBHr } from "./messages.hr";

describe("dialogs B helpers", () => {
  it("shows whole seconds as m:ss", () => {
    expect(clock(1500)).toBe("25:00");
    expect(clock(61.2)).toBe("1:02");
    expect(clock(-3)).toBe("0:00");
  });
  it("rounds up as the package's Statistika rada does (210 words a minute, 350 a page as the status bar)", () => {
    expect(readingMinutes(0)).toBe(0);
    expect(readingMinutes(5)).toBe(1);
    expect(readingMinutes(2100)).toBe(10);
    expect(readingMinutes(2101)).toBe(11);
    expect(pageEstimate(0)).toBe(1);
    expect(pageEstimate(3001)).toBe(11);
    expect(pageEstimate(3001, 250)).toBe(13);
  });
  it("keeps the interface text free of middle dots", () => {
    expect(JSON.stringify(dialogsBHr)).not.toContain("·");
  });
});

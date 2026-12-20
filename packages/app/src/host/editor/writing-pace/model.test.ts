import { describe, expect, it } from "vitest";

import { dayHr, paceView } from "./model";
import type { PaceBody } from "./read";

const base = { scope: { wordMin: 1000, wordMax: 2000 }, dueAt: "2026-12-20T10:00:00.000Z", deadlineDay: "2026-12-20", today: "2026-12-13", history: [] };
const planned = { ...base, wordsNow: 300, pace: { status: "planned", wordsPerDay: 100, remainingWords: 700, daysLeft: 7 } } as PaceBody;

describe("paceView", () => {
  it("says the server's plan when the editor has no count of its own", () => {
    const v = paceView(planned);
    expect(v.state).toBe("planned");
    expect(v.line).toContain("Na putu za rok");
    expect(v.line).toContain("100 riječi dnevno");
    expect(v.line).toContain("700 riječi u 7 dana");
  });
  it("recomputes from the live words and reaches the goal", () => {
    expect(paceView(planned, 650).line).toContain("350 riječi u 7 dana");
    expect(paceView(planned, 650).line).toContain("50 riječi dnevno");
    expect(paceView(planned, 1000).state).toBe("reached");
  });
  it("a goal reached on opening is recomputed when the text falls below it", () => {
    const reached = { ...base, wordsNow: 1200, pace: { status: "reached" } } as PaceBody;
    expect(paceView(reached).state).toBe("reached");
    expect(paceView(reached, 500).state).toBe("planned");
    expect(paceView(reached, 500).line).toContain("500 riječi u 7 dana");
    expect(paceView({ ...reached, today: "2026-12-21" } as PaceBody, 500).state).toBe("late");
  });
  it("after the deadline it counts the missing words, with no mark", () => {
    const late = { ...base, wordsNow: 400, pace: { status: "deadline_passed", remainingWords: 600 } } as PaceBody;
    expect(paceView(late)).toMatchObject({ state: "late", remaining: 600 });
    expect(paceView(late).line).toContain("nedostaje 600 riječi");
    expect(paceView(late, 900).line).toContain("100 riječi");
    expect(paceView(late).line).not.toMatch(/ocjen|bod|%/i);
  });
  it("reached, no scope and unavailable are states of their own", () => {
    expect(paceView({ ...base, wordsNow: 1200, pace: { status: "reached" } } as PaceBody).state).toBe("reached");
    expect(paceView({ ...base, wordsNow: null, pace: { status: "no_scope" } } as PaceBody).state).toBe("noScope");
    expect(paceView({ ...base, wordsNow: null, pace: { status: "unavailable" } } as PaceBody)).toMatchObject({ state: "unavailable", line: "" });
  });
  it("writes a day in Croatian order", () => { expect(dayHr("2026-12-03")).toBe("3. 12. 2026."); });
});

import { describe, expect, it } from "vitest";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { momentQuestionsOf } from "./questions";

const span = (day: number) => ({ from: `2026-11-0${day}T09:00:00.000Z`, to: `2026-11-0${day}T09:01:00.000Z` });
const summary = {
  sessions: { count: 0, items: [] },
  pastes: { listedAboveCharacters: 200, smallerCount: 0, listed: [{ at: span(4), characters: 300 }, { at: span(2), characters: 900 }] },
  gaps: { items: [{ previousEndedAt: "2026-11-03T09:00:00.000Z", nextStartedAt: "2026-11-03T10:00:00.000Z" }] },
  recordState: "has_gaps",
} as unknown as ProcessSummaryV1;

describe("questions from the record", () => {
  it("asks about pastes and transfers, oldest first, and never about a gap", () => {
    const asked = momentQuestionsOf(summary, { activeEditingMinutes: 1, keyEvents: [{ kind: "ai-transfer", at: span(5) }, { kind: "import", at: span(1) }] });
    expect(asked.map((q) => q.at.slice(8, 10))).toEqual(["01", "02", "04", "05"]);
    expect(asked[1]!.text).toContain("900 znakova");
    expect(asked[1]!.text).toContain("2. 11. 2026.");
    expect(asked.map((q) => q.text).join(" ")).not.toMatch(/praznin|sumnj|prepis|vara/i);
  });

  it("has nothing to ask of a record without such moments", () => {
    expect(momentQuestionsOf({ ...summary, pastes: { ...summary.pastes, listed: [] } }, null)).toEqual([]);
  });
});

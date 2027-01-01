import { describe, expect, it } from "vitest";

import { momentQuestionsOf, type RecordMoment } from "./questions";

const day = (n: number) => `2026-11-0${n}T09:00:00.000Z`;
const moments: readonly RecordMoment[] = [
  { kind: "import", at: day(1) }, { kind: "paste", at: day(2), characters: 900 }, { kind: "gap", at: day(3) },
  { kind: "paste", at: day(4), characters: 300 }, { kind: "assistant", at: day(5) },
];

describe("questions from the record", () => {
  it("asks about pastes and transfers, oldest first, and never about a gap", () => {
    const asked = momentQuestionsOf(moments);
    expect(asked.map((q) => q.at.slice(8, 10))).toEqual(["01", "02", "04", "05"]);
    expect(asked[1]!.text).toContain("900 znakova");
    expect(asked[1]!.text).toContain("2. 11. 2026.");
    expect(asked.map((q) => q.text).join(" ")).not.toMatch(/praznin|sumnj|prepis|vara/i);
  });

  it("has nothing to ask of a record without such moments", () => {
    expect(momentQuestionsOf([{ kind: "gap", at: day(3) }])).toEqual([]);
  });
});

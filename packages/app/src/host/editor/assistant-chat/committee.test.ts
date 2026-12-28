import { describe, expect, it } from "vitest";

import { MEMBERS, questionsOf } from "./committee-model";

const HEADINGS = [{ pos: 0, text: "1. Uvod" }, { pos: 40, text: "Metodologija" }, { pos: 90, text: "ZAKLJUČAK" }];

describe("the imagined committee (V19)", () => {
  it("leads a question to its chapter, whatever the case and the diacritics", () => {
    expect(questionsOf("method", HEADINGS).map((q) => q.chapter?.text ?? null)).toEqual(["1. Uvod", "Metodologija", "Metodologija", null, null]);
    expect(questionsOf("topic", HEADINGS)[3]?.chapter?.pos).toBe(90);
  });

  it("asks the same questions of a work without chapters, about the whole work", () => {
    for (const member of MEMBERS) {
      const questions = questionsOf(member, []);
      expect(questions).toHaveLength(5);
      expect(questions.every((q) => q.chapter === null)).toBe(true);
    }
  });
});

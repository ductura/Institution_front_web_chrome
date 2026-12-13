import { describe, expect, it } from "vitest";

import { forbiddenInReview, NEVER } from "../../forbidden";
import { okvirMessages } from "./messages.hr";

function texts(table: Record<string, unknown>): string[] {
  return Object.values(table).flatMap((v): string[] => {
    if (typeof v === "string") return [v];
    if (typeof v === "function") return [String((v as (...a: unknown[]) => unknown)(1, 2, 3))];
    if (v !== null && typeof v === "object") return texts(v as Record<string, unknown>);
    return [];
  });
}

describe("okvir messages", () => {
  const all = texts(okvirMessages);
  it("hold no forbidden term, no verdict word, no middle dot and no word 'izmišljeno'", () => {
    for (const text of all) {
      expect({ text, found: forbiddenInReview(text) }).toEqual({ text, found: [] });
      expect(NEVER.test(text)).toBe(false);
      expect(text).not.toMatch(/·|izmišljen/iu);
    }
  });
});

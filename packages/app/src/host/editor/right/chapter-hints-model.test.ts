import { describe, expect, it } from "vitest";

import type { Hint } from "../hints/hints-model";
import { chapterHints } from "./chapter-hints-model";

const hint = (kind: "claim" | "long", from: number): Hint => ({ kind, from, to: from + 5 });

describe("chapterHints", () => {
  const all = [hint("long", 90), hint("claim", 10), hint("claim", 40)];
  it("keeps only the chapter's hints, in text order", () => {
    const rows = chapterHints(all, { from: 0, to: 50 });
    expect(rows.map((r) => r.hint.from)).toEqual([10, 40]);
    expect(rows[0]?.label).toBe("Tvrdnja traži izvor");
  });
  it("takes the whole work without a chapter", () => {
    expect(chapterHints(all, null)).toHaveLength(3);
  });
});

// ED-17 (NF2-P15): how many paragraphs a restore changes, in words. The change itself is in work-history/version-change.test.ts.
import { describe, expect, it } from "vitest";

import { paragraphs } from "./restore-diff";

describe("the change a restore makes", () => {
  it("names paragraphs in Croatian", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 21, 22, 112].map(paragraphs)).toEqual([
      "0 odlomaka", "1 odlomak", "2 odlomka", "4 odlomka", "5 odlomaka", "11 odlomaka", "12 odlomaka", "21 odlomak", "22 odlomka", "112 odlomaka",
    ]);
  });
});

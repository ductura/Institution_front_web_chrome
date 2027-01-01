import { expect, it } from "vitest";

import { wordCount } from "./model";

const children = [{ type: "text", text: "jedan", marks: [] }, { type: "hardBreak" }, { type: "text", text: "dva", marks: [] }];

// Document schema v5, §2.23 (ED-POB-101): the break is one newline to every reader of the words.
it("a line break parts two words when they are counted", () => {
  expect(wordCount([{ type: "paragraph", children } as never])).toBe(2);
});

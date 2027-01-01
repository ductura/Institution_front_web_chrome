import { expect, it } from "vitest";
import { comparisonRange, currentParagraph } from "./StudentComparison";

const original = { kind: "found", revision: 3, before: "U ", quote: "gradu", after: " je park." } as const;

it("compares the quote only if both boundaries are intact, even after removal", () => {
  expect(comparisonRange(original, "U selu je park.")).toEqual({ previous: "gradu", now: "selu", paragraph: false });
  expect(comparisonRange(original, "U\u00a0selu je park.").now).toBe("selu");
  expect(comparisonRange(original, "U  je park.")).toEqual({ previous: "gradu", now: "", paragraph: false });
  for (const now of ["U gradu je škola.", "Na gradu je park.", ""]) {
    expect(comparisonRange(original, now)).toEqual({ previous: "U gradu je park.", now, paragraph: true });
  }
});

it("never guesses between duplicate paragraph IDs or uses the text of inline citations", () => {
  const block = { isTextblock: true, attrs: { nodeId: "a" }, forEach: (visit: (n: unknown) => void) => {
    visit({ isText: true, text: "U " });
    visit({ isText: false, text: "(2024)" });
    visit({ isText: true, text: "gradu" });
  } };
  const doc = (count: number) => ({
    descendants: (visit: (n: unknown) => void) => Array.from({ length: count }, () => visit(block)),
  }) as unknown as Parameters<typeof currentParagraph>[0];
  expect(currentParagraph(doc(0), "a")).toBeNull();
  expect(currentParagraph(doc(1), "a")).toBe("U gradu");
  expect(currentParagraph(doc(2), "a")).toBeNull();
});

it("counts a line break as one character, as the earlier text does", () => {
  const block = { isTextblock: true, attrs: { nodeId: "a" }, forEach: (visit: (n: unknown) => void) => {
    visit({ isText: true, text: "Prvi redak" });
    visit({ isText: false, type: { name: "hardBreak" } });
    visit({ isText: true, text: "drugi redak" });
  } };
  const doc = { descendants: (visit: (n: unknown) => void) => visit(block) } as unknown as Parameters<typeof currentParagraph>[0];
  expect(currentParagraph(doc, "a")).toBe("Prvi redak\ndrugi redak");
});

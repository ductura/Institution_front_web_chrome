// @vitest-environment node
import { describe, expect, it } from "vitest";

import { cssSign, itemMarker, orderedListNumbers } from "./numbering";

const item = { type: "orderedItem" };
const para = { type: "paragraph" };

describe("orderedListNumbers (contract v4 §2.2)", () => {
  it("numbers a run of consecutive items from 1 by position", () => {
    expect(orderedListNumbers([item, item, item])).toEqual(["1.", "2.", "3."]);
  });

  it("restarts at 1 after any other block, which gets no number", () => {
    expect(orderedListNumbers([item, item, para, item])).toEqual(["1.", "2.", null, "1."]);
    expect(orderedListNumbers([item, { type: "bulletItem" }, item])).toEqual(["1.", null, "1."]);
    expect(orderedListNumbers([item, { type: "heading" }, item, item])).toEqual(["1.", null, "1.", "2."]);
  });

  it("has no levels: a stray level field does not nest", () => {
    expect(orderedListNumbers([{ type: "orderedItem", level: 3 } as { type: string }, { type: "orderedItem", level: 1 } as { type: string }])).toEqual(["1.", "2."]);
  });

  it("is empty for an empty document", () => {
    expect(orderedListNumbers([])).toEqual([]);
  });
});

describe("orderedListNumbers with levels (document v5, ED-OGL-POPISI)", () => {
  const at = (level: number, type = "orderedItem") => (level === 0 ? { type } : { type, level });
  const levels = { levels: true };

  it("numbers each level on its own: 1. / a) / i.", () => {
    expect(orderedListNumbers([at(0), at(1), at(1), at(2), at(2), at(0)], levels)).toEqual([
      "1.", "a)", "b)", "i.", "ii.", "2.",
    ]);
  });

  it("restarts a sublevel when its parent level goes on", () => {
    expect(orderedListNumbers([at(0), at(1), at(1), at(0), at(1)], levels)).toEqual(["1.", "a)", "b)", "2.", "a)"]);
    expect(orderedListNumbers([at(0), at(1), at(2), at(1), at(2)], levels)).toEqual(["1.", "a)", "i.", "b)", "i."]);
  });

  it("numbers a jump from 1, and keeps the outer count across it", () => {
    expect(orderedListNumbers([at(0), at(2), at(0)], levels)).toEqual(["1.", "i.", "2."]);
    expect(orderedListNumbers([at(2), at(1)], levels)).toEqual(["i.", "a)"]);
  });

  it("a bullet item ends the numbered run of its own level only", () => {
    expect(orderedListNumbers([at(0), at(1, "bulletItem"), at(0)], levels)).toEqual(["1.", null, "2."]);
    expect(orderedListNumbers([at(0), at(0, "bulletItem"), at(0)], levels)).toEqual(["1.", null, "1."]);
    expect(orderedListNumbers([at(1), at(1, "bulletItem"), at(1)], levels)).toEqual(["a)", null, "a)"]);
  });

  it("any other block ends every level", () => {
    expect(orderedListNumbers([at(0), at(1), para, at(1), at(0)], levels)).toEqual(["1.", "a)", null, "a)", "1."]);
  });

  it("counts past z and past iii", () => {
    const deep = orderedListNumbers(Array.from({ length: 28 }, () => at(1)), levels);
    expect(deep.slice(24)).toEqual(["y)", "z)", "aa)", "ab)"]);
    const roman = orderedListNumbers(Array.from({ length: 9 }, () => at(2)), levels);
    expect(roman).toEqual(["i.", "ii.", "iii.", "iv.", "v.", "vi.", "vii.", "viii.", "ix."]);
  });

  it("repeats the three marks below the third level, down to the ninth", () => {
    expect(orderedListNumbers([0, 1, 2, 3, 4, 5, 6, 7, 8].map((level) => at(level)), levels)).toEqual([
      "1.", "a)", "i.", "1.", "a)", "i.", "1.", "a)", "i.",
    ]);
  });

  it("a document without levels numbers exactly as v4", () => {
    const flat = [item, item, para, item, { type: "bulletItem" }, item];
    expect(orderedListNumbers(flat, levels)).toEqual(orderedListNumbers(flat));
    expect(orderedListNumbers(flat)).toEqual(["1.", "2.", null, "1.", null, "1."]);
  });
});

it("wraps at the item limit, and wraps a letter label without changing the next number", () => {
  const a = { type: "orderedItem", listStyle: "lowerLetterParen" };
  const n = { type: "orderedItem", listStyle: "decimalDot" };
  expect(orderedListNumbers([{ ...n, start: 32767 }, n, { ...a, start: 780 }, a, n], { levels: true }))
    .toEqual(["32767.", "1.", "z".repeat(30) + ")", "a)", "782."]);
});

it("uses repeated letters for explicit Word styles only", () => {
  for (const [style, labels] of [
    ["lowerLetterParen", ["z)", "aa)", "bb)"]],
    ["upperLetterDot", ["Z.", "AA.", "BB."]],
  ] as const) {
    const blocks = Array.from({ length: 28 }, () => ({ type: "orderedItem", level: 1, listStyle: style }));
    expect(orderedListNumbers(blocks, { levels: true }).slice(25)).toEqual(labels);
  }
});

describe("ED-POB-120 the sign every view draws for a bullet", () => {
  it("is the student's own one, else the one of the style or the level", () => {
    expect([itemMarker({ marker: "✓", listStyle: "square" }, 1), itemMarker({ listStyle: "square" }), itemMarker({ marker: "ab" }, 1)])
      .toEqual(["✓", "▪", "◦"]);
    // A checkbox (v5 §2.20) goes before both, ticked or not.
    expect([itemMarker({ checked: false, marker: "✓" }), itemMarker({ checked: true, listStyle: "dash" }, 2)]).toEqual(["☐", "☒"]);
    expect(cssSign(`"'\\`)).toBe(`\\"\\'\\\\`);
  });
});

it("writes (i), and 1.1 from the numbers above it, whatever their style", () => {
  const item = (listStyle: string, level: number, start?: number) => ({ type: "orderedItem", listStyle, level, ...(start && { start }) });
  expect(orderedListNumbers([item("lowerRomanParens", 0), item("lowerRomanParens", 0, 4)], { levels: true }))
    .toEqual(["(i)", "(iv)"]);
  const multi = (level: number) => item("decimalMultilevel", level);
  expect(orderedListNumbers([multi(0), multi(1), multi(2), item("upperLetterDot", 0, 3), multi(1)], { levels: true }))
    .toEqual(["1", "1.1", "1.1.1", "C.", "3.1"]);
  // A skipped level, and a bulleted one above, count as 1.
  expect(orderedListNumbers([multi(2), { type: "bulletItem" }, multi(1)], { levels: true })).toEqual(["1.1.1", null, "1.1"]);
});

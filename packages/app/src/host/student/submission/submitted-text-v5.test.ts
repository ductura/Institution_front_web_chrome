import { describe, expect, it } from "vitest";

import { documentBlocks } from "../../teacher/submissions/model";
import { submittedBlocksOf } from "./submitted-text";

// ED-OGL-POPISI: the readers show a v5 list item's level and number each level on its own,
// while a v4 text reads exactly as before. Synthetic data only.

const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444", "55555555-5555-4555-8555-555555555555"];
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const item = (i: number, type: string, value: string, level?: 1 | 2) =>
  ({ type, id: ids[i], ...(level ? { level } : {}), children: [text(value)] });

const v5 = {
  schemaVersion: 5, sources: [], nodes: [
    item(0, "orderedItem", "prvi"),
    item(1, "orderedItem", "pod a", 1),
    item(2, "orderedItem", "pod b", 1),
    item(3, "bulletItem", "dublje", 2),
    item(4, "orderedItem", "drugi"),
  ],
};

describe("v5 list levels in the submitted readers", () => {
  it("numbers per level and keeps the level of every item", () => {
    const blocks = submittedBlocksOf(v5)!;
    expect(blocks.map((b) => [b.number ?? null, b.listLevel ?? 0])).toEqual([
      ["1.", 0], ["a)", 1], ["b)", 1], [null, 2], ["2.", 0],
    ]);
  });

  it("leaves a v4 text as it was: no level and no number", () => {
    const v4 = { ...v5, schemaVersion: 4, nodes: v5.nodes.map(({ level: _level, ...node }: { level?: number }) => node) };
    for (const block of submittedBlocksOf(v4)!) {
      expect(block.listLevel).toBeUndefined();
      expect(block.number).toBeUndefined();
    }
  });

  it("the teacher's view validates a v5 text as v5 and never rewrites it", () => {
    const view = documentBlocks(JSON.stringify(v5));
    expect(view.kind).toBe("v4");
    expect(view.kind === "v4" && view.document).toEqual(v5);
  });

  it("refuses a v5 text with a level out of range", () => {
    const bad = { ...v5, nodes: [{ ...item(0, "bulletItem", "x"), level: 9 }] };
    expect(documentBlocks(JSON.stringify(bad)).kind).toBe("unreadable");
  });
});

it("shows explicit starts, styles and a new list boundary in a student's submitted v5 text", () => {
  const nodes = [
    { ...item(0, "orderedItem", "zadnji"), start: 32767 },
    { ...item(1, "orderedItem", "iznimka", 1), listStyle: "upperRomanDot", start: 4 },
    item(2, "orderedItem", "iza granice"),
    { ...item(3, "orderedItem", "novi"), start: 1 },
    item(4, "orderedItem", "nastavak"),
  ];
  expect(submittedBlocksOf({ ...v5, nodes })?.map(block => block.number)).toEqual(["32767.", "IV.", "1.", "1.", "2."]);
});

it("keeps all four explicit bullet shapes and the implicit level's marker in v5", () => {
  const nodes = ["disc", "circle", "square", "dash"].map((listStyle, i) => ({
    ...item(i, "bulletItem", "tekst", 1), listStyle,
  }));
  expect(submittedBlocksOf({ ...v5, nodes: [...nodes, item(4, "bulletItem", "tekst", 2)] })?.map(b => b.bullet))
    .toEqual(["•", "◦", "▪", "–", "▪"]);
});

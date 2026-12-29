import { expect, it } from "vitest";
import { replayBlocks } from "@/components/replay/replay-view";
import { canonicalToTiptapV4 } from "@/editor";
import { formulaChange } from "./FormulaChange";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const second = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const rich = (...nodes: object[]) => replayBlocks(canonicalToTiptapV4({ schemaVersion: 4, sources: [], nodes } as never))!;
const paragraph = (...values: string[]) => ({ type: "paragraph", id, children: values.map(tex => ({ type: "inlineFormula", tex })) });
const separate = (tex: string) => ({ type: "formula", id: second, tex });

it("shows both lists in recorded order, preserving duplicates without matching by position", () => {
  const first = rich(paragraph("x", "x"), separate("y"));
  const last = rich(paragraph("z", "x", "x"), separate("y"));
  const before = [{ id, inline: true, tex: ["x", "x"] }];
  const after = [{ id, inline: true, tex: ["z", "x", "x"] }];
  expect(formulaChange(first, last)).toEqual({ before, after });
  expect(formulaChange(last, first)).toEqual({ before: after, after: before });
  expect(formulaChange(first, null)).toBeNull();
  expect(formulaChange(null, first)).toBeNull();
  expect(formulaChange(first, rich(paragraph("x", "x"), separate("y")))).toBeNull();
});

it("keeps literal notation separate from rendering and omits unchanged blocks", () => {
  const tex = String.raw`a < b\quad x^{2}`;
  expect(formulaChange(rich(paragraph("z"), separate(tex)), rich(paragraph("z")))).toEqual({
    before: [{ id: second, inline: false, tex: [tex] }], after: [],
  });
});

it("preserves formula order across the paragraphs of a box", () => {
  const box = (value: string) => rich({ type: "box", id: second, kind: "definition", children: [
    paragraph("x"), { ...paragraph(value), id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
  ] });
  expect(formulaChange(box("y"), box("z"))).toEqual({
    before: [{ id: second, inline: true, tex: ["x", "y"] }],
    after: [{ id: second, inline: true, tex: ["x", "z"] }],
  });
});

it("retains both observations when a box has the same notation in a different paragraph", () => {
  const box = (moved: boolean) => rich({ type: "box", id: second, kind: "definition", children: [
    paragraph(...(moved ? [] : ["x"])), { ...paragraph(...(moved ? ["x"] : [])), id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
  ] });
  const rows = [{ id: second, inline: true, tex: ["x"] }];
  expect(formulaChange(box(false), box(true))).toEqual({ before: rows, after: rows });
});

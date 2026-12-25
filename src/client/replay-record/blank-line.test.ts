import { describe, expect, it } from "vitest";

import { isBlankLine } from "./blank-line";
import { buildRecordV4, v4Schema, type V4Edit } from "./replay-record-v4.fixture";

const NODE = (n: number) => `dddddddd-0000-4000-8000-00000000000${n}`;
const table = (id: number) => v4Schema.nodeFromJSON({ type: "table", attrs: { nodeId: NODE(id), rows: [["A"]], header: false, stripes: false, landscape: false } });
const paragraph = (id: number, text = "") => v4Schema.nodes.paragraph!.create({ nodeId: NODE(id) }, text ? v4Schema.text(text) : null);
const code = (id: number, text = "") => v4Schema.nodes.codeBlock!.create({ nodeId: NODE(id) }, text ? v4Schema.text(text) : null);
const end: (node: ReturnType<typeof table>) => V4Edit = (node) => (state) => state.tr.insert(state.doc.content.size, node);
/** The place before the block with this id. */
const before = (id: number, node: ReturnType<typeof table>): V4Edit => (state) => {
  let at = -1;
  state.doc.forEach((child, offset) => { if (child.attrs.nodeId === NODE(id)) at = offset; });
  return state.tr.insert(at, node);
};

/** The recorded steps of `edit`, written by the editor's own recorder after `earlier`. */
async function recorded(earlier: V4Edit[], edit: V4Edit): Promise<unknown> {
  const { segments } = await buildRecordV4([[...earlier, { source: "unattributed", edit }]]);
  return (JSON.parse(segments[0]!) as { events: { steps: unknown }[] }).events.at(-1)!.steps;
}

describe("a line without a letter", () => {
  it.each<[string, V4Edit[], V4Edit]>([
    ["between two tables", [end(table(1)), end(table(2))], before(2, paragraph(3))],
    ["after the last table", [end(table(1))], end(paragraph(3))],
    ["between a table and a code block", [end(table(1)), end(code(2, "x = 1"))], before(2, paragraph(3))],
    ["between a code block and a table", [end(code(1, "x = 1")), end(table(2))], before(2, paragraph(3))],
    ["at the very start", [], (state) => state.tr.insert(0, paragraph(3))],
  ])("%s", async (_name, earlier, edit) => {
    expect(isBlankLine(await recorded(earlier, edit))).toBe(true);
  });

  it.each<[string, V4Edit[], V4Edit]>([
    ["a letter in the new line", [end(table(1)), end(table(2))], before(2, paragraph(3, "a"))],
    ["a space in the new line", [end(table(1)), end(table(2))], before(2, paragraph(3, " "))],
    ["a table", [end(table(1))], end(table(2))],
    ["an empty code block", [end(table(1))], end(code(2))],
    ["a line in place of a table", [end(table(1)), end(table(2))], (state) => state.tr.replaceWith(state.doc.content.size - 1, state.doc.content.size, paragraph(3))],
    ["a removed table", [end(table(1)), end(table(2))], (state) => state.tr.delete(state.doc.content.size - 1, state.doc.content.size)],
    ["a paragraph divided in two", [(state) => state.tr.insertText("Ogledni tekst", 1)], (state) => state.tr.split(5, 1, [{ type: v4Schema.nodes.paragraph!, attrs: { nodeId: NODE(3) } }])],
  ])("is not %s", async (_name, earlier, edit) => {
    expect(isBlankLine(await recorded(earlier, edit))).toBe(false);
  });

  it("is not what cannot be read", () => {
    for (const steps of [undefined, [], [null], [{ stepType: "attr", attr: "nodeId", pos: 0, value: "x" }], [{ stepType: "addMark", from: 1, to: 2 }], [{ stepType: "replace", from: 3, to: 5 }]]) {
      expect(isBlankLine(steps)).toBe(false);
    }
  });
});

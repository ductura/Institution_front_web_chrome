// @vitest-environment node
import { describe, expect, it } from "vitest";
import { blocks, ID_A, recordedEditor, replays, typeChar } from "./capture.fixture";
import { bulletItemEnter } from "./bullet-item";
import { writingEnter } from "./text-block";

describe("Enter in the writing sheet", () => {
  it("adds a blank item before the first character and keeps the original text's identity", async () => {
    const t = recordedEditor("Uvod");
    t.editor.chain().setTextSelection(1).toggleNode("bulletItem", "paragraph").run();
    t.as("editor");
    expect(bulletItemEnter(t.editor)).toBe(true);
    const [blank, original] = blocks(t.editor);
    expect(blank?.slice(0, 2)).toEqual(["bulletItem", ""]);
    expect(blank?.[2]).not.toBe(ID_A);
    expect(original).toEqual(["bulletItem", "Uvod", ID_A]);
    expect(t.editor.state.selection.from).toBe(3);
    await replays(t);
  });

  it.each(["paragraph", "bulletItem"] as const)("undo and redo separate fast typing from Enter in a %s", async (type) => {
    const t = recordedEditor("");
    const { editor } = t;
    if (type === "bulletItem") editor.commands.toggleNode(type, "paragraph");
    typeChar(editor, "A");
    expect(type === "bulletItem" ? bulletItemEnter(editor) : writingEnter(editor)).toBe(true);
    typeChar(editor, "B");
    const final = blocks(editor);
    expect(editor.commands.undo()).toBe(true);
    expect(blocks(editor).map((b) => b[1])).toEqual(["A", ""]);
    expect(editor.commands.undo()).toBe(true);
    expect(blocks(editor)).toEqual([[type, "A", ID_A]]);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    expect(blocks(editor)).toEqual(final);
    await replays(t);
  });

  it("continues a heading as normal text without carrying the heading's marks", async () => {
    const t = recordedEditor("Uvod");
    t.editor.chain().setHeading({ level: 2 }).setTextSelection(5).setBold().run();
    t.as("editor");
    expect(writingEnter(t.editor)).toBe(true);
    typeChar(t.editor, "A");
    expect(blocks(t.editor).map((b) => b.slice(0, 2))).toEqual([["heading", "Uvod"], ["paragraph", "A"]]);
    expect(t.editor.state.doc.lastChild?.firstChild?.marks).toEqual([]);
    await replays(t);
  });

  it("returns an empty heading to its paragraph without introducing another blank line", async () => {
    const t = recordedEditor("");
    t.editor.commands.setHeading({ level: 3 });
    t.as("editor");
    expect(writingEnter(t.editor)).toBe(true);
    expect(blocks(t.editor)).toEqual([["paragraph", "", ID_A]]);
    await replays(t);
  });

  it("does not override a selection or a read-only sheet", () => {
    const { editor } = recordedEditor("Tekst");
    editor.commands.setTextSelection({ from: 1, to: 4 });
    expect(writingEnter(editor)).toBe(false);
    editor.commands.setTextSelection(6);
    editor.setEditable(false, false);
    expect(writingEnter(editor)).toBe(false);
    expect(blocks(editor)).toEqual([["paragraph", "Tekst", ID_A]]);
  });
});

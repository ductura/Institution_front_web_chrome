// @vitest-environment jsdom
// ED-POB-77: each kind of block offers only what works on it, and a tool is one step of undo.
import { Editor } from "@tiptap/core";
import { undo } from "@tiptap/pm/history";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";

import { applyBlockTool, blockTools, selectBlock } from "./block-tools";

let editor: Editor | undefined;
afterEach(() => editor?.destroy());

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`;
const paragraph = (n: number, text: string) => ({ type: "paragraph", attrs: { nodeId: id(n) }, content: [{ type: "text", text }] });
const make = () => (editor = new Editor({
  extensions: createEditorExtensionsV5(),
  content: { type: "doc", content: [paragraph(1, "Prvi odlomak."), paragraph(2, "Drugi odlomak."), { type: "codeBlock", attrs: { nodeId: id(3) }, content: [{ type: "text", text: "x = 1" }] }] },
}));
const work = { version: 5, underline: false };
const posOf = (e: Editor, index: number) => { let at = 0; for (let i = 0; i < index; i++) at += e.state.doc.child(i).nodeSize; return at; };
const ids = (e: Editor, pos: number) => blockTools(e, work, pos)?.items.map((item) => item.id);

describe("ring of a block", () => {
  it("offers text tools and block tools on a paragraph, without the move that has nowhere to go", () => {
    const e = make();
    expect(selectBlock(e, 0)).toBe(true);
    expect(ids(e, 0)).toEqual(expect.arrayContaining(["bold", "block-down", "block-duplicate", "block-remove"]));
    expect(ids(e, 0)).not.toContain("block-up");
    expect(ids(e, 0)).not.toContain("caption");
  });

  it("offers no text marks on a code block", () => {
    const e = make();
    const pos = posOf(e, 2);
    expect(selectBlock(e, pos)).toBe(true);
    expect(ids(e, pos)).not.toContain("bold");
    expect(ids(e, pos)).toEqual(expect.arrayContaining(["block-up", "block-duplicate", "block-remove"]));
  });

  it("keeps a selection over several blocks and takes them all out in one step of undo", () => {
    const e = make();
    e.commands.setTextSelection({ from: 3, to: posOf(e, 1) + 4 });
    const pos = posOf(e, 1);
    expect(selectBlock(e, pos)).toBe(true);
    expect(e.state.selection.from).toBe(3);
    const tools = blockTools(e, work, pos)!;
    expect(applyBlockTool(e, work, pos, tools, tools.items.find((item) => item.id === "block-remove")!)).toBe(true);
    expect(e.state.doc.childCount).toBe(1);
    undo(e.state, e.view.dispatch);
    expect(e.state.doc.childCount).toBe(3);
  });

  it("refuses a tool once the block under it has changed", () => {
    const e = make();
    selectBlock(e, 0);
    const tools = blockTools(e, work, 0)!;
    e.commands.insertContentAt(1, "Novo ");
    expect(applyBlockTool(e, work, 0, tools, tools.items.find((item) => item.id === "block-remove")!)).toBe(false);
  });
});

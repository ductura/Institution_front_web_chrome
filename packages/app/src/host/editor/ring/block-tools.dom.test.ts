// @vitest-environment jsdom
// ED-POB-77: each kind of block offers only what works on it, and a tool is one step of undo.
import { Editor } from "@tiptap/core";
import { undo } from "@tiptap/pm/history";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";

import { formulaViewPlugin } from "../formula/formula-view";

import { applyBlockTool, blockTools, selectBlock } from "./block-tools";
import { ringPreview } from "./ring-preview";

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

  it("counts the move from all the picked blocks, not from the one under the grip", () => {
    const e = make();
    e.commands.setTextSelection({ from: 3, to: posOf(e, 1) + 4 });
    for (const pos of [0, posOf(e, 1)]) {
      expect(ids(e, pos)).toContain("block-down");
      expect(ids(e, pos)).not.toContain("block-up");
    }
  });

  it("draws what a block tool would do and leaves the document and the undo alone (ED-POB-78)", () => {
    const e = make();
    const pos = posOf(e, 1);
    selectBlock(e, pos);
    const tools = blockTools(e, work, pos)!;
    const preview = ringPreview(e);
    const doc = e.state.doc;
    const show = (name: string) => preview.show(tools.range, tools.items.find((item) => item.id === name)!);
    show("block-remove");
    expect(e.view.dom.querySelector(".ring-gone")?.textContent).toBe("Drugi odlomak.");
    for (const name of ["block-up", "block-down", "block-duplicate"]) {
      show(name);
      expect(e.view.dom.querySelector(".ring-copy")?.textContent).toBe("Drugi odlomak.");
      expect(!!e.view.dom.querySelector(".ring-moved")).toBe(name !== "block-duplicate");
    }
    preview.show(null, null);
    expect(e.view.dom.querySelector(".ring-copy, .ring-moved, .ring-gone")).toBeNull();
    expect(e.state.doc).toBe(doc);
    expect(undo(e.state)).toBe(false);
    preview.remove();
  });

  it("refuses a tool once the block under it has changed", () => {
    const e = make();
    selectBlock(e, 0);
    const tools = blockTools(e, work, 0)!;
    e.commands.insertContentAt(1, "Novo ");
    expect(applyBlockTool(e, work, 0, tools, tools.items.find((item) => item.id === "block-remove")!)).toBe(false);
  });
});

describe("ring of a table, a picture and a formula (ED-POB-77.b)", () => {
  const picture = (n: number, attachmentId?: string) => ({ type: "image", attrs: { nodeId: id(n), widthPercent: 100, align: "center", landscape: false, ...(attachmentId && { attachmentId }) } });
  const withObjects = () => (editor = new Editor({ extensions: createEditorExtensionsV5(), content: { type: "doc", content: [
    paragraph(1, "Uvod."),
    { type: "table", attrs: { nodeId: id(2), rows: [["Grad"], ["Zadar"]], header: true, stripes: false, landscape: false } },
    picture(3, id(8)), picture(4),
    { type: "formula", attrs: { nodeId: id(5), tex: "a+b" } },
    paragraph(6, "Kraj."),
  ] } }));
  const toolsOf = (e: Editor, index: number) => { const pos = posOf(e, index); expect(selectBlock(e, pos)).toBe(true); return ids(e, pos); };
  const common = ["block-up", "block-down", "block-duplicate"];

  it("offers a table its caption and the way to text, and no text marks", () => {
    expect(toolsOf(withObjects(), 1)).toEqual(["caption", "to-text", ...common, "block-remove"]);
  });

  it("offers a picture its caption and place, and its replacement only when a file stands behind it", () => {
    const e = withObjects();
    expect(toolsOf(e, 2)).toEqual(["caption", "placement", "replace", ...common, "block-remove"]);
    expect(toolsOf(e, 3)).toEqual(["caption", "placement", ...common, "block-remove"]);
  });

  it("offers to open a formula only where the formula window can open", () => {
    const e = withObjects();
    expect(toolsOf(e, 4)).toEqual([...common, "block-remove"]);
    e.registerPlugin(formulaViewPlugin(() => {}, () => true));
    expect(toolsOf(e, 4)).toEqual(["open", ...common, "block-remove"]);
  });
});

describe("ring of a footnote", () => {
  const note = { type: "footnote", attrs: { text: "Ogledna bilješka." } };
  const withNote = () => (editor = new Editor({ extensions: createEditorExtensionsV5(), content: { type: "doc", content: [
    { type: "paragraph", attrs: { nodeId: id(1) }, content: [{ type: "text", text: "Prije " }, note, { type: "text", text: " poslije." }] },
    paragraph(2, "Drugi odlomak."),
  ] } }));
  const notePos = (e: Editor) => { let at = -1; e.state.doc.descendants((node, pos) => { if (node.type.name === "footnote") at = pos; }); return at; };

  it("takes out only the footnote, in one step of undo", () => {
    const e = withNote();
    const before = e.getJSON();
    const pos = notePos(e);
    expect(selectBlock(e, pos)).toBe(true);
    const tools = blockTools(e, work, pos)!;
    expect(applyBlockTool(e, work, pos, tools, tools.items.find((item) => item.id === "block-remove")!)).toBe(true);
    expect(notePos(e)).toBe(-1);
    expect(e.state.doc.childCount).toBe(2);
    expect(e.state.doc.child(0).textContent).toBe("Prije  poslije.");
    undo(e.state, e.view.dispatch);
    expect(e.getJSON()).toEqual(before);
  });

  it("previews only the footnote as going", () => {
    const e = withNote();
    const pos = notePos(e);
    selectBlock(e, pos);
    const tools = blockTools(e, work, pos)!;
    const preview = ringPreview(e);
    preview.show(tools.range, tools.items.find((item) => item.id === "block-remove")!);
    const gone = [...e.view.dom.querySelectorAll(".ring-gone")];
    expect(gone).toHaveLength(1);
    expect(gone[0]!.textContent).not.toContain("poslije");
    preview.remove();
  });

  it("previews the whole paragraph as going when it only begins with a footnote", () => {
    const e = withNote();
    e.commands.deleteRange({ from: 1, to: notePos(e) });
    expect(selectBlock(e, 0)).toBe(true);
    const tools = blockTools(e, work, 0)!;
    const preview = ringPreview(e);
    preview.show(tools.range, tools.items.find((item) => item.id === "block-remove")!);
    expect(e.view.dom.querySelector(".ring-gone")?.textContent).toContain("poslije");
    preview.remove();
  });
});

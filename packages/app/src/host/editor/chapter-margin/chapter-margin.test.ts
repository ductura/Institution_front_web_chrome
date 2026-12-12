// @vitest-environment node
// ED-LIST-ZAGLAVLJE: margin numbers of the top-level chapters and the active one. Invented text only.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { createEditorExtensions } from "../../../../../editor-core/src/editor/schema.ts";
import { CHAPTER_MARGIN_KEY, chapterMarginPlugin, marginChapters, marginLabel } from "./chapter-margin";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function editorOf(blocks: readonly (readonly ["p" | 1 | 2 | 3, string])[]): Editor {
  const editor = new Editor({
    element: null,
    extensions: createEditorExtensions(),
    content: {
      type: "doc",
      content: blocks.map(([kind, text], i) => ({
        type: kind === "p" ? "paragraph" : "heading",
        attrs: kind === "p" ? { nodeId: ID(i + 1) } : { nodeId: ID(i + 1), level: kind },
        content: [{ type: "text", text }],
      })),
    },
  });
  editor.registerPlugin(chapterMarginPlugin());
  return editor;
}

const attrsAt = (editor: Editor) => {
  const out: Record<string, { n: string | null; active: boolean }> = {};
  const deco = CHAPTER_MARGIN_KEY.getState(editor.state)!;
  editor.state.doc.forEach((node, offset) => {
    if (node.type.name !== "heading") return;
    const spec = deco.find(offset, offset + node.nodeSize).filter((d) => d.from === offset).map((d) => (d as unknown as { type: { attrs: Record<string, string> } }).type.attrs);
    out[node.textContent] = { n: spec[0]?.["data-margin-number"] ?? null, active: spec[0] !== undefined && "data-chapter-active" in spec[0] };
  });
  return out;
};

describe("marginLabel", () => {
  it("pads a plain number to two digits and leaves other labels alone", () => {
    expect(marginLabel("1")).toBe("01");
    expect(marginLabel("12")).toBe("12");
    expect(marginLabel("A")).toBe("A");
  });
});

describe("marginChapters", () => {
  const doc = () => editorOf([[2, "Uvod"], ["p", "tekst"], [3, "Podjela"], ["p", "tekst"], [2, "Metoda"], ["p", "tekst"], [2, "Zaključak"]]).state.doc;
  it("numbers only the top-level chapters, in order, never the subchapters", () => {
    expect(marginChapters(doc(), 0).map((c) => c.label)).toEqual(["01", "02", "03"]);
  });
  it("marks the chapter holding the caret, and none above the first chapter", () => {
    const d = doc();
    const starts = marginChapters(d, 0).map((c) => c.pos);
    expect(marginChapters(d, starts[1]! + 2).map((c) => c.active)).toEqual([false, true, false]);
    // A subchapter belongs to its chapter: the caret in "Podjela" keeps chapter 01 active.
    let inSub = -1;
    d.descendants((node, pos) => { if (node.type.name === "heading" && node.textContent === "Podjela") inSub = pos + 1; });
    expect(inSub).toBeGreaterThan(starts[0]!);
    expect(inSub).toBeLessThan(starts[1]!);
    expect(marginChapters(d, inSub).map((c) => c.active)).toEqual([true, false, false]);
    expect(marginChapters(d, starts[2]! + 1).map((c) => c.active)).toEqual([false, false, true]);
  });
  it("marks none while the text starts with a paragraph and the caret is in it", () => {
    const d = editorOf([["p", "Uvodna rečenica"], [2, "Uvod"]]).state.doc;
    expect(marginChapters(d, 2).map((c) => c.active)).toEqual([false]);
  });
});

describe("chapterMarginPlugin", () => {
  it("decorates the headings and moves the emphasis with the caret", () => {
    const editor = editorOf([[2, "Uvod"], ["p", "tekst"], [2, "Metoda"], ["p", "tekst"]]);
    expect(attrsAt(editor)).toEqual({ Uvod: { n: "01", active: true }, Metoda: { n: "02", active: false } });
    const second = marginChapters(editor.state.doc, 0)[1]!.pos;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, second + 2)));
    expect(attrsAt(editor)).toEqual({ Uvod: { n: "01", active: false }, Metoda: { n: "02", active: true } });
  });
  it("renumbers when a chapter is removed, and does not touch the document", () => {
    const editor = editorOf([[2, "Uvod"], [2, "Metoda"], [2, "Zaključak"]]);
    const before = JSON.stringify(editor.getJSON());
    expect(Object.values(attrsAt(editor)).map((a) => a.n)).toEqual(["01", "02", "03"]);
    const mid = marginChapters(editor.state.doc, 0)[1]!;
    editor.view.dispatch(editor.state.tr.delete(mid.pos, mid.end));
    expect(Object.values(attrsAt(editor)).map((a) => a.n)).toEqual(["01", "02"]);
    expect(JSON.stringify(editor.getJSON())).not.toBe(before);
    expect(JSON.stringify(editor.getJSON())).not.toContain("margin");
  });
});

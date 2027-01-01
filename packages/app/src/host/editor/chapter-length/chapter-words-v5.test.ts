// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { chapterWords } from "../left/word-counts";

const wordsFor = (content: string | object): readonly number[] => {
  const editor = new Editor({ extensions: createEditorExtensionsV5(), content });
  try { return chapterWords(editor.state.doc); } finally { editor.destroy(); }
};

describe("words per chapter in a v5 work", () => {
  const head = "<h1>Uvod</h1><p>jedan dva</p>";
  it("counts every item of a numbered and a bulleted list", () => {
    expect(wordsFor(`${head}<ol><li><p>tri</p></li><li><p>četiri</p></li></ol><ul><li><p>pet</p></li><li><p>šest</p></li></ul>`)).toEqual([6]);
  });
  it("counts the words of every paragraph in a box", () => {
    const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
    const heading = { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Uvod" }] };
    expect(wordsFor({ type: "doc", content: [heading, p("jedan dva"), { type: "box", attrs: { kind: "remark" }, content: [p("tri"), p("četiri")] }] })).toEqual([4]);
  });
  it("counts a quote and keeps the chapters apart", () => {
    expect(wordsFor(`${head}<blockquote><p>tri četiri</p></blockquote><h1>Kraj</h1><p>pet</p>`)).toEqual([4, 1]);
  });
});

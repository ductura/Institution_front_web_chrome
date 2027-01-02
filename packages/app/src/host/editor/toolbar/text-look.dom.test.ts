// @vitest-environment jsdom
// ED-POB-113 and ED-POB-114.b: the commands behind the two windows of the toolbar.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { lastTextColor, setTextColor, setUnderline, textLookCan, textLookOffered } from "./text-look";

const editors: Editor[] = [];
const open = () => {
  const editor = new Editor({ extensions: createEditorExtensionsV5(""), content: "<p>Tekst</p>" });
  editors.push(editor);
  editor.commands.selectAll();
  return editor;
};
const names = (editor: Editor) => editor.state.doc.firstChild!.firstChild!.marks.map((mark) => mark.type.name);

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy());
  window.localStorage.clear();
});

describe("the line under the text and its color", () => {
  it("writes the plain line as `underline`, another one with its kind and color, and takes both off", () => {
    const editor = open();
    setUnderline(editor, { style: "wavy", color: "red" }, 5);
    expect(names(editor)).toEqual(["underlineStyle"]);
    setUnderline(editor, { style: "single", color: null }, 5);
    expect(names(editor)).toEqual(["underline"]);
    setUnderline(editor, { style: "double", color: null }, 5);
    setUnderline(editor, null, 5);
    expect(names(editor)).toEqual([]);
  });

  it("offers neither before v5 nor in a code block", () => {
    const editor = open();
    expect(textLookOffered(editor, "textColor", 4)).toBe(false);
    setTextColor(editor, "blue", 4);
    expect(names(editor)).toEqual([]);
    editor.commands.setContent("<pre><code>x</code></pre>");
    editor.commands.selectAll();
    expect(textLookCan(editor, "textColor")).toBe(false);
  });

  it("remembers the last text color picked, not its removal", () => {
    const editor = open();
    expect(lastTextColor()).toBe(null);
    setTextColor(editor, "green", 5);
    expect(names(editor)).toEqual(["textColor"]);
    setTextColor(editor, null, 5);
    expect(names(editor)).toEqual([]);
    expect(lastTextColor()).toBe("green");
    window.localStorage.setItem("ductura.editor.lastTextColor", "#000000");
    expect(lastTextColor()).toBe(null);
  });
});

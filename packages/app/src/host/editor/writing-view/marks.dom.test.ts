// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";
import { marksKey, writingMarks } from "./marks";

it("shows each ordinary or nonbreaking separator without changing the saved text or selection", () => {
  const text = "🍎  10\u202f000\u00a0kg\u2007A\u2009B\u2003C\tD";
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text }] },
      { type: "paragraph" },
    ] },
  });
  const marks = () => [...editor.view.dom.querySelectorAll("[data-writing-space]")]
    .map(node => [node.textContent, node.getAttribute("data-writing-space")]);
  try {
    editor.commands.setTextSelection({ from: 3, to: 8 });
    const selection = editor.state.selection;
    const saved = editor.getJSON();
    editor.registerPlugin(writingMarks());
    expect(marks()).toEqual([
      [" ", "space"], [" ", "space"], ["\u202f", "fixed"], ["\u00a0", "fixed"],
      ["\u2007", "fixed"], ["\u2009", "space"], ["\u2003", "space"], ["\t", "tab"],
    ]);
    expect(editor.view.dom.querySelectorAll("[data-writing-end]")).toHaveLength(2);
    expect(editor.view.dom.textContent).toBe(text);
    expect(editor.getJSON()).toEqual(saved);
    expect(editor.state.selection.eq(selection)).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText("\u202f", 3, 4));
    expect(marks().slice(0, 2)).toEqual([["\u202f", "fixed"], [" ", "space"]]);
    const changed = editor.getJSON();
    editor.unregisterPlugin(marksKey);
    expect(marks()).toEqual([]);
    expect(editor.view.dom.querySelector("[data-writing-end]")).toBeNull();
    expect(editor.getJSON()).toEqual(changed);
  } finally {
    editor.destroy();
  }
});

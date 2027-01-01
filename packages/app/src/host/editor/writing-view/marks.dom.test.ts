// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { DecorationSet } from "@tiptap/pm/view";
import { expect, it, vi } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";
import { marksKey, writingMarks } from "./marks";

function mount(text: string) {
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
  return { editor, marks };
}

it("shows each ordinary or nonbreaking separator without changing the saved text or selection", () => {
  const text = "🍎  10\u202f000\u00a0kg\u2007A\u2009B\u2003C\tD";
  const { editor, marks } = mount(text);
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

it("distinguishes discretionary hyphens and zero-width spaces without splitting joining characters", () => {
  const text = "👩\u200d💻co\u00adoperateภาษา\u200bไทยمی\u200cنویسمالعربية";
  const { editor, marks } = mount(text);
  try {
    editor.commands.setTextSelection({ from: 1, to: text.length + 1 });
    const selection = editor.state.selection;
    const saved = editor.getJSON();
    editor.registerPlugin(writingMarks());
    expect(marks()).toEqual([["\u00ad", "soft-hyphen"], ["\u200b", "zero-width"]]);
    expect(editor.state.selection.eq(selection)).toBe(true);
    expect(editor.view.dom.textContent).toBe(text);
    expect(editor.getJSON()).toEqual(saved);
    const at = text.indexOf("\u00ad") + 1;
    editor.view.dispatch(editor.state.tr.delete(at, at + 1));
    expect(marks()).toEqual([["\u200b", "zero-width"]]);
    editor.unregisterPlugin(marksKey);
    expect(marks()).toEqual([]);
    expect(editor.view.dom.textContent).toBe(text.replace("\u00ad", ""));
  } finally {
    editor.destroy();
  }
});

it("maps existing marks instead of removing an entire long paragraph for each keystroke", () => {
  const { editor } = mount("A B");
  try {
    editor.registerPlugin(writingMarks());
    // Exercise the state alone so DOM layout time does not affect the regression check.
    let state = editor.state.apply(editor.state.tr.insertText("a\u200b".repeat(2000), 2));
    const remove = vi.spyOn(DecorationSet.prototype, "remove");
    try {
      for (const [from, to, text] of [[2, 2, "x"], [3, 5, "🍎\u202f\t"], [5, 6, ""], [5, 6, "\u00ad"]] as const) {
        state = state.apply(state.tr.insertText(text, from, to));
        const rebuilt = state.reconfigure({ plugins: [] }).reconfigure({ plugins: [writingMarks()] });
        expect(marksKey.getState(state)!.find()).toEqual(marksKey.getState(rebuilt)!.find());
      }
      expect(remove).not.toHaveBeenCalled();
    } finally {
      remove.mockRestore();
    }
  } finally {
    editor.destroy();
  }
});

it("keeps one line break mark in its place while the end of the line is typed and deleted", () => {
  const editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      // With its ID already given: otherwise the first edit adds one and rebuilds every mark.
      { type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1" },
        content: [{ type: "text", text: "Prvi" }, { type: "hardBreak" }, { type: "text", text: "drugi" }] },
    ] },
  });
  const line = () => {
    const found = editor.view.dom.querySelectorAll('[data-writing-break="line"]');
    return [found.length, found[0]?.nextElementSibling?.nodeName];
  };
  try {
    editor.registerPlugin(writingMarks());
    editor.view.dispatch(editor.state.tr.insertText("X", 5));
    expect(line()).toEqual([1, "BR"]);
    editor.view.dispatch(editor.state.tr.delete(5, 6));
    expect(line()).toEqual([1, "BR"]);
    editor.view.dispatch(editor.state.tr.insertText("o", 4, 5));
    expect(line()).toEqual([1, "BR"]);
  } finally {
    editor.destroy();
  }
});

it("marks a line break and a page break, and forgets the mark of a removed one", () => {
  const editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Prvi" }, { type: "hardBreak" }, { type: "text", text: "drugi" }] },
      { type: "pageBreak" },
      { type: "paragraph" },
    ] },
  });
  const breaks = () => [...editor.view.dom.querySelectorAll("[data-writing-break]")].map((node) => node.getAttribute("data-writing-break"));
  try {
    const saved = editor.getJSON();
    editor.registerPlugin(writingMarks());
    expect(breaks()).toEqual(["line", "page"]);
    expect(editor.view.dom.textContent).toBe("Prvidrugi");
    expect(editor.getJSON()).toEqual(saved);
    editor.view.dispatch(editor.state.tr.delete(5, 6));
    expect(breaks()).toEqual(["page"]);
    editor.unregisterPlugin(marksKey);
    expect(breaks()).toEqual([]);
  } finally {
    editor.destroy();
  }
});

// @vitest-environment jsdom
// Tab in a list item never moves the focus out of the sheet, where what is typed next would be lost: without levels
// (v4) it does nothing, with them (v5) it moves the item. The same before the first letter of a paragraph. Every value is invented.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

let editor: Editor;
afterEach(() => editor?.destroy());

function open(version: 4 | 5, type: string) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type, content: [{ type: "text", text: "Ogledna stavka" }] }] },
  });
  editor.commands.setTextSelection(3);
}

/** Presses the key; true when the editor took it, so the browser does not move the focus. */
function taken(shiftKey = false): boolean {
  const event = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
  editor.view.dom.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("Tab in a list item", () => {
  it.each(["bulletItem", "orderedItem"])("v4: is taken in a %s and changes nothing, Shift+Tab leaves the sheet", (type) => {
    open(4, type);
    const before = editor.state.doc;
    expect(taken()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(taken(true)).toBe(false);
  });

  it.each(["bulletItem", "orderedItem"])("v5: still moves a %s one level", (type) => {
    open(5, type);
    expect(taken()).toBe(true);
    expect(editor.state.doc.firstChild!.attrs.level).toBe(1);
    expect(taken(true)).toBe(true);
    expect(editor.state.doc.firstChild!.attrs.level).toBeNull();
  });

  it.each(["bulletItem", "orderedItem"])("v5: moves a %s with the caret before its first letter, while the author writes", (type) => {
    open(5, type);
    editor.view.dom.dataset.manuscriptEntry = "writing";
    editor.commands.setTextSelection(1);
    expect(taken()).toBe(true);
    expect(editor.state.doc.firstChild!.attrs.level).toBe(1);
  });

  it.each([4, 5] as const)("v%i: is left to the browser in a paragraph", (version) => {
    open(version, "paragraph");
    expect(taken()).toBe(false);
  });
});

describe("Tab before the first letter of a paragraph", () => {
  it.each([4, 5] as const)("v%i: keeps an author who writes in the sheet, and lets a keyboard reader go on", (version) => {
    open(version, "paragraph");
    editor.commands.setTextSelection(1);
    editor.view.dom.dataset.manuscriptEntry = "keyboard";
    expect(taken()).toBe(false);
    editor.view.dom.dataset.manuscriptEntry = "writing";
    const before = editor.state.doc;
    expect(taken()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(taken(true)).toBe(false);
    editor.commands.setTextSelection(3);
    expect(taken()).toBe(false);
  });
});

// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { listenPageBreakKey } from "./page-break-key";

let editor: Editor;
let stop: () => void;
afterEach(() => { stop(); editor.destroy(); });

function open(type: string) {
  const run = vi.fn();
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      { type, content: [{ type: "text", text: "Ogledni tekst" }] },
      { type: "table", attrs: { rows: [["A", "B"]], header: false, stripes: false, landscape: false } },
    ] },
  });
  editor.commands.setTextSelection(3);
  stop = listenPageBreakKey(editor, run, false);
  return run;
}
const press = (on: Element, init: KeyboardEventInit) => on.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));

describe("Ctrl+Enter", () => {
  it("runs the page break from the text, and only with Ctrl alone", () => {
    const run = open("paragraph");
    press(editor.view.dom, { key: "Enter", ctrlKey: true, shiftKey: true });
    press(editor.view.dom, { key: "Enter", ctrlKey: true, altKey: true });
    expect(run).not.toHaveBeenCalled();
    press(editor.view.dom, { key: "Enter", ctrlKey: true });
    expect(run).toHaveBeenCalledTimes(1);
  });
  it("leaves the key to a code block and to a cell of a table", () => {
    const run = open("codeBlock");
    press(editor.view.dom, { key: "Enter", ctrlKey: true });
    press(editor.view.dom.querySelector("td")!, { key: "Enter", ctrlKey: true });
    expect(run).not.toHaveBeenCalled();
  });
});

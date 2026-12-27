// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { selectionShortcuts } from "./selection-shortcuts";

let editor: Editor;
afterEach(() => editor.destroy());

function setup() {
  const block = (text: string, level?: number) => ({
    type: level ? "heading" : "paragraph", attrs: level ? { level } : {}, content: [{ type: "text", text }],
  });
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      block("Uvod", 1), block("Prva rečenica. Druga rečenica."), block("Uzorak", 2), block("Posljednji odlomak."),
      block("Rasprava", 1), { type: "paragraph", content: [{ type: "text", text: "Izraz " }, { type: "inlineFormula", attrs: { tex: "x" } }] },
    ] },
  });
  const plugin = selectionShortcuts();
  editor.registerPlugin(plugin);
  const key = (name: string, init: KeyboardEventInit = {}) =>
    plugin.props.handleKeyDown!.call(plugin, editor.view, new KeyboardEvent("keydown", { key: name, shiftKey: true, ...init }));
  const click = (pos: number, init: MouseEventInit) =>
    plugin.props.handleClick!.call(plugin, editor.view, pos, new MouseEvent("click", init));
  const text = () => editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, " ");
  return { click, key, text };
}

it("selects the sentence at the click, not the caret, with either modifier", () => {
  const { click, text } = setup();
  expect(click(28, {})).toBe(false);
  expect(click(28, { metaKey: true })).toBe(true);
  expect(text()).toBe("Druga rečenica.");
  expect(click(9, { ctrlKey: true })).toBe(true);
  expect(text()).toBe("Prva rečenica.");
  editor.setEditable(false);
  expect(click(28, { ctrlKey: true })).toBe(false);
});

it("grows to sentence, paragraph, chapter with descendants, never into its sibling", () => {
  const { key, text } = setup();
  editor.commands.setTextSelection(27);
  const doc = editor.state.doc;
  const expand = new KeyboardEvent("keydown", {
    key: "ArrowUp", keyCode: 38, ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true,
  });
  editor.view.dom.dispatchEvent(expand);
  expect(expand.defaultPrevented).toBe(true);
  expect(text()).toBe("Druga rečenica.");
  expect(editor.state.selection.head).toBe(editor.state.selection.from);
  expect(key("ArrowDown", { metaKey: true })).toBe(true);
  expect(text()).toBe("Prva rečenica. Druga rečenica.");
  expect(key("ArrowDown", { ctrlKey: true })).toBe(true);
  expect(text()).toBe("Uvod Prva rečenica. Druga rečenica. Uzorak Posljednji odlomak.");
  expect(key("ArrowDown", { ctrlKey: true })).toBe(false);
  expect(editor.state.doc).toBe(doc);
});

it.each(["ArrowUp", "ArrowDown"])("widens a subsection to its parent with %s and stops before the next chapter", (arrow) => {
  const { key, text } = setup();
  const doc = editor.state.doc;
  const start = doc.resolve(0).posAtIndex(3) + 1;
  editor.commands.setTextSelection({ from: start, to: start + doc.child(3).content.size });
  const expand = () => key(arrow, { metaKey: true });
  expect(expand()).toBe(true);
  expect(text()).toBe("Uzorak Posljednji odlomak.");
  expect(expand()).toBe(true);
  expect(text()).toBe("Uvod Prva rečenica. Druga rečenica. Uzorak Posljednji odlomak.");
  const { from, to, head } = editor.state.selection;
  expect(head).toBe(arrow === "ArrowUp" ? from : to);
  expect(expand()).toBe(false);
  expect(editor.state.doc).toBe(doc);
});

it("leaves a blank sheet without headings alone", () => {
  const { key } = setup();
  editor.commands.clearContent();
  const before = editor.state.selection;
  expect(key("ArrowUp", { ctrlKey: true })).toBe(false);
  expect(editor.state.selection).toBe(before);
});

it("crosses the inline formula as a whole in either direction and leaves ordinary arrows alone", () => {
  const { key } = setup();
  const end = editor.state.doc.content.size - 1;
  editor.commands.setTextSelection(end);
  expect(key("ArrowLeft", { shiftKey: false })).toBe(false);
  expect(key("ArrowLeft", { isComposing: true })).toBe(false);
  expect(key("ArrowLeft")).toBe(true);
  expect(editor.state.selection).toMatchObject({ anchor: end, head: end - 1 });
  expect(key("ArrowLeft")).toBe(false);
  expect(key("ArrowRight")).toBe(true);
  expect(editor.state.selection.empty).toBe(true);
});

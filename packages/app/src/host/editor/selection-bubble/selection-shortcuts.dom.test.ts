// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { createTocStore } from "../../../../../editor-core/src/outline/index.ts";
import { onlyChapterPlugin, showOnlyChapter } from "../left/only-chapter";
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

it.each(["ArrowUp", "ArrowDown"])("stops %s at the isolated subsection until the whole work is shown", (arrow) => {
  const { text } = setup();
  editor.registerPlugin(onlyChapterPlugin());
  const subsection = createTocStore(editor).getSnapshot().entries[1]!;
  const start = editor.state.doc.resolve(0).posAtIndex(3) + 1;
  editor.commands.setTextSelection({ from: start, to: start + editor.state.doc.child(3).content.size });
  showOnlyChapter(editor, subsection.key);
  const doc = editor.state.doc;
  const expand = () => {
    const event = new KeyboardEvent("keydown", {
      key: arrow, keyCode: arrow === "ArrowUp" ? 38 : 40, ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true,
    });
    editor.view.dom.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  };
  expand();
  expect(text()).toBe("Uzorak Posljednji odlomak.");
  const visible = editor.state.selection;
  expand();
  expect(editor.state.selection.eq(visible)).toBe(true);
  expect(editor.state.doc).toBe(doc);
  expect(editor.can().undo()).toBe(false);
  showOnlyChapter(editor, null);
  expand();
  expect(text()).toBe("Uvod Prva rečenica. Druga rečenica. Uzorak Posljednji odlomak.");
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

it("keeps a selected final formula out of the hidden heading until the whole work is shown", () => {
  const { key } = setup();
  editor.registerPlugin(onlyChapterPlugin());
  const subsection = createTocStore(editor).getSnapshot().entries[1]!;
  const at = editor.state.doc.resolve(0).posAtIndex(4) - 1;
  const formula = editor.schema.nodes.inlineFormula!.create({ tex: "x" });
  editor.view.dispatch(editor.state.tr.insert(at, formula).setMeta("addToHistory", false));
  editor.commands.setNodeSelection(at);
  showOnlyChapter(editor, subsection.key);
  const { doc, selection } = editor.state;
  expect(key("ArrowRight")).toBe(true);
  expect(editor.state.selection.eq(selection)).toBe(true);
  expect(editor.state.doc).toBe(doc);
  expect(editor.can().undo()).toBe(false);

  showOnlyChapter(editor, null);
  expect(key("ArrowRight")).toBe(true);
  expect(editor.state.selection).toMatchObject({ anchor: at, head: at + 3 });
});

it.each(["ArrowLeft", "ArrowRight"])("stops Shift+%s at a hidden sibling but leaves ordinary arrows alone", (arrow) => {
  const { key } = setup();
  editor.registerPlugin(onlyChapterPlugin());
  const subsection = createTocStore(editor).getSnapshot().entries[1]!;
  const start = editor.state.doc.resolve(0).posAtIndex(2) + 1;
  const end = editor.state.doc.resolve(0).posAtIndex(4) - 1;
  const left = arrow === "ArrowLeft";
  editor.commands.setTextSelection(left ? start : end);
  showOnlyChapter(editor, subsection.key);
  const { doc, selection } = editor.state;
  expect(key(arrow, { shiftKey: false })).toBe(false);
  expect(key(arrow)).toBe(true);
  expect(editor.state.selection.eq(selection)).toBe(true);
  expect(key(left ? "ArrowRight" : "ArrowLeft")).toBe(false);
  expect(editor.state.doc).toBe(doc);
  expect(editor.can().undo()).toBe(false);
  showOnlyChapter(editor, null);
  expect(key(arrow)).toBe(false);
});

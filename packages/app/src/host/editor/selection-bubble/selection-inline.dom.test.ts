// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { afterEach, expect, it } from "vitest";
import { ArrowCollapse, createEditorExtensionsV4, V4_CORE_EXTENSIONS } from "@/editor";
import { selectionShortcuts } from "./selection-shortcuts";

// ProseMirror measures both sides of the caret to determine text direction.
Range.prototype.getClientRects ??= (() => []) as unknown as () => DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

let editor: Editor;
afterEach(() => { editor.view.dom.remove(); editor.destroy(); });

const footnote = { type: "footnote", attrs: { text: "Bilješka" } };
function open(twice = false) {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: [...createEditorExtensionsV4(), ArrowCollapse],
    content: { type: "doc", content: [{ type: "paragraph", content: [
      { type: "text", text: "Ač" }, footnote, ...(twice ? [footnote] : []),
      { type: "text", text: "👩‍💻B" },
    ] }] },
  });
  const shortcuts = selectionShortcuts();
  editor.registerPlugin(shortcuts);
  editor.commands.setNodeSelection(3);
  return shortcuts;
}

function press(key: "ArrowRight" | "ArrowLeft", shiftKey = true) {
  editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", {
    key, keyCode: key === "ArrowRight" ? 39 : 37, shiftKey, bubbles: true, cancelable: true,
  }));
}

it("extends an inline node selection in either direction and keeps a whole grapheme", () => {
  open();
  const doc = editor.state.doc;
  press("ArrowRight");
  expect(editor.state.selection).toBeInstanceOf(TextSelection);
  expect(editor.state.selection).toMatchObject({ anchor: 3, head: 4 + "👩‍💻".length });
  editor.commands.setNodeSelection(3);
  press("ArrowLeft");
  expect(editor.state.selection).toMatchObject({ anchor: 4, head: 2 });
  expect(editor.state.doc).toBe(doc);
});

it("retains the first atom when extending across another and shrinks back with Shift+Left", () => {
  open(true);
  press("ArrowRight");
  expect(editor.state.selection).toMatchObject({ anchor: 3, head: 5 });
  press("ArrowLeft");
  expect(editor.state.selection).toMatchObject({ anchor: 3, head: 4 });
});

it("leaves a plain arrow on an inline node to ProseMirror", () => {
  open();
  press("ArrowRight", false);
  expect(editor.state.selection).toMatchObject({ anchor: 4, head: 4 });
});

it("follows the paragraph direction when extending and shrinking across adjacent footnotes", () => {
  open(true);
  editor.view.dom.querySelector("p")!.style.direction = "rtl";
  press("ArrowLeft");
  expect(editor.state.selection).toMatchObject({ anchor: 3, head: 5 });
  press("ArrowRight");
  expect(editor.state.selection).toMatchObject({ anchor: 3, head: 4 });
});

it("does not take Escape, composition, modified arrows or read-only selections", () => {
  const shortcuts = open();
  const key = (init: KeyboardEventInit) => shortcuts.props.handleKeyDown!.call(shortcuts, editor.view,
    new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, ...init }));
  expect(key({ key: "Escape", shiftKey: false })).toBe(false);
  expect(key({ isComposing: true })).toBe(false);
  expect(key({ ctrlKey: true })).toBe(false);
  expect(key({ metaKey: true })).toBe(false);
  expect(key({ altKey: true })).toBe(false);
  editor.setEditable(false);
  expect(key({})).toBe(false);
  expect(editor.state.selection).toMatchObject({ anchor: 3, head: 4 });
});

it("keeps a selected footnote at document edges and extends across adjacent paragraphs", () => {
  open();
  editor.commands.setContent({ type: "doc", content: [
    { type: "paragraph", content: [footnote] },
    { type: "paragraph", content: [footnote] },
  ] });
  const doc = editor.state.doc;
  editor.commands.setNodeSelection(1);
  press("ArrowLeft");
  expect(editor.state.selection).toMatchObject({ anchor: 1, head: 2 });
  press("ArrowRight");
  expect(editor.state.selection).toMatchObject({ anchor: 1, head: 4 });
  press("ArrowRight");
  expect(editor.state.selection).toMatchObject({ anchor: 1, head: 5 });

  editor.commands.setNodeSelection(4);
  press("ArrowRight");
  expect(editor.state.selection).toMatchObject({ anchor: 4, head: 5 });
  press("ArrowLeft");
  expect(editor.state.selection).toMatchObject({ anchor: 5, head: 2 });
  press("ArrowLeft");
  expect(editor.state.selection).toMatchObject({ anchor: 5, head: 1 });
  expect(editor.state.doc).toBe(doc);
});

it("does not jump over a block formula when extending an inline selection", () => {
  open();
  editor.commands.setContent({ type: "doc", content: [
    { type: "paragraph", content: [footnote] },
    { type: "formula", attrs: { tex: "x" } },
    { type: "paragraph", content: [footnote] },
  ] });
  editor.commands.setNodeSelection(1);
  const selected = editor.state.selection;
  press("ArrowRight");
  expect(editor.state.selection).toBe(selected);
});

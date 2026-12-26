// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { alignmentOf, alignSelection, ParagraphLayout } from "./ParagraphLayout";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let editor: Editor;
const host = document.createElement("div");
function mount(version = 5, to?: number) {
  const block = (n: number) => ({
    type: "paragraph",
    attrs: { nodeId: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${n}`, align: n === 1 ? "right" : null, indent: n },
    content: [{ type: "text", text: "Tekst", marks: [{ type: "italic" }] }],
  });
  editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", content: [block(1), block(2), block(3)] } });
  editor.commands.setTextSelection({ from: 2, to: to ?? 2 });
  const onClose = vi.fn();
  root = createRoot(host);
  act(() => root.render(createElement(ParagraphLayout, { editor, onClose })));
  return onClose;
}
afterEach(() => { act(() => root.unmount()); editor.destroy(); });
const choose = (index: number, value: string) => act(() => {
  const select = host.querySelectorAll("select")[index]!;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
const apply = () => act(() => host.querySelector("button")!.click());

it("keeps older works free of v5 commands and says why", () => {
  mount(4);
  expect(host.querySelector("select")).toBeNull();
  expect(host.querySelector("[data-layout-older]")?.textContent).toContain("ne sprema poravnanje ni uvlaku");
  expect(editor.view.dom.querySelector("p[data-align]")).toBeNull();
});

it("says nothing about older works in a v5 work", () => {
  mount();
  expect(host.querySelector("[data-layout-older]")).toBeNull();
});

it("applies both fields in one undo step and omits defaults in the saved document", () => {
  const close = mount();
  const before = editor.getJSON();
  choose(0, "left");
  choose(1, "0");
  expect(editor.getJSON()).toEqual(before);
  apply();
  expect(close).toHaveBeenCalledOnce();
  expect(editor.view.dom.querySelector("p")?.getAttribute("data-align")).toBe("left");
  const read = tiptapToCanonicalV5(editor.getJSON());
  expect(read.ok).toBe(true);
  if (!read.ok) throw new Error("invalid document");
  expect(read.doc.nodes[0]).toEqual({ type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    children: [{ type: "text", text: "Tekst", marks: ["italic"] }] });
  expect(editor.commands.undo()).toBe(true);
  expect(editor.getJSON()).toEqual(before);
});

it("keeps mixed indents and excludes the paragraph starting at the selection end", () => {
  mount(5, 15);
  expect(Array.from(host.querySelectorAll("select"), (s) => s.value)).toEqual(["", ""]);
  const selection = editor.state.selection;
  choose(0, "justify");
  apply();
  expect(editor.state.selection.eq(selection)).toBe(true);
  expect(editor.getJSON().content!.map((n) => [n.attrs!.align, n.attrs!.indent])).toEqual([
    ["justify", 1], ["justify", 2], [null, 3],
  ]);
});

it.each(["selection", "content", "locked"])("rejects a stale change after %s", (cause) => {
  const close = mount();
  choose(1, "4");
  if (cause === "selection") editor.commands.setTextSelection(8);
  if (cause === "content") editor.commands.insertContent("a");
  if (cause === "locked") editor.setEditable(false);
  const before = editor.getJSON();
  apply();
  expect(close).not.toHaveBeenCalled();
  expect(editor.getJSON()).toEqual(before);
  expect(host.querySelector("[role=alert]")).not.toBeNull();
});

it("aligns every selected paragraph from the toolbar in one undo step and leaves older works alone", () => {
  mount(5, 10);
  const before = editor.getJSON();
  expect(alignmentOf(editor)).toBe("");
  expect(alignSelection(editor, "justify")).toBe(true);
  expect(alignmentOf(editor)).toBe("justify");
  editor.commands.undo();
  expect(editor.getJSON()).toEqual(before);
  editor.setEditable(false);
  expect(alignSelection(editor, "center")).toBe(false);
  act(() => root.unmount()); editor.destroy();
  mount(4);
  expect(alignmentOf(editor)).toBeNull();
  expect(alignSelection(editor, "center")).toBe(false);
});

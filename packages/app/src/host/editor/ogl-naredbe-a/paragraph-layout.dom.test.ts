// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import {
  createEditorExtensions, createEditorExtensionsV2, createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5,
} from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { alignmentOf, alignSelection, ParagraphLayout } from "./ParagraphLayout";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let editor: Editor;
const host = document.createElement("div");
const extensions = {
  1: createEditorExtensions, 2: createEditorExtensionsV2, 3: createEditorExtensionsV3,
  4: createEditorExtensionsV4, 5: createEditorExtensionsV5,
};
function mount(version: keyof typeof extensions = 5, to?: number) {
  const block = (n: number) => ({
    type: "paragraph",
    attrs: { nodeId: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${n}`, align: n === 1 ? "right" : null, indent: n },
    content: [{ type: "text", text: "Tekst", marks: [{ type: "italic" }] }],
  });
  editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: version >= 4 ? V4_CORE_EXTENSIONS : true,
    extensions: extensions[version](),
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

it.each([1, 2, 3, 4] as const)("explains missing strike and paragraph tools in a v%i work", (version) => {
  mount(version);
  expect(editor.schema.marks.strike).toBeUndefined();
  expect(host.querySelector("select")).toBeNull();
  const note = host.querySelector<HTMLElement>("[data-layout-older]");
  expect(note?.hidden).toBe(false);
  expect(note?.textContent).toContain("ne sprema precrtavanje teksta, poravnanje ni uvlaku odlomaka");
  expect(editor.view.dom.querySelector("p[data-align]")).toBeNull();
});

it("says nothing about older works in a v5 work", () => {
  mount();
  expect(editor.schema.marks.strike).toBeDefined();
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
  expect(Array.from(host.querySelectorAll("select"), (s) => s.value)).toEqual(["", "", "none"]);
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

it("shows what a paragraph takes from its style and writes left or no indent only over it (§2.24)", () => {
  const STYLE = "77777777-7777-4777-8777-000000000001";
  mount();
  act(() => root.unmount());
  editor.view.dispatch(editor.state.tr
    .setDocAttribute("paragraphStyles", [{ id: STYLE, name: "Istaknuto", align: "center", indent: 2 }])
    .setNodeMarkup(0, undefined, { ...editor.state.doc.child(0).attrs, align: null, indent: null, style: STYLE }));
  expect(alignmentOf(editor)).toBe("center");
  root = createRoot(host);
  act(() => root.render(createElement(ParagraphLayout, { editor, onClose: vi.fn() })));
  expect(Array.from(host.querySelectorAll("select"), (s) => s.value)).toEqual(["center", "2", "none"]);
  choose(1, "0");
  apply();
  expect(editor.state.doc.child(0).attrs).toMatchObject({ align: null, indent: 0, style: STYLE });
  alignSelection(editor, "left");
  expect(editor.state.doc.child(0).attrs).toMatchObject({ align: "left", indent: 0 });
  alignSelection(editor, "center");
  expect(editor.state.doc.child(0).attrs).toMatchObject({ align: "center" });
});

it("writes a term and its description, keeps them when saved and takes them away (ED-POB-120)", () => {
  mount(5);
  choose(2, "term");
  apply();
  const first = () => editor.state.doc.child(0);
  expect(first().attrs.definition).toBe("term");
  expect(editor.view.dom.querySelector('p[data-definition="term"]')?.getAttribute("style")).toContain("font-weight: 700");
  const saved = tiptapToCanonicalV5(editor.getJSON());
  expect(saved.ok && (saved.doc.nodes[0] as { definition?: string }).definition).toBe("term");
  editor.commands.setTextSelection(first().nodeSize - 1);
  // A real key press: `keyboardShortcut` replays the captured steps and maps the later ones twice.
  const enter = () => editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  const kind = () => editor.state.selection.$from.parent.attrs.definition;
  enter();
  expect(kind()).toBe("description");
  editor.commands.insertContent("Opis");
  enter();
  expect(kind()).toBe("term");
  enter();
  expect(kind()).toBeNull();
});

it("ED-POB-119: sets the page break flags in one undo step and writes only what differs from the default", () => {
  mount(5, 10);
  const boxes = [...host.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
  // keepTogether, keepWithNext, pageBreakBefore, widowControl: only the last one is on unless said otherwise.
  expect(boxes.map((box) => box.checked)).toEqual([false, false, false, true]);
  act(() => { boxes[1]!.click(); });
  act(() => { boxes[3]!.click(); });
  apply();
  const layouts = () => (editor.getJSON().content ?? []).map((node) => node.attrs?.layout ?? null);
  expect(layouts()[0]).toEqual({ keepWithNext: true, widowControl: false });
  expect(layouts()[2]).toBeNull();
  editor.commands.undo();
  expect(layouts()[0]).toBeNull();
});

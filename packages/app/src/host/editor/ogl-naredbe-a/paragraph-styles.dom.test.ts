// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { ParagraphStyles } from "./ParagraphStyles";
import { StyleDialog } from "./SampleADialogs";

// §2.24 (ED-POB-117): the student's own styles in "Stil odlomka". Synthetic data only.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
let root: Root;
let editor: Editor;
const host = document.body.appendChild(document.createElement("div"));
const onClose = vi.fn();
function mount() {
  const paragraph = (n: number) => ({
    type: "paragraph",
    attrs: { nodeId: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${n}`, align: n === 1 ? "center" : null },
    content: [{ type: "text", text: "Tekst", ...(n === 1 && { marks: [{ type: "bold" }] }) }],
  });
  editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV5(), content: { type: "doc", content: [paragraph(1), paragraph(2)] } });
  editor.commands.setTextSelection(2);
  root = createRoot(host);
  render();
}
const render = () => act(() => root.render(createElement(ParagraphStyles, { key: editor.state.selection.from, editor, onClose })));
afterEach(() => { act(() => root.unmount()); editor.destroy(); onClose.mockClear(); });

const button = (label: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!;
const click = (label: string) => act(() => button(label).click());
const type = (value: string) => act(() => {
  const input = host.querySelector("input")!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
// Read from the editor's document: the canonical projection is covered in src/components, outside this vm project.
const list = () => editor.state.doc.attrs.paragraphStyles as { id: string }[] | null;
const paragraph = (n: number) => editor.state.doc.child(n);

it("saves the paragraph as a style, gives it to another and changes both", () => {
  mount();
  type("  Istaknuto ");
  click("Spremi kao stil");
  const [style] = list()!;
  expect(style).toMatchObject({ name: "Istaknuto", align: "center", marks: ["bold"] });
  // The first paragraph now takes both from the style.
  expect(paragraph(0).attrs).toMatchObject({ style: style!.id, align: null });
  expect(paragraph(0).firstChild!.marks).toEqual([]);

  editor.commands.setTextSelection(9);
  render();
  click("Primijeni stil Istaknuto");
  expect(onClose).toHaveBeenCalledOnce();
  expect(paragraph(1).attrs.style).toBe(style!.id);

  editor.commands.setNodeSelection(0);
  editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...editor.state.doc.child(0).attrs, align: "right" }));
  editor.commands.setTextSelection(2);
  render();
  click("Uskladi stil Istaknuto s odlomkom");
  expect(list()).toMatchObject([{ id: style!.id, align: "right" }]);
  expect(editor.view.dom.querySelectorAll("p")[1]!.getAttribute("data-styled-align")).toBe("right");
});

it("says why a name is refused, takes a style off and removes it", () => {
  mount();
  type("Istaknuto");
  click("Spremi kao stil");
  type("istaknuto");
  click("Spremi kao stil");
  expect(host.querySelector("[role=alert]")?.textContent).toContain("Taj naziv ne može");
  click("Bez stila");
  expect(paragraph(0).attrs.style).toBeNull();
  render();
  click("Ukloni stil Istaknuto");
  expect(list()).toBeNull();
  expect(host.textContent).toContain("Oblikuj odlomak");
});

it("keeps \"Poravnanje i uvlaka\" working after the dialog itself saved a style", () => {
  mount();
  act(() => root.render(createElement(StyleDialog, { editor, onClose })));
  type("Istaknuto");
  click("Spremi kao stil");
  const alignment = host.ownerDocument.querySelector<HTMLSelectElement>(`section[aria-label="Poravnanje i uvlaka odlomaka"] select`)!;
  act(() => {
    alignment.value = "right";
    alignment.dispatchEvent(new Event("change", { bubbles: true }));
  });
  act(() => [...alignment.closest("section")!.querySelectorAll("button")].find((button) => button.textContent === "Primijeni")!.click());
  expect(paragraph(0).attrs.align).toBe("right");
  expect(onClose).toHaveBeenCalledOnce();
});

it("offers no style to copy or give outside a paragraph", () => {
  mount();
  type("Istaknuto");
  click("Spremi kao stil");
  editor.commands.setTextSelection(2);
  editor.commands.setNode("heading", { level: 1 });
  act(() => root.render(createElement(ParagraphStyles, { key: "heading", editor, onClose })));
  expect(host.querySelector("input")).toBeNull();
  expect(button("Uskladi stil Istaknuto s odlomkom")).toBeUndefined();
  expect(button("Primijeni stil Istaknuto").disabled).toBe(true);
  expect(button("Ukloni stil Istaknuto")).toBeDefined();
});

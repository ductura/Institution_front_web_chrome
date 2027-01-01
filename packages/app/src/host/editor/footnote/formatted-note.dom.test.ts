// @vitest-environment jsdom
// ED-POB-38: a footnote with formatted text or a citation opens to be read. The copied dialog's field holds plain text
// only and never opens over it; the host's formatted field writes both. Invented text only.
import { Editor } from "@tiptap/core";
import { NodeSelection, Plugin } from "@tiptap/pm/state";
import { act, createElement, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { FootnoteDialog } from "../../../../../../src/components/editor/footnotes/FootnoteDialog.tsx";
import { footnoteMessages as copied } from "../../../../../../src/components/editor/footnotes/messages.hr";
import { useV3EditorDialogs } from "../../../../../../src/components/editor/footnotes/useV3EditorDialogs.tsx";
import { previewAt } from "../marks/MarkPreview";
import { FootnoteDialogHost } from "./FootnoteHost";
import { footnoteHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
// jsdom has no layout; ProseMirror asks for it when it scrolls to the selection.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();
(Text.prototype as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => ({ top: 0, bottom: 0, left: 0, right: 0 });
(Text.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = () => [{ top: 0, bottom: 0, left: 0, right: 0 }];

const SOURCE = { id: "00000000-0000-4000-8000-000000000901", type: "book", authors: [{ kind: "person", family: "Prva", given: "Ana" }], year: 2019, title: "Ogledna knjiga", place: "Zagreb", publisher: "Naklada Proba" };
const plain = (text: string) => ({ type: "text", text, marks: [] });
const CONTENT = [plain("Usporedi "), { type: "citation", sourceId: SOURCE.id }, plain(" i "), { type: "text", text: "opis", marks: ["bold", { type: "link", href: "https://primjer.invalid/opis" }] }];
const NOTE = { text: "Usporedi  i opis", content: CONTENT };

let editor: Editor | null = null;
let root: Root | null = null;
afterEach(async () => { await act(async () => root?.unmount()); editor?.destroy(); document.body.innerHTML = ""; root = null; });

async function open(Dialog: ComponentType<never>, attrs: object = NOTE) {
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({
    element, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", attrs: { sources: [SOURCE] }, content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Tekst" }, { type: "footnote", attrs }] }] },
  });
  const Harness = () => createElement("div", null, useV3EditorDialogs(editor, 4, Dialog as never).dialog);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  const render = () => act(async () => { root!.render(createElement(Harness)); });
  await render();
  return render;
}
const mark = () => editor!.view.dom.querySelector<HTMLElement>("[data-footnote]")!;
const enter = () => act(async () => {
  editor!.view.dispatch(editor!.state.tr.setSelection(NodeSelection.create(editor!.state.doc, 6)));
  editor!.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
});
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);

// The host's dialog writes a version 4 note in a formatted field, the copied one in a text area.
const textarea = () => document.querySelector("textarea");
const rich = () => document.querySelector<HTMLElement & { editor?: Editor }>('[role="textbox"][data-work-text]');
const field = () => textarea() ?? rich();
const value = () => textarea()?.value ?? rich()?.textContent ?? undefined;
const writeDraft = async (next: string) => {
  await act(async () => {
    const area = textarea();
    if (area) {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, next);
      area.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      const { view } = rich()!.editor!;
      view.dispatch(view.state.tr.insertText(next, 1, view.state.doc.content.size - 1));
    }
  });
};

describe.each([["copied", FootnoteDialog], ["host", FootnoteDialogHost]])("the %s footnote dialog", (_name, Dialog) => {
  it("opens a formatted note by keyboard to be read or taken out, not written over", async () => {
    await open(Dialog as never);
    const before = JSON.stringify(editor!.getJSON());
    await enter();
    expect(document.body.textContent).toContain("Usporedi [Prva 2019] i opis");
    if (_name === "copied") expect(document.body.textContent).toContain(copied.formatted);
    expect([...document.querySelectorAll("strong")].some((b) => b.textContent === "opis")).toBe(true);
    expect(document.querySelector<HTMLAnchorElement>('a[href="https://primjer.invalid/opis"]')!.rel).toContain("noopener");
    expect([button(t.edit) !== undefined, field()]).toEqual([_name === "host", null]);
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
    await act(async () => { button(t.remove)!.click(); });
    expect(JSON.stringify(editor!.getJSON())).not.toContain("footnote");
    editor!.commands.undo();
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
  });

  it("does not open the field on a double click either", async () => {
    await open(Dialog as never);
    await act(async () => { mark().dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, detail: 2 })); });
    expect(field()).toBeNull();
  });

  it.each(["Nacrt", ""])("keeps the draft %j and refuses to change a replacement note", async (draft) => {
    const render = await open(Dialog as never, { text: "Prva" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await writeDraft(draft);
    await act(async () => { editor!.view.dispatch(editor!.state.tr.setNodeMarkup(6, null, NOTE)); });
    const before = editor!.getJSON();
    await render();
    expect(value()).toBe(draft);
    await act(async () => { button(draft ? t.save : t.remove)!.click(); });
    expect(value()).toBe(draft);
    expect(document.body.textContent).toContain(t.unavailable);
    expect(editor!.getJSON()).toEqual(before);
    expect(editor!.state.doc.nodeAt(6)?.attrs.content).toEqual(CONTENT);
  });

  it("never carries an old draft into another note opened at the same position", async () => {
    const render = await open(Dialog as never, { text: "Prva" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await writeDraft("Nacrt");
    await act(async () => { editor!.view.dispatch(editor!.state.tr.setNodeMarkup(6, null, { text: "Druga" })); });
    await render();
    expect(value()).toBe("Nacrt");
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    expect(value()).toBe("Druga");
  });

  it("keeps a rejected draft available for a retry", async () => {
    const render = await open(Dialog as never, { text: "Prva" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await writeDraft("Nacrt");
    let reject = true;
    editor!.registerPlugin(new Plugin({ filterTransaction: tr => !reject || !tr.docChanged }));
    await render();
    await act(async () => { button(t.save)!.click(); });
    expect(editor!.state.doc.nodeAt(6)?.attrs.text).toBe("Prva");
    expect(value()).toBe("Nacrt");
    reject = false;
    await act(async () => { button(t.save)!.click(); });
    expect(editor!.state.doc.nodeAt(6)?.attrs.text).toBe("Nacrt");
    expect(field()).toBeNull();
  });

  it("opens a read-only note without edit or removal controls", async () => {
    await open(Dialog as never, { text: "Prva" });
    editor!.setEditable(false);
    await enter();
    expect(button(t.edit)).toBeUndefined();
    expect(button(t.remove)).toBeUndefined();
    expect(field()).toBeNull();
  });

  it("still edits a plain note", async () => {
    await open(Dialog as never, { text: "Obična bilješka." });
    await enter();
    expect(document.body.textContent).not.toContain(t.formatted);
    await act(async () => { button(t.edit)!.click(); });
    expect(value()).toBe("Obična bilješka.");
  });
});

const insert = (attrs?: object) => act(async () => { button(attrs ? t.insert : t.save)!.click(); });
const marked = { text: "Vidi opis", content: [plain("Vidi "), { type: "text", text: "opis", marks: ["italic"] }] };

describe("the formatted field", () => {
  it("writes over a formatted note without losing its marks", async () => {
    await open(FootnoteDialogHost as never, marked);
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    expect(rich()!.querySelector("em")!.textContent).toBe("opis");
    await act(async () => { const { view } = rich()!.editor!; view.dispatch(view.state.tr.insertText("Usporedi", 1, 5)); });
    await insert();
    expect(editor!.state.doc.nodeAt(6)!.attrs).toMatchObject({ text: "Usporedi opis", content: [plain("Usporedi "), marked.content[1]] });
  });

  it.each([
    [t.bold, ["bold"]],
    [t.italic, ["italic"]],
  ])("marks the selection with %s and saves it", async (label, marks) => {
    await open(FootnoteDialogHost as never, { text: "opis" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await act(async () => { rich()!.editor!.commands.selectAll(); });
    await act(async () => { button(label)!.click(); });
    expect(button(label)!.getAttribute("aria-pressed")).toBe("true");
    await insert();
    expect(editor!.state.doc.nodeAt(6)!.attrs.content).toEqual([{ type: "text", text: "opis", marks }]);
  });

  it("links the selection and takes the link away again, leaving a plain note", async () => {
    await open(FootnoteDialogHost as never, { text: "opis" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await act(async () => { rich()!.editor!.commands.selectAll(); });
    await act(async () => { button(t.link)!.click(); });
    const address = document.querySelector<HTMLInputElement>(`input[aria-label="${t.linkAddress}"]`)!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(address, "primjer.invalid/a");
      address.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { button(t.linkAdd)!.click(); });
    expect(rich()!.querySelector("a")!.getAttribute("href")).toBe("https://primjer.invalid/a");
    await act(async () => { rich()!.editor!.commands.selectAll(); });
    await act(async () => { button(t.link)!.click(); });
    await act(async () => { button(t.linkRemove)!.click(); });
    expect(rich()!.querySelector("a")).toBeNull();
    await insert();
    expect(editor!.state.doc.nodeAt(6)!.attrs).toMatchObject({ text: "opis", content: null });
  });

  it("offers no superscript, subscript, strikethrough or line break", async () => {
    await open(FootnoteDialogHost as never, { text: "opis" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    const bar = document.querySelector(`[role="toolbar"][aria-label="${t.formattingBar}"]`)!;
    expect([...bar.querySelectorAll("button")].map((b) => b.textContent)).toEqual([t.italic, t.bold, t.link, t.citation]);
    await act(async () => { rich()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true })); });
    expect(rich()!.querySelector("br:not(.ProseMirror-trailingBreak)")).toBeNull();
    expect(rich()!.querySelectorAll("p")).toHaveLength(1);
  });
});

const choose = async (label: string, next: string) => act(async () => {
  const control = document.querySelector<HTMLInputElement | HTMLSelectElement>(`[aria-label="${label}"]`)!;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")!.set!.call(control, next);
  control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});

describe("a citation in the formatted field", () => {
  it("is kept with the words around it when a note is edited", async () => {
    await open(FootnoteDialogHost as never);
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    expect(rich()!.querySelector('[data-atom="citation"]')!.textContent).toBe("[Prva 2019]");
    await act(async () => { const { view } = rich()!.editor!; view.dispatch(view.state.tr.insertText("Vidi", 1, 9)); });
    await insert();
    expect(editor!.state.doc.nodeAt(6)!.attrs.content).toEqual([plain("Vidi "), CONTENT[1], CONTENT[2], CONTENT[3]]);
  });

  it("is written from the list of sources, beside the words and with its page", async () => {
    await open(FootnoteDialogHost as never, { text: "Vidi" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await act(async () => { rich()!.editor!.commands.selectAll(); });
    await act(async () => { button(t.citation)!.click(); });
    expect(button(t.citationAdd)!.disabled).toBe(true);
    await choose(t.source, SOURCE.id);
    await choose(t.page, "31");
    await act(async () => { button(t.citationAdd)!.click(); });
    expect(rich()!.textContent).toBe("Vidi[Prva 2019, 31]");
    await insert();
    expect(editor!.state.doc.nodeAt(6)!.attrs).toMatchObject({ text: "Vidi", content: [plain("Vidi"), { type: "citation", sourceId: SOURCE.id, locator: "31" }] });
  });

  it("is not saved without words, and the field says why", async () => {
    await open(FootnoteDialogHost as never, { text: "Vidi" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await act(async () => { button(t.citation)!.click(); });
    await choose(t.source, SOURCE.id);
    await act(async () => { button(t.citationAdd)!.click(); });
    await act(async () => { const { view } = rich()!.editor!; view.dispatch(view.state.tr.delete(1, 5)); });
    expect(rich()!.textContent).toBe("[Prva 2019]");
    expect(document.body.textContent).toContain(t.citationAlone);
    expect(button(t.save)!.disabled).toBe(true);
  });
});

it("refuses a write over the content even when a dialog asks for one", async () => {
  let save: ((text: string) => boolean) | undefined;
  await open(((props: { onSave?: (text: string) => boolean }) => { save = props.onSave; return null; }) as never);
  await enter();
  const before = JSON.stringify(editor!.getJSON());
  expect(save!("Drugi tekst")).toBe(false);
  expect(JSON.stringify(editor!.getJSON())).toBe(before);
});

it("says the citation in the hover preview", async () => {
  await open(FootnoteDialogHost as never);
  expect(previewAt(editor!.state.doc, 6)!.text).toBe("Usporedi [Prva 2019] i opis");
});

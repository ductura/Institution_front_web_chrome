// @vitest-environment jsdom
// ED-POB-38: a footnote with formatted text or a citation opens to be read or taken out; its field, which holds plain
// text only, never opens over it. Invented text only.
import { Editor } from "@tiptap/core";
import { NodeSelection, Plugin } from "@tiptap/pm/state";
import { act, createElement, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { FootnoteDialog } from "../../../../../../src/components/editor/footnotes/FootnoteDialog.tsx";
import { useV3EditorDialogs } from "../../../../../../src/components/editor/footnotes/useV3EditorDialogs.tsx";
import { previewAt } from "../marks/MarkPreview";
import { FootnoteDialogHost } from "./FootnoteHost";
import { footnoteHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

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

const writeDraft = async (value: string) => {
  const field = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe.each([["copied", FootnoteDialog], ["host", FootnoteDialogHost]])("the %s footnote dialog", (_name, Dialog) => {
  it("opens a formatted note by keyboard to be read or taken out, not written over", async () => {
    await open(Dialog as never);
    const before = JSON.stringify(editor!.getJSON());
    await enter();
    expect(document.body.textContent).toContain("Usporedi [Prva 2019] i opis");
    expect(document.body.textContent).toContain(t.formatted);
    expect([...document.querySelectorAll("strong")].some((b) => b.textContent === "opis")).toBe(true);
    expect(document.querySelector<HTMLAnchorElement>('a[href="https://primjer.invalid/opis"]')!.rel).toContain("noopener");
    expect([button(t.edit), document.querySelector("textarea")]).toEqual([undefined, null]);
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
    await act(async () => { button(t.remove)!.click(); });
    expect(JSON.stringify(editor!.getJSON())).not.toContain("footnote");
    editor!.commands.undo();
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
  });

  it("does not open the field on a double click either", async () => {
    await open(Dialog as never);
    await act(async () => { mark().dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, detail: 2 })); });
    expect(document.querySelector("textarea")).toBeNull();
  });

  it.each(["Nacrt", ""])("keeps the draft %j and refuses to change a replacement note", async (draft) => {
    const render = await open(Dialog as never, { text: "Prva" });
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    await writeDraft(draft);
    await act(async () => { editor!.view.dispatch(editor!.state.tr.setNodeMarkup(6, null, NOTE)); });
    const before = editor!.getJSON();
    await render();
    expect(document.querySelector("textarea")?.value).toBe(draft);
    await act(async () => { button(draft ? t.save : t.remove)!.click(); });
    expect(document.querySelector("textarea")?.value).toBe(draft);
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
    expect(document.querySelector("textarea")?.value).toBe("Nacrt");
    await enter();
    await act(async () => { button(t.edit)!.click(); });
    expect(document.querySelector("textarea")?.value).toBe("Druga");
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
    expect(document.querySelector("textarea")?.value).toBe("Nacrt");
    reject = false;
    await act(async () => { button(t.save)!.click(); });
    expect(editor!.state.doc.nodeAt(6)?.attrs.text).toBe("Nacrt");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("opens a read-only note without edit or removal controls", async () => {
    await open(Dialog as never, { text: "Prva" });
    editor!.setEditable(false);
    await enter();
    expect(button(t.edit)).toBeUndefined();
    expect(button(t.remove)).toBeUndefined();
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("still edits a plain note", async () => {
    await open(Dialog as never, { text: "Obična bilješka." });
    await enter();
    expect(document.body.textContent).not.toContain(t.formatted);
    await act(async () => { button(t.edit)!.click(); });
    expect(document.querySelector("textarea")!.value).toBe("Obična bilješka.");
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

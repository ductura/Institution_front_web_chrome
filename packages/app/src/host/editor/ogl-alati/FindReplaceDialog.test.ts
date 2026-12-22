// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FindReplaceDialog, SHOWN_HITS } from "../../../../../../src/components/editor/find-replace/FindReplaceDialog";
import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

let editor: Editor | null = null;
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => { editor?.destroy(); editor = null; document.body.innerHTML = ""; });

const para = (text: string): JSONContent => ({ type: "paragraph", content: [{ type: "text", text }] });
const open = (...texts: string[]) => {
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: texts.map(para) } });
  const onClose = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  act(() => { createRoot(host).render(createElement(FindReplaceDialog, { editor: editor!, open: true, onClose })); });
  return onClose;
};
const type = (input: HTMLInputElement, value: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
};
const query = () => document.querySelector<HTMLInputElement>('input[type="search"]')!;
const replacement = () => document.querySelectorAll<HTMLInputElement>('input[type="text"]')[0]!;
const hits = () => [...document.querySelectorAll("dialog [data-find-replace] [aria-label] > div")];
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;

describe("Traži i zamijeni dialog", () => {
  it("is the sample's dialog: heading, close X, fields in order", () => {
    open("pas");
    expect(document.querySelector("dialog h2")?.textContent).toBe("Traži i zamijeni");
    expect(document.querySelector('dialog header button[aria-label="Zatvori"] svg[aria-hidden="true"]')).not.toBeNull();
    expect([...document.querySelectorAll("dialog label.field > span, dialog [class*=field] > span")].map((s) => s.textContent).slice(0, 2)).toEqual(["Pronađi", "Zamijeni s"]);
  });
  it("lists the hits as 'Pronađeno N' and jumps to a hit on click, closing the dialog", () => {
    const onClose = open("pas i pas", "treći pas");
    type(query(), "pas");
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 3");
    expect(hits()).toHaveLength(3);
    act(() => { (hits()[2]!.querySelector("button") as HTMLButtonElement).click(); });
    expect(onClose).toHaveBeenCalled();
    expect(editor!.state.selection.from).toBeGreaterThan(10);
  });
  it("replaces one hit and then all", () => {
    open("pas i pas i pas");
    type(query(), "pas");
    type(replacement(), "mačka");
    act(() => { (hits()[0]!.querySelectorAll("button")[1] as HTMLButtonElement).click(); });
    expect(editor!.state.doc.textContent).toBe("mačka i pas i pas");
    act(() => { button("Zamijeni sve").click(); });
    expect(editor!.state.doc.textContent).toBe("mačka i mačka i mačka");
  });
  it("matches whole words only when asked", () => {
    open("pas pasta pas");
    type(query(), "pas");
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 3");
    const whole = [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((c) => c.closest("label")?.textContent === "Cijela riječ")!;
    act(() => { whole.click(); });
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 2");
  });
  it("finds and replaces words written without their marks only when asked (ED-POB-05)", () => {
    open("kuća i kuca");
    type(query(), "kuca");
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 1");
    const loose = [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((c) => c.closest("label")?.textContent?.startsWith("Zanemari kvačice"))!;
    act(() => { loose.click(); });
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 2");
    type(replacement(), "kuća");
    act(() => { button("Zamijeni sve").click(); });
    expect(editor!.state.doc.textContent).toBe("kuća i kuća");
  });
  it("shows at most 50 hits but counts all of them", () => {
    open(Array.from({ length: 70 }, () => "pas").join(" "));
    type(query(), "pas");
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 70");
    expect(hits()).toHaveLength(SHOWN_HITS);
  });
  it("says so when there is nothing", () => {
    open("pas");
    type(query(), "mačka");
    expect(document.body.textContent).toContain("Nema podudaranja.");
  });
});

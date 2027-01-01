// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FindReplaceDialog, SHOWN_HITS } from "../../../../../../src/components/editor/find-replace/FindReplaceDialog";
import { canGoBack } from "../../../../../../src/components/editor/crossref/jump-trail";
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
const open = (...texts: string[]) => openDoc(texts.map(para));
const openDoc = (content: JSONContent[]) => {
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content } });
  const onClose = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  act(() => { createRoot(host).render(createElement(FindReplaceDialog, { editor: editor!, open: true, onClose })); });
  return onClose;
};
const type = (input: HTMLInputElement, value: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
};
const choose = (select: HTMLSelectElement, value: string) => act(() => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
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
  it("ED-POB-06: says the outcome of a replacement in a region that was there before it, every time", () => {
    open("pas i pas i pas");
    const region = document.querySelector('[data-replace-outcome][role="status"]')!;
    expect(region.textContent).toBe("");
    type(query(), "pas");
    type(replacement(), "mačka");
    act(() => { (hits()[0]!.querySelector('button[aria-label="Zamijeni pojavu 1"]') as HTMLButtonElement).click(); });
    const first = region.firstElementChild;
    expect(region.textContent).toBe("Zamijenjeno: 1.");
    act(() => { (hits()[0]!.querySelector('button[aria-label="Zamijeni pojavu 1"]') as HTMLButtonElement).click(); });
    expect(region.textContent).toBe("Zamijenjeno: 1.");
    expect(region.firstElementChild).not.toBe(first);
    expect(document.querySelector('[data-replace-outcome]')).toBe(region);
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
  it("finds by wildcards only when asked, and searches notes and tables on their own (ED-POB-134)", () => {
    openDoc([{ type: "paragraph", content: [{ type: "text", text: "rad i radovi" }, { type: "footnote", attrs: { text: "O radu." } }] }]);
    type(query(), "rad?*");
    expect(document.body.textContent).toContain("Nema podudaranja.");
    const wild = [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((c) => c.closest("label")?.textContent?.startsWith("Zamjenski znakovi"))!;
    act(() => { wild.click(); });
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 2");
    choose(document.querySelector("select")!, "note");
    expect(document.querySelector("h3")?.textContent).toBe("Pronađeno 1");
    choose(document.querySelector("select")!, "table");
    expect(document.body.textContent).toContain("Nema podudaranja.");
  });
  it("goes to a place by its number on the sheet, says what numbers there are, and leaves a way back (ED-POB-134)", () => {
    const note = (text: string) => ({ type: "footnote", attrs: { text } });
    const id = (x: string) => ({ nodeId: `${x.repeat(8)}-${x.repeat(4)}-4${x.repeat(3)}-8${x.repeat(3)}-${x.repeat(12)}` });
    const onClose = openDoc([
      { type: "heading", attrs: { ...id("a"), level: 2 }, content: [{ type: "text", text: "Uvod" }] },
      { type: "paragraph", content: [{ type: "text", text: "Prvi" }, note("jedan"), { type: "text", text: " drugi" }, note("dva")] },
    ]);
    const section = document.querySelector<HTMLElement>('section[aria-label="Idi na"]')!;
    const [kind, number] = [section.querySelector("select")!, section.querySelector("input")!];
    // Only what the work has: no drawn pages, tables, pictures or formulas here.
    expect([...kind.options].map((o) => o.text)).toEqual(["poglavlje", "fusnota"]);
    choose(kind, "footnote");
    type(number, "3");
    const enter = () => act(() => { number.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
    enter();
    expect(section.querySelector('[role="status"]')?.textContent).toBe("Tog broja nema. Brojevi idu od 1 do 2.");
    expect(onClose).not.toHaveBeenCalled();
    type(number, " 2. ");
    enter();
    expect(onClose).toHaveBeenCalled();
    expect(editor!.state.doc.nodeAt(editor!.state.selection.from - 1)?.attrs.text).toBe("dva");
    expect(canGoBack(editor!)).toBe(true);
  });
});

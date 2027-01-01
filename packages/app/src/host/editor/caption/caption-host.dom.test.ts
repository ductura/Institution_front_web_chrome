// @vitest-environment jsdom
// ED-POB-94: a click on the caption or the source of a table, a picture or a listing opens its fields; saving is one undo
// step that touches only what changed, and a work that cannot be written in opens nothing.
import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { codeViewPlugin } from "../code-block/code-view";
import { imageViewPlugin } from "../image/image-view";
import { goBack, goForward } from "@/components/editor/crossref/jump-trail";
import { CaptionHost } from "./CaptionHost";
import { askForCaption } from "./caption-edit";
import { startFreshHistory } from "../../../../../editor-core/src/editor/history";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const table = { type: "table", attrs: { rows: [["Grad", "Broj"], ["Zadar", "2"]], header: true, stripes: false, landscape: false, title: "Stari naslov", source: "izrada autora" } };
const image = { type: "image", attrs: { widthPercent: 60, align: "center", landscape: false, title: "Vrt" } };
const code = { type: "codeBlock", attrs: { language: "c", caption: "Zbroj" }, content: [{ type: "text", text: "int x;" }] };
const content: JSONContent = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "uvod" }] }, table, image, code] };

let editor: Editor;
let root: Root | null = null;
let mount: HTMLElement;
afterEach(() => { act(() => root?.unmount()); editor.destroy(); document.body.replaceChildren(); });

async function render(version: 4 | 5 = 4) {
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(), content });
  editor.registerPlugin(imageViewPlugin(() => undefined));
  editor.registerPlugin(codeViewPlugin(() => undefined));
  // A new block gets its id a moment later; compared documents must have them already.
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  mount = document.body.appendChild(document.createElement("div"));
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(CaptionHost, { editor })); });
}
const click = (selector: string) => act(async () => { editor.view.dom.querySelector(selector)!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 })); });
/** The window of the table, as its bar's button opens it. */
const ask = () => act(async () => {
  let pos = 0;
  editor.state.doc.forEach((node, offset) => { if (node.type.name === "table") pos = offset; });
  askForCaption(editor.view.dom, { pos });
});
const line = () => editor.view.dom.querySelector<HTMLElement>("[data-caption-edit]");
const key = (name: string, more: KeyboardEventInit = {}) => act(async () => { line()!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more })); });
const windowOf = () => mount.querySelector<HTMLElement>('[role="dialog"]');
const inputs = () => Array.from(windowOf()!.querySelectorAll("input"));
const type = (input: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
const press = (label: string) => act(async () => { Array.from(windowOf()!.querySelectorAll("button")).find((b) => b.textContent === label)!.click(); });
const attrs = (name: string) => editor.getJSON().content!.find((node) => node.type === name)!.attrs!;

describe("CaptionHost", () => {
  it("opens a table's title and source together from its button, and saves both without touching the cells", async () => {
    await render();
    await ask();
    expect(windowOf()!.getAttribute("aria-label")).toBe("Natpis tablice");
    expect(inputs().map((input) => input.value)).toEqual(["Stari naslov", "izrada autora"]);
    expect(document.activeElement).toBe(inputs()[0]);
    await type(inputs()[0]!, "  Novi naslov ");
    await type(inputs()[1]!, "");
    await press("Spremi");
    expect(windowOf()).toBeNull();
    expect(attrs("table")).toMatchObject({ title: "Novi naslov", source: null, rows: table.attrs.rows, header: true });
    editor.commands.undo();
    expect(attrs("table")).toMatchObject({ title: "Stari naslov", source: "izrada autora" });
  });

  it("writes a picture's title and a listing's title on the sheet, and Enter keeps them", async () => {
    await render();
    await click("figure[data-image] figcaption");
    expect(windowOf()).toBeNull();
    expect(line()!.textContent).toBe("Vrt");
    line()!.textContent = "Vrt u proljeće";
    await key("Enter");
    expect(line()).toBeNull();
    expect(attrs("image")).toMatchObject({ title: "Vrt u proljeće", widthPercent: 60 });
    expect(editor.view.dom.querySelector("figure[data-image] figcaption")!.textContent).toBe("Vrt u proljeće");
    await click("[data-code-title]");
    expect(line()!.textContent).toBe("Zbroj");
    expect(line()!.parentElement!.textContent).toBe("Ispis 1. Zbroj");
    line()!.textContent = "Zbroj brojeva";
    await key("Enter");
    expect(attrs("codeBlock")).toMatchObject({ caption: "Zbroj brojeva", language: "c" });
    expect(editor.view.dom.querySelector("[data-code-title]")!.innerHTML).toBe("<b>Ispis 1.</b> Zbroj brojeva");
    expect(editor.state.selection.$from.parent.type.name).toBe("codeBlock");
  });

  it("keeps a picture's line while its words go into the work after a pause, and Esc puts the sheet back as it was", async () => {
    await render();
    for (const [place, attr, old] of [["figure[data-image] figcaption", "title", "Vrt"], ["[data-code-title]", "caption", "Zbroj"]] as const) {
      const name = attr === "title" ? "image" : "codeBlock";
      const before = editor.view.dom.querySelector(place)!.innerHTML;
      await click(place);
      const field = line();
      await write("Novo");
      await wait(450);
      expect(attrs(name)[attr]).toBe("Novo");
      expect(line()).toBe(field);
      await write("");
      await wait(450);
      expect(line()).toBe(field);
      await key("Escape");
      expect(attrs(name)[attr]).toBe(old);
      expect(editor.view.dom.querySelector(place)!.innerHTML).toBe(before);
    }
  });

  /** The picture's window, as the button of its bar opens it. */
  const askImage = () => act(async () => {
    let pos = 0;
    editor.state.doc.forEach((node, offset) => { if (node.type.name === "image") pos = offset; });
    askForCaption(editor.view.dom, { pos });
  });

  it("writes the image description in place, cancels and undoes without changing the caption", async () => {
    await render(5);
    const canvas = editor.view.dom.querySelector("figure canvas")!;
    const before = attrs("image");
    await click("[data-image-alt] button");
    expect(line()?.getAttribute("aria-label")).toBe("Opis slike za čitač zaslona");
    await write("Tri gredice");
    await key("Enter");
    expect(attrs("image")).toEqual({ ...before, alt: "Tri gredice" });
    expect(canvas.getAttribute("aria-label")).toBe("Tri gredice");
    await click("[data-image-alt] button");
    expect(line()?.textContent).toBe("Tri gredice");
    await write("Drugi opis");
    await key("Escape");
    expect(attrs("image").alt).toBe("Tri gredice");
    act(() => { editor.commands.undo(); });
    expect(attrs("image")).toEqual(before);
    expect(canvas.getAttribute("aria-label")).toBe("Vrt");
    editor.setEditable(false);
    await click("[data-image-alt] button");
    expect(line()).toBeNull();
  });

  it("retains a refused description in the caption window for retry", async () => {
    await render(5);
    let refuse = true;
    editor.registerPlugin(new Plugin({ filterTransaction: tr => !tr.docChanged || !refuse }));
    await click("[data-image-alt] button");
    await write("Tri gredice");
    await key("Enter");
    expect(attrs("image").alt).toBeFalsy();
    expect(inputs()[2]?.value).toBe("Tri gredice");
    refuse = false;
    await press("Spremi");
    expect(attrs("image").alt).toBe("Tri gredice");
  });

  it("offers the picture's description only in a document that can hold it", async () => {
    await render();
    await askImage();
    expect(inputs()).toHaveLength(2);
    expect(editor.view.dom.querySelector("[data-image-alt]")).toBeNull();
    act(() => root!.unmount()); root = null; editor.destroy(); document.body.replaceChildren();
    await render(5);
    await askImage();
    expect(inputs()).toHaveLength(3);
    await type(inputs()[2]!, "Tri gredice uz zid");
    await press("Spremi");
    expect(attrs("image")).toMatchObject({ alt: "Tri gredice uz zid", title: "Vrt" });
  });

  it("says where the text mentions a table, leads there and back, and marks one the text never mentions (ED-POB-128)", async () => {
    await render();
    await ask();
    const mentions = () => windowOf()!.querySelector("[data-caption-mentions]");
    expect(mentions()!.textContent).toBe("U tekstu nema upućivanja na ovu tablicu.");
    await press("Odustani");
    await act(async () => { editor.commands.insertContentAt(5, " vidi tablica 1"); });
    const at = editor.state.doc.firstChild!.nodeSize;
    await ask();
    expect(mentions()!.querySelectorAll("li")).toHaveLength(1);
    await act(async () => { mentions()!.querySelector("button")!.click(); });
    expect(windowOf()).toBeNull();
    expect(editor.state.selection.from).toBe(11);
    expect(goBack(editor)).toBe(true);
    expect(editor.state.selection.from).toBe(at);
    expect(goForward(editor)).toBe(true);
    expect(editor.state.selection.from).toBe(11);
    // ED-POB-175: a mention only in parentheses gets its own notice; a sentence about the table takes it away.
    await act(async () => { editor.commands.insertContentAt(11, "("); editor.commands.insertContentAt(21, ")"); });
    await ask();
    expect(mentions()!.textContent).toContain("Ova je tablica samo spomenuta u zagradi.");
    await press("Odustani");
    await act(async () => { editor.commands.insertContentAt(1, "Tablica 1 pokazuje rast. "); });
    await ask();
    expect(mentions()!.textContent).not.toContain("samo spomenuta");
    await press("Odustani");
    await act(async () => { editor.view.dom.querySelector("[data-code-block] button:nth-of-type(2)")!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(mentions()).toBeNull();
  });

  it("changes nothing on Odustani or an unchanged save, and keeps the change on a click back into the text", async () => {
    await render();
    const before = editor.state.doc;
    await ask();
    await type(inputs()[0]!, "Drugo");
    await press("Odustani");
    await ask();
    await press("Spremi");
    expect(editor.state.doc).toBe(before);
    await ask();
    await type(inputs()[0]!, "Treće");
    await act(async () => { editor.view.dom.querySelector("p")!.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(windowOf()).toBeNull();
    expect(attrs("table").title).toBe("Treće");
  });

  it("keeps the fields and says why when the document refuses the text", async () => {
    await render();
    await ask();
    await type(inputs()[0]!, "Naslov\u202e obrnut");
    await press("Spremi");
    expect(windowOf()!.querySelector('[role="alert"]')!.textContent).toContain("Unos je zadržan");
    expect(inputs()[0]!.value).toBe("Naslov\u202e obrnut");
    expect(attrs("table").title).toBe("Stari naslov");
  });

  it("opens from the bar's button, and not at all from a cell or in a work that cannot be written in", async () => {
    await render();
    await click('[data-row="1"][data-col="0"]');
    expect(windowOf()).toBeNull();
    let pos = 0;
    editor.state.doc.forEach((node, offset) => { if (node.type.name === "image") pos = offset; });
    await act(async () => { askForCaption(editor.view.dom, { pos }); });
    expect(windowOf()!.getAttribute("aria-label")).toBe("Natpis slike");
    await press("Odustani");
    editor.setEditable(false);
    await click('[data-atom="table"] caption');
    await act(async () => { askForCaption(editor.view.dom, { pos }); });
    expect(windowOf()).toBeNull();
  });

  it("writes a table's title and source on the sheet: only the words, one undo step, and the cells stay the same elements", async () => {
    await render();
    const cell = editor.view.dom.querySelector('[data-row="1"][data-col="0"]');
    await click('[data-atom="table"] caption');
    expect(windowOf()).toBeNull();
    expect(line()!.textContent).toBe("Stari naslov");
    expect(document.activeElement).toBe(line());
    line()!.textContent = " Novi naslov ";
    await key("Enter");
    expect(line()).toBeNull();
    expect(attrs("table").title).toBe("Novi naslov");
    await click("[data-table-source]");
    expect(line()!.parentElement!.textContent).toBe("Izvor: izrada autora");
    expect(line()!.textContent).toBe("izrada autora");
    line()!.textContent = "vlastito brojanje";
    await act(async () => { line()!.blur(); });
    expect(attrs("table")).toMatchObject({ title: "Novi naslov", source: "vlastito brojanje" });
    expect(editor.view.dom.querySelector("[data-table-source]")!.textContent).toBe("Izvor: vlastito brojanje");
    expect(editor.view.dom.querySelector('[data-row="1"][data-col="0"]')).toBe(cell);
    editor.commands.undo();
    expect(attrs("table")).toMatchObject({ title: "Novi naslov", source: "izrada autora" });
    expect(editor.view.dom.querySelector("[data-table-source]")!.textContent).toBe("Izvor: izrada autora");
  });

  it("leaves the document as it is on Esc and on unchanged words, and takes a title away when it is emptied", async () => {
    await render();
    const before = editor.state.doc;
    await click('[data-atom="table"] caption');
    line()!.textContent = "Drugo";
    await key("Escape");
    await click("[data-table-source]");
    await key("Enter");
    expect(editor.state.doc).toBe(before);
    expect(editor.view.dom.querySelector("[data-table-source]")!.textContent).toBe("Izvor: izrada autora");
    await click('[data-atom="table"] caption');
    line()!.textContent = "  ";
    await key("Tab");
    expect(attrs("table").title).toBeNull();
    expect(document.activeElement).toBe(editor.view.dom.querySelector('[data-row="0"][data-col="0"]'));
    expect(editor.view.dom.querySelector('[data-atom="table"] caption')!.getAttribute("data-empty-caption")).toBe("Naslov tablice");
  });

  it("keeps words the document refuses: the window opens with them and says why", async () => {
    await render();
    await click('[data-atom="table"] caption');
    line()!.textContent = "Naslov\u202e obrnut";
    await key("Enter");
    expect(attrs("table").title).toBe("Stari naslov");
    expect(inputs().map((input) => input.value)).toEqual(["Naslov\u202e obrnut", "izrada autora"]);
    expect(windowOf()!.querySelector('[role="alert"]')!.textContent).toContain("Unos je zadržan");
  });

  it("chooses only its own text on Ctrl+A, in a title and in a cell", async () => {
    await render();
    await click('[data-atom="table"] caption');
    await key("a", { ctrlKey: true });
    expect(document.getSelection()!.toString()).toBe("Stari naslov");
    const cell = editor.view.dom.querySelector<HTMLElement>('[data-row="1"][data-col="0"]')!;
    cell.focus();
    const event = new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true, cancelable: true });
    cell.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.getSelection()!.toString()).toBe("Zadar");
  });

  it("puts the chosen letters of a title into the clipboard itself, and a cut takes them away", async () => {
    await render();
    await click('[data-atom="table"] caption');
    const range = document.createRange();
    range.setStart(line()!.firstChild!, 0); range.setEnd(line()!.firstChild!, 6);
    document.getSelection()!.removeAllRanges(); document.getSelection()!.addRange(range);
    const written: string[] = [];
    const event = Object.assign(new Event("cut", { bubbles: true, cancelable: true }), { clipboardData: { setData: (_: string, text: string) => written.push(text) } });
    await act(async () => { line()!.dispatchEvent(event); });
    expect(written).toEqual(["Stari "]);
    expect(event.defaultPrevented).toBe(true);
    expect(line()!.textContent).toBe("naslov");
    // Its own undo gives them back, and another one has nothing left to take; the work is never touched.
    const before = editor.state.doc;
    await key("z", { ctrlKey: true });
    expect(line()!.textContent).toBe("Stari naslov");
    await key("z", { ctrlKey: true });
    expect(line()!.textContent).toBe("Stari naslov");
    await key("z", { ctrlKey: true, shiftKey: true });
    expect(line()!.textContent).toBe("naslov");
    expect(editor.state.doc).toBe(before);
  });

  it("follows a change made elsewhere while a title is written: the words stay, and Esc shows what the work holds now", async () => {
    await render();
    await click('[data-atom="table"] caption');
    line()!.textContent = "Moje riječi";
    let pos = 0;
    editor.state.doc.forEach((node, offset) => { if (node.type.name === "table") pos = offset; });
    await act(async () => { editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...editor.state.doc.nodeAt(pos)!.attrs, title: "Tuđi naslov" })); });
    expect(line()!.textContent).toBe("Moje riječi");
    await key("Escape");
    expect(editor.view.dom.querySelector('[data-atom="table"] caption')!.textContent).toBe("Tuđi naslov");
    expect(attrs("table").title).toBe("Tuđi naslov");
  });

  it.each([
    ["another table", { ...table, attrs: { ...table.attrs, title: "Druga" } }],
    ["a paragraph", { type: "paragraph", content: [{ type: "text", text: "iza" }] }],
  ])("keeps the words in the window when the table is taken away by another hand and %s follows it", async (_name, next) => {
    await render();
    let pos = 0;
    editor.state.doc.forEach((node, offset) => { if (node.type.name === "table") pos = offset; });
    await act(async () => { editor.commands.insertContentAt(pos + editor.state.doc.nodeAt(pos)!.nodeSize, next); });
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    await click('[data-atom="table"] caption');
    line()!.textContent = "Moje riječi";
    await act(async () => { editor.view.dispatch(editor.state.tr.delete(pos, pos + editor.state.doc.nodeAt(pos)!.nodeSize)); });
    const after = editor.state.doc;
    expect(line()).toBeNull();
    expect(inputs()[0]!.value).toBe("Moje riječi");
    expect(windowOf()!.querySelector('[role="alert"]')!.textContent).toContain("Unos je zadržan");
    await press("Spremi");
    expect(inputs()[0]!.value).toBe("Moje riječi");
    expect(editor.state.doc).toBe(after);
    await press("Odustani");
    expect(editor.state.doc).toBe(after);
  });

  it("writes into its own table when another hand moved it while the title was written", async () => {
    await render();
    await click('[data-atom="table"] caption');
    line()!.textContent = "Moje riječi";
    await act(async () => { editor.view.dispatch(editor.state.tr.insert(0, editor.schema.nodes.table!.create({ ...table.attrs, title: "Druga" }))); });
    await key("Enter");
    expect(editor.getJSON().content!.filter((node) => node.type === "table").map((node) => node.attrs!.title)).toEqual(["Druga", "Moje riječi"]);
  });

  /** Letters as the browser reports them: the text changes, then the event comes. */
  const write = (text: string) => act(async () => { line()!.textContent = text; line()!.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "x" })); });
  const wait = (ms: number) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });

  it("writes the words into the work after a pause while the writing goes on, and Esc still gives the old ones back", async () => {
    await render();
    await click('[data-atom="table"] caption');
    const field = line();
    await write("Novi");
    expect(attrs("table").title).toBe("Stari naslov");
    await wait(450);
    expect(attrs("table").title).toBe("Novi");
    expect(line()).toBe(field);
    expect(document.activeElement).toBe(field);
    await write("Novi naslov");
    await wait(450);
    await write("Stari naslov");
    await wait(450);
    expect(attrs("table").title).toBe("Stari naslov");
    await write("Treći");
    await wait(450);
    await write("Treći naslov");
    await key("Escape");
    expect(line()).toBeNull();
    expect(attrs("table").title).toBe("Stari naslov");
    expect(editor.view.dom.querySelector('[data-atom="table"] caption')!.textContent).toBe("Stari naslov");
    await wait(450);
    expect(attrs("table").title).toBe("Stari naslov");
  });

  it("Esc leaves what another hand has written after the pause", async () => {
    await render();
    await click('[data-atom="table"] caption');
    await write("Moje");
    await wait(450);
    let pos = 0;
    editor.state.doc.forEach((node, offset) => { if (node.type.name === "table") pos = offset; });
    await act(async () => { editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...editor.state.doc.nodeAt(pos)!.attrs, title: "Tuđi naslov" })); });
    await key("Escape");
    expect(attrs("table").title).toBe("Tuđi naslov");
  });

  it("keeps the written words in the window also when their table goes away after the pause", async () => {
    await render();
    await click('[data-atom="table"] caption');
    await write("Moje riječi");
    await wait(450);
    let pos = 0;
    editor.state.doc.forEach((node, offset) => { if (node.type.name === "table") pos = offset; });
    await act(async () => { editor.view.dispatch(editor.state.tr.delete(pos, pos + editor.state.doc.nodeAt(pos)!.nodeSize)); });
    expect(inputs()[0]!.value).toBe("Moje riječi");
  });

  const tableAt = () => { let pos = 0; editor.state.doc.forEach((node, offset) => { if (node.type.name === "table") pos = offset; }); return pos; };
  const byAnother = (attributes: object) => { const pos = tableAt(); editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...editor.state.doc.nodeAt(pos)!.attrs, ...attributes })); };

  it.each([
    ["a click on a picture's caption", () => click("figure[data-image] figcaption")],
    ["the table's own button", ask],
  ])("keeps refused words when the click that leaves the line is %s", async (_name, leave) => {
    await render();
    await click("[data-table-source]");
    await write("vlastito\u202e istraživanje");
    // The press moves the focus away first, then the click comes.
    await act(async () => { line()!.blur(); });
    await leave();
    expect(windowOf()!.getAttribute("aria-label")).toBe("Natpis tablice");
    expect(inputs().map((input) => input.value)).toEqual(["Stari naslov", "vlastito\u202e istraživanje"]);
    expect(windowOf()!.querySelector('[role="alert"]')!.textContent).toContain("Unos je zadržan");
    // Given up, it holds nothing back any more.
    await press("Odustani");
    await click("figure[data-image] figcaption");
    expect(windowOf()).toBeNull();
    expect(line()!.textContent).toBe("Vrt");
  });

  it("shows in the line what Undo from the bar has done to it, so Enter keeps what the student sees", async () => {
    await render();
    await click('[data-atom="table"] caption');
    await write("Novi");
    await wait(450);
    await act(async () => { editor.commands.undo(); });
    expect(line()!.textContent).toBe("Stari naslov");
    await write("Stari naslov grada");
    await key("Enter");
    expect(attrs("table").title).toBe("Stari naslov grada");
    expect(editor.view.dom.querySelector('[data-atom="table"] caption')!.textContent).toBe("Stari naslov grada");
  });

  it("puts the last letters into the work when the editor goes away with the line open", async () => {
    await render();
    await click('[data-atom="table"] caption');
    await write("Novi naslov");
    editor.emit("destroy", undefined as never);
    expect(attrs("table").title).toBe("Novi naslov");
  });

  it.each([["with an event", true], ["silently, as the lock of the work does", false]])("ends the writing when the work is closed for writing %s, and keeps the words in the window", async (_name, announced) => {
    await render();
    await click('[data-atom="table"] caption');
    await write("Novi naslov");
    await act(async () => { editor.setEditable(false, announced); });
    expect(line()).toBeNull();
    expect(attrs("table").title).toBe("Stari naslov");
    expect(inputs()[0]!.value).toBe("Novi naslov");
  });

  it.each([["the line", "Moje riječi"], ["the window with refused words", "Moje\u202e riječi"]])("shows nothing of the work once the session has ended with %s open", async (_name, words) => {
    await render();
    await click('[data-atom="table"] caption');
    await write(words);
    if (words.includes("\u202e")) { await key("Enter"); expect(windowOf()).not.toBeNull(); }
    // What the provider does when the session ends, also in another tab.
    await act(async () => { editor.setEditable(false, false); startFreshHistory(editor.view, "empty"); });
    expect(windowOf()).toBeNull();
    expect(document.body.textContent).not.toContain("riječi");
    expect(document.body.querySelectorAll("input")).toHaveLength(0);
  });

  it("does not put the old title over another hand's when a letter was typed and taken away", async () => {
    await render();
    await click('[data-atom="table"] caption');
    await write("Stari naslovi");
    await act(async () => { byAnother({ title: "Tuđi naslov" }); });
    await write("Stari naslov");
    await key("Enter");
    expect(attrs("table").title).toBe("Tuđi naslov");
    expect(editor.view.dom.querySelector('[data-atom="table"] caption')!.textContent).toBe("Tuđi naslov");
  });

  it("shows the written source also when the table is drawn anew under it", async () => {
    await render();
    await click("[data-table-source]");
    await write("vlastito");
    const block = editor.view.dom.querySelector<HTMLElement>('[data-atom="table"]')!, replace = block.replaceChildren.bind(block);
    // Chromium reports the focused line as left while it is being taken out; jsdom does not.
    block.replaceChildren = (...nodes) => { line()?.blur(); replace(...nodes); };
    await act(async () => { byAnother({ rows: [...table.attrs.rows, ["Split", "3"]] }); });
    expect(attrs("table")).toMatchObject({ source: "vlastito", rows: [...table.attrs.rows, ["Split", "3"]] });
    expect(block.querySelectorAll("tr")).toHaveLength(3);
    expect(block.querySelector("[data-table-source]")!.textContent).toBe("Izvor: vlastito");
  });

  it.each(["beforeunload", "pagehide"])("has the words in the work before anyone else hears %s, and listens no more after the end", async (name) => {
    await render();
    let heard: unknown;
    const others = () => { heard = attrs("table").source; };
    window.addEventListener(name, others);
    await click("[data-table-source]");
    await write("vlastito");
    window.dispatchEvent(new Event(name));
    expect(heard).toBe("vlastito");
    await key("Enter");
    const after = editor.state.doc;
    window.dispatchEvent(new Event(name));
    window.removeEventListener(name, others);
    expect(editor.state.doc).toBe(after);
  });
});

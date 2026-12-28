// @vitest-environment jsdom
// ED-POB-99: the list of kinds opens at the caret, a conversion that keeps everything happens at once, and what the new
// form cannot carry is shown before anything changes.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { provideOrigins } from "@/components/editor/origin/origin-query";
import type { TextOrigin } from "@/components/editor/origin/origin-tracker";
import { ConvertHost } from "./ConvertHost";
import { askToConvert } from "./ask-to-convert";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

let editor: Editor;
let origin: TextOrigin = "typed";
let root: Root;
let mount: HTMLElement;
afterEach(() => { origin = "typed"; act(() => root.unmount()); editor.destroy(); document.body.replaceChildren(); });

const text = (value: string, ...marks: string[]) => ({ type: "text", text: value, marks: marks.map((type) => ({ type })) });
async function render(...content: JSONContent[]) {
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: { type: "doc", content } });
  provideOrigins(editor, { originIn: () => origin });
  editor.commands.setTextSelection(2);
  mount = document.body.appendChild(document.createElement("div"));
  root = createRoot(mount);
  await act(async () => { root.render(createElement(ConvertHost, { editor })); });
  // Blocks get their ids a moment after the editor opens; a document compared as a whole must have them already.
  await act(async () => { await vi.waitFor(() => expect(JSON.stringify(editor.getJSON())).not.toContain('"nodeId":null')); });
}
const settle = () => new Promise((done) => setTimeout(done, 5));
const ask = (target?: Parameters<typeof askToConvert>[1]) => act(async () => { askToConvert(editor, target); await settle(); });
const items = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
const pick = (label: string) => act(async () => { items().find((el) => el.textContent!.startsWith(label))!.click(); await settle(); });
const dialog = () => document.querySelector<HTMLElement>("dialog[open]");
const press = (label: string) => act(async () => { Array.from(dialog()!.querySelectorAll("button")).find((b) => b.textContent === label)!.click(); });
const kinds = () => editor.state.doc.children.map((node) => node.type.name);

describe("ConvertHost", () => {
  it("lists every kind with the current one marked, and changes the paragraph at once when nothing is lost", async () => {
    await render({ type: "paragraph", content: [text("Metoda rada")] });
    await ask();
    expect(items()[0]!.textContent).toBe("Običan tekstsada");
    expect(items()[0]!.getAttribute("aria-disabled")).toBe("true");
    expect(items().map((el) => el.textContent)).toEqual(expect.arrayContaining(["Poglavlje", "Izdvojeni citat", "Tablica", "Okvir…"]));
    await pick("Poglavlje");
    expect(dialog()).toBeNull();
    expect(kinds()).toEqual(["heading"]);
    expect(document.querySelector('[role="status"]')!.textContent).toBe("Pretvoreno u: Poglavlje.");
    editor.commands.undo();
    expect(kinds()).toEqual(["paragraph"]);
  });

  it("opens the boxes from Okvir…, puts the paragraph into one and takes it out again", async () => {
    await render({ type: "paragraph", content: [text("Skup je zbirka.")] });
    await ask();
    await pick("Okvir…");
    expect(items().map((el) => el.textContent)).toEqual(["Definicija", "Teorem", "Lema", "Korolar", "Primjer", "Napomena", "Dokaz"]);
    await pick("Definicija");
    expect(kinds()).toEqual(["box"]);
    await ask("paragraph");
    expect(kinds()).toEqual(["paragraph"]);
  });

  it("shows what a table cannot carry, changes nothing on Odustani, and asks for the title once it is made", async () => {
    await render({ type: "paragraph", content: [text("Grad", "bold"), text(" | Broj")] });
    const asked = vi.fn();
    editor.view.dom.addEventListener("ductura-caption", (event) => asked((event as CustomEvent).detail));
    const before = editor.state.doc;
    await ask("table");
    expect(dialog()!.textContent).toContain("podebljano, kurziv");
    await press("Odustani");
    expect(dialog()).toBeNull();
    expect(editor.state.doc).toBe(before);
    await ask("table");
    await press("Pretvori");
    expect(dialog()).toBeNull();
    expect(kinds()).toEqual(["table", "paragraph"]);
    expect(asked).toHaveBeenCalledWith({ pos: 0, field: "title" });
  });

  it("refuses a table for text whose origin its cells would drop, and while that is not known", async () => {
    await render({ type: "paragraph", content: [text("Grad | Broj")] });
    const before = editor.state.doc;
    for (const [is, says] of [["other", "bez potvrđenog izvora"], ["unknown", "sada nije dostupan"]] as const) {
      origin = is;
      await ask("table");
      expect(dialog()!.textContent).toContain(says);
      await press("U redu");
      expect(editor.state.doc).toBe(before);
    }
  });

  it("shows the table before it is made and cuts the lines where the student says", async () => {
    await render({ type: "paragraph", content: [text("Grad; Broj | luka")] });
    await ask("table");
    const cells = () => [...dialog()!.querySelectorAll("th, td")].map((cell) => cell.textContent);
    const size = () => dialog()!.querySelector('[role="status"]')!.textContent;
    const between = (name: string) => [...dialog()!.querySelectorAll("label")].find((label) => label.textContent === name)!.querySelector("input")!;
    expect(between("Znak |").checked).toBe(true);
    expect([cells(), size()]).toEqual([["Grad; Broj", "luka"], "1 × 2"]);
    await act(async () => { between("Točka-zarez").click(); });
    expect(cells()).toEqual(["Grad", "Broj | luka"]);
    await act(async () => { between("Ništa, svaki odlomak je redak").click(); });
    expect([cells(), size()]).toEqual([["Grad; Broj | luka"], "1 × 1"]);
    await act(async () => { between("Točka-zarez").click(); });
    await press("Pretvori");
    expect(editor.state.doc.child(0).attrs.rows).toEqual([["Grad", "Broj | luka"]]);
  });

  it("refuses to drop a footnote and says what to do", async () => {
    await render({ type: "paragraph", content: [text("Tvrdnja"), { type: "footnote", attrs: { text: "Ogledna bilješka" } }] });
    const before = editor.state.doc;
    await ask("heading2");
    expect(dialog()!.textContent).toContain("Prvo ih premjestite");
    await press("U redu");
    expect(editor.state.doc).toBe(before);
  });

  it("does nothing in a work that cannot be written in", async () => {
    await render({ type: "paragraph", content: [text("Metoda")] });
    editor.setEditable(false);
    await ask();
    await ask("heading1");
    expect(items()).toHaveLength(0);
    expect(kinds()).toEqual(["paragraph"]);
  });
});

// @vitest-environment jsdom
// WEB-V21-STEM-KOD-BLOK: the host hook opens the dialog, puts a code block into a v4 document, draws line numbers,
// caption and `actions`, and offers nothing on a v3 work.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { useCodeBlockHost, type CodeBlockHostApi } from "./CodeBlockHost";
import type { CodeBlockActions } from "./code-view";
import { setHighlightEngine } from "./highlight";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; root = null; mount = null; setHighlightEngine(null); });

const paragraph = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "let a = 1;\nlet b = 2;" }] }] } as JSONContent;

async function render(version: 3 | 4, actions?: CodeBlockActions, content: JSONContent = paragraph, toast?: (text: string) => void) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor(version === 4
    ? { element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content }
    : { element, extensions: createEditorExtensionsV3(), content });
  editor.commands.setTextSelection(3);
  let latest!: CodeBlockHostApi;
  const Harness = () => { latest = useCodeBlockHost(editor, version, actions, toast); return createElement("div", null, latest.dialog); };
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(Harness)); });
  return { api: () => latest, element };
}
/** The editor gives its blocks their ids a moment after it opens; a document compared as a whole must have them already. */
const created = () => act(async () => { await vi.waitFor(() => expect(JSON.stringify(editor!.getJSON())).not.toContain('"nodeId":null')); });
const button = (label: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === label);
const choose = async (selector: string, value: string, proto: typeof HTMLSelectElement.prototype | typeof HTMLInputElement.prototype) => {
  const el = document.querySelector(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
};

describe("useCodeBlockHost", () => {
  it("inserts a code block with language and caption through the dialog and draws line numbers and caption", async () => {
    const { api, element } = await render(4);
    expect(api().availability.enabled).toBe(true);
    await act(async () => { api().open(); });
    await choose("select", "javascript", HTMLSelectElement.prototype);
    // A standalone editor has no verified work for the pre-import checkpoint.
    expect(button("Iz datoteke")).toBeUndefined();
    await choose("input", "Zbroj", HTMLInputElement.prototype);
    await act(async () => { button("Spremi")!.click(); });
    expect(JSON.stringify(editor!.getJSON())).toContain('"language":"javascript"');
    expect(editor!.getJSON().content![0]).toMatchObject({ type: "codeBlock", attrs: { language: "javascript", caption: "Zbroj" } });
    expect(document.querySelector("dialog[open]")).toBeNull();
    const block = element.querySelector("[data-code-block]")!;
    expect(block.firstElementChild!.querySelector("b")!.textContent).toBe("Ispis 1.");
    expect(block.firstElementChild!.textContent).toContain("Ispis 1. Zbroj");
    expect(block.querySelector("pre code")!.textContent).toBe("let a = 1;\nlet b = 2;");
    expect(block.querySelector("[aria-hidden='true']")!.textContent).toBe("12");
    expect(Array.from(block.querySelectorAll("[aria-hidden='true'] > div")).map((n) => n.textContent)).toEqual(["1", "2"]);
    await vi.waitFor(() => expect(block.querySelector("pre code [class*='hljs-'], pre code .hljs-keyword")).not.toBeNull());
  });
  it("KOD-JEZICI-WEB: offers C++, MATLAB, Verilog and VHDL in the dialog and saves the chosen one, coloured", async () => {
    const { api, element } = await render(4);
    await act(async () => { api().open(); });
    const options = Array.from(document.querySelectorAll("select option"), (o) => [(o as HTMLOptionElement).value, o.textContent]);
    expect(options).toEqual(expect.arrayContaining([["cpp", "C++"], ["matlab", "MATLAB"], ["verilog", "Verilog"], ["vhdl", "VHDL"], ["c", "C, C#"]]));
    await choose("select", "vhdl", HTMLSelectElement.prototype);
    await act(async () => { button("Spremi")!.click(); });
    expect(editor!.getJSON().content![0]).toMatchObject({ type: "codeBlock", attrs: { language: "vhdl", caption: null } });
    const head = element.querySelector("[data-code-block]")!.firstElementChild!;
    expect(Array.from(head.querySelectorAll("button"), (b) => b.textContent)).toContain("VHDL ▾");
  });
  it("still shows the block, uncoloured, when the library is unavailable", async () => {
    setHighlightEngine(() => { throw new Error("nedostupno"); });
    const { element } = await render(4, undefined, { type: "doc", content: [{ type: "codeBlock", attrs: { language: "javascript", caption: null }, content: [{ type: "text", text: "let a;" }] }] });
    expect(element.querySelector("[data-code-block] pre code")!.textContent).toBe("let a;");
    expect(element.querySelector("pre code span")).toBeNull();
  });
  it("shows the actions given through the `actions` prop and runs them; none without it", async () => {
    const run = vi.fn();
    const actions: CodeBlockActions = (b) => b.language === "javascript" ? [{ id: "tests", label: "Pokreni testove", run }] : [];
    const block = { type: "doc", content: [{ type: "codeBlock", attrs: { language: "javascript", caption: null }, content: [{ type: "text", text: "let a;" }] }] } as JSONContent;
    const { element } = await render(4, actions, block);
    const btn = element.querySelector<HTMLButtonElement>("[data-code-action='tests']")!;
    expect(btn.textContent).toBe("Pokreni testove");
    btn.click();
    expect(run).toHaveBeenCalledOnce();
    act(() => root?.unmount()); mount?.remove(); editor?.destroy();
    const plain = await render(4, undefined, block);
    expect(plain.element.querySelector("[data-code-action]")).toBeNull();
  });
  it("refreshes the buttons of existing blocks when `actions` changes, document unchanged", async () => {
    const first = vi.fn(); const second = vi.fn();
    const block = { type: "doc", content: [{ type: "codeBlock", attrs: { language: "c", caption: null }, content: [{ type: "text", text: "int x;" }] }] } as JSONContent;
    const { element } = await render(4, undefined, block);
    expect(element.querySelector("[data-code-action]")).toBeNull();
    const before = JSON.stringify(editor!.getJSON());
    const rerender = async (actions?: CodeBlockActions) => act(async () => {
      root!.render(createElement(() => { const api = useCodeBlockHost(editor, 4, actions); return createElement("div", null, api.dialog); }));
    });
    await rerender(() => [{ id: "a", label: "Prva", run: first }]);
    element.querySelector<HTMLButtonElement>("[data-code-action='a']")!.click();
    expect(first).toHaveBeenCalledOnce();
    await rerender(() => [{ id: "b", label: "Druga", run: second }]);
    expect(element.querySelector("[data-code-action='a']")).toBeNull();
    element.querySelector<HTMLButtonElement>("[data-code-action='b']")!.click();
    expect(second).toHaveBeenCalledOnce();
    await rerender(undefined);
    expect(element.querySelector("[data-code-action]")).toBeNull();
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
  });
  it("keeps the dialog open and the document unchanged for a caption over 300 characters", async () => {
    const { api } = await render(4);
    await act(async () => { api().open(); });
    await choose("input", "x".repeat(301), HTMLInputElement.prototype);
    expect(button("Spremi")?.hasAttribute("disabled")).toBe(true);
    expect(JSON.stringify(editor!.getJSON())).not.toContain("codeBlock");
  });
  it("changes the properties of the block around the selection", async () => {
    const block = { type: "doc", content: [{ type: "codeBlock", attrs: { language: "c", caption: null }, content: [{ type: "text", text: "int x;" }] }] } as JSONContent;
    const { api } = await render(4, undefined, block);
    expect(api().inBlock).toBe(true);
    await act(async () => { api().open(true); });
    await choose("select", "java", HTMLSelectElement.prototype);
    await act(async () => { button("Spremi")!.click(); });
    expect(editor!.getJSON().content![0]).toMatchObject({ attrs: { language: "java" }, content: [{ text: "int x;" }] });
  });
  it("offers nothing on a v3 work: disabled with a reason, and open() refuses", async () => {
    const { api } = await render(3);
    expect(api().availability).toMatchObject({ enabled: false });
    expect(api().open()).toBe(false);
  });
  it("numbers every listing in its header and numbers them again when a block comes in above (prototype stem.js `.cbh`)", async () => {
    const one = (caption: string | null, text: string) => ({ type: "codeBlock", attrs: { language: null, caption }, content: [{ type: "text", text }] });
    const { element } = await render(4, undefined, { type: "doc", content: [one(null, "a"), one("Drugi", "b")] });
    const heads = () => Array.from(element.querySelectorAll("[data-code-block]")).map((b) => b.firstElementChild!.textContent);
    expect(heads()[0]).toMatch(/^Ispis 1\. bez naslova/);
    expect(heads()[1]).toMatch(/^Ispis 2\. Drugi/);
    expect(element.querySelector("[data-code-block] i")!.textContent).toBe("bez naslova");
    await act(async () => { editor!.chain().insertContentAt(0, one("Novi", "c")).run(); });
    expect(heads().map((h) => h!.slice(0, 8))).toEqual(["Ispis 1.", "Ispis 2.", "Ispis 3."]);
    expect(heads()[2]).toMatch(/^Ispis 3\. Drugi/);
  });
  it("draws no line numbers past 400 lines, as the prototype", async () => {
    const text = Array.from({ length: 401 }, (_, i) => `x${i}`).join("\n");
    const { element } = await render(4, undefined, { type: "doc", content: [{ type: "codeBlock", attrs: { language: null, caption: null }, content: [{ type: "text", text }] }] });
    expect(element.querySelector("[data-code-block] [aria-hidden='true']")!.children).toHaveLength(0);
  });
  it("opens the block's dialog from the header and tells the result of the clipboard button", async () => {
    const toast = vi.fn();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { element } = await render(4, undefined, { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "uvod" }] }, { type: "codeBlock", attrs: { language: "c", caption: null }, content: [{ type: "text", text: "int x;" }] }] }, toast);
    const head = element.querySelector("[data-code-block]")!.firstElementChild!;
    const headButtons = () => Array.from(head.querySelectorAll("button")).map((b) => b.textContent);
    expect(headButtons()).toEqual(["C, C# ▾", "Naslov", "U međuspremnik"]);
    await act(async () => { head.querySelectorAll("button")[0]!.click(); });
    expect(document.querySelector("dialog[open]")).not.toBeNull();
    await choose("input", "Deklaracija", HTMLInputElement.prototype);
    await act(async () => { button("Spremi")!.click(); });
    expect(editor!.getJSON().content![1]).toMatchObject({ type: "codeBlock", attrs: { language: "c", caption: "Deklaracija" } });
    await act(async () => { element.querySelector("[data-code-block]")!.firstElementChild!.querySelectorAll("button")[2]!.click(); });
    expect(writeText).toHaveBeenCalledWith("int x;");
    expect(toast).toHaveBeenCalledWith("Kod je u međuspremniku.");
  });
  it("asks for the caption's own window from Naslov, not for the dialog", async () => {
    const { element } = await render(4, undefined, { type: "doc", content: [{ type: "paragraph" }, { type: "codeBlock", attrs: { language: "c", caption: null }, content: [{ type: "text", text: "int x;" }] }] });
    const asked = vi.fn();
    editor!.view.dom.addEventListener("ductura-caption", (event) => asked((event as CustomEvent).detail));
    await act(async () => { element.querySelector("[data-code-block]")!.firstElementChild!.querySelectorAll("button")[1]!.click(); });
    expect(asked).toHaveBeenCalledWith({ pos: 2 });
    expect(document.querySelector("dialog[open]")).toBeNull();
  });
  it("shows only the number and the clipboard button on a work that cannot be edited", async () => {
    const { element } = await render(4, undefined, { type: "doc", content: [{ type: "codeBlock", attrs: { language: "c", caption: null }, content: [{ type: "text", text: "int x;" }] }] });
    await act(async () => { editor!.setEditable(false); editor!.view.dispatch(editor!.state.tr.insertText("y", 2)); });
    const head = element.querySelector("[data-code-block]")!.firstElementChild!;
    expect(head.textContent).toBe("Ispis 1.U međuspremnik");
  });
  it("redraws the header when the work becomes editable or read-only, with no change to the document", async () => {
    const { element } = await render(4, undefined, { type: "doc", content: [{ type: "codeBlock", attrs: { language: "c", caption: null }, content: [{ type: "text", text: "int x;" }] }] });
    const head = () => element.querySelector("[data-code-block]")!.firstElementChild!;
    await created();
    const before = editor!.getJSON();
    await act(async () => { editor!.setEditable(false, false); });
    expect(head().textContent).toBe("Ispis 1.U međuspremnik");
    await act(async () => { editor!.setEditable(true, false); });
    expect(Array.from(head().querySelectorAll("button"), (b) => b.textContent)).toEqual(["C, C# ▾", "Naslov", "U međuspremnik"]);
    expect(head().textContent).toContain("bez naslova");
    expect(editor!.getJSON()).toEqual(before);
  });
  it("keeps keys pressed on a header button away from the editor's shortcuts", async () => {
    const { element } = await render(4, undefined, { type: "doc", content: [{ type: "codeBlock", attrs: { language: "c", caption: null }, content: [{ type: "text", text: "int x;" }] }] });
    await created();
    const before = editor!.getJSON();
    const naslov = element.querySelector("[data-code-block]")!.firstElementChild!.querySelectorAll("button")[1]!;
    for (const key of ["Enter", "Tab", "Backspace"]) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      await act(async () => { naslov.dispatchEvent(event); });
      expect(event.defaultPrevented).toBe(false);
    }
    expect(editor!.getJSON()).toEqual(before);
  });
});
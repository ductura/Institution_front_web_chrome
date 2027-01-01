// @vitest-environment jsdom
// WEB-V21-STEM-FORMULA-UREDNIK: the host hook opens the dialog and puts the formula into a v4 document,
// and offers nothing on a v3 work or in a field without the formula tool.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { profileById } from "../../../../test-fakes/example-profiles";
import { defaultFormulaTools, formulaToolsOf, useFormulaHost, type FormulaHostApi } from "./FormulaHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
// jsdom has no layout: ProseMirror's scroll-into-view reads these.
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; root = null; mount = null; });

// Start with an identified paragraph so the asynchronous onCreate hook cannot mint
// an id between the before/after snapshots of an otherwise unchanged document.
const content = { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }, content: [{ type: "text", text: "Ogledni odlomak." }] }] } as JSONContent;

async function render(version: 3 | 4, tools: Parameters<typeof useFormulaHost>[2]): Promise<{ api: () => FormulaHostApi }> {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor(version === 4
    ? { element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content }
    : { element, extensions: createEditorExtensionsV3(), content });
  editor.commands.setTextSelection(5);
  let latest!: FormulaHostApi;
  const Harness = () => { latest = useFormulaHost(editor, version, tools); return createElement("div", null, latest.dialog); };
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(Harness)); });
  return { api: () => latest };
}

const button = (label: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === label);
const type = async (value: string) => {
  const field = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("useFormulaHost", () => {
  it("does not reopen the field when the pending load fails after closing", async () => {
    let fail!: (reason: Error) => void;
    const load = vi.fn(() => new Promise<never>((_, reject) => { fail = reject; }));
    vi.doMock("./FormulaDialog.tsx", load);
    try {
      const { api } = await render(4, ["formula"]);
      const before = editor!.state.doc;
      await act(async () => { api().open("block"); });
      await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
      await type("x+y");
      await act(async () => { document.querySelector<HTMLButtonElement>('dialog button[aria-label="Zatvori"]')!.click(); });
      await act(async () => { fail(new Error("offline")); await vi.dynamicImportSettled(); });
      expect(document.querySelector("dialog[open]")).toBeNull();
      expect(editor!.state.doc.eq(before)).toBe(true);
    } finally {
      vi.doUnmock("./FormulaDialog.tsx");
    }
  });

  it("validates and confirms a new formula without downloading the full dialog", async () => {
    vi.doMock("./FormulaDialog.tsx", () => { throw new Error("offline"); });
    try {
      const { api } = await render(4, ["formula"]);
      await act(async () => { api().open("block"); });
      await act(async () => { await vi.dynamicImportSettled(); });
      expect(button("Pokušaj ponovno")).toBeTruthy();
      for (const invalid of [" ", "\\frac{", "x+□", "x".repeat(4001)]) {
        await type(invalid);
        expect(button("Potvrdi")!.disabled).toBe(true);
      }
      await type(" x+y ");
      expect(button("Potvrdi")!.disabled).toBe(false);
      await act(async () => { button("Potvrdi")!.click(); });
      expect(document.querySelector("dialog[open]")).toBeNull();
      const found: string[] = [];
      editor!.state.doc.descendants((node) => { if (node.type.name === "formula") found.push(String(node.attrs.tex)); });
      expect(found).toEqual(["x+y"]);
    } finally {
      vi.doUnmock("./FormulaDialog.tsx");
    }
  });

  it("loads the full editor only on demand and keeps a draft through a failed load and retry", async () => {
    let fail!: (reason: Error) => void;
    const load = vi.fn(() => new Promise<never>((_, reject) => { fail = reject; }));
    vi.doMock("./FormulaDialog.tsx", load);
    try {
      const { api } = await render(4, ["formula"]);
      expect(load).not.toHaveBeenCalled();
      await act(async () => { api().open("block"); });
      await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
      expect(document.activeElement).toBe(document.querySelector("dialog textarea"));
      await type("x+y");
      await act(async () => { fail(new Error("offline")); await vi.dynamicImportSettled(); });
      expect(document.querySelector<HTMLTextAreaElement>("dialog textarea")!.value).toBe("x+y");
    } finally {
      vi.doUnmock("./FormulaDialog.tsx");
    }
    await act(async () => { button("Pokušaj ponovno")!.click(); });
    await act(async () => { await vi.dynamicImportSettled(); });
    expect(document.querySelector<HTMLTextAreaElement>("dialog textarea")!.value).toBe("x+y");
    expect(document.activeElement?.closest("dialog[open]")).toBeTruthy();
    await act(async () => { button("Potvrdi")!.click(); });
    expect(JSON.stringify(editor!.getJSON())).toContain("x+y");
  });
  it("inserts a block formula through the dialog into the v4 document", async () => {
    const { api } = await render(4, ["formula"]);
    expect(api().availability.enabled).toBe(true);
    await act(async () => { api().open("block"); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await type("\\frac{a}{b}");
    await act(async () => { button("Potvrdi")!.click(); });
    const found: string[] = [];
    editor!.state.doc.descendants((n) => { if (n.type.name === "formula") found.push(String(n.attrs.tex)); });
    expect(found).toEqual(["\\frac{a}{b}"]);
    expect(document.querySelector("dialog[open]")).toBeNull();
  });
  it("keeps the dialog open and the document unchanged for a formula over the limit", async () => {
    const { api } = await render(4, ["formula"]);
    await act(async () => { api().open("inline"); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await type("x".repeat(1001));
    expect(button("Potvrdi")?.hasAttribute("disabled")).toBe(true);
    expect(editor!.getJSON()).toEqual(expect.objectContaining({ content: [expect.objectContaining({ type: "paragraph" })] }));
    expect(JSON.stringify(editor!.getJSON())).not.toContain("inlineFormula");
  });
  it("offers nothing on a v3 work: disabled with a reason, and open() refuses", async () => {
    const { api } = await render(3, ["formula"]);
    expect(api().availability).toMatchObject({ enabled: false });
    expect(api().open("block")).toBe(false);
  });
  it("takes the tools from the work's profile (ef offers the formula tool)", async () => {
    expect(formulaToolsOf(null)).toEqual([]);
    expect(formulaToolsOf(profileById("ef-zavrsni"))).toEqual(["formula"]);
    expect(formulaToolsOf(profileById("df-opci"))).toEqual([]);
  });
  it("the tools the assignment really allows win over the profile's", () => {
    expect(formulaToolsOf(profileById("ef-zavrsni"), [])).toEqual([]);
    expect(formulaToolsOf(profileById("df-opci"), ["chem", "code"])).toEqual(["chem", "code"]);
    expect(formulaToolsOf(profileById("ef-zavrsni"), null)).toEqual(["formula"]);
  });
  it("offers formulas in a field without the formula tool (the default profile has none), but not chemistry", async () => {
    expect(defaultFormulaTools()).toEqual([]);
    const { api } = await render(4, defaultFormulaTools());
    expect(api().availability).toMatchObject({ enabled: true });
    expect(api().chem.enabled).toBe(false);
    expect(api().openChem()).toBe(false);
    await act(async () => { expect(api().open("inline")).toBe(true); });
  });
  it("ED-128: opens the inline dialog with \\ce{H2SO4} in a field with chemistry and saves it", async () => {
    const { api } = await render(4, ["chem"]);
    expect(api().chem.enabled).toBe(true);
    await act(async () => { api().openChem(); });
    await act(async () => { await vi.dynamicImportSettled(); });
    expect(document.querySelector("textarea")!.value).toBe("\\ce{H2SO4}");
    await act(async () => { button("Potvrdi")!.click(); });
    const found: string[] = [];
    editor!.state.doc.descendants((n) => { if (n.type.name === "inlineFormula") found.push(String(n.attrs.tex)); });
    expect(found).toEqual(["\\ce{H2SO4}"]);
  });
  it("ED-128: no chemistry in a field without the chem tool", async () => {
    const { api } = await render(4, ["formula"]);
    expect(api().chem).toMatchObject({ enabled: false, reason: "Područje ovog rada ne nudi kemijske formule." });
    expect(api().openChem()).toBe(false);
  });
});

// ED-POB-95: the small field beside a formula that was clicked.
describe("small formula field", () => {
  const clickFormula = async () => {
    let pos = -1;
    editor!.state.doc.descendants((node, at) => { if (node.type.name === "formula") pos = at; });
    const node = editor!.state.doc.nodeAt(pos)!;
    await act(async () => {
      editor!.view.someProp("handleClickOn", (f) => f(editor!.view, pos, node, pos, { button: 0 } as never, true));
    });
  };
  const small = () => document.querySelector<HTMLElement>("[data-formula-field]");
  const input = () => small()!.querySelector("textarea")!;
  const write = async (value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input(), value);
      input().dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const key = async (name: string) => { await act(async () => { input().dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true })); }); };
  const tex = () => { let found = ""; editor!.state.doc.descendants((node) => { if (node.type.name === "formula") found = node.attrs.tex; }); return found; };
  const setUp = async () => {
    const { api } = await render(4, ["formula"]);
    await act(async () => { editor!.commands.insertFormula("x^2"); });
    await clickFormula();
    return api;
  };

  it("draws while typing and writes only when confirmed", async () => {
    await setUp();
    await write("x^3");
    expect(small()!.querySelector("math")!.textContent).toContain("3");
    expect(tex()).toBe("x^2");
    await key("Enter");
    expect(tex()).toBe("x^3");
    expect(small()).toBeNull();
  });

  it("Escape leaves the formula as it was", async () => {
    await setUp();
    await write("y");
    await key("Escape");
    expect(tex()).toBe("x^2");
    expect(small()).toBeNull();
  });

  it("says what is wrong and keeps the text", async () => {
    await setUp();
    await write("\\frac{1}{");
    await key("Enter");
    expect(small()!.textContent).toContain("Nedostaje zatvorena vitičasta zagrada }.");
    expect(tex()).toBe("x^2");
  });

  it("hands what was begun over to the window", async () => {
    await setUp();
    await write("a+b");
    await act(async () => { button("Otvori u prozoru")!.click(); });
    await act(async () => { await vi.dynamicImportSettled(); });
    expect(small()).toBeNull();
    expect(document.querySelector<HTMLTextAreaElement>("dialog textarea")!.value).toBe("a+b");
  });
});

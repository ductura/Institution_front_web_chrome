// @vitest-environment jsdom
// ED-84: Tablica u studentskom editoru. Samo v4 rad nudi umetanje; unos „redak po retku, stupci odvojeni znakom |”
// postaje tablica koju prihvaća validator v4, a neispravan unos nikad ne mijenja dokument.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { useTableHost, type TableHostApi } from "./TableHost";
import { tableHr } from "./messages.hr";
import { parseCells, tableInputOf } from "./table-commands";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const empty = { type: "doc", content: [{ type: "paragraph" }] } as JSONContent;

let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
const cleanup = () => { act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; root = null; mount = null; document.body.innerHTML = ""; };
afterEach(cleanup);

async function render(version: 3 | 4, editable = true) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor(version === 4
    ? { element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: empty, editable }
    : { element, extensions: createEditorExtensionsV3(), content: empty, editable });
  let latest!: TableHostApi;
  const Harness = () => { latest = useTableHost(editor, version); return createElement("div", null, latest.dialog); };
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(Harness)); });
  return () => latest;
}

const tables = () => (editor!.getJSON().content ?? []).filter((n) => n.type === "table");
const field = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, value);
  act(() => { element.dispatchEvent(new Event("input", { bubbles: true })); });
}
const button = (label: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === label)!;

describe("parseCells and tableInputOf", () => {
  it("reads rows and columns, trims cells and pads short rows", () => {
    expect(parseCells("\nGodina | Broj\n2024 | 12\n2025\n\n")).toEqual([["Godina", "Broj"], ["2024", "12"], ["2025", ""]]);
  });

  it("has no table without a single filled cell", () => {
    expect(parseCells("")).toBeNull();
    expect(parseCells(" | \n | ")).toBeNull();
  });

  it("leaves out an empty title and source and keeps the header choice", () => {
    expect(tableInputOf({ cells: "a | b", header: false, title: "  ", source: "" })).toEqual({ rows: [["a", "b"]], header: false });
    expect(tableInputOf({ cells: "a | b", header: true, title: " Prihodi ", source: "izrada autora" }))
      .toEqual({ rows: [["a", "b"]], header: true, title: "Prihodi", source: "izrada autora" });
  });

  it("refuses what the v4 validator refuses", () => {
    expect(tableInputOf({ cells: "a", header: true, title: "x".repeat(501), source: "" })).toBeNull();
    expect(tableInputOf({ cells: "a".repeat(1001), header: true, title: "", source: "" })).toBeNull();
    expect(tableInputOf({ cells: Array.from({ length: 1501 }, () => "a | b").join("\n"), header: true, title: "", source: "" })).toBeNull();
  });
});

describe("useTableHost", () => {
  it("offers Tablica only for a v4 work that can be edited", async () => {
    expect((await render(4))().availability.enabled).toBe(true);
    cleanup();
    const v3 = await render(3);
    expect(v3().availability).toEqual({ enabled: false, reason: tableHr.disabledSchema });
    expect(v3().open()).toBe(false);
    cleanup();
    const locked = await render(4, false);
    expect(locked().availability).toEqual({ enabled: false, reason: tableHr.disabledReadOnly });
    expect(locked().open()).toBe(false);
  });

  it("inserts the table from the dialog", async () => {
    const api = await render(4);
    await act(async () => { api().open(); });
    expect(button(tableHr.confirm).disabled).toBe(true);
    type(field<HTMLTextAreaElement>("[data-table-cells]"), "Godina | Broj\n2024 | 12");
    type(field<HTMLInputElement>(`input[placeholder="${tableHr.sourcePlaceholder}"]`), "izrada autora");
    expect(button(tableHr.confirm).disabled).toBe(false);
    await act(async () => { button(tableHr.confirm).click(); });
    expect(tables()).toHaveLength(1);
    expect(tables()[0]!.attrs).toMatchObject({ rows: [["Godina", "Broj"], ["2024", "12"]], header: true, source: "izrada autora" });
    expect(document.querySelector("[data-table-cells]")).toBeNull();
  });

  it("changes nothing when the dialog is cancelled", async () => {
    const api = await render(4);
    await act(async () => { api().open(); });
    type(field<HTMLTextAreaElement>("[data-table-cells]"), "a | b");
    await act(async () => { button(tableHr.cancel).click(); });
    expect(tables()).toHaveLength(0);
    expect(document.querySelector("[data-table-cells]")).toBeNull();
  });
});

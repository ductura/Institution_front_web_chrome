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
import { TableDialog } from "./TableDialog";
import { MAX_FIGURE_TEXT_CODE_POINTS, MAX_TABLE_CELLS, cellCountOf, parseCells, tableInputOf } from "./table-commands";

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

  it("makes an empty table of the asked size and keeps asked rows that are still empty", () => {
    const draft = { cells: "", header: true, title: "", source: "" };
    expect(tableInputOf(draft)).toBeNull();
    expect(tableInputOf(draft, { rows: 2, columns: 1 })).toEqual({ rows: [[""], [""]], header: true });
    expect(tableInputOf({ ...draft, cells: "a\n\n" }, { rows: 3, columns: 1 })).toEqual({ rows: [["a"], [""], [""]], header: true });
    expect(tableInputOf({ ...draft, cells: "a".repeat(1001) }, { rows: 2, columns: 2 })).toBeNull();
    expect(tableInputOf(draft, { rows: MAX_TABLE_CELLS, columns: 2 })).toBeNull();
  });

  it("refuses what the v4 validator refuses", () => {
    expect(tableInputOf({ cells: "a", header: true, title: "x".repeat(MAX_FIGURE_TEXT_CODE_POINTS + 1), source: "" })).toBeNull();
    expect(tableInputOf({ cells: "a".repeat(1001), header: true, title: "", source: "" })).toBeNull();
    expect(tableInputOf({ cells: Array.from({ length: 1501 }, () => "a | b").join("\n"), header: true, title: "", source: "" })).toBeNull();
  });

  it("refuses an oversized rectangle before padding it and still counts its cells", () => {
    const wide = ["a" + " |".repeat(2999), ...Array.from({ length: 2999 }, () => "b")].join("\n");
    expect(parseCells(wide)).toBeNull();
    expect(cellCountOf(wide)).toBe(3000 * 3000);
    expect(cellCountOf("a | b\nc")).toBe(4);
    expect(cellCountOf(" | ")).toBe(0);
  });

  it("counts and refuses a paste of hundreds of thousands of rows without throwing", () => {
    const tall = Array.from({ length: 200_000 }, () => "a").join("\n");
    expect(() => parseCells(tall)).not.toThrow();
    expect(parseCells(tall)).toBeNull();
    expect(cellCountOf(tall)).toBe(200_000);
    expect(tableInputOf({ cells: tall, header: true, title: "", source: "" })).toBeNull();
  });

  it("skips hundreds of thousands of blank edge lines in linear time", () => {
    const blank = "\n".repeat(300_000);
    const padded = `${blank}Godina | Broj\n2024 | 12${blank}`;
    const started = performance.now();
    expect(parseCells(padded)).toEqual([["Godina", "Broj"], ["2024", "12"]]);
    expect(cellCountOf(padded)).toBe(4);
    expect(parseCells(blank)).toBeNull();
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("TableDialog", () => {
  it("stays open and keeps the input when the editor refuses the table", async () => {
    let closed = false;
    const results: unknown[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(createElement(TableDialog, { open: true, onConfirm: (r) => { results.push(r); return false; }, onClose: () => { closed = true; } }));
    });
    type(field<HTMLTextAreaElement>("[data-table-cells]"), "Godina | Broj");
    await act(async () => { button(tableHr.confirm).click(); });
    expect(results).toEqual([{ rows: [["Godina", "Broj"]], header: true }]);
    expect(closed).toBe(false);
    expect(field<HTMLTextAreaElement>("[data-table-cells]").value).toBe("Godina | Broj");
    expect(document.body.textContent).toContain(tableHr.refused);
    type(field<HTMLTextAreaElement>("[data-table-cells]"), "Godina | Broj | Udio");
    expect(document.body.textContent).not.toContain(tableHr.refused);
  });

  it("names the limit that a long title or too many cells break", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(TableDialog, { open: true, onConfirm: () => true, onClose: () => {} })); });
    type(field<HTMLTextAreaElement>("[data-table-cells]"), "a");
    type(document.querySelectorAll<HTMLInputElement>("input[type=text], input:not([type])")[0]!, "x".repeat(MAX_FIGURE_TEXT_CODE_POINTS + 1));
    expect(document.body.textContent).toContain(tableHr.tooLong(MAX_FIGURE_TEXT_CODE_POINTS + 1, MAX_FIGURE_TEXT_CODE_POINTS));
    type(document.querySelectorAll<HTMLInputElement>("input[type=text], input:not([type])")[0]!, "");
    type(field<HTMLTextAreaElement>("[data-table-cells]"), Array.from({ length: MAX_TABLE_CELLS / 2 + 1 }, () => "a | b").join("\n"));
    expect(document.body.textContent).toContain(tableHr.tooMany(MAX_TABLE_CELLS));
    expect(button(tableHr.confirm).disabled).toBe(true);
  });
});

describe("drawn table", () => {
  it("shows the title above the table and the source below it", async () => {
    await render(4);
    editor!.chain().insertTable({ rows: [["a", "b"]], header: false, title: "Prihodi", source: "izrada autora" }).run();
    const html = editor!.getHTML();
    expect(html).toMatch(/<table><caption>Prihodi<\/caption><tbody>/);
    expect(html).toMatch(/<\/table><p data-table-source="">Izvor: izrada autora<\/p>/);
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
    type(field<HTMLTextAreaElement>("[data-table-cells]"), "Godina | Broj\n2024 | 12");
    type(field<HTMLInputElement>(`input[placeholder="${tableHr.sourcePlaceholder}"]`), "izrada autora");
    expect(button(tableHr.confirm).disabled).toBe(false);
    await act(async () => { button(tableHr.confirm).click(); });
    expect(tables()).toHaveLength(1);
    expect(tables()[0]!.attrs).toMatchObject({ rows: [["Godina", "Broj"], ["2024", "12"]], header: true, source: "izrada autora" });
    expect(document.querySelector("[data-table-cells]")).toBeNull();
  });

  it("inserts an empty 3 x 3 table at once and follows the row and column fields", async () => {
    const api = await render(4);
    await act(async () => { api().open(); });
    expect(field<HTMLInputElement>("[data-table-rows]").value).toBe("3");
    expect(field<HTMLInputElement>("[data-table-columns]").value).toBe("3");
    expect(button(tableHr.confirm).disabled).toBe(false);
    type(field<HTMLInputElement>("[data-table-rows]"), "2");
    type(field<HTMLInputElement>("[data-table-columns]"), "1");
    expect(field<HTMLInputElement>("[data-table-rows]").value).toBe("2");
    await act(async () => { button(tableHr.confirm).click(); });
    expect(tables()).toHaveLength(1);
    expect(tables()[0]!.attrs).toMatchObject({ rows: [[""], [""]], header: true });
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

import { gridSizeOf, resizeGrid } from "./table-commands";
describe("grid size (ED-OGL-4)", () => {
  it("reads and resizes the grid keeping cells", () => {
    expect(gridSizeOf("a | b\n c | d | e")).toEqual({ rows: 2, columns: 3 });
    expect(resizeGrid("a | b\nc | d", 3, 1)).toBe("a\nc\n");
  });

  it("puts a pasted table in as one paste of the editor", async () => {
    await render(4);
    const events: unknown[] = [];
    editor!.on("transaction", ({ transaction }) => { if (transaction.docChanged) events.push(transaction.getMeta("uiEvent")); });
    const paste = (plain: string) => {
      const clipboardData = { getData: (type: string) => (type === "text/plain" ? plain : "") };
      const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData });
      act(() => { editor!.view.dom.dispatchEvent(event); });
      return event.defaultPrevented;
    };
    expect(paste("Mlin\tGodina\nOgledni\t1890")).toBe(true);
    expect(tables().map((table) => table.attrs!.rows)).toEqual([[["Mlin", "Godina"], ["Ogledni", "1890"]]]);
    expect(events).toEqual(["paste"]);
    expect(paste("samo tekst")).toBe(true);
    expect(tables()).toHaveLength(1);
  });
});

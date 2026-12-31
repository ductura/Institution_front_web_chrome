// @vitest-environment jsdom
// ED-84: Tablica u studentskom editoru. Samo v4 rad nudi umetanje; TABLICA-IZRADA: u rad ulazi prazna tablica odabrane
// veličine, a naslov, izvor i tekst upisuju se na listu.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { useTableHost, type TableHostApi } from "./TableHost";
import { tableHr } from "./messages.hr";
import { TableDialog } from "./TableDialog";
import { MAX_TABLE_CELLS } from "../../../../../editor-core/src/document/document/schema";
import { MAX_GRID_COLUMNS, MAX_GRID_ROWS, emptyTable, type TableSize } from "./table-commands";
import { selectedTableState, writeTable } from "./table-edit";
import { FILL_NAMES, TABLE_FILLS, recentFills, rememberFill } from "./table-fills";
import { loadTableTools } from "./useTableTools";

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
// The tools come in their own chunk (IDE-B1); these tests start with it loaded.
beforeAll(() => loadTableTools());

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

describe("the size of a new table", () => {
  it("is an empty table with a heading row, and never one the document would refuse", () => {
    expect(emptyTable({ rows: 2, columns: 3 })).toEqual({ rows: [["", "", ""], ["", "", ""]], header: true });
    expect(emptyTable({ rows: MAX_GRID_ROWS, columns: MAX_GRID_COLUMNS })!.rows).toHaveLength(MAX_GRID_ROWS);
    expect(emptyTable({ rows: MAX_TABLE_CELLS, columns: 2 })).toBeNull();
  });
});

const said = () => field("[data-table-size-said]").textContent;
const grid = () => field<HTMLButtonElement>("[data-table-grid]");
const square = (row: number, column: number) => field(`[data-square="${row},${column}"]`);
const press = (key: string) => act(() => { grid().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });

describe("TableDialog", () => {
  async function open(onConfirm: (size: TableSize) => boolean, onConvert?: () => void) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(TableDialog, { open: true, onConfirm, onConvert, onClose: () => { throw new Error("closed"); } })); });
  }

  it("follows the mouse over the squares, and a click asks for that size", async () => {
    const asked: TableSize[] = [];
    await open((size) => { asked.push(size); return true; });
    act(() => { square(4, 2).dispatchEvent(new Event("pointermove", { bubbles: true })); });
    expect(said()).toBe("4 × 2");
    expect(document.querySelectorAll("[data-on]")).toHaveLength(8);
    expect(grid().getAttribute("aria-label")).toBe("Umetni tablicu 4 × 2");
    act(() => { square(2, 5).click(); });
    expect(asked).toEqual([{ rows: 2, columns: 5 }]);
  });

  it("takes the size from the arrows, the counters and the fields, never outside 1–50 rows and 1–10 columns", async () => {
    const asked: TableSize[] = [];
    await open((size) => { asked.push(size); return true; });
    expect(document.activeElement).toBe(grid());
    press("ArrowDown"); press("ArrowRight"); press("ArrowRight"); press("ArrowUp"); press("ArrowUp");
    expect(said()).toBe("2 × 5");
    act(() => { grid().click(); });
    const rows = field<HTMLInputElement>('[data-table-size="rows"]'), columns = field<HTMLInputElement>('[data-table-size="columns"]');
    type(rows, "400"); type(columns, "0");
    expect(said()).toBe("50 × 1");
    const named = (label: string) => field<HTMLButtonElement>(`button[aria-label="${label}"]`);
    expect([named("Redak više").disabled, named("Stupac manje").disabled]).toEqual([true, true]);
    act(() => { named("Redak manje").click(); });
    act(() => { named("Stupac više").click(); });
    type(rows, "");
    expect(said()).toBe("49 × 2");
    act(() => { button(tableHr.confirm).click(); });
    expect(asked).toEqual([{ rows: 2, columns: 5 }, { rows: 49, columns: 2 }]);
  });

  it("stays open and says so when the editor refuses the table", async () => {
    await open(() => false);
    await act(async () => { button(tableHr.confirm).click(); });
    expect(document.body.textContent).toContain(tableHr.refused);
    press("ArrowDown");
    expect(document.body.textContent).not.toContain(tableHr.refused);
  });

  it("offers the selected text only when there is one", async () => {
    await open(() => true);
    expect(button(tableHr.fromText)).toBeUndefined();
    cleanup();
    let converted = 0;
    await open(() => true, () => { converted += 1; });
    act(() => { button(tableHr.fromText).click(); });
    expect(converted).toBe(1);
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

  it("puts an empty table in at one click, with the cursor in its first cell", async () => {
    const api = await render(4);
    await act(async () => { api().open(); });
    await act(async () => { square(2, 3).click(); });
    expect(document.querySelector("[data-table-grid]")).toBeNull();
    expect(tables()).toHaveLength(1);
    expect(tables()[0]!.attrs).toMatchObject({ rows: [["", "", ""], ["", "", ""]], header: true, title: null, source: null });
    expect(document.activeElement).toBe(field('[data-atom="table"] [data-row="0"][data-col="0"]'));
  });

  it("turns the selected text into the table through the one conversion", async () => {
    const api = await render(4);
    editor!.commands.insertContent("Grad; Broj");
    editor!.commands.selectAll();
    const targets: unknown[] = [];
    editor!.view.dom.addEventListener("ductura-convert", (event) => targets.push((event as CustomEvent).detail));
    await act(async () => { api().open(); });
    await act(async () => { button(tableHr.fromText).click(); });
    expect(targets).toEqual(["table"]);
    expect(tables()).toHaveLength(0);
  });

  it("changes nothing when the dialog is closed", async () => {
    const api = await render(4);
    await act(async () => { api().open(); });
    press("ArrowDown");
    await act(async () => { field<HTMLButtonElement>('dialog button[aria-label="Zatvori"]').click(); });
    expect(tables()).toHaveLength(0);
    expect(document.querySelector("[data-table-grid]")).toBeNull();
  });
});

describe("a table without a title and a source", () => {
  const places = () => [...document.querySelectorAll('[data-atom="table"] [data-empty-caption]')].map((place) => [place.tagName, place.getAttribute("data-empty-caption"), place.textContent]);

  it("shows their pale places on the sheet only, and none once they are written or the work is closed", async () => {
    await render(4);
    editor!.commands.insertTable({ rows: [["a"]] });
    expect(places()).toEqual([["CAPTION", "Naslov tablice", ""], ["P", "Izvor", ""]]);
    expect(editor!.getHTML()).not.toContain("empty-caption");
    act(() => { editor!.setEditable(false); });
    expect(places()).toEqual([]);
    act(() => { editor!.setEditable(true); });
    expect(places()).toHaveLength(2);
    let pos = -1;
    editor!.state.doc.descendants((node, at) => { if (node.type.name === "table") pos = at; });
    editor!.commands.updateBlockAtomAt(pos, { title: "Mlinovi" });
    expect(places()).toEqual([["P", "Izvor", ""]]);
  });
});

describe("writing a table back", () => {
  it("drops merges, cell fills and the header fill that are gone", async () => {
    await render(4);
    editor!.commands.insertTable({ rows: [["a", "b"], ["c", ""]], headerFill: "#fff3a3", cellFills: [{ row: 1, column: 0, color: "#d9f2d0" }],
      merges: [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }] } as never);
    let pos = -1;
    editor!.state.doc.descendants((node, at) => { if (node.type.name === "table") pos = at; });
    editor!.commands.setNodeSelection(pos);
    const stored = () => tables()[0]!.attrs!;
    expect(stored()).toMatchObject({ headerFill: "#fff3a3", cellFills: [{ row: 1, column: 0, color: "#d9f2d0" }], merges: [{ row: 1 }] });
    const { merges: _m, cellFills: _c, headerFill: _h, ...kept } = selectedTableState(editor)!;
    expect(writeTable(editor, kept)).toBe(true);
    expect([stored().merges ?? null, stored().cellFills ?? null, stored().headerFill ?? null]).toEqual([null, null, null]);
  });
});

describe("the colours", () => {
  it("are twelve, the first six as before, each named and readable under the dark text of the sheet", () => {
    expect(TABLE_FILLS.slice(0, 6)).toEqual(["#fff3a3", "#ffe9a8", "#d9f2d0", "#d6e8fb", "#f6d9e6", "#e6e6e6"]);
    expect(new Set(TABLE_FILLS.map((color) => FILL_NAMES[color])).size).toBe(12);
    const light = (color: string) => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    for (const color of TABLE_FILLS) expect((light(color) + 0.05) / (light("#191917") + 0.05)).toBeGreaterThan(4.5);
  });

  it("used last come first, once each and six at most", () => {
    for (const color of [...TABLE_FILLS.slice(0, 7), TABLE_FILLS[3], null]) rememberFill(color);
    expect(recentFills()).toEqual([3, 6, 5, 4, 2, 1].map((index) => TABLE_FILLS[index]));
  });
});

describe("a pasted table", () => {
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

  // ED-POB-11: "Zalijepi kao običan tekst" is the same paste with Shift held; the browser then hands over plain text only.
  it("makes no table of a paste asked for as plain text, and makes one again on the next ordinary paste", async () => {
    await render(4);
    const events: unknown[] = [];
    editor!.on("transaction", ({ transaction }) => { if (transaction.docChanged) events.push(transaction.getMeta("uiEvent")); });
    const paste = (shiftKey: boolean, plain: string) => {
      const key = { key: shiftKey ? "V" : "v", keyCode: 86, ctrlKey: true, shiftKey, bubbles: true, cancelable: true };
      const clipboardData = { getData: (type: string) => (type === "text/plain" ? plain : "") };
      act(() => {
        editor!.view.dom.dispatchEvent(new KeyboardEvent("keydown", key));
        editor!.view.dom.dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData }));
        editor!.view.dom.dispatchEvent(new KeyboardEvent("keyup", key));
      });
    };
    paste(true, "Mlin\tGodina\nOgledni\t1890");
    expect(tables()).toHaveLength(0);
    expect(editor!.getJSON().content!.map((node) => node.type)).toEqual(["paragraph", "paragraph"]);
    expect(editor!.getText({ blockSeparator: "\n" })).toBe("Mlin\tGodina\nOgledni\t1890");
    paste(true, "");
    paste(false, "Pila\tGodina\nOgledna\t1901");
    expect(tables()).toHaveLength(1);
    expect(events).toEqual(["paste", "paste"]);
  });
});

describe("All Tools size insertion", () => {
  it("uses the chosen row count, column count and heading, without opening the modal", async () => {
    const current = await render(4);
    act(() => { expect(current().insert(3, 2)).toBe(true); });
    expect(tables()).toHaveLength(1);
    expect(tables()[0]?.attrs).toMatchObject({ rows: [["",""],["",""],["",""]], header: true });
    expect(document.querySelector("dialog")).toBeNull();
  });
  it("rejects malformed, too large and stale insertions", async () => {
    const current = await render(4);
    for (const [r,c] of [[-1,2],[0,2],[2,0],[1.5,2],[2,-1],[2,1.5],[1,NaN],[Infinity,2],[3001,1]] as const) {
      expect(current().insert(r,c)).toBe(false);
    }
    const previous = current().insert;
    editor!.setEditable(false);
    expect(previous(1,1)).toBe(false);
    expect(tables()).toHaveLength(0);
    editor!.destroy();
    expect(previous(1,1)).toBe(false);
  });
  it("rejects v3", async () => {
    const current = await render(3);
    expect(current().insert(2,2)).toBe(false);
    expect(tables()).toHaveLength(0);
  });
});

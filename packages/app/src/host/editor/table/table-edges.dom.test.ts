// @vitest-environment jsdom
// ED-POB-87: rows and columns change place and are added on the table's own edges. Invented cells.
import { Editor } from "@tiptap/core";
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { TableSelectionBar } from "./TableSelectionBar";
import { tableHr } from "./messages.hr";
import { barItem, press } from "./table-bar.test-support";
import { moveAtCell, moveLines, selectedTableState, tableAfter } from "./table-edit";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const ROWS = [["Skupina", "Prije", "Poslije"], ["Prva", "12", "15"], ["Druga", "9", "11"]];
let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; document.body.innerHTML = ""; });

async function render(attrs: Record<string, unknown> = {}, editable = true, version = 4) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(), editable,
    content: { type: "doc", content: [{ type: "table", attrs: { rows: ROWS, header: true, stripes: false, landscape: false, ...attrs } }, { type: "paragraph" }] } });
  // Synthetic MouseEvents do not register an active hardware pointer in jsdom.
  for (const target of editor.view.dom.querySelectorAll('[data-atom="table"], [data-table-move]')) {
    Object.defineProperty(target, "setPointerCapture", { configurable: true, value: vi.fn() });
  }
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(TableSelectionBar, { editor, schemaVersion: version })); });
}
const cellAt = (row: number, column: number) => editor!.view.dom.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)!;
const chosen = () => [...editor!.view.dom.querySelectorAll<HTMLElement>("[data-range-cell]")].map((c) => `${c.dataset.row},${c.dataset.col}`);
const rowsNow = () => (editor!.getJSON().content![0]!.attrs as { rows: string[][] }).rows;
const key = async (name: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
  await act(async () => { document.activeElement!.dispatchEvent(event); });
  return event;
};
const focus = async (row: number, column: number) => { await act(async () => {
  cellAt(row, column).focus();
  const caret = document.getSelection()!;
  caret.selectAllChildren(cellAt(row, column));
  caret.collapseToEnd();
}); };
const edge = (kind: "move" | "add" | "insert", axis: "row" | "column") => editor!.view.dom.querySelector<HTMLElement>(`[data-table-${kind}="${axis}"]`)!;
const said = () => document.querySelector("[data-table-announce]")!.textContent;
const click = async (el: HTMLElement) => { await act(async () => {
  for (const type of ["pointerdown", "pointerup"]) el.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }));
  el.click();
}); };

describe("the edges of a table (ED-POB-87)", () => {
  it("Alt+Shift and an arrow move the row or column, and the caret goes with its cell", async () => {
    await render();
    await focus(1, 1);
    await key("ArrowDown", { altKey: true, shiftKey: true });
    expect(rowsNow()).toEqual([ROWS[0], ROWS[2], ROWS[1]]);
    expect(document.activeElement).toBe(cellAt(2, 1));
    expect(cellAt(2, 1).textContent).toBe("12");
    expect(said()).toBe(tableHr.rowMoved(3));
    await key("ArrowRight", { altKey: true, shiftKey: true });
    expect(rowsNow()).toEqual([["Skupina", "Poslije", "Prije"], ["Druga", "11", "9"], ["Prva", "15", "12"]]);
    expect(document.activeElement).toBe(cellAt(2, 2));
    expect(said()).toBe(tableHr.columnMoved(3));
    await key("z", { ctrlKey: true });
    await key("z", { ctrlKey: true });
    expect(rowsNow()).toEqual(ROWS);
  });

  it("the header stays the first row, and the reason is said", async () => {
    await render();
    await focus(1, 0);
    await key("ArrowUp", { altKey: true, shiftKey: true });
    expect(rowsNow()).toEqual(ROWS);
    expect(said()).toBe(tableHr.moveRefused);
    expect(edge("move", "row").hidden).toBe(false);
    await focus(0, 0);
    expect(edge("move", "row").hidden).toBe(true);
    expect(edge("move", "column").hidden).toBe(false);
  });

  it("colours and merged cells go with their lines", async () => {
    const table = { rows: [["a", "b"], ["c", "d"], ["e", ""], ["f", "g"]], header: false, stripes: false, landscape: false,
      cellFills: [{ row: 0, column: 1, color: "#fff3a3" }], merges: [{ row: 2, column: 0, rowSpan: 1, columnSpan: 2 }] };
    expect(moveLines(table, { axis: "row", at: 0, border: 3 })).toEqual({ ...table, rows: [["c", "d"], ["e", ""], ["a", "b"], ["f", "g"]],
      cellFills: [{ row: 2, column: 1, color: "#fff3a3" }], merges: [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }] });
    // The merged cell ties both columns together, so there is nowhere to go.
    expect(moveLines(table, { axis: "column", at: 0, border: 2 })).toBeNull();
    expect(moveAtCell(table, "columnRight", { row: 0, column: 0 })).toBeNull();
    expect(moveAtCell(table, "rowDown", { row: 0, column: 1 })!.cell).toEqual({ row: 1, column: 1 });
  });

  it("the plus adds a last row or column of this table, though the cursor is elsewhere", async () => {
    await render();
    await act(async () => { cellAt(0, 0).dispatchEvent(Object.assign(new MouseEvent("pointermove", { bubbles: true }), { pointerType: "mouse" })); });
    await click(edge("add", "row"));
    expect(rowsNow()).toEqual([...ROWS, ["", "", ""]]);
    expect(document.activeElement).toBe(cellAt(3, 0));
    await click(edge("add", "column"));
    expect(rowsNow()[0]).toEqual([...ROWS[0]!, ""]);
    expect(document.activeElement).toBe(cellAt(0, 3));
  });

  /** jsdom draws nothing: every cell is 100 x 30, the grid begins at 50, 50. */
  function measured() {
    const box = (x: number, y: number, w: number, h: number) => new DOMRect(x, y, w, h);
    const rows = rowsNow();
    for (const cell of editor!.view.dom.querySelectorAll<HTMLElement>("[data-row]")) {
      cell.getBoundingClientRect = () => box(50 + Number(cell.dataset.col) * 100, 50 + Number(cell.dataset.row) * 30, 100, 30);
    }
    editor!.view.dom.querySelector("tbody")!.getBoundingClientRect = () => box(50, 50, rows[0]!.length * 100, rows.length * 30);
  }
  const mouse = async (target: Element, clientX: number, clientY: number) => { await act(async () => {
    target.dispatchEvent(Object.assign(new MouseEvent("pointermove", { bubbles: true, clientX, clientY }), { pointerType: "mouse" }));
  }); };

  it("the plus between two lines puts a line at that border, and never above the header", async () => {
    await render();
    measured();
    await mouse(cellAt(1, 0), 60, 108);
    expect(edge("insert", "row").hidden).toBe(false);
    expect(edge("move", "row").hidden).toBe(true);
    await click(edge("insert", "row"));
    expect(rowsNow()).toEqual([ROWS[0], ROWS[1], ["", "", ""], ROWS[2]]);
    expect(document.activeElement).toBe(cellAt(2, 0));
    measured();
    // The middle of a row, and the text of a cell away from the edges, have no plus.
    await mouse(cellAt(1, 0), 60, 95);
    expect(edge("insert", "row").hidden).toBe(true);
    expect(edge("move", "row").hidden).toBe(false);
    await mouse(cellAt(1, 1), 200, 110);
    expect(edge("insert", "row").hidden).toBe(true);
    // The top of the header is a border of columns only.
    await mouse(cellAt(0, 0), 52, 51);
    expect(edge("insert", "row").hidden).toBe(true);
    expect(edge("insert", "column").hidden).toBe(false);
    await click(edge("insert", "column"));
    expect(rowsNow()[0]).toEqual(["", ...ROWS[0]!]);
    expect(said()).toBe(tableHr.columnFirst);
    expect(document.activeElement).toBe(cellAt(0, 0));
  });

  it("no plus stands where a merged cell crosses the border", async () => {
    await render({ merges: [{ row: 1, column: 0, rowSpan: 2, columnSpan: 1 }], rows: [ROWS[0], ["Prva", "12", "15"], ["", "9", "11"]] });
    measured();
    await mouse(cellAt(1, 0), 60, 110);
    expect(edge("insert", "row").hidden).toBe(true);
  });

  it("a click on a handle chooses the whole line, for the actions of the bar", async () => {
    await render();
    await focus(1, 2);
    await click(edge("move", "column"));
    expect(chosen()).toEqual(["0,2", "1,2", "2,2"]);
    await press("Ukloni stupac");
    expect(rowsNow()).toEqual(ROWS.map((row) => row.slice(0, 2)));
  });

  it("the menus of the bar move the line too, and what cannot move stays there unavailable", async () => {
    await render();
    await focus(2, 1);
    await press(tableHr.moveRowUp);
    expect(rowsNow()).toEqual([ROWS[0], ROWS[2], ROWS[1]]);
    expect(said()).toBe(tableHr.rowMoved(2));
    expect(document.activeElement).toBe(cellAt(1, 1));
    expect((await barItem(tableHr.moveRowUp))?.getAttribute("aria-disabled")).toBe("true");
    await press(tableHr.moveColumnLeft);
    expect(rowsNow().map((row) => row[0])).toEqual(["Prije", "9", "12"]);
    expect((await barItem(tableHr.moveColumnLeft))?.getAttribute("aria-disabled")).toBe("true");
    expect((await barItem(tableHr.moveColumnRight))?.getAttribute("aria-disabled")).toBeNull();
  });

  const widthsNow = () => (editor!.getJSON().content![0]!.attrs as { columnWidths?: number[] | null }).columnWidths;
  const point = async (type: string, target: Element, clientX: number, extra: MouseEventInit = {}) => { await act(async () => {
    target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY: 95, ...extra }), { pointerType: "mouse", pointerId: 1 }));
  }); };

  it("the border between two columns is dragged; one undo takes it back", async () => {
    await render({}, true, 5);
    measured();
    const table = editor!.view.dom.querySelector('[data-atom="table"]')!;
    await point("pointermove", cellAt(1, 0), 148);
    expect(table.hasAttribute("data-table-grip")).toBe(true);
    await point("pointerdown", cellAt(1, 0), 148);
    await point("pointermove", cellAt(1, 1), 198, { buttons: 1 });
    expect(widthsNow()).toBeNull();
    await point("pointerup", cellAt(1, 1), 198);
    expect(widthsNow()).toEqual([150, 50, 100]);
    expect(rowsNow()).toEqual(ROWS);
    expect([...table.querySelectorAll("col")].map((col) => col.style.width)).toEqual(["50%", "16.667%", "33.333%"]);
    expect(said()).toBe(tableHr.widthsChanged);
    // What is typed afterwards keeps the widths.
    await focus(1, 1);
    await act(async () => { cellAt(1, 1).textContent = "13"; cellAt(1, 1).dispatchEvent(new Event("input", { bubbles: true })); });
    expect(rowsNow()[1]![1]).toBe("13");
    expect(widthsNow()).toEqual([150, 50, 100]);
    await key("z", { ctrlKey: true });
    await key("z", { ctrlKey: true });
    expect(widthsNow()).toBeNull();
    expect(table.querySelector("col")).toBeNull();
  });

  it("Escape gives up, and a press away from a border or in a v4 table changes no width", async () => {
    await render({}, true, 5);
    measured();
    await point("pointerdown", cellAt(1, 0), 148);
    await point("pointermove", cellAt(1, 1), 198, { buttons: 1 });
    await key("Escape");
    await point("pointerup", cellAt(1, 1), 198);
    expect(widthsNow()).toBeNull();
    await point("pointerdown", cellAt(1, 1), 200);
    await point("pointermove", cellAt(1, 2), 280, { buttons: 1 });
    await point("pointerup", cellAt(1, 2), 280);
    expect(widthsNow()).toBeNull();
  });

  it("a v4 table offers no widths", async () => {
    await render();
    measured();
    await focus(1, 1);
    await point("pointermove", cellAt(1, 0), 148);
    expect(document.querySelector("[data-table-grip]")).toBeNull();
    expect(await barItem(tableHr.widen)).toBeFalsy();
  });

  it("the menu widens, narrows and evens the columns", async () => {
    await render({ columnWidths: [100, 100, 100] }, true, 5);
    await focus(1, 1);
    await press(tableHr.widen);
    expect(widthsNow()).toEqual([100, 110, 90]);
    await focus(1, 2);
    await press(tableHr.widen);
    expect(widthsNow()).toEqual([100, 100, 100]);
    await press(tableHr.narrow);
    expect(widthsNow()).toEqual([100, 110, 90]);
    await press(tableHr.evenWidths);
    expect(widthsNow()).toEqual([100, 100, 100]);
  });

  it("the widths follow their columns", () => {
    const table = { rows: ROWS, header: true, stripes: false, landscape: false, columnWidths: [150, 50, 100] };
    const one = (column: number) => ({ row: 0, column, rowSpan: 1, columnSpan: 1 });
    expect(moveLines(table, { axis: "column", at: 0, border: 3 })!.columnWidths).toEqual([50, 100, 150]);
    expect(moveLines(table, { axis: "row", at: 1, border: 3 })!.columnWidths).toEqual([150, 50, 100]);
    expect(tableAfter(table, "columnAdd", { row: 0, column: 1 }, one(1)).columnWidths).toEqual([150, 50, 100, 100]);
    expect(tableAfter(table, "columnBefore", { row: 0, column: 0 }, one(0)).columnWidths).toEqual([100, 150, 50, 100]);
    expect(tableAfter(table, "columnDelete", { row: 0, column: 2 }, one(2)).columnWidths).toEqual([150, 50]);
    expect(tableAfter(table, "rowDelete", { row: 1, column: 0 }, one(0)).columnWidths).toEqual([150, 50, 100]);
  });

  it("stands outside the document and outside the grid's one tab stop, and only while the work can be changed", async () => {
    await render();
    await focus(1, 1);
    const table = editor!.view.dom.querySelector<HTMLElement>('[data-atom="table"]')!;
    expect(table.textContent).toBe(ROWS.flat().join(""));
    expect([...table.querySelectorAll<HTMLElement>("[data-table-edges] button")].every((b) => b.tabIndex === -1 && b.getAttribute("aria-label"))).toBe(true);
    expect(editor!.getHTML()).not.toContain("data-table-edges");
    const result = await axe.run(table, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
    await act(async () => { editor!.setEditable(false); });
    expect(table.querySelector<HTMLElement>("[data-table-edges]")!.hidden).toBe(true);
    expect(selectedTableState(editor)?.rows).toEqual(ROWS);
  });
});

// @vitest-environment jsdom
// ED-POB-65: the line between two columns dragged on the sheet, in a v5 editor. jsdom has no layout: the boxes are given.
import { Editor } from "@tiptap/core";
import { undo } from "@tiptap/pm/history";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { rectOf, selectedTableState, tableAfter, writeTable, type TableTarget } from "./table-edit";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; document.body.replaceChildren(); });

const WIDTH = 600;
const box = (left: number, width: number) => ({ left, right: left + width, top: 0, bottom: 40, width, height: 40, x: left, y: 0 }) as DOMRect;

function open(columns = 3, attrs: Record<string, unknown> = {}, version = 5, editable = true): HTMLElement {
  const rows = [0, 1].map((r) => Array.from({ length: columns }, (_, c) => `${r}${c}`));
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({
    element, enableCoreExtensions: V4_CORE_EXTENSIONS, editable, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "table", attrs: { rows, header: true, stripes: false, landscape: false, ...attrs } }, { type: "paragraph" }] },
  });
  return element.querySelector<HTMLElement>('[data-atom="table"]')!;
}
const node = () => editor!.state.doc.firstChild!;
const widths = () => node().attrs.columnWidths as number[] | null;
const drawn = (dom: HTMLElement) => [...dom.querySelectorAll<HTMLElement>("col")].map((col) => col.style.width);

/** Lays the table out by the widths of the document. */
function lay(dom: HTMLElement): void {
  const own = widths() ?? Array<number>(node().attrs.rows[0].length).fill(100);
  const total = own.length * 100, at = (c: number) => (own.slice(0, c).reduce((a, b) => a + b, 0) / total) * WIDTH;
  for (const part of [dom, dom.querySelector("table")!, dom.querySelector("tbody")!]) part.getBoundingClientRect = () => box(0, WIDTH);
  for (const cell of dom.querySelectorAll<HTMLTableCellElement>("td, th")) {
    const c = Number(cell.dataset["col"]);
    cell.getBoundingClientRect = () => box(at(c), at(c + cell.colSpan) - at(c));
  }
}
const cell = (dom: HTMLElement, r: number, c: number) => dom.querySelector<HTMLElement>(`[data-row="${r}"][data-col="${c}"]`)!;
function pointer(target: Element, name: string, clientX: number, more: Record<string, unknown> = {}): Event {
  const { pointerType = "mouse", ...init } = more;
  const event = Object.assign(new MouseEvent(name, { bubbles: true, cancelable: true, clientX, buttons: name === "pointerup" ? 0 : 1, ...init }), { pointerId: 1, pointerType });
  target.dispatchEvent(event);
  return event;
}
function drag(dom: HTMLElement, from: number, to: number, column = 0): void {
  lay(dom);
  pointer(cell(dom, 0, column), "pointerdown", from);
  pointer(cell(dom, 0, column), "pointermove", to);
  pointer(cell(dom, 0, column), "pointerup", to);
}

describe("the line between two columns", () => {
  it("shows under the mouse, and not at the edges of the table or inside a cell", () => {
    const dom = open();
    lay(dom);
    const over = (c: number, x: number) => { pointer(cell(dom, 0, c), "pointermove", x, { buttons: 0 }); return dom.querySelector("[data-column-line]") !== null; };
    expect(over(0, 198)).toBe(true);
    expect(over(1, 203)).toBe(true);
    expect(over(0, 100)).toBe(false);
    expect(over(0, 1)).toBe(false);
    expect(over(2, 599)).toBe(false);
  });

  it("is dragged: the table follows at once, the document changes once and one undo takes it back", () => {
    const dom = open();
    let changes = 0;
    editor!.on("update", () => { changes += 1; });
    lay(dom);
    expect(pointer(cell(dom, 0, 0), "pointerdown", 199).defaultPrevented).toBe(true);
    pointer(cell(dom, 0, 0), "pointermove", 239);
    pointer(cell(dom, 0, 0), "pointermove", 259);
    expect(drawn(dom)).toHaveLength(3);
    expect(changes).toBe(0);
    pointer(cell(dom, 0, 0), "pointerup", 259);
    expect(widths()).toEqual([130, 70, 100]);
    expect(changes).toBe(1);
    expect(dom.querySelector("[data-column-line]")).toBeNull();
    undo(editor!.state, editor!.view.dispatch);
    expect(widths()).toBeNull();
    expect(drawn(dom)).toEqual([]);
  });

  it("chooses no cells while it is dragged", () => {
    const dom = open();
    lay(dom);
    pointer(cell(dom, 0, 0), "pointerdown", 199);
    pointer(cell(dom, 1, 2), "pointermove", 420);
    expect(dom.querySelector("[data-range-cell]")).toBeNull();
    pointer(dom, "pointerup", 420);
  });

  it("stops where the next column would become too narrow to read", () => {
    const dom = open();
    drag(dom, 199, 900);
    expect(widths()![1]! * (WIDTH / 300)).toBeGreaterThanOrEqual(28);
    expect(widths()![2]).toBe(100);
  });

  it("back at equal columns stores nothing", () => {
    const dom = open(3, { columnWidths: [130, 70, 100] });
    expect(drawn(dom)[0]).toMatch(/^43\.3/u);
    drag(dom, 259, 201);
    expect(widths()).toBeNull();
  });

  it("Escape gives up and leaves the table as it was", () => {
    const dom = open(3, { columnWidths: [130, 70, 100] });
    const before = editor!.state.doc, shown = drawn(dom);
    lay(dom);
    pointer(cell(dom, 0, 0), "pointerdown", 259);
    pointer(cell(dom, 0, 0), "pointermove", 220);
    expect(drawn(dom)).not.toEqual(shown);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    pointer(cell(dom, 0, 0), "pointerup", 220);
    expect(drawn(dom)).toEqual(shown);
    expect(editor!.state.doc).toBe(before);
  });

  // A browser names the table and not the cell while the pointer is captured.
  it.each([["cell", false], ["table", true]])("a double click on the line, seen on the %s, makes the column as wide as its text", (_, captured) => {
    const dom = open();
    lay(dom);
    if (captured) { pointer(cell(dom, 0, 0), "pointerdown", 199); pointer(dom, "pointerup", 199); }
    const real = Range.prototype.getBoundingClientRect;
    Range.prototype.getBoundingClientRect = () => box(0, 90);
    for (const c of dom.querySelectorAll("td, th")) Object.defineProperty(c, "offsetWidth", { value: 200 });
    (captured ? dom : cell(dom, 0, 0)).dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: 199 }));
    Range.prototype.getBoundingClientRect = real;
    expect(widths()![0]).toBeGreaterThanOrEqual(45);
    expect(widths()![0]).toBeLessThan(60);
    expect(Math.abs(widths()![1]! - widths()![2]!)).toBeLessThanOrEqual(1);
  });

  it.each([
    ["a v4 work, which has no place for widths", () => open(3, {}, 4), {}],
    ["a table that cannot be edited", () => open(3, {}, 5, false), {}],
    ["a finger, which scrolls the sheet", () => open(), { pointerType: "touch" }],
  ])("is not taken hold of in %s", (_, make, more) => {
    const dom = make();
    const before = editor!.state.doc;
    lay(dom);
    pointer(cell(dom, 0, 0), "pointerdown", 199, more);
    pointer(cell(dom, 0, 0), "pointermove", 259, more);
    pointer(cell(dom, 0, 0), "pointerup", 259, more);
    expect(editor!.state.doc).toBe(before);
    expect(drawn(dom)).toEqual([]);
  });

  it("an inner line of a merged cell is no line", () => {
    const dom = open(3, { merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }], rows: [["a", "", "b"], ["c", "d", "e"]] });
    lay(dom);
    pointer(cell(dom, 0, 0), "pointermove", 200, { buttons: 0 });
    expect(dom.querySelector("[data-column-line]")).toBeNull();
    pointer(cell(dom, 0, 0), "pointermove", 399, { buttons: 0 });
    expect(dom.querySelector("[data-column-line]")).not.toBeNull();
  });
});

describe("the widths follow the columns", () => {
  const target = (): TableTarget => ({ pos: 0, attrs: node().attrs }) as TableTarget;
  const act = (action: "columnAdd" | "columnDelete" | "rowAdd", column: number) => {
    const at = { row: 1, column };
    return writeTable(editor, tableAfter(selectedTableState(editor, target())!, action, at, rectOf(at, at)), target());
  };

  it("through a new column, a deleted one and a new row", () => {
    const dom = open(3, { columnWidths: [150, 50, 100] });
    expect(act("columnAdd", 0)).toBe(true);
    expect(widths()).toEqual([150, 100, 50, 100]);
    expect(drawn(dom)).toHaveLength(4);
    expect(act("columnDelete", 1)).toBe(true);
    expect(widths()).toEqual([150, 50, 100]);
    expect(act("rowAdd", 0)).toBe(true);
    expect(widths()).toEqual([150, 50, 100]);
    expect(act("columnDelete", 2)).toBe(true);
    expect(widths()).toEqual([150, 50]);
  });

  it("refuses widths the document would not take", () => {
    open();
    for (const columnWidths of [[100, 100], [5, 195, 100], [100, 100, 101], "x"]) expect(editor!.commands.updateBlockAtomAt(0, { columnWidths })).toBe(false);
    expect(widths()).toBeNull();
  });
});

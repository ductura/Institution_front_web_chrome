// @vitest-environment jsdom
// ED-OGL-4 "Uredi tablicu" acts on the cell that holds the cursor, as the sample's `tableOps` does (tools.js): the row under it, the
// column right of it, that row, that column. It used to add and take off the LAST row or column, with the text in it. Invented cells.
import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { useTableHost, type TableHostApi } from "./TableHost";
import { trackTextFocus } from "../text-focus";
import { tableHr } from "./messages.hr";
import { loadTableTools } from "./useTableTools";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

type Fields = { rows: string[][]; header: boolean; merges?: { row: number; column: number; rowSpan: number; columnSpan: number }[] };
const table = (rows: string[][], extra: Partial<Fields> = {}): JSONContent => ({ type: "table", attrs: { rows, header: true, stripes: false, landscape: false, ...extra } });
const GRID = [["a1", "b1", "c1"], ["a2", "b2", "c2"], ["a3", "b3", "c3"]];

let editor: Editor;
let root: Root;
let api: TableHostApi;
// The tools come in their own chunk (IDE-B1); these tests start with it loaded. The first, cold import of that chunk can take
// longer than the default hook limit on a busy CI shard (forks pool), so the hook has its own.
beforeAll(() => loadTableTools(), 60_000);

afterEach(() => { act(() => root.unmount()); editor.destroy(); document.body.innerHTML = ""; });

async function render(...tables: JSONContent[]) {
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [...tables, { type: "paragraph", content: [{ type: "text", text: "Odlomak." }] }] } });
  const Harness = () => { api = useTableHost(editor, 4); return createElement("div", null, api.dialog); };
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root.render(createElement(Harness)); });
}
const fields = (index = 0) => editor.getJSON().content![index]!.attrs as Fields;
const cell = (row: number, column: number, index = 0) =>
  editor.view.dom.querySelectorAll<HTMLElement>('[data-atom="table"]')[index]!.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)!;
const enter = (row: number, column: number, index = 0) => act(async () => { cell(row, column, index).focus(); });
const entry = (id: string) => document.querySelector<HTMLElement>(`[data-edit-table="${id}"]`);
/** Opens "Uredi tablicu" and chooses one entry, with the focus in the dialog as it is in the browser. */
async function choose(id: string) {
  let opened = false;
  await act(async () => { opened = api.edit(); });
  expect(opened).toBe(true);
  await act(async () => { entry(id)!.focus(); entry(id)!.click(); });
}

describe("Uredi tablicu", () => {
  it.each([
    ["addRow", [GRID[0], GRID[1], ["", "", ""], GRID[2]]],
    ["addColumn", [["a1", "b1", "", "c1"], ["a2", "b2", "", "c2"], ["a3", "b3", "", "c3"]]],
    ["removeRow", [GRID[0], GRID[2]]],
    ["removeColumn", [["a1", "c1"], ["a2", "c2"], ["a3", "c3"]]],
    ["moveRowDown", [GRID[0], GRID[2], GRID[1]]],
    ["moveColumnLeft", [["b1", "a1", "c1"], ["b2", "a2", "c2"], ["b3", "a3", "c3"]]],
    ["moveColumnRight", [["a1", "c1", "b1"], ["a2", "c2", "b2"], ["a3", "c3", "b3"]]],
  ])("%s acts on the cell with the cursor, and one undo brings the table back", async (id, rows) => {
    await render(table(GRID));
    await enter(1, 1);
    await choose(id);
    expect(fields().rows).toEqual(rows);
    expect(entry(id)).toBeNull();
    act(() => { editor.commands.undo(); });
    expect(fields().rows).toEqual(GRID);
  });

  it("removes the header row only when the cursor is in it", async () => {
    await render(table(GRID));
    await enter(0, 2);
    await choose("removeRow");
    expect(fields().rows).toEqual([GRID[1], GRID[2]]);
  });

  it("a move says where the row stands now, and one at the edge says why not", async () => {
    await render(table(GRID));
    await enter(2, 1);
    await choose("moveRowUp");
    expect(fields().rows).toEqual([GRID[0], GRID[2], GRID[1]]);
    expect(document.body.textContent).toContain(tableHr.rowMoved(2));
    // The cursor goes back into the moved cell once the dialog is gone.
    await vi.waitFor(() => expect(document.activeElement).toBe(cell(1, 1)));
    await enter(2, 1);
    await choose("moveRowDown");
    expect(document.body.textContent).toContain(tableHr.moveRefused);
    expect(entry("moveRowDown")).not.toBeNull();
  });

  it("keeps the last row and the last column, and says why", async () => {
    await render(table([["a1"]]));
    await enter(0, 0);
    await choose("removeRow");
    expect(document.body.textContent).toContain(tableHr.editKeepOne);
    await act(async () => { entry("removeColumn")!.click(); });
    expect(fields().rows).toEqual([["a1"]]);
  });

  it("keeps the text of a merged cell when its first row goes, and adds under the whole merged cell", async () => {
    const merged = table([["a1", "b1"], ["spojeno", "b2"], ["", "b3"], ["a4", "b4"]], { merges: [{ row: 1, column: 0, rowSpan: 2, columnSpan: 1 }] });
    await render(merged);
    await enter(1, 0);
    await choose("addRow");
    expect(fields().rows).toEqual([["a1", "b1"], ["spojeno", "b2"], ["", "b3"], ["", ""], ["a4", "b4"]]);
    expect(fields().merges).toEqual([{ row: 1, column: 0, rowSpan: 2, columnSpan: 1 }]);
    await enter(1, 0);
    await choose("removeRow");
    expect(fields().rows).toEqual([["a1", "b1"], ["spojeno", "b3"], ["", ""], ["a4", "b4"]]);
  });

  it("edits the table with the cursor, not the one selected before it", async () => {
    await render(table(GRID), table([["x1", "y1"], ["x2", "y2"]]));
    act(() => { editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0))); });
    await enter(0, 0, 1);
    await choose("removeRow");
    expect(fields(0).rows).toEqual(GRID);
    expect(fields(1).rows).toEqual([["x2", "y2"]]);
  });

  it("changes nothing from a field beside the sheet, neither opened there nor with the window already open", async () => {
    await render(table(GRID));
    const stop = trackTextFocus(editor);
    const field = document.body.appendChild(document.createElement("textarea"));
    await enter(1, 1);
    await act(async () => { field.focus(); });
    expect(api.edit()).toBe(false);
    expect(entry("addRow")).toBeNull();
    await enter(1, 1);
    await act(async () => { api.edit(); });
    await act(async () => { field.focus(); });
    for (const id of ["removeRow", "addColumn", "moveRowUp"]) await act(async () => { entry(id)!.click(); });
    expect(fields().rows).toEqual(GRID);
    expect(document.body.textContent).toContain(tableHr.moveRefused);
    // Back in the cell the same window works.
    await enter(1, 1);
    await act(async () => { entry("removeRow")!.click(); });
    expect(fields().rows).toEqual([GRID[0], GRID[2]]);
    stop();
  });

  it("stays on the cell for the next change, and says what it did", async () => {
    await render(table(GRID));
    await enter(1, 1);
    await choose("addRow");
    expect(document.body.textContent).toContain(`${tableHr.rowAdded(2)} ${tableHr.editDone(4, 3)}`);
    await act(async () => { await new Promise((done) => requestAnimationFrame(() => done(null))); });
    expect(document.activeElement).toBe(cell(1, 1));
    await choose("removeRow");
    expect(fields().rows).toEqual([GRID[0], ["", "", ""], GRID[2]]);
  });

  it("does not open once the cursor has left the table, nor for a selected table without a cell, nor in a read-only work", async () => {
    await render(table(GRID));
    act(() => { editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0))); });
    expect(api.edit()).toBe(false);
    await enter(2, 2);
    await act(async () => { editor.view.dom.querySelector("p")!.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    expect(api.edit()).toBe(false);
    await enter(2, 2);
    // The table gains a row from elsewhere while no cell has the focus: "third row" would now be another row.
    await act(async () => { cell(2, 2).blur(); editor.commands.updateBlockAtomAt(0, { rows: [["", "", ""], ...GRID] }); });
    expect(api.edit()).toBe(false);
    act(() => { editor.commands.undo(); });
    await enter(2, 2);
    await act(async () => { editor.setEditable(false); root.render(createElement(() => { api = useTableHost(editor, 4); return null; })); });
    expect(api.edit()).toBe(false);
    expect(fields().rows).toEqual(GRID);
  });
});
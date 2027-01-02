// @vitest-environment jsdom
// ED-POB-85: several cells chosen together, then one action for all of them. Invented cells.
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { rectAround } from "../../../../../editor-core/src/editor/table-range";
import { TableSelectionBar } from "./TableSelectionBar";
import { tableHr } from "./messages.hr";
import { barItem, closeMenu, press } from "./table-bar.test-support";
import { rectFill, selectedTableState } from "./table-edit";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const ROWS = [["Skupina", "Prije", "Poslije"], ["Prva", "12", "15"], ["Druga", "9", "11"]];
let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { vi.restoreAllMocks(); act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; document.body.innerHTML = ""; });

async function render(attrs: Record<string, unknown> = {}, editable = true, version: 4 | 5 = 4) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(), editable,
    content: { type: "doc", content: [{ type: "table", attrs: { rows: ROWS, header: true, stripes: false, landscape: false, ...attrs } }, { type: "paragraph" }] } });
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
const pointer = async (type: string, cell: HTMLElement, init: PointerEventInit = {}) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, ...init });
  Object.defineProperty(event, "pointerType", { value: init.pointerType ?? "mouse" });
  await act(async () => { cell.dispatchEvent(event); });
};

describe("several cells of a table (ED-POB-85)", () => {
  it("Shift and the arrows choose cells from the one with the cursor and take them back", async () => {
    await render();
    await focus(1, 1);
    await key("ArrowDown", { shiftKey: true });
    await key("ArrowRight", { shiftKey: true });
    expect(chosen()).toEqual(["1,1", "1,2", "2,1", "2,2"]);
    expect(cellAt(2, 2).getAttribute("aria-selected")).toBe("true");
    expect(cellAt(0, 0).getAttribute("aria-selected")).toBe("false");
    expect(document.activeElement).toBe(cellAt(1, 1));
    await key("ArrowLeft", { shiftKey: true });
    expect(chosen()).toEqual(["1,1", "2,1"]);
    await key("ArrowUp", { shiftKey: true });
    expect(chosen()).toEqual([]);
  });

  it("inside the text Shift and an arrow go on choosing letters", async () => {
    await render();
    await focus(1, 0);
    await act(async () => { document.getSelection()!.collapse(cellAt(1, 0).firstChild, 2); });
    expect((await key("ArrowRight", { shiftKey: true })).defaultPrevented).toBe(false);
    expect(chosen()).toEqual([]);
    await act(async () => { document.getSelection()!.collapse(cellAt(1, 0).firstChild, 4); });
    await key("ArrowRight", { shiftKey: true });
    expect(chosen()).toEqual(["1,0", "1,1"]);
  });

  it("a mouse drag chooses cells; a finger does not, because it scrolls the sheet", async () => {
    await render();
    await pointer("pointerdown", cellAt(1, 1), { pointerType: "touch" });
    await pointer("pointermove", cellAt(2, 2), { pointerType: "touch" });
    expect(chosen()).toEqual([]);
    await pointer("pointerdown", cellAt(1, 1));
    await pointer("pointermove", cellAt(1, 1));
    expect(chosen()).toEqual([]);
    await pointer("pointermove", cellAt(2, 2));
    await pointer("pointerup", cellAt(2, 2), { buttons: 0 });
    expect(chosen()).toEqual(["1,1", "1,2", "2,1", "2,2"]);
    await pointer("pointermove", cellAt(0, 0), { buttons: 0 });
    expect(chosen()).toHaveLength(4);
    await pointer("pointerdown", cellAt(0, 0));
    expect(chosen()).toEqual([]);
  });

  it.each(["Delete", "Backspace"])("%s empties all of them in one change, also the cell with the cursor", async (name) => {
    await render();
    await focus(1, 1);
    await key("ArrowDown", { shiftKey: true });
    let changes = 0;
    editor!.on("update", () => { changes += 1; });
    await key(name);
    expect(rowsNow()).toEqual([ROWS[0], ["Prva", "", "15"], ["Druga", "", "11"]]);
    expect(changes).toBe(1);
    expect(cellAt(1, 1).textContent).toBe("");
    expect(chosen()).toEqual(["1,1", "2,1"]);
    expect(document.querySelector("[data-table-announce]")!.textContent).toBe(tableHr.emptied(2));
    await key("z", { ctrlKey: true });
    expect(rowsNow()).toEqual(ROWS);
    await key("Z", { ctrlKey: true, shiftKey: true });
    expect(rowsNow()[1]![1]).toBe("");
    await key("z", { ctrlKey: true });
    expect(cellAt(1, 1).textContent).toBe("12");
    await act(async () => { cellAt(1, 1).blur(); });
    expect(rowsNow()).toEqual(ROWS);
  });

  it("the chosen cells go out as a table and as tabbed lines; without a choice the browser copies letters", async () => {
    await render({ rows: [["a<b", "", "c"], ["d", "e", "f"]], header: false, merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }] });
    const before = rowsNow();
    const copy = async () => {
      const out = new Map<string, string>();
      const event = Object.assign(new Event("copy", { bubbles: true, cancelable: true }), { clipboardData: { setData: (type: string, value: string) => out.set(type, value) } });
      await act(async () => { document.activeElement!.dispatchEvent(event); });
      return { out, taken: event.defaultPrevented };
    };
    await focus(1, 0);
    expect((await copy()).taken).toBe(false);
    await key("ArrowUp", { shiftKey: true });
    const { out, taken } = await copy();
    expect(taken).toBe(true);
    expect(out.get("text/plain")).toBe("a<b\t\nd\te");
    expect(out.get("text/html")).toBe('<table><tr><td colspan="2">a&lt;b</td></tr><tr><td>d</td><td>e</td></tr></table>');
    expect(document.querySelector("[data-table-announce]")!.textContent).toBe(tableHr.copied);
    expect(rowsNow()).toEqual(before);
    expect(chosen()).toHaveLength(3);
  });

  it("emptied cells lose their citations in the same step, also a cell with nothing but one", async () => {
    const other = { row: 2, column: 2, sourceId: "c3" };
    const cellCitations = [{ row: 1, column: 1, sourceId: "a1" }, { row: 2, column: 1, sourceId: "b2" }, other];
    await render({ rows: [ROWS[0], ["Prva", "", "15"], ["Druga", "", "11"]], cellCitations }, true, 5);
    const cited = () => (editor!.getJSON().content![0]!.attrs as { cellCitations: unknown }).cellCitations;
    await focus(1, 1);
    await key("ArrowDown", { shiftKey: true });
    await key("Delete");
    expect(cited()).toEqual([other]);
    await key("z", { ctrlKey: true });
    expect(cited()).toEqual(cellCitations);
  });

  it("cut cells go out and are empty in one step", async () => {
    await render();
    const before = rowsNow();
    await focus(1, 0);
    await key("ArrowRight", { shiftKey: true });
    const out = new Map<string, string>();
    const event = Object.assign(new Event("cut", { bubbles: true, cancelable: true }), { clipboardData: { setData: (type: string, value: string) => out.set(type, value) } });
    await act(async () => { cellAt(1, 0).dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    expect(out.get("text/plain")).toBe(before[1]!.slice(0, 2).join("\t"));
    expect(rowsNow()[1]).toEqual(["", "", before[1]![2]]);
    expect(document.querySelector("[data-table-announce]")!.textContent).toBe(tableHr.cut);
    await key("z", { ctrlKey: true });
    expect(rowsNow()).toEqual(before);
  });

  const pasteCells = async (raw: string) => {
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { getData: (type: string) => type === "text/plain" ? raw : "" },
    });
    await act(async () => { document.activeElement!.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
  };

  it("pastes from B2, extends the grid once and preserves the earlier edit through undo and redo", async () => {
    await render();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const end = editor!.state.doc.content.size - 1;
    await act(async () => { editor!.view.dispatch(editor!.state.tr.insertText("Ranije.", end)); });
    const before = editor!.getJSON();
    await focus(1, 1);
    await pasteCells('Mjera (kg)\t"Naziv\r\nuzorka"\t\r\n12,5\tA\tB\r\n1\t2\t3\r\n');
    expect(confirm).toHaveBeenCalledOnce();
    expect(rowsNow()).toEqual([
      [...ROWS[0]!, ""], ["Prva", "Mjera (kg)", "Naziv uzorka", ""], ["Druga", "12,5", "A", "B"], ["", "1", "2", "3"],
    ]);
    const after = editor!.getJSON();
    expect(document.activeElement).toBe(cellAt(1, 1));
    await key("z", { ctrlKey: true });
    expect(editor!.getJSON()).toEqual(before);
    await key("y", { ctrlKey: true });
    expect(editor!.getJSON()).toEqual(after);
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("keeps quoted spaces through blur and a single undo restores both cells", async () => {
    await render();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const before = editor!.getJSON();
    await focus(1, 1);
    await pasteCells('"  Mjera  "\t  Broj  ');
    expect(cellAt(1, 1).textContent).toBe("  Mjera  ");
    await act(async () => { cellAt(1, 1).blur(); });
    expect(rowsNow()[1]).toEqual(["Prva", "  Mjera  ", "Broj"]);
    await focus(1, 1);
    await key("z", { ctrlKey: true });
    expect(editor!.getJSON()).toEqual(before);
  });

  it("extends v5 dimensions around a merge without changing the existing cells' look", async ({ onTestFinished }) => {
    // jsdom's structuredClone returns foreign prototypes for JSON records (merges and fills).
    // Mirror the browser's same-realm copy for this fixture only. Keep the real table validator.
    const clone = globalThis.structuredClone;
    vi.stubGlobal("structuredClone", (value: unknown) => {
      const copy = clone(value);
      return Array.isArray(copy) && copy.some(item => item && typeof item === "object" && !Array.isArray(item))
        ? JSON.parse(JSON.stringify(copy)) : copy;
    });
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const merges = [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }];
    const cellFills = [{ row: 1, column: 0, color: "#f2f2f2" }];
    await render({ rows: [["A", ""], ["B", ""]], merges, cellFills, columnWidths: [80, 120],
      rowHeights: [0, 18], columnAligns: ["right", "left"], widthPercent: 80 }, true, 5);
    expect(cellAt(0, 0).style.textAlign).toBe("right");
    expect(cellAt(1, 0).style.backgroundColor).not.toBe("");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await focus(1, 1);
    await pasteCells("1\t2\n3\t4");
    expect(cellAt(1, 0).style.textAlign).toBe("right");
    expect(cellAt(1, 2).style.textAlign).toBe("left");
    expect(confirm).not.toHaveBeenCalled();
    expect(editor!.state.doc.firstChild!.attrs).toMatchObject({
      rows: [["A", "", ""], ["B", "1", "2"], ["", "3", "4"]], merges, cellFills,
      columnWidths: [80, 120, 100], rowHeights: [0, 18, 0], columnAligns: ["right", "left", "left"], widthPercent: 80,
    });
  });

  it("keeps the active range and announces a paste rejected by a transaction filter", async () => {
    await render();
    await focus(1, 1);
    await key("ArrowRight", { shiftKey: true });
    const selection = chosen();
    expect(selection).toEqual(["1,1", "1,2"]);
    const refused = vi.fn();
    editor!.view.dom.addEventListener("ductura-table-refused", refused);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    editor!.registerPlugin(new Plugin({ filterTransaction: (tr) => !tr.docChanged }));
    const before = editor!.state.doc;
    await pasteCells("X\tY");
    expect(refused).toHaveBeenCalledOnce();
    expect(editor!.state.doc).toBe(before);
    expect(chosen()).toEqual(selection);
    expect(document.activeElement).toBe(cellAt(1, 1));
  });

  it("refuses a range whose clipboard changed during confirmation", async () => {
    await render();
    await focus(1, 1);
    let value = "1\t2";
    const confirm = vi.spyOn(window, "confirm").mockImplementation(() => { value = "3\t4"; return true; });
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { getData: (type: string) => type === "text/plain" ? value : "" },
    });
    await act(async () => { cellAt(1, 1).dispatchEvent(event); });
    expect(confirm).toHaveBeenCalledOnce();
    expect(rowsNow()).toEqual(ROWS);
  });

  it("keeps all text when confirmation is declined or unavailable", async () => {
    await render();
    await focus(1, 1);
    const before = rowsNow();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockImplementationOnce(() => { throw new Error("unavailable"); });
    await pasteCells("1\t2");
    expect(rowsNow()).toEqual(before);
    await pasteCells("3\t4");
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(rowsNow()).toEqual(before);
  });

  it("reports a refused paste without changing a merged cell or a neighbour", async () => {
    await render({ rows: [["A", "B", ""], ["1", "2", "3"]], merges: [{ row: 0, column: 1, rowSpan: 1, columnSpan: 2 }] });
    await focus(0, 0);
    const refused = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    editor!.view.dom.addEventListener("ductura-table-refused", refused);
    await pasteCells("X\tY");
    expect(refused).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
    expect(rowsNow()).toEqual([["A", "B", ""], ["1", "2", "3"]]);
  });

  it("a pasted text is its own step: undo leaves the change made before it, redo brings the text back", async () => {
    await render();
    const before = rowsNow();
    const end = editor!.state.doc.content.size - 1;
    await act(async () => { editor!.view.dispatch(editor!.state.tr.insertText("Ranija rečenica.", end)); });
    const text = () => editor!.state.doc.lastChild!.textContent;
    const written = text();
    await focus(1, 0);
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData: { getData: () => " dodano" } });
    await act(async () => { cellAt(1, 0).dispatchEvent(event); });
    const pasted = rowsNow()[1]![0];
    expect(pasted).not.toBe(before[1]![0]);
    expect(cellAt(1, 0).textContent).toBe(pasted);
    await key("z", { ctrlKey: true });
    expect([rowsNow(), cellAt(1, 0).textContent, text()]).toEqual([before, before[1]![0], written]);
    await key("y", { ctrlKey: true });
    expect([rowsNow()[1]![0], cellAt(1, 0).textContent, text()]).toEqual([pasted, pasted, written]);
  });

  it("undo in a cell whose text the document did not take drops only that text", async () => {
    await render();
    const before = rowsNow();
    await act(async () => { editor!.view.dispatch(editor!.state.tr.insertText("Ranija rečenica.", editor!.state.doc.content.size - 1)); });
    const written = editor!.state.doc.lastChild!.textContent;
    await focus(1, 0);
    cellAt(1, 0).textContent = "nije preuzeto";
    await key("z", { ctrlKey: true });
    expect([rowsNow(), cellAt(1, 0).textContent, editor!.state.doc.lastChild!.textContent]).toEqual([before, before[1]![0], written]);
  });

  it("a work that goes over to reading keeps no choice", async () => {
    await render();
    await focus(1, 0);
    await key("ArrowRight", { shiftKey: true });
    expect(chosen()).toHaveLength(2);
    await act(async () => { editor!.setEditable(false); });
    expect(chosen()).toEqual([]);
    expect(editor!.view.dom.querySelector("[aria-selected]")).toBeNull();
    await act(async () => { editor!.setEditable(true); });
    expect(chosen()).toEqual([]);
  });

  it("Escape, writing or moving on drops the choice and changes nothing", async () => {
    await render();
    for (const name of ["Escape", "x", "Tab", "ArrowDown"]) {
      await focus(1, 1);
      await key("ArrowRight", { shiftKey: true });
      expect(chosen()).toHaveLength(2);
      await key(name);
      expect(chosen()).toEqual([]);
    }
    expect(rowsNow()).toEqual(ROWS);
  });

  it("a colour of the row or the column goes over all its cells, and stands among the last used", async () => {
    await render();
    await focus(1, 1);
    await press("tirkizna", "Redak");
    expect(selectedTableState(editor)!.cellFills).toEqual([0, 1, 2].map((column) => ({ row: 1, column, color: "#cdeeea" })));
    await key("z", { ctrlKey: true });
    await press("siva", "Stupac");
    expect(selectedTableState(editor)!.cellFills).toEqual([0, 1, 2].map((row) => ({ row, column: 1, color: "#e6e6e6" })));
    await barItem("siva", "Boje");
    expect(document.querySelector('[role="menu"]')!.textContent).toMatch(/^Zadnje korištenesivatirkizna/u);
    await closeMenu();
  });

  it("one colour, one merge and one removal go for all of them", async () => {
    await render();
    await focus(1, 1);
    await key("ArrowRight", { shiftKey: true });
    await press("žuta", "Boje");
    expect(selectedTableState(editor)!.cellFills).toEqual([1, 2].map((column) => ({ row: 1, column, color: "#fff3a3" })));
    expect(chosen()).toEqual(["1,1", "1,2"]);
    await key("ArrowDown", { shiftKey: true });
    // The chosen cells differ in colour: the menu says so and marks none of the colours.
    await barItem("žuta", "Boje");
    expect(document.querySelector('[role="menu"]')!.textContent).toContain("✓ različite");
    expect([...document.querySelectorAll('[role="menuitem"]')].filter((x) => x.textContent!.startsWith("✓"))).toEqual([]);
    await closeMenu();
    await key("z", { ctrlKey: true });
    // Merging coloured cells is checked in the browser (editor-table-bar.spec.ts): here a stored colour is an object of
    // another realm, which the validator refuses.
    expect(selectedTableState(editor)!.cellFills).toBeUndefined();
    expect(chosen()).toHaveLength(4);
    await press("Spoji ćelije");
    expect(selectedTableState(editor)!.merges).toEqual([{ row: 1, column: 1, rowSpan: 2, columnSpan: 2 }]);
    expect(rowsNow()[1]![1]).toBe("12 15 9 11");
    expect(chosen()).toEqual([]);
    await press("Razdvoji ćelije");
    await focus(1, 0);
    await key("ArrowDown", { shiftKey: true });
    await press("Ukloni redak");
    expect(rowsNow()).toEqual([ROWS[0]]);
  });

  it("will not remove every row, and says so", async () => {
    await render();
    await focus(0, 0);
    await key("ArrowDown", { shiftKey: true });
    await key("ArrowDown", { shiftKey: true });
    await press("Ukloni redak");
    expect(rowsNow()).toEqual(ROWS);
    expect(document.querySelector("[data-table-announce]")!.textContent).toBe(tableHr.actionRefused);
  });

  it("takes a merged cell whole", async () => {
    await render({ rows: [["a", "", "c"], ["d", "e", "f"]], merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }] });
    await focus(1, 1);
    await key("ArrowUp", { shiftKey: true });
    // The cell above is covered, so there is none to go to.
    expect(chosen()).toEqual([]);
    await focus(1, 0);
    await key("ArrowUp", { shiftKey: true });
    expect(chosen()).toEqual(["0,0", "1,0", "1,1"]);
    expect(await barItem("Razdvoji ćelije")).toBeDefined();
    const boxes = [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }, { row: 1, column: 1, rowSpan: 2, columnSpan: 1 }];
    expect(rectAround(boxes, { row: 0, column: 0 }, { row: 0, column: 0 })).toEqual({ row: 0, column: 0, rowSpan: 1, columnSpan: 2 });
    expect(rectAround(boxes, { row: 0, column: 0 }, { row: 1, column: 0 })).toEqual({ row: 0, column: 0, rowSpan: 3, columnSpan: 2 });
  });

  it("is never stored, and a read-only work has none", async () => {
    await render();
    await focus(1, 1);
    const before = JSON.stringify(editor!.getJSON());
    await key("ArrowRight", { shiftKey: true });
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
    const result = await axe.run(editor!.view.dom.querySelector<HTMLElement>('[data-atom="table"]')!, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
    await act(async () => { editor!.setEditable(false); });
    expect(editor!.view.dom.querySelector("[aria-selected], [aria-multiselectable]")).toBeNull();
  });

  it("the shared colour of a rectangle leaves covered cells out", () => {
    const table = { rows: [["a", ""]], header: false, stripes: false, landscape: false, merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }], cellFills: [{ row: 0, column: 0, color: "#fff3a3" }] };
    expect(rectFill(table, { row: 0, column: 0, rowSpan: 1, columnSpan: 2 })).toBe("#fff3a3");
  });
});

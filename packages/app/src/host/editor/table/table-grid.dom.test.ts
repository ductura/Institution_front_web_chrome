// @vitest-environment jsdom
// ED-TABLICA-UREDI: the table is edited in its cells, with the keyboard and the bar. Invented cells.
import { Editor, type JSONContent } from "@tiptap/core";
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { SourceObserver, sourceOfChange } from "../../../../../editor-core/src/editor/source";
import { emptyTable, insertEmptyTable, MAX_GRID_ROWS } from "./table-commands";
import { timelineHr } from "./timeline.messages.hr";
import { TableDialog } from "./TableDialog";
import { TableSelectionBar } from "./TableSelectionBar";
import { tableHr } from "./messages.hr";
import { press } from "./table-bar.test-support";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

// A stored table as it was before this task: the same fields, nothing added (migration test).
const OLD_TABLE = { type: "table", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-000000000007", rows: [["Godina", "Broj"], ["2025", "12"], ["2026", "15"]], header: true, stripes: false, landscape: false } };
const content = (table: JSONContent = OLD_TABLE): JSONContent => ({ type: "doc", content: [table, { type: "paragraph" }] });

let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; root = null; mount = null; document.body.innerHTML = ""; });

async function render(table?: JSONContent, editable = true) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: content(table), editable });
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(TableSelectionBar, { editor, schemaVersion: 4 })); });
}
const cells = () => [...editor!.view.dom.querySelectorAll<HTMLElement>("td[data-row], th[data-row]")];
const cellAt = (row: number, column: number) => cells().find((c) => c.dataset.row === String(row) && c.dataset.col === String(column))!;
const rowsNow = () => (editor!.getJSON().content![0]!.attrs as { rows: string[][] }).rows;
const key = async (el: HTMLElement, init: KeyboardEventInit) => { await act(async () => { el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); }); };
const type = async (el: HTMLElement, text: string) => { await act(async () => { el.focus(); el.textContent = text; }); };
const blur = async (el: HTMLElement) => { await act(async () => { el.blur(); }); };

describe("table cells are edited in place (ED-TABLICA-UREDI)", () => {
  it("loads a table stored before this task as an editable grid with the same rows", async () => {
    await render();
    expect(rowsNow()).toEqual(OLD_TABLE.attrs.rows);
    expect(cells().map((c) => c.textContent)).toEqual(["Godina", "Broj", "2025", "12", "2026", "15"]);
    expect(cells().every((c) => c.getAttribute("contenteditable") === "true")).toBe(true);
    expect(cellAt(0, 0).tagName).toBe("TH");
    // The block keeps the attributes the other extensions give it (the node id: cross references find it by it).
    expect(editor!.view.dom.querySelector('[data-atom="table"]')!.hasAttribute("data-node-id")).toBe(true);
  });

  it("writes the typed text into the document when the cell is left", async () => {
    await render();
    await type(cellAt(1, 1), "13");
    expect(rowsNow()[1]).toEqual(["2025", "12"]);
    await blur(cellAt(1, 1));
    expect(rowsNow()[1]).toEqual(["2025", "13"]);
  });

  it("makes a line break of a cell a space and trims the edges", async () => {
    await render();
    await type(cellAt(2, 0), "  dvije\nrijeci ");
    await blur(cellAt(2, 0));
    expect(rowsNow()[2]![0]).toBe("dvije rijeci");
  });

  it("puts the old text back when the document refuses the cell", async () => {
    await render();
    let refused = 0;
    editor!.view.dom.addEventListener("ductura-table-refused", () => { refused++; });
    await type(cellAt(1, 0), "x".repeat(1001));
    await blur(cellAt(1, 0));
    expect(rowsNow()[1]![0]).toBe("2025");
    expect(cellAt(1, 0).textContent).toBe("2025");
    expect(refused).toBe(1);
  });

  it("moves with Tab, Shift+Tab, Enter and the arrows, one tab stop for the whole grid", async () => {
    await render();
    expect(cells().filter((c) => c.tabIndex === 0)).toHaveLength(1);
    cellAt(0, 0).focus();
    await key(cellAt(0, 0), { key: "Tab" });
    expect(document.activeElement).toBe(cellAt(0, 1));
    await key(cellAt(0, 1), { key: "Tab" });
    expect(document.activeElement).toBe(cellAt(1, 0));
    await key(cellAt(1, 0), { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(cellAt(0, 1));
    await key(cellAt(0, 1), { key: "Enter" });
    expect(document.activeElement).toBe(cellAt(1, 1));
    await key(cellAt(1, 1), { key: "ArrowDown" });
    expect(document.activeElement).toBe(cellAt(2, 1));
    await key(cellAt(2, 1), { key: "ArrowUp" });
    expect(document.activeElement).toBe(cellAt(1, 1));
    await key(cellAt(1, 1), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cellAt(1, 1)); // the caret is at the end of "12": the arrow moves the caret, not the cell
    const range = document.createRange();
    range.selectNodeContents(cellAt(1, 1));
    range.collapse(true);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
    await key(cellAt(1, 1), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cellAt(1, 0));
    expect(cells().filter((c) => c.tabIndex === 0)).toEqual([cellAt(1, 0)]);
  });

  it("commits the cell it leaves by keyboard", async () => {
    await render();
    await type(cellAt(0, 0), "Rok");
    await key(cellAt(0, 0), { key: "Tab" });
    expect(rowsNow()[0]).toEqual(["Rok", "Broj"]);
  });

  it("adds and deletes rows and columns from the keyboard and keeps the focus in the grid", async () => {
    await render();
    cellAt(1, 0).focus();
    await key(cellAt(1, 0), { key: "ArrowDown", ctrlKey: true, altKey: true });
    expect(rowsNow()).toEqual([["Godina", "Broj"], ["2025", "12"], ["", ""], ["2026", "15"]]);
    expect(editor!.view.dom.contains(document.activeElement)).toBe(true);
    expect(document.querySelector("[data-table-announce]")!.textContent).toBe(tableHr.rowAdded(2));
    await key(document.activeElement as HTMLElement, { key: "ArrowRight", ctrlKey: true, altKey: true });
    expect(rowsNow()[0]).toEqual(["Godina", "", "Broj"]);
    // The focus stays on the cell it was on (row 2, column 1): its column goes, then its row.
    await key(document.activeElement as HTMLElement, { key: "Backspace", ctrlKey: true, altKey: true, shiftKey: true });
    expect(rowsNow()[0]).toEqual(["", "Broj"]);
    await key(document.activeElement as HTMLElement, { key: "Backspace", ctrlKey: true, altKey: true });
    expect(rowsNow()).toEqual([["", "Broj"], ["", ""], ["", "15"]]);
  });

  it("adds a row with Tab on the last cell and goes to its first cell, and Shift+Tab on the first cell adds none", async () => {
    await render();
    const before = rowsNow();
    const last = cells().at(-1)!;
    last.focus();
    await type(last, "99");
    await key(last, { key: "Tab" });
    expect(rowsNow()).toEqual([...before.slice(0, -1), [before.at(-1)![0], "99"], ["", ""]]);
    expect(document.activeElement).toBe(cellAt(before.length, 0));
    cellAt(0, 0).focus();
    await key(cellAt(0, 0), { key: "Tab", shiftKey: true });
    expect(rowsNow()).toHaveLength(before.length + 1);
  });

  it("refuses to delete the last row or column and says so", async () => {
    await render({ type: "table", attrs: { rows: [["a"]], header: false, stripes: false, landscape: false } });
    cellAt(0, 0).focus();
    await key(cellAt(0, 0), { key: "Backspace", ctrlKey: true, altKey: true });
    expect(rowsNow()).toEqual([["a"]]);
    expect(document.querySelector("[data-table-announce]")!.textContent).toBe(tableHr.actionRefused);
  });

  it("the bar buttons act on the table of the focused cell without a block selection", async () => {
    await render();
    await act(async () => { cellAt(2, 1).focus(); });
    expect(document.querySelector("[data-table-bar]")).not.toBeNull();
    await press("Dodaj redak");
    expect(rowsNow()).toHaveLength(4);
  });

  it("Escape drops the edit of the cell", async () => {
    await render();
    await type(cellAt(1, 0), "pogrešno");
    await key(cellAt(1, 0), { key: "Escape" });
    expect(cellAt(1, 0).textContent).toBe("2025");
  });

  it("is not editable in a read-only work", async () => {
    await render(undefined, false);
    expect(cells().some((c) => c.hasAttribute("contenteditable"))).toBe(false);
    // A preview still reads as a table (e2e: the student preview looks for role table).
    expect(editor!.view.dom.querySelector("table")!.hasAttribute("role")).toBe(false);
  });

  it("writes typing into the document at once, so autosave sees it before the blur", async () => {
    await render();
    let updates = 0;
    editor!.on("update", () => { updates += 1; });
    const cell = cellAt(1, 1);
    await act(async () => { cell.focus(); cell.textContent = "99"; cell.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(rowsNow()[1]![1]).toBe("99");
    expect(updates).toBeGreaterThan(0);
  });

  it("acts on the table with the focused cell, not on an older block selection of another table", async () => {
    const second = { ...OLD_TABLE, attrs: { ...OLD_TABLE.attrs, nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-000000000008", rows: [["A", "B"], ["C", "D"]] } };
    await render();
    editor!.commands.insertContentAt(editor!.state.doc.content.size, second);
    const { NodeSelection } = await import("@tiptap/pm/state");
    const { tableTarget } = await import("./table-edit");
    await act(async () => { editor!.view.dispatch(editor!.state.tr.setSelection(NodeSelection.create(editor!.state.doc, 0))); });
    const grids = editor!.view.dom.querySelectorAll<HTMLElement>('[data-atom="table"]');
    const cell = grids[1]!.querySelector<HTMLElement>("td, th")!;
    await act(async () => { cell.focus(); });
    const target = tableTarget(editor);
    expect((target!.attrs as { rows: string[][] }).rows).toEqual([["A", "B"], ["C", "D"]]);
  });

  it("redraws the cells when the work turns read-only and back", async () => {
    await render();
    await act(async () => { editor!.setEditable(false); });
    expect(cells().some((c) => c.hasAttribute("contenteditable"))).toBe(false);
    await act(async () => { editor!.setEditable(true); });
    expect(cells().every((c) => c.getAttribute("contenteditable") === "true")).toBe(true);
  });

  it("moves right at the end of the text even when the caret is anchored on the cell itself", async () => {
    await render();
    const cell = cellAt(1, 0);
    await act(async () => { cell.focus(); });
    const selection = document.getSelection()!;
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(false); // anchorNode = cell, anchorOffset = 1 (child count), text length 4
    selection.removeAllRanges();
    selection.addRange(range);
    await key(cell, { key: "ArrowRight" });
    expect(document.activeElement).toBe(cellAt(1, 1));
    // In the middle of the text the arrow does not leave the cell.
    const mid = cellAt(1, 0);
    await act(async () => { mid.focus(); const r = document.createRange(); r.setStart(mid.firstChild!, 2); r.collapse(true); selection.removeAllRanges(); selection.addRange(r); });
    await key(mid, { key: "ArrowRight" });
    expect(document.activeElement).toBe(mid);
  });

  it("has no axe violation as a grid", async () => {
    await render();
    const result = await axe.run(editor!.view.dom.querySelector<HTMLElement>('[data-atom="table"]')!, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.html.slice(0, 160)).join(" | ")}`)).toEqual([]);
  });
});

describe("PRAZ-33 timeline", () => {
  const request = { rows: 3, columns: 2, template: "timeline" } as const;

  it("requires an event, allows the last row and rejects an extra column", () => {
    expect(emptyTable({ ...request, rows: 1 })).toBeNull();
    expect(emptyTable({ ...request, rows: MAX_GRID_ROWS })?.rows).toHaveLength(MAX_GRID_ROWS);
    expect(emptyTable({ ...request, rows: MAX_GRID_ROWS + 1 })).toBeNull();
    expect(emptyTable({ ...request, columns: 3 })).toBeNull();
  });

  it("does not replace a selection or write after permission is withdrawn", async () => {
    await render();
    editor!.commands.selectAll();
    const before = editor!.getJSON();
    expect(insertEmptyTable(editor, request)).toBe(false);
    expect(editor!.getJSON()).toEqual(before);
    editor!.commands.setTextSelection(editor!.state.doc.content.size - 1);
    await act(async () => { editor!.setEditable(false); });
    const locked = editor!.getJSON();
    expect(insertEmptyTable(editor, request)).toBe(false);
    expect(editor!.getJSON()).toEqual(locked);
  });

  it.each([4, 5])("creates an editable v%i table and undoes it without inventing input events", async (version) => {
    const observer = new SourceObserver();
    const sources: string[] = [];
    const element = document.createElement("div");
    document.body.append(element);
    editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS,
      extensions: [...(version === 4 ? createEditorExtensionsV4() : createEditorExtensionsV5()), observer.extension],
      content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001" } }] } });
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const changes = [transaction, ...appendedTransactions];
      if (changes.some(tr => tr.docChanged)) sources.push(sourceOfChange(changes, observer.take(changes)));
    });
    mount = document.createElement("div");
    document.body.append(mount);
    root = createRoot(mount);
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
    await act(async () => { root!.render(createElement(TableDialog, {
      open: true, onClose: () => {}, onConfirm: size => insertEmptyTable(editor, size),
    })); });
    act(() => { mount!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click(); });
    act(() => { mount!.querySelector<HTMLButtonElement>(`[aria-label="${timelineHr.fewer}"]`)!.click(); });
    expect(mount.querySelector<HTMLInputElement>("#table-events")!.value).toBe("2");
    act(() => { [...mount!.querySelectorAll("button")].find(b => b.textContent === timelineHr.insert)!.click(); });
    expect(sources).toEqual(["unattributed"]);
    expect(rowsNow()).toEqual([["Datum", "Događaj"], ["", ""], ["", ""]]);
    expect(editor.getJSON().content![0]!.attrs?.title).toBe(timelineHr.title);
    expect(editor.commands.undo()).toBe(true);
    expect(cells()).toHaveLength(0);
    expect(editor.commands.redo()).toBe(true);
    await type(cellAt(1, 0), "1848.");
    await key(cellAt(1, 0), { key: "Tab" });
    await type(cellAt(1, 1), "Ogledni događaj");
    await blur(cellAt(1, 1));
    expect(rowsNow()[1]).toEqual(["1848.", "Ogledni događaj"]);
  });
});

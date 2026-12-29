// @vitest-environment jsdom
// ED-CIJELI (C-60): the cell bar of a selected table block. Invented cells.
import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr";
import { commentHighlightKey, commentHighlightPlugin } from "../../../../../editor-core/src/editor/comment-anchor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { TABLE_COPIED_EVENT } from "../../../../../editor-core/src/editor/table-range";
import { canRemoveCommentNode } from "../comments/guard-node";
import { TableSelectionBar } from "./TableSelectionBar";
import { resized } from "./ColumnPreview";
import { tableLimitsHr as limits } from "./table-limits.messages.hr";
import { tableHr } from "./messages.hr";
import { barItem, press } from "./table-bar.test-support";
import { cellOfTarget, rectOf, selectedTableState, tableAfter } from "./table-edit";

vi.mock("../comments/guard-node", () => ({ canRemoveCommentNode: vi.fn(async () => true) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const content = (rows: string[][]): JSONContent => ({ type: "doc", content: [
  { type: "table", attrs: { rows, header: true, stripes: false, landscape: false } }, { type: "paragraph" }] });

let editor: Editor | null = null;
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); editor?.destroy(); editor = null; root = null; mount = null; document.body.innerHTML = ""; });

async function render(version: 3 | 4, rows = [["a", "b"], ["c", "d"]], editable = true) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor(version === 4
    ? { element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: content(rows), editable }
    : { element, extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{ type: "paragraph" }] }, editable });
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(TableSelectionBar, { editor, schemaVersion: version })); });
}
const select = async () => { await act(async () => { editor!.view.dispatch(editor!.state.tr.setSelection(NodeSelection.create(editor!.state.doc, 0))); }); };
const rowsNow = () => (editor!.getJSON().content![0]!.attrs as { rows: string[][] }).rows;

describe("TableSelectionBar (C-60)", () => {
  it("is absent until a table block is selected", async () => {
    await render(4);
    await act(async () => { editor!.commands.setTextSelection(editor!.state.doc.content.size - 1); });
    expect(document.querySelector("[data-table-bar]")).toBeNull();
    await select();
    expect(document.querySelector("[data-table-bar]")).not.toBeNull();
  });

  it("is one row: seven named tools, and the hints are for a screen reader", async () => {
    await render(4);
    await select();
    const tools = [...document.querySelectorAll<HTMLElement>('[data-table-bar] [role="toolbar"] button')];
    expect(tools.map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Redak", "Stupac", "Ćelije", "Boje", "Izgled", "Naslov i izvor", "Više za tablicu"]);
    expect(document.querySelector("[data-table-keys]")!.textContent).toBe(tableHr.keysHint);
    expect(await barItem("Tipkovni prečaci")).toBeDefined();
  });

  async function splitAfterFirst() {
    await render(4, [["a", "b"], ["c", "d"], ["e", "f"]]);
    await select();
    expect((await barItem(tableHr.splitTable(1), tableHr.moreMenu))!.getAttribute("aria-disabled")).toBe("true");
    const cell = editor!.view.dom.querySelector<HTMLElement>('[data-row="1"][data-col="0"]')!;
    await act(async () => { cell.click(); });
    await press(tableHr.splitTable(2), tableHr.moreMenu);
    expect(rowsNow()).toEqual([["a", "b"]]);
    expect(editor!.state.doc.child(1).attrs.rows).toEqual([["c", "d"], ["e", "f"]]);
    await select();
  }

  it("splits at the chosen row and joins just the next table, preserving all cells", async () => {
    await splitAfterFirst();
    await press(tableHr.joinTables, tableHr.moreMenu);
    expect(rowsNow()).toEqual([["a", "b"], ["c", "d"], ["e", "f"]]);
    expect(editor!.state.doc.child(1).type.name).toBe("paragraph");
    expect((await barItem(tableHr.joinTables, tableHr.moreMenu))!.getAttribute("aria-disabled")).toBe("true");
    expect(document.body.textContent).toContain(tableHr.structureReason.neighbour);
  });

  it("refuses a join if a comment arrives after opening, but not a comment on the first table", async () => {
    await splitAfterFirst();
    editor!.registerPlugin(commentHighlightPlugin());
    const mark = async (from: number) => act(async () => {
      editor!.view.dispatch(editor!.state.tr.setMeta(commentHighlightKey, [{ from, to: from + 1 }]));
    });
    const join = await barItem(tableHr.joinTables, tableHr.moreMenu);
    const before = editor!.state.doc;
    await mark(1);
    await act(async () => { join!.click(); });
    expect(editor!.state.doc).toBe(before);
    expect((await barItem(tableHr.joinTables, tableHr.moreMenu))!.getAttribute("aria-disabled")).toBe("true");
    expect(document.body.textContent).toContain(tableHr.structureReason.comment);
    await mark(0);
    await press(tableHr.joinTables, tableHr.moreMenu);
    expect(rowsNow()).toHaveLength(3);
  });

  it("explains the second header and protects references to the second table", async () => {
    await splitAfterFirst();
    await act(async () => { editor!.view.dispatch(editor!.state.tr.setNodeAttribute(1, "header", true)); });
    expect((await barItem(tableHr.joinTables, tableHr.moreMenu))!.getAttribute("aria-disabled")).not.toBe("true");
    expect(document.body.textContent).toContain(tableHr.joinHeader);
    const targetId = editor!.state.doc.child(1).attrs.nodeId;
    const link = editor!.schema.nodes.crossReference!.create({ targetId });
    await act(async () => { editor!.view.dispatch(editor!.state.tr.insert(3, link)); });
    const before = editor!.state.doc;
    const join = await barItem(tableHr.joinTables, tableHr.moreMenu);
    expect(join!.getAttribute("aria-disabled")).toBe("true");
    expect(document.body.textContent).toContain(tableHr.structureReason.reference);
    await act(async () => { join!.click(); });
    expect(editor!.state.doc).toBe(before);
  });

  it.each(["doc", "selection", "comment", "denied"] as const)("checks the target again after awaiting comments: %s", async change => {
    await splitAfterFirst();
    const id = editor!.state.doc.child(1).attrs.nodeId;
    editor!.registerPlugin(commentHighlightPlugin());
    let finish!: (allowed: boolean) => void;
    vi.mocked(canRemoveCommentNode).mockClear().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await press(tableHr.joinTables, tableHr.moreMenu);
    expect(canRemoveCommentNode).toHaveBeenCalledWith(editor, id);
    expect(document.body.textContent).toContain(tableHr.checkingComments);
    await press(tableHr.joinTables, tableHr.moreMenu);
    expect(canRemoveCommentNode).toHaveBeenCalledOnce();
    await act(async () => {
      const { tr, doc } = editor!.state;
      if (change === "doc") editor!.view.dispatch(tr.setNodeAttribute(1, "rows", [["x", "y"]]));
      if (change === "selection") editor!.view.dispatch(tr.setSelection(NodeSelection.create(doc, 1)));
      if (change === "comment") editor!.view.dispatch(tr.setMeta(commentHighlightKey, [{ from: 1, to: 2 }]));
    });
    const before = editor!.state.doc;
    await act(async () => { finish(change !== "denied"); });
    if (change === "denied") expect(document.body.textContent).toContain(tableHr.joinNotConfirmed);
    expect(editor!.state.doc).toBe(before);
    expect(editor!.state.doc.child(1).type.name).toBe("table");
  });

  it("does not retarget an open menu to a changed neighbour", async () => {
    await splitAfterFirst();
    const join = await barItem(tableHr.joinTables, tableHr.moreMenu);
    await act(async () => { editor!.view.dispatch(editor!.state.tr.setNodeAttribute(1, "rows", [["x", "y"]])); });
    const before = editor!.state.doc;
    await act(async () => { join!.click(); });
    expect(editor!.state.doc).toBe(before);
    expect(document.body.textContent).toContain(tableHr.barRefused);
  });

  it("adds and removes rows and columns at the chosen cell", async () => {
    await render(4);
    await select();
    await press("Dodaj redak");
    expect(rowsNow()).toEqual([["a", "b"], ["", ""], ["c", "d"]]);
    await press("Dodaj stupac");
    expect(rowsNow()[0]).toEqual(["a", "", "b"]);
    await press("Ukloni stupac");
    await press("Ukloni redak");
    expect(rowsNow()).toEqual([["", "b"], ["", ""], ["", "d"]].slice(1));
  });

  it("inserts above and to the left of the selected cell", async () => {
    await render(4);
    await select();
    const cell = editor!.view.dom.querySelectorAll("td, th")[3]!;
    await act(async () => { cell.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    await press("Umetni redak iznad");
    await press("Umetni stupac lijevo");
    expect(rowsNow()).toEqual([["a", "", "b"], ["", "", ""], ["c", "", "d"]]);
  });

  it("chooses the clicked cell, toggles the header and merges a shift-selected rectangle", async () => {
    await render(4, [["a", "b"], ["", "d"]]);
    await select();
    const cells = () => [...editor!.view.dom.querySelectorAll("td, th")];
    await act(async () => { cells()[3]!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(document.querySelector("[data-table-bar-cell]")!.textContent).toBe(tableHr.barCell(2, 2));
    await press("Zaglavlje");
    expect((editor!.getJSON().content![0]!.attrs as { header: boolean }).header).toBe(false);
    await act(async () => { cells()[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    await act(async () => { cells()[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })); });
    await press("Spoji ćelije");
    expect(selectedTableState(editor)!.merges).toEqual([{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }]);
    expect(cells()).toHaveLength(3);
    await act(async () => { cells()[2]!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(document.querySelector("[data-table-bar-cell]")!.textContent).toBe(tableHr.barCell(2, 2));
    await act(async () => { cells()[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    await press("Razdvoji ćelije");
    expect(selectedTableState(editor)!.merges).toBeUndefined();
  });

  it("sorts by the column of the cell and writes the sum under it, each one step back (ED-POB-88)", async () => {
    const rows = [["Grad", "Broj"], ["Čakovec", "10"], ["Cres", "9,5"], ["Ukupno", ""]];
    await render(4, rows);
    await select();
    const at = (row: number, column: number) => act(async () => { editor!.view.dom.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)!.focus(); });
    const said = () => document.querySelector("[data-table-announce]")!.textContent;
    await at(1, 0);
    expect((await barItem(tableHr.sum))!.getAttribute("aria-disabled")).toBe("true");
    await press(tableHr.sortUp);
    const sorted = [rows[0], rows[2], rows[1], rows[3]];
    expect(rowsNow()).toEqual(sorted);
    expect(said()).toBe(tableHr.sorted(1, false));
    expect(document.querySelector("[data-table-bar-cell]")!.textContent).toBe(tableHr.barCell(3, 1));
    await press(tableHr.sortUp);
    expect(said()).toBe(tableHr.sortKept);
    await at(3, 1);
    await press(tableHr.sum);
    expect(rowsNow()[3]).toEqual(["Ukupno", "19,5"]);
    expect(said()).toBe(tableHr.totalWritten("sum", "19,5", 2, false));
    expect((await barItem(tableHr.average))!.getAttribute("aria-disabled")).toBe("true");
    await act(async () => { editor!.commands.undo(); });
    expect(rowsNow()).toEqual(sorted);
    await act(async () => { editor!.commands.undo(); });
    expect(rowsNow()).toEqual(rows);
    await act(async () => { editor!.commands.redo(); editor!.commands.redo(); });
    expect(rowsNow()[3]).toEqual(["Ukupno", "19,5"]);
  });

  it("leaves focus in the newly selected table when a move is still settling", async () => {
    await render(4);
    await act(async () => { editor!.commands.insertContentAt(1, content([["e", "f"], ["g", "h"]]).content![0]!); });
    await select();
    const move = (await barItem(tableHr.moveColumnRight))!;
    const second = editor!.view.dom.querySelectorAll('[data-atom="table"]')[1]!;
    const cell = second.querySelector<HTMLElement>('[data-row="1"][data-col="0"]')!;
    await act(async () => {
      move.click();
      cell.focus();
    });
    expect(rowsNow()[0]).toEqual(["b", "a"]);
    expect(document.activeElement).toBe(cell);
  });

  it("refuses an edit the document would not accept and leaves the table alone", async () => {
    await render(4, [["a"]]);
    await select();
    expect((await barItem("Ukloni redak"))!.getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector('[role="menu"]')!.textContent).toContain(tableImageMessages.lastRow);
    await press("Ukloni redak");
    expect(rowsNow()).toEqual([["a"]]);
  });

  it("explains the 3000-cell limit in both menus and after a keyboard request", async () => {
    const rows = Array.from({ length: 60 }, () => Array<string>(50).fill(""));
    await render(4, rows);
    await select();
    for (const [action, menu] of [["Dodaj redak", "Redak"], ["Dodaj stupac", "Stupac"]] as const) {
      expect((await barItem(action, menu))!.getAttribute("aria-disabled")).toBe("true");
      expect(document.querySelector('[role="menu"]')?.textContent).toContain(limits.size);
    }
    const cell = editor!.view.dom.querySelector("th")!;
    await act(async () => {
      cell.focus();
      cell.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", ctrlKey: true, altKey: true, bubbles: true }));
    });
    expect(document.querySelector('[data-table-bar] [role="alert"]')?.textContent).toContain("3000 ćelija. Podijelite");
    expect(rowsNow()).toEqual(rows);
  });

  it.each([499, 500])("counts the inserted space when merging 500 and %i characters", async n => {
    const rows = [["a".repeat(500), "b".repeat(n)]];
    await render(4, rows);
    await select();
    const cells = editor!.view.dom.querySelectorAll("th");
    await act(async () => {
      cells[0]!.click();
      cells[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
    });
    const item = await barItem("Spoji ćelije", "Ćelije");
    expect(item!.getAttribute("aria-disabled") === "true").toBe(n === 500);
    expect(document.querySelector('[role="menu"]')!.textContent!.includes(limits.merge)).toBe(n === 500);
    expect(rowsNow()).toEqual(rows);
  });

  it("reports only proven text overflow, clears it after correction and leaves other errors generic", async () => {
    await render(4);
    await select();
    const cell = editor!.view.dom.querySelector("th")!;
    const enter = (text: string) => act(async () => {
      cell.focus();
      cell.textContent = text;
      cell.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const alert = () => document.querySelector('[data-table-bar] [role="alert"]')?.textContent;
    const allowed = "🌳".repeat(1000);
    await enter(allowed);
    expect(alert()).toBeUndefined();
    expect(rowsNow()[0]![0]).toBe(allowed);
    await enter(allowed + "a");
    expect(alert()).toContain("1000 znakova. Skratite");
    expect(rowsNow()[0]![0]).toBe(allowed);
    await enter(allowed);
    expect(alert()).toBeUndefined();
    await enter("a\u0000b");
    expect(alert()).toBeUndefined();
    expect(document.querySelector("[data-table-announce]")?.textContent).toBe(tableHr.cellRefused);
  });

  it("says why it is off in a work that cannot be written in", async () => {
    await render(4, [["a"]], false);
    await select();
    expect(document.querySelector("[data-table-bar-off]")!.textContent).toBe(tableHr.disabledReadOnly);
    expect(document.querySelector("[data-table-bar]")).toBeNull();
  });

  it("offers nothing in a v3 work, which has no table block", async () => {
    await render(3);
    expect(document.querySelector("[data-table-bar]")).toBeNull();
    expect(selectedTableState(editor)).toBeNull();
  });
});

describe("table-edit helpers", () => {
  it("finds the cell of a drawn table and ignores other elements", () => {
    document.body.innerHTML = '<div data-atom="table"><table><tbody><tr><td id="a">x</td><td id="b">y</td></tr><tr><td id="c">z</td></tr></tbody></table></div><p id="p">t</p>';
    expect(cellOfTarget(document.getElementById("b"))).toEqual({ row: 0, column: 1 });
    expect(cellOfTarget(document.getElementById("c"))).toEqual({ row: 1, column: 0 });
    expect(cellOfTarget(document.getElementById("p"))).toBeNull();
  });

  it("computes a rectangle and applies actions through the shared ops", () => {
    expect(rectOf({ row: 1, column: 1 }, { row: 0, column: 0 })).toEqual({ row: 0, column: 0, rowSpan: 2, columnSpan: 2 });
    const table = { rows: [["a"], ["b"]], header: true, stripes: false, landscape: false };
    expect(tableAfter(table, "stripes", { row: 0, column: 0 }, rectOf({ row: 0, column: 0 }, { row: 0, column: 0 })).stripes).toBe(true);
  });
});

describe("ColumnPreview", () => {
  it("balances adjacent columns without mutating the original or crossing either minimum", () => {
    const start = [100, 100, 100];
    expect(resized(start, 0, 1000)).toEqual([150, 50, 100]);
    expect(resized(start, 1, -1000)).toEqual([100, 50, 150]);
    expect(resized(start, 2, 20)).toBe(start);
    expect(resized(start, 1, NaN)).toBe(start);
    expect(start).toEqual([100, 100, 100]);
  });

  it("restores widths when rotation changes the ruler during a drag", async () => {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
    await render(4);
    await select();
    await press(tableHr.previewTitle);
    const slider = document.querySelector<HTMLElement>('dialog [role="slider"]')!;
    slider.setPointerCapture = () => {};
    let width = 270;
    slider.parentElement!.getBoundingClientRect = () => ({ width }) as DOMRect;
    const drag = (name: string, x: number) => act(() => {
      slider.dispatchEvent(Object.assign(new MouseEvent(name, { bubbles: true, clientX: x }), { pointerId: 7 }));
    });
    drag("pointerdown", 100);
    drag("pointermove", 130);
    expect(slider.getAttribute("aria-valuenow")).not.toBe("100");
    width = 668;
    drag("pointerup", 130);
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
    await press(tableHr.previewClose);
  });

  // On a busy page an earlier drawing is committed, but its effects still wait when the command is pressed.
  it("gives the focus back to the cell, and stays, when effects of an earlier drawing run after the command", async () => {
    await render(4);
    const cellAt = () => document.querySelector<HTMLElement>('[data-row="1"][data-col="1"]')!;
    await act(async () => { cellAt().focus(); });
    const old = cellAt(), item = (await barItem("Dodaj redak"))!;
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    // Every reading of the clock is 10 ms on, so React lets the page in between a drawing and its effects.
    let time = performance.now();
    const clock = vi.spyOn(performance, "now").mockImplementation(() => (time += 10));
    try {
      const said = document.querySelector("[data-table-announce]")!;
      await new Promise<void>((done) => {
        // Runs right after the commit, before its passive effects.
        const watch = new MutationObserver(() => { watch.disconnect(); item.click(); done(); });
        watch.observe(said, { subtree: true, childList: true, characterData: true });
        document.querySelector('[data-atom="table"]')!.dispatchEvent(new CustomEvent(TABLE_COPIED_EVENT, { bubbles: true, detail: false }));
      });
      await new Promise((done) => { setTimeout(done, 600); });
    } finally { clock.mockRestore(); env.IS_REACT_ACT_ENVIRONMENT = true; }
    expect(rowsNow()).toHaveLength(3);
    expect(old.isConnected).toBe(false);
    expect(document.activeElement).toBe(cellAt());
    expect(document.querySelector("[data-table-bar]")!.getAttribute("data-shown")).toBe("true");
  });

  it("resizes by keyboard, resets and discards widths without a document transaction", async () => {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
    await render(4);
    await select();
    const before = editor!.state.doc;
    await press(tableHr.previewTitle);
    const slider = document.querySelector<HTMLElement>('dialog [role="slider"]')!;
    for (const [key, width] of [["Home", "50"], ["ArrowRight", "51"], ["End", "150"]] as const) {
      act(() => { slider.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
      expect(slider.getAttribute("aria-valuenow")).toBe(width);
    }
    await press(tableHr.equal);
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
    await press(tableHr.previewClose);
    expect(editor!.state.doc).toBe(before);
  });
});

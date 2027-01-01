// @vitest-environment jsdom
// ED-POB-76: what stood only on the sheet is in the tool too, listed only where it applies. Invented text.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";

import { trackUsedCell } from "../../../../packages/app/src/host/editor/table/table-edit";
import { requestedAction, SELECTION_ACTION_EVENT } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { offerToolbarAction, TOOLBAR_PALETTE_EVENT } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { offerDialog } from "./dialog-request";
import { sampleDoorsC } from "./palette-sample-c";
import { sheetEntries } from "./palette-sheet";
import { SHEET_NAMES } from "./tool-names";

const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-ccccccccccc${n}`;
const text = (value: string, marks?: unknown[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const paragraph = (n: number, ...content: unknown[]) => ({ type: "paragraph", attrs: { nodeId: id(n) }, content });
const editors: Editor[] = [];
function sample(...content: unknown[]) {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), content: { type: "doc", content } as never });
  editors.push(editor);
  return editor;
}
const ids = (editor: Editor) => sheetEntries(editor).map(([entry]) => entry);
const run = (editor: Editor, entry: string) => sheetEntries(editor).find(([name]) => name === entry)![2]();
const offered: (() => void)[] = [];
afterEach(() => { offered.splice(0).forEach((take) => take()); editors.splice(0).forEach((editor) => editor.destroy()); });

const cite = { type: "citation", attrs: { sourceId: id(9), locator: "12" } };
const table = { type: "table", attrs: { nodeId: id(5), rows: [["Godina", "Broj"], ["2000", "4"]], header: true, stripes: false, landscape: false } };
const picture = { type: "image", attrs: { nodeId: id(6), attachmentId: id(7), widthPercent: 60, align: "center", landscape: false } };

describe("ED-POB-76: the sheet's actions in the tool", () => {
  it("lists only finding a source in plain text", () => {
    const editor = sample(paragraph(1, text("Ogledna rečenica o vrtu.")));
    editor.commands.setTextSelection(5);
    expect(ids(editor)).toEqual(["findSource"]);
    const asked: unknown[] = [];
    const listen = (event: Event) => asked.push(requestedAction(event));
    document.addEventListener(SELECTION_ACTION_EVENT, listen);
    run(editor, "findSource");
    document.removeEventListener(SELECTION_ACTION_EVENT, listen);
    expect(asked).toEqual(["findSource"]);
  });

  it("edits and removes the citation at the cursor", () => {
    offered.push(offerDialog("cite"));
    const editor = sample(paragraph(1, text("Vrt raste"), cite));
    editor.commands.setTextSelection(10);
    expect(ids(editor)).toEqual(expect.arrayContaining(["editCite", "removeCite"]));
    expect(ids(editor)).not.toContain("removeObject");
    run(editor, "removeCite");
    expect(JSON.stringify(editor.getJSON())).not.toContain('"citation"');
  });

  it("offers what a chosen table takes, charts only where they can be drawn", () => {
    const editor = sample(paragraph(1, text("Vrt.")), table);
    editor.commands.setNodeSelection(editor.state.doc.firstChild!.nodeSize);
    expect(ids(editor)).toEqual(expect.arrayContaining(["caption", "tableToText", "removeObject"]));
    expect(ids(editor)).not.toContain("chartBar");
    offered.push(offerToolbarAction("chartBar"), offerToolbarAction("chartLine"), offerToolbarAction("chartScatter"), offerToolbarAction("chartPie"));
    expect(ids(editor)).toEqual(expect.arrayContaining(["chartBar", "chartLine", "chartScatter", "chartPie"]));
    const asked: unknown[] = [];
    const listen = (event: Event) => asked.push((event as CustomEvent).detail);
    document.addEventListener(TOOLBAR_PALETTE_EVENT, listen);
    const labels = sheetEntries(editor).map(([, label]) => label);
    expect(labels).toContain("Ukloni tablicu");
    run(editor, "chartBar");
    document.removeEventListener(TOOLBAR_PALETTE_EVENT, listen);
    expect(asked).toEqual(["chartBar"]);
    run(editor, "removeObject");
    expect(JSON.stringify(editor.getJSON())).not.toContain('"table"');
  });

  it("offers a chosen picture its position and replacement", () => {
    const editor = sample(paragraph(1, text("Vrt.")), picture);
    editor.commands.setNodeSelection(editor.state.doc.firstChild!.nodeSize);
    expect(ids(editor)).toEqual(expect.arrayContaining(["caption", "imagePlacement", "imageReplace", "removeObject"]));
    expect(sheetEntries(editor).map(([, label]) => label)).toContain("Ukloni sliku");
  });

  it("takes a quote back and opens the link the cursor stands in", () => {
    const link = sample(paragraph(1, text("primjer", [{ type: "link", attrs: { href: "https://primjer.hr" } }])));
    link.commands.setTextSelection(3);
    const followed: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      followed.push(`${this.getAttribute("href")} ${this.target} ${this.rel}`);
    });
    run(link, "openLink");
    expect(followed).toEqual(["https://primjer.hr _blank noopener noreferrer"]);
    click.mockRestore();
    const quoted = sample({ type: "quote", attrs: { nodeId: id(2) }, content: [text("Navedene riječi.")] });
    quoted.commands.setTextSelection(3);
    run(quoted, "quoteBack");
    expect(quoted.state.doc.firstChild!.type.name).toBe("paragraph");
  });

  it("lists the variant choice and the copy only while the page offers them", () => {
    const editor = sample(paragraph(1, text("Vrt.")));
    expect(ids(editor)).not.toEqual(expect.arrayContaining(["variantKeep"]));
    offered.push(...(["variantKeep", "variantAsk", "manualCopy"] as const).map((name) => offerToolbarAction(name)));
    expect(ids(editor)).toEqual(expect.arrayContaining(["variantKeep", "variantAsk", "saveCopy"]));
  });

  it("lets the table be edited from a used cell, and says truly why not otherwise", () => {
    offered.push(offerToolbarAction("editTable"));
    const editor = sample(paragraph(1, text("Vrt.")), table);
    document.body.append(editor.view.dom);
    offered.push(trackUsedCell(editor));
    const door = () => sampleDoorsC(editor, (act) => act, (act) => act).tables!;
    expect(door()).toMatchObject({ disabled: true, hint: "kursor u tablici" });
    editor.commands.setNodeSelection(editor.state.doc.firstChild!.nodeSize);
    expect(door()).toMatchObject({ disabled: true, hint: "Prvo kliknite u ćeliju tablice." });
    editor.view.dom.querySelector('[data-atom="table"] [data-row]')!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(door()).toMatchObject({ disabled: false });
    editor.view.dom.remove();
  });

  it("gives other programs' names only to its own tools", () => {
    offered.push(offerDialog("cite"), ...(["chartBar", "chartLine", "chartScatter", "chartPie"] as const).map((name) => offerToolbarAction(name)));
    const link = sample(paragraph(1, text("primjer", [{ type: "link", attrs: { href: "https://primjer.hr" } }]), cite), table, picture);
    const seen = new Set<string>();
    link.commands.setTextSelection(3);
    ids(link).forEach((entry) => seen.add(entry));
    link.commands.setTextSelection(8);
    ids(link).forEach((entry) => seen.add(entry));
    let pos = link.state.doc.firstChild!.nodeSize;
    for (let at = 1; at < link.state.doc.childCount; at++) {
      const node = link.state.doc.child(at);
      if (node.isAtom) { link.commands.setNodeSelection(pos); ids(link).forEach((entry) => seen.add(entry)); }
      pos += node.nodeSize;
    }
    expect(Object.keys(SHEET_NAMES).filter((entry) => !seen.has(entry))).toEqual([]);
  });
});

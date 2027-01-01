// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { Editor } from "@tiptap/core";
import { afterEach, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { chartLink } from "../table/chart-link";
import { tableHr } from "../table/messages.hr";
import { imageViewPlugin } from "./image-view";

vi.mock("../table/chart-link", async (original) => {
  const actual = await original<typeof import("../table/chart-link")>();
  return { ...actual, chartLink: vi.fn(actual.chartLink) };
});

const tableId = "00000000-0000-4000-8000-000000000001";
const rows = [["A", "opis", "7"], ["B", "tekst", "9"]];
const alt = "Opis autora";
let editor: Editor;
afterEach(() => { editor?.destroy(); vi.mocked(chartLink).mockReset(); vi.unstubAllGlobals(); });

async function mount() {
  vi.stubGlobal("crypto", webcrypto);
  const link = await chartLink("bar", tableId, false, rows);
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      { type: "table", attrs: { nodeId: tableId, rows, header: false, stripes: false, landscape: false } },
      { type: "image", attrs: { nodeId: "00000000-0000-4000-8000-000000000002", alt, landscape: false, chartSource: link, widthPercent: 60, align: "center" } },
      { type: "paragraph" },
    ] },
  });
  vi.mocked(chartLink).mockClear();
  editor.registerPlugin(imageViewPlugin(() => undefined));
  return editor.view.dom.querySelector("canvas[role=img]")!;
}

it("describes only a verified chart, without modifying the author's alt or rehashing while typing", async () => {
  const canvas = await mount();
  const description = () => canvas.getAttribute("aria-description");
  await vi.waitFor(() => expect(description()).toContain("Stupac 3: vrijednosti rastu, raspon od 7 do 9."));
  expect(canvas.getAttribute("aria-label")).toBe(alt);
  const cells = () => [...editor.view.dom.querySelectorAll("table[data-chart-data] tr")]
    .map(row => [...row.children].map(cell => cell.textContent));
  expect(cells()).toEqual([["Stupac 1", "Stupac 3"], ["A", "7"], ["B", "9"]]);
  editor.view.dispatch(editor.state.tr.insertText("Tekst", 3));
  expect(chartLink).toHaveBeenCalledOnce();

  const changed = [...rows].reverse();
  editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...editor.state.doc.child(0).attrs, rows: changed }));
  expect(description()).toBeNull();
  expect(cells()).toEqual([]);
  await vi.mocked(chartLink).mock.results[1]!.value;
  expect(description()).toBeNull();
  const link = await chartLink("line", tableId, false, changed);
  editor.view.dispatch(editor.state.tr.setNodeMarkup(1, undefined, { ...editor.state.doc.child(1).attrs, chartSource: link }));
  await vi.waitFor(() => expect(description()).toContain("Stupac 3: vrijednosti padaju, raspon od 7 do 9."));
  expect(editor.state.doc.child(1).attrs.alt).toBe(alt);
  editor.view.dispatch(editor.state.tr.delete(0, 1));
  expect(description()).toBeNull();
});

it("ignores a late check after the source was removed", async () => {
  const canvas = await mount();
  const pending = vi.mocked(chartLink).mock.results[0]!.value;
  editor.view.dispatch(editor.state.tr.delete(0, 1));
  await pending;
  expect(canvas.hasAttribute("aria-description")).toBe(false);
});

it("says on the sheet that an unchosen chart no longer matches its table, only to someone who can redraw it", async () => {
  await mount();
  const note = editor.view.dom.querySelector<HTMLElement>("figure[data-image] > [data-chart-stale]")!;
  expect(note.textContent).toBe(tableHr.chartStale);
  await vi.mocked(chartLink).mock.results[0]!.value;
  expect(note.hidden).toBe(true);
  const table = () => editor.state.doc.child(0).attrs;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...table(), rows: [["A", "opis", "1"], rows[1]] }));
  await vi.waitFor(() => expect(note.hidden).toBe(false));
  editor.setEditable(false);
  expect(note.hidden).toBe(true);
  editor.setEditable(true);
  expect(note.hidden).toBe(false);
  editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...table(), rows }));
  await vi.waitFor(() => expect(note.hidden).toBe(true));
});

it("keeps the description's editor off a read-only sheet", async () => {
  await mount();
  const edit = () => editor.view.dom.querySelector<HTMLElement>("[data-image-alt]")!;
  expect(edit().hidden).toBe(false);
  editor.setEditable(false);
  expect(edit().hidden).toBe(true);
});

// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { chartLink } from "../table/chart-link";
import type { ChartSource } from "../../../../../editor-core/src/document/document/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { trackUsedCell, tableInUse } from "../table/table-edit";
import { tableHr } from "../table/messages.hr";
import { TOOLBAR_PALETTE_EVENT } from "../toolbar/palette-request";
import { ImagePlacement } from "./ImagePlacement";

vi.mock("../table/chart-link", async (original) => {
  const actual = await original<typeof import("../table/chart-link")>();
  return { ...actual, chartLink: vi.fn(actual.chartLink) };
});
const draw = vi.hoisted(() => vi.fn());
vi.mock("../table/useTableChart", async (original) => ({
  ...await original<typeof import("../table/useTableChart")>(), useTableChart: () => draw,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const link: ChartSource = { kind: "bar", tableId: id(2) as ChartSource["tableId"], tableSha256: "a".repeat(64) };
let dispose: () => void;
afterEach(() => { dispose(); draw.mockClear(); vi.mocked(chartLink).mockReset(); vi.unstubAllGlobals(); });

async function mount(chartSource: unknown, version = 5, source = tableHr.chartSource(1)) {
  const element = document.createElement("div"), host = document.createElement("div");
  document.body.append(element, host);
  const root = createRoot(host);
  const editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", content: [
      ...[1, 2].map(n => ({ type: "table", attrs: { nodeId: id(n), rows: [["A", String(n)]], header: false, stripes: false, landscape: false } })),
      { type: "image", attrs: { nodeId: id(3), source, chartSource, widthPercent: 60, align: "center", landscape: false } },
      { type: "paragraph", attrs: { nodeId: id(4) } },
    ] },
  });
  const untrack = trackUsedCell(editor);
  const edit = vi.fn();
  document.addEventListener(TOOLBAR_PALETTE_EVENT, edit);
  dispose = () => {
    document.removeEventListener(TOOLBAR_PALETTE_EVENT, edit);
    act(() => root.unmount());
    untrack(); editor.destroy(); host.remove(); element.remove();
  };
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 2)));
  await act(async () => { root.render(<ImagePlacement editor={editor} workId={id(5)} version={version} />); });
  const button = (label: string) => [...host.querySelectorAll("button")].find(b => b.textContent === label);
  return { editor, host, button, edit };
}

it("uses the linked table for both refreshing and editing despite the old visible number", async () => {
  const { editor, host, button, edit } = await mount(link);
  expect(host.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(tableHr.chartKind(2));
  const before = editor.state.doc;
  button(tableHr.chartRefreshLine)!.click();
  expect(draw).toHaveBeenCalledWith("line", id(2), { node: before.child(2), at: 2 });
  await act(async () => { button(tableHr.editMenu)!.click(); });
  expect(tableInUse(editor)?.target.pos).toBe(1);
  expect(edit).toHaveBeenCalledOnce();
  expect(editor.state.doc).toBe(before);
});

it.each([null, { ...link, tableId: id(8) }, { ...link, tableSha256: "bad" }])("never guesses the source of a v5 picture from its caption", async value => {
  const { button } = await mount(value);
  expect(button(tableHr.chartRefreshBar)).toBeUndefined();
  expect(button(tableHr.editMenu)).toBeUndefined();
});

it("refuses a stale click after the selected picture changed", async () => {
  const { editor, button, edit } = await mount(link);
  const refresh = button(tableHr.chartRefreshBar)!, editButton = button(tableHr.editMenu)!;
  await act(async () => {
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
    refresh.click();
    editButton.click();
  });
  expect(edit).not.toHaveBeenCalled();
  expect(draw).not.toHaveBeenCalled();
  expect(editor.state.selection.from).toBe(0);
});

const warning = (host: HTMLElement) => host.textContent?.includes(tableHr.chartStale);
const settle = async () => {
  const calls = vi.mocked(chartLink).mock.results;
  await act(async () => { await calls.at(-1)?.value; });
};

it("checks only the selected source data without a caption number, writes or automatic refresh", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const original = [["A", "2"]];
  const source = await chartLink("bar", id(2), false, original);
  vi.mocked(chartLink).mockClear();
  const { host, editor } = await mount(source, 5, "Moji podaci");
  const change = (rows: string[][]) => act(() => {
    const tr = editor.state.tr.setNodeMarkup(1, undefined, { ...editor.state.doc.child(1).attrs, rows });
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, 2)));
  });
  await settle();
  expect(warning(host)).toBe(false);
  expect(chartLink).toHaveBeenCalledOnce();
  change([["A", "7"]]);
  const before = editor.state;
  await settle();
  expect(warning(host)).toBe(true);
  expect(editor.state).toBe(before);
  change(original);
  await settle();
  expect(warning(host)).toBe(false);
  expect(chartLink).toHaveBeenCalledTimes(3);
  act(() => {
    editor.commands.setTextSelection(4);
    for (const letter of "tipkanje") editor.commands.insertContent(letter);
  });
  expect(editor.state.doc.textContent).toContain("tipkanje");
  expect(chartLink).toHaveBeenCalledTimes(3);
  expect(draw).not.toHaveBeenCalled();
});

it.each([true, false])("ignores an older answer when the latest table mismatch is %s", async (stale) => {
  const different = { ...link, tableSha256: "b".repeat(64) };
  let finish!: () => void;
  vi.mocked(chartLink).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve(stale ? link : different);
  })).mockResolvedValueOnce(stale ? different : link);
  const { host, editor } = await mount(link);
  await act(async () => {
    const tr = editor.state.tr.setNodeMarkup(1, undefined, { ...editor.state.doc.child(1).attrs, header: true });
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, 2)));
  });
  expect(chartLink).toHaveBeenCalledTimes(2);
  expect(warning(host)).toBe(stale);
  await act(async () => { finish(); });
  expect(warning(host)).toBe(stale);
  expect(draw).not.toHaveBeenCalled();
});

it("leaves v4 caption-based refresh available without comparing hashes", async () => {
  const { host, button } = await mount(null, 4);
  expect(button(tableHr.chartRefreshBar)).toBeDefined();
  expect(warning(host)).toBe(false);
  expect(chartLink).not.toHaveBeenCalled();
});

it("does not claim a change when comparison failed", async () => {
  vi.mocked(chartLink).mockRejectedValueOnce(new Error("offline"));
  const { host, button } = await mount(link);
  expect(chartLink).toHaveBeenCalledOnce();
  expect(warning(host)).toBe(false);
  expect(button(tableHr.chartRefreshLine)).toBeDefined();
  expect(draw).not.toHaveBeenCalled();
});

it("lets the student say the first row is a header and draws the chart again from it", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const { editor, host } = await mount(link);
  const box = host.querySelector<HTMLInputElement>('[role="group"] input[type="checkbox"]')!;
  expect(box.closest("label")?.textContent).toBe(tableHr.chartHeader);
  expect(box.checked).toBe(false);
  const picture = editor.state.doc.child(2);
  await act(async () => { box.click(); });
  expect(editor.state.doc.child(1).attrs.header).toBe(true);
  expect(editor.state.doc.child(0).attrs.header).toBe(false);
  expect(draw).toHaveBeenCalledWith("bar", id(2), { node: picture, at: 2 });
});

// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { trackUsedCell, tableInUse } from "../table/table-edit";
import { tableHr } from "../table/messages.hr";
import { TOOLBAR_PALETTE_EVENT } from "../toolbar/palette-request";
import { ImagePlacement } from "./ImagePlacement";

const draw = vi.hoisted(() => vi.fn());
vi.mock("../table/useTableChart", async (original) => ({
  ...await original<typeof import("../table/useTableChart")>(), useTableChart: () => draw,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const link = { kind: "bar", tableId: id(2), tableSha256: "a".repeat(64) };
let dispose: () => void;
afterEach(() => { dispose(); draw.mockClear(); });

async function mount(chartSource: unknown) {
  const element = document.createElement("div"), host = document.createElement("div");
  document.body.append(element, host);
  const root = createRoot(host);
  const editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      ...[1, 2].map(n => ({ type: "table", attrs: { nodeId: id(n), rows: [["A", String(n)]], header: false, stripes: false, landscape: false } })),
      { type: "image", attrs: { nodeId: id(3), source: tableHr.chartSource(1), chartSource, widthPercent: 60, align: "center", landscape: false } },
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
  await act(async () => { root.render(<ImagePlacement editor={editor} workId={id(5)} version={5} />); });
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

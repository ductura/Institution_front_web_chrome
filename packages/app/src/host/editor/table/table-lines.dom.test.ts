// @vitest-environment jsdom
// ED-POB-90: the lines of a table are chosen in "Izgled", kept in the document (v5) and drawn on the sheet.
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { TableSelectionBar } from "./TableSelectionBar";
import { tableHr } from "./messages.hr";
import { barItem, press } from "./table-bar.test-support";

vi.mock("../comments/guard-node", () => ({ canRemoveCommentNode: vi.fn(async () => true) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

let editor: Editor | null = null;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); editor?.destroy(); editor = null; root = null; document.body.innerHTML = ""; });

const attrs = () => editor!.getJSON().content![0]!.attrs as { header: boolean; stripes: boolean; lineStyle: string | null };
const drawn = () => editor!.view.dom.querySelector("table")!;

async function render() {
  const element = document.createElement("div");
  const mount = document.createElement("div");
  document.body.append(element, mount);
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [{ type: "table", attrs: { rows: [["a", "b"], ["c", "d"]], header: true, stripes: false, landscape: false } }, { type: "paragraph" }] } });
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(TableSelectionBar, { editor, schemaVersion: 5 })); });
  await act(async () => { editor!.view.dispatch(editor!.state.tr.setSelection(NodeSelection.create(editor!.state.doc, 0))); });
}

it("keeps the chosen lines and draws them; every line is the absence", async () => {
  await render();
  expect((await barItem(tableHr.linesAll))!.textContent).toBe(`✓ ${tableHr.linesAll}`);
  await press(tableHr.linesThree);
  expect(attrs().lineStyle).toBe("three");
  expect(drawn().getAttribute("data-lines")).toBe("three");
  await press(tableHr.linesAll);
  expect(attrs().lineStyle).toBeNull();
  expect(drawn().hasAttribute("data-lines")).toBe(false);
});

it("sets a ready look as header, stripes and lines together", async () => {
  await render();
  await press(tableHr.presetCompare);
  expect(attrs()).toMatchObject({ header: true, stripes: true, lineStyle: "noVertical" });
  await press(tableHr.presetScientific);
  expect(attrs()).toMatchObject({ header: true, stripes: false, lineStyle: "three" });
});

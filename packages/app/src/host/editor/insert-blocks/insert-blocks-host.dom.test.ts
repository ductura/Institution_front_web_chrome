// @vitest-environment jsdom
// Review fix: saving a table edit clears a removed merge / cell fill / header fill instead of keeping the old value.
import { Editor } from "@tiptap/core";
import { act, createElement as h, isValidElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { useInsertBlocks, type InsertBlocksApi } from "./InsertBlocksHost";
import { insertTable } from "./insert-blocks-model";
import type { TableValue } from "./TableDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let editor: Editor | null = null;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); editor?.destroy(); editor = null; root = null; host = null; });

describe("editing an existing table", () => {
  it("drops merges, cell fills and the header fill that the dialog no longer submits", async () => {
    editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Izmišljen odlomak." }] }] } });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editor.commands.setTextSelection(3);
    expect(insertTable(editor, { rows: [["a", "b"], ["c", ""]], header: true, headerFill: "#dce6f2", merges: [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }],
      cellFills: [{ row: 0, column: 1, color: "#fff2cc" }] } as never)).toBe(true);
    expect(editor.state.doc.child(1).attrs.merges).toBeTruthy();
    editor.commands.setNodeSelection(editor.state.doc.child(0).nodeSize);

    let api: InsertBlocksApi | null = null;
    const Probe = () => { api = useInsertBlocks(editor, 4, () => undefined); return null as ReactNode; };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(h(Probe)); });
    await act(async () => { api!.run("table"); });
    const dialog = api!.dialog;
    expect(isValidElement(dialog)).toBe(true);
    const props = (dialog as { props: { initial: TableValue; onApply: (v: TableValue) => boolean } }).props;
    expect(props.initial.merges).toBeDefined();
    const { merges: _m, cellFills: _c, headerFill: _h, ...kept } = props.initial;
    let done = false;
    await act(async () => { done = props.onApply(kept as TableValue); });
    expect(done).toBe(true);
    const attrs = editor.state.doc.child(1).attrs;
    expect(attrs.merges ?? null).toBeNull();
    expect(attrs.cellFills ?? null).toBeNull();
    expect(attrs.headerFill ?? null).toBeNull();
  });
});
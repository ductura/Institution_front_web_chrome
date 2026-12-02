// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { uploadWorkImage } from "../image/upload-work-image";
import { useTableChart } from "./useTableChart";

vi.mock("../image/upload-work-image", () => ({ uploadWorkImage: vi.fn() }));
vi.mock("./table-chart", async (original) => ({
  ...await original<typeof import("./table-chart")>(),
  chartPng: async () => new Blob([], { type: "image/png" }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps later edits, selection and focus when a chart upload completes", async () => {
  const tableId = "00000000-0000-4000-8000-000000000001";
  const workId = "00000000-0000-4000-8000-000000000002";
  type UploadResult = Awaited<ReturnType<typeof uploadWorkImage>>;
  let finishUpload!: (result: UploadResult) => void;
  const upload = new Promise<UploadResult>((resolve) => { finishUpload = resolve; });
  vi.mocked(uploadWorkImage).mockReturnValueOnce(upload);
  const element = document.createElement("div");
  const mount = document.createElement("div");
  const otherControl = document.createElement("button");
  document.body.append(element, mount, otherControl);
  const editor = new Editor({
    element,
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      { type: "table", attrs: { nodeId: tableId, rows: [["A", "1"]], header: false, stripes: false, landscape: false } },
      { type: "paragraph", content: [{ type: "text", text: "Nastavak" }] },
    ] },
  });
  const root = createRoot(mount);
  const onTransaction = vi.fn();
  try {
    let makeChart!: ReturnType<typeof useTableChart>;
    function Harness() {
      makeChart = useTableChart(editor, workId, 4);
      return null;
    }
    await act(async () => { root.render(createElement(Harness)); });
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
    const pending = makeChart("bar", tableId);
    await vi.waitFor(() => expect(uploadWorkImage).toHaveBeenCalledOnce());

    const end = editor.state.doc.content.size - 1;
    editor.view.dispatch(editor.state.tr.insertText(" rada", end));
    const updated = editor.state.doc;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(updated, 2, 6)));
    otherControl.focus();
    editor.on("transaction", onTransaction);

    finishUpload({ ok: true, value: { attachmentId: workId, attachmentSha256: "a".repeat(64) } });
    await pending;

    expect(editor.state.doc.content.content.map((node) => node.type.name)).toEqual(["table", "image", "paragraph"]);
    expect(editor.state.doc.lastChild?.textContent).toBe("Nastavak rada");
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to)).toBe("Nast");
    expect(document.activeElement).toBe(otherControl);
    expect(onTransaction.mock.calls[0]?.[0].transaction.scrolledIntoView).toBe(false);
  } finally {
    await act(async () => { root.unmount(); });
    editor.destroy();
    element.remove();
    mount.remove();
    otherControl.remove();
  }
});

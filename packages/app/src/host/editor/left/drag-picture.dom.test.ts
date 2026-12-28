// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { pictureAt } from "./drag-picture";

const attrs = { nodeId: "10000000-0000-4000-8000-000000000001", attachmentId: "10000000-0000-4000-8000-000000000002",
  attachmentSha256: "b".repeat(64), widthPercent: 60, align: "center", landscape: false, title: "Ogledni tlocrt", source: "Vlastiti nacrt" };
let editor: Editor;
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async original => ({
  ...await original<object>(), useLocalEditor: () => editor,
}));
const { Figures } = await import("./LeftSectionsHost");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => {
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "10000000-0000-4000-8000-000000000003" }, content: [{ type: "text", text: "LijevoDesno" }] },
      { type: "image", attrs },
      { type: "codeBlock", attrs: { nodeId: "10000000-0000-4000-8000-000000000004" }, content: [{ type: "text", text: "ispis" }] },
    ] } });
});
afterEach(() => { editor.destroy(); document.body.innerHTML = ""; });

it("copies the attachment at the pointer, retaining credit but not the node identity, in one undo", () => {
  const before = editor.state.doc;
  const picture = before.child(1);
  editor.view.dispatch(pictureAt(editor, picture, 13, 7)!.tr);
  const doc = editor.state.doc;
  expect(doc.child(0).textContent).toBe("Lijevo");
  expect(doc.child(1).type.name).toBe("image");
  expect(doc.child(1).attrs).toMatchObject({ ...attrs, nodeId: expect.any(String) });
  expect(doc.child(1).attrs.nodeId).not.toBe(attrs.nodeId);
  expect(doc.child(2).textContent).toBe("Desno");
  expect(doc.child(3)).toBe(picture);
  expect(editor.commands.undo()).toBe(true);
  expect(editor.state.doc.eq(before)).toBe(true);
});

it("refuses a stale or foreign attachment, an invalid target, code and a read-only sheet", () => {
  const picture = editor.state.doc.child(1);
  expect(pictureAt(editor, picture.type.create({ ...attrs, attachmentSha256: "a".repeat(64) }), 13, 2)).toBeNull();
  expect(pictureAt(editor, picture, 300, 2)).toBeNull();
  expect(pictureAt(editor, picture, 13, null)).toBeNull();
  expect(pictureAt(editor, picture, 13, editor.state.doc.content.size - 1)).toBeNull();
  editor.setEditable(false);
  expect(pictureAt(editor, picture, 13, 2)).toBeNull();
});

it("offers the existing image row only for an attached picture on a writable sheet", async () => {
  const panel = document.createElement("div");
  const root = createRoot(panel);
  const rows = () => panel.querySelectorAll('span[draggable="true"]');
  try {
    await act(async () => { root.render(createElement(Figures)); });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]!.textContent).toContain("Slika");
    await act(async () => { editor.setEditable(false); root.render(createElement(Figures)); });
    expect(rows()).toHaveLength(0);
  } finally { act(() => root.unmount()); }
});

// @vitest-environment jsdom
// ED-POB-142: until the server takes the scale and the marks of a picture, pasting must not bring them in. A copied picture
// carries only the fields of v4, so none of the v5 ones travel. Synthetic data only.
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV5 } from "./schema";

const editorOf = (content: object | string) => {
  const element = document.body.appendChild(document.createElement("div"));
  return new Editor({ element, extensions: createEditorExtensionsV5(), content, editorProps: { handleScrollToSelection: () => true } });
};
const imageOf = (editor: Editor) => editor.getJSON().content!.find((node) => node.type === "image")!;

it("a copied picture is pasted without its scale and marks", () => {
  const attrs = {
    widthPercent: 60, align: "center", landscape: false,
    attachmentId: "00000000-0000-4000-8000-000000000007", attachmentSha256: "b".repeat(64), license: "CC0",
    scale: { width: 2500, unit: "um" },
    annotations: [{ kind: "number", color: "red", at: { x: 1, y: 1 }, value: 1 }],
  };
  const source = editorOf({ type: "doc", content: [{ type: "image", attrs }] });
  expect(imageOf(source).attrs).toMatchObject({ scale: attrs.scale, annotations: attrs.annotations });
  source.commands.setNodeSelection(0);
  const html = source.view.serializeForClipboard(source.state.selection.content()).dom.innerHTML;
  const target = editorOf("<p>Ovo</p>");
  target.commands.setTextSelection(target.state.doc.content.size - 1);
  target.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
  expect(imageOf(target).attrs).toMatchObject({ attachmentId: attrs.attachmentId, license: null, scale: null, annotations: null });
  source.destroy();
  target.destroy();
});

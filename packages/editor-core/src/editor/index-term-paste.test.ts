// @vitest-environment jsdom
// Until the server takes the index mark, pasted HTML must not bring it in. Synthetic data only.
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV5 } from "./schema";

it("pasted HTML brings the text of an index entry without the entry", () => {
  const element = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({ element, extensions: createEditorExtensionsV5(), content: "<p>Ovo </p>", editorProps: { handleScrollToSelection: () => true } });
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  editor.view.pasteHTML('<p><strong><span data-index-mark="" data-index-term="Pojam">pojam</span></strong></p>', new Event("paste") as ClipboardEvent);
  expect(editor.getHTML()).toContain("<strong>pojam</strong>");
  expect(editor.getHTML()).not.toContain("data-index");
  editor.destroy();
});

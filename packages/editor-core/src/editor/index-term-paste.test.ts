// @vitest-environment jsdom
// ED-POB-131: the server takes the index mark, so pasted HTML brings an entry; one no document takes stays text. Synthetic data only.
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV5 } from "./schema";

const paste = (term: string) => {
  const element = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({ element, extensions: createEditorExtensionsV5(), content: "<p>Ovo </p>", editorProps: { handleScrollToSelection: () => true } });
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  editor.view.pasteHTML(`<p><strong><span data-index-mark="" data-index-term="${term}">pojam</span></strong></p>`, new Event("paste") as ClipboardEvent);
  const html = editor.getHTML();
  editor.destroy();
  return html;
};

it("pasted HTML brings a valid index entry", () => {
  expect(paste("Pojam")).toContain('data-index-term="Pojam"');
});

it("pasted HTML with an entry no document takes brings only the text", () => {
  const html = paste("a".repeat(201));
  expect(html).toContain("pojam");
  expect(html).not.toContain("data-index");
});

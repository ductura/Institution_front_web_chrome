// @vitest-environment jsdom
// ED-POB-159: until the server takes `music`, pasted HTML must not bring one in. Synthetic data only.
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV5 } from "./schema";

const paste = () => new Event("paste") as ClipboardEvent;
const open = () => {
  const element = document.body.appendChild(document.createElement("div"));
  return new Editor({ element, extensions: createEditorExtensionsV5(), content: "<p>Ovo </p>", editorProps: { handleScrollToSelection: () => true } });
};
const score = `<div data-atom="music" data-fields='{"type":"music","id":"11111111-1111-4111-8111-111111111111","notation":"abc","source":"X:1\\nK:C\\nCDEF|"}'></div>`;

it.each([["alone", score], ["between paragraphs", `<p>prije</p>${score}<p>poslije</p>`]])("brings no score from outside, %s", (_name, html) => {
  const editor = open();
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  editor.view.pasteHTML(html, paste());
  expect(JSON.stringify(editor.getJSON())).not.toContain('"music"');
  expect(editor.getText()).toContain("Ovo");
  if (html !== score) expect(editor.getText()).toMatch(/prije[\s\S]*poslije/);
  editor.destroy();
});

it("drops a score from outside also beside a score of the document", () => {
  const second = open();
  second.commands.insertContent({ type: "music", attrs: { notation: "abc", source: "X:1\nK:C\nCDEF|" } });
  second.commands.setTextSelection(1);
  second.view.pasteHTML(score, paste());
  expect(JSON.stringify(second.getJSON()).match(/"music"/g)).toHaveLength(1);
  second.destroy();
});

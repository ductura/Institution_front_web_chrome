// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV4 } from "@/editor";
import { sentenceTools } from "./sentence-tools";

const commands = ["footnote", "cite", "table"].map(id => ({ id, label: id, group: "Umetni" }));
const text = (value: string) => ({ type: "text", text: value });
const cite = { type: "citation", attrs: { sourceId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2" } };
const note = { type: "footnote", attrs: { text: "Ogledno objašnjenje." } };
let current: Editor | undefined;
afterEach(() => { current?.destroy(); current = undefined; });

function open(content: JSONContent[], type = "paragraph", extensions = createEditorExtensionsV4()) {
  current = new Editor({ element: document.createElement("div"), extensions, content: {
    type: "doc", content: [{ type, attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1" }, content }],
  } });
  return current;
}

describe("tools for the current sentence", () => {
  it("uses only the current sentence, including its note after punctuation", () => {
    const first = "Prof. Marić piše o mostovima.";
    const editor = open([text(first), note, text(" Druga tvrdnja "), cite, text(". Treća tvrdnja.")]);
    const before = editor.getJSON();
    editor.commands.setTextSelection(3);
    expect(sentenceTools(editor, commands)).toEqual(["cite"]);
    editor.commands.setTextSelection(first.length + 5);
    expect(sentenceTools(editor, commands)).toEqual(["footnote"]);
    editor.commands.setTextSelection(editor.state.doc.firstChild!.content.size + 1);
    expect(sentenceTools(editor, commands)).toEqual(["cite", "footnote"]);
    expect(editor.getJSON()).toEqual(before);
  });

  it("offers neither tool where both annotations are present", () => {
    expect(sentenceTools(open([text("Ogledni tekst "), cite, text("."), note]), commands)).toEqual([]);
  });

  it("excludes disabled, search-only, absent and unsupported actions", () => {
    const editor = open([text("Ogledni tekst")], "paragraph", createEditorExtensionsV2());
    expect(sentenceTools(editor, commands)).toEqual(["cite"]);
    expect(sentenceTools(editor, commands.map(c => ({ ...c, disabled: true })))).toEqual([]);
    expect(sentenceTools(editor, commands.map(c => ({ ...c, searchOnly: true })))).toEqual([]);
    expect(sentenceTools(editor, [])).toEqual([]);
  });

  it("returns one runnable id per tool, preferring the direct command over its alias", () => {
    const editor = open([text("Ogledni tekst.")]);
    const alias = { id: "sample:cite", group: "Umetni", label: "Navod" };
    expect(sentenceTools(editor, [alias, ...commands])).toEqual(["cite", "footnote"]);
    expect(sentenceTools(editor, [alias])).toEqual([alias.id]);
  });

  it("does not suggest replacing selected text or editing a locked or closed work", () => {
    const editor = open([text("Ogledni tekst.")]);
    editor.commands.setTextSelection({ from: 1, to: 5 });
    expect(sentenceTools(editor, commands)).toEqual([]);
    editor.commands.setTextSelection(1);
    editor.setEditable(false);
    expect(sentenceTools(editor, commands)).toEqual([]);
    editor.destroy();
    expect(sentenceTools(editor, commands)).toEqual([]);
    expect(sentenceTools(null, commands)).toEqual([]);
  });

  it("ignores an empty paragraph", () => expect(sentenceTools(open([]), commands)).toEqual([]));
  it("ignores a heading", () => expect(sentenceTools(open([text("Naslov")], "heading"), commands)).toEqual([]));
});

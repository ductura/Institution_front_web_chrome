// @vitest-environment jsdom
// ED-POB-100: "Prenesi oblikovanje" over the real v4 and v5 editors. Invented text only.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { applyLook, readLook } from "./format-look";

const text = (value: string, ...marks: object[]) => ({ type: "text", text: value, marks });
const para = (attrs: object, ...content: object[]) => ({ type: "paragraph", attrs, content });
const head = (level: number, ...content: object[]) => ({ type: "heading", attrs: { level }, content });
const BOLD = { type: "bold" };
const ITALIC = { type: "italic" };
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-0000000000aa";
const LINK = { type: "link", attrs: { href: "https://primjer.invalid/" } };

const editors: Editor[] = [];
afterEach(() => { for (const e of editors.splice(0)) e.destroy(); });
function editorOf(version: 4 | 5, ...content: object[]) {
  const extensions = version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4();
  const editor = new Editor({ extensions, enableCoreExtensions: V4_CORE_EXTENSIONS, content: { type: "doc", content } });
  editors.push(editor);
  return editor;
}
/** The range of a word in the document. */
function find(editor: Editor, word: string) {
  let at = -1;
  editor.state.doc.descendants((node, pos) => {
    if (at < 0 && node.isTextblock && node.textContent.includes(word)) at = pos + 1 + node.textContent.indexOf(word);
  });
  return { from: at, to: at + word.length };
}
const select = (editor: Editor, word: string) => editor.commands.setTextSelection(find(editor, word));
const caret = (editor: Editor, word: string) => editor.commands.setTextSelection(find(editor, word).from + 1);
const marksOf = (editor: Editor, word: string) => editor.state.doc.nodeAt(find(editor, word).from)!.marks.map((m) => m.type.name).sort();
const blockOf = (editor: Editor, word: string) => editor.state.doc.resolve(find(editor, word).from).parent;
function give(editor: Editor, look: ReturnType<typeof readLook>) {
  const tr = applyLook(editor.state, look!);
  if (tr) editor.view.dispatch(tr);
  return tr;
}

describe("Prenesi oblikovanje (ED-POB-100)", () => {
  it("gives a word's look to the word that is clicked, and one undo takes it back", () => {
    const editor = editorOf(4, para({}, text("Prva ", BOLD, ITALIC), text("obična")), para({}, text("Druga riječ ovdje")));
    select(editor, "Prva");
    const look = readLook(editor.state);
    caret(editor, "riječ");
    give(editor, look);
    expect(marksOf(editor, "riječ")).toEqual(["bold", "italic"]);
    expect(marksOf(editor, "Druga")).toEqual([]);
    expect(marksOf(editor, "ovdje")).toEqual([]);
    editor.commands.undo();
    expect(marksOf(editor, "riječ")).toEqual([]);
  });

  it("takes off what the source does not have, but never a link", () => {
    const editor = editorOf(4, para({}, text("Izvor bez ičega")), para({}, text("poveznica", BOLD, LINK), text(" dalje", BOLD)));
    select(editor, "Izvor");
    const look = readLook(editor.state);
    select(editor, "poveznica dalje");
    give(editor, look);
    expect(marksOf(editor, "poveznica")).toEqual(["link"]);
    expect(marksOf(editor, "dalje")).toEqual([]);
    select(editor, "poveznica");
    expect(readLook(editor.state)?.marks).toEqual([]);
  });

  it("carries a chapter heading, alignment and indent only from a whole paragraph, and keeps the block's id", () => {
    const editor = editorOf(5, head(2, text("Poglavlje")), para({ align: "center", indent: 2 }, text("Sredina lista")), para({ nodeId: ID }, text("Obični redak")));
    caret(editor, "Sredina");
    const centred = readLook(editor.state);
    caret(editor, "Obični");
    give(editor, centred);
    expect(blockOf(editor, "Obični").attrs).toMatchObject({ align: "center", indent: 2, nodeId: ID });
    caret(editor, "Poglavlje");
    const chapter = readLook(editor.state);
    caret(editor, "Obični");
    give(editor, chapter);
    expect(blockOf(editor, "Obični").type.name).toBe("heading");
    expect(blockOf(editor, "Obični").attrs).toMatchObject({ level: 2, nodeId: ID });
    select(editor, "Sredina");
    expect(readLook(editor.state)?.block).toBeNull();
  });

  it("leaves the paragraph's style alone when only a part of it is selected", () => {
    const editor = editorOf(4, head(2, text("Poglavlje", ITALIC)), para({}, text("Obični redak")));
    caret(editor, "Poglavlje");
    const look = readLook(editor.state);
    select(editor, "redak");
    give(editor, look);
    expect(blockOf(editor, "Obični").type.name).toBe("paragraph");
    expect(marksOf(editor, "redak")).toEqual(["italic"]);
  });

  it("never makes or changes the title, and never throws away a formula that a heading cannot hold", () => {
    const formula = { type: "inlineFormula", attrs: { tex: "x" } };
    const editor = editorOf(4, head(1, text("Naslov rada")), head(2, text("Poglavlje")), para({}, text("Redak s formulom "), formula));
    caret(editor, "Naslov");
    expect(readLook(editor.state)?.block).toBeNull();
    caret(editor, "Poglavlje");
    const look = readLook(editor.state);
    caret(editor, "Naslov");
    expect(give(editor, look)).toBeNull();
    caret(editor, "Redak");
    expect(give(editor, look)).toBeNull();
    expect(blockOf(editor, "Redak").childCount).toBe(2);
  });

  it("goes over several paragraphs in one step and does nothing where the look is already there", () => {
    const editor = editorOf(4, para({}, text("Uzorak", BOLD)), para({}, text("Jedan")), para({}, text("Dva")));
    caret(editor, "Uzorak");
    const look = readLook(editor.state);
    editor.commands.setTextSelection({ from: find(editor, "Jedan").from, to: find(editor, "Dva").to });
    give(editor, look);
    expect([marksOf(editor, "Jedan"), marksOf(editor, "Dva")]).toEqual([["bold"], ["bold"]]);
    expect(give(editor, look)).toBeNull();
  });
});
